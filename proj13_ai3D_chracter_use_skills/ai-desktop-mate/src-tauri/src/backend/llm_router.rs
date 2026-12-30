use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::os::raw::{c_char, c_int, c_uchar, c_ulong, c_void};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::io::Write;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{Emitter, State};

use crate::backend::cloud_hub::sha256_bytes;
use crate::backend::llm::{parse_gemini_candidate_text, read_env_value, OllamaMessage};
use crate::backend::telemetry::apply_no_window;
#[cfg(windows)]
use crate::backend::winhttp_client as winhttp_native;

#[cfg(windows)]
#[repr(C)]
struct DataBlob {
    cb_data: c_ulong,
    pb_data: *mut c_uchar,
}

#[cfg(windows)]
#[link(name = "kernel32")]
unsafe extern "system" {
    fn LoadLibraryA(lp_lib_file_name: *const c_char) -> *mut c_void;
    fn GetProcAddress(h_module: *mut c_void, lp_proc_name: *const c_char) -> *mut c_void;
    fn LocalFree(h_mem: *mut c_void) -> *mut c_void;
}

#[cfg(windows)]
type FnCryptProtectData = unsafe extern "system" fn(
    *const DataBlob,
    *const u16,
    *const DataBlob,
    *mut c_void,
    *mut c_void,
    c_ulong,
    *mut DataBlob,
) -> c_int;

#[cfg(windows)]
type FnCryptUnprotectData = unsafe extern "system" fn(
    *const DataBlob,
    *mut *mut u16,
    *const DataBlob,
    *mut c_void,
    *mut c_void,
    c_ulong,
    *mut DataBlob,
) -> c_int;

#[cfg(windows)]
fn load_dpapi_fns() -> Result<(FnCryptProtectData, FnCryptUnprotectData), String> {
    unsafe {
        let m = LoadLibraryA(b"crypt32.dll\0".as_ptr() as *const c_char);
        if m.is_null() {
            return Err("Không thể nạp crypt32.dll trên Windows.".to_string());
        }
        let p_enc = GetProcAddress(m, b"CryptProtectData\0".as_ptr() as *const c_char);
        let p_dec = GetProcAddress(m, b"CryptUnprotectData\0".as_ptr() as *const c_char);
        if p_enc.is_null() || p_dec.is_null() {
            return Err("Không tìm thấy hàm DPAPI trong crypt32.dll.".to_string());
        }
        Ok((std::mem::transmute(p_enc), std::mem::transmute(p_dec)))
    }
}

const CRYPTPROTECT_UI_FORBIDDEN: c_ulong = 0x01;

fn b64_encode(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((bytes.len() + 2) / 3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn b64_val(b: u8) -> Option<u32> {
    match b {
        b'A'..=b'Z' => Some((b - b'A') as u32),
        b'a'..=b'z' => Some((b - b'a' + 26) as u32),
        b'0'..=b'9' => Some((b - b'0' + 52) as u32),
        b'+' | b'-' => Some(62),
        b'/' | b'_' => Some(63),
        _ => None,
    }
}

fn b64_decode(s: &str) -> Result<Vec<u8>, String> {
    let clean: Vec<u8> = s
        .bytes()
        .filter(|b| !b.is_ascii_whitespace() && *b != b'=')
        .collect();
    let mut out = Vec::with_capacity((clean.len() * 3) / 4 + 3);
    for chunk in clean.chunks(4) {
        if chunk.len() < 2 {
            break;
        }
        let v0 = b64_val(chunk[0]).ok_or("Base64 không hợp lệ")?;
        let v1 = b64_val(chunk[1]).ok_or("Base64 không hợp lệ")?;
        let v2 = if chunk.len() > 2 {
            b64_val(chunk[2]).ok_or("Base64 không hợp lệ")?
        } else {
            0
        };
        let v3 = if chunk.len() > 3 {
            b64_val(chunk[3]).ok_or("Base64 không hợp lệ")?
        } else {
            0
        };
        let triple = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
        out.push(((triple >> 16) & 0xff) as u8);
        if chunk.len() > 2 {
            out.push(((triple >> 8) & 0xff) as u8);
        }
        if chunk.len() > 3 {
            out.push((triple & 0xff) as u8);
        }
    }
    Ok(out)
}

pub fn dpapi_encrypt(plaintext: &str) -> Result<String, String> {
    let raw = plaintext.as_bytes();
    #[cfg(windows)]
    {
        let (fn_protect, _) = load_dpapi_fns()?;
        let mut buf = raw.to_vec();
        let in_blob = DataBlob {
            cb_data: buf.len() as c_ulong,
            pb_data: if buf.is_empty() {
                std::ptr::null_mut()
            } else {
                buf.as_mut_ptr()
            },
        };
        let mut out_blob = DataBlob {
            cb_data: 0,
            pb_data: std::ptr::null_mut(),
        };
        let descr: Vec<u16> = "DuckAiDpapiVault\0".encode_utf16().collect();
        let ok = unsafe {
            fn_protect(
                &in_blob,
                descr.as_ptr(),
                std::ptr::null(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };
        if ok == 0 || out_blob.pb_data.is_null() {
            return Err("Windows DPAPI CryptProtectData thất bại.".to_string());
        }
        let encrypted = unsafe {
            std::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize).to_vec()
        };
        unsafe {
            LocalFree(out_blob.pb_data as *mut c_void);
        }
        Ok(format!("dpapi:{}", b64_encode(&encrypted)))
    }
    #[cfg(not(windows))]
    {
        Ok(format!("b64:{}", b64_encode(raw)))
    }
}

pub fn dpapi_decrypt(cipher_text: &str) -> Result<String, String> {
    let trimmed = cipher_text.trim();
    if trimmed.is_empty() {
        return Ok(String::new());
    }
    #[cfg(windows)]
    if let Some(rest) = trimmed.strip_prefix("dpapi:") {
        let (_, fn_unprotect) = load_dpapi_fns()?;
        let mut raw = b64_decode(rest)?;
        let in_blob = DataBlob {
            cb_data: raw.len() as c_ulong,
            pb_data: if raw.is_empty() {
                std::ptr::null_mut()
            } else {
                raw.as_mut_ptr()
            },
        };
        let mut out_blob = DataBlob {
            cb_data: 0,
            pb_data: std::ptr::null_mut(),
        };
        let ok = unsafe {
            fn_unprotect(
                &in_blob,
                std::ptr::null_mut(),
                std::ptr::null(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out_blob,
            )
        };
        if ok == 0 {
            return Err("Windows DPAPI CryptUnprotectData thất bại (khác tài khoản Windows hoặc dữ liệu hỏng).".to_string());
        }
        let decrypted = if out_blob.pb_data.is_null() || out_blob.cb_data == 0 {
            Vec::new()
        } else {
            unsafe { std::slice::from_raw_parts(out_blob.pb_data, out_blob.cb_data as usize).to_vec() }
        };
        if !out_blob.pb_data.is_null() {
            unsafe {
                LocalFree(out_blob.pb_data as *mut c_void);
            }
        }
        return String::from_utf8(decrypted).map_err(|e| format!("UTF-8 giải mã lỗi: {e}"));
    }
    if let Some(rest) = trimmed.strip_prefix("b64:") {
        let bytes = b64_decode(rest)?;
        return String::from_utf8(bytes).map_err(|e| format!("UTF-8 lỗi: {e}"));
    }
    Err("Định dạng chuỗi mã hóa Vault không hợp lệ.".to_string())
}

pub fn mask_api_key(raw: &str) -> String {
    let k = raw.trim();
    if k.chars().count() <= 10 {
        return "***".to_string();
    }
    let prefix: String = k.chars().take(6).collect();
    let suffix: String = k
        .chars()
        .rev()
        .take(4)
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();
    format!("{prefix}...{suffix}")
}

fn now_unix_sec() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[derive(Serialize, Deserialize, Clone, Debug)]
struct StoredApiKeyRecord {
    id: String,
    provider: String,
    label: String,
    masked_key: String,
    key_hash: String,
    key_enc: String,
    #[serde(default)]
    account_id: String,
    #[serde(default)]
    model: String,
    #[serde(default)]
    base_url: String,
    created_at: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
struct ApiKeyVaultFile {
    #[serde(default)]
    strategy: String,
    #[serde(default)]
    keys: Vec<StoredApiKeyRecord>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PublicVaultKeyInfo {
    pub id: String,
    pub provider: String,
    pub label: String,
    pub masked_key: String,
    pub encryption: String,
    pub account_id: String,
    pub model: String,
    pub base_url: String,
    pub created_at: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RouterKeyTestResult {
    pub ok: bool,
    pub provider: String,
    pub model: String,
    pub latency_ms: u64,
    pub reply_preview: String,
    pub error: String,
    pub resolved_account_id: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
struct StoredWebCredential {
    site: String,
    login_url: String,
    username: String,
    password_enc: String,
    notes: String,
    updated_at: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PublicWebCredential {
    pub site: String,
    pub login_url: String,
    pub username: String,
    pub notes: String,
    pub has_password: bool,
    pub encryption: String,
    pub updated_at: u64,
}

#[derive(Clone, Debug)]
pub struct ProviderEndpoint {
    pub endpoint_id: String,
    pub provider: String, // "gemini" | "groq" | "cloudflare" | "openai" | "openrouter" | "deepseek" | "custom"
    pub model: String,
    pub api_key: String,
    pub account_id: String,
    pub base_url: String,
    pub priority: i32,
    pub status: String, // "healthy" | "cooldown" | "disabled"
    pub cooldown_until: u64,
    pub requests: u64,
    pub successes: u64,
    pub errors: u64,
    pub last_error: String,
    pub last_latency_ms: u64,
    pub ewma_latency_ms: f64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct ProviderTelemetryRow {
    pub provider: String,
    pub requests: u64,
    pub successes: u64,
    pub errors: u64,
    pub est_input_tokens: u64,
    pub est_output_tokens: u64,
    pub avg_latency_ms: u64,
    #[serde(skip)]
    pub total_latency_ms: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct LlmTelemetrySnapshot {
    pub total_requests: u64,
    pub total_successes: u64,
    pub total_errors: u64,
    pub cache_hits: u64,
    pub cache_saved_tokens: u64,
    pub cache_entries: usize,
    pub est_input_tokens: u64,
    pub est_output_tokens: u64,
    pub avg_latency_ms: u64,
    pub by_provider: Vec<ProviderTelemetryRow>,
}

struct PromptCacheItem {
    reply: String,
    provider: String,
    model: String,
    est_tokens: u64,
    created_at_sec: u64,
    last_used_sec: u64,
}

#[derive(Default)]
struct LlmTelemetryAndCache {
    total_requests: u64,
    total_successes: u64,
    total_errors: u64,
    cache_hits: u64,
    cache_saved_tokens: u64,
    est_input_tokens: u64,
    est_output_tokens: u64,
    total_latency_ms: u64,
    by_provider: BTreeMap<String, ProviderTelemetryRow>,
    prompt_cache: HashMap<u64, PromptCacheItem>,
}

const LLM_PROMPT_CACHE_MAX: usize = 64;
const LLM_PROMPT_CACHE_TTL_SEC: u64 = 180;

fn llm_telemetry_store() -> &'static Mutex<LlmTelemetryAndCache> {
    static STORE: OnceLock<Mutex<LlmTelemetryAndCache>> = OnceLock::new();
    STORE.get_or_init(|| Mutex::new(LlmTelemetryAndCache::default()))
}

fn estimate_tokens_from_chars(chars: usize) -> u64 {
    ((chars as u64) + 3) / 4
}

fn hash_prompt_cache_key(
    preferred: Option<&str>,
    system_prompt: &str,
    messages: &[OllamaMessage],
    use_json: bool,
) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    let feed = |state: &mut u64, bytes: &[u8]| {
        for &b in bytes {
            *state ^= b as u64;
            *state = state.wrapping_mul(0x1000_0000_01b3);
        }
        *state ^= 0xff;
        *state = state.wrapping_mul(0x1000_0000_01b3);
    };
    feed(&mut h, preferred.unwrap_or("").as_bytes());
    feed(&mut h, if use_json { b"json" } else { b"text" });
    feed(&mut h, system_prompt.as_bytes());
    for m in messages {
        feed(&mut h, m.role.as_bytes());
        feed(&mut h, m.content.as_bytes());
    }
    h
}

fn is_prompt_cacheable(messages: &[OllamaMessage]) -> bool {
    if messages.is_empty() || messages.len() > 4 {
        return false;
    }
    let last = messages.last().map(|m| m.content.as_str()).unwrap_or("");
    if last.trim().len() < 4 || last.len() > 8000 {
        return false;
    }
    let low = last.to_ascii_lowercase();
    for volatile in [
        "bay gio",
        "bây giờ",
        "hom nay",
        "hôm nay",
        "may gio",
        "mấy giờ",
        "bitcoin",
        "thoi tiet",
        "thời tiết",
        "tin tuc",
        "tin tức",
        "random",
        "ngau nhien",
        "ngẫu nhiên",
    ] {
        if low.contains(volatile) {
            return false;
        }
    }
    true
}

fn lookup_prompt_cache(key: u64) -> Option<(String, String, String)> {
    let now = now_unix_sec();
    let mut guard = llm_telemetry_store().lock().unwrap_or_else(|e| e.into_inner());
    if let Some(entry) = guard.prompt_cache.get_mut(&key) {
        if now.saturating_sub(entry.created_at_sec) <= LLM_PROMPT_CACHE_TTL_SEC {
            entry.last_used_sec = now;
            let reply = entry.reply.clone();
            let provider = entry.provider.clone();
            let model = entry.model.clone();
            let saved = entry.est_tokens;
            guard.total_requests += 1;
            guard.total_successes += 1;
            guard.cache_hits += 1;
            guard.cache_saved_tokens += saved;
            return Some((reply, provider, model));
        }
    }
    guard.prompt_cache.remove(&key);
    None
}

fn store_prompt_cache(key: u64, reply: &str, provider: &str, model: &str, est_tokens: u64) {
    if reply.trim().is_empty() || reply.len() > 48_000 {
        return;
    }
    let now = now_unix_sec();
    let mut guard = llm_telemetry_store().lock().unwrap_or_else(|e| e.into_inner());
    guard
        .prompt_cache
        .retain(|_, v| now.saturating_sub(v.created_at_sec) <= LLM_PROMPT_CACHE_TTL_SEC);
    if guard.prompt_cache.len() >= LLM_PROMPT_CACHE_MAX {
        if let Some((&oldest_k, _)) = guard
            .prompt_cache
            .iter()
            .min_by_key(|(_, v)| v.last_used_sec)
        {
            guard.prompt_cache.remove(&oldest_k);
        }
    }
    guard.prompt_cache.insert(
        key,
        PromptCacheItem {
            reply: reply.to_string(),
            provider: provider.to_string(),
            model: model.to_string(),
            est_tokens,
            created_at_sec: now,
            last_used_sec: now,
        },
    );
}

fn record_llm_telemetry_event(
    provider: &str,
    ok: bool,
    latency_ms: u64,
    input_chars: usize,
    output_chars: usize,
) {
    let in_toks = estimate_tokens_from_chars(input_chars);
    let out_toks = estimate_tokens_from_chars(output_chars);
    let mut guard = llm_telemetry_store().lock().unwrap_or_else(|e| e.into_inner());
    guard.total_requests += 1;
    if ok {
        guard.total_successes += 1;
        guard.total_latency_ms += latency_ms;
        guard.est_input_tokens += in_toks;
        guard.est_output_tokens += out_toks;
    } else {
        guard.total_errors += 1;
    }
    let row = guard
        .by_provider
        .entry(provider.to_string())
        .or_insert_with(|| ProviderTelemetryRow {
            provider: provider.to_string(),
            ..Default::default()
        });
    row.requests += 1;
    if ok {
        row.successes += 1;
        row.total_latency_ms += latency_ms;
        row.avg_latency_ms = row.total_latency_ms / row.successes.max(1);
        row.est_input_tokens += in_toks;
        row.est_output_tokens += out_toks;
    } else {
        row.errors += 1;
    }
}

#[tauri::command]
pub fn router_get_telemetry() -> LlmTelemetrySnapshot {
    let guard = llm_telemetry_store().lock().unwrap_or_else(|e| e.into_inner());
    let avg_latency_ms = if guard.total_successes > 0 {
        guard.total_latency_ms / guard.total_successes
    } else {
        0
    };
    LlmTelemetrySnapshot {
        total_requests: guard.total_requests,
        total_successes: guard.total_successes,
        total_errors: guard.total_errors,
        cache_hits: guard.cache_hits,
        cache_saved_tokens: guard.cache_saved_tokens,
        cache_entries: guard.prompt_cache.len(),
        est_input_tokens: guard.est_input_tokens,
        est_output_tokens: guard.est_output_tokens,
        avg_latency_ms,
        by_provider: guard.by_provider.values().cloned().collect(),
    }
}

#[tauri::command]
pub fn router_clear_prompt_cache() -> usize {
    let mut guard = llm_telemetry_store().lock().unwrap_or_else(|e| e.into_inner());
    let n = guard.prompt_cache.len();
    guard.prompt_cache.clear();
    n
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct PublicEndpointStatus {
    pub endpoint_id: String,
    pub provider: String,
    pub model: String,
    pub priority: i32,
    pub status: String,
    pub cooldown_remaining_sec: u64,
    pub requests: u64,
    pub successes: u64,
    pub errors: u64,
    pub last_latency_ms: u64,
    pub ewma_latency_ms: u64,
    pub last_error: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RouterStatusPayload {
    pub strategy: String,
    pub total_endpoints: usize,
    pub healthy_endpoints: usize,
    pub endpoints: Vec<PublicEndpointStatus>,
    pub vault_keys: Vec<PublicVaultKeyInfo>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RouterChatResponse {
    pub reply: String,
    pub provider: String,
    pub model: String,
    pub endpoint_id: String,
    pub latency_ms: u64,
    pub rotated_attempts: usize,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RouterToolDecl {
    pub name: String,
    pub description: String,
    #[serde(default)]
    pub parameters: serde_json::Value,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RouterToolCall {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub args: serde_json::Value,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RouterAgentResponse {
    pub reply: String,
    pub tool_calls: Vec<RouterToolCall>,
    pub provider: String,
    pub model: String,
    pub endpoint_id: String,
    pub latency_ms: u64,
    pub rotated_attempts: usize,
    pub used_native_tools: bool,
    pub streamed: bool,
    pub transport: String,
}

impl ProviderEndpoint {
    pub fn refresh_availability(&mut self, now: u64) -> bool {
        if self.status == "disabled" {
            return false;
        }
        if self.status == "cooldown" {
            if now >= self.cooldown_until {
                self.status = "healthy".to_string();
                self.cooldown_until = 0;
                return true;
            }
            return false;
        }
        true
    }

    pub fn adaptive_score(&self) -> f64 {
        let err_rate = if self.requests == 0 {
            0.0
        } else {
            (self.errors as f64) / (self.requests as f64)
        };
        let lat_pen = if self.ewma_latency_ms > 0.0 {
            (self.ewma_latency_ms / 1000.0) * 3.0
        } else {
            0.0
        };
        let err_pen = err_rate * 25.0;
        (self.priority as f64) + lat_pen + err_pen
    }

    pub fn to_public(&mut self, now: u64) -> PublicEndpointStatus {
        self.refresh_availability(now);
        let rem = if self.status == "cooldown" && self.cooldown_until > now {
            self.cooldown_until - now
        } else {
            0
        };
        PublicEndpointStatus {
            endpoint_id: self.endpoint_id.clone(),
            provider: self.provider.clone(),
            model: self.model.clone(),
            priority: self.priority,
            status: self.status.clone(),
            cooldown_remaining_sec: rem,
            requests: self.requests,
            successes: self.successes,
            errors: self.errors,
            last_latency_ms: self.last_latency_ms,
            ewma_latency_ms: self.ewma_latency_ms.round() as u64,
            last_error: self.last_error.chars().take(150).collect(),
        }
    }
}

struct RouterInner {
    strategy: String,
    rr_index: usize,
    endpoints: Vec<ProviderEndpoint>,
    vault_dir: PathBuf,
}

pub struct RouterState {
    inner: Mutex<RouterInner>,
}

fn resolve_vault_dir(app_data_dir: Option<PathBuf>) -> PathBuf {
    if let Some(root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
        if root.exists() {
            let local_data = root.join("data");
            let _ = std::fs::create_dir_all(&local_data);
            return local_data;
        }
    }
    if let Some(d) = app_data_dir {
        let _ = std::fs::create_dir_all(&d);
        return d;
    }
    let fallback = PathBuf::from("data");
    let _ = std::fs::create_dir_all(&fallback);
    fallback
}

fn read_vault_file(path: &PathBuf) -> ApiKeyVaultFile {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return ApiKeyVaultFile::default();
    };
    serde_json::from_str::<ApiKeyVaultFile>(&raw).unwrap_or_default()
}

fn write_vault_file(path: &PathBuf, data: &ApiKeyVaultFile) -> Result<(), String> {
    if let Some(p) = path.parent() {
        let _ = std::fs::create_dir_all(p);
    }
    let json_str = serde_json::to_string_pretty(data).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, json_str.as_bytes()).map_err(|e| format!("Không thể ghi DPAPI Vault: {e}"))?;
    std::fs::rename(&tmp, path).map_err(|e| format!("Không thể lưu DPAPI Vault: {e}"))?;
    Ok(())
}

fn split_keys_csv(raw: &str) -> Vec<String> {
    raw.split(|c: char| c == ',' || c == ';' || c == '\n' || c == '\r')
        .map(|s| s.trim().to_string())
        .filter(|s| s.len() >= 12 && !s.to_ascii_lowercase().starts_with("your_"))
        .collect()
}

fn discover_cloudflare_account_id(api_token: &str) -> String {
    let mut cmd = Command::new("curl.exe");
    cmd.args([
        "-sS",
        "-m",
        "6",
        "-H",
        &format!("Authorization: Bearer {}", api_token.trim()),
        "https://api.cloudflare.com/client/v4/accounts",
    ]);
    apply_no_window(&mut cmd);
    if let Ok(out) = cmd.output() {
        if out.status.success() {
            let txt = String::from_utf8_lossy(&out.stdout);
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(txt.trim()) {
                if let Some(id) = v["result"][0]["id"].as_str() {
                    return id.trim().to_string();
                }
            }
        }
    }
    String::new()
}

fn is_supported_provider(prov: &str) -> bool {
    matches!(
        prov,
        "gemini" | "groq" | "cloudflare" | "openai" | "openrouter" | "deepseek" | "custom"
    )
}

fn default_model_for_provider(prov: &str) -> &'static str {
    match prov {
        "gemini" => "gemini-3.6-flash",
        "groq" => "openai/gpt-oss-120b",
        "cloudflare" => "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
        "openai" => "gpt-4o-mini",
        "openrouter" => "google/gemini-2.5-flash",
        "deepseek" => "deepseek-chat",
        _ => "gpt-4o-mini",
    }
}

fn normalize_openai_chat_url(raw: &str) -> String {
    let trimmed = raw.trim().trim_end_matches('/');
    if trimmed.ends_with("/chat/completions") {
        trimmed.to_string()
    } else if trimmed.ends_with("/v1") || trimmed.ends_with("/openai/v1") {
        format!("{trimmed}/chat/completions")
    } else {
        format!("{trimmed}/v1/chat/completions")
    }
}

fn build_endpoints_from_sources(vault: &ApiKeyVaultFile) -> Vec<ProviderEndpoint> {
    let mut endpoints = Vec::new();
    let mut seen_gemini = HashSet::new();
    let mut gemini_entries: Vec<(String, String)> = Vec::new();

    for env_name in ["GEMINI_API_KEY", "GEMINI_API_KEYS"] {
        if let Some(k) = read_env_value(env_name) {
            for item in split_keys_csv(&k) {
                if seen_gemini.insert(item.clone()) {
                    gemini_entries.push((item, String::new()));
                }
            }
        }
    }
    for rec in &vault.keys {
        if rec.provider == "gemini" {
            if let Ok(dec) = dpapi_decrypt(&rec.key_enc) {
                let clean = dec.trim().to_string();
                if clean.len() >= 12 && seen_gemini.insert(clean.clone()) {
                    gemini_entries.push((clean, rec.model.trim().to_string()));
                }
            }
        }
    }

    let gemini_models = [
        ("gemini-3.6-flash", 10),
        ("gemini-3.5-flash-lite", 22),
        ("gemini-3.8-flash", 36),
    ];
    for (idx, (gkey, custom_model)) in gemini_entries.iter().enumerate() {
        let key_num = idx + 1;
        if !custom_model.is_empty() && !matches!(custom_model.as_str(), "gemini-3.5-flash" | "gemini-2.0-flash") {
            endpoints.push(ProviderEndpoint {
                endpoint_id: format!("gemini#{key_num}:{custom_model}"),
                provider: "gemini".to_string(),
                model: custom_model.clone(),
                api_key: gkey.clone(),
                account_id: String::new(),
                base_url: String::new(),
                priority: 8 + ((idx as i32) * 2),
                status: "healthy".to_string(),
                cooldown_until: 0,
                requests: 0,
                successes: 0,
                errors: 0,
                last_error: String::new(),
                last_latency_ms: 0,
                ewma_latency_ms: 0.0,
            });
        }
        for (model, base_prio) in gemini_models {
            if model == custom_model {
                continue;
            }
            endpoints.push(ProviderEndpoint {
                endpoint_id: format!("gemini#{key_num}:{model}"),
                provider: "gemini".to_string(),
                model: model.to_string(),
                api_key: gkey.clone(),
                account_id: String::new(),
                base_url: String::new(),
                priority: base_prio + ((idx as i32) * 2),
                status: "healthy".to_string(),
                cooldown_until: 0,
                requests: 0,
                successes: 0,
                errors: 0,
                last_error: String::new(),
                last_latency_ms: 0,
                ewma_latency_ms: 0.0,
            });
        }
    }

    // Groq Free Tier Pool (OpenAI-compatible)
    let mut seen_groq = HashSet::new();
    let mut groq_entries: Vec<(String, String)> = Vec::new();
    for env_name in ["GROQ_API_KEY", "GROQ_API_KEYS"] {
        if let Some(raw) = read_env_value(env_name) {
            for item in split_keys_csv(&raw) {
                if seen_groq.insert(item.clone()) {
                    groq_entries.push((item, String::new()));
                }
            }
        }
    }
    for rec in &vault.keys {
        if rec.provider == "groq" {
            if let Ok(dec) = dpapi_decrypt(&rec.key_enc) {
                let clean = dec.trim().to_string();
                if clean.len() >= 12 && seen_groq.insert(clean.clone()) {
                    groq_entries.push((clean, rec.model.trim().to_string()));
                }
            }
        }
    }

    let groq_models = [
        ("openai/gpt-oss-120b", 18),
        ("openai/gpt-oss-20b", 26),
    ];
    for (idx, (grkey, custom_model)) in groq_entries.iter().enumerate() {
        let key_num = idx + 1;
        // Preserve explicit enterprise deployments, but don't probe them on
        // every standard account. Never duplicate the configured model.
        if !custom_model.is_empty() {
            endpoints.push(ProviderEndpoint {
                endpoint_id: format!("groq#{key_num}:{custom_model}"),
                provider: "groq".to_string(),
                model: custom_model.clone(),
                api_key: grkey.clone(),
                account_id: String::new(),
                base_url: String::new(),
                priority: if matches!(custom_model.as_str(), "llama-3.3-70b-versatile" | "llama-3.1-8b-instant") {
                    60 + idx as i32
                } else { 15 + (idx as i32) * 2 },
                status: "healthy".to_string(),
                cooldown_until: 0,
                requests: 0,
                successes: 0,
                errors: 0,
                last_error: String::new(),
                last_latency_ms: 0,
                ewma_latency_ms: 0.0,
            });
        }
        for (model, base_prio) in groq_models {
            if model == custom_model {
                continue;
            }
            endpoints.push(ProviderEndpoint {
                endpoint_id: format!("groq#{key_num}:{model}"),
                provider: "groq".to_string(),
                model: model.to_string(),
                api_key: grkey.clone(),
                account_id: String::new(),
                base_url: String::new(),
                priority: base_prio + ((idx as i32) * 2),
                status: "healthy".to_string(),
                cooldown_until: 0,
                requests: 0,
                successes: 0,
                errors: 0,
                last_error: String::new(),
                last_latency_ms: 0,
                ewma_latency_ms: 0.0,
            });
        }
    }

    // Cloudflare Workers AI Pool
    let mut cf_tokens: Vec<(String, String, String)> = Vec::new();
    let env_cf_acc = read_env_value("CLOUDFLARE_ACCOUNT_ID").unwrap_or_default();
    if let Some(tok) = read_env_value("CLOUDFLARE_API_TOKEN") {
        for t in split_keys_csv(&tok) {
            cf_tokens.push((t, env_cf_acc.clone(), String::new()));
        }
    }
    for rec in &vault.keys {
        if rec.provider == "cloudflare" {
            if let Ok(dec) = dpapi_decrypt(&rec.key_enc) {
                let clean = dec.trim().to_string();
                if clean.len() >= 12 {
                    let acc = if !rec.account_id.trim().is_empty() {
                        rec.account_id.trim().to_string()
                    } else {
                        env_cf_acc.clone()
                    };
                    cf_tokens.push((clean, acc, rec.model.trim().to_string()));
                }
            }
        }
    }

    let cf_models = [
        ("@cf/meta/llama-3.3-70b-instruct-fp8-fast", 34),
        ("@cf/google/gemma-3-12b-it", 52),
    ];
    for (idx, (tok, mut acc, custom_model)) in cf_tokens.into_iter().enumerate() {
        if acc.is_empty() {
            acc = discover_cloudflare_account_id(&tok);
        }
        let key_num = idx + 1;
        let has_acc = !acc.is_empty();
        let st = if has_acc { "healthy" } else { "disabled" }.to_string();
        let err = if has_acc {
            String::new()
        } else {
            "Thiếu CLOUDFLARE_ACCOUNT_ID trong .env hoặc cấu hình Vault.".to_string()
        };
        if !custom_model.is_empty() {
            let short = custom_model.rsplit('/').next().unwrap_or(&custom_model);
            endpoints.push(ProviderEndpoint {
                endpoint_id: format!("cloudflare#{key_num}:{short}"),
                provider: "cloudflare".to_string(),
                model: custom_model.clone(),
                api_key: tok.clone(),
                account_id: acc.clone(),
                base_url: String::new(),
                priority: 30 + ((idx as i32) * 2),
                status: st.clone(),
                cooldown_until: 0,
                requests: 0,
                successes: 0,
                errors: 0,
                last_error: err.clone(),
                last_latency_ms: 0,
                ewma_latency_ms: 0.0,
            });
        }
        for (model, base_prio) in cf_models {
            if model == custom_model {
                continue;
            }
            let short = model.rsplit('/').next().unwrap_or(model);
            endpoints.push(ProviderEndpoint {
                endpoint_id: format!("cloudflare#{key_num}:{short}"),
                provider: "cloudflare".to_string(),
                model: model.to_string(),
                api_key: tok.clone(),
                account_id: acc.clone(),
                base_url: String::new(),
                priority: base_prio + ((idx as i32) * 2),
                status: st.clone(),
                cooldown_until: 0,
                requests: 0,
                successes: 0,
                errors: 0,
                last_error: err.clone(),
                last_latency_ms: 0,
                ewma_latency_ms: 0.0,
            });
        }
    }

    // OpenAI / OpenRouter / DeepSeek / Custom OpenAI-compatible Pools
    let oai_specs: [(&str, &str, i32); 3] = [
        ("openai", "OPENAI_API_KEY", 20),
        ("openrouter", "OPENROUTER_API_KEY", 26),
        ("deepseek", "DEEPSEEK_API_KEY", 30),
    ];
    for (prov, env_key, base_prio) in oai_specs {
        let mut seen = HashSet::new();
        let mut entries: Vec<(String, String, String)> = Vec::new();
        if let Some(raw) = read_env_value(env_key) {
            for item in split_keys_csv(&raw) {
                if seen.insert(item.clone()) {
                    entries.push((item, default_model_for_provider(prov).to_string(), String::new()));
                }
            }
        }
        for rec in &vault.keys {
            if rec.provider == prov {
                if let Ok(dec) = dpapi_decrypt(&rec.key_enc) {
                    let clean = dec.trim().to_string();
                    if clean.len() >= 12 {
                        let mdl = if rec.model.trim().is_empty() {
                            default_model_for_provider(prov).to_string()
                        } else {
                            rec.model.trim().to_string()
                        };
                        let sig = format!("{clean}:{mdl}");
                        if seen.insert(sig) {
                            entries.push((clean, mdl, rec.base_url.trim().to_string()));
                        }
                    }
                }
            }
        }
        for (idx, (api_key, mdl, burl)) in entries.into_iter().enumerate() {
            endpoints.push(ProviderEndpoint {
                endpoint_id: format!("{prov}#{}:{}", idx + 1, mdl),
                provider: prov.to_string(),
                model: mdl,
                api_key,
                account_id: String::new(),
                base_url: burl,
                priority: base_prio + ((idx as i32) * 2),
                status: "healthy".to_string(),
                cooldown_until: 0,
                requests: 0,
                successes: 0,
                errors: 0,
                last_error: String::new(),
                last_latency_ms: 0,
                ewma_latency_ms: 0.0,
            });
        }
    }

    let mut custom_idx = 0usize;
    for rec in &vault.keys {
        if rec.provider == "custom" {
            if let Ok(dec) = dpapi_decrypt(&rec.key_enc) {
                let clean = dec.trim().to_string();
                let burl = rec.base_url.trim().to_string();
                if clean.len() >= 12 && !burl.is_empty() {
                    custom_idx += 1;
                    let mdl = if rec.model.trim().is_empty() {
                        "gpt-4o-mini".to_string()
                    } else {
                        rec.model.trim().to_string()
                    };
                    endpoints.push(ProviderEndpoint {
                        endpoint_id: format!("custom#{custom_idx}:{mdl}"),
                        provider: "custom".to_string(),
                        model: mdl,
                        api_key: clean,
                        account_id: String::new(),
                        base_url: burl,
                        priority: 36 + ((custom_idx as i32) * 2),
                        status: "healthy".to_string(),
                        cooldown_until: 0,
                        requests: 0,
                        successes: 0,
                        errors: 0,
                        last_error: String::new(),
                        last_latency_ms: 0,
                        ewma_latency_ms: 0.0,
                    });
                }
            }
        }
    }

    endpoints.sort_by_key(|e| e.priority);
    endpoints
}

impl RouterState {
    pub fn new(app_data_dir: Option<PathBuf>) -> Self {
        let vault_dir = resolve_vault_dir(app_data_dir);
        let api_vault_path = vault_dir.join("api_keys.enc.json");
        let vault = read_vault_file(&api_vault_path);
        let env_strat = read_env_value("LLM_ROUTER_STRATEGY").unwrap_or_default();
        let strategy = if vault.strategy == "round_robin" || env_strat.eq_ignore_ascii_case("round_robin") {
            "round_robin".to_string()
        } else {
            "priority".to_string()
        };
        let endpoints = build_endpoints_from_sources(&vault);
        Self {
            inner: Mutex::new(RouterInner {
                strategy,
                rr_index: 0,
                endpoints,
                vault_dir,
            }),
        }
    }

    pub fn collect_decrypted_keys(&self, provider: &str) -> Vec<String> {
        let Ok(guard) = self.inner.lock() else {
            return Vec::new();
        };
        let mut keys = Vec::new();
        let mut seen = HashSet::new();
        for ep in &guard.endpoints {
            if ep.provider.eq_ignore_ascii_case(provider)
                && ep.status != "disabled"
                && !ep.api_key.trim().is_empty()
                && seen.insert(ep.api_key.clone())
            {
                keys.push(ep.api_key.clone());
            }
        }
        keys
    }

    pub fn select_candidates(&self, preferred: Option<&str>, override_gemini_key: Option<&str>) -> Vec<ProviderEndpoint> {
        let Ok(mut guard) = self.inner.lock() else {
            return Vec::new();
        };
        let now = now_unix_sec();
        for ep in &mut guard.endpoints {
            ep.refresh_availability(now);
        }

        let mut avail: Vec<ProviderEndpoint> = guard
            .endpoints
            .iter()
            .filter(|e| e.status == "healthy")
            .cloned()
            .collect();

        // If caller passed an explicit ad-hoc Gemini key not yet in pool, include it as top fallback
        if let Some(ov_key) = override_gemini_key {
            let trimmed = ov_key.trim();
            if trimmed.len() >= 12
                && !trimmed.to_ascii_lowercase().starts_with("your_")
                && !guard.endpoints.iter().any(|e| e.api_key == trimmed)
            {
                avail.insert(
                    0,
                    ProviderEndpoint {
                        endpoint_id: "gemini#override:gemini-3.6-flash".to_string(),
                        provider: "gemini".to_string(),
                        model: "gemini-3.6-flash".to_string(),
                        api_key: trimmed.to_string(),
                        account_id: String::new(),
                        base_url: String::new(),
                        priority: 5,
                        status: "healthy".to_string(),
                        cooldown_until: 0,
                        requests: 0,
                        successes: 0,
                        errors: 0,
                        last_error: String::new(),
                        last_latency_ms: 0,
                        ewma_latency_ms: 0.0,
                    },
                );
            }
        }

        if avail.is_empty() {
            // Pick cooldown endpoints expiring soonest (excluding disabled)
            let mut recovering: Vec<ProviderEndpoint> = guard
                .endpoints
                .iter()
                .filter(|e| e.status != "disabled")
                .cloned()
                .collect();
            recovering.sort_by_key(|e| e.cooldown_until);
            return recovering;
        }

        if guard.strategy == "round_robin" && avail.len() > 1 {
            let idx = guard.rr_index % avail.len();
            guard.rr_index = guard.rr_index.wrapping_add(1);
            let mut rotated = avail[idx..].to_vec();
            rotated.extend_from_slice(&avail[..idx]);
            avail = rotated;
        } else {
            avail.sort_by(|a, b| {
                a.adaptive_score()
                    .partial_cmp(&b.adaptive_score())
                    .unwrap_or(std::cmp::Ordering::Equal)
            });
        }

        if let Some(pref) = preferred.map(|s| s.trim()).filter(|s| !s.is_empty() && *s != "auto" && *s != "9router") {
            let (mut matched, rest): (Vec<_>, Vec<_>) = avail.into_iter().partition(|e| {
                e.endpoint_id.eq_ignore_ascii_case(pref)
                    || e.model.eq_ignore_ascii_case(pref)
                    || e.provider.eq_ignore_ascii_case(pref)
            });
            matched.extend(rest);
            return matched;
        }

        avail
    }

    pub fn record_success(&self, endpoint_id: &str, latency_ms: u64) {
        self.record_response(endpoint_id, latency_ms, latency_ms);
    }

    // Score interactive endpoints by time to first output. Full reply length
    // should not push a responsive model to the back of the next chat.
    fn record_response(&self, endpoint_id: &str, latency_ms: u64, first_output_ms: u64) {
        let Ok(mut guard) = self.inner.lock() else {
            return;
        };
        if let Some(ep) = guard.endpoints.iter_mut().find(|e| e.endpoint_id == endpoint_id) {
            ep.requests += 1;
            ep.successes += 1;
            ep.last_latency_ms = latency_ms;
            ep.ewma_latency_ms = if ep.ewma_latency_ms <= 0.0 {
                first_output_ms as f64
            } else {
                0.7 * ep.ewma_latency_ms + 0.3 * (first_output_ms as f64)
            };
            ep.status = "healthy".to_string();
            ep.cooldown_until = 0;
            ep.last_error.clear();
        }
    }

    pub fn record_failure(&self, endpoint_id: &str, err_msg: &str) {
        let Ok(mut guard) = self.inner.lock() else {
            return;
        };
        let now = now_unix_sec();
        let low = err_msg.to_ascii_lowercase();
        if let Some(ep) = guard.endpoints.iter_mut().find(|e| e.endpoint_id == endpoint_id) {
            ep.requests += 1;
            ep.errors += 1;
            ep.last_error = err_msg.chars().take(180).collect();
            if low.contains("401")
                || low.contains("403")
                || low.contains("api key not valid")
                || low.contains("invalid api key")
                || low.contains("api_key_invalid")
            {
                ep.status = "disabled".to_string();
            } else if low.contains("429")
                || low.contains("resource_exhausted")
                || low.contains("rate_limit")
                || low.contains("quota")
            {
                let cd = if low.contains("per day") || low.contains("daily") {
                    600
                } else {
                    60
                };
                ep.status = "cooldown".to_string();
                ep.cooldown_until = now + cd;
            } else if low.contains("404") || low.contains("not found") {
                ep.status = "cooldown".to_string();
                ep.cooldown_until = now + 300;
            } else {
                ep.status = "cooldown".to_string();
                ep.cooldown_until = now + 30;
            }
        }
    }
}

// ============================================================================
// Cancellation Generation + HTTP Transport Bridge (WinHTTP Client + curl.exe)
// ============================================================================

static ACTIVE_LLM_CANCEL_GEN: AtomicU64 = AtomicU64::new(0);

fn is_turn_cancelled(my_gen: u64) -> bool {
    ACTIVE_LLM_CANCEL_GEN.load(Ordering::Relaxed) != my_gen
}

#[tauri::command]
pub fn router_cancel_active_turn() -> u64 {
    ACTIVE_LLM_CANCEL_GEN.fetch_add(1, Ordering::SeqCst) + 1
}

pub fn is_winhttp_keepalive_active() -> bool {
    #[cfg(windows)]
    {
        winhttp_native::is_available()
    }
    #[cfg(not(windows))]
    {
        false
    }
}

fn parse_http_json_response(raw_text: &str) -> Result<serde_json::Value, String> {
    let trimmed = raw_text.trim();
    if trimmed.is_empty() {
        return Err("Endpoint không phản hồi (body rỗng).".to_string());
    }
    let v: serde_json::Value = serde_json::from_str(trimmed).map_err(|_| {
        format!(
            "Phản hồi không phải JSON hợp lệ: {}",
            trimmed.chars().take(120).collect::<String>()
        )
    })?;

    let error = v.get("error").or_else(|| v.get(0)?.get("error"));
    if let Some(error) = error {
        let err_msg = error["message"].as_str().or_else(|| error.as_str()).unwrap_or("API error");
        let code = error["code"].as_i64()
            .map(|c| c.to_string())
            .or_else(|| error["code"].as_str().map(str::to_owned))
            .or_else(|| error["type"].as_str().map(str::to_owned))
            .or_else(|| error["status"].as_str().map(str::to_owned))
            .unwrap_or_default();
        return Err(format!("HTTP {code}: {err_msg}"));
    }
    if let Some(errs) = v["errors"].as_array() {
        if let Some(first_msg) = errs.first().and_then(|e| e["message"].as_str()) {
            return Err(format!("Cloudflare AI Error: {first_msg}"));
        }
    }
    Ok(v)
}

fn post_http_json_with_headers_cancellable(
    url: &str,
    headers: &[(&str, String)],
    payload_str: &str,
    timeout_secs: &str,
    cancel_gen: Option<u64>,
) -> Result<serde_json::Value, String> {
    if let Some(g) = cancel_gen {
        if is_turn_cancelled(g) {
            return Err("USER_ABORTED".to_string());
        }
    }
    let timeout_ms = timeout_secs.parse::<i32>().unwrap_or(45).clamp(5, 180) * 1000;

    // 1. Primary: Native WinHTTP persistent Keep-Alive session (0 process spawn overhead)
    #[cfg(windows)]
    {
        match winhttp_native::post_bytes_cancellable(
            url,
            headers,
            payload_str.as_bytes(),
            timeout_ms,
            || cancel_gen.map(is_turn_cancelled).unwrap_or(false),
        ) {
            Ok(bytes) if !bytes.is_empty() => {
                let text = String::from_utf8_lossy(&bytes);
                return parse_http_json_response(&text);
            }
            Err(e) if e == "USER_ABORTED" => return Err(e),
            _ => {}
        }
    }

    if let Some(g) = cancel_gen {
        if is_turn_cancelled(g) {
            return Err("USER_ABORTED".to_string());
        }
    }

    // 2. Fallback: curl.exe (with active cancel polling & process kill)
    let mut cmd = Command::new("curl.exe");
    cmd.args([
        "-sS",
        "-m",
        timeout_secs,
        "-X",
        "POST",
        url,
        "-H",
        "Content-Type: application/json",
    ]);
    for (k, v) in headers {
        cmd.arg("-H");
        cmd.arg(format!("{k}: {v}"));
    }
    cmd.args(["--data-binary", "@-"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    apply_no_window(&mut cmd);

    let mut child = cmd
        .spawn()
        .map_err(|e| format!("Không thể khởi chạy curl: {e}"))?;
    if let Some(mut stdin) = child.stdin.take() {
        stdin
            .write_all(payload_str.as_bytes())
            .map_err(|e| format!("Lỗi ghi payload HTTP: {e}"))?;
    }

    let (stdout_bytes, stderr_bytes) = if let Some(g) = cancel_gen {
        let out_pipe = child.stdout.take();
        let err_pipe = child.stderr.take();
        let out_reader = std::thread::spawn(move || {
            let mut buf = Vec::new();
            if let Some(mut r) = out_pipe {
                let _ = std::io::Read::read_to_end(&mut r, &mut buf);
            }
            buf
        });
        let err_reader = std::thread::spawn(move || {
            let mut buf = Vec::new();
            if let Some(mut r) = err_pipe {
                let _ = std::io::Read::read_to_end(&mut r, &mut buf);
            }
            buf
        });
        loop {
            if is_turn_cancelled(g) {
                let _ = child.kill();
                let _ = child.wait();
                return Err("USER_ABORTED".to_string());
            }
            match child.try_wait() {
                Ok(Some(_)) => break,
                Ok(None) => std::thread::sleep(Duration::from_millis(50)),
                Err(e) => {
                    let _ = child.kill();
                    return Err(format!("Lỗi đợi curl HTTP: {e}"));
                }
            }
        }
        let ob = out_reader.join().unwrap_or_default();
        let eb = err_reader.join().unwrap_or_default();
        (ob, eb)
    } else {
        let out = child
            .wait_with_output()
            .map_err(|e| format!("Lỗi đọc phản hồi HTTP: {e}"))?;
        (out.stdout, out.stderr)
    };

    let stdout = String::from_utf8_lossy(&stdout_bytes);
    if stdout.trim().is_empty() {
        let stderr = String::from_utf8_lossy(&stderr_bytes);
        return Err(format!("Endpoint không phản hồi ({stderr})."));
    }
    parse_http_json_response(&stdout)
}

fn post_http_json_with_headers(
    url: &str,
    headers: &[(&str, String)],
    payload_str: &str,
    timeout_secs: &str,
) -> Result<serde_json::Value, String> {
    post_http_json_with_headers_cancellable(url, headers, payload_str, timeout_secs, None)
}

pub(super) fn gemini_thinking(model: &str, budget: u32) -> serde_json::Value {
    if model.starts_with("gemini-3") || model.starts_with("gemini-4") || model == "gemini-helium" {
        let minimal = model == "gemini-3.6-flash" || model == "gemini-3.5-flash-lite";
        let level = if budget == 0 && minimal { "minimal" } else if budget >= 1024 { "medium" } else { "low" };
        serde_json::json!({ "thinkingLevel": level })
    } else {
        serde_json::json!({ "thinkingBudget": budget })
    }
}

fn call_gemini_endpoint(
    ep: &ProviderEndpoint,
    system_prompt: &str,
    messages: &[OllamaMessage],
    json_mode: bool,
    max_output_tokens: u32,
    thinking_budget: Option<u32>,
    timeout_str: &str,
    cancel_gen: Option<u64>,
) -> Result<String, String> {
    let mut contents: Vec<serde_json::Value> = Vec::new();
    for m in messages {
        if m.content.trim().is_empty() || m.role == "system" {
            continue;
        }
        let role = if m.role == "assistant" { "model" } else { "user" };
        contents.push(serde_json::json!({
            "role": role,
            "parts": [{ "text": m.content }]
        }));
    }
    if contents.is_empty() {
        contents.push(serde_json::json!({
            "role": "user",
            "parts": [{ "text": "Xin chào" }]
        }));
    }

    let temp = if json_mode { 0.2 } else { 0.55 };
    let mut gen_map = serde_json::Map::new();
    gen_map.insert("temperature".to_string(), serde_json::json!(temp));
    gen_map.insert("maxOutputTokens".to_string(), serde_json::json!(max_output_tokens));
    if json_mode {
        gen_map.insert(
            "responseMimeType".to_string(),
            serde_json::json!("application/json"),
        );
    }
    if let Some(tb) = thinking_budget {
        gen_map.insert(
            "thinkingConfig".to_string(),
            gemini_thinking(&ep.model, tb),
        );
    }

    let payload = serde_json::json!({
        "system_instruction": { "parts": [{ "text": system_prompt }] },
        "contents": contents,
        "generationConfig": serde_json::Value::Object(gen_map)
    });

    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        ep.model, ep.api_key
    );

    match post_http_json_with_headers_cancellable(&url, &[], &payload.to_string(), timeout_str, cancel_gen) {
        Ok(v) => {
            if let Some((text, finish_reason)) = parse_gemini_candidate_text(&v) {
                if finish_reason == "MAX_TOKENS"
                    && json_mode
                    && serde_json::from_str::<serde_json::Value>(&text).is_err()
                {
                    return Err(format!("MAX_TOKENS cắt ngang JSON trên {}", ep.model));
                }
                return Ok(text);
            }
            Err(format!("Gemini ({}) không trả về nội dung.", ep.model))
        }
        Err(e) => {
            if e == "USER_ABORTED" {
                return Err(e);
            }
            let low = e.to_ascii_lowercase();
            if low.contains("thinking") || low.contains("responsemimetype") || low.contains("unknown name") {
                let simple_payload = serde_json::json!({
                    "system_instruction": { "parts": [{ "text": system_prompt }] },
                    "contents": contents,
                    "generationConfig": {
                        "temperature": temp,
                        "maxOutputTokens": max_output_tokens.min(8192)
                    }
                });
                let v2 = post_http_json_with_headers_cancellable(&url, &[], &simple_payload.to_string(), timeout_str, cancel_gen)?;
                if let Some((t2, _)) = parse_gemini_candidate_text(&v2) {
                    return Ok(t2);
                }
            }
            Err(e)
        }
    }
}

fn call_openai_compat_endpoint(
    ep: &ProviderEndpoint,
    base_url: &str,
    system_prompt: &str,
    messages: &[OllamaMessage],
    json_mode: bool,
    max_output_tokens: u32,
    timeout_str: &str,
    cancel_gen: Option<u64>,
) -> Result<String, String> {
    let mut oai_msgs: Vec<serde_json::Value> = Vec::new();
    if !system_prompt.trim().is_empty() {
        oai_msgs.push(serde_json::json!({
            "role": "system",
            "content": system_prompt
        }));
    }
    for m in messages {
        if m.content.trim().is_empty() || m.role == "system" {
            continue;
        }
        let mut content = m.content.clone();
        if ep.provider == "groq" && content.len() > 6000 {
            content = format!("{}... [truncated]", content.chars().take(5800).collect::<String>());
        }
        oai_msgs.push(serde_json::json!({
            "role": if m.role == "assistant" { "assistant" } else { "user" },
            "content": content
        }));
    }
    if oai_msgs.len() <= 1 {
        oai_msgs.push(serde_json::json!({ "role": "user", "content": "Xin chào" }));
    }

    let mut body = serde_json::Map::new();
    body.insert("model".to_string(), serde_json::json!(ep.model));
    body.insert("messages".to_string(), serde_json::Value::Array(oai_msgs));
    body.insert(
        "temperature".to_string(),
        serde_json::json!(if json_mode { 0.2 } else { 0.55 }),
    );
    body.insert(
        "max_tokens".to_string(),
        serde_json::json!(max_output_tokens.min(8192)),
    );
    if json_mode && ep.provider == "groq" {
        body.insert(
            "response_format".to_string(),
            serde_json::json!({ "type": "json_object" }),
        );
    }

    let headers = [("Authorization", format!("Bearer {}", ep.api_key))];
    let v = post_http_json_with_headers_cancellable(
        base_url,
        &headers,
        &serde_json::Value::Object(body).to_string(),
        timeout_str,
        cancel_gen,
    )?;

    let text = v["choices"][0]["message"]["content"]
        .as_str()
        .or_else(|| v["result"]["response"].as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    if text.is_empty() {
        return Err(format!("{} ({}) trả về chuỗi rỗng.", ep.provider, ep.model));
    }
    Ok(text)
}

fn call_provider_endpoint(
    ep: &ProviderEndpoint,
    system_prompt: &str,
    messages: &[OllamaMessage],
    json_mode: bool,
    max_output_tokens: u32,
    thinking_budget: Option<u32>,
    timeout_str: &str,
    cancel_gen: Option<u64>,
) -> Result<String, String> {
    match ep.provider.as_str() {
        "gemini" => call_gemini_endpoint(
            ep,
            system_prompt,
            messages,
            json_mode,
            max_output_tokens,
            thinking_budget,
            timeout_str,
            cancel_gen,
        ),
        "groq" => call_openai_compat_endpoint(
            ep,
            "https://api.groq.com/openai/v1/chat/completions",
            system_prompt,
            messages,
            json_mode,
            max_output_tokens,
            timeout_str,
            cancel_gen,
        ),
        "cloudflare" => {
            if ep.account_id.trim().is_empty() {
                Err("Thiếu CLOUDFLARE_ACCOUNT_ID".to_string())
            } else {
                let cf_url = format!(
                    "https://api.cloudflare.com/client/v4/accounts/{}/ai/v1/chat/completions",
                    ep.account_id.trim()
                );
                call_openai_compat_endpoint(
                    ep,
                    &cf_url,
                    system_prompt,
                    messages,
                    json_mode,
                    max_output_tokens,
                    timeout_str,
                    cancel_gen,
                )
            }
        }
        "openai" => call_openai_compat_endpoint(
            ep,
            "https://api.openai.com/v1/chat/completions",
            system_prompt,
            messages,
            json_mode,
            max_output_tokens,
            timeout_str,
            cancel_gen,
        ),
        "openrouter" => call_openai_compat_endpoint(
            ep,
            "https://openrouter.ai/api/v1/chat/completions",
            system_prompt,
            messages,
            json_mode,
            max_output_tokens,
            timeout_str,
            cancel_gen,
        ),
        "deepseek" => call_openai_compat_endpoint(
            ep,
            "https://api.deepseek.com/v1/chat/completions",
            system_prompt,
            messages,
            json_mode,
            max_output_tokens,
            timeout_str,
            cancel_gen,
        ),
        "custom" => {
            if ep.base_url.trim().is_empty() {
                Err("Thiếu Base URL cho Custom OpenAI-Compatible Endpoint.".to_string())
            } else {
                let url = normalize_openai_chat_url(&ep.base_url);
                call_openai_compat_endpoint(
                    ep,
                    &url,
                    system_prompt,
                    messages,
                    json_mode,
                    max_output_tokens,
                    timeout_str,
                    cancel_gen,
                )
            }
        }
        other => Err(format!("Provider không hỗ trợ: {other}")),
    }
}

pub fn execute_9router_sync(
    router: &RouterState,
    preferred: Option<&str>,
    override_api_key: Option<&str>,
    system_prompt: &str,
    messages: &[OllamaMessage],
    json_mode: bool,
    max_output_tokens: u32,
    thinking_budget: Option<u32>,
) -> Result<RouterChatResponse, String> {
    let candidates = router.select_candidates(preferred, override_api_key);
    if candidates.is_empty() {
        return Err(
            "Chưa có API Key nào khả dụng trong 9Router (.env hoặc DPAPI Vault). Hãy thêm API Key trong Studio 3D -> AI.".to_string(),
        );
    }

    let timeout_str = if json_mode || max_output_tokens >= 12000 {
        "90"
    } else {
        "45"
    };

    let mut last_err = String::new();
    for (idx, ep) in candidates.iter().enumerate() {
        let t0 = Instant::now();
        let res = call_provider_endpoint(
            ep,
            system_prompt,
            messages,
            json_mode,
            max_output_tokens,
            thinking_budget,
            timeout_str,
            None,
        );

        let elapsed_ms = t0.elapsed().as_millis() as u64;
        match res {
            Ok(reply) => {
                router.record_success(&ep.endpoint_id, elapsed_ms);
                return Ok(RouterChatResponse {
                    reply,
                    provider: ep.provider.clone(),
                    model: ep.model.clone(),
                    endpoint_id: ep.endpoint_id.clone(),
                    latency_ms: elapsed_ms,
                    rotated_attempts: idx,
                });
            }
            Err(err) => {
                router.record_failure(&ep.endpoint_id, &err);
                last_err = format!("[{}] {}", ep.endpoint_id, err);
            }
        }
    }

    Err(if last_err.is_empty() {
        "Tất cả endpoint trong 9Router đều đang quá tải hoặc lỗi kết nối.".to_string()
    } else {
        format!("9Router đã thử xoay vòng {} endpoint nhưng đều lỗi. Cuối cùng: {}", candidates.len(), last_err)
    })
}

fn collect_status_snapshot(guard: &mut RouterInner) -> RouterStatusPayload {
    let now = now_unix_sec();
    let endpoints: Vec<PublicEndpointStatus> = guard
        .endpoints
        .iter_mut()
        .map(|e| e.to_public(now))
        .collect();
    let healthy_endpoints = endpoints.iter().filter(|e| e.status == "healthy").count();
    let vault_file = read_vault_file(&guard.vault_dir.join("api_keys.enc.json"));
    let vault_keys = vault_file
        .keys
        .into_iter()
        .map(|k| PublicVaultKeyInfo {
            id: k.id,
            provider: k.provider,
            label: k.label,
            masked_key: k.masked_key,
            encryption: if k.key_enc.starts_with("dpapi:") {
                "Windows DPAPI".to_string()
            } else {
                "Base64".to_string()
            },
            account_id: k.account_id,
            model: k.model,
            base_url: k.base_url,
            created_at: k.created_at,
        })
        .collect();

    RouterStatusPayload {
        strategy: guard.strategy.clone(),
        total_endpoints: endpoints.len(),
        healthy_endpoints,
        endpoints,
        vault_keys,
    }
}

#[tauri::command]
pub fn router_get_status(router: State<'_, RouterState>) -> Result<RouterStatusPayload, String> {
    let mut guard = router.inner.lock().map_err(|e| e.to_string())?;
    Ok(collect_status_snapshot(&mut guard))
}

#[tauri::command]
pub fn router_reload_pool(router: State<'_, RouterState>) -> Result<RouterStatusPayload, String> {
    let mut guard = router.inner.lock().map_err(|e| e.to_string())?;
    let vault = read_vault_file(&guard.vault_dir.join("api_keys.enc.json"));
    if vault.strategy == "round_robin" || vault.strategy == "priority" {
        guard.strategy = vault.strategy.clone();
    }
    guard.endpoints = build_endpoints_from_sources(&vault);
    Ok(collect_status_snapshot(&mut guard))
}

#[tauri::command]
pub fn router_set_strategy(
    router: State<'_, RouterState>,
    strategy: String,
) -> Result<RouterStatusPayload, String> {
    let clean = strategy.trim().to_ascii_lowercase();
    if clean != "priority" && clean != "round_robin" {
        return Err("Chiến lược 9Router chỉ hỗ trợ 'priority' hoặc 'round_robin'.".to_string());
    }
    let mut guard = router.inner.lock().map_err(|e| e.to_string())?;
    let path = guard.vault_dir.join("api_keys.enc.json");
    let mut vault = read_vault_file(&path);
    vault.strategy = clean.clone();
    write_vault_file(&path, &vault)?;
    guard.strategy = clean;
    Ok(collect_status_snapshot(&mut guard))
}

#[tauri::command]
pub fn router_add_api_keys(
    router: State<'_, RouterState>,
    provider: String,
    raw_keys: String,
    label: Option<String>,
    account_id: Option<String>,
    model: Option<String>,
    base_url: Option<String>,
) -> Result<RouterStatusPayload, String> {
    let prov = provider.trim().to_ascii_lowercase();
    if !is_supported_provider(&prov) {
        return Err(
            "Provider chỉ hỗ trợ: gemini, groq, cloudflare, openai, openrouter, deepseek hoặc custom."
                .to_string(),
        );
    }
    let clean_base_url = base_url.unwrap_or_default().trim().to_string();
    if prov == "custom"
        && !clean_base_url.starts_with("http://")
        && !clean_base_url.starts_with("https://")
    {
        return Err("Custom Provider yêu cầu Base URL hợp lệ (bắt đầu bằng http:// hoặc https://).".to_string());
    }
    let parts = split_keys_csv(&raw_keys);
    if parts.is_empty() {
        return Err("Vui lòng nhập ít nhất 1 API Key hợp lệ (>= 12 ký tự).".to_string());
    }

    let clean_model = model.unwrap_or_default().trim().to_string();
    let mut guard = router.inner.lock().map_err(|e| e.to_string())?;
    let path = guard.vault_dir.join("api_keys.enc.json");
    let mut vault = read_vault_file(&path);
    let existing_hashes: HashSet<String> = vault.keys.iter().map(|k| k.key_hash.clone()).collect();
    let now = now_unix_sec();
    let base_label = label.unwrap_or_default().trim().to_string();
    let mut cf_acc = account_id.unwrap_or_default().trim().to_string();
    if prov == "cloudflare" && cf_acc.is_empty() {
        cf_acc = discover_cloudflare_account_id(&parts[0]);
    }

    for (idx, k) in parts.iter().enumerate() {
        let digest = sha256_bytes(format!("{prov}:{k}:{clean_model}:{clean_base_url}").as_bytes());
        let khash: String = digest.iter().take(8).map(|b| format!("{b:02x}")).collect();
        if existing_hashes.contains(&khash) {
            continue;
        }
        let enc = dpapi_encrypt(k)?;
        let item_label = if !base_label.is_empty() {
            if parts.len() > 1 {
                format!("{base_label} #{}", idx + 1)
            } else {
                base_label.clone()
            }
        } else {
            let count = vault.keys.iter().filter(|x| x.provider == prov).count() + 1;
            format!("{} Vault #{count}", prov.to_uppercase())
        };
        vault.keys.push(StoredApiKeyRecord {
            id: format!("vk_{}_{}", &khash[..10], now % 100_000),
            provider: prov.clone(),
            label: item_label,
            masked_key: mask_api_key(k),
            key_hash: khash,
            key_enc: enc,
            account_id: cf_acc.clone(),
            model: clean_model.clone(),
            base_url: clean_base_url.clone(),
            created_at: now,
        });
    }

    write_vault_file(&path, &vault)?;
    guard.endpoints = build_endpoints_from_sources(&vault);
    Ok(collect_status_snapshot(&mut guard))
}

#[tauri::command]
pub async fn router_test_api_key(
    router: State<'_, RouterState>,
    key_id: Option<String>,
    provider: Option<String>,
    api_key: Option<String>,
    model: Option<String>,
    account_id: Option<String>,
    base_url: Option<String>,
) -> Result<RouterKeyTestResult, String> {
    let mut prov = provider.unwrap_or_default().trim().to_ascii_lowercase();
    let mut raw_key = api_key.unwrap_or_default().trim().to_string();
    let mut mdl = model.unwrap_or_default().trim().to_string();
    let mut acc = account_id.unwrap_or_default().trim().to_string();
    let mut burl = base_url.unwrap_or_default().trim().to_string();

    if let Some(kid) = key_id.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        let vault = {
            let guard = router.inner.lock().map_err(|e| e.to_string())?;
            read_vault_file(&guard.vault_dir.join("api_keys.enc.json"))
        };
        let rec = vault
            .keys
            .into_iter()
            .find(|k| k.id == kid)
            .ok_or_else(|| format!("Không tìm thấy API Key '{kid}' trong DPAPI Vault."))?;
        prov = rec.provider.trim().to_ascii_lowercase();
        raw_key = dpapi_decrypt(&rec.key_enc)?;
        if mdl.is_empty() {
            mdl = rec.model.trim().to_string();
        }
        if acc.is_empty() {
            acc = rec.account_id.trim().to_string();
        }
        if burl.is_empty() {
            burl = rec.base_url.trim().to_string();
        }
    }

    if !is_supported_provider(&prov) {
        return Ok(RouterKeyTestResult {
            ok: false,
            provider: prov,
            model: mdl,
            latency_ms: 0,
            reply_preview: String::new(),
            error: "Provider chưa hợp lệ.".to_string(),
            resolved_account_id: acc,
        });
    }
    if raw_key.len() < 12 {
        return Ok(RouterKeyTestResult {
            ok: false,
            provider: prov,
            model: mdl,
            latency_ms: 0,
            reply_preview: String::new(),
            error: "API Key quá ngắn hoặc bị trống.".to_string(),
            resolved_account_id: acc,
        });
    }
    if mdl.is_empty() {
        mdl = default_model_for_provider(&prov).to_string();
    }

    let mdl_ret = mdl.clone();
    let t0 = Instant::now();
    let res_pair = tauri::async_runtime::spawn_blocking(move || {
        let mut resolved_acc = acc;
        if prov == "cloudflare" && resolved_acc.is_empty() {
            resolved_acc = discover_cloudflare_account_id(&raw_key);
        }
        if prov == "cloudflare" && resolved_acc.is_empty() {
            return (
                resolved_acc,
                prov,
                Err("Không tìm thấy Cloudflare Account ID. Hãy điền tay Account ID.".to_string()),
            );
        }
        let ep = ProviderEndpoint {
            endpoint_id: format!("test#{prov}:{mdl}"),
            provider: prov,
            model: mdl,
            api_key: raw_key,
            account_id: resolved_acc.clone(),
            base_url: burl,
            priority: 1,
            status: "healthy".to_string(),
            cooldown_until: 0,
            requests: 0,
            successes: 0,
            errors: 0,
            last_error: String::new(),
            last_latency_ms: 0,
            ewma_latency_ms: 0.0,
        };
        let msgs = vec![OllamaMessage {
            role: "user".to_string(),
            content: "Reply with exactly OK".to_string(),
        }];
        let call_res = call_provider_endpoint(
            &ep,
            "You are a concise health-check responder.",
            &msgs,
            false,
            32,
            if ep.provider == "gemini" { Some(0) } else { None },
            "15",
            None,
        );
        (resolved_acc, ep.provider, call_res)
    })
    .await
    .map_err(|e| format!("Lỗi luồng kiểm tra API Key: {e}"))?;

    let latency_ms = t0.elapsed().as_millis() as u64;
    let (resolved_acc, final_prov, call_res) = res_pair;
    match call_res {
        Ok(reply) => Ok(RouterKeyTestResult {
            ok: true,
            provider: final_prov,
            model: mdl_ret,
            latency_ms,
            reply_preview: reply.chars().take(120).collect(),
            error: String::new(),
            resolved_account_id: resolved_acc,
        }),
        Err(err) => Ok(RouterKeyTestResult {
            ok: false,
            provider: final_prov,
            model: mdl_ret,
            latency_ms,
            reply_preview: String::new(),
            error: err,
            resolved_account_id: resolved_acc,
        }),
    }
}

#[tauri::command]
pub fn router_delete_api_key(
    router: State<'_, RouterState>,
    key_id: String,
) -> Result<RouterStatusPayload, String> {
    let target = key_id.trim();
    let mut guard = router.inner.lock().map_err(|e| e.to_string())?;
    let path = guard.vault_dir.join("api_keys.enc.json");
    let mut vault = read_vault_file(&path);
    vault.keys.retain(|k| k.id != target);
    write_vault_file(&path, &vault)?;
    guard.endpoints = build_endpoints_from_sources(&vault);
    Ok(collect_status_snapshot(&mut guard))
}

#[tauri::command]
pub async fn ask_9router(
    router: State<'_, RouterState>,
    preferred: Option<String>,
    api_key: Option<String>,
    system_prompt: String,
    messages: Vec<OllamaMessage>,
    json_mode: Option<bool>,
    max_output_tokens: Option<u32>,
    thinking_budget: Option<u32>,
) -> Result<RouterChatResponse, String> {
    let use_json = json_mode.unwrap_or(false);
    let cacheable = is_prompt_cacheable(&messages);
    let cache_key = if cacheable {
        Some(hash_prompt_cache_key(
            preferred.as_deref(),
            &system_prompt,
            &messages,
            use_json,
        ))
    } else {
        None
    };
    if let Some(ck) = cache_key {
        if let Some((cached_reply, cached_provider, cached_model)) = lookup_prompt_cache(ck) {
            return Ok(RouterChatResponse {
                reply: cached_reply,
                provider: format!("{cached_provider}(cache)"),
                model: cached_model,
                endpoint_id: "prompt-cache".to_string(),
                latency_ms: 0,
                rotated_attempts: 0,
            });
        }
    }
    let input_chars = system_prompt.len()
        + messages.iter().map(|m| m.content.len()).sum::<usize>();
    let out_toks = max_output_tokens
        .unwrap_or(if use_json { 16384 } else { 8192 })
        .clamp(512, 32768);
    // Default fast-thinking (0) for normal chat; keep 1024 only for heavy JSON/large generation
    let effective_thinking = thinking_budget.or_else(|| {
        if use_json || out_toks > 8192 {
            Some(1024)
        } else {
            Some(0)
        }
    });

    // Clone Arc-like snapshot via unsafe-free scoped execution using tauri State
    // Note: execute_9router_sync only locks Mutex briefly to select & record metrics
    let candidates: Vec<_> = router.select_candidates(preferred.as_deref(), api_key.as_deref())
        .into_iter().filter(|ep| ep.status == "healthy").collect();
    if candidates.is_empty() {
        return Err(
            "Chưa có API Key nào khả dụng trong 9Router (.env hoặc DPAPI Vault). Hãy thêm GEMINI_API_KEY / GROQ_API_KEY trong Studio 3D -> AI.".to_string(),
        );
    }

    let timeout_str = if use_json || out_toks >= 12000 { "90" } else { "45" };
    let my_gen = ACTIVE_LLM_CANCEL_GEN.load(Ordering::Relaxed);
    let mut last_err = String::new();

    for (idx, ep) in candidates.into_iter().enumerate() {
        if is_turn_cancelled(my_gen) {
            return Err("USER_ABORTED".to_string());
        }
        let ep_clone = ep.clone();
        let sys_clone = system_prompt.clone();
        let msgs_clone = messages.clone();
        let t0 = Instant::now();

        let call_res = tauri::async_runtime::spawn_blocking(move || {
            call_provider_endpoint(
                &ep_clone,
                &sys_clone,
                &msgs_clone,
                use_json,
                out_toks,
                effective_thinking,
                timeout_str,
                Some(my_gen),
            )
        })
        .await
        .map_err(|e| format!("Lỗi luồng 9Router: {e}"))?;

        let elapsed_ms = t0.elapsed().as_millis() as u64;
        match call_res {
            Ok(reply) => {
                router.record_success(&ep.endpoint_id, elapsed_ms);
                record_llm_telemetry_event(&ep.provider, true, elapsed_ms, input_chars, reply.len());
                if let Some(ck) = cache_key {
                    let est_toks = estimate_tokens_from_chars(input_chars + reply.len());
                    store_prompt_cache(ck, &reply, &ep.provider, &ep.model, est_toks);
                }
                return Ok(RouterChatResponse {
                    reply,
                    provider: ep.provider,
                    model: ep.model,
                    endpoint_id: ep.endpoint_id,
                    latency_ms: elapsed_ms,
                    rotated_attempts: idx,
                });
            }
            Err(err) => {
                if err == "USER_ABORTED" || is_turn_cancelled(my_gen) {
                    return Err("USER_ABORTED".to_string());
                }
                record_llm_telemetry_event(&ep.provider, false, elapsed_ms, input_chars, 0);
                if request_rejected(&err.to_ascii_lowercase()) {
                    return Err(format!("[ROUTER_REJECTED] {err}"));
                }
                router.record_failure(&ep.endpoint_id, &err);
                last_err = format!("[{}] {}", ep.endpoint_id, err);
            }
        }
    }

    Err(format!("9Router đã thử xoay vòng tất cả endpoint nhưng đều lỗi: {last_err}"))
}

fn load_vision_parts_from_paths(image_paths: &[String]) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for raw_path in image_paths.iter().take(3) {
        let p = std::path::Path::new(raw_path.trim());
        if !p.is_file() {
            continue;
        }
        let Ok(meta) = std::fs::metadata(p) else {
            continue;
        };
        if meta.len() == 0 || meta.len() > 4 * 1024 * 1024 {
            continue;
        }
        let Ok(bytes) = std::fs::read(p) else {
            continue;
        };
        let ext = p
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("png")
            .to_ascii_lowercase();
        let mime = match ext.as_str() {
            "jpg" | "jpeg" => "image/jpeg",
            "webp" => "image/webp",
            "gif" => "image/gif",
            _ => "image/png",
        };
        out.push((mime.to_string(), b64_encode(&bytes)));
    }
    out
}

fn sanitize_schema_for_gemini(val: &serde_json::Value) -> serde_json::Value {
    match val {
        serde_json::Value::Object(map) => {
            let mut clean = serde_json::Map::new();
            for (k, v) in map {
                if matches!(
                    k.as_str(),
                    "additionalProperties" | "$schema" | "default" | "title" | "examples"
                ) {
                    continue;
                }
                clean.insert(k.clone(), sanitize_schema_for_gemini(v));
            }
            if !clean.contains_key("type") && clean.contains_key("properties") {
                clean.insert("type".to_string(), serde_json::json!("object"));
            }
            serde_json::Value::Object(clean)
        }
        serde_json::Value::Array(arr) => {
            serde_json::Value::Array(arr.iter().map(sanitize_schema_for_gemini).collect())
        }
        other => other.clone(),
    }
}

fn build_gemini_tools_payload(tools: &[RouterToolDecl]) -> serde_json::Value {
    let decls: Vec<serde_json::Value> = tools
        .iter()
        .take(24)
        .map(|t| {
            let params = if t.parameters.as_object().map(|m| !m.is_empty()).unwrap_or(false) {
                sanitize_schema_for_gemini(&t.parameters)
            } else {
                serde_json::json!({ "type": "object", "properties": {} })
            };
            serde_json::json!({
                "name": t.name,
                "description": t.description.chars().take(280).collect::<String>(),
                "parameters": params
            })
        })
        .collect();
    serde_json::json!([{ "function_declarations": decls }])
}

fn build_openai_tools_payload(tools: &[RouterToolDecl]) -> serde_json::Value {
    let arr: Vec<serde_json::Value> = tools
        .iter()
        .take(24)
        .map(|t| {
            let params = if t.parameters.as_object().map(|m| !m.is_empty()).unwrap_or(false) {
                t.parameters.clone()
            } else {
                serde_json::json!({ "type": "object", "properties": {} })
            };
            serde_json::json!({
                "type": "function",
                "function": {
                    "name": t.name,
                    "description": t.description.chars().take(280).collect::<String>(),
                    "parameters": params
                }
            })
        })
        .collect();
    serde_json::Value::Array(arr)
}

// A transport chunk may end inside a Vietnamese UTF-8 code point.
fn next_sse_line(buffer: &mut Vec<u8>) -> Option<String> {
    let end = buffer.iter().position(|&byte| byte == b'\n')?;
    let line = String::from_utf8_lossy(&buffer[..end]).trim().to_owned();
    buffer.drain(..=end);
    Some(line)
}

fn parse_gemini_parts_from_value(
    v: &serde_json::Value,
    out_text: &mut String,
    out_calls: &mut Vec<RouterToolCall>,
    on_token: &mut Option<&mut dyn FnMut(&str)>,
) {
    let Some(parts) = v["candidates"][0]["content"]["parts"].as_array() else {
        return;
    };
    for part in parts {
        if part.get("thought").and_then(|b| b.as_bool()).unwrap_or(false) {
            continue;
        }
        if let Some(txt) = part["text"].as_str() {
            if !txt.is_empty() {
                out_text.push_str(txt);
                if let Some(cb) = on_token.as_mut() {
                    cb(txt);
                }
            }
        }
        if let Some(fc) = part.get("functionCall").and_then(|f| f.as_object()) {
            if let Some(name) = fc.get("name").and_then(|n| n.as_str()) {
                let args = fc
                    .get("args")
                    .cloned()
                    .unwrap_or_else(|| serde_json::json!({}));
                let call_id = format!("fc_{}_{}", out_calls.len() + 1, name);
                out_calls.push(RouterToolCall {
                    id: call_id,
                    name: name.to_string(),
                    args,
                });
            }
        }
    }
}

struct AgentCallOutcome {
    reply: String,
    tool_calls: Vec<RouterToolCall>,
    used_native_tools: bool,
    streamed: bool,
    transport: String,
}

// A single attempt owns a single HTTP request. Some compatible servers return
// ordinary JSON even with stream=true. Decode that response without reposting.
#[derive(Default)]
struct AgentStream {
    pending: Vec<u8>,
    raw: Vec<u8>,
    saw_data: bool,
}

impl AgentStream {
    fn feed(&mut self, bytes: &[u8], emit: &mut impl FnMut(serde_json::Value)) -> Result<(), String> {
        if !self.saw_data {
            self.raw.extend_from_slice(bytes);
        }
        self.pending.extend_from_slice(bytes);
        while let Some(line) = next_sse_line(&mut self.pending) {
            let Some(data) = line.strip_prefix("data:") else { continue };
            self.saw_data = true;
            self.raw.clear();
            let data = data.trim();
            if data.is_empty() || data == "[DONE]" { continue; }
            emit(parse_http_json_response(data)?);
        }
        Ok(())
    }

    fn finish(mut self, emit: &mut impl FnMut(serde_json::Value)) -> Result<Option<serde_json::Value>, String> {
        if !self.pending.is_empty() {
            self.feed(b"\n", emit)?;
        }
        if self.saw_data { return Ok(None); }
        parse_http_json_response(&String::from_utf8_lossy(&self.raw)).map(Some)
    }
}

fn agent_request(
    url: &str, headers: &[(&str, String)], payload: String, timeout: &str,
    stream: bool, attempt: &AgentAttempt, mut emit: impl FnMut(serde_json::Value),
) -> Result<Option<serde_json::Value>, String> {
    #[cfg(windows)]
    if winhttp_native::is_available() {
        let mut decoder = AgentStream::default();
        let mut result = Ok(());
        winhttp_native::post_streaming_cancellable(
            url, headers, payload.as_bytes(), timeout.parse::<i32>().unwrap_or(20) * 1000,
            || attempt.cancelled(),
            |bytes| {
                if !stream {
                    decoder.raw.extend_from_slice(bytes);
                } else if result.is_ok() {
                    result = decoder.feed(bytes, &mut emit);
                }
            },
        )?;
        result?;
        return decoder.finish(&mut emit);
    }
    post_http_json_with_headers_cancellable(url, headers, &payload, timeout, Some(attempt.generation)).map(Some)
}

fn call_gemini_agent_endpoint(
    ep: &ProviderEndpoint,
    system_prompt: &str,
    messages: &[OllamaMessage],
    tools: &[RouterToolDecl],
    vision_parts: &[(String, String)],
    max_output_tokens: u32,
    thinking_budget: Option<u32>,
    json_mode: bool,
    timeout_str: &str,
    stream_tokens: bool,
    cancel_gen: &AgentAttempt,
    mut on_token: Option<&mut dyn FnMut(&str)>,
) -> Result<AgentCallOutcome, String> {
    let mut contents: Vec<serde_json::Value> = Vec::new();
    for m in messages {
        if m.content.trim().is_empty() || m.role == "system" {
            continue;
        }
        let role = if m.role == "assistant" { "model" } else { "user" };
        contents.push(serde_json::json!({
            "role": role,
            "parts": [{ "text": m.content }]
        }));
    }
    if contents.is_empty() {
        contents.push(serde_json::json!({
            "role": "user",
            "parts": [{ "text": "Xin chào" }]
        }));
    }
    // Attach Vision Feedback images to the latest user message
    if !vision_parts.is_empty() {
        if let Some(last_user) = contents.iter_mut().rev().find(|c| c["role"] == "user") {
            if let Some(parts_arr) = last_user["parts"].as_array_mut() {
                for (mime, b64) in vision_parts {
                    parts_arr.push(serde_json::json!({
                        "inline_data": { "mime_type": mime, "data": b64 }
                    }));
                }
            }
        }
    }

    let mut gen_map = serde_json::Map::new();
    gen_map.insert("temperature".to_string(), serde_json::json!(0.45));
    gen_map.insert("maxOutputTokens".to_string(), serde_json::json!(max_output_tokens));
    if json_mode && tools.is_empty() {
        gen_map.insert("responseMimeType".to_string(), serde_json::json!("application/json"));
    }
    if let Some(tb) = thinking_budget {
        gen_map.insert(
            "thinkingConfig".to_string(),
            gemini_thinking(&ep.model, tb),
        );
    }

    let has_tools = !tools.is_empty();
    let mut body = serde_json::Map::new();
    body.insert(
        "system_instruction".to_string(),
        serde_json::json!({ "parts": [{ "text": system_prompt }] }),
    );
    body.insert("contents".to_string(), serde_json::Value::Array(contents));
    body.insert("generationConfig".to_string(), serde_json::Value::Object(gen_map));
    if has_tools {
        body.insert("tools".to_string(), build_gemini_tools_payload(tools));
    }

    let stream = stream_tokens && is_winhttp_keepalive_active();
    let method = if stream { "streamGenerateContent?alt=sse&" } else { "generateContent?" };
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:{}key={}",
        ep.model, method, ep.api_key
    );
    let mut full_text = String::new();
    let mut tool_calls = Vec::new();
    let mut decode = |v: serde_json::Value| {
        parse_gemini_parts_from_value(&v, &mut full_text, &mut tool_calls, &mut on_token);
    };
    let json = agent_request(
        &url, &[], serde_json::Value::Object(body).to_string(), timeout_str, stream, cancel_gen, &mut decode,
    )?;
    let streamed = json.is_none();
    if let Some(v) = json { decode(v); }
    if full_text.trim().is_empty() && tool_calls.is_empty() {
        return Err(format!("Gemini ({}) không trả về nội dung.", ep.model));
    }
    Ok(AgentCallOutcome {
        reply: full_text.trim().to_string(), tool_calls, used_native_tools: has_tools, streamed,
        transport: agent_transport(streamed).to_string(),
    })
}

fn agent_transport(streamed: bool) -> &'static str {
    if streamed { "winhttp-sse" } else if is_winhttp_keepalive_active() { "winhttp-keepalive" } else { "curl" }
}

fn call_openai_compat_agent_endpoint(
    ep: &ProviderEndpoint,
    base_url: &str,
    system_prompt: &str,
    messages: &[OllamaMessage],
    tools: &[RouterToolDecl],
    vision_parts: &[(String, String)],
    max_output_tokens: u32,
    json_mode: bool,
    timeout_str: &str,
    stream_tokens: bool,
    cancel_gen: &AgentAttempt,
    mut on_token: Option<&mut dyn FnMut(&str)>,
) -> Result<AgentCallOutcome, String> {
    let mut oai_msgs: Vec<serde_json::Value> = Vec::new();
    if !system_prompt.trim().is_empty() {
        oai_msgs.push(serde_json::json!({ "role": "system", "content": system_prompt }));
    }
    let last_user_idx = messages.iter().rposition(|m| m.role == "user");
    for (idx, m) in messages.iter().enumerate() {
        if m.content.trim().is_empty() || m.role == "system" {
            continue;
        }
        let mut content = m.content.clone();
        if ep.provider == "groq" && content.len() > 6000 {
            content = format!("{}... [truncated]", content.chars().take(5800).collect::<String>());
        }
        if Some(idx) == last_user_idx && !vision_parts.is_empty() && ep.provider != "groq" {
            let mut parts = vec![serde_json::json!({ "type": "text", "text": content })];
            for (mime, b64) in vision_parts {
                parts.push(serde_json::json!({
                    "type": "image_url",
                    "image_url": { "url": format!("data:{mime};base64,{b64}") }
                }));
            }
            oai_msgs.push(serde_json::json!({ "role": "user", "content": parts }));
        } else {
            oai_msgs.push(serde_json::json!({
                "role": if m.role == "assistant" { "assistant" } else { "user" },
                "content": content
            }));
        }
    }
    if oai_msgs.len() <= 1 {
        oai_msgs.push(serde_json::json!({ "role": "user", "content": "Xin chào" }));
    }

    let has_tools = !tools.is_empty() && ep.provider != "cloudflare";
    let mut body = serde_json::Map::new();
    body.insert("model".to_string(), serde_json::json!(ep.model));
    body.insert("messages".to_string(), serde_json::Value::Array(oai_msgs));
    body.insert("temperature".to_string(), serde_json::json!(0.45));
    body.insert("max_tokens".to_string(), serde_json::json!(max_output_tokens.min(8192)));
    if has_tools {
        body.insert("tools".to_string(), build_openai_tools_payload(tools));
        body.insert("tool_choice".to_string(), serde_json::json!("auto"));
    } else if json_mode && ep.provider != "cloudflare" {
        body.insert(
            "response_format".to_string(),
            serde_json::json!({ "type": "json_object" }),
        );
    }

    if ep.provider == "groq" && ep.model.starts_with("openai/gpt-oss-") {
        body.insert("include_reasoning".into(), serde_json::json!(false));
        if max_output_tokens <= 2048 {
            body.insert("reasoning_effort".into(), serde_json::json!("low"));
        }
    }
    let headers = [("Authorization", format!("Bearer {}", ep.api_key))];
    let stream = stream_tokens && is_winhttp_keepalive_active();
    if stream { body.insert("stream".to_string(), serde_json::json!(true)); }
    let mut full_text = String::new();
    let mut tc_acc: BTreeMap<usize, (String, String, String)> = BTreeMap::new();
    let json = agent_request(
        base_url, &headers, serde_json::Value::Object(body).to_string(), timeout_str, stream, cancel_gen,
        |v| {
            let delta = &v["choices"][0]["delta"];
            if let Some(txt) = delta["content"].as_str().filter(|t| !t.is_empty()) {
                full_text.push_str(txt);
                if let Some(cb) = on_token.as_mut() { cb(txt); }
            }
            if let Some(calls) = delta["tool_calls"].as_array() {
                for tc in calls {
                    let idx = tc["index"].as_u64().unwrap_or(0) as usize;
                    let entry = tc_acc.entry(idx).or_insert_with(|| {
                        (format!("tc_{idx}"), String::new(), String::new())
                    });
                    if let Some(id) = tc["id"].as_str().filter(|id| !id.is_empty()) { entry.0 = id.to_string(); }
                    if let Some(name) = tc["function"]["name"].as_str() { entry.1.push_str(name); }
                    if let Some(args) = tc["function"]["arguments"].as_str() { entry.2.push_str(args); }
                }
            }
        },
    )?;
    let Some(v) = json else {
        let mut tool_calls = Vec::new();
        for (id, name, args) in tc_acc.into_values() {
            if name.is_empty() { return Err("Incomplete tool call".into()); }
            let args = if args.is_empty() { serde_json::json!({}) } else {
                serde_json::from_str(&args).map_err(|_| "Invalid tool arguments".to_string())?
            };
            tool_calls.push(RouterToolCall { id, name, args });
        }
        if full_text.trim().is_empty() && tool_calls.is_empty() {
            return Err(format!("{} ({}) trả về chuỗi rỗng.", ep.provider, ep.model));
        }
        return Ok(AgentCallOutcome {
            reply: full_text.trim().to_string(), tool_calls, used_native_tools: has_tools,
            streamed: true, transport: agent_transport(true).to_string(),
        });
    };
    let transport = agent_transport(false);
    let msg = &v["choices"][0]["message"];
    let reply = msg["content"]
        .as_str()
        .or_else(|| v["result"]["response"].as_str())
        .unwrap_or("")
        .trim()
        .to_string();
    let mut tool_calls = Vec::new();
    if let Some(arr) = msg["tool_calls"].as_array() {
        for (i, tc) in arr.iter().enumerate() {
            if let Some(name) = tc["function"]["name"].as_str() {
                let id = tc["id"]
                    .as_str()
                    .map(|s| s.to_string())
                    .unwrap_or_else(|| format!("tc_{i}"));
                let args = match &tc["function"]["arguments"] {
                    serde_json::Value::String(s) if s.is_empty() => serde_json::json!({}),
                    serde_json::Value::String(s) => serde_json::from_str(s)
                        .map_err(|_| "Invalid tool arguments".to_string())?,
                    other => other.clone(),
                };
                tool_calls.push(RouterToolCall {
                    id,
                    name: name.to_string(),
                    args,
                });
            }
        }
    }
    if reply.is_empty() && tool_calls.is_empty() {
        return Err(format!("{} ({}) trả về chuỗi rỗng.", ep.provider, ep.model));
    }
    Ok(AgentCallOutcome {
        reply,
        tool_calls,
        used_native_tools: has_tools,
        streamed: false,
        transport: transport.to_string(),
    })
}

fn call_provider_agent_endpoint(
    ep: &ProviderEndpoint,
    system_prompt: &str,
    messages: &[OllamaMessage],
    tools: &[RouterToolDecl],
    vision_parts: &[(String, String)],
    max_output_tokens: u32,
    thinking_budget: Option<u32>,
    json_mode: bool,
    timeout_str: &str,
    stream_tokens: bool,
    cancel_gen: &AgentAttempt,
    on_token: Option<&mut dyn FnMut(&str)>,
) -> Result<AgentCallOutcome, String> {
    match ep.provider.as_str() {
        "gemini" => call_gemini_agent_endpoint(
            ep,
            system_prompt,
            messages,
            tools,
            vision_parts,
            max_output_tokens,
            thinking_budget,
            json_mode,
            timeout_str,
            stream_tokens,
            cancel_gen,
            on_token,
        ),
        "groq" => call_openai_compat_agent_endpoint(
            ep,
            "https://api.groq.com/openai/v1/chat/completions",
            system_prompt,
            messages,
            tools,
            vision_parts,
            max_output_tokens,
            json_mode,
            timeout_str,
            stream_tokens,
            cancel_gen,
            on_token,
        ),
        "cloudflare" => {
            if ep.account_id.trim().is_empty() {
                Err("Thiếu CLOUDFLARE_ACCOUNT_ID".to_string())
            } else {
                let cf_url = format!(
                    "https://api.cloudflare.com/client/v4/accounts/{}/ai/v1/chat/completions",
                    ep.account_id.trim()
                );
                call_openai_compat_agent_endpoint(
                    ep,
                    &cf_url,
                    system_prompt,
                    messages,
                    tools,
                    vision_parts,
                    max_output_tokens,
                    json_mode,
                    timeout_str,
                    stream_tokens,
                    cancel_gen,
                    on_token,
                )
            }
        }
        "openai" => call_openai_compat_agent_endpoint(
            ep,
            "https://api.openai.com/v1/chat/completions",
            system_prompt,
            messages,
            tools,
            vision_parts,
            max_output_tokens,
            json_mode,
            timeout_str,
            stream_tokens,
            cancel_gen,
            on_token,
        ),
        "openrouter" => call_openai_compat_agent_endpoint(
            ep,
            "https://openrouter.ai/api/v1/chat/completions",
            system_prompt,
            messages,
            tools,
            vision_parts,
            max_output_tokens,
            json_mode,
            timeout_str,
            stream_tokens,
            cancel_gen,
            on_token,
        ),
        "deepseek" => call_openai_compat_agent_endpoint(
            ep,
            "https://api.deepseek.com/v1/chat/completions",
            system_prompt,
            messages,
            tools,
            vision_parts,
            max_output_tokens,
            json_mode,
            timeout_str,
            stream_tokens,
            cancel_gen,
            on_token,
        ),
        "custom" => {
            if ep.base_url.trim().is_empty() {
                Err("Thiếu Base URL cho Custom OpenAI-Compatible Endpoint.".to_string())
            } else {
                let url = normalize_openai_chat_url(&ep.base_url);
                call_openai_compat_agent_endpoint(
                    ep,
                    &url,
                    system_prompt,
                    messages,
                    tools,
                    vision_parts,
                    max_output_tokens,
                    json_mode,
                    timeout_str,
                    stream_tokens,
                    cancel_gen,
                    on_token,
                )
            }
        }
        other => Err(format!("Provider không hỗ trợ: {other}")),
    }
}

// Only a waiting request may expire. The same atomic transition guards the
// first emitted token so that a stalled worker cannot write into its successor.
#[derive(Default)]
struct AttemptGate(AtomicU64);

impl AttemptGate {
    fn begin_stream(&self) -> bool {
        matches!(self.0.compare_exchange(0, 1, Ordering::AcqRel, Ordering::Acquire), Ok(_) | Err(1))
    }
    fn expire(&self) -> bool {
        self.0.compare_exchange(0, 2, Ordering::AcqRel, Ordering::Acquire).is_ok()
    }
    fn expired(&self) -> bool {
        self.0.load(Ordering::Acquire) == 2
    }
    fn streaming(&self) -> bool {
        self.0.load(Ordering::Acquire) == 1
    }
}

struct AgentAttempt {
    generation: u64,
    gate: std::sync::Arc<AttemptGate>,
}

impl AgentAttempt {
    fn cancelled(&self) -> bool {
        self.gate.expired() || is_turn_cancelled(self.generation)
    }
}

fn first_response_budget(tokens: u32, tools: bool, heavy: bool, has_backup: bool) -> u64 {
    if tokens > 6144 { 35 }
    else if heavy || tokens > 2048 { 20 }
    else if !has_backup { 14 }
    else if tools { 12 }
    else { 10 }
}

fn request_rejected(low: &str) -> bool {
    // A provider-specific 400 (model, context window, unsupported parameter)
    // can succeed elsewhere. Do not retry a safety refusal on another model.
    low.contains("content_filter") || low.contains("safety") || low.contains("content_policy_violation")
}

fn select_backup(pool: &mut Vec<ProviderEndpoint>, failed: &ProviderEndpoint, error: &str) {
    let low = error.to_ascii_lowercase();
    if request_rejected(&low) {
        pool.clear();
        return;
    }
    let auth = ["http 401", "invalid api key", "api key not valid", "api_key_invalid", "invalid_api_key"]
        .iter().any(|s| low.contains(s));
    let quota = low.contains("429") || low.contains("quota") || low.contains("resource_exhausted");
    let same_service = |ep: &ProviderEndpoint| {
        ep.provider == failed.provider && ep.base_url == failed.base_url && ep.account_id == failed.account_id
    };
    // Discard duplicates and known-invalid credentials, but never discard
    // another key solely because its model timed out on the previous key.
    pool.retain(|ep| !(same_service(ep) && ep.api_key == failed.api_key && (auth || ep.model == failed.model)));
    pool.sort_by_key(|ep| same_service(ep) && if quota {
        ep.api_key == failed.api_key
    } else {
        ep.model == failed.model
    });
}

#[tauri::command]
pub async fn ask_9router_agent(
    window: tauri::Window,
    router: State<'_, RouterState>,
    preferred: Option<String>,
    api_key: Option<String>,
    system_prompt: String,
    messages: Vec<OllamaMessage>,
    tools: Option<Vec<RouterToolDecl>>,
    image_paths: Option<Vec<String>>,
    max_output_tokens: Option<u32>,
    thinking_budget: Option<u32>,
    stream_tokens: Option<bool>,
    json_mode: Option<bool>,
    avoid_endpoint: Option<String>,
) -> Result<RouterAgentResponse, String> {
    let out_toks = max_output_tokens.unwrap_or(4096).clamp(512, 32768);
    let do_stream = stream_tokens.unwrap_or(true);
    let use_json_mode = json_mode.unwrap_or(false);
    // Disable hidden dynamic thinking for fast chat & tool-calling turns (cuts 38s -> ~3-5s);
    // keep moderate thinking (1024) only for large code/JSON generation (out_toks > 6144).
    let effective_thinking = thinking_budget.or_else(|| {
        if use_json_mode || out_toks > 6144 {
            Some(1024)
        } else {
            Some(0)
        }
    });
    let tool_list = tools.unwrap_or_default();
    let vision_parts = load_vision_parts_from_paths(&image_paths.unwrap_or_default());

    let mut candidates = router.select_candidates(preferred.as_deref(), api_key.as_deref());
    if candidates.is_empty() {
        return Err(
            "[ROUTER_EXHAUSTED:0] Không có API khả dụng trong 9Router.".to_string(),
        );
    }
    // Khi có ảnh đính kèm (Vision), ưu tiên tuyệt đối các endpoint hỗ trợ Vision (Gemini / multimodal) lên đầu
    if !vision_parts.is_empty() {
        let is_vision_ep = |ep: &ProviderEndpoint| -> bool {
            let p = ep.provider.to_ascii_lowercase();
            let m = ep.model.to_ascii_lowercase();
            p == "gemini"
                || m.contains("vision")
                || m.contains("scout")
                || m.contains("maverick")
                || m.contains("gpt-4o")
                || m.contains("claude")
                || m.contains("pixtral")
                || m.contains("llava")
        };
        let (mut vis, mut non_vis): (Vec<_>, Vec<_>) =
            candidates.into_iter().partition(|ep| is_vision_ep(ep));
        if !vis.is_empty() {
            vis.append(&mut non_vis);
            candidates = vis;
        } else {
            candidates = non_vis;
        }
    }

    // select_candidates also serves background jobs which may probe recovering
    // endpoints. Interactive turns respect cooldown even when the pool is empty.
    candidates.retain(|ep| ep.status == "healthy");
    if candidates.is_empty() {
        return Err("[ROUTER_EXHAUSTED:0] Các API đang tạm nghỉ sau lỗi. Vui lòng thử lại sau.".into());
    }
    if let Some(previous) = avoid_endpoint.as_deref() {
        candidates.sort_by_key(|ep| ep.endpoint_id == previous);
    }
    let total_candidates = candidates.len();
    let heavy = !vision_parts.is_empty() || use_json_mode || effective_thinking.unwrap_or(0) > 0;
    let my_gen = ACTIVE_LLM_CANCEL_GEN.load(Ordering::Relaxed);
    let mut last_err = String::new();
    let mut attempted = 0;
    let agent_in_chars = system_prompt.len() + messages.iter().map(|m| m.content.len()).sum::<usize>();
    let shared = std::sync::Arc::new((system_prompt, messages, tool_list, vision_parts));
    for idx in 0..total_candidates {
        if candidates.is_empty() { break; }
        let ep = candidates.remove(0);
        attempted += 1;
        let seconds = first_response_budget(out_toks, !shared.2.is_empty(), heavy, !candidates.is_empty());
        let timeout_str = seconds.to_string();
        if is_turn_cancelled(my_gen) {
            return Err("USER_ABORTED".to_string());
        }
        let _ = window.emit(
            "llm_router_status",
            format!("Thử {}/{}: {}...", idx + 1, total_candidates, ep.endpoint_id),
        );
        let ep_clone = ep.clone();
        let input = shared.clone();
        let win_clone = window.clone();
        let gate = std::sync::Arc::new(AttemptGate::default());
        let attempt = AgentAttempt { generation: my_gen, gate: gate.clone() };
        let t0 = Instant::now();
        let first_output = std::sync::Arc::new(OnceLock::new());
        let observed = first_output.clone();
        let mut worker = tauri::async_runtime::spawn_blocking(move || {
            if attempt.cancelled() { return Err("USER_ABORTED".to_string()); }
            let mut emit_cb = |delta: &str| {
                if !delta.is_empty() && !attempt.cancelled() && attempt.gate.begin_stream() {
                    observed.get_or_init(|| t0.elapsed().as_millis() as u64);
                    let _ = win_clone.emit("llm_stream_token", delta);
                }
            };
            call_provider_agent_endpoint(
                &ep_clone, &input.0, &input.1, &input.2, &input.3, out_toks, effective_thinking,
                use_json_mode, &timeout_str, do_stream, &attempt,
                if do_stream { Some(&mut emit_cb) } else { None },
            )
        });
        let call_res = match tokio::time::timeout(Duration::from_secs(seconds), &mut worker).await {
            Ok(result) => result,
            Err(_) if gate.expire() => Ok(Err(format!("First token timeout ({seconds}s)"))),
            // Once streaming has started, allow the normal turn deadline to govern completion.
            Err(_) => worker.await,
        }.map_err(|e| format!("Lỗi luồng 9Router Agent: {e}"))?;
        if is_turn_cancelled(my_gen) { return Err("USER_ABORTED".to_string()); }
        let elapsed_ms = t0.elapsed().as_millis() as u64;
        match call_res {
            Ok(outcome) => {
                router.record_response(&ep.endpoint_id, elapsed_ms, *first_output.get().unwrap_or(&elapsed_ms));
                record_llm_telemetry_event(
                    &ep.provider,
                    true,
                    elapsed_ms,
                    agent_in_chars,
                    outcome.reply.len(),
                );
                return Ok(RouterAgentResponse {
                    reply: outcome.reply,
                    tool_calls: outcome.tool_calls,
                    provider: ep.provider,
                    model: ep.model,
                    endpoint_id: ep.endpoint_id,
                    latency_ms: elapsed_ms,
                    rotated_attempts: idx,
                    used_native_tools: outcome.used_native_tools,
                    streamed: outcome.streamed,
                    transport: outcome.transport,
                });
            }
            Err(err) => {
                if err == "USER_ABORTED" || is_turn_cancelled(my_gen) {
                    return Err("USER_ABORTED".to_string());
                }
                // A rejected prompt should not disable an otherwise healthy endpoint.
                if !request_rejected(&err.to_ascii_lowercase()) {
                    router.record_failure(&ep.endpoint_id, &err);
                }
                record_llm_telemetry_event(&ep.provider, false, elapsed_ms, agent_in_chars, 0);
                if gate.streaming() {
                    candidates.clear();
                } else {
                    select_backup(&mut candidates, &ep, &err);
                }
                let retry = !candidates.is_empty() && attempted < total_candidates;
                let short_err: String = err.chars().take(100).collect();
                let action = if retry { "xoay endpoint" } else { "dừng" };
                let _ = window.emit(
                    "llm_router_status",
                    format!("{} lỗi ({:.3}s: {}) -> {action}...", ep.endpoint_id,
                        elapsed_ms as f64 / 1000.0, short_err),
                );
                last_err = format!("[{}] {}", ep.endpoint_id, err);
                if gate.streaming() {
                    return Err(format!("[STREAM_INTERRUPTED] {last_err}"));
                }
                if request_rejected(&err.to_ascii_lowercase()) {
                    return Err(format!("[ROUTER_REJECTED] {last_err}"));
                }
            }
        }
    }
    Err(format!("[ROUTER_EXHAUSTED:{attempted}] {last_err}"))
}

pub async fn ask_9router_ref(
    router: &RouterState,
    preferred: Option<&str>,
    system_prompt: &str,
    user_prompt: &str,
    max_output_tokens: u32,
) -> Result<String, String> {
    let candidates = router.select_candidates(preferred, None);
    if candidates.is_empty() {
        return Err(
            "Chưa có API Key nào khả dụng trong 9Router (.env hoặc DPAPI Vault). Hãy thêm GEMINI_API_KEY / GROQ_API_KEY trong Studio 3D -> AI.".to_string(),
        );
    }
    let out_toks = max_output_tokens.clamp(512, 32768);
    let timeout_str = if out_toks >= 8192 { "90" } else { "45" };
    let messages = vec![OllamaMessage {
        role: "user".to_string(),
        content: user_prompt.to_string(),
    }];
    let cacheable = is_prompt_cacheable(&messages);
    let cache_key = if cacheable {
        Some(hash_prompt_cache_key(preferred, system_prompt, &messages, false))
    } else {
        None
    };
    if let Some(ck) = cache_key {
        if let Some((cached_reply, _, _)) = lookup_prompt_cache(ck) {
            return Ok(cached_reply);
        }
    }
    let input_chars = system_prompt.len() + user_prompt.len();
    let mut last_err = String::new();

    for ep in candidates {
        let ep_clone = ep.clone();
        let sys_clone = system_prompt.to_string();
        let msgs_clone = messages.clone();
        let t0 = Instant::now();

        let call_res = tauri::async_runtime::spawn_blocking(move || {
            call_provider_endpoint(
                &ep_clone,
                &sys_clone,
                &msgs_clone,
                false,
                out_toks,
                None,
                timeout_str,
                None,
            )
        })
        .await
        .map_err(|e| format!("Lỗi luồng 9Router: {e}"))?;

        let elapsed_ms = t0.elapsed().as_millis() as u64;
        match call_res {
            Ok(reply) => {
                router.record_success(&ep.endpoint_id, elapsed_ms);
                record_llm_telemetry_event(&ep.provider, true, elapsed_ms, input_chars, reply.len());
                if let Some(ck) = cache_key {
                    let est_toks = estimate_tokens_from_chars(input_chars + reply.len());
                    store_prompt_cache(ck, &reply, &ep.provider, &ep.model, est_toks);
                }
                return Ok(reply);
            }
            Err(err) => {
                router.record_failure(&ep.endpoint_id, &err);
                record_llm_telemetry_event(&ep.provider, false, elapsed_ms, input_chars, 0);
                last_err = format!("[{}] {}", ep.endpoint_id, err);
            }
        }
    }

    Err(format!("9Router đã thử xoay vòng tất cả endpoint nhưng đều lỗi: {last_err}"))
}

// ============================================================================
// Encrypted Web Credential Vault (Windows DPAPI, compatible with proj11)
// ============================================================================

fn normalize_site_key(raw: &str) -> String {
    let lower = raw.trim().to_ascii_lowercase();
    let stripped = lower
        .strip_prefix("https://")
        .or_else(|| lower.strip_prefix("http://"))
        .unwrap_or(&lower);
    stripped.split('/').next().unwrap_or("").trim().to_string()
}

fn read_web_vault(path: &PathBuf) -> std::collections::BTreeMap<String, StoredWebCredential> {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return std::collections::BTreeMap::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn write_web_vault(
    path: &PathBuf,
    map: &std::collections::BTreeMap<String, StoredWebCredential>,
) -> Result<(), String> {
    if let Some(p) = path.parent() {
        let _ = std::fs::create_dir_all(p);
    }
    let json_str = serde_json::to_string_pretty(map).map_err(|e| e.to_string())?;
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, json_str.as_bytes()).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn vault_list_web_credentials(
    router: State<'_, RouterState>,
) -> Result<Vec<PublicWebCredential>, String> {
    let guard = router.inner.lock().map_err(|e| e.to_string())?;
    let map = read_web_vault(&guard.vault_dir.join("web_vault.enc.json"));
    Ok(map
        .into_values()
        .map(|r| PublicWebCredential {
            site: r.site,
            login_url: r.login_url,
            username: r.username,
            notes: r.notes,
            has_password: !r.password_enc.is_empty(),
            encryption: if r.password_enc.starts_with("dpapi:") {
                "Windows DPAPI".to_string()
            } else {
                "Base64".to_string()
            },
            updated_at: r.updated_at,
        })
        .collect())
}

#[tauri::command]
pub fn vault_save_web_credential(
    router: State<'_, RouterState>,
    site: String,
    username: String,
    password: String,
    login_url: Option<String>,
    notes: Option<String>,
) -> Result<PublicWebCredential, String> {
    let key = normalize_site_key(&site);
    if key.is_empty() {
        return Err("Tên trang web không được để trống (vd: gmail, github).".to_string());
    }
    if username.trim().is_empty() {
        return Err("Tài khoản / Email không được để trống.".to_string());
    }
    let guard = router.inner.lock().map_err(|e| e.to_string())?;
    let path = guard.vault_dir.join("web_vault.enc.json");
    let mut map = read_web_vault(&path);
    let existing = map.get(&key).cloned();

    let pw_enc = if !password.is_empty() {
        dpapi_encrypt(&password)?
    } else if let Some(ex) = &existing {
        ex.password_enc.clone()
    } else {
        return Err("Mật khẩu không được để trống cho tài khoản mới.".to_string());
    };

    let now = now_unix_sec();
    let rec = StoredWebCredential {
        site: key.clone(),
        login_url: login_url
            .unwrap_or_else(|| existing.as_ref().map(|e| e.login_url.clone()).unwrap_or_default())
            .trim()
            .to_string(),
        username: username.trim().to_string(),
        password_enc: pw_enc.clone(),
        notes: notes
            .unwrap_or_else(|| existing.as_ref().map(|e| e.notes.clone()).unwrap_or_default())
            .trim()
            .to_string(),
        updated_at: now,
    };
    map.insert(key.clone(), rec.clone());
    write_web_vault(&path, &map)?;

    Ok(PublicWebCredential {
        site: rec.site,
        login_url: rec.login_url,
        username: rec.username,
        notes: rec.notes,
        has_password: true,
        encryption: if pw_enc.starts_with("dpapi:") {
            "Windows DPAPI".to_string()
        } else {
            "Base64".to_string()
        },
        updated_at: now,
    })
}

#[tauri::command]
pub fn vault_delete_web_credential(
    router: State<'_, RouterState>,
    site: String,
) -> Result<bool, String> {
    let key = normalize_site_key(&site);
    let guard = router.inner.lock().map_err(|e| e.to_string())?;
    let path = guard.vault_dir.join("web_vault.enc.json");
    let mut map = read_web_vault(&path);
    let removed = map.remove(&key).is_some();
    if removed {
        write_web_vault(&path, &map)?;
    }
    Ok(removed)
}

fn decode_base64_bytes(input: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity((input.len() * 3) / 4);
    let mut val: u32 = 0;
    let mut valb: i32 = -8;
    for b in input.bytes() {
        if b.is_ascii_whitespace() {
            continue;
        }
        if b == b'=' {
            break;
        }
        let d = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' | b'-' => 62,
            b'/' | b'_' => 63,
            _ => return Err("Dữ liệu base64 âm thanh không hợp lệ.".to_string()),
        };
        val = (val << 6) | (d as u32);
        valb += 6;
        if valb >= 0 {
            out.push(((val >> valb) & 0xFF) as u8);
            valb -= 8;
        }
    }
    Ok(out)
}

fn is_whisper_silence_hallucination(text: &str, audio_len: usize) -> bool {
    let low = text.trim().to_ascii_lowercase();
    if low.is_empty() {
        return true;
    }
    if audio_len < 16_000 {
        let common = [
            "thank you.",
            "thank you",
            "thanks for watching",
            "thank you for watching",
            "cảm ơn các bạn đã theo dõi",
            "cảm ơn các bạn đã xem",
            "hẹn gặp lại các bạn",
            "subscribe",
            "you",
            ".",
        ];
        if common.iter().any(|c| low == *c || low.trim_matches('.').trim() == *c) {
            return true;
        }
    }
    false
}

fn transcribe_with_groq_whisper(
    api_key: &str,
    audio_bytes: &[u8],
    mime_type: &str,
    lang: &str,
) -> Result<String, String> {
    let low_mime = mime_type.to_ascii_lowercase();
    let ext = if low_mime.contains("wav") {
        "wav"
    } else if low_mime.contains("ogg") {
        "ogg"
    } else if low_mime.contains("mp4") || low_mime.contains("m4a") {
        "mp4"
    } else {
        "webm"
    };
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let tmp_path = std::env::temp_dir().join(format!(
        "duck_stt_{}_{}.{}",
        std::process::id(),
        nanos,
        ext
    ));
    std::fs::write(&tmp_path, audio_bytes)
        .map_err(|e| format!("Không thể ghi file âm thanh tạm: {e}"))?;

    let auth_header = format!("Authorization: Bearer {}", api_key.trim());
    let file_arg = format!("file=@{}", tmp_path.to_string_lossy());
    let lang_arg = format!("language={}", if lang.trim().is_empty() { "vi" } else { lang.trim() });

    let mut cmd = Command::new("curl.exe");
    cmd.args([
        "-sS",
        "-m",
        "20",
        "-H",
        &auth_header,
        "-F",
        &file_arg,
        "-F",
        "model=whisper-large-v3-turbo",
        "-F",
        &lang_arg,
        "-F",
        "response_format=json",
        "-F",
        "temperature=0",
        "https://api.groq.com/openai/v1/audio/transcriptions",
    ]);
    apply_no_window(&mut cmd);

    let out = cmd.output();
    let _ = std::fs::remove_file(&tmp_path);

    let output = out.map_err(|e| format!("Không thể gọi Groq Whisper STT: {e}"))?;
    let stdout_str = String::from_utf8_lossy(&output.stdout).trim().to_string();
    let stderr_str = String::from_utf8_lossy(&output.stderr).trim().to_string();

    if !output.status.success() && stdout_str.is_empty() {
        return Err(format!("Groq STT lỗi mạng: {stderr_str}"));
    }

    let v: serde_json::Value = serde_json::from_str(&stdout_str)
        .map_err(|_| format!("Phản hồi Groq STT không hợp lệ: {}", &stdout_str[..stdout_str.len().min(160)]))?;

    if let Some(err_msg) = v["error"]["message"].as_str() {
        return Err(format!("Groq Whisper lỗi: {err_msg}"));
    }
    let text = v["text"].as_str().unwrap_or("").trim().to_string();
    Ok(text)
}

fn transcribe_with_gemini_audio(
    api_key: &str,
    model: &str,
    audio_base64: &str,
    mime_type: &str,
    lang: &str,
) -> Result<String, String> {
    let clean_mime = mime_type
        .split(';')
        .next()
        .unwrap_or("audio/webm")
        .trim();
    let use_model = if model.trim().is_empty() {
        "gemini-3.6-flash"
    } else {
        model.trim()
    };
    let lang_label = if lang.to_ascii_lowercase().starts_with("en") {
        "English"
    } else {
        "Vietnamese (or mixed Vietnamese/English if spoken)"
    };
    let prompt = format!(
        "Transcribe the spoken user audio verbatim into {}. Return ONLY the plain spoken text with punctuation, no explanation, no quotes, no speaker labels. If there is only silence or background noise with no clear speech, return an empty string.",
        lang_label
    );

    let payload = serde_json::json!({
        "contents": [{
            "role": "user",
            "parts": [
                {
                    "inline_data": {
                        "mime_type": clean_mime,
                        "data": audio_base64.trim()
                    }
                },
                { "text": prompt }
            ]
        }],
        "generationConfig": {
            "temperature": 0.0,
            "maxOutputTokens": 512
        }
    });

    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        use_model,
        api_key.trim()
    );
    let v = post_http_json_with_headers(&url, &[], &payload.to_string(), "20")?;
    let mut text = parse_gemini_candidate_text(&v)
        .map(|(ans, _reason)| ans)
        .unwrap_or_default();
    if text.is_empty() {
        if let Some(parts) = v["candidates"][0]["content"]["parts"].as_array() {
            for p in parts {
                if !p.get("thought").and_then(|b| b.as_bool()).unwrap_or(false) {
                    if let Some(t) = p["text"].as_str() {
                        text.push_str(t);
                    }
                }
            }
        }
    }
    Ok(text.trim().to_string())
}

#[tauri::command]
pub async fn transcribe_audio_9router(
    router: State<'_, RouterState>,
    audio_base64: String,
    mime_type: String,
    lang: Option<String>,
) -> Result<String, String> {
    let candidates = router.select_candidates(None, None);
    if candidates.is_empty() {
        return Err(
            "Chưa có API Key trong 9Router (.env / Vault) để nhận diện giọng nói.".to_string(),
        );
    }

    let mut groq_keys: Vec<String> = Vec::new();
    let mut seen_groq: HashSet<String> = HashSet::new();
    let mut gemini_eps: Vec<(String, String)> = Vec::new();
    let mut seen_gem: HashSet<String> = HashSet::new();

    for ep in candidates {
        let p = ep.provider.to_ascii_lowercase();
        if p == "groq" && !ep.api_key.trim().is_empty() && seen_groq.insert(ep.api_key.clone()) {
            groq_keys.push(ep.api_key);
        } else if p == "gemini" && !ep.api_key.trim().is_empty() && seen_gem.insert(ep.api_key.clone()) {
            gemini_eps.push((ep.api_key, ep.model));
        }
    }

    let lang_str = lang.unwrap_or_else(|| "vi".to_string());
    let b64_clean: String = audio_base64.chars().filter(|c| !c.is_whitespace()).collect();
    if b64_clean.is_empty() {
        return Ok(String::new());
    }

    tauri::async_runtime::spawn_blocking(move || {
        let audio_bytes = decode_base64_bytes(&b64_clean)?;
        let audio_len = audio_bytes.len();
        let mut last_err = String::new();

        for key in &groq_keys {
            match transcribe_with_groq_whisper(key, &audio_bytes, &mime_type, &lang_str) {
                Ok(text) => {
                    if is_whisper_silence_hallucination(&text, audio_len) {
                        return Ok(String::new());
                    }
                    return Ok(text);
                }
                Err(e) => {
                    last_err = e;
                }
            }
        }

        for (key, model) in &gemini_eps {
            let gem_model = if model.contains("2.5-flash") || model.contains("2.0-flash") {
                model.as_str()
            } else {
                "gemini-3.6-flash"
            };
            match transcribe_with_gemini_audio(key, gem_model, &b64_clean, &mime_type, &lang_str)
                .or_else(|_| transcribe_with_gemini_audio(key, model, &b64_clean, &mime_type, &lang_str))
            {
                Ok(text) => {
                    if is_whisper_silence_hallucination(&text, audio_len) {
                        return Ok(String::new());
                    }
                    return Ok(text);
                }
                Err(e) => {
                    last_err = e;
                }
            }
        }

        if last_err.is_empty() {
            Err("Không tìm thấy Groq hoặc Gemini API Key hỗ trợ chuyển giọng nói thành chữ.".to_string())
        } else {
            Err(last_err)
        }
    })
    .await
    .map_err(|e| format!("Lỗi tác vụ nhận diện giọng nói: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_chat_stream_and_model_config() {
        let input = "data: tiếng Việt\r\ndata: done\n".as_bytes();
        let mut pending = Vec::new();
        let mut lines = Vec::new();
        for byte in input {
            pending.push(*byte);
            if let Some(line) = next_sse_line(&mut pending) { lines.push(line); }
        }
        assert_eq!(lines, ["data: tiếng Việt", "data: done"]);
        assert_eq!(gemini_thinking("gemini-3.6-flash", 0)["thinkingLevel"], "minimal");
        assert_eq!(gemini_thinking("gemini-3.8-flash", 0)["thinkingLevel"], "low");
        assert_eq!(gemini_thinking("gemini-2.5-flash", 0)["thinkingBudget"], 0);
    }

    #[test]
    fn test_dpapi_encrypt_decrypt_roundtrip() {
        let secret = "AIzaSy_Test_Secret_Key_9876543210_ Việt_Nam";
        let enc = dpapi_encrypt(secret).expect("DPAPI encrypt should succeed on Windows");
        assert!(enc.starts_with("dpapi:"));
        assert!(!enc.contains("AIzaSy"));
        let dec = dpapi_decrypt(&enc).expect("DPAPI decrypt should restore exact UTF-8");
        assert_eq!(dec, secret);
    }

    #[cfg(windows)]
    #[test]
    fn chat_single_http_request_accepts_plain_json_or_stream() {
        use std::io::Read;
        use std::net::TcpListener;
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/chat", listener.local_addr().unwrap());
        let server = std::thread::spawn(move || {
            for body in [
                "data: {\"text\":\"Một\"}\n\ndata: {\"text\":\"Hai\"}\n\ndata: [DONE]\n\n",
                "{\"reply\":\"JSON\"}",
                "{\"error\":{\"code\":429,\"message\":\"quota\"}}",
            ] {
                let (mut client, _) = listener.accept().unwrap();
                client.set_read_timeout(Some(Duration::from_secs(3))).unwrap();
                let mut request = Vec::new();
                let mut buf = [0u8; 2048];
                while !request.ends_with(b"{}") {
                    let n = client.read(&mut buf).unwrap();
                    assert!(n > 0);
                    request.extend_from_slice(&buf[..n]);
                }
                write!(client, "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", body.len(), body).unwrap();
            }
        });
        let attempt = AgentAttempt {
            generation: ACTIVE_LLM_CANCEL_GEN.load(Ordering::Relaxed),
            gate: Default::default(),
        };
        let mut chunks = Vec::new();
        let result = agent_request(&url, &[], "{}".into(), "4", true, &attempt, |v| chunks.push(v));
        assert!(result.unwrap().is_none());
        assert_eq!(chunks.len(), 2);
        assert_eq!(chunks[0]["text"], "Một");
        let json = agent_request(&url, &[], "{}".into(), "4", true, &attempt, |_| {}).unwrap();
        assert_eq!(json.unwrap()["reply"], "JSON");
        let err = agent_request(&url, &[], "{}".into(), "4", true, &attempt, |_| {}).unwrap_err();
        assert!(err.contains("429"));
        server.join().unwrap();
    }

    #[test]
    fn chat_deadline_is_only_for_the_first_token() {
        assert_eq!(first_response_budget(2048, false, false, true), 10);
        assert!(first_response_budget(4096, false, true, true) > 10);
        let slow = AttemptGate::default();
        assert!(slow.expire());
        assert!(!slow.begin_stream());
        let live = AttemptGate::default();
        assert!(live.begin_stream());
        assert!(!live.expire());
        assert!(live.begin_stream());
    }

    #[test]
    fn chat_stream_handles_split_json_errors_and_terminal_lines() {
        let mut lines = Vec::new();
        let mut emit = |v| lines.push(v);
        let mut decoder = AgentStream::default();
        for chunk in "data: {\"text\":\"Tiếng Việt\"}\r\n\ndata: {\"text\":\"x\"}".as_bytes().chunks(1) {
            decoder.feed(chunk, &mut emit).unwrap();
        }
        assert!(decoder.finish(&mut emit).unwrap().is_none());
        assert_eq!(lines.len(), 2);
        assert_eq!(lines[0]["text"], "Tiếng Việt");
        let mut decoder = AgentStream::default();
        decoder.feed(br#"{"reply":"ok"}"#, &mut |_| {}).unwrap();
        assert_eq!(decoder.finish(&mut |_| {}).unwrap().unwrap()["reply"], "ok");
        let mut decoder = AgentStream::default();
        decoder.feed(br#"{"error":{"code":429,"message":"quota"}}"#, &mut |_| {}).unwrap();
        assert!(decoder.finish(&mut |_| {}).unwrap_err().contains("429"));
    }

    #[test]
    fn test_adaptive_ewma_and_cooldown_rotation() {
        let state = RouterState {
            inner: Mutex::new(RouterInner {
                strategy: "priority".to_string(),
                rr_index: 0,
                vault_dir: std::env::temp_dir(),
                endpoints: vec![
                    ProviderEndpoint {
                        endpoint_id: "gemini#1:gemini-3.6-flash".to_string(),
                        provider: "gemini".to_string(),
                        model: "gemini-3.6-flash".to_string(),
                        api_key: "key_one_1234567890".to_string(),
                        account_id: String::new(),
                        base_url: String::new(),
                        priority: 10,
                        status: "healthy".to_string(),
                        cooldown_until: 0,
                        requests: 0,
                        successes: 0,
                        errors: 0,
                        last_error: String::new(),
                        last_latency_ms: 0,
                        ewma_latency_ms: 0.0,
                    },
                    ProviderEndpoint {
                        endpoint_id: "groq#1:openai/gpt-oss-120b".to_string(),
                        provider: "groq".to_string(),
                        model: "openai/gpt-oss-120b".to_string(),
                        api_key: "gsk_two_1234567890".to_string(),
                        account_id: String::new(),
                        base_url: String::new(),
                        priority: 18,
                        status: "healthy".to_string(),
                        cooldown_until: 0,
                        requests: 0,
                        successes: 0,
                        errors: 0,
                        last_error: String::new(),
                        last_latency_ms: 0,
                        ewma_latency_ms: 0.0,
                    },
                ],
            }),
        };

        let initial = state.select_candidates(None, None);
        assert_eq!(initial[0].endpoint_id, "gemini#1:gemini-3.6-flash");

        let first = &initial[0];
        let mut another_key = first.clone();
        another_key.api_key = "other".into();
        let mut another_model = first.clone();
        another_model.model = "lite".into();
        let pool = vec![another_key, another_model];
        for (error, expected) in [
            ("First token timeout", vec!["lite", "gemini-3.6-flash"]),
            ("HTTP 404", vec!["lite", "gemini-3.6-flash"]),
            ("HTTP 401", vec!["gemini-3.6-flash"]),
            ("HTTP 429", vec!["gemini-3.6-flash", "lite"]),
            ("HTTP 400: unsupported model", vec!["lite", "gemini-3.6-flash"]),
            ("HTTP 400: content_filter", vec![]),
        ] {
            let mut pending = pool.clone();
            select_backup(&mut pending, first, error);
            assert_eq!(pending.iter().map(|e| e.model.as_str()).collect::<Vec<_>>(), expected);
        }
        let mut pending = pool.clone();
        pending.push(initial[1].clone());
        select_backup(&mut pending, first, "timeout");
        let second = pending.remove(0);
        select_backup(&mut pending, &second, "HTTP model_decommissioned");
        assert_eq!(pending.len(), 2);
        assert!(parse_http_json_response(r#"{"error":{"code":"model_decommissioned","message":"retired"}}"#)
            .unwrap_err().contains("model_decommissioned"));

        state.record_response(&first.endpoint_id, 25_000, 200);
        let ranked = state.select_candidates(None, None);
        assert_eq!(ranked[0].last_latency_ms, 25_000);
        assert_eq!(ranked[0].ewma_latency_ms, 200.0);
        state.record_success(&first.endpoint_id, 9000);
        assert_eq!(state.select_candidates(None, None)[0].provider, "groq");
        assert_eq!(state.select_candidates(Some(&first.model), None)[0].provider, "gemini");

        // Trigger 429 rate limit on gemini#1 -> should rotate to groq#1!
        state.record_failure("gemini#1:gemini-3.6-flash", "HTTP 429: RESOURCE_EXHAUSTED");
        let after_429 = state.select_candidates(None, None);
        assert_eq!(after_429.len(), 1);
        assert_eq!(after_429[0].endpoint_id, "groq#1:openai/gpt-oss-120b");

        // Record fast latency on groq#1
        state.record_success("groq#1:openai/gpt-oss-120b", 420);
        let guard = state.inner.lock().unwrap_or_else(|e| e.into_inner());
        let groq_ep = guard.endpoints.iter().find(|e| e.provider == "groq").unwrap();
        assert_eq!(groq_ep.successes, 1);
        assert!((groq_ep.ewma_latency_ms - 420.0).abs() < 0.01);
    }
}

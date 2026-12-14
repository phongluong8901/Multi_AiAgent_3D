use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, State};

use crate::backend::p2p::P2pState;
use crate::backend::skill_evolver_bridge::resolve_skills_workspace_root;
use crate::backend::telemetry::apply_no_window;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct LiveWebAppRecord {
    pub id: String,
    pub title: String,
    pub summary: String,
    pub accent_color: String,
    pub created_at_ms: i64,
    pub url: String,
    pub lan_url: String,
    pub file_path: String,
    #[serde(default)]
    pub app_token: String,
    #[serde(default)]
    pub allowed_mcp: Vec<String>,
    #[serde(default)]
    pub allowed_skills: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct LiveAppSecurityManifest {
    pub app_token: String,
    #[serde(default)]
    pub allowed_mcp: Vec<String>,
    #[serde(default)]
    pub allowed_skills: Vec<String>,
    #[serde(default)]
    pub updated_at_ms: i64,
}

const MAX_SAVED_APPS: usize = 50;
const MAX_APP_SNAPSHOTS: usize = 5;

fn atomic_write_bytes(target: &std::path::Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("Không tạo được thư mục đích: {e}"))?;
    }
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let fname = target
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("file");
    let tmp_path = target.with_file_name(format!(".{fname}.{stamp}.tmp"));
    if let Err(e) = std::fs::write(&tmp_path, bytes) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(format!("Không ghi được file tạm: {e}"));
    }
    if let Err(e) = std::fs::rename(&tmp_path, target) {
        let _ = std::fs::remove_file(&tmp_path);
        return Err(format!("Không thể hoàn tất ghi atomic ({fname}): {e}"));
    }
    Ok(())
}

fn save_app_snapshot(app_dir: &std::path::Path, now_ms: i64) {
    let index_path = app_dir.join("index.html");
    let Ok(existing_html) = std::fs::read(&index_path) else {
        return;
    };
    if existing_html.is_empty() {
        return;
    }
    let history_dir = app_dir.join("history");
    if std::fs::create_dir_all(&history_dir).is_err() {
        return;
    }
    let snap_path = history_dir.join(format!("v_{now_ms}.html"));
    let _ = std::fs::write(&snap_path, &existing_html);

    if let Ok(entries) = std::fs::read_dir(&history_dir) {
        let mut snaps: Vec<PathBuf> = entries
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.is_file() && p.extension().and_then(|s| s.to_str()) == Some("html"))
            .collect();
        snaps.sort();
        if snaps.len() > MAX_APP_SNAPSHOTS {
            let remove_count = snaps.len() - MAX_APP_SNAPSHOTS;
            for old in snaps.into_iter().take(remove_count) {
                let _ = std::fs::remove_file(old);
            }
        }
    }
}

static LIVE_APPS_ROOT: OnceLock<PathBuf> = OnceLock::new();

fn is_dir_writable(dir: &Path) -> bool {
    if std::fs::create_dir_all(dir).is_err() {
        return false;
    }
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let probe = dir.join(format!(".duck_write_probe_{}_{}", std::process::id(), nanos));
    if std::fs::write(&probe, b"ok").is_ok() {
        let _ = std::fs::remove_file(&probe);
        true
    } else {
        false
    }
}

pub fn resolve_live_apps_root_from(
    env_override: Option<String>,
    candidate_roots: Vec<PathBuf>,
    skills_workspace_root: Option<PathBuf>,
    fallback: PathBuf,
) -> PathBuf {
    if let Some(raw) = env_override {
        let trimmed = raw.trim();
        if !trimmed.is_empty() {
            let p = PathBuf::from(trimmed);
            if is_dir_writable(&p) {
                return p;
            }
        }
    }

    let mut seen = HashSet::new();
    let mut dedup_roots = Vec::new();
    for root in candidate_roots {
        if seen.insert(root.clone()) {
            dedup_roots.push(root);
        }
    }

    for root in &dedup_roots {
        let dir = root.join("outputs_live_web");
        if dir.is_dir() && is_dir_writable(&dir) {
            return dir;
        }
    }

    if let Some(ws_root) = skills_workspace_root {
        let dir = ws_root.join("outputs_live_web");
        if is_dir_writable(&dir) {
            return dir;
        }
    }

    for root in &dedup_roots {
        if root.join("ai-desktop-mate").is_dir() || root.join("skills").is_dir() {
            let dir = root.join("outputs_live_web");
            if is_dir_writable(&dir) {
                return dir;
            }
        }
    }

    let _ = std::fs::create_dir_all(&fallback);
    fallback
}

fn extract_html_title(html: &str) -> Option<String> {
    let low = html.to_ascii_lowercase();
    let start_tag = low.find("<title")?;
    let after_open = html[start_tag..].find('>')? + start_tag + 1;
    let end_tag = low[after_open..].find("</title>")? + after_open;
    let title = html[after_open..end_tag]
        .replace('\n', " ")
        .replace('\r', " ")
        .trim()
        .chars()
        .take(64)
        .collect::<String>();
    if title.is_empty() {
        None
    } else {
        Some(title)
    }
}

fn copy_app_dir_if_missing(src_dir: &Path, dst_dir: &Path) -> bool {
    if dst_dir.exists() {
        return false;
    }
    let src_index = src_dir.join("index.html");
    if !src_index.is_file() {
        return false;
    }
    if std::fs::create_dir_all(dst_dir).is_err() {
        return false;
    }
    if std::fs::copy(&src_index, dst_dir.join("index.html")).is_err() {
        return false;
    }
    let src_data = src_dir.join("data.json");
    if src_data.is_file() {
        let _ = std::fs::copy(&src_data, dst_dir.join("data.json"));
    }
    let src_history = src_dir.join("history");
    if src_history.is_dir() {
        let dst_history = dst_dir.join("history");
        if std::fs::create_dir_all(&dst_history).is_ok() {
            if let Ok(entries) = std::fs::read_dir(&src_history) {
                for ent in entries.flatten() {
                    let p = ent.path();
                    if p.is_file() && p.extension().and_then(|s| s.to_str()) == Some("html") {
                        if let Some(fname) = p.file_name() {
                            let _ = std::fs::copy(&p, dst_history.join(fname));
                        }
                    }
                }
            }
        }
    }
    true
}

pub fn migrate_legacy_live_apps(legacy_root: &Path, target_root: &Path) {
    if target_root.join("manifest.json").exists() {
        return;
    }
    let legacy_manifest = load_manifest(&legacy_root.to_path_buf());
    let mut merged: Vec<LiveWebAppRecord> = Vec::new();
    let mut seen_ids: HashSet<String> = HashSet::new();

    for mut rec in legacy_manifest {
        let clean_id = sanitize_app_id(&rec.id);
        if clean_id.is_empty() || !seen_ids.insert(clean_id.clone()) {
            continue;
        }
        let src_dir = legacy_root.join(&clean_id);
        if !src_dir.join("index.html").is_file() {
            continue;
        }
        let dst_dir = target_root.join(&clean_id);
        let _ = copy_app_dir_if_missing(&src_dir, &dst_dir);
        if dst_dir.join("index.html").is_file() {
            rec.id = clean_id;
            rec.file_path = dst_dir.join("index.html").to_string_lossy().to_string();
            merged.push(rec);
        }
    }

    if let Ok(entries) = std::fs::read_dir(legacy_root) {
        for ent in entries.flatten() {
            let p = ent.path();
            if !p.is_dir() {
                continue;
            }
            let dir_name = ent.file_name().to_string_lossy().to_string();
            if dir_name.starts_with('.') {
                continue;
            }
            let clean_id = sanitize_app_id(&dir_name);
            if clean_id.is_empty() || clean_id != dir_name || !seen_ids.insert(clean_id.clone()) {
                continue;
            }
            if !p.join("index.html").is_file() {
                continue;
            }
            let dst_dir = target_root.join(&clean_id);
            let _ = copy_app_dir_if_missing(&p, &dst_dir);
            let dst_index = dst_dir.join("index.html");
            if dst_index.is_file() {
                let html = std::fs::read_to_string(&dst_index).unwrap_or_default();
                let title = extract_html_title(&html).unwrap_or_else(|| clean_id.clone());
                let created_at_ms = std::fs::metadata(&dst_index)
                    .and_then(|m| m.modified())
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_millis() as i64)
                    .unwrap_or(0);
                merged.push(LiveWebAppRecord {
                    id: clean_id.clone(),
                    title,
                    summary: "Live Web App trong outputs_live_web".to_string(),
                    accent_color: "#38bdf8".to_string(),
                    created_at_ms,
                    url: String::new(),
                    lan_url: String::new(),
                    file_path: dst_index.to_string_lossy().to_string(),
                    app_token: String::new(),
                    allowed_mcp: Vec::new(),
                    allowed_skills: Vec::new(),
                });
            }
        }
    }

    if !merged.is_empty() {
        let _ = save_manifest(&target_root.to_path_buf(), &merged);
    }
}

fn live_apps_root(app: &AppHandle) -> PathBuf {
    LIVE_APPS_ROOT
        .get_or_init(|| {
            let mut candidate_roots = Vec::new();
            if cfg!(debug_assertions) {
                if let Some(app_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
                    if let Some(repo_root) = app_root.parent() {
                        candidate_roots.push(repo_root.to_path_buf());
                    }
                }
            }
            if let Ok(cwd) = std::env::current_dir() {
                candidate_roots.push(cwd.clone());
                if let Some(parent) = cwd.parent() {
                    candidate_roots.push(parent.to_path_buf());
                }
            }
            if let Ok(exe) = std::env::current_exe() {
                if let Some(dir) = exe.parent() {
                    candidate_roots.push(dir.to_path_buf());
                    candidate_roots.push(dir.join("_up_"));
                    if let Some(parent) = dir.parent() {
                        candidate_roots.push(parent.to_path_buf());
                    }
                }
            }
            if !cfg!(debug_assertions) {
                if let Some(app_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
                    if let Some(repo_root) = app_root.parent() {
                        candidate_roots.push(repo_root.to_path_buf());
                    }
                }
            }

            let fallback = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("duck_ai_manager"))
                .join("outputs_live_web");
            let legacy_root = app.path().app_data_dir().ok().map(|d| d.join("live_apps"));

            let root = resolve_live_apps_root_from(
                std::env::var("DUCK_LIVE_WEB_DIR").ok(),
                candidate_roots,
                resolve_skills_workspace_root(),
                fallback,
            );

            if let Some(legacy) = legacy_root {
                if legacy != root && legacy.is_dir() && !root.join("manifest.json").exists() {
                    migrate_legacy_live_apps(&legacy, &root);
                }
            }

            root
        })
        .clone()
}

pub fn sanitize_app_id(raw: &str) -> String {
    let clean: String = raw
        .trim()
        .to_ascii_lowercase()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '_' || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let trimmed = clean.trim_matches('_').chars().take(48).collect::<String>();
    trimmed
}

fn sanitize_accent_color(raw: Option<String>) -> String {
    if let Some(s) = raw {
        let t = s.trim();
        if t.starts_with('#')
            && (t.len() == 4 || t.len() == 7)
            && t[1..].chars().all(|c| c.is_ascii_hexdigit())
        {
            return t.to_string();
        }
    }
    "#38bdf8".to_string()
}

fn ensure_complete_html(raw: &str, title: &str) -> String {
    let trimmed = raw.trim();
    let low = trimmed.to_ascii_lowercase();
    if low.contains("<!doctype") || low.contains("<html") {
        return trimmed.to_string();
    }
    let esc_title = title
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    format!(
        "<!DOCTYPE html>\n<html lang=\"vi\">\n<head>\n<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n<title>{esc_title}</title>\n<style>html,body{{margin:0;padding:0;min-height:100vh;background:#090d16;color:#f1f5f9;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;}}</style>\n</head>\n<body>\n{trimmed}\n</body>\n</html>\n"
    )
}

pub fn load_manifest(root: &PathBuf) -> Vec<LiveWebAppRecord> {
    let manifest_path = root.join("manifest.json");
    let Ok(raw) = std::fs::read_to_string(&manifest_path) else {
        return Vec::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

pub fn save_manifest(root: &PathBuf, items: &[LiveWebAppRecord]) -> Result<(), String> {
    std::fs::create_dir_all(root).map_err(|e| format!("Không tạo được thư mục live_apps: {e}"))?;
    let manifest_path = root.join("manifest.json");
    let json_str = serde_json::to_string_pretty(items)
        .map_err(|e| format!("Lỗi serialize manifest live_apps: {e}"))?;
    atomic_write_bytes(&manifest_path, json_str.as_bytes())
        .map_err(|e| format!("Không ghi được manifest live_apps: {e}"))?;
    Ok(())
}

pub fn read_live_app_html(app: &AppHandle, raw_id: &str) -> Option<String> {
    let id = sanitize_app_id(raw_id);
    if id.is_empty() {
        return None;
    }
    let html_path = live_apps_root(app).join(&id).join("index.html");
    std::fs::read_to_string(html_path).ok()
}

pub fn read_live_app_data_json(app: &AppHandle, raw_id: &str) -> String {
    let id = sanitize_app_id(raw_id);
    if id.is_empty() {
        return "{}".to_string();
    }
    let data_path = live_apps_root(app).join(&id).join("data.json");
    if let Ok(raw) = std::fs::read_to_string(data_path) {
        let trimmed = raw.trim();
        if !trimmed.is_empty() && serde_json::from_str::<serde_json::Value>(trimmed).is_ok() {
            return trimmed.to_string();
        }
    }
    "{}".to_string()
}

pub fn write_live_app_data_json(
    app: &AppHandle,
    raw_id: &str,
    body: &str,
) -> Result<String, String> {
    let id = sanitize_app_id(raw_id);
    if id.is_empty() {
        return Err("ID ứng dụng không hợp lệ.".to_string());
    }
    if body.len() > 2 * 1024 * 1024 {
        return Err("Dữ liệu vượt quá giới hạn 2MB.".to_string());
    }
    let parsed: serde_json::Value =
        serde_json::from_str(body).map_err(|e| format!("JSON không hợp lệ: {e}"))?;
    let app_dir = live_apps_root(app).join(&id);
    std::fs::create_dir_all(&app_dir)
        .map_err(|e| format!("Không tạo được thư mục dữ liệu '{id}': {e}"))?;
    let pretty = serde_json::to_string(&parsed).map_err(|e| e.to_string())?;
    atomic_write_bytes(&app_dir.join("data.json"), pretty.as_bytes())
        .map_err(|e| format!("Không lưu được data.json: {e}"))?;
    Ok(pretty)
}

fn generate_scoped_app_token(app_id: &str) -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(0x9e37_79b9_7f4a_7c15);
    let pid = std::process::id() as u64;
    let mut h1: u64 = 0xcbf2_9ce4_8422_2325 ^ nanos ^ pid.rotate_left(17);
    for b in app_id.bytes() {
        h1 ^= b as u64;
        h1 = h1.wrapping_mul(0x1000_0000_01b3);
    }
    let mut h2 = h1.wrapping_add(0x9e37_79b9_7f4a_7c15);
    h2 = (h2 ^ (h2 >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
    h2 = (h2 ^ (h2 >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
    h2 ^= h2 >> 31;
    format!("{:016x}{:08x}", h1, (h2 & 0xffff_ffff) as u32)
}

fn extract_quoted_calls(html: &str, marker: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();
    let mut rest = html;
    while let Some(idx) = rest.find(marker) {
        rest = &rest[idx + marker.len()..];
        let trimmed = rest.trim_start();
        let quote = match trimmed.chars().next() {
            Some('\'') => '\'',
            Some('"') => '"',
            Some('`') => '`',
            _ => continue,
        };
        let after_q = &trimmed[1..];
        if let Some(end_q) = after_q.find(quote) {
            let name = after_q[..end_q].trim();
            if !name.is_empty()
                && name.len() <= 96
                && name
                    .chars()
                    .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.')
                && seen.insert(name.to_string())
            {
                out.push(name.to_string());
            }
        }
    }
    out
}

pub fn extract_manifest_whitelist_from_html(html: &str) -> (Vec<String>, Vec<String>) {
    let mut mcp = extract_quoted_calls(html, "DuckApp.mcp(");
    for extra in extract_quoted_calls(html, "\"tool\":") {
        if extra.starts_with("mcp_") && !mcp.contains(&extra) {
            mcp.push(extra);
        }
    }
    let mut skills = extract_quoted_calls(html, "DuckApp.skill(");
    for extra in extract_quoted_calls(html, "\"skill\":") {
        if !extra.starts_with("mcp_") && !skills.contains(&extra) {
            skills.push(extra);
        }
    }
    (mcp, skills)
}

pub fn load_live_app_security_manifest(app: &AppHandle, raw_id: &str) -> Option<LiveAppSecurityManifest> {
    let id = sanitize_app_id(raw_id);
    if id.is_empty() {
        return None;
    }
    let sec_path = live_apps_root(app).join(&id).join("security.json");
    let raw = std::fs::read_to_string(sec_path).ok()?;
    serde_json::from_str::<LiveAppSecurityManifest>(&raw).ok()
}

pub fn ensure_live_app_security_manifest(
    app: &AppHandle,
    raw_id: &str,
    html_for_scan: Option<&str>,
) -> LiveAppSecurityManifest {
    let id = sanitize_app_id(raw_id);
    if id.is_empty() {
        return LiveAppSecurityManifest::default();
    }
    let app_dir = live_apps_root(app).join(&id);
    let sec_path = app_dir.join("security.json");
    let mut manifest = std::fs::read_to_string(&sec_path)
        .ok()
        .and_then(|s| serde_json::from_str::<LiveAppSecurityManifest>(&s).ok())
        .unwrap_or_default();

    let mut dirty = false;
    if manifest.app_token.trim().is_empty() {
        manifest.app_token = generate_scoped_app_token(&id);
        dirty = true;
    }
    if let Some(html) = html_for_scan {
        let (mcp, skills) = extract_manifest_whitelist_from_html(html);
        manifest.allowed_mcp = mcp;
        manifest.allowed_skills = skills;
        manifest.updated_at_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as i64)
            .unwrap_or(0);
        dirty = true;
    }
    if dirty {
        if let Ok(json_str) = serde_json::to_string_pretty(&manifest) {
            let _ = atomic_write_bytes(&sec_path, json_str.as_bytes());
        }
    }
    manifest
}

pub fn verify_live_app_token(app: &AppHandle, raw_id: &str, supplied_token: &str) -> bool {
    let tok = supplied_token.trim();
    if tok.len() < 12 {
        return false;
    }
    let Some(manifest) = load_live_app_security_manifest(app, raw_id) else {
        return false;
    };
    !manifest.app_token.is_empty() && manifest.app_token == tok
}

pub fn check_live_app_tool_whitelist(
    app: &AppHandle,
    raw_id: &str,
    kind: &str,
    tool_name: &str,
) -> Result<(), String> {
    let id = sanitize_app_id(raw_id);
    if id.is_empty() {
        return Ok(());
    }
    let Some(manifest) = load_live_app_security_manifest(app, &id) else {
        return Ok(());
    };
    let clean_tool = tool_name.trim();
    if kind == "mcp" {
        if !manifest.allowed_mcp.is_empty()
            && !manifest.allowed_mcp.iter().any(|x| x == clean_tool)
        {
            return Err(format!(
                "MCP tool '{clean_tool}' khong nam trong whitelist manifest cua app '{id}'."
            ));
        }
    } else if kind == "skill" {
        if !manifest.allowed_skills.is_empty()
            && !manifest.allowed_skills.iter().any(|x| x == clean_tool)
        {
            return Err(format!(
                "Skill '{clean_tool}' khong nam trong whitelist manifest cua app '{id}'."
            ));
        }
    }
    Ok(())
}

fn sanitize_kv_key(raw: &str) -> Option<String> {
    let k = raw.trim();
    if k.is_empty() || k.len() > 64 {
        return None;
    }
    if k.chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.')
    {
        Some(k.to_string())
    } else {
        None
    }
}

pub fn read_live_app_kv_map(
    app: &AppHandle,
    raw_id: &str,
) -> serde_json::Map<String, serde_json::Value> {
    let id = sanitize_app_id(raw_id);
    if id.is_empty() {
        return serde_json::Map::new();
    }
    let kv_path = live_apps_root(app).join(&id).join("kv.json");
    if let Ok(raw) = std::fs::read_to_string(kv_path) {
        if let Ok(serde_json::Value::Object(map)) = serde_json::from_str::<serde_json::Value>(&raw)
        {
            return map;
        }
    }
    serde_json::Map::new()
}

pub fn write_live_app_kv_entry(
    app: &AppHandle,
    raw_id: &str,
    raw_key: &str,
    value: serde_json::Value,
) -> Result<String, String> {
    let id = sanitize_app_id(raw_id);
    if id.is_empty() {
        return Err("ID ung dung khong hop le.".to_string());
    }
    let key = sanitize_kv_key(raw_key)
        .ok_or_else(|| "Ten key KV khong hop le (chi dung a-z, 0-9, _, -, ., toi da 64 ky tu).".to_string())?;
    let mut map = read_live_app_kv_map(app, &id);
    if !map.contains_key(&key) && map.len() >= 256 {
        return Err("Vuot qua gioi han 256 keys trong kho KV cua ung dung.".to_string());
    }
    map.insert(key, value);
    let serialized = serde_json::to_string(&serde_json::Value::Object(map))
        .map_err(|e| e.to_string())?;
    if serialized.len() > 2 * 1024 * 1024 {
        return Err("Kho KV vuot qua gioi han 2MB.".to_string());
    }
    let app_dir = live_apps_root(app).join(&id);
    std::fs::create_dir_all(&app_dir)
        .map_err(|e| format!("Khong tao duoc thu muc KV '{id}': {e}"))?;
    atomic_write_bytes(&app_dir.join("kv.json"), serialized.as_bytes())
        .map_err(|e| format!("Khong luu duoc kv.json: {e}"))?;
    Ok(serialized)
}

pub fn delete_live_app_kv_entry(
    app: &AppHandle,
    raw_id: &str,
    raw_key: &str,
) -> Result<String, String> {
    let id = sanitize_app_id(raw_id);
    if id.is_empty() {
        return Err("ID ung dung khong hop le.".to_string());
    }
    let key = sanitize_kv_key(raw_key)
        .ok_or_else(|| "Ten key KV khong hop le.".to_string())?;
    let mut map = read_live_app_kv_map(app, &id);
    map.remove(&key);
    let serialized = serde_json::to_string(&serde_json::Value::Object(map))
        .map_err(|e| e.to_string())?;
    let app_dir = live_apps_root(app).join(&id);
    std::fs::create_dir_all(&app_dir)
        .map_err(|e| format!("Khong tao duoc thu muc KV '{id}': {e}"))?;
    atomic_write_bytes(&app_dir.join("kv.json"), serialized.as_bytes())
        .map_err(|e| format!("Khong cap nhat duoc kv.json: {e}"))?;
    Ok(serialized)
}

#[tauri::command]
pub fn live_app_get_source(app: AppHandle, id: String) -> Result<String, String> {
    read_live_app_html(&app, &id)
        .ok_or_else(|| "Không tìm thấy mã nguồn HTML cho Web App này.".to_string())
}

#[tauri::command]
pub fn live_app_publish(
    app: AppHandle,
    p2p: State<'_, P2pState>,
    title: String,
    summary: String,
    html_content: String,
    accent_color: Option<String>,
    existing_id: Option<String>,
) -> Result<LiveWebAppRecord, String> {
    let trimmed_html = html_content.trim();
    if trimmed_html.is_empty() {
        return Err("Nội dung HTML không được để trống.".to_string());
    }
    let clean_title = {
        let t = title.trim();
        if t.is_empty() {
            "Duck Live Web App".to_string()
        } else {
            t.chars().take(64).collect()
        }
    };
    let clean_summary = summary.trim().chars().take(240).collect::<String>();

    let now_ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);
    let requested_id = existing_id.map(|s| sanitize_app_id(&s)).unwrap_or_default();
    let id = if !requested_id.is_empty() {
        requested_id
    } else {
        let slug_part: String = clean_title
            .to_ascii_lowercase()
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
            .collect::<String>()
            .trim_matches('_')
            .chars()
            .take(18)
            .collect();
        let raw_id = if slug_part.is_empty() {
            format!("app_{now_ms}")
        } else {
            format!("app_{now_ms}_{slug_part}")
        };
        sanitize_app_id(&raw_id)
    };

    let root = live_apps_root(&app);
    let app_dir = root.join(&id);
    std::fs::create_dir_all(&app_dir)
        .map_err(|e| format!("Không tạo được thư mục app '{id}': {e}"))?;
    let index_path = app_dir.join("index.html");
    if index_path.is_file() {
        save_app_snapshot(&app_dir, now_ms);
    }
    let final_html = ensure_complete_html(trimmed_html, &clean_title);
    atomic_write_bytes(&index_path, final_html.as_bytes())
        .map_err(|e| format!("Không ghi được file index.html: {e}"))?;
    let sec_manifest = ensure_live_app_security_manifest(&app, &id, Some(&final_html));

    let mut list = load_manifest(&root);
    let preserved_created_ms = list
        .iter()
        .find(|x| x.id == id)
        .map(|x| x.created_at_ms)
        .unwrap_or(now_ms);
    let (local_ip, port) = p2p.get_local_http_origin();
    let rec = LiveWebAppRecord {
        id: id.clone(),
        title: clean_title,
        summary: clean_summary,
        accent_color: sanitize_accent_color(accent_color),
        created_at_ms: preserved_created_ms,
        url: format!("http://127.0.0.1:{port}/apps/{id}"),
        lan_url: format!("http://{local_ip}:{port}/apps/{id}?token={}", sec_manifest.app_token),
        file_path: index_path.to_string_lossy().to_string(),
        app_token: sec_manifest.app_token.clone(),
        allowed_mcp: sec_manifest.allowed_mcp.clone(),
        allowed_skills: sec_manifest.allowed_skills.clone(),
    };

    list.retain(|x| x.id != rec.id);
    list.insert(0, rec.clone());
    if list.len() > MAX_SAVED_APPS {
        let overflow = list.split_off(MAX_SAVED_APPS);
        for old in overflow {
            let old_id = sanitize_app_id(&old.id);
            if !old_id.is_empty() {
                let _ = std::fs::remove_dir_all(root.join(old_id));
            }
        }
    }
    save_manifest(&root, &list)?;

    Ok(rec)
}

pub fn list_live_apps_in_root(root: &Path, local_ip: &str, port: u16) -> Vec<LiveWebAppRecord> {
    let mut out = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    for mut rec in load_manifest(&root.to_path_buf()) {
        let id = sanitize_app_id(&rec.id);
        if id.is_empty() || !seen.insert(id.clone()) {
            continue;
        }
        let html_path = root.join(&id).join("index.html");
        if html_path.is_file() {
            rec.id = id.clone();
            rec.url = format!("http://127.0.0.1:{port}/apps/{id}");
            rec.lan_url = format!("http://{local_ip}:{port}/apps/{id}");
            rec.file_path = html_path.to_string_lossy().to_string();
            out.push(rec);
        }
    }

    if let Ok(entries) = std::fs::read_dir(root) {
        let mut extra_dirs: Vec<(String, PathBuf)> = Vec::new();
        for ent in entries.flatten() {
            let p = ent.path();
            if !p.is_dir() {
                continue;
            }
            let dir_name = ent.file_name().to_string_lossy().to_string();
            if dir_name.starts_with('.') {
                continue;
            }
            let id = sanitize_app_id(&dir_name);
            if id.is_empty() || id != dir_name || seen.contains(&id) {
                continue;
            }
            let html_path = p.join("index.html");
            if html_path.is_file() {
                seen.insert(id.clone());
                extra_dirs.push((id, html_path));
            }
        }
        extra_dirs.sort_by(|a, b| a.0.cmp(&b.0));
        for (id, html_path) in extra_dirs {
            let html = std::fs::read_to_string(&html_path).unwrap_or_default();
            let title = extract_html_title(&html).unwrap_or_else(|| id.clone());
            let created_at_ms = std::fs::metadata(&html_path)
                .and_then(|m| m.modified())
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as i64)
                .unwrap_or(0);
            out.push(LiveWebAppRecord {
                id: id.clone(),
                title,
                summary: "Live Web App trong outputs_live_web".to_string(),
                accent_color: "#38bdf8".to_string(),
                created_at_ms,
                url: format!("http://127.0.0.1:{port}/apps/{id}"),
                lan_url: format!("http://{local_ip}:{port}/apps/{id}"),
                file_path: html_path.to_string_lossy().to_string(),
                app_token: String::new(),
                allowed_mcp: Vec::new(),
                allowed_skills: Vec::new(),
            });
        }
    }

    out
}

#[tauri::command]
pub fn live_app_list(
    app: AppHandle,
    p2p: State<'_, P2pState>,
) -> Result<Vec<LiveWebAppRecord>, String> {
    let root = live_apps_root(&app);
    let (local_ip, port) = p2p.get_local_http_origin();
    Ok(list_live_apps_in_root(&root, &local_ip, port))
}

#[tauri::command]
pub fn live_app_open_folder(app: AppHandle, id: Option<String>) -> Result<String, String> {
    let root = live_apps_root(&app);
    std::fs::create_dir_all(&root)
        .map_err(|e| format!("Không tạo được thư mục outputs_live_web: {e}"))?;
    let target = if let Some(raw_id) = id {
        let clean_id = sanitize_app_id(&raw_id);
        if !clean_id.is_empty() && root.join(&clean_id).is_dir() {
            root.join(&clean_id)
        } else {
            root.clone()
        }
    } else {
        root.clone()
    };

    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("explorer.exe");
        cmd.arg(&target);
        apply_no_window(&mut cmd);
        cmd.spawn()
            .map_err(|e| format!("Không mở được thư mục outputs_live_web: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("Không mở được thư mục outputs_live_web: {e}"))?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        Command::new("xdg-open")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("Không mở được thư mục outputs_live_web: {e}"))?;
    }

    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
pub fn live_app_history_count(app: AppHandle, id: String) -> usize {
    let clean_id = sanitize_app_id(&id);
    if clean_id.is_empty() {
        return 0;
    }
    let history_dir = live_apps_root(&app).join(&clean_id).join("history");
    let Ok(entries) = std::fs::read_dir(history_dir) else {
        return 0;
    };
    entries
        .flatten()
        .filter(|e| {
            let p = e.path();
            p.is_file() && p.extension().and_then(|s| s.to_str()) == Some("html")
        })
        .count()
}

#[tauri::command]
pub fn live_app_rollback(
    app: AppHandle,
    p2p: State<'_, P2pState>,
    id: String,
) -> Result<LiveWebAppRecord, String> {
    let clean_id = sanitize_app_id(&id);
    if clean_id.is_empty() {
        return Err("ID ứng dụng không hợp lệ.".to_string());
    }
    let root = live_apps_root(&app);
    let app_dir = root.join(&clean_id);
    let history_dir = app_dir.join("history");
    let entries = std::fs::read_dir(&history_dir)
        .map_err(|_| "Chưa có bản lưu trước đó để hoàn tác.".to_string())?;
    let mut snaps: Vec<PathBuf> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| p.is_file() && p.extension().and_then(|s| s.to_str()) == Some("html"))
        .collect();
    snaps.sort();
    let latest_snap = snaps
        .pop()
        .ok_or_else(|| "Chưa có bản lưu trước đó để hoàn tác.".to_string())?;

    let prev_bytes =
        std::fs::read(&latest_snap).map_err(|e| format!("Không đọc được bản lưu trước đó: {e}"))?;
    let index_path = app_dir.join("index.html");
    std::fs::write(&index_path, &prev_bytes)
        .map_err(|e| format!("Không khôi phục được index.html: {e}"))?;
    let _ = std::fs::remove_file(&latest_snap);

    let (local_ip, port) = p2p.get_local_http_origin();
    let list = load_manifest(&root);
    let mut rec = list
        .into_iter()
        .find(|x| sanitize_app_id(&x.id) == clean_id)
        .unwrap_or_else(|| LiveWebAppRecord {
            id: clean_id.clone(),
            title: clean_id.clone(),
            summary: String::new(),
            accent_color: "#38bdf8".to_string(),
            created_at_ms: 0,
            url: String::new(),
            lan_url: String::new(),
            file_path: String::new(),
            app_token: String::new(),
            allowed_mcp: Vec::new(),
            allowed_skills: Vec::new(),
        });
    rec.id = clean_id.clone();
    rec.url = format!("http://127.0.0.1:{port}/apps/{clean_id}");
    rec.lan_url = format!("http://{local_ip}:{port}/apps/{clean_id}");
    rec.file_path = index_path.to_string_lossy().to_string();
    Ok(rec)
}

#[tauri::command]
pub fn live_app_open_native_window(
    app: AppHandle,
    p2p: State<'_, P2pState>,
    id: String,
    title: Option<String>,
) -> Result<String, String> {
    let clean_id = sanitize_app_id(&id);
    if clean_id.is_empty() {
        return Err("ID ứng dụng không hợp lệ.".to_string());
    }
    let (_, port) = p2p.get_local_http_origin();
    let url_str = format!("http://127.0.0.1:{port}/apps/{clean_id}");
    let win_label = format!(
        "liveapp_{}",
        clean_id
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
            .take(40)
            .collect::<String>()
    );
    if let Some(existing) = app.get_webview_window(&win_label) {
        let _ = existing.unminimize();
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(win_label);
    }
    let parsed_url: tauri::Url = url_str
        .parse()
        .map_err(|e| format!("URL Live Web App không hợp lệ: {e}"))?;
    let win_title = title
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| format!("Duck Live App - {clean_id}"));
    tauri::WebviewWindowBuilder::new(&app, &win_label, tauri::WebviewUrl::External(parsed_url))
        .title(&win_title)
        .inner_size(1160.0, 760.0)
        .min_inner_size(420.0, 360.0)
        .resizable(true)
        .decorations(true)
        .center()
        .build()
        .map_err(|e| format!("Không tạo được cửa sổ Native cho Live Web App: {e}"))?;
    Ok(win_label)
}

#[tauri::command]
pub fn live_app_delete(app: AppHandle, id: String) -> Result<bool, String> {
    let clean_id = sanitize_app_id(&id);
    if clean_id.is_empty() {
        return Ok(false);
    }
    let root = live_apps_root(&app);
    let _ = std::fs::remove_dir_all(root.join(&clean_id));
    let mut list = load_manifest(&root);
    let before = list.len();
    list.retain(|x| x.id != clean_id);
    if list.len() != before {
        let _ = save_manifest(&root, &list);
    }
    Ok(true)
}

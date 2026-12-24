use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use tauri::State;

use crate::backend::memory::{now_unix, MemoryDb, MemoryState, SQLITE_ROW};

const CORE_PROFILE_KEYS: &[&str] = &["user_name", "user_role", "default_city", "work_tech_stack"];

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct CognitiveFact {
    pub key: String,
    pub value: String,
    pub category: String,
    pub importance: i64,
    pub access_count: i64,
    pub effective_score: f64,
    pub last_accessed_at: i64,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct FactConflictRecord {
    pub id: i64,
    pub key: String,
    pub old_value: String,
    pub new_value: String,
    pub valid_from: i64,
    pub valid_to: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct CognitiveRule {
    pub id: i64,
    pub rule_key: String,
    pub rule_text: String,
    pub source: String,
    pub active: bool,
    pub hit_count: i64,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ToolAntiPattern {
    pub tool_name: String,
    pub error_sig: String,
    pub lesson: String,
    pub occurrences: i64,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ToolPlaybook {
    pub playbook_id: String,
    pub trigger_keywords: String,
    pub tools_csv: String,
    pub strategy_hint: String,
    pub success_count: i64,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RecentEntity {
    pub entity_key: String,
    pub entity_type: String,
    pub label: String,
    pub uri_or_path: String,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct SleepConsolidationResult {
    pub consolidated_events: usize,
    pub pruned_old_logs: usize,
    pub active_facts: usize,
    pub active_rules: usize,
    pub playbooks_count: usize,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct CognitiveContextBundle {
    pub prompt_block: String,
    pub matched_facts: Vec<CognitiveFact>,
    pub active_rules: Vec<CognitiveRule>,
    pub matched_playbooks: Vec<ToolPlaybook>,
    pub recent_entities: Vec<RecentEntity>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct CognitiveSyncBundle {
    pub facts: Vec<CognitiveFact>,
    pub rules: Vec<CognitiveRule>,
    pub playbooks: Vec<ToolPlaybook>,
    pub exported_at_ms: i64,
}

pub fn normalize_vi_ascii(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    for ch in raw.chars() {
        let mapped = match ch {
            'à' | 'á' | 'ạ' | 'ả' | 'ã' | 'â' | 'ầ' | 'ấ' | 'ậ' | 'ẩ' | 'ẫ' | 'ă' | 'ằ' | 'ắ'
            | 'ặ' | 'ẳ' | 'ẵ' | 'À' | 'Á' | 'Ạ' | 'Ả' | 'Ã' | 'Â' | 'Ầ' | 'Ấ' | 'Ậ' | 'Ẩ'
            | 'Ẫ' | 'Ă' | 'Ằ' | 'Ắ' | 'Ặ' | 'Ẳ' | 'Ẵ' => 'a',
            'è' | 'é' | 'ẹ' | 'ẻ' | 'ẽ' | 'ê' | 'ề' | 'ế' | 'ệ' | 'ể' | 'ễ' | 'È' | 'É' | 'Ẹ'
            | 'Ẻ' | 'Ẽ' | 'Ê' | 'Ề' | 'Ế' | 'Ệ' | 'Ể' | 'Ễ' => 'e',
            'ì' | 'í' | 'ị' | 'ỉ' | 'ĩ' | 'Ì' | 'Í' | 'Ị' | 'Ỉ' | 'Ĩ' => 'i',
            'ò' | 'ó' | 'ọ' | 'ỏ' | 'õ' | 'ô' | 'ồ' | 'ố' | 'ộ' | 'ổ' | 'ỗ' | 'ơ' | 'ờ' | 'ớ'
            | 'ợ' | 'ở' | 'ỡ' | 'Ò' | 'Ó' | 'Ọ' | 'Ỏ' | 'Õ' | 'Ô' | 'Ồ' | 'Ố' | 'Ộ' | 'Ổ'
            | 'Ỗ' | 'Ơ' | 'Ờ' | 'Ớ' | 'Ợ' | 'Ở' | 'Ỡ' => 'o',
            'ù' | 'ú' | 'ụ' | 'ủ' | 'ũ' | 'ư' | 'ừ' | 'ứ' | 'ự' | 'ử' | 'ữ' | 'Ù' | 'Ú' | 'Ụ'
            | 'Ủ' | 'Ũ' | 'Ư' | 'Ừ' | 'Ứ' | 'Ự' | 'Ử' | 'Ữ' => 'u',
            'ỳ' | 'ý' | 'ỵ' | 'ỷ' | 'ỹ' | 'Ỳ' | 'Ý' | 'Ỵ' | 'Ỷ' | 'Ỹ' => 'y',
            'đ' | 'Đ' => 'd',
            c => c.to_ascii_lowercase(),
        };
        out.push(mapped);
    }
    out
}

pub fn tokenize_vi_set(raw: &str) -> HashSet<String> {
    let norm = normalize_vi_ascii(raw);
    let stop: HashSet<&str> = [
        "la", "va", "cua", "cho", "voi", "cac", "nhung", "mot", "nay", "kia", "thi", "co",
        "khong", "duoc", "nhu", "the", "nao", "xem", "di", "nhe", "nha", "toi", "minh", "ban",
    ]
    .into_iter()
    .collect();

    norm.split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
        .filter(|w| w.len() >= 2 && !stop.contains(w))
        .map(|w| w.to_string())
        .collect()
}

// ============================================================================
// Hybrid Semantic Vectorizer (128-dim Signed Random Projection + Bilingual
// Synonym Expansion + Char 3-Gram Hashing) — 0ms, 0 API Cost
// ============================================================================

const SEMANTIC_CONCEPT_CLUSTERS: &[(&str, &[&str])] = &[
    ("concept_chart", &["bieu do", "do thi", "chart", "plot", "graph", "histogram", "pie", "bar", "line", "ve", "truc quan", "matplotlib", "visualize"]),
    ("concept_weather", &["thoi tiet", "nhiet do", "mua", "nang", "du bao", "weather", "forecast", "temperature", "climate", "gio"]),
    ("concept_finance", &["chung khoan", "co phieu", "gia vang", "vang", "btc", "bitcoin", "crypto", "ty gia", "usd", "stock", "price", "market", "doanh thu", "loi nhuan"]),
    ("concept_search", &["tim kiem", "tra cuu", "google", "search", "web", "tin tuc", "news", "bao chi", "lookup", "thong tin", "wiki"]),
    ("concept_sheet", &["excel", "xlsx", "csv", "sheet", "bang tinh", "google sheet", "bang du lieu", "table", "spreadsheet", "bao cao"]),
    ("concept_mail", &["email", "gmail", "thu dien tu", "gui mail", "hop thu", "inbox", "mail", "soan thu"]),
    ("concept_chat", &["zalo", "messenger", "telegram", "nhan tin", "gui tin", "chat", "tin nhan", "message"]),
    ("concept_file", &["file", "tep", "tap tin", "thu muc", "folder", "pdf", "docx", "word", "doc file", "mo file", "luu file", "xuat file"]),
    ("concept_code", &["code", "lap trinh", "python", "rust", "typescript", "git", "github", "debug", "bug", "test", "pytest", "script", "refactor", "api"]),
    ("concept_system", &["cpu", "ram", "o cung", "disk", "gpu", "pin", "battery", "he thong", "system", "process", "port", "mang", "wifi", "ping", "phan cung"]),
    ("concept_screen", &["man hinh", "screenshot", "chup anh", "ocr", "cua so", "window", "click", "chuot", "ban phim", "automation", "trinh duyet", "chrome"]),
    ("concept_media", &["nhac", "youtube", "spotify", "video", "am thanh", "phat nhac", "audio", "mp3", "mp4", "tai video"]),
    ("concept_schedule", &["lich hen", "nhac nho", "reminder", "calendar", "ghi chu", "note", "todo", "viec can lam", "bao thuc", "hen gio"]),
    ("concept_translate", &["dich", "translate", "tieng anh", "english", "tu vung", "vocab", "ngu phap", "phat am"]),
    ("concept_lottery", &["xo so", "vietlott", "kqxsmb", "ket qua xo so", "lottery", "de", "lo"]),
];

#[inline]
fn fnv1a_hash(bytes: &[u8]) -> u64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for &b in bytes {
        h ^= b as u64;
        h = h.wrapping_mul(0x0000_0100_0000_01b3);
    }
    h
}

pub fn embed_text_128(raw: &str) -> [f32; 128] {
    let mut vec = [0.0f32; 128];
    let norm = normalize_vi_ascii(raw);
    if norm.trim().is_empty() {
        return vec;
    }

    let mut add_feature = |feat: &str, weight: f32| {
        let h1 = fnv1a_hash(feat.as_bytes());
        let h2 = fnv1a_hash(format!("s:{feat}").as_bytes());
        let idx1 = (h1 as usize) & 127;
        let idx2 = (h2 as usize) & 127;
        let sign1 = if (h1 >> 63) == 0 { 1.0 } else { -1.0 };
        let sign2 = if (h2 >> 63) == 0 { 1.0 } else { -1.0 };
        vec[idx1] += sign1 * weight;
        vec[idx2] += sign2 * (weight * 0.65);
    };

    let words: Vec<&str> = norm
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|w| w.len() >= 2)
        .collect();
    for &w in &words {
        add_feature(w, 1.4);
        let b = w.as_bytes();
        if b.len() >= 4 {
            for i in 0..=(b.len() - 3) {
                if let Ok(g) = std::str::from_utf8(&b[i..i + 3]) {
                    add_feature(g, 0.35);
                }
            }
        }
    }
    for pair in words.windows(2) {
        let bg = format!("{}_{}", pair[0], pair[1]);
        add_feature(&bg, 1.8);
    }

    for (concept, aliases) in SEMANTIC_CONCEPT_CLUSTERS {
        let mut hits = 0usize;
        for alias in *aliases {
            if norm.contains(alias) {
                hits += 1;
            }
        }
        if hits > 0 {
            let w = (2.6 + (hits.min(3) as f32) * 0.6).min(4.4);
            add_feature(concept, w);
        }
    }

    let norm_sq: f32 = vec.iter().map(|v| v * v).sum();
    if norm_sq > 1e-8 {
        let inv = 1.0 / norm_sq.sqrt();
        for v in &mut vec {
            *v *= inv;
        }
    }
    vec
}

pub fn cosine_sim_128(a: &[f32; 128], b: &[f32; 128]) -> f32 {
    let mut dot = 0.0f32;
    for i in 0..128 {
        dot += a[i] * b[i];
    }
    dot.clamp(-1.0, 1.0)
}

// ============================================================================
// SQLite TTL Tool Result Cache (0ms deterministic read cache)
// ============================================================================

pub fn tool_cache_get_db(db: &MemoryDb, cache_key: &str) -> Option<String> {
    let now = now_unix();
    let stmt = db
        .prepare(
            "SELECT result_json, created_at, ttl_sec FROM tool_result_cache WHERE cache_key = ?1 LIMIT 1",
        )
        .ok()?;
    db.bind_str(stmt, 1, cache_key);
    let mut hit: Option<String> = None;
    unsafe {
        if (db.api.step)(stmt) == SQLITE_ROW {
            let res = db.col_str(stmt, 0);
            let created_at = (db.api.column_int64)(stmt, 1);
            let ttl_sec = (db.api.column_int64)(stmt, 2).max(15);
            if now.saturating_sub(created_at) <= ttl_sec && !res.trim().is_empty() {
                hit = Some(res);
            }
        }
        (db.api.finalize)(stmt);
    }
    hit
}

pub fn tool_cache_put_db(
    db: &MemoryDb,
    cache_key: &str,
    tool_name: &str,
    result_json: &str,
    ttl_sec: i64,
) {
    let now = now_unix();
    if let Ok(stmt) = db.prepare(
        "INSERT INTO tool_result_cache (cache_key, tool_name, result_json, created_at, ttl_sec)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(cache_key) DO UPDATE SET
            result_json = excluded.result_json,
            created_at = excluded.created_at,
            ttl_sec = excluded.ttl_sec",
    ) {
        db.bind_str(stmt, 1, cache_key);
        db.bind_str(stmt, 2, tool_name);
        db.bind_str(stmt, 3, result_json);
        unsafe {
            (db.api.bind_int64)(stmt, 4, now);
            (db.api.bind_int64)(stmt, 5, ttl_sec.max(15));
            (db.api.step)(stmt);
            (db.api.finalize)(stmt);
        }
    }
    if let Ok(clean_stmt) = db.prepare("DELETE FROM tool_result_cache WHERE (?1 - created_at) > ttl_sec * 4") {
        unsafe {
            (db.api.bind_int64)(clean_stmt, 1, now);
            (db.api.step)(clean_stmt);
            (db.api.finalize)(clean_stmt);
        }
    }
}

fn sensitive_turn(text: &str) -> bool {
    let low = normalize_vi_ascii(text);
    ["mat khau", "password", "passcode", "api_key", "api key", "bearer ", "access_token", "ma otp", "private key"]
        .iter().any(|word| low.contains(word))
}

fn read_cross_session_faint_memories(db: &MemoryDb, q_vec: &[f32; 128]) -> Vec<String> {
    let mut candidates: Vec<(f32, String)> = Vec::new();
    if let Ok(stmt) = db.prepare(
        "SELECT summary, tool_csv FROM episodic_logs ORDER BY id DESC LIMIT 128",
    ) {
        unsafe {
            while (db.api.step)(stmt) == SQLITE_ROW {
                let summary = db.col_str(stmt, 0);
                let tools = db.col_str(stmt, 1);
                if sensitive_turn(&summary) { continue; }
                let sim = cosine_sim_128(q_vec, &embed_text_128(&format!("{summary} {tools}")));
                if sim >= 0.34 {
                    let snippet = format!("Phiên trước · {} ({})",
                        summary.chars().take(200).collect::<String>(),
                        if tools.is_empty() { "chat" } else { &tools }
                    );
                    candidates.push((sim, snippet));
                }
            }
            (db.api.finalize)(stmt);
        }
    }
    if let Ok(stmt) = db.prepare(
        "SELECT role, content FROM ws_chat_messages WHERE role = 'user' ORDER BY id DESC LIMIT 60",
    ) {
        unsafe {
            while (db.api.step)(stmt) == SQLITE_ROW {
                let content = db.col_str(stmt, 1);
                if content.trim().len() < 12 || sensitive_turn(&content) {
                    continue;
                }
                let sim = cosine_sim_128(q_vec, &embed_text_128(&content));
                if sim >= 0.38 {
                    candidates.push((
                        sim * 0.92,
                        format!("Phiên cũ từng đề cập: '{}'", content.chars().take(95).collect::<String>()),
                    ));
                }
            }
            (db.api.finalize)(stmt);
        }
    }
    candidates.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for (_, s) in candidates {
        let key = normalize_vi_ascii(&s).chars().take(36).collect::<String>();
        if seen.insert(key) {
            out.push(s);
            if out.len() >= 2 {
                break;
            }
        }
    }
    out
}

pub fn compute_decay_score(importance: i64, last_accessed_at: i64, access_count: i64, now: i64) -> f64 {
    let days = ((now - last_accessed_at).max(0) as f64) / 86_400.0;
    let imp = ((importance.max(10)) as f64) / 100.0;
    let cnt = (access_count.max(0) as f64) + 1.0;
    let score = imp * (-0.03 * days).exp() + 0.15 * cnt.ln();
    (score * 10000.0).round() / 10000.0
}

fn normalize_error_sig(err: &str) -> String {
    let first = err.lines().next().unwrap_or("").trim();
    let mut compact = String::with_capacity(first.len().min(140));
    let mut prev_space = false;
    for ch in first.chars() {
        if ch.is_whitespace() {
            if !prev_space {
                compact.push(' ');
                prev_space = true;
            }
        } else {
            compact.push(ch);
            prev_space = false;
        }
        if compact.len() >= 140 {
            break;
        }
    }
    if compact.is_empty() {
        "unknown_error".to_string()
    } else {
        compact
    }
}

pub(crate) fn upsert_fact_db(
    db: &MemoryDb,
    key: &str,
    value: &str,
    category: &str,
    importance: i64,
) -> Result<(), String> {
    let clean_key = key.trim();
    let clean_val = value.trim();
    if clean_key.is_empty() || clean_val.is_empty() {
        return Ok(());
    }
    let now = now_unix();

    // Check existing value for Conflict Resolution archival
    if let Ok(sel) = db.prepare("SELECT value, updated_at FROM cognitive_facts WHERE key = ?1 LIMIT 1") {
        db.bind_str(sel, 1, clean_key);
        let mut old_pair: Option<(String, i64)> = None;
        unsafe {
            if (db.api.step)(sel) == SQLITE_ROW {
                old_pair = Some((db.col_str(sel, 0), (db.api.column_int64)(sel, 1)));
            }
            (db.api.finalize)(sel);
        }
        if let Some((old_val, old_ts)) = old_pair {
            if old_val != clean_val {
                if let Ok(hist) = db.prepare(
                    "INSERT INTO user_fact_history (key, old_value, new_value, valid_from, valid_to)
                     VALUES (?1, ?2, ?3, ?4, ?5)",
                ) {
                    db.bind_str(hist, 1, clean_key);
                    db.bind_str(hist, 2, &old_val);
                    db.bind_str(hist, 3, clean_val);
                    unsafe {
                        (db.api.bind_int64)(hist, 4, old_ts);
                        (db.api.bind_int64)(hist, 5, now);
                        (db.api.step)(hist);
                        (db.api.finalize)(hist);
                    }
                }
            }
        }
    }

    let stmt = db.prepare(
        "INSERT INTO cognitive_facts (key, value, category, importance, access_count, last_accessed_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)
         ON CONFLICT(key) DO UPDATE SET
            value = excluded.value,
            category = excluded.category,
            importance = MAX(cognitive_facts.importance, excluded.importance),
            access_count = cognitive_facts.access_count + 1,
            last_accessed_at = excluded.last_accessed_at,
            updated_at = excluded.updated_at",
    )?;
    db.bind_str(stmt, 1, clean_key);
    db.bind_str(stmt, 2, clean_val);
    db.bind_str(stmt, 3, if category.trim().is_empty() { "general" } else { category.trim() });
    unsafe {
        (db.api.bind_int64)(stmt, 4, importance.clamp(10, 300));
        (db.api.bind_int64)(stmt, 5, now);
        (db.api.step)(stmt);
        (db.api.finalize)(stmt);
    }
    Ok(())
}

pub(crate) fn upsert_rule_db(
    db: &MemoryDb,
    rule_key: &str,
    rule_text: &str,
    source: &str,
) -> Result<(), String> {
    let rk = rule_key.trim();
    let rt = rule_text.trim();
    if rk.is_empty() || rt.is_empty() {
        return Ok(());
    }
    let now = now_unix();
    let stmt = db.prepare(
        "INSERT INTO cognitive_rules (rule_key, rule_text, source, active, hit_count, updated_at)
         VALUES (?1, ?2, ?3, 1, 1, ?4)
         ON CONFLICT(rule_key) DO UPDATE SET
            rule_text = excluded.rule_text,
            hit_count = cognitive_rules.hit_count + 1,
            updated_at = excluded.updated_at",
    )?;
    db.bind_str(stmt, 1, rk);
    db.bind_str(stmt, 2, rt);
    db.bind_str(stmt, 3, if source.trim().is_empty() { "learned" } else { source.trim() });
    unsafe {
        (db.api.bind_int64)(stmt, 4, now);
        (db.api.step)(stmt);
        (db.api.finalize)(stmt);
    }
    Ok(())
}

fn upsert_entity_db(
    db: &MemoryDb,
    entity_key: &str,
    entity_type: &str,
    label: &str,
    uri_or_path: &str,
) {
    let now = now_unix();
    if let Ok(stmt) = db.prepare(
        "INSERT INTO recent_entities (entity_key, entity_type, label, uri_or_path, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(entity_key) DO UPDATE SET
            label = excluded.label,
            uri_or_path = excluded.uri_or_path,
            updated_at = excluded.updated_at",
    ) {
        db.bind_str(stmt, 1, entity_key);
        db.bind_str(stmt, 2, entity_type);
        db.bind_str(stmt, 3, label);
        db.bind_str(stmt, 4, uri_or_path);
        unsafe {
            (db.api.bind_int64)(stmt, 5, now);
            (db.api.step)(stmt);
            (db.api.finalize)(stmt);
        }
    }
}

fn read_all_facts(db: &MemoryDb) -> Vec<CognitiveFact> {
    let now = now_unix();
    let mut out = Vec::new();
    let Ok(stmt) = db.prepare(
        "SELECT key, value, category, importance, access_count, last_accessed_at, updated_at
         FROM cognitive_facts ORDER BY updated_at DESC LIMIT 200",
    ) else {
        return out;
    };
    unsafe {
        while (db.api.step)(stmt) == SQLITE_ROW {
            let imp = (db.api.column_int64)(stmt, 3);
            let cnt = (db.api.column_int64)(stmt, 4);
            let last_acc = (db.api.column_int64)(stmt, 5);
            out.push(CognitiveFact {
                key: db.col_str(stmt, 0),
                value: db.col_str(stmt, 1),
                category: db.col_str(stmt, 2),
                importance: imp,
                access_count: cnt,
                effective_score: compute_decay_score(imp, last_acc, cnt, now),
                last_accessed_at: last_acc,
                updated_at: (db.api.column_int64)(stmt, 6),
            });
        }
        (db.api.finalize)(stmt);
    }
    out
}

fn read_all_rules(db: &MemoryDb, only_active: bool) -> Vec<CognitiveRule> {
    let mut out = Vec::new();
    let sql = if only_active {
        "SELECT id, rule_key, rule_text, source, active, hit_count, updated_at
         FROM cognitive_rules WHERE active = 1 ORDER BY hit_count DESC, updated_at DESC LIMIT 40"
    } else {
        "SELECT id, rule_key, rule_text, source, active, hit_count, updated_at
         FROM cognitive_rules ORDER BY updated_at DESC LIMIT 80"
    };
    let Ok(stmt) = db.prepare(sql) else {
        return out;
    };
    unsafe {
        while (db.api.step)(stmt) == SQLITE_ROW {
            out.push(CognitiveRule {
                id: (db.api.column_int64)(stmt, 0),
                rule_key: db.col_str(stmt, 1),
                rule_text: db.col_str(stmt, 2),
                source: db.col_str(stmt, 3),
                active: (db.api.column_int64)(stmt, 4) != 0,
                hit_count: (db.api.column_int64)(stmt, 5),
                updated_at: (db.api.column_int64)(stmt, 6),
            });
        }
        (db.api.finalize)(stmt);
    }
    out
}

pub(crate) fn read_antipatterns_for_tools(db: &MemoryDb, tool_names: &[String]) -> Vec<ToolAntiPattern> {
    if tool_names.is_empty() {
        return Vec::new();
    }
    let wanted: HashSet<String> = tool_names.iter().map(|t| t.to_ascii_lowercase()).collect();
    let mut out = Vec::new();
    let Ok(stmt) = db.prepare(
        "SELECT tool_name, error_sig, lesson, occurrences, updated_at
         FROM tool_antipatterns ORDER BY occurrences DESC, updated_at DESC LIMIT 80",
    ) else {
        return out;
    };
    unsafe {
        while (db.api.step)(stmt) == SQLITE_ROW {
            let tname = db.col_str(stmt, 0);
            if wanted.contains(&tname.to_ascii_lowercase()) {
                out.push(ToolAntiPattern {
                    tool_name: tname,
                    error_sig: db.col_str(stmt, 1),
                    lesson: db.col_str(stmt, 2),
                    occurrences: (db.api.column_int64)(stmt, 3),
                    updated_at: (db.api.column_int64)(stmt, 4),
                });
            }
        }
        (db.api.finalize)(stmt);
    }
    out
}

pub(crate) fn read_all_playbooks(db: &MemoryDb) -> Vec<ToolPlaybook> {
    let mut out = Vec::new();
    let Ok(stmt) = db.prepare(
        "SELECT playbook_id, trigger_keywords, tools_csv, strategy_hint, success_count, updated_at
         FROM tool_playbooks ORDER BY success_count DESC, updated_at DESC LIMIT 60",
    ) else {
        return out;
    };
    unsafe {
        while (db.api.step)(stmt) == SQLITE_ROW {
            out.push(ToolPlaybook {
                playbook_id: db.col_str(stmt, 0),
                trigger_keywords: db.col_str(stmt, 1),
                tools_csv: db.col_str(stmt, 2),
                strategy_hint: db.col_str(stmt, 3),
                success_count: (db.api.column_int64)(stmt, 4),
                updated_at: (db.api.column_int64)(stmt, 5),
            });
        }
        (db.api.finalize)(stmt);
    }
    out
}

fn read_recent_entities(db: &MemoryDb, limit: usize) -> Vec<RecentEntity> {
    let mut out = Vec::new();
    let Ok(stmt) = db.prepare(
        "SELECT entity_key, entity_type, label, uri_or_path, updated_at
         FROM recent_entities ORDER BY updated_at DESC LIMIT ?1",
    ) else {
        return out;
    };
    unsafe {
        (db.api.bind_int64)(stmt, 1, limit.max(1) as i64);
        while (db.api.step)(stmt) == SQLITE_ROW {
            out.push(RecentEntity {
                entity_key: db.col_str(stmt, 0),
                entity_type: db.col_str(stmt, 1),
                label: db.col_str(stmt, 2),
                uri_or_path: db.col_str(stmt, 3),
                updated_at: (db.api.column_int64)(stmt, 4),
            });
        }
        (db.api.finalize)(stmt);
    }
    out
}

/// Zero-API Deterministic Profile & Implicit Contrastive Habit Miner (ported from proj11)
pub fn extract_and_learn_sync(
    db: &MemoryDb,
    user_prompt: &str,
    prev_user_prompt: &str,
    assistant_reply: &str,
    executed_tools: &[String],
) -> usize {
    let raw = user_prompt.trim();
    if raw.len() < 4 || sensitive_turn(raw) || sensitive_turn(assistant_reply) {
        return 0;
    }
    let norm = normalize_vi_ascii(raw);
    let mut learned = 0usize;

    // 1. Name extraction
    for pat in ["toi ten la ", "minh ten la ", "goi toi la ", "goi minh la ", "my name is "] {
        if let Some(pos) = norm.find(pat) {
            let after = &raw.chars().collect::<Vec<_>>();
            let start_chars = norm[..pos + pat.len()].chars().count();
            if start_chars < after.len() {
                let candidate: String = after[start_chars..]
                    .iter()
                    .take_while(|c| !matches!(c, '.' | ',' | '!' | '?' | ';' | '\n'))
                    .collect();
                let clean = candidate.trim();
                if clean.len() >= 2 && clean.len() <= 32 {
                    if upsert_fact_db(db, "user_name", clean, "profile", 200).is_ok() {
                        learned += 1;
                    }
                }
            }
        }
    }

    // 2. City extraction
    let cities = [
        ("ha noi", "Hà Nội"),
        ("hanoi", "Hà Nội"),
        ("da nang", "Đà Nẵng"),
        ("danang", "Đà Nẵng"),
        ("ho chi minh", "TP. Hồ Chí Minh"),
        ("tphcm", "TP. Hồ Chí Minh"),
        ("sai gon", "TP. Hồ Chí Minh"),
        ("hai phong", "Hải Phòng"),
        ("can tho", "Cần Thơ"),
        ("hue", "Huế"),
        ("nha trang", "Nha Trang"),
        ("da lat", "Đà Lạt"),
    ];
    if ["toi o ", "minh o ", "song o ", "dang o ", "nha o "]
        .iter()
        .any(|p| norm.contains(p))
    {
        for (kw, label) in cities {
            if norm.contains(kw) {
                if upsert_fact_db(db, "default_city", label, "location", 180).is_ok() {
                    learned += 1;
                }
                break;
            }
        }
    }

    // 3. Tech stack / domain
    if ["toi lam ", "minh lam ", "toi dung ", "minh dung "]
        .iter()
        .any(|p| norm.contains(p))
    {
        let stacks = [
            "python", "rust", "typescript", "fastapi", "mlflow", "tauri", "react", "next.js",
            "golang", "docker", "ai agent",
        ];
        let matched: Vec<&str> = stacks.into_iter().filter(|s| norm.contains(s)).collect();
        if !matched.is_empty() {
            let mut merged: Vec<String> = Vec::new();
            if let Ok(sel) =
                db.prepare("SELECT value FROM cognitive_facts WHERE key = 'work_tech_stack' LIMIT 1")
            {
                unsafe {
                    if (db.api.step)(sel) == SQLITE_ROW {
                        let existing_val = db.col_str(sel, 0);
                        for part in existing_val.split(',') {
                            let clean = part.trim();
                            if !clean.is_empty()
                                && !merged.iter().any(|x| x.eq_ignore_ascii_case(clean))
                            {
                                merged.push(clean.to_string());
                            }
                        }
                    }
                    (db.api.finalize)(sel);
                }
            }
            for s in matched {
                if !merged.iter().any(|x| x.eq_ignore_ascii_case(s)) {
                    merged.push(s.to_string());
                }
            }
            if upsert_fact_db(db, "work_tech_stack", &merged.join(", "), "work", 160).is_ok() {
                learned += 1;
            }
        }
    }

    // 4. Explicit behavioral rule ("lan sau nho ...", "tu gio hay ...", "luon luon ...")
    for pat in ["lan sau nho ", "lan sau hay ", "tu gio nho ", "tu gio hay ", "luon luon "] {
        if norm.contains(pat) && raw.len() <= 160 {
            let slug: String = norm
                .chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == ' ')
                .take(28)
                .map(|c| if c == ' ' { '_' } else { c })
                .collect();
            if upsert_rule_db(db, &format!("rule_{slug}"), raw, "explicit").is_ok() {
                learned += 1;
            }
            break;
        }
    }

    // 5. Implicit Contrastive Habit Miner (0 API cost)
    if !prev_user_prompt.trim().is_empty() && raw.len() <= 160 {
        let implicit_patterns: &[(&[&str], &str, &str)] = &[
            (
                &["ve bang", "dang bang", "tao bang", "bang cho de nhin"],
                "rule_prefer_markdown_table",
                "Ưu tiên trình bày dữ liệu thống kê/danh sách dưới dạng Bảng Markdown gọn gàng.",
            ),
            (
                &["ve bieu do", "ve do thi", "ve chart"],
                "rule_prefer_visual_chart",
                "Khi phân tích thống kê hoặc so sánh số liệu, chủ động đề xuất hoặc vẽ biểu đồ trực quan.",
            ),
            (
                &["ngan gon hon", "tom tat lai", "dai qua", "bot dai dong"],
                "rule_prefer_concise_reply",
                "Trả lời súc tích, gạch đầu dòng trọng tâm, tránh giải thích dài dòng.",
            ),
            (
                &["tren google sheet", "tao google sheet", "vao google sheet"],
                "rule_prefer_google_sheets",
                "Khi tạo bảng tính online, ưu tiên dùng google_workspace_web tạo trực tiếp Google Sheet.",
            ),
            (
                &["chay an", "khong bat cua so", "dung bat tab"],
                "rule_prefer_headless_browser",
                "Ưu tiên chạy trình duyệt CDP ở chế độ nền ẩn sau khi đã đăng nhập.",
            ),
        ];
        for (triggers, rkey, rtext) in implicit_patterns {
            if triggers.iter().any(|t| norm.contains(t)) {
                if upsert_rule_db(db, rkey, rtext, "implicit_habit").is_ok() {
                    learned += 1;
                }
            }
        }
    }

    // 6. Entity extraction from assistant reply (Google Sheets/Docs URLs & output files)
    for token in assistant_reply.split_whitespace() {
        let clean = token.trim_matches(|c: char| matches!(c, '(' | ')' | '[' | ']' | '"' | '\'' | ',' | '.'));
        if clean.starts_with("https://docs.google.com/spreadsheets/") {
            upsert_entity_db(db, "latest_google_sheet", "google_sheet", "Google Sheet gần nhất", clean);
        } else if clean.starts_with("https://docs.google.com/document/") {
            upsert_entity_db(db, "latest_google_doc", "google_doc", "Google Doc gần nhất", clean);
        } else if clean.contains("/apps/app_") && clean.starts_with("http") {
            upsert_entity_db(db, "latest_live_web_app", "live_web_app", "Live Web App gần nhất", clean);
        } else if (clean.contains(":\\") || clean.starts_with("outputs/"))
            && (clean.ends_with(".xlsx")
                || clean.ends_with(".csv")
                || clean.ends_with(".png")
                || clean.ends_with(".pdf"))
        {
            upsert_entity_db(db, "latest_output_file", "file", "File kết quả gần nhất", clean);
        }
    }

    // 7. Episodic log entry for Sleep Consolidation
    let now = now_unix();
    if let Ok(ep_stmt) = db.prepare(
        "INSERT INTO episodic_logs (event_type, summary, tool_csv, consolidated, created_at)
         VALUES (?1, ?2, ?3, 0, ?4)",
    ) {
        let ev_type = if executed_tools.is_empty() { "chat_turn" } else { "tool_turn" };
        let summary = format!(
            "Q: {} | A: {}",
            raw.chars().take(90).collect::<String>(),
            assistant_reply.trim().chars().take(110).collect::<String>()
        );
        db.bind_str(ep_stmt, 1, ev_type);
        db.bind_str(ep_stmt, 2, &summary);
        db.bind_str(ep_stmt, 3, &executed_tools.join(","));
        unsafe {
            (db.api.bind_int64)(ep_stmt, 4, now);
            (db.api.step)(ep_stmt);
            (db.api.finalize)(ep_stmt);
        }
    }

    learned
}

#[tauri::command]
pub fn cog_build_context(
    state: State<'_, MemoryState>,
    query: String,
) -> Result<CognitiveContextBundle, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;

    let q_tokens = tokenize_vi_set(&query);
    let q_vec = embed_text_128(&query);
    let all_facts = read_all_facts(db);

    // Hybrid score facts: CORE_PROFILE_KEYS + blended lexical overlap & 128-dim semantic cosine
    let mut scored_facts: Vec<(f64, CognitiveFact)> = all_facts
        .into_iter()
        .map(|f| {
            let is_core = CORE_PROFILE_KEYS.contains(&f.key.as_str());
            let fact_text = format!("{} {} {}", f.key, f.value, f.category);
            let f_tokens = tokenize_vi_set(&fact_text);
            let overlap = if q_tokens.is_empty() || f_tokens.is_empty() {
                0.0
            } else {
                let inter = q_tokens.intersection(&f_tokens).count() as f64;
                inter / (q_tokens.len().min(5).max(1) as f64)
            };
            let sem_sim = cosine_sim_128(&q_vec, &embed_text_128(&fact_text)).max(0.0) as f64;
            let hybrid_rel = 0.58 * overlap + 0.42 * sem_sim;
            let priority = if is_core {
                100.0 + f.effective_score
            } else {
                f.effective_score * (1.0 + 3.5 * hybrid_rel)
            };
            (priority, f)
        })
        .filter(|(prio, f)| CORE_PROFILE_KEYS.contains(&f.key.as_str()) || *prio >= 0.45)
        .collect();

    scored_facts.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    let matched_facts: Vec<CognitiveFact> = scored_facts.into_iter().take(10).map(|(_, f)| f).collect();

    if !matched_facts.is_empty() {
        let now_ts = now_unix();
        for f in &matched_facts {
            if let Ok(touch_stmt) = db.prepare(
                "UPDATE cognitive_facts SET access_count = access_count + 1, last_accessed_at = ?1 WHERE key = ?2",
            ) {
                db.bind_str(touch_stmt, 2, &f.key);
                unsafe {
                    (db.api.bind_int64)(touch_stmt, 1, now_ts);
                    (db.api.step)(touch_stmt);
                    (db.api.finalize)(touch_stmt);
                }
            }
        }
    }

    let active_rules = read_all_rules(db, true);
    let playbooks = read_all_playbooks(db);
    let mut scored_playbooks: Vec<(f64, ToolPlaybook)> = playbooks
        .into_iter()
        .filter_map(|pb| {
            if q_tokens.is_empty() {
                return None;
            }
            let pb_text = format!("{} {}", pb.trigger_keywords, pb.strategy_hint);
            let pb_toks = tokenize_vi_set(&pb_text);
            let lex_hits = q_tokens.intersection(&pb_toks).count();
            let sem_sim = cosine_sim_128(&q_vec, &embed_text_128(&pb_text)) as f64;
            if lex_hits >= 2 || sem_sim >= 0.36 {
                Some(((lex_hits as f64) * 0.45 + sem_sim * 2.0, pb))
            } else {
                None
            }
        })
        .collect();
    scored_playbooks.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    let matched_playbooks: Vec<ToolPlaybook> = scored_playbooks
        .into_iter()
        .take(3)
        .map(|(_, pb)| pb)
        .collect();

    let recent_entities = read_recent_entities(db, 5);
    let faint_memories = if query.trim().len() >= 10 {
        read_cross_session_faint_memories(db, &q_vec)
    } else {
        Vec::new()
    };

    let mut lines = Vec::new();
    if !matched_facts.is_empty() {
        let kv: Vec<String> = matched_facts
            .iter()
            .map(|f| format!("{}={}", f.key, f.value))
            .collect();
        lines.push(format!("[COGNITIVE FACTS] {}", kv.join(" | ")));
    }
    if !active_rules.is_empty() {
        let r_txt: Vec<String> = active_rules
            .iter()
            .take(6)
            .map(|r| r.rule_text.clone())
            .collect();
        lines.push(format!("[USER HABIT RULES] {}", r_txt.join(" ; ")));
    }
    if !matched_playbooks.is_empty() {
        let pb_txt: Vec<String> = matched_playbooks
            .iter()
            .map(|p| format!("{} -> [{}]", p.strategy_hint, p.tools_csv))
            .collect();
        lines.push(format!("[VERIFIED PLAYBOOKS] {}", pb_txt.join(" | ")));
    }
    if !recent_entities.is_empty() {
        let ent_txt: Vec<String> = recent_entities
            .iter()
            .take(3)
            .map(|e| format!("{}: {}", e.label, e.uri_or_path))
            .collect();
        lines.push(format!("[RECENT RESOURCES] {}", ent_txt.join(" | ")));
    }
    if !faint_memories.is_empty() {
        lines.push(format!(
            "[FAINT CROSS-SESSION MEMORY] {}",
            faint_memories.join(" | ")
        ));
    }

    Ok(CognitiveContextBundle {
        prompt_block: lines.join("\n"),
        matched_facts,
        active_rules,
        matched_playbooks,
        recent_entities,
    })
}

#[tauri::command]
pub fn cog_learn_from_turn(
    state: State<'_, MemoryState>,
    user_prompt: String,
    prev_user_prompt: String,
    assistant_reply: String,
    executed_tools: Vec<String>,
) -> Result<usize, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    Ok(extract_and_learn_sync(
        db,
        &user_prompt,
        &prev_user_prompt,
        &assistant_reply,
        &executed_tools,
    ))
}

#[tauri::command]
pub fn cog_upsert_fact(
    state: State<'_, MemoryState>,
    key: String,
    value: String,
    category: Option<String>,
    importance: Option<i64>,
) -> Result<Vec<CognitiveFact>, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    upsert_fact_db(
        db,
        &key,
        &value,
        category.as_deref().unwrap_or("profile"),
        importance.unwrap_or(120),
    )?;
    Ok(read_all_facts(db))
}

#[tauri::command]
pub fn cog_delete_fact(state: State<'_, MemoryState>, key: String) -> Result<(), String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let stmt = db.prepare("DELETE FROM cognitive_facts WHERE key = ?1")?;
    db.bind_str(stmt, 1, key.trim());
    unsafe {
        (db.api.step)(stmt);
        (db.api.finalize)(stmt);
    }
    Ok(())
}

#[tauri::command]
pub fn cog_list_fact_conflicts(state: State<'_, MemoryState>) -> Result<Vec<FactConflictRecord>, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let mut out = Vec::new();
    let stmt = db.prepare(
        "SELECT id, key, old_value, new_value, valid_from, valid_to
         FROM user_fact_history ORDER BY valid_to DESC LIMIT 30",
    )?;
    unsafe {
        while (db.api.step)(stmt) == SQLITE_ROW {
            out.push(FactConflictRecord {
                id: (db.api.column_int64)(stmt, 0),
                key: db.col_str(stmt, 1),
                old_value: db.col_str(stmt, 2),
                new_value: db.col_str(stmt, 3),
                valid_from: (db.api.column_int64)(stmt, 4),
                valid_to: (db.api.column_int64)(stmt, 5),
            });
        }
        (db.api.finalize)(stmt);
    }
    Ok(out)
}

#[tauri::command]
pub fn cog_upsert_rule(
    state: State<'_, MemoryState>,
    rule_key: String,
    rule_text: String,
    source: Option<String>,
) -> Result<Vec<CognitiveRule>, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let clean_key = if rule_key.trim().is_empty() {
        format!("rule_manual_{}", now_unix() % 100_000)
    } else {
        rule_key.trim().to_string()
    };
    upsert_rule_db(db, &clean_key, &rule_text, source.as_deref().unwrap_or("manual"))?;
    Ok(read_all_rules(db, false))
}

#[tauri::command]
pub fn cog_record_tool_outcome(
    state: State<'_, MemoryState>,
    tool_name: String,
    ok: bool,
    error_text: Option<String>,
    user_query: Option<String>,
) -> Result<(), String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let now = now_unix();
    let clean_tool = tool_name.trim();
    if clean_tool.is_empty() {
        return Ok(());
    }

    if !ok {
        let raw_err = error_text.unwrap_or_default();
        let sig = normalize_error_sig(&raw_err);
        let lesson = format!(
            "Tránh lặp lại lỗi trên `{clean_tool}`: kiểm tra kỹ tham số JSON schema trước khi gọi ({sig})."
        );
        let stmt = db.prepare(
            "INSERT INTO tool_antipatterns (tool_name, error_sig, lesson, occurrences, updated_at)
             VALUES (?1, ?2, ?3, 1, ?4)
             ON CONFLICT(tool_name, error_sig) DO UPDATE SET
                occurrences = tool_antipatterns.occurrences + 1,
                updated_at = excluded.updated_at",
        )?;
        db.bind_str(stmt, 1, clean_tool);
        db.bind_str(stmt, 2, &sig);
        db.bind_str(stmt, 3, &lesson);
        unsafe {
            (db.api.bind_int64)(stmt, 4, now);
            (db.api.step)(stmt);
            (db.api.finalize)(stmt);
        }
    } else if let Some(q) = user_query.filter(|s| s.trim().len() >= 8) {
        let toks: Vec<String> = tokenize_vi_set(&q).into_iter().take(6).collect();
        if toks.len() >= 2 {
            let pb_id = format!("pb_{}", clean_tool.to_ascii_lowercase());
            let kw = toks.join(" ");
            let hint = format!("Tác vụ '{}' đã chạy thành công bằng `{}`", q.trim().chars().take(60).collect::<String>(), clean_tool);
            let stmt = db.prepare(
                "INSERT INTO tool_playbooks (playbook_id, trigger_keywords, tools_csv, strategy_hint, success_count, updated_at)
                 VALUES (?1, ?2, ?3, ?4, 1, ?5)
                 ON CONFLICT(playbook_id) DO UPDATE SET
                    trigger_keywords = excluded.trigger_keywords,
                    strategy_hint = excluded.strategy_hint,
                    success_count = tool_playbooks.success_count + 1,
                    updated_at = excluded.updated_at",
            )?;
            db.bind_str(stmt, 1, &pb_id);
            db.bind_str(stmt, 2, &kw);
            db.bind_str(stmt, 3, clean_tool);
            db.bind_str(stmt, 4, &hint);
            unsafe {
                (db.api.bind_int64)(stmt, 5, now);
                (db.api.step)(stmt);
                (db.api.finalize)(stmt);
            }
        }
    }
    Ok(())
}

/// Sleep Cycle Consolidator: synthesizes episodic logs into durable playbooks & prunes logs > 14 days
#[tauri::command]
pub fn cog_consolidate_sleep(state: State<'_, MemoryState>) -> Result<SleepConsolidationResult, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let now = now_unix();

    let mut unconsolidated: Vec<(i64, String, String)> = Vec::new();
    if let Ok(stmt) = db.prepare(
        "SELECT id, summary, tool_csv FROM episodic_logs WHERE consolidated = 0 ORDER BY id ASC LIMIT 100",
    ) {
        unsafe {
            while (db.api.step)(stmt) == SQLITE_ROW {
                unconsolidated.push((
                    (db.api.column_int64)(stmt, 0),
                    db.col_str(stmt, 1),
                    db.col_str(stmt, 2),
                ));
            }
            (db.api.finalize)(stmt);
        }
    }

    let consolidated_events = unconsolidated.len();
    db.exec_sql("BEGIN IMMEDIATE")?;
    let batch = (|| -> Result<(), String> {
        for (row_id, summary, tool_csv) in unconsolidated {
            if !tool_csv.trim().is_empty() && !sensitive_turn(&summary) {
                let pb_id = format!("sleep_{}", tool_csv);
                let mut kws: Vec<String> = tokenize_vi_set(&summary).into_iter().collect();
                kws.sort_by(|a,b| b.len().cmp(&a.len()).then(a.cmp(b)));
                kws.truncate(8);
                if !kws.is_empty() {
                    let pb_stmt = db.prepare(
                        "INSERT INTO tool_playbooks (playbook_id, trigger_keywords, tools_csv, strategy_hint, success_count, updated_at)
                         VALUES (?1, ?2, ?3, ?4, 1, ?5)
                         ON CONFLICT(playbook_id) DO UPDATE SET
                            success_count = tool_playbooks.success_count + 1,
                            updated_at = excluded.updated_at",
                    )?;
                    db.bind_str(pb_stmt, 1, &pb_id);
                    db.bind_str(pb_stmt, 2, &kws.join(" "));
                    db.bind_str(pb_stmt, 3, &tool_csv);
                    db.bind_str(pb_stmt, 4, &summary.chars().take(120).collect::<String>());
                    unsafe {
                        (db.api.bind_int64)(pb_stmt, 5, now);
                    }
                    finish_session_write(db, pb_stmt)?;
                }
            }
            let upd = db.prepare("UPDATE episodic_logs SET consolidated = 1 WHERE id = ?1")?;
            unsafe {
                (db.api.bind_int64)(upd, 1, row_id);
            }
            finish_session_write(db, upd)?;
        }
        db.exec_sql("COMMIT")
    })();
    if let Err(err) = batch {
        let _ = db.exec_sql("ROLLBACK");
        return Err(err);
    }

    // Prune episodic logs older than 14 days
    let cutoff = now - 14 * 86_400;
    let mut pruned_old_logs = 0usize;
    if let Ok(cnt_stmt) = db.prepare("SELECT COUNT(*) FROM episodic_logs WHERE consolidated = 1 AND created_at < ?1") {
        unsafe {
            (db.api.bind_int64)(cnt_stmt, 1, cutoff);
            if (db.api.step)(cnt_stmt) == SQLITE_ROW {
                pruned_old_logs = (db.api.column_int64)(cnt_stmt, 0).max(0) as usize;
            }
            (db.api.finalize)(cnt_stmt);
        }
    }
    if pruned_old_logs > 0 {
        if let Ok(del_stmt) = db.prepare("DELETE FROM episodic_logs WHERE consolidated = 1 AND created_at < ?1") {
            unsafe {
                (db.api.bind_int64)(del_stmt, 1, cutoff);
                (db.api.step)(del_stmt);
                (db.api.finalize)(del_stmt);
            }
        }
    }

    // Prune expired tool result cache entries during sleep consolidation
    if let Ok(cache_del) = db.prepare("DELETE FROM tool_result_cache WHERE (?1 - created_at) > ttl_sec") {
        unsafe {
            (db.api.bind_int64)(cache_del, 1, now);
            (db.api.step)(cache_del);
            (db.api.finalize)(cache_del);
        }
    }

    let facts = read_all_facts(db);
    let rules = read_all_rules(db, true);
    let playbooks = read_all_playbooks(db);

    Ok(SleepConsolidationResult {
        consolidated_events,
        pruned_old_logs,
        active_facts: facts.len(),
        active_rules: rules.len(),
        playbooks_count: playbooks.len(),
    })
}

pub(crate) fn export_sync_bundle_db(state: &MemoryState) -> Result<CognitiveSyncBundle, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    Ok(CognitiveSyncBundle {
        facts: read_all_facts(db),
        rules: read_all_rules(db, false),
        playbooks: read_all_playbooks(db),
        exported_at_ms: now_unix() * 1000,
    })
}

pub(crate) fn import_sync_bundle_db(
    state: &MemoryState,
    bundle: &CognitiveSyncBundle,
) -> Result<usize, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let mut merged = 0usize;
    for f in &bundle.facts {
        if upsert_fact_db(db, &f.key, &f.value, &f.category, f.importance).is_ok() {
            merged += 1;
        }
    }
    for r in &bundle.rules {
        if upsert_rule_db(db, &r.rule_key, &r.rule_text, &r.source).is_ok() {
            merged += 1;
        }
    }
    let now = now_unix();
    for pb in &bundle.playbooks {
        if let Ok(stmt) = db.prepare(
            "INSERT INTO tool_playbooks (playbook_id, trigger_keywords, tools_csv, strategy_hint, success_count, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(playbook_id) DO UPDATE SET
                trigger_keywords = excluded.trigger_keywords,
                tools_csv = excluded.tools_csv,
                strategy_hint = excluded.strategy_hint,
                success_count = MAX(tool_playbooks.success_count, excluded.success_count),
                updated_at = excluded.updated_at",
        ) {
            db.bind_str(stmt, 1, &pb.playbook_id);
            db.bind_str(stmt, 2, &pb.trigger_keywords);
            db.bind_str(stmt, 3, &pb.tools_csv);
            db.bind_str(stmt, 4, &pb.strategy_hint);
            unsafe {
                (db.api.bind_int64)(stmt, 5, pb.success_count.max(1));
                (db.api.bind_int64)(stmt, 6, now);
                (db.api.step)(stmt);
                (db.api.finalize)(stmt);
            }
            merged += 1;
        }
    }
    Ok(merged)
}

// ============================================================================
// Multi-Session Rich Workspace Chat Storage (SQLite)
// ============================================================================

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct WsChatSessionSummary {
    pub session_id: String,
    pub title: String,
    pub message_count: i64,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct WsChatMessageRecord {
    pub id: i64,
    pub session_id: String,
    pub role: String,
    pub content: String,
    pub meta_json: String,
    pub created_at: i64,
}

fn list_ws_sessions_db(db: &MemoryDb) -> Vec<WsChatSessionSummary> {
    let mut out = Vec::new();
    let Ok(stmt) = db.prepare(
        "SELECT s.session_id, s.title,
                (SELECT COUNT(*) FROM ws_chat_messages m WHERE m.session_id = s.session_id) AS msg_cnt,
                s.created_at, s.updated_at
         FROM ws_chat_sessions s
         ORDER BY s.updated_at DESC LIMIT 60",
    ) else {
        return out;
    };
    unsafe {
        while (db.api.step)(stmt) == SQLITE_ROW {
            out.push(WsChatSessionSummary {
                session_id: db.col_str(stmt, 0),
                title: db.col_str(stmt, 1),
                message_count: (db.api.column_int64)(stmt, 2),
                created_at: (db.api.column_int64)(stmt, 3),
                updated_at: (db.api.column_int64)(stmt, 4),
            });
        }
        (db.api.finalize)(stmt);
    }
    out
}

#[tauri::command]
pub fn ws_session_list(state: State<'_, MemoryState>) -> Result<Vec<WsChatSessionSummary>, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let mut list = list_ws_sessions_db(db);
    if list.is_empty() {
        let now = now_unix();
        let def_id = format!("sess_{now}");
        if let Ok(stmt) = db.prepare(
            "INSERT INTO ws_chat_sessions (session_id, title, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?3)",
        ) {
            db.bind_str(stmt, 1, &def_id);
            db.bind_str(stmt, 2, "Phiên làm việc mới");
            unsafe {
                (db.api.bind_int64)(stmt, 3, now);
                (db.api.step)(stmt);
                (db.api.finalize)(stmt);
            }
        }
        list = list_ws_sessions_db(db);
    }
    Ok(list)
}

fn session_transaction(db: &MemoryDb, write: impl FnOnce() -> Result<(), String>) -> Result<(), String> {
    db.exec_sql("BEGIN IMMEDIATE")?;
    if let Err(error) = write().and_then(|_| db.exec_sql("COMMIT")) {
        let _ = db.exec_sql("ROLLBACK");
        return Err(error);
    }
    Ok(())
}

fn finish_session_write(db: &MemoryDb, stmt: *mut std::ffi::c_void) -> Result<(), String> {
    let status = unsafe {
        let status = (db.api.step)(stmt);
        (db.api.finalize)(stmt);
        status
    };
    const SQLITE_DONE: i32 = 101;
    if status != SQLITE_DONE {
        return Err(format!("Không thể ghi bộ nhớ (SQLite {status})"));
    }
    Ok(())
}

#[tauri::command]
pub fn ws_session_create(
    state: State<'_, MemoryState>,
    title: Option<String>,
) -> Result<WsChatSessionSummary, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let now = now_unix();
    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| e.to_string())?;
    let sid = format!("sess_{}_{}", now, timestamp.as_nanos());
    let clean_title = title
        .as_deref()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .unwrap_or("Phiên mới")
        .to_string();

    let stmt = db.prepare(
        "INSERT INTO ws_chat_sessions (session_id, title, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?3)",
    )?;
    db.bind_str(stmt, 1, &sid);
    db.bind_str(stmt, 2, &clean_title);
    unsafe {
        (db.api.bind_int64)(stmt, 3, now);
    }
    finish_session_write(db, stmt)?;
    Ok(WsChatSessionSummary {
        session_id: sid,
        title: clean_title,
        message_count: 0,
        created_at: now,
        updated_at: now,
    })
}

#[tauri::command]
pub fn ws_session_load(
    state: State<'_, MemoryState>,
    session_id: String,
) -> Result<Vec<WsChatMessageRecord>, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let mut out = Vec::new();
    let stmt = db.prepare(
        "SELECT * FROM (
            SELECT id, session_id, role, content, meta_json, created_at
            FROM ws_chat_messages WHERE session_id = ?1 ORDER BY id DESC LIMIT 300
         ) ORDER BY id ASC",
    )?;
    db.bind_str(stmt, 1, session_id.trim());
    unsafe {
        while (db.api.step)(stmt) == SQLITE_ROW {
            out.push(WsChatMessageRecord {
                id: (db.api.column_int64)(stmt, 0),
                session_id: db.col_str(stmt, 1),
                role: db.col_str(stmt, 2),
                content: db.col_str(stmt, 3),
                meta_json: db.col_str(stmt, 4),
                created_at: (db.api.column_int64)(stmt, 5),
            });
        }
        (db.api.finalize)(stmt);
    }
    Ok(out)
}

#[tauri::command]
pub fn ws_session_append(
    state: State<'_, MemoryState>,
    session_id: String,
    role: String,
    content: String,
    meta_json: Option<String>,
) -> Result<(), String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let sid = session_id.trim();
    if sid.is_empty() || content.trim().is_empty() {
        return Ok(());
    }
    let now = now_unix();

    let title: String = content.trim().lines().next().unwrap_or("Hội thoại").chars().take(40).collect();
    let is_user = role.trim() == "user";
    session_transaction(db, || {
        let session = db.prepare(
            "INSERT INTO ws_chat_sessions (session_id, title, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?3)
             ON CONFLICT(session_id) DO UPDATE SET
             title = CASE WHEN ?4 AND title IN ('Phiên mới', 'Phiên làm việc mới')
                          THEN excluded.title ELSE title END,
             updated_at = excluded.updated_at",
        )?;
        db.bind_str(session, 1, sid);
        db.bind_str(session, 2, if is_user { &title } else { "Phiên mới" });
        unsafe {
            (db.api.bind_int64)(session, 3, now);
            (db.api.bind_int64)(session, 4, i64::from(is_user));
        }
        finish_session_write(db, session)?;
        let stmt = db.prepare(
            "INSERT INTO ws_chat_messages (session_id, role, content, meta_json, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
        )?;
        db.bind_str(stmt, 1, sid);
        db.bind_str(stmt, 2, role.trim());
        db.bind_str(stmt, 3, content.trim());
        db.bind_str(stmt, 4, meta_json.as_deref().unwrap_or("{}"));
        unsafe {
            (db.api.bind_int64)(stmt, 5, now);
        }
        finish_session_write(db, stmt)
    })
}

#[tauri::command]
pub fn ws_session_delete(
    state: State<'_, MemoryState>,
    session_id: String,
) -> Result<Vec<WsChatSessionSummary>, String> {
    let guard = state.inner.lock().map_err(|e| e.to_string())?;
    let db = guard.as_ref().ok_or("SQLite chưa sẵn sàng")?;
    let sid = session_id.trim();
    session_transaction(db, || {
        for sql in [
            "DELETE FROM ws_chat_messages WHERE session_id = ?1",
            "DELETE FROM ws_chat_sessions WHERE session_id = ?1",
        ] {
            let stmt = db.prepare(sql)?;
            db.bind_str(stmt, 1, sid);
            finish_session_write(db, stmt)?;
        }
        Ok(())
    })?;
    drop(guard);
    ws_session_list(state)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_time_decay_and_vi_normalization() {
        assert!(sensitive_turn("Đổi MẬT KHẨU giúp tôi"));
        assert!(!sensitive_turn("Hãy tổng kết dữ liệu hôm qua"));
        let now = 1_800_000_000;
        let fresh = compute_decay_score(100, now, 3, now);
        let stale = compute_decay_score(100, now - 30 * 86_400, 1, now);
        assert!(fresh > stale, "Freshly accessed fact must outrank 30-day stale fact");

        let norm = normalize_vi_ascii("Đọc hộp thư Gmail rồi vẽ biểu đồ cột ở Đà Nẵng");
        assert_eq!(norm, "doc hop thu gmail roi ve bieu do cot o da nang");
    }
}

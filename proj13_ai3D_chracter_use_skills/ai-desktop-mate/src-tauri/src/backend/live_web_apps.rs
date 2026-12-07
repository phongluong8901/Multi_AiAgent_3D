use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, State};

use crate::backend::p2p::P2pState;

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

fn live_apps_root(app: &AppHandle) -> PathBuf {
    app.path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("duck_ai_manager"))
        .join("live_apps")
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

fn load_manifest(root: &PathBuf) -> Vec<LiveWebAppRecord> {
    let manifest_path = root.join("manifest.json");
    let Ok(raw) = std::fs::read_to_string(&manifest_path) else {
        return Vec::new();
    };
    serde_json::from_str(&raw).unwrap_or_default()
}

fn save_manifest(root: &PathBuf, items: &[LiveWebAppRecord]) -> Result<(), String> {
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
        lan_url: format!("http://{local_ip}:{port}/apps/{id}"),
        file_path: index_path.to_string_lossy().to_string(),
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

#[tauri::command]
pub fn live_app_list(
    app: AppHandle,
    p2p: State<'_, P2pState>,
) -> Result<Vec<LiveWebAppRecord>, String> {
    let root = live_apps_root(&app);
    let (local_ip, port) = p2p.get_local_http_origin();
    let mut out = Vec::new();
    for mut rec in load_manifest(&root) {
        let id = sanitize_app_id(&rec.id);
        if id.is_empty() {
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
    Ok(out)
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
        });
    rec.id = clean_id.clone();
    rec.url = format!("http://127.0.0.1:{port}/apps/{clean_id}");
    rec.lan_url = format!("http://{local_ip}:{port}/apps/{clean_id}");
    rec.file_path = index_path.to_string_lossy().to_string();
    Ok(rec)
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

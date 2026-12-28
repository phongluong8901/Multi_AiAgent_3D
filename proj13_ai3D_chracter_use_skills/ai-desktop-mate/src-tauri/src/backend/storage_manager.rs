use crate::backend::memory::MemoryState;
use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::{Manager, State};

#[derive(Serialize, Clone, Debug)]
pub struct StorageCategoryItem {
    pub id: String,
    pub label: String,
    pub description: String,
    pub bytes: u64,
    pub file_count: u64,
    pub cleanable: bool,
    pub action_label: String,
    pub risk_level: String, // "safe" | "caution" | "protected"
}

#[derive(Serialize, Clone, Debug)]
pub struct BloatedFileItem {
    pub path: String,
    pub display_path: String,
    pub category: String,
    pub bytes: u64,
    pub modified_ts: u64,
    pub safe_to_delete: bool,
    pub protected_reason: Option<String>,
}

#[derive(Serialize, Clone, Debug)]
pub struct DiskStorageReport {
    pub total_bytes: u64,
    pub total_files: u64,
    pub app_data_dir: String,
    pub legacy_data_dir: String,
    pub categories: Vec<StorageCategoryItem>,
    pub largest_files: Vec<BloatedFileItem>,
}

#[derive(Serialize, Clone, Debug)]
pub struct StorageCleanResult {
    pub ok: bool,
    pub freed_bytes: u64,
    pub removed_files: u64,
    pub message: String,
}

fn resolve_scan_roots(app: &tauri::AppHandle) -> (PathBuf, Option<PathBuf>) {
    let app_data = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("duck_ai_manager"));
    let legacy_data = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|p| p.join("data"));
    (app_data, legacy_data)
}

fn is_protected_file(path: &Path) -> Option<String> {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    if name == "mate_memory.db" || name == "mate_memory.db-wal" || name == "mate_memory.db-shm" {
        return Some("File CSDL đang mở — hãy dùng nút Nén DB (VACUUM) thay vì xóa trực tiếp.".to_string());
    }
    if name == ".env" || name.starts_with(".env.") || name.contains("vault") || name.contains("secret") {
        return Some("Chứa cấu hình / API key nhạy cảm.".to_string());
    }
    None
}

fn classify_file(rel: &str, path: &Path) -> &'static str {
    let rel_l = rel.replace('\\', "/").to_lowercase();
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();

    if name.starts_with("mate_memory.db") || ext == "db" || ext == "sqlite" || ext == "sqlite3" {
        return "sqlite_db";
    }
    if rel_l.starts_with("piper/") || rel_l.contains("/piper/") {
        return "piper_tts";
    }
    if rel_l.starts_with("vocab_images") || rel_l.contains("/vocab_images") {
        return "vocab_images";
    }
    if rel_l.starts_with("live_apps/") || rel_l.contains("/live_apps/") {
        return "live_apps";
    }
    if ext == "log"
        || ext == "tmp"
        || ext == "bak"
        || ext == "old"
        || rel_l.contains("cache")
        || rel_l.contains("temp")
        || rel_l.contains("screenshot")
        || rel_l.contains("export")
        || rel_l.contains("workspace_outputs")
        || name == "debug.log"
    {
        return "logs_temp";
    }
    "other_data"
}

fn walk_collect(
    root: &Path,
    prefix_label: &str,
    dir: &Path,
    depth: usize,
    out_files: &mut Vec<BloatedFileItem>,
) {
    if depth > 8 || !dir.exists() {
        return;
    }
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let p = entry.path();
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        if meta.is_dir() {
            // Skip Chromium/WebView2 internal EBWebView directory to avoid scanning locked browser binaries
            let dname = entry.file_name().to_string_lossy().to_lowercase();
            if dname == "ebwebview" || dname == "webview2" || dname == ".git" || dname == "node_modules" {
                continue;
            }
            walk_collect(root, prefix_label, &p, depth + 1, out_files);
        } else if meta.is_file() {
            let rel = p
                .strip_prefix(root)
                .map(|r| r.to_string_lossy().replace('\\', "/"))
                .unwrap_or_else(|_| p.to_string_lossy().replace('\\', "/"));
            let cat = classify_file(&rel, &p);
            let modified_ts = meta
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let protected_reason = is_protected_file(&p);
            out_files.push(BloatedFileItem {
                path: p.to_string_lossy().to_string(),
                display_path: format!("{prefix_label}/{rel}"),
                category: cat.to_string(),
                bytes: meta.len(),
                modified_ts,
                safe_to_delete: protected_reason.is_none(),
                protected_reason,
            });
        }
    }
}

fn dir_size_and_count(path: &Path) -> (u64, u64) {
    if !path.exists() {
        return (0, 0);
    }
    if path.is_file() {
        return (path.metadata().map(|m| m.len()).unwrap_or(0), 1);
    }
    let mut total_b = 0u64;
    let mut total_c = 0u64;
    if let Ok(entries) = fs::read_dir(path) {
        for entry in entries.flatten() {
            let (b, c) = dir_size_and_count(&entry.path());
            total_b = total_b.saturating_add(b);
            total_c = total_c.saturating_add(c);
        }
    }
    (total_b, total_c)
}

#[tauri::command]
pub fn storage_scan_disk_usage(app: tauri::AppHandle) -> Result<DiskStorageReport, String> {
    let (app_data, legacy_data) = resolve_scan_roots(&app);
    let mut all_files: Vec<BloatedFileItem> = Vec::new();

    if app_data.exists() {
        walk_collect(&app_data, "AppData", &app_data, 0, &mut all_files);
    }
    if let Some(ref leg) = legacy_data {
        if leg.exists() && leg != &app_data {
            walk_collect(leg, "WorkspaceData", leg, 0, &mut all_files);
        }
    }

    // Also include workspace debug.log if it exists in project root
    if let Some(proj_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
        let dbg_log = proj_root.join("debug.log");
        if dbg_log.is_file() {
            if let Ok(meta) = dbg_log.metadata() {
                let modified_ts = meta
                    .modified()
                    .ok()
                    .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                    .map(|d| d.as_secs())
                    .unwrap_or(0);
                all_files.push(BloatedFileItem {
                    path: dbg_log.to_string_lossy().to_string(),
                    display_path: "Workspace/debug.log".to_string(),
                    category: "logs_temp".to_string(),
                    bytes: meta.len(),
                    modified_ts,
                    safe_to_delete: true,
                    protected_reason: None,
                });
            }
        }
    }

    let mut total_bytes = 0u64;
    let total_files = all_files.len() as u64;

    let mut cat_bytes = std::collections::HashMap::<&str, (u64, u64)>::new();
    for f in &all_files {
        total_bytes = total_bytes.saturating_add(f.bytes);
        let entry = cat_bytes.entry(match f.category.as_str() {
            "sqlite_db" => "sqlite_db",
            "piper_tts" => "piper_tts",
            "vocab_images" => "vocab_images",
            "live_apps" => "live_apps",
            "logs_temp" => "logs_temp",
            _ => "other_data",
        }).or_insert((0, 0));
        entry.0 = entry.0.saturating_add(f.bytes);
        entry.1 = entry.1.saturating_add(1);
    }

    let get_stat = |k: &str| -> (u64, u64) { *cat_bytes.get(k).unwrap_or(&(0, 0)) };

    let (sq_b, sq_c) = get_stat("sqlite_db");
    let (pi_b, pi_c) = get_stat("piper_tts");
    let (vb_b, vb_c) = get_stat("vocab_images");
    let (la_b, la_c) = get_stat("live_apps");
    let (lg_b, lg_c) = get_stat("logs_temp");
    let (ot_b, ot_c) = get_stat("other_data");

    let categories = vec![
        StorageCategoryItem {
            id: "logs_temp".to_string(),
            label: "File Log, Temp & Ảnh Chụp Tạm".to_string(),
            description: "debug.log, file tạm, ảnh chụp màn hình & dữ liệu xuất cũ trên ổ cứng.".to_string(),
            bytes: lg_b,
            file_count: lg_c,
            cleanable: lg_b > 0,
            action_label: "Dọn Sạch".to_string(),
            risk_level: "safe".to_string(),
        },
        StorageCategoryItem {
            id: "vocab_images".to_string(),
            label: "Cache Ảnh Từ Vựng Tiếng Anh".to_string(),
            description: "Ảnh minh họa từ vựng lưu trong AppData/vocab_images (tự tải lại khi học).".to_string(),
            bytes: vb_b,
            file_count: vb_c,
            cleanable: vb_b > 0,
            action_label: "Xóa Cache Ảnh".to_string(),
            risk_level: "safe".to_string(),
        },
        StorageCategoryItem {
            id: "piper_tts".to_string(),
            label: "Model Giọng Đọc Offline Piper ONNX".to_string(),
            description: "Bộ chạy Piper CPU 0ms & model giọng Tiếng Việt (~85MB). Có thể cài lại bất cứ lúc nào.".to_string(),
            bytes: pi_b,
            file_count: pi_c,
            cleanable: pi_b > 0,
            action_label: "Gỡ Model Piper".to_string(),
            risk_level: "caution".to_string(),
        },
        StorageCategoryItem {
            id: "sqlite_db".to_string(),
            label: "CSDL SQLite (Trí Nhớ, Chat, Cấu Hình)".to_string(),
            description: "mate_memory.db & WAL log. Dùng Nén DB (VACUUM) để thu gọn khoảng trống an toàn không mất dữ liệu.".to_string(),
            bytes: sq_b,
            file_count: sq_c,
            cleanable: sq_b > 0,
            action_label: "Nén DB (VACUUM)".to_string(),
            risk_level: "safe".to_string(),
        },
        StorageCategoryItem {
            id: "live_apps".to_string(),
            label: "Live Web Apps Đã Tạo".to_string(),
            description: "Mã nguồn các ứng dụng web độc lập bạn đã tạo trong Live Web Studio.".to_string(),
            bytes: la_b,
            file_count: la_c,
            cleanable: false,
            action_label: "Quản lý ở tab File".to_string(),
            risk_level: "caution".to_string(),
        },
        StorageCategoryItem {
            id: "other_data".to_string(),
            label: "Dữ Liệu Khác Trong AppData".to_string(),
            description: "Các file cấu hình, vault hoặc gói mở rộng lưu trên ổ cứng.".to_string(),
            bytes: ot_b,
            file_count: ot_c,
            cleanable: false,
            action_label: "Xem ở tab File".to_string(),
            risk_level: "protected".to_string(),
        },
    ];

    all_files.sort_by(|a, b| b.bytes.cmp(&a.bytes));
    let largest_files = all_files.into_iter().take(30).collect();

    Ok(DiskStorageReport {
        total_bytes,
        total_files,
        app_data_dir: app_data.to_string_lossy().to_string(),
        legacy_data_dir: legacy_data
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default(),
        categories,
        largest_files,
    })
}

#[tauri::command]
pub fn storage_clean_category(
    app: tauri::AppHandle,
    mem_state: State<'_, MemoryState>,
    category: String,
) -> Result<StorageCleanResult, String> {
    let (app_data, legacy_data) = resolve_scan_roots(&app);

    match category.as_str() {
        "vacuum_db" | "sqlite_db" => {
            let db_path = PathBuf::from(&mem_state.db_path);
            let wal_path = PathBuf::from(format!("{}-wal", mem_state.db_path));
            let before = db_path.metadata().map(|m| m.len()).unwrap_or(0)
                + wal_path.metadata().map(|m| m.len()).unwrap_or(0);
            {
                let guard = mem_state
                    .inner
                    .lock()
                    .map_err(|_| "Không khóa được SQLite DB".to_string())?;
                if let Some(ref db) = *guard {
                    db.exec_sql("PRAGMA wal_checkpoint(TRUNCATE); VACUUM;")?;
                } else {
                    return Err("SQLite DB chưa sẵn sàng.".to_string());
                }
            }
            let after = db_path.metadata().map(|m| m.len()).unwrap_or(0)
                + wal_path.metadata().map(|m| m.len()).unwrap_or(0);
            let freed = before.saturating_sub(after);
            Ok(StorageCleanResult {
                ok: true,
                freed_bytes: freed,
                removed_files: 0,
                message: format!(
                    "Đã nén CSDL SQLite (WAL checkpoint + VACUUM), thu hồi {} KB.",
                    freed / 1024
                ),
            })
        }
        "piper_tts" => {
            let dir = app_data.join("piper");
            if !dir.exists() {
                return Ok(StorageCleanResult {
                    ok: true,
                    freed_bytes: 0,
                    removed_files: 0,
                    message: "Thư mục Piper Offline TTS chưa được cài đặt.".to_string(),
                });
            }
            let (b, c) = dir_size_and_count(&dir);
            fs::remove_dir_all(&dir).map_err(|e| format!("Không xóa được thư mục Piper: {e}"))?;
            Ok(StorageCleanResult {
                ok: true,
                freed_bytes: b,
                removed_files: c,
                message: format!("Đã gỡ Piper Offline TTS ({:.2} MB).", b as f64 / (1024.0 * 1024.0)),
            })
        }
        "vocab_images" => {
            let mut freed = 0u64;
            let mut count = 0u64;
            for folder in ["vocab_images", "vocab_images_v2", "vocab_images_v3"] {
                let dir = app_data.join(folder);
                if dir.exists() {
                    let (b, c) = dir_size_and_count(&dir);
                    if fs::remove_dir_all(&dir).is_ok() {
                        freed = freed.saturating_add(b);
                        count = count.saturating_add(c);
                    }
                }
            }
            Ok(StorageCleanResult {
                ok: true,
                freed_bytes: freed,
                removed_files: count,
                message: format!(
                    "Đã xóa {count} ảnh cache từ vựng ({:.2} MB).",
                    freed as f64 / (1024.0 * 1024.0)
                ),
            })
        }
        "logs_temp" => {
            let report = storage_scan_disk_usage(app)?;
            let mut freed = 0u64;
            let mut count = 0u64;
            for item in report.largest_files {
                if item.category == "logs_temp" && item.safe_to_delete {
                    let p = PathBuf::from(&item.path);
                    if p.is_file() && fs::remove_file(&p).is_ok() {
                        freed = freed.saturating_add(item.bytes);
                        count += 1;
                    }
                }
            }
            // Also sweep any smaller log/tmp files across both scan roots
            let mut all: Vec<BloatedFileItem> = Vec::new();
            if app_data.exists() {
                walk_collect(&app_data, "AppData", &app_data, 0, &mut all);
            }
            if let Some(ref leg) = legacy_data {
                if leg.exists() && leg != &app_data {
                    walk_collect(leg, "WorkspaceData", leg, 0, &mut all);
                }
            }
            for item in all {
                if item.category == "logs_temp" && item.safe_to_delete {
                    let p = PathBuf::from(&item.path);
                    if p.is_file() && fs::remove_file(&p).is_ok() {
                        freed = freed.saturating_add(item.bytes);
                        count += 1;
                    }
                }
            }
            Ok(StorageCleanResult {
                ok: true,
                freed_bytes: freed,
                removed_files: count,
                message: format!("Đã dọn {count} file log/tạm ({:.2} MB).", freed as f64 / (1024.0 * 1024.0)),
            })
        }
        _ => Err(format!("Không hỗ trợ dọn nhóm: {category}")),
    }
}

#[tauri::command]
pub fn storage_delete_file(
    app: tauri::AppHandle,
    target_path: String,
) -> Result<StorageCleanResult, String> {
    let target = PathBuf::from(target_path.trim());
    if !target.exists() {
        return Err("File không còn tồn tại.".to_string());
    }
    if let Some(reason) = is_protected_file(&target) {
        return Err(reason);
    }

    let canon_target = fs::canonicalize(&target).map_err(|e| format!("Đường dẫn không hợp lệ: {e}"))?;
    let (app_data, legacy_data) = resolve_scan_roots(&app);

    let mut allowed = false;
    if let Ok(c_app) = fs::canonicalize(&app_data) {
        if canon_target.starts_with(&c_app) {
            allowed = true;
        }
    }
    if !allowed {
        if let Some(ref leg) = legacy_data {
            if let Ok(c_leg) = fs::canonicalize(leg) {
                if canon_target.starts_with(&c_leg) {
                    allowed = true;
                }
            }
        }
    }
    if !allowed {
        if let Some(proj_root) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
            if let Ok(c_dbg) = fs::canonicalize(proj_root.join("debug.log")) {
                if canon_target == c_dbg {
                    allowed = true;
                }
            }
        }
    }

    if !allowed {
        return Err("Từ chối xóa file ngoài phạm vi thư mục dữ liệu của ứng dụng.".to_string());
    }

    let (bytes, files) = dir_size_and_count(&canon_target);
    if canon_target.is_dir() {
        fs::remove_dir_all(&canon_target).map_err(|e| format!("Không thể xóa thư mục: {e}"))?;
    } else {
        fs::remove_file(&canon_target).map_err(|e| format!("Không thể xóa file: {e}"))?;
    }

    Ok(StorageCleanResult {
        ok: true,
        freed_bytes: bytes,
        removed_files: files,
        message: format!(
            "Đã xóa thành công ({:.2} MB).",
            bytes as f64 / (1024.0 * 1024.0)
        ),
    })
}

#[tauri::command]
pub fn storage_open_data_folder(app: tauri::AppHandle) -> Result<(), String> {
    let (app_data, _) = resolve_scan_roots(&app);
    let _ = fs::create_dir_all(&app_data);
    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("explorer")
            .arg(&app_data)
            .spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open")
            .arg(&app_data)
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open")
            .arg(&app_data)
            .spawn();
    }
    Ok(())
}

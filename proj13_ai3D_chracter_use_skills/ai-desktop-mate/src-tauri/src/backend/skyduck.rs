use std::{process::Child, sync::Mutex};
use tauri::{AppHandle, State};

use super::llm_router::RouterState;
use super::memory::{get_avatar_studio_config, MemoryState};

#[derive(Default)]
pub struct SkyDuckState(Mutex<Option<Child>>);

// SkyDuck reads these variables once, before creating its UI. Keep credentials
// out of the webview, command line, launch result and installed resources.
#[cfg(windows)]
fn configure_gemini(cmd: &mut std::process::Command, key: &str, model: &str) {
    cmd.env("GEMINI_API_KEY", key)
        .env_remove("GOOGLE_API_KEY")
        .env_remove("GEMINI_API_KEYS")
        .env_remove("VITE_GEMINI_API_KEY")
        .env("GEMINI_SMART_MODEL", model)
        .env("GEMINI_GROUNDING_MODEL", model)
        // Auto follows Smart. Manual Pro and Live retain SkyDuck's own defaults.
        .env("GEMINI_PRO_MODEL", "");
}

#[tauri::command]
pub fn skyduck_launch(
    app: AppHandle,
    state: State<'_, SkyDuckState>,
    memory: State<'_, MemoryState>,
    router: State<'_, RouterState>,
) -> Result<String, String> {
    #[cfg(not(windows))]
    {
        let _ = (app, state, memory, router);
        Err("SkyDuck hiện chỉ hỗ trợ Windows.".into())
    }
    #[cfg(windows)]
    {
        use std::{
            os::windows::process::CommandExt,
            process::{Command, Stdio},
        };
        use tauri::Manager;
        let mut child = state
            .0
            .lock()
            .map_err(|_| "Không đọc được trạng thái SkyDuck.")?;
        if let Some(proc) = child.as_mut() {
            if proc.try_wait().map_err(|e| e.to_string())?.is_none() {
                super::rocket_sim::focus_process_window(proc.id());
                return Ok("SkyDuck đang mở. Nếu vừa đổi cấu hình AI, hãy thoát SkyDuck rồi mở lại để áp dụng.".into());
            }
        }
        let mut root_candidates: Vec<std::path::PathBuf> = Vec::new();
        if let Ok(res_dir) = app.path().resource_dir() {
            root_candidates.push(res_dir.join("skyduck"));
        }
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                root_candidates.push(dir.join("skyduck"));
                root_candidates.push(dir.join("resources").join("skyduck"));
            }
        }
        let root = root_candidates
            .iter()
            .find(|cand| cand.join("skyduck_rs.exe").is_file())
            .cloned()
            .unwrap_or_else(|| {
                root_candidates
                    .into_iter()
                    .next()
                    .unwrap_or_else(|| std::path::PathBuf::from("skyduck"))
            });
        for file in [
            "skyduck_rs.exe",
            "WebView2Loader.dll",
            "ui/index.html",
            "ui/dialog.html",
        ] {
            if !root.join(file).is_file() {
                return Err(format!("Thiếu tệp {}", root.join(file).display()));
            }
        }
        let data = app
            .path()
            .app_local_data_dir()
            .map_err(|e| e.to_string())?
            .join("SkyDuck");
        std::fs::create_dir_all(&data).map_err(|e| e.to_string())?;
        let settings = get_avatar_studio_config(memory);
        let preferred = settings.gemini_model.trim().trim_start_matches("models/");
        let direct = settings
            .gemini_api_key
            .split([',', ';', '\n', '\r'])
            .map(str::trim)
            .find(|key| !key.is_empty())
            .unwrap_or_default();
        let local = settings.llm_route_mode == "local";
        let selected = if local {
            None
        } else {
            router
                .select_candidates(Some(preferred), Some(direct))
                .into_iter()
                .find(|ep| {
                    ep.provider == "gemini" && ep.status == "healthy" && !ep.api_key.is_empty()
                })
        };
        let key = if local {
            ""
        } else if !direct.is_empty() {
            direct
        } else {
            selected
                .as_ref()
                .map(|ep| ep.api_key.as_str())
                .unwrap_or_default()
        };
        let raw_model = if preferred.is_empty() || matches!(preferred, "auto" | "9router") {
            selected
                .as_ref()
                .map(|ep| ep.model.as_str())
                .unwrap_or("gemini-2.5-flash")
        } else {
            preferred
        };
        // Không chặn mở SkyDuck nếu người dùng đang chọn model ngoài Gemini (Ollama/OpenAI) ở app chính
        let model = if raw_model.starts_with("gemini-")
            && raw_model
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"-._".contains(&b))
        {
            raw_model
        } else {
            "gemini-2.5-flash"
        };
        let stderr_log = data.join("skyduck_stderr.log");
        let stderr_stdio = std::fs::File::create(&stderr_log)
            .map(Stdio::from)
            .unwrap_or_else(|_| Stdio::null());
        let mut cmd = Command::new(root.join("skyduck_rs.exe"));
        configure_gemini(&mut cmd, key, model);
        // Đưa thư mục skyduck và thư mục exe lên đầu PATH để tìm WebView2Loader.dll & VC++ runtime DLL chắc chắn
        let cur_path = std::env::var_os("PATH").unwrap_or_default();
        let mut path_entries = vec![root.clone()];
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                path_entries.push(dir.to_path_buf());
            }
        }
        path_entries.extend(std::env::split_paths(&cur_path));
        if let Ok(joined) = std::env::join_paths(path_entries) {
            cmd.env("PATH", joined);
        }
        let mut proc = cmd
            .current_dir(&root)
            .env("WEBVIEW2_USER_DATA_FOLDER", data.join("WebView2"))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(stderr_stdio)
            .creation_flags(0x0800_0000)
            .spawn()
            .map_err(|e| format!("Không thể khởi chạy SkyDuck: {e}"))?;
        std::thread::sleep(std::time::Duration::from_millis(180));
        if let Ok(Some(exit_status)) = proc.try_wait() {
            let log_tail = std::fs::read_to_string(&stderr_log)
                .unwrap_or_default()
                .lines()
                .rev()
                .take(4)
                .collect::<Vec<_>>()
                .into_iter()
                .rev()
                .collect::<Vec<_>>()
                .join(" | ");
            let hint = match exit_status.code() {
                Some(c) if c == -1073741515 => {
                    "Thiếu thư viện DLL hệ thống (0xC0000135 - thiếu WebView2 Runtime hoặc Visual C++ Redistributable x64)".to_string()
                }
                Some(c) => format!("mã thoát {} (0x{:08X})", c, c as u32),
                None => "bị dừng bất thường".to_string(),
            };
            return Err(format!(
                "SkyDuck vừa đóng ngay khi mở ({}). {}",
                hint,
                if log_tail.is_empty() {
                    format!("Xem log: {}", stderr_log.display())
                } else {
                    log_tail
                }
            ));
        }
        *child = Some(proc);
        Ok(if local {
            "SkyDuck đang dùng các tính năng cục bộ.".into()
        } else if key.is_empty() {
            "SkyDuck đã mở. Thêm khóa Gemini trong Cài đặt hệ thống để dùng AI.".into()
        } else {
            format!("Đã mở SkyDuck với {model}.")
        })
    }
}

#[cfg(all(test, windows))]
#[test]
fn skyduck_receives_only_one_gemini_key_and_the_selected_model() {
    use std::process::Command;
    let mut cmd = Command::new("skyduck_rs.exe");
    configure_gemini(&mut cmd, "dummy-test-value", "gemini-2.5-flash");
    let vars: std::collections::HashMap<_, _> = cmd
        .get_envs()
        .map(|(k, v)| (k.to_str().unwrap(), v.and_then(|s| s.to_str())))
        .collect();
    assert_eq!(vars["GEMINI_API_KEY"], Some("dummy-test-value"));
    assert_eq!(vars["GEMINI_SMART_MODEL"], Some("gemini-2.5-flash"));
    assert_eq!(vars["GEMINI_GROUNDING_MODEL"], vars["GEMINI_SMART_MODEL"]);
    assert_eq!(vars["GEMINI_API_KEYS"], None);
    assert_eq!(cmd.get_args().count(), 0);
}

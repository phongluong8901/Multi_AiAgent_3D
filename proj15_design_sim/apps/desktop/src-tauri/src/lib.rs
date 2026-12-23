use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{Manager, RunEvent};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

struct SidecarState(Mutex<Option<Child>>);

#[tauri::command]
fn sidecar_status(state: tauri::State<'_, SidecarState>) -> String {
    let guard = state.0.lock().unwrap();
    if guard.is_some() || TcpStream::connect("127.0.0.1:18472").is_ok() {
        "running".to_string()
    } else {
        "stopped".to_string()
    }
}

fn find_project_root() -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(env_root) = std::env::var("ROBOCAD_PROJECT_ROOT") {
        let trimmed = env_root.trim();
        if !trimmed.is_empty() {
            candidates.push(PathBuf::from(trimmed));
        }
    }
    if let Ok(cwd) = std::env::current_dir() {
        candidates.push(cwd);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.to_path_buf());
        }
    }
    // Compile-time project root fallback so an NSIS-installed binary on the same workstation
    // automatically locates engines/.venv and workspace/ without manual setup.
    let manifest_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
    if let Some(repo_root) = manifest_dir.parent().and_then(|p| p.parent()) {
        candidates.push(repo_root.to_path_buf());
    }

    for start in candidates {
        let mut cur = Some(start.as_path());
        while let Some(dir) = cur {
            if dir.join("engines").join("server.py").is_file() {
                return Some(dir.to_path_buf());
            }
            cur = dir.parent();
        }
    }
    None
}

fn resolve_engine_paths() -> Option<(PathBuf, PathBuf, PathBuf)> {
    let root = find_project_root()?;
    #[cfg(target_os = "windows")]
    let python_bin = root
        .join("engines")
        .join(".venv")
        .join("Scripts")
        .join("python.exe");
    #[cfg(not(target_os = "windows"))]
    let python_bin = root.join("engines").join(".venv").join("bin").join("python");

    let server_script = root.join("engines").join("server.py");
    if python_bin.is_file() && server_script.is_file() {
        Some((root, python_bin, server_script))
    } else {
        None
    }
}

fn wait_for_sidecar_ready(timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        if TcpStream::connect("127.0.0.1:18472").is_ok() {
            return true;
        }
        std::thread::sleep(Duration::from_millis(150));
    }
    false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(SidecarState(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![sidecar_status])
        .setup(|app| {
            if TcpStream::connect("127.0.0.1:18472").is_ok() {
                println!("[INFO] RoboCAD Python sidecar is already running on 127.0.0.1:18472");
                return Ok(());
            }

            if let Some((root, python_bin, server_script)) = resolve_engine_paths() {
                println!(
                    "[INFO] Launching RoboCAD Python sidecar: {:?} {:?}",
                    python_bin, server_script
                );
                let mut cmd = Command::new(&python_bin);
                cmd.arg(&server_script).current_dir(&root);

                #[cfg(target_os = "windows")]
                {
                    const CREATE_NO_WINDOW: u32 = 0x08000000;
                    cmd.creation_flags(CREATE_NO_WINDOW);
                }

                let child = cmd.spawn().ok();
                if child.is_some() {
                    if wait_for_sidecar_ready(Duration::from_secs(12)) {
                        println!("[SUCCESS] RoboCAD Python sidecar ready on 127.0.0.1:18472");
                    } else {
                        println!("[INFO] Sidecar is still starting in the background...");
                    }
                } else {
                    eprintln!("[WARN] Could not spawn Python sidecar automatically.");
                }
                *app.state::<SidecarState>().0.lock().unwrap() = child;
            } else {
                eprintln!("[WARN] Could not locate engines/.venv and engines/server.py");
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("[ERROR] Failed to initialize Tauri application")
        .run(|app_handle, event| {
            if let RunEvent::Exit = event {
                if let Some(mut child) = app_handle
                    .state::<SidecarState>()
                    .0
                    .lock()
                    .unwrap()
                    .take()
                {
                    println!("[INFO] Terminating RoboCAD Python sidecar");
                    let _ = child.kill();
                }
            }
        });
}

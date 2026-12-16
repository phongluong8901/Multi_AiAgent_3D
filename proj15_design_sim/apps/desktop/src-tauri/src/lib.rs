use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use tauri::{Manager, RunEvent};

struct SidecarState(Mutex<Option<Child>>);

#[tauri::command]
fn sidecar_status(state: tauri::State<'_, SidecarState>) -> String {
    let guard = state.0.lock().unwrap();
    if guard.is_some() {
        "running".to_string()
    } else {
        "stopped".to_string()
    }
}

fn resolve_engine_paths() -> (PathBuf, PathBuf) {
    #[cfg(target_os = "windows")]
    let python_rel = "../../engines/.venv/Scripts/python.exe";
    #[cfg(not(target_os = "windows"))]
    let python_rel = "../../engines/.venv/bin/python";

    (PathBuf::from(python_rel), PathBuf::from("../../engines/server.py"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(SidecarState(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![sidecar_status])
        .setup(|app| {
            let (python_bin, server_script) = resolve_engine_paths();
            println!(
                "[INFO] Launching RoboCAD Python sidecar: {:?} {:?}",
                python_bin, server_script
            );

            let child = Command::new(&python_bin).arg(&server_script).spawn().ok();
            if child.is_none() {
                eprintln!("[WARN] Could not spawn Python sidecar automatically; start engines/server.py manually.");
            }
            *app.state::<SidecarState>().0.lock().unwrap() = child;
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

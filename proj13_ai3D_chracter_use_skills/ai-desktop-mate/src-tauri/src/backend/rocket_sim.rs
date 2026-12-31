use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, State};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RocketSimStatus {
    pub running: bool,
    pub pid: Option<u32>,
    pub preset: String,
    pub binary_path: Option<String>,
    pub working_dir: Option<String>,
    pub message: String,
}

struct RunningRocketSim {
    child: Child,
    pid: u32,
    preset: String,
    binary_path: String,
    working_dir: String,
}

pub struct RocketSimState {
    process: Mutex<Option<RunningRocketSim>>,
}

impl RocketSimState {
    pub fn new() -> Self {
        Self {
            process: Mutex::new(None),
        }
    }
}

impl Default for RocketSimState {
    fn default() -> Self {
        Self::new()
    }
}

fn exe_file_name() -> &'static str {
    if cfg!(target_os = "windows") {
        "multi_physics_core.exe"
    } else {
        "multi_physics_core"
    }
}

fn candidate_physics_roots() -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = Vec::new();

    let push_unique = |list: &mut Vec<PathBuf>, p: PathBuf| {
        if !list.iter().any(|existing| existing == &p) {
            list.push(p);
        }
    };

    // 1. In dev builds, prefer the workspace crate `<proj13>/physics_core_3d`
    if cfg!(debug_assertions) {
        if let Some(app_dir) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
            if let Some(proj_root) = app_dir.parent() {
                push_unique(&mut roots, proj_root.join("physics_core_3d"));
            }
        }
    }

    // 2. Next to running executable (production / NSIS bundle)
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            push_unique(&mut roots, dir.join("physics_core_3d"));
            push_unique(&mut roots, dir.join("resources").join("physics_core_3d"));
            push_unique(&mut roots, dir.join("_up_").join("physics_core_3d"));
            if let Some(parent) = dir.parent() {
                push_unique(&mut roots, parent.join("physics_core_3d"));
            }
        }
    }

    // 3. Compile-time workspace path (release builds run inside workspace)
    if let Some(app_dir) = PathBuf::from(env!("CARGO_MANIFEST_DIR")).parent() {
        if let Some(proj_root) = app_dir.parent() {
            push_unique(&mut roots, proj_root.join("physics_core_3d"));
            if let Some(repo_root) = proj_root.parent() {
                push_unique(
                    &mut roots,
                    repo_root
                        .join("proj17_corePhysics")
                        .join("multi_physics_core_3D"),
                );
            }
        }
    }

    // 4. Relative to current working directory
    if let Ok(cwd) = std::env::current_dir() {
        push_unique(&mut roots, cwd.join("physics_core_3d"));
        if let Some(parent) = cwd.parent() {
            push_unique(&mut roots, parent.join("physics_core_3d"));
        }
    }

    roots
}

fn find_prebuilt_binary_in(root: &Path) -> Option<PathBuf> {
    let bin = exe_file_name();
    let candidates = [
        root.join(bin),
        root.join("target").join("release").join(bin),
        root.join("target").join("debug").join(bin),
    ];
    candidates.into_iter().find(|p| p.is_file())
}

fn packaged_physics(root: PathBuf) -> Result<(Option<PathBuf>, PathBuf), String> {
    let binary = root.join(exe_file_name());
    for file in [
        binary.clone(),
        root.join("character_microduck/config.toml"),
        root.join("character_microduck/robot_groundcontact.xml"),
        root.join("character_microduck/assets/leg.stl"),
    ] {
        if !file.is_file() {
            return Err(format!("[PHYSICS CORE] Thiếu tệp trong bộ cài: {}", file.display()));
        }
    }
    Ok((Some(binary), root))
}

fn resolve_physics_binary_and_cwd(app: &AppHandle) -> Result<(Option<PathBuf>, PathBuf), String> {
    if !cfg!(debug_assertions) {
        // Linux packages install resources under /usr/lib or inside the AppImage mount.
        // Never execute an unrelated binary from the caller's working directory.
        let resources = app.path().resource_dir().map_err(|e| e.to_string())?;
        return packaged_physics(resources.join("physics_core_3d"));
    }
    let roots = candidate_physics_roots();

    // Prefer a prebuilt binary in any discovered physics_core_3d root
    for root in &roots {
        if let Some(bin_path) = find_prebuilt_binary_in(root) {
            return Ok((Some(bin_path), root.clone()));
        }
    }

    // Fallback: locate a Cargo crate directory so we can invoke `cargo run --release`
    for root in &roots {
        if root.join("Cargo.toml").is_file() {
            return Ok((None, root.clone()));
        }
    }

    Err(
        "Khong tim thay thu muc physics_core_3d hoac binary multi_physics_core.exe. Hay build crate physics_core_3d truoc."
            .to_string(),
    )
}

#[cfg(target_os = "windows")]
pub(super) fn focus_process_window(target_pid: u32) -> bool {
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, IsWindowVisible, SetForegroundWindow, ShowWindow,
        SW_RESTORE,
    };

    struct FindCtx {
        target_pid: u32,
        found_hwnd: Option<HWND>,
    }

    unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        unsafe {
            let ctx = &mut *(lparam.0 as *mut FindCtx);
            let mut pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, Some(&mut pid));
            if pid == ctx.target_pid && IsWindowVisible(hwnd).as_bool() {
                ctx.found_hwnd = Some(hwnd);
                return BOOL(0);
            }
            BOOL(1)
        }
    }

    let mut ctx = FindCtx {
        target_pid,
        found_hwnd: None,
    };

    unsafe {
        let _ = EnumWindows(Some(enum_proc), LPARAM((&mut ctx as *mut FindCtx) as isize));
        if let Some(hwnd) = ctx.found_hwnd {
            let _ = ShowWindow(hwnd, SW_RESTORE);
            let _ = SetForegroundWindow(hwnd);
            return true;
        }
    }
    false
}

#[cfg(not(target_os = "windows"))]
pub(super) fn focus_process_window(_target_pid: u32) -> bool {
    false
}

fn check_alive(guard: &mut Option<RunningRocketSim>) -> bool {
    if let Some(proc_info) = guard.as_mut() {
        match proc_info.child.try_wait() {
            Ok(Some(_exit_status)) => {
                *guard = None;
                false
            }
            Ok(None) => true,
            Err(_) => {
                *guard = None;
                false
            }
        }
    } else {
        false
    }
}

#[tauri::command]
pub fn rocket_sim_status(app: AppHandle, state: State<'_, RocketSimState>) -> RocketSimStatus {
    let mut guard = state
        .process
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if check_alive(&mut guard) {
        if let Some(proc_info) = guard.as_ref() {
            return RocketSimStatus {
                running: true,
                pid: Some(proc_info.pid),
                preset: proc_info.preset.clone(),
                binary_path: Some(proc_info.binary_path.clone()),
                working_dir: Some(proc_info.working_dir.clone()),
                message: format!(
                    "[PHYSICS CORE] Mo phong ten lua dang chay (PID {}).",
                    proc_info.pid
                ),
            };
        }
    }

    let resolution = resolve_physics_binary_and_cwd(&app);
    let message = match &resolution {
        Ok(_) => "[PHYSICS CORE] Sẵn sàng mô phỏng.".to_string(),
        Err(err) => err.clone(),
    };
    let resolved = resolution.ok();
    RocketSimStatus {
        running: false,
        pid: None,
        preset: String::new(),
        binary_path: resolved
            .as_ref()
            .and_then(|(b, _)| b.as_ref().map(|p| p.display().to_string())),
        working_dir: resolved.map(|(_, d)| d.display().to_string()),
        message,
    }
}

#[tauri::command]
pub fn rocket_sim_launch(
    app: AppHandle,
    state: State<'_, RocketSimState>,
    preset: Option<String>,
) -> Result<RocketSimStatus, String> {
    let chosen_preset = preset
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "microduck-jetpack".to_string());

    let mut guard = state
        .process
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    if check_alive(&mut guard) {
        if let Some(proc_info) = guard.as_ref() {
            let focused = focus_process_window(proc_info.pid);
            return Ok(RocketSimStatus {
                running: true,
                pid: Some(proc_info.pid),
                preset: proc_info.preset.clone(),
                binary_path: Some(proc_info.binary_path.clone()),
                working_dir: Some(proc_info.working_dir.clone()),
                message: if focused {
                    format!(
                        "[PHYSICS CORE] Mo phong ten lua dang chay (PID {}) - da dua cua so len truoc.",
                        proc_info.pid
                    )
                } else {
                    format!(
                        "[PHYSICS CORE] Mo phong ten lua dang chay (PID {}).",
                        proc_info.pid
                    )
                },
            });
        }
    }

    let (bin_opt, working_dir) = resolve_physics_binary_and_cwd(&app)?;

    let (mut cmd, display_bin) = if let Some(bin_path) = bin_opt {
        let mut c = Command::new(&bin_path);
        c.arg("--preset").arg(&chosen_preset);
        (c, bin_path.display().to_string())
    } else {
        let mut c = Command::new("cargo");
        c.args(["run", "--release", "--", "--preset", &chosen_preset]);
        (c, "cargo run --release".to_string())
    };

    cmd.current_dir(&working_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let child = cmd.spawn().map_err(|e| {
        format!(
            "[ERROR] Khong the khoi chay Mo phong ten lua ({}): {}",
            display_bin, e
        )
    })?;

    let pid = child.id();
    let wd_str = working_dir.display().to_string();

    *guard = Some(RunningRocketSim {
        child,
        pid,
        preset: chosen_preset.clone(),
        binary_path: display_bin.clone(),
        working_dir: wd_str.clone(),
    });

    Ok(RocketSimStatus {
        running: true,
        pid: Some(pid),
        preset: chosen_preset,
        binary_path: Some(display_bin),
        working_dir: Some(wd_str),
        message: format!(
            "[PHYSICS CORE] Da khoi chay Mo phong ten lua 3D (Rapier3D + Bevy, PID {}).",
            pid
        ),
    })
}

#[tauri::command]
pub fn rocket_sim_stop(state: State<'_, RocketSimState>) -> Result<RocketSimStatus, String> {
    let mut guard = state
        .process
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    if let Some(mut proc_info) = guard.take() {
        let pid = proc_info.pid;
        let _ = proc_info.child.kill();
        let _ = proc_info.child.wait();
        return Ok(RocketSimStatus {
            running: false,
            pid: None,
            preset: String::new(),
            binary_path: Some(proc_info.binary_path),
            working_dir: Some(proc_info.working_dir),
            message: format!("[PHYSICS CORE] Da dong Mo phong ten lua (PID {}).", pid),
        });
    }

    Ok(RocketSimStatus {
        running: false,
        pid: None,
        preset: String::new(),
        binary_path: None,
        working_dir: None,
        message: "[PHYSICS CORE] Mo phong ten lua khong chay.".to_string(),
    })
}

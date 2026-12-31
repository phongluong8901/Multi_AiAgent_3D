use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Emitter, Manager, State};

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
        let mut candidates = Vec::new();
        if let Ok(resources) = app.path().resource_dir() {
            candidates.push(resources.join("physics_core_3d"));
        }
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                candidates.push(dir.join("physics_core_3d"));
                candidates.push(dir.join("resources").join("physics_core_3d"));
            }
        }
        let mut last_err = String::new();
        for root in candidates {
            match packaged_physics(root) {
                Ok(found) => return Ok(found),
                Err(e) => last_err = e,
            }
        }
        return Err(if last_err.is_empty() {
            "[PHYSICS CORE] Không tìm thấy thư mục physics_core_3d trong bộ cài.".to_string()
        } else {
            last_err
        });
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
pub fn rocket_sim_read_desktop_profile(app: AppHandle) -> Result<String, String> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(data_dir) = app.path().app_local_data_dir() {
        candidates.push(
            data_dir
                .join("physics_core_3d")
                .join("desktop_physics_profile.json"),
        );
    }
    if let Ok(resources) = app.path().resource_dir() {
        candidates.push(
            resources
                .join("physics_core_3d")
                .join("character_microduck")
                .join("desktop_physics_profile.json"),
        );
    }
    for root in candidate_physics_roots() {
        candidates.push(
            root.join("character_microduck")
                .join("desktop_physics_profile.json"),
        );
    }
    for p in candidates {
        if p.is_file() {
            return std::fs::read_to_string(&p)
                .map_err(|e| format!("[PHYSICS CORE] Lỗi đọc {}: {}", p.display(), e));
        }
    }
    Err(
        "[PHYSICS CORE] Chưa tìm thấy character_microduck/desktop_physics_profile.json. Hãy bấm \"Quét Gió & Xuất Desktop\" trong mô phỏng 3D trước."
            .to_string(),
    )
}

#[tauri::command]
pub fn rocket_sim_launch(
    app: AppHandle,
    state: State<'_, RocketSimState>,
    preset: Option<String>,
    sync_json: Option<String>,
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

    // Luôn dùng thư mục ghi được trong AppLocalData (tránh lỗi Access Denied khi cài vào C:\Program Files!)
    let writable_data_dir = app
        .path()
        .app_local_data_dir()
        .unwrap_or_else(|_| std::env::temp_dir().join("duck-ai-manager"))
        .join("physics_core_3d");
    let _ = std::fs::create_dir_all(&writable_data_dir);

    let sync_file_opt: Option<PathBuf> = if let Some(payload) = sync_json.as_ref().filter(|s| !s.trim().is_empty()) {
        let target = writable_data_dir.join("desktop_inbound_sync.json");
        std::fs::write(&target, payload)
            .map_err(|e| format!("[PHYSICS CORE] Không ghi được file đồng bộ {}: {}", target.display(), e))?;
        Some(target)
    } else {
        None
    };

    let (mut cmd, display_bin) = if let Some(bin_path) = bin_opt {
        let mut c = Command::new(&bin_path);
        c.arg("--preset").arg(&chosen_preset);
        if let Some(ref sp) = sync_file_opt {
            c.arg("--desktop-sync").arg(sp);
        }
        (c, bin_path.display().to_string())
    } else {
        let mut c = Command::new("cargo");
        c.args(["run", "--release", "--", "--preset", &chosen_preset]);
        if let Some(ref sp) = sync_file_opt {
            c.arg("--desktop-sync").arg(sp);
        }
        (c, "cargo run --release".to_string())
    };

    let stderr_log_path = writable_data_dir.join("physics_core_stderr.log");
    let stderr_stdio = std::fs::File::create(&stderr_log_path)
        .map(Stdio::from)
        .unwrap_or_else(|_| Stdio::null());

    cmd.current_dir(&working_dir)
        .env("PHYSICS_CORE_DATA_DIR", &writable_data_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(stderr_stdio);

    #[cfg(target_os = "windows")]
    {
        // Đưa thư mục chứa binary & DLL đi kèm (dxcompiler.dll, dxil.dll, d3dcompiler_47.dll, vcruntime140.dll) lên đầu PATH
        let cur_path = std::env::var_os("PATH").unwrap_or_default();
        let mut path_entries: Vec<PathBuf> = vec![working_dir.clone()];
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                path_entries.push(dir.to_path_buf());
            }
        }
        path_entries.extend(std::env::split_paths(&cur_path));
        if let Ok(joined) = std::env::join_paths(path_entries) {
            cmd.env("PATH", joined);
        }
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd.spawn().map_err(|e| {
        format!(
            "[ERROR] Không thể khởi chạy Mô phỏng 3D ({}): {}",
            display_bin, e
        )
    })?;

    // Kiểm tra nhanh 180ms xem tiến trình có bị chết ngay lập tức (thiếu DLL / lỗi GPU driver) hay không
    std::thread::sleep(Duration::from_millis(180));
    if let Ok(Some(exit_status)) = child.try_wait() {
        let log_tail = std::fs::read_to_string(&stderr_log_path)
            .unwrap_or_default()
            .lines()
            .rev()
            .take(5)
            .collect::<Vec<_>>()
            .into_iter()
            .rev()
            .collect::<Vec<_>>()
            .join(" | ");
        let code_hint = match exit_status.code() {
            Some(c) if c == -1073741515 => {
                "Thiếu thư viện DLL hệ thống (0xC0000135 - cài Visual C++ Redistributable x64 hoặc cập nhật bộ cài)".to_string()
            }
            Some(c) => format!("mã thoát {} (0x{:08X})", c, c as u32),
            None => "bị dừng bất thường".to_string(),
        };
        return Err(format!(
            "[ERROR] Mô phỏng 3D vừa đóng ngay khi mở ({}). {}",
            code_hint,
            if log_tail.is_empty() {
                format!("Xem log: {}", stderr_log_path.display())
            } else {
                log_tail
            }
        ));
    }

    let pid = child.id();
    let wd_str = working_dir.display().to_string();

    *guard = Some(RunningRocketSim {
        child,
        pid,
        preset: chosen_preset.clone(),
        binary_path: display_bin.clone(),
        working_dir: wd_str.clone(),
    });
    drop(guard);

    // Watch profile & flight_clips while physics_core_3d is open, then auto-emit sync event
    // whenever files change or the lab window closes (zero polling when lab is closed).
    spawn_profile_sync_watcher(app.clone(), working_dir.clone(), writable_data_dir, pid);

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

fn dir_latest_mtime(path: &Path) -> Option<SystemTime> {
    let mut latest = std::fs::metadata(path).ok()?.modified().ok();
    if path.is_dir() {
        if let Ok(entries) = std::fs::read_dir(path) {
            for e in entries.flatten() {
                if let Ok(m) = e.metadata().and_then(|md| md.modified()) {
                    if latest.map(|cur| m > cur).unwrap_or(true) {
                        latest = Some(m);
                    }
                }
            }
        }
    }
    latest
}

fn spawn_profile_sync_watcher(
    app: AppHandle,
    working_dir: PathBuf,
    writable_data_dir: PathBuf,
    watched_pid: u32,
) {
    std::thread::spawn(move || {
        let char_dir = working_dir.join("character_microduck");
        let profile_path = char_dir.join("desktop_physics_profile.json");
        let data_profile_path = writable_data_dir.join("desktop_physics_profile.json");
        let cfg_path = char_dir.join("config.toml");
        let clips_dir = char_dir.join("flight_clips");

        let mut last_profile_m = dir_latest_mtime(&profile_path);
        let mut last_data_profile_m = dir_latest_mtime(&data_profile_path);
        let mut last_cfg_m = dir_latest_mtime(&cfg_path);
        let mut last_clips_m = dir_latest_mtime(&clips_dir);

        loop {
            std::thread::sleep(Duration::from_millis(1200));

            let p_m = dir_latest_mtime(&profile_path);
            let dp_m = dir_latest_mtime(&data_profile_path);
            let c_m = dir_latest_mtime(&cfg_path);
            let cl_m = dir_latest_mtime(&clips_dir);
            if p_m != last_profile_m
                || dp_m != last_data_profile_m
                || c_m != last_cfg_m
                || cl_m != last_clips_m
            {
                last_profile_m = p_m;
                last_data_profile_m = dp_m;
                last_cfg_m = c_m;
                last_clips_m = cl_m;
                let _ = app.emit("physics-core-profile-updated", "live-export");
            }

            let still_running = {
                let state = app.state::<RocketSimState>();
                let mut g = state
                    .process
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner());
                check_alive(&mut g) && g.as_ref().map(|p| p.pid == watched_pid).unwrap_or(false)
            };
            if !still_running {
                let _ = app.emit("physics-core-profile-updated", "sim-closed");
                break;
            }
        }
    });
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

pub mod automation_desktop;
pub mod cloud_hub;
pub mod cognitive_memory;
pub mod desktop_icons;
pub mod english_offline_deck;
pub mod live_web_apps;
pub mod llm;
pub mod llm_router;
pub mod memory;
pub mod mini_screen;
pub mod notification;
pub mod p2p;
pub mod p2p_http_helpers;
pub mod pc_control;
pub mod skill_evolver_bridge;
pub mod skill_pack_adapter;
pub mod tarot;
pub mod telemetry;
pub mod tool_forge;
pub mod window_control;
pub mod winhttp_client;

/// Returns the platform-appropriate `curl` binary name (`curl.exe` on Windows, `curl` on Unix/Linux).
#[inline]
pub fn curl_bin() -> &'static str {
    #[cfg(windows)]
    {
        "curl.exe"
    }
    #[cfg(not(windows))]
    {
        "curl"
    }
}

#[cfg(unix)]
#[cfg_attr(target_os = "linux", link(name = "dl"))]
unsafe extern "C" {
    fn dlopen(filename: *const std::os::raw::c_char, flags: std::os::raw::c_int) -> *mut std::os::raw::c_void;
    fn dlsym(handle: *mut std::os::raw::c_void, symbol: *const std::os::raw::c_char) -> *mut std::os::raw::c_void;
}

/// Dynamically loads system `libsqlite3` on Unix/Linux without requiring compile-time crate bindings.
#[cfg(unix)]
pub(crate) unsafe fn unix_dlopen_sqlite3() -> Result<*mut std::os::raw::c_void, String> {
    const RTLD_NOW: std::os::raw::c_int = 2;
    #[cfg(target_os = "macos")]
    const CANDIDATES: &[&[u8]] = &[b"libsqlite3.dylib\0", b"/usr/lib/libsqlite3.dylib\0"];
    #[cfg(not(target_os = "macos"))]
    const CANDIDATES: &[&[u8]] = &[
        b"libsqlite3.so.0\0",
        b"libsqlite3.so\0",
        b"/usr/lib/x86_64-linux-gnu/libsqlite3.so.0\0",
        b"/usr/lib/aarch64-linux-gnu/libsqlite3.so.0\0",
        b"/usr/lib64/libsqlite3.so.0\0",
    ];
    for name in CANDIDATES {
        let handle = unsafe { dlopen(name.as_ptr() as *const std::os::raw::c_char, RTLD_NOW) };
        if !handle.is_null() {
            return Ok(handle);
        }
    }
    Err("Không thể nạp libsqlite3.so.0 (hãy cài libsqlite3-0 trên Linux)".to_string())
}

#[cfg(unix)]
pub(crate) unsafe fn unix_dlsym(
    handle: *mut std::os::raw::c_void,
    name: &[u8],
) -> Result<*mut std::os::raw::c_void, String> {
    let ptr = unsafe { dlsym(handle, name.as_ptr() as *const std::os::raw::c_char) };
    if ptr.is_null() {
        Err(format!(
            "Không tìm thấy hàm SQLite: {}",
            String::from_utf8_lossy(name)
        ))
    } else {
        Ok(ptr)
    }
}



// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(target_os = "linux")]
fn configure_linux_graphics_env() {
    let force_wayland = std::env::var("DUCK_USE_WAYLAND")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false);

    // Prevent NVIDIA multithreaded GL race & SkiaGPUWorker segfaults in libnvidia-eglcore.so
    // while KEEPING hardware GPU DMA-BUF WebGL enabled for smooth 60 FPS rendering.
    if std::env::var_os("__GL_THREADED_OPTIMIZATIONS").is_none() {
        unsafe {
            std::env::set_var("__GL_THREADED_OPTIMIZATIONS", "0");
        }
    }
    if std::env::var_os("WEBKIT_SKIA_ENABLE_CPU_RENDERING").is_none() {
        unsafe {
            std::env::set_var("WEBKIT_SKIA_ENABLE_CPU_RENDERING", "1");
        }
    }

    // Ubuntu/GNOME often exports GDK_BACKEND=wayland by default.
    // Force X11/XWayland when DISPLAY is available so GTK3 input_shape_combine_region
    // click-through, always-on-top stacking, and NVIDIA EGL-X11 WebGL work smoothly.
    if !force_wayland && std::env::var_os("DISPLAY").is_some() {
        unsafe {
            std::env::set_var("GDK_BACKEND", "x11");
        }
    } else if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        // Pure Wayland fallback without XWayland: disable DMA-BUF to avoid nv_drm sync FD -24 crash.
        unsafe {
            std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
        }
    }
}

fn main() {
    #[cfg(target_os = "linux")]
    configure_linux_graphics_env();

    ai_desktop_mate_lib::run();
}

mod app_log;
mod chat_focus;
mod desktop;
mod history;
mod launch;
mod live_client;
mod local;
mod ocr;
mod os_control;
mod quota;
mod screen;
mod screen_overlay;
mod smart_agent;
mod task;
mod ui_overlay;
mod uia_control;

use std::env;
use std::path::Path;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use std::time::{Duration, Instant};

use tokio::sync::mpsc;
use windows_sys::Win32::System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
use windows_sys::Win32::System::Threading::GetCurrentProcess;

use crate::screen::{enable_dpi_awareness, ScreenCapturer};
use crate::ui_overlay::run_webview_ui;

fn load_env_files() {
    if Path::new(".env").is_file() {
        let _ = dotenvy::from_path(".env");
    } else if Path::new("../.env").is_file() {
        let _ = dotenvy::from_path("../.env");
    } else {
        let _ = dotenvy::dotenv();
    }
}

fn current_rss_mb() -> f64 {
    unsafe {
        let mut pmc: PROCESS_MEMORY_COUNTERS = std::mem::zeroed();
        pmc.cb = std::mem::size_of::<PROCESS_MEMORY_COUNTERS>() as u32;
        if GetProcessMemoryInfo(GetCurrentProcess(), &mut pmc, pmc.cb) != 0 {
            return pmc.WorkingSetSize as f64 / (1024.0 * 1024.0);
        }
    }
    0.0
}

fn run_benchmark() {
    enable_dpi_awareness();
    let t_start = Instant::now();
    let mut cap = ScreenCapturer::new(1280, 68, 1.5);
    let mon = cap.monitor_rect();

    let t0 = Instant::now();
    let b_cold = cap.capture_jpeg(true, false, false).unwrap().unwrap();
    let cold_ms = t0.elapsed().as_secs_f64() * 1000.0;

    let mut warm_times = Vec::new();
    let mut warm_size = 0usize;
    for _ in 0..5 {
        let tw = Instant::now();
        let b = cap.capture_jpeg(true, false, false).unwrap().unwrap();
        warm_times.push(tw.elapsed().as_secs_f64() * 1000.0);
        warm_size = b.len();
    }
    let warm_avg: f64 = warm_times.iter().sum::<f64>() / warm_times.len() as f64;

    let fg = crate::screen::get_foreground_hwnd();
    let (uia_elems, uia_ms) = crate::uia_control::scan_window_elements(fg, mon, 55);
    println!(
        "[BENCH-RUST] monitor={}x{} backend={}",
        mon.width,
        mon.height,
        cap.backend_label()
    );
    println!(
        "[BENCH-RUST] clean 1280px cold={:.1}ms ({}B) | warm_avg={:.1}ms ({}B) | uia={}({}ms)",
        cold_ms,
        b_cold.len(),
        warm_avg,
        warm_size,
        uia_elems.len(),
        uia_ms
    );
    let marks: Vec<_> = uia_elems.iter().map(|e| (e.id, e.px, e.py)).collect();
    for width in [960, 1280] {
        let mut grabs = vec![];
        let mut renders = vec![];
        for _ in 0..7 {
            let now = Instant::now();
            cap.reset_diff_baseline();
            grabs.push(now.elapsed().as_micros());
            let now = Instant::now();
            cap.render_current_with_som_jpeg(true, false, width, &marks)
                .unwrap();
            renders.push(now.elapsed().as_micros());
        }
        grabs.sort_unstable();
        renders.sort_unstable();
        println!(
            "[BENCH-RUST] smart width={width} grab_p50={}us render_encode_p50={}us",
            grabs[3], renders[3]
        );
    }
    println!(
        "[BENCH-RUST] RSS={:.1}MB total={:.1}ms",
        current_rss_mb(),
        t_start.elapsed().as_secs_f64() * 1000.
    );
}

fn main() {
    load_env_files();
    enable_dpi_awareness();

    let args: Vec<String> = env::args().collect();
    if args.iter().any(|a| a == "--bench") {
        run_benchmark();
        return;
    }

    let initial_width = env::var("SKYD_CAPTURE_WIDTH")
        .ok()
        .and_then(|v| v.parse::<usize>().ok())
        .unwrap_or(1280);

    let ui_test_mode = args.iter().any(|a| a == "--ui-test");
    let killed = Arc::new(AtomicBool::new(false));
    let (action_tx, action_rx) = mpsc::unbounded_channel();

    // Main thread owns tao + WebView2 Skydive HTML/CSS/SVG glass UI!
    run_webview_ui(action_tx, move |ui_handle| {
        if ui_test_mode {
            let ui_t = ui_handle.clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(500));
                ui_t.set_status("Sẵn sàng", "#22c55e");
                ui_t.set_brain_badge(&ui_overlay::BrainMode::Auto);
                ui_t.set_busy(true);
                ui_t.plan(
                    serde_json::json!({"steps":["Đọc màn hình","Kiểm tra kết quả"],"current":2}),
                );
                ui_t.set_action("Kiểm tra giao diện".into());
                ui_t.append_reply("SkyDuck 3.3 đã sẵn sàng.", 4000);
                ui_t.show_ai_cursor(760, 420, "skyDuck", 1200);
                ui_t.flash_click(760, 420, "left", 350);
                std::thread::sleep(Duration::from_millis(490));
                ui_t.close();
            });
            return;
        }

        let ui_bg = ui_handle.clone();
        let killed_bg = killed.clone();
        std::thread::spawn(move || {
            let rt = tokio::runtime::Builder::new_multi_thread()
                .enable_all()
                .build()
                .expect("Failed to create Tokio runtime");
            rt.block_on(live_client::run_agent_runtime(
                ui_bg,
                action_rx,
                killed_bg,
                initial_width,
            ));
        });
    });
}

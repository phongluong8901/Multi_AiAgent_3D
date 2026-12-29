mod live_client;
mod os_control;
mod screen;
mod screen_overlay;
mod smart_agent;
mod ui_overlay;

use std::env;
use std::path::Path;
use std::sync::atomic::AtomicBool;
use std::sync::Arc;
use std::time::{Duration, Instant};

use tokio::sync::mpsc;
use windows_sys::Win32::System::ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS};
use windows_sys::Win32::System::Threading::GetCurrentProcess;

use crate::os_control::OSController;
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

    let zalo = OSController::find_local_exe("zalo");
    println!("[BENCH-RUST] monitor={}x{} backend={}", mon.width, mon.height, cap.backend_label());
    println!(
        "[BENCH-RUST] clean 1280px cold={:.1}ms ({}B) | warm_avg={:.1}ms ({}B)",
        cold_ms,
        b_cold.len(),
        warm_avg,
        warm_size
    );
    println!(
        "[BENCH-RUST] zalo_exe={:?} | RSS={:.1}MB | total={:.1}ms",
        zalo,
        current_rss_mb(),
        t_start.elapsed().as_secs_f64() * 1000.0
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
                ui_t.set_action("open(\"zalo\")".into());
                ui_t.append_reply("Giao diện Skydive WebView2 + Smart 2.5 Agent sẵn sàng.", 4000);
                ui_t.show_ai_cursor(760, 420, "skyDuck", 1200);
                std::thread::sleep(Duration::from_millis(450));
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

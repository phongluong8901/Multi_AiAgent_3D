use std::collections::VecDeque;
use std::env;
use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use tokio::sync::mpsc::UnboundedReceiver;
use tokio_tungstenite::tungstenite::Message;

use crate::app_log::{log, log_err};
use crate::os_control::OSController;
use crate::screen::{
    get_active_window_title, get_foreground_hwnd, get_window_title, restore_foreground_hwnd,
    ScreenCapturer,
};
use crate::smart_agent::SmartAgent;
use crate::ui_overlay::{BrainMode, UiAction, UiHandle};

const LIVE_SYSTEM_PROMPT: &str = r#"Bạn là skyDuck (Live Stream), trợ lý điều khiển máy tính Windows theo thời gian thực giống ChatGPT Skydive.
1. Mở web / tìm Google / mở app -> dùng `open_app` trước (luôn mở TAB MỚI, không đè tab cũ; vd: `open_app("zalo")`, `open_app("notepad")`, `open_app("https://www.google.com/search?q=...")`).
2. Bấm chuột theo lưới xanh 0..1000 và kiểm tra dấu đỏ `CUR(x,y)`; với nút nhỏ gọi `zoom_region(x, y)`.
3. Khi gặp trang ĐĂNG NHẬP / 2FA / OTP: gọi ngay `wait_for_user(reason="...")`, xong tự làm tiếp.
4. Trước hành động nhạy cảm (xóa file, gửi tiền, gửi tin nhắn/bình luận quan trọng): gọi `request_confirmation`.
5. Trả lời thật ngắn gọn bằng tiếng Việt (tối đa 1 câu ngắn)."#;

fn build_live_tools() -> Value {
    json!([{
        "functionDeclarations": [
            {
                "name": "open_app",
                "description": "Mở URL trong TAB MỚI hoặc mở app Windows ('zalo', 'notepad', 'chrome', 'calc').",
                "parameters": {
                    "type": "OBJECT",
                    "properties": { "target": { "type": "STRING" } },
                    "required": ["target"]
                }
            },
            {
                "name": "click",
                "description": "Nhấn chuột tại (x, y) (0..1000) theo lưới xanh lơ.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "x": { "type": "INTEGER" },
                        "y": { "type": "INTEGER" },
                        "button": { "type": "STRING", "enum": ["left", "right", "middle"] },
                        "clicks": { "type": "INTEGER" }
                    },
                    "required": ["x", "y"]
                }
            },
            {
                "name": "move_mouse",
                "description": "Di chuyển chuột tới (x, y) (0..1000).",
                "parameters": {
                    "type": "OBJECT",
                    "properties": { "x": { "type": "INTEGER" }, "y": { "type": "INTEGER" } },
                    "required": ["x", "y"]
                }
            },
            {
                "name": "drag",
                "description": "Kéo thả chuột trái từ (x1, y1) đến (x2, y2).",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "x1": { "type": "INTEGER" }, "y1": { "type": "INTEGER" },
                        "x2": { "type": "INTEGER" }, "y2": { "type": "INTEGER" },
                        "duration": { "type": "NUMBER" }
                    },
                    "required": ["x1", "y1", "x2", "y2"]
                }
            },
            {
                "name": "type_text",
                "description": "Gõ Unicode tiếng Việt vào ô đang focus.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": { "text": { "type": "STRING" }, "press_enter": { "type": "BOOLEAN" } },
                    "required": ["text"]
                }
            },
            {
                "name": "press_hotkey",
                "description": "Nhấn tổ hợp phím tắt: ['enter'], ['ctrl','t'], ['ctrl','c'], ['ctrl','v'], ['alt','tab'].",
                "parameters": {
                    "type": "OBJECT",
                    "properties": { "keys": { "type": "ARRAY", "items": { "type": "STRING" } } },
                    "required": ["keys"]
                }
            },
            {
                "name": "scroll",
                "description": "Cuộn chuột: dương = lên, âm = xuống.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": { "amount": { "type": "INTEGER" }, "x": { "type": "INTEGER" }, "y": { "type": "INTEGER" } },
                    "required": ["amount"]
                }
            },
            {
                "name": "zoom_region",
                "description": "Phóng to vùng quanh (x, y) (0..1000) để soi nút nhỏ.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": { "x": { "type": "INTEGER" }, "y": { "type": "INTEGER" }, "span": { "type": "INTEGER" } },
                    "required": ["x", "y"]
                }
            },
            {
                "name": "wait",
                "description": "Chờ ngắn 0.2..5 giây.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": { "seconds": { "type": "NUMBER" } },
                    "required": ["seconds"]
                }
            },
            {
                "name": "annotate",
                "description": "Vẽ khung hoặc mũi tên chú thích trên màn hình.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "x": { "type": "INTEGER" }, "y": { "type": "INTEGER" },
                        "text": { "type": "STRING" }, "x2": { "type": "INTEGER" }, "y2": { "type": "INTEGER" },
                        "color": { "type": "STRING", "enum": ["cyan", "green", "amber", "red", "violet"] },
                        "duration": { "type": "NUMBER" }
                    },
                    "required": ["x", "y", "text"]
                }
            },
            {
                "name": "clear_annotations",
                "description": "Xóa toàn bộ hình vẽ chú thích.",
                "parameters": { "type": "OBJECT", "properties": {} }
            },
            {
                "name": "wait_for_user",
                "description": "Nhường chuột/phím cho người dùng đăng nhập/OTP rồi tự làm tiếp.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": { "reason": { "type": "STRING" }, "auto_resume": { "type": "BOOLEAN" } },
                    "required": ["reason"]
                }
            },
            {
                "name": "request_confirmation",
                "description": "Hỏi xác nhận trực tiếp trên màn hình trước thao tác nhạy cảm.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": { "action_summary": { "type": "STRING" } },
                    "required": ["action_summary"]
                }
            }
        ]
    }])
}

fn format_action(name: &str, args: &Value) -> String {
    match name {
        "open_app" => format!(
            "open(\"{}\")",
            args.get("target")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .chars()
                .take(20)
                .collect::<String>()
        ),
        "click" => format!(
            "click({}, {})",
            args.get("x").and_then(|v| v.as_i64()).unwrap_or(0),
            args.get("y").and_then(|v| v.as_i64()).unwrap_or(0)
        ),
        "type_text" => format!(
            "type(\"{}\")",
            args.get("text")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .chars()
                .take(16)
                .collect::<String>()
        ),
        "press_hotkey" => {
            let ks: Vec<&str> = args
                .get("keys")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().filter_map(|v| v.as_str()).collect())
                .unwrap_or_default();
            format!("key({})", ks.join("+"))
        }
        "scroll" => format!(
            "scroll({})",
            args.get("amount").and_then(|v| v.as_i64()).unwrap_or(0)
        ),
        _ => name.to_string(),
    }
}

/// Unified Dual-Brain Runtime: switches smoothly between Smart 2.5 (Flash/Pro) and Gemini Live Stream!
pub async fn run_agent_runtime(
    ui: UiHandle,
    mut action_rx: UnboundedReceiver<UiAction>,
    killed: Arc<AtomicBool>,
    initial_width: usize,
) {
    let api_key = match env::var("GEMINI_API_KEY").or_else(|_| env::var("GOOGLE_API_KEY")) {
        Ok(k) if !k.trim().is_empty() => k.trim().to_string(),
        _ => {
            ui.show_chat_bubble(
                "Chưa có API key. Auto vẫn mở được các ứng dụng cục bộ.",
                "config",
                5000,
            );
            String::new()
        }
    };

    let capturer = Arc::new(Mutex::new(ScreenCapturer::new(
        initial_width,
        if initial_width <= 960 { 64 } else { 72 },
        1.5,
    )));
    let mut controller = OSController::new(killed.clone());
    controller.paused = ui.paused.clone();
    controller.cancelled = ui.live_stop.clone();
    let last_ext_hwnd = Arc::new(AtomicIsize::new(get_foreground_hwnd()));
    let busy = Arc::new(AtomicBool::new(false));
    let task_cancelled = controller.cancelled.clone();

    let mut brain = match env::var("SKYD_BRAIN")
        .unwrap_or_else(|_| "auto".into())
        .as_str()
    {
        "live" => BrainMode::Live,
        "smart_pro" => BrainMode::SmartPro,
        "smart_flash" => BrainMode::SmartFlash,
        _ => BrainMode::Auto,
    };

    let flash_model = env::var("GEMINI_SMART_MODEL").unwrap_or_else(|_| "gemini-2.5-flash".into());
    let configured_pro = env::var("GEMINI_PRO_MODEL")
        .ok()
        .filter(|s| !s.trim().is_empty());
    let auto_model = configured_pro.as_deref().unwrap_or(&flash_model);
    let pro_model = configured_pro.as_deref().unwrap_or("gemini-2.5-pro");
    let live_model = env::var("GEMINI_LIVE_MODEL").unwrap_or_else(|_| "gemini-live-1".into());

    let mut smart_agent = SmartAgent::new(api_key.clone(), &flash_model);
    let mut last_rtt: Option<u128> = None;

    // Give WebView2 a brief moment to finish initial HTML boot
    tokio::time::sleep(Duration::from_millis(260)).await;
    ui.set_brain_badge(&brain);

    let backend_lbl = capturer.lock().unwrap().backend_label();
    let update_telemetry =
        |ui: &UiHandle, brain: &BrainMode, rtt: Option<u128>, fm: &str, pm: &str, lm: &str| {
            let model_lbl = match brain {
                BrainMode::Auto => "Auto".into(),
                BrainMode::SmartFlash => crate::quota::model_key(fm).replace("gemini-", ""),
                BrainMode::SmartPro => pm.replace("gemini-", ""),
                BrainMode::Live => lm.replace("gemini-", ""),
            };
            let rtt_str = rtt
                .map(|m| format!("RTT {}ms", m))
                .unwrap_or_else(|| "RTT --".into());
            ui.set_telemetry(format!(
                "{} • {} • UIA • {} • Ctrl+Alt+Space",
                model_lbl, backend_lbl, rtt_str
            ));
        };

    // Main outer mode dispatcher loop
    while !killed.load(Ordering::Relaxed) {
        match brain {
            BrainMode::Auto | BrainMode::SmartFlash | BrainMode::SmartPro => {
                let target_model = if matches!(brain, BrainMode::SmartPro) {
                    pro_model
                } else {
                    flash_model.as_str()
                };
                smart_agent.set_model(target_model);
                ui.set_status("Sẵn sàng", "#22c55e");
                update_telemetry(&ui, &brain, last_rtt, &flash_model, pro_model, &live_model);
                println!("\n[READY] Smart Agent active -> {}", target_model);

                let mut track_tick = tokio::time::interval(Duration::from_millis(350));

                loop {
                    if killed.load(Ordering::Relaxed) {
                        return;
                    }
                    tokio::select! {
                        _ = track_tick.tick() => {
                            if !busy.load(Ordering::Relaxed) {
                                let h = get_foreground_hwnd();
                                if h != 0 && !ui.is_own_hwnd(h) {
                                    last_ext_hwnd.store(h, Ordering::Relaxed);
                                }
                            }
                        }
                        maybe_act = action_rx.recv() => {
                            let Some(act) = maybe_act else { return };
                            match act {
                                UiAction::ExitApp => {
                                    killed.store(true, Ordering::Relaxed);
                                    ui.close();
                                    return;
                                }
                                UiAction::CancelTask => {
                                    if busy.load(Ordering::Relaxed) {
                                        task_cancelled.store(true, Ordering::Relaxed);
                                        ui.hide_prompt_bar();
                                        ui.set_status("Đã hủy", "#f59e0b");
                                    }
                                }
                                UiAction::ClearHistory => {
                                    smart_agent.clear_history();
                                    println!("[INFO] Smart conversation history cleared");
                                }
                                UiAction::TogglePause(p) => {
                                    ui.set_status(if p { "Tạm dừng" } else { "Sẵn sàng" }, if p { "#eab308" } else { "#22c55e" });
                                }
                                UiAction::ToggleResolution(w) => {
                                    let q = if w <= 960 { 64 } else { 72 };
                                    if let Ok(mut c) = capturer.lock() {
                                        c.set_resolution(w, q);
                                    }
                                    ui.show_chat_bubble(&format!("Độ phân giải chụp: {}px", w), "config", 2500);
                                }
                                UiAction::SetBrain(new_brain) => {
                                    brain = new_brain;
                                    ui.set_brain_badge(&brain);
                                    ui.show_chat_bubble(&format!("Đã chuyển bộ não sang {:?}", brain), "mode", 2500);
                                    break;
                                }
                                UiAction::SubmitCommand(cmd, mode) => {
                                    if ui.paused.load(Ordering::Relaxed) {
                                        ui.show_chat_bubble("Đang tạm dừng. Bấm Tiếp tục để chạy lệnh.", "paused", 3000);
                                        continue;
                                    }
                                    task_cancelled.store(false, Ordering::Relaxed);
                                    busy.store(true, Ordering::Relaxed);
                                    ui.set_busy(true);

                                    let auto = matches!(brain, BrainMode::Auto);
                                    let model = if auto && crate::task::prefer_pro(&cmd) { auto_model } else { target_model };
                                    smart_agent.set_model(model);
                                    let mut command = cmd;
                                    let mut task = crate::task::Task::default();
                                    smart_agent.api_counts=[0;2];
                                    ui.plan(task.progress());
                                    let rtt = loop {
                                        ui.acting.store(mode==crate::task::Mode::Act,Ordering::Release);
                                        let mut worker = controller.clone();
                                        // Never re-arm a previous blocking operation after cancellation.
                                        worker.cancelled = Arc::default();

                                        let event = {
                                            let job = smart_agent.run_command(
                                                &command, mode, &mut task, auto.then_some(auto_model),
                                                &ui, &capturer, &worker, &last_ext_hwnd,
                                                &worker.cancelled, &killed,
                                            );
                                            tokio::pin!(job);
                                            loop {
                                                tokio::select! {
                                                    biased;
                                                    event = action_rx.recv() => match event {
                                                        Some(UiAction::ToggleResolution(_) | UiAction::SetBrain(_) | UiAction::TogglePause(false)) => continue,
                                                        other => break Ok(other),
                                                    },
                                                    result = &mut job => break Err(result),
                                                }
                                            }
                                        };
                                        ui.acting.store(false,Ordering::Release);
                                        let mut event = match event {
                                            Err(_) if ui.paused.load(Ordering::Acquire)=>Some(UiAction::TogglePause(true)),
                                            Err(result) => break result,
                                            Ok(e) => e
                                        };
                                        worker.cancelled.store(true, Ordering::Release);
                                        smart_agent.history.clear();
                                        ui.hide_prompt_bar();
                                        ui.set_hud_hidden_sync(false);
                                        ui.clear_annotations();
                                        if matches!(event, Some(UiAction::TogglePause(true))) {
                                            log("[PAUSE] Smart task interrupted, waiting for resume");
                                            ui.sync_pause(true);
                                            ui.set_status("Bạn điều khiển", "#eab308");
                                            ui.show_chat_bubble("Đã tạm dừng. Khi sẵn sàng, mở lại cửa sổ cần dùng rồi bấm Tiếp tục.", "paused", 5000);
                                            let mut track_window=tokio::time::interval(Duration::from_millis(150));
                                            loop {
                                                tokio::select!{
                                                    biased;
                                                    next=action_rx.recv()=>event=next,
                                                    _=track_window.tick()=>{
                                                        let hwnd=get_foreground_hwnd();
                                                        if hwnd!=0 && !ui.is_own_hwnd(hwnd){
                                                            last_ext_hwnd.store(hwnd,Ordering::Release);
                                                        }
                                                        continue;
                                                    }
                                                }
                                                match event {
                                                    Some(UiAction::TogglePause(false) | UiAction::ExitApp | UiAction::CancelTask | UiAction::ClearHistory | UiAction::SubmitCommand(_, _)) | None => break,
                                                    _ => {}
                                                }
                                            }
                                        }
                                        ui.sync_pause(false);
                                        match event {
                                            Some(UiAction::SubmitCommand(edit, scope)) if mode == scope => {
                                                command.push_str(&format!("\nĐiều chỉnh mới nhất: {edit}"));
                                            }
                                            Some(UiAction::TogglePause(false)) => log("[RESUME] Smart task observing again"),
                                            None | Some(UiAction::ExitApp) => {
                                                killed.store(true, Ordering::Release);
                                                ui.close();
                                                return;
                                            }
                                            other => {
                                                if matches!(other,Some(UiAction::ClearHistory)) { smart_agent.clear_history(); }
                                                task_cancelled.store(true, Ordering::Release);
                                                ui.set_status("Đã hủy", "#f59e0b");
                                                ui.plan(json!({}));
                                                break None;
                                            }
                                        }
                                        command.push_str("\nQuan sát lại trước khi tiếp tục. Không lặp thao tác đã thực hiện. Hỏi nếu chưa chắc.");
                                    };
                                    let [plans,crops]=smart_agent.api_counts;
                                    log(format!("[USAGE] plan={plans} crop={crops} total={}",plans+crops));
                                    if rtt.is_some() {
                                        last_rtt = rtt;
                                    }

                                    smart_agent.history.clear();
                                    busy.store(false, Ordering::Relaxed);
                                    ui.set_busy(false);
                                    update_telemetry(&ui, &brain, last_rtt, &flash_model, pro_model, &live_model);

                                    if ui.paused.load(Ordering::Relaxed) {
                                        ui.set_status("Tạm dừng", "#eab308");
                                    } else if !task_cancelled.load(Ordering::Relaxed) {
                                        ui.set_status("Sẵn sàng", "#22c55e");
                                        if ui.auto_focus.load(Ordering::Relaxed) {
                                            let h = get_foreground_hwnd();
                                            if h != 0 && !ui.is_own_hwnd(h) {
                                                last_ext_hwnd.store(h, Ordering::Relaxed);
                                            }
                                            tokio::time::sleep(Duration::from_millis(220)).await;
                                            if !busy.load(Ordering::Relaxed) && ui.auto_focus.load(Ordering::Relaxed) {
                                                ui.focus_input();
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            BrainMode::Live => {
                if api_key.is_empty() {
                    brain = BrainMode::Auto;
                    ui.set_brain_badge(&brain);
                    ui.show_chat_bubble("Live cần API key.", "error", 4000);
                    continue;
                }
                // Real-time Gemini Live WebSocket mode
                let switched = run_live_session_loop(
                    &api_key,
                    &live_model,
                    &ui,
                    &mut action_rx,
                    &capturer,
                    &controller,
                    &last_ext_hwnd,
                    &busy,
                    &task_cancelled,
                    &killed,
                    &mut last_rtt,
                )
                .await;

                if let Some(next_brain) = switched {
                    brain = next_brain;
                    ui.set_brain_badge(&brain);
                } else if !killed.load(Ordering::Relaxed) {
                    tokio::time::sleep(Duration::from_secs(2)).await;
                }
            }
        }
    }
}

async fn run_live_session_loop(
    api_key: &str,
    model: &str,
    ui: &UiHandle,
    action_rx: &mut UnboundedReceiver<UiAction>,
    capturer: &Arc<Mutex<ScreenCapturer>>,
    controller: &OSController,
    last_ext_hwnd: &Arc<AtomicIsize>,
    busy: &Arc<AtomicBool>,
    task_cancelled: &Arc<AtomicBool>,
    killed: &Arc<AtomicBool>,
    last_rtt: &mut Option<u128>,
) -> Option<BrainMode> {
    ui.set_status("Kết nối...", "#eab308");
    log(format!("[CONNECTING] Gemini Live WS -> {}", model));

    let url = format!(
        "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key={}",
        api_key
    );
    let Ok((mut ws, _)) = tokio_tungstenite::connect_async(&url).await else {
        ui.set_status("Lỗi Live", "#ef4444");
        ui.show_chat_bubble(
            "Không kết nối được Live WS, chuyển về Flash...",
            "fallback",
            4000,
        );
        return Some(BrainMode::SmartFlash);
    };

    let setup = json!({
        "setup": {
            "model": format!("models/{}", model),
            "generationConfig": { "responseModalities": ["AUDIO"] },
            "outputAudioTranscription": {},
            "systemInstruction": { "parts": [{ "text": LIVE_SYSTEM_PROMPT }] },
            "tools": build_live_tools(),
            "contextWindowCompression": { "slidingWindow": {} },
            "sessionResumption": {}
        }
    });
    if ws
        .send(Message::Text(setup.to_string().into()))
        .await
        .is_err()
    {
        return None;
    }

    // Wait for setupComplete
    let mut ready = false;
    let deadline = tokio::time::sleep(Duration::from_secs(10));
    tokio::pin!(deadline);
    loop {
        tokio::select! {
            _ = &mut deadline => break,
            msg = ws.next() => match msg {
                Some(Ok(Message::Text(t))) => {
                    if serde_json::from_str::<Value>(&t).ok().and_then(|v| v.get("setupComplete").cloned()).is_some() {
                        ready = true;
                        break;
                    }
                }
                Some(Ok(Message::Binary(b))) => {
                    if serde_json::from_slice::<Value>(&b).ok().and_then(|v| v.get("setupComplete").cloned()).is_some() {
                        ready = true;
                        break;
                    }
                }
                Some(Ok(Message::Close(f))) => {
                    let r = f.map(|x| x.reason.to_string()).unwrap_or_default();
                    log_err(format!("[ERROR] Live setup closed: {}", r));
                    if r.to_lowercase().contains("quota") {
                        ui.show_chat_bubble("Live API hết quota, chuyển về Flash...", "quota", 5000);
                        return Some(BrainMode::SmartFlash);
                    }
                    break;
                }
                _ => break,
            }
        }
    }
    if !ready {
        return None;
    }

    ui.set_status("Live", "#22c55e");
    ui.set_telemetry(format!(
        "{} • gdi-dib+simd • Live Stream • Ctrl+Alt+Space",
        model.replace("gemini-", "")
    ));
    log("[SUCCESS] Connected to Gemini Live WS");

    let mut first_frame = true;
    let mut last_win = get_window_title(last_ext_hwnd.load(Ordering::Relaxed));
    let mut fast_until = Instant::now();
    let mut last_cap = Instant::now() - Duration::from_secs(5);
    let mut cmd_sent_at = Instant::now();
    let mut awaiting = false;
    let mut recent: VecDeque<String> = VecDeque::with_capacity(6);
    let mut tick = tokio::time::interval(Duration::from_millis(320));

    loop {
        if killed.load(Ordering::Relaxed) {
            let _ = ws.close(None).await;
            return None;
        }
        tokio::select! {
            _ = tick.tick() => {
                let h = get_foreground_hwnd();
                if h != 0 && !ui.is_own_hwnd(h) {
                    last_ext_hwnd.store(h, Ordering::Relaxed);
                }
                let cw = get_window_title(last_ext_hwnd.load(Ordering::Relaxed));
                let wchg = !cw.is_empty() && cw != last_win;
                if wchg {
                    last_win = cw;
                    fast_until = Instant::now() + Duration::from_secs(2);
                }
                let gap = if Instant::now() < fast_until { Duration::from_millis(320) } else { Duration::from_millis(850) };
                if !ui.paused.load(Ordering::Relaxed) && !busy.load(Ordering::Relaxed) && (first_frame || wchg || last_cap.elapsed() >= gap) {
                    let cap_arc = capturer.clone();
                    let force = first_frame || wchg;
                    if let Ok(Ok(Some(jpg))) = tokio::task::spawn_blocking(move || cap_arc.lock().unwrap().capture_jpeg(force, true, true)).await {
                        first_frame = false;
                        last_cap = Instant::now();
                        let msg = json!({ "realtimeInput": { "mediaChunks": [{ "mimeType": "image/jpeg", "data": B64.encode(&jpg) }] } });
                        if ws.send(Message::Text(msg.to_string().into())).await.is_err() {
                            return None;
                        }
                    }
                }
            }
            maybe_act = action_rx.recv() => {
                let Some(act) = maybe_act else { return None };
                match act {
                    UiAction::ExitApp => {
                        killed.store(true, Ordering::Relaxed);
                        ui.close();
                        let _ = ws.close(None).await;
                        return None;
                    }
                    UiAction::SetBrain(new_b) => {
                        let _ = ws.close(None).await;
                        return Some(new_b);
                    }
                    UiAction::CancelTask => {
                        if busy.load(Ordering::Relaxed) {
                            task_cancelled.store(true, Ordering::Relaxed);
                            busy.store(false, Ordering::Relaxed);
                            ui.set_status("Đã hủy", "#f59e0b");
                            ui.set_busy(false);
                            ui.hide_prompt_bar();
                        }
                    }
                    UiAction::TogglePause(p) => {
                        ui.set_status(if p { "Tạm dừng" } else { "Live" }, if p { "#eab308" } else { "#22c55e" });
                    }
                    UiAction::ToggleResolution(w) => {
                        if let Ok(mut c) = capturer.lock() { c.set_resolution(w, if w <= 960 { 62 } else { 68 }); }
                    }
                    UiAction::ClearHistory => {
                        let _ = ws.close(None).await;
                        busy.store(false,Ordering::Release);
                        ui.set_busy(false);
                        return Some(BrainMode::Live);
                    }
                    UiAction::SubmitCommand(cmd, mode) => {
                        if mode != crate::task::Mode::Act { ui.show_chat_bubble("Chọn Auto để dùng Ask hoặc Guide.", "mode", 3000); continue; }
                        if ui.paused.load(Ordering::Relaxed) { continue; }
                        task_cancelled.store(false, Ordering::Relaxed);
                        busy.store(true, Ordering::Relaxed);
                        ui.set_busy(true);
                        ui.set_status("Xử lý...", "#38bdf8");

                        let ui_c = ui.clone();
                        let ext_c = last_ext_hwnd.clone();
                        let active_win = tokio::task::spawn_blocking(move || {
                            let cur = get_foreground_hwnd();
                            if cur != 0 && !ui_c.is_own_hwnd(cur) { ext_c.store(cur, Ordering::Relaxed); return get_window_title(cur); }
                            let saved = ext_c.load(Ordering::Relaxed);
                            if saved != 0 { restore_foreground_hwnd(saved); std::thread::sleep(Duration::from_millis(45)); }
                            get_active_window_title()
                        }).await.unwrap_or_default();

                        let cap_arc = capturer.clone();
                        if let Ok(Ok(Some(jpg))) = tokio::task::spawn_blocking(move || cap_arc.lock().unwrap().capture_jpeg(true, true, true)).await {
                            let m = json!({ "realtimeInput": { "mediaChunks": [{ "mimeType": "image/jpeg", "data": B64.encode(&jpg) }] } });
                            let _ = ws.send(Message::Text(m.to_string().into())).await;
                        }
                        let prompt = if active_win.is_empty() { cmd } else { format!("[active_window: {}] {}", active_win, cmd) };
                        cmd_sent_at = Instant::now();
                        awaiting = true;
                        let turn = json!({ "clientContent": { "turns": [{ "role": "user", "parts": [{ "text": prompt }] }], "turnComplete": true } });
                        if ws.send(Message::Text(turn.to_string().into())).await.is_err() {
                            return None;
                        }
                    }
                }
            }
            item = ws.next() => {
                let val = match item {
                    Some(Ok(Message::Text(t))) => serde_json::from_str::<Value>(&t).ok(),
                    Some(Ok(Message::Binary(b))) => serde_json::from_slice::<Value>(&b).ok(),
                    Some(Ok(Message::Close(_))) | Some(Err(_)) | None => return None,
                    _ => continue,
                };
                let Some(v) = val else { continue };

                if let Some(sc) = v.get("serverContent") {
                    if let Some(txt) = sc.get("outputTranscription").and_then(|o| o.get("text")).and_then(|s| s.as_str()) {
                        if awaiting {
                            *last_rtt = Some(cmd_sent_at.elapsed().as_millis());
                            awaiting = false;
                        }
                        ui.append_reply(txt, 9500);
                    }
                    if sc.get("turnComplete").and_then(|b| b.as_bool()).unwrap_or(false) {
                        busy.store(false, Ordering::Relaxed);
                        ui.set_busy(false);
                        ui.set_status("Live", "#22c55e");
                        if ui.auto_focus.load(Ordering::Relaxed) && !task_cancelled.load(Ordering::Relaxed) {
                            let ui_f = ui.clone();
                            let busy_f = busy.clone();
                            tokio::spawn(async move {
                                tokio::time::sleep(Duration::from_millis(300)).await;
                                if !busy_f.load(Ordering::Relaxed) && ui_f.auto_focus.load(Ordering::Relaxed) {
                                    ui_f.focus_input();
                                }
                            });
                        }
                    }
                }

                if !busy.load(Ordering::Acquire) || task_cancelled.load(Ordering::Acquire) {continue;}
                if let Some(calls) = v.get("toolCall").and_then(|tc| tc.get("functionCalls")).and_then(|a| a.as_array()) {
                    if awaiting {
                        *last_rtt = Some(cmd_sent_at.elapsed().as_millis());
                        awaiting = false;
                    }
                    busy.store(true, Ordering::Relaxed);
                    ui.set_busy(true);
                    let mut responses = Vec::new();
                    let mut post_jpg: Option<Vec<u8>> = None;
                    let mut needs_cap = false;
                    let prev_win = get_active_window_title();

                    for fc in calls {
                        if task_cancelled.load(Ordering::Acquire) || ui.paused.load(Ordering::Acquire) {break;}
                        let id = fc.get("id").and_then(|s| s.as_str()).unwrap_or("");
                        let name = fc.get("name").and_then(|s| s.as_str()).unwrap_or("");
                        let args = fc.get("args").cloned().unwrap_or_else(|| json!({}));
                        let lbl = format_action(name, &args);
                        ui.set_action(lbl.clone());

                        if name == "wait_for_user" {
                            let reason = args.get("reason").and_then(|s| s.as_str()).unwrap_or("Vui lòng thao tác");
                            let rx = ui.show_prompt_bar(true, reason.to_string());
                            let ok = tokio::time::timeout(Duration::from_secs(300), rx).await.ok().and_then(|r| r.ok()).unwrap_or(false);
                            ui.hide_prompt_bar();
                            if !ok {task_cancelled.store(true, Ordering::Release); busy.store(false,Ordering::Release);ui.set_busy(false);}
                            if ok {
                                let cap_arc = capturer.clone();
                                if let Ok(Ok(Some(j))) = tokio::task::spawn_blocking(move || cap_arc.lock().unwrap().capture_jpeg(true, true, true)).await {
                                    post_jpg = Some(j);
                                }
                            }
                            responses.push(json!({ "id": id, "name": name, "response": { "status": if ok { "ok" } else { "cancelled_by_user" }, "resumed": ok } }));
                            continue;
                        }
                        if name == "request_confirmation" {
                            let summary = args.get("action_summary").and_then(|s| s.as_str()).unwrap_or("Thao tác nhạy cảm");
                            let rx = ui.show_prompt_bar(false, summary.to_string());
                            let ok = tokio::time::timeout(Duration::from_secs(30), rx).await.ok().and_then(|r| r.ok()).unwrap_or(false);
                            ui.hide_prompt_bar();
                            if !ok {task_cancelled.store(true, Ordering::Release); busy.store(false,Ordering::Release);ui.set_busy(false);}
                            responses.push(json!({ "id": id, "name": name, "response": { "status": "ok", "approved": ok } }));
                            continue;
                        }
                        if name == "zoom_region" {
                            let zx = args.get("x").and_then(|v| v.as_f64()).unwrap_or(500.0);
                            let zy = args.get("y").and_then(|v| v.as_f64()).unwrap_or(500.0);
                            let sp = args.get("span").and_then(|v| v.as_f64()).unwrap_or(180.0);
                            let cap_arc = capturer.clone();
                            if let Ok(Ok((zjpg, cn, cpx))) = tokio::task::spawn_blocking(move || cap_arc.lock().unwrap().capture_zoom_jpeg(zx, zy, sp, 860)).await {
                                ui.flash_zoom_box(cpx[0], cpx[1], cpx[2], cpx[3], 900);
                                post_jpg = Some(zjpg);
                                responses.push(json!({ "id": id, "name": name, "response": { "status": "ok", "crop_norm": cn } }));
                            }
                            continue;
                        }
                        if name == "annotate" {
                            let (px, py) = controller.norm_to_pixel(args.get("x").and_then(|v| v.as_f64()).unwrap_or(500.0), args.get("y").and_then(|v| v.as_f64()).unwrap_or(500.0));
                            ui.add_annotation(px, py, None, None, args.get("text").and_then(|s| s.as_str()).unwrap_or(""), args.get("color").and_then(|s| s.as_str()).unwrap_or("cyan"), 8.0);
                            responses.push(json!({ "id": id, "name": name, "response": { "status": "ok" } }));
                            continue;
                        }
                        if name == "clear_annotations" {
                            ui.clear_annotations();
                            responses.push(json!({ "id": id, "name": name, "response": { "status": "ok" } }));
                            continue;
                        }

                        let mut hud_overlap = false;
                        if matches!(name, "click" | "move_mouse") {
                            if let (Some(x), Some(y)) = (args.get("x").and_then(|v| v.as_f64()), args.get("y").and_then(|v| v.as_f64())) {
                                let (px, py) = controller.norm_to_pixel(x, y);
                                ui.show_ai_cursor(px, py, "skyDuck", 3200);
                                if name == "click" {
                                    ui.flash_click(px, py, "left", 420);
                                    if ui.dodge_point_if_needed(px, py) {
                                        tokio::time::sleep(Duration::from_millis(195)).await;
                                    }
                                    if ui.point_hits_hud(px, py) {
                                        hud_overlap = true;
                                        ui.set_hud_hidden_sync(true);
                                    }
                                }
                            }
                        }
                        log(format!("[ACTION-LIVE] {}", name));
                        let res = crate::launch::dispatch(&controller,name,&args).await;
                        log(format!("[RESULT-LIVE] {} {}",name,res["status"]));
                        if res["no_retry"]==true {
                            ui.show_chat_bubble(crate::launch::failure_message(&res),"error",6000);
                            task_cancelled.store(true,Ordering::Release);
                            busy.store(false,Ordering::Release);
                            ui.set_busy(false);
                            responses.push(json!({ "id":id,"name":name,"response":res }));
                            break;
                        }
                        if hud_overlap {
                            tokio::time::sleep(Duration::from_millis(30)).await;
                            ui.set_hud_hidden_sync(false);
                        }
                        if recent.len() >= 6 { recent.pop_front(); }
                        recent.push_back(lbl);
                        needs_cap = true;
                        responses.push(json!({ "id": id, "name": name, "response": res }));
                    }

                    if needs_cap && post_jpg.is_none() {
                        let cap_arc = capturer.clone();
                        let pw = prev_win.clone();
                        if let Ok(Ok((_, jpg))) = tokio::task::spawn_blocking(move || {
                            cap_arc.lock().unwrap().wait_and_capture_jpeg(&pw, Duration::from_millis(1000), Duration::from_millis(50), Duration::from_millis(120), true, true)
                        }).await {
                            post_jpg = Some(jpg);
                        }
                    }
                    if let Some(jpg) = post_jpg {
                        let m = json!({ "realtimeInput": { "mediaChunks": [{ "mimeType": "image/jpeg", "data": B64.encode(&jpg) }] } });
                        let _ = ws.send(Message::Text(m.to_string().into())).await;
                    }
                    let tr = json!({ "toolResponse": { "functionResponses": responses } });
                    let _ = ws.send(Message::Text(tr.to_string().into())).await;
                }
            }
        }
    }
}

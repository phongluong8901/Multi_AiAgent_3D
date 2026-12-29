use std::env;
use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde_json::{json, Value};

use crate::os_control::OSController;
use crate::screen::{
    get_active_window_title, get_foreground_hwnd, get_window_title, restore_foreground_hwnd,
    ScreenCapturer,
};
use crate::ui_overlay::UiHandle;

const MAX_STEPS: usize = 20;
const MAX_HISTORY_TURNS: usize = 20;
const MAX_RETAINED_IMAGES: usize = 2;

const SMART_SYSTEM_PROMPT: &str = r#"Bạn là skyDuck (Smart Agent 2.5), trợ lý AI điều khiển máy tính Windows thông minh và tự chủ giống ChatGPT Skydive.

NGUYÊN TẮC SUY LUẬN & TỰ CHỦ:
1. Hiểu sâu ý định người dùng (kể cả lệnh mở như "vào Facebook đi tương tác", "tìm tiểu sử Trump dán vào Notepad", "mở Zalo tìm Minh"):
   - Tự lập kế hoạch nhiều bước hợp lý và thực thi TRỌN VẸN tới khi đạt mục tiêu cuối cùng, KHÔNG dừng nửa chừng sau bước 1.
   - Đọc kỹ nội dung bài viết / trang web / tin nhắn trên ảnh sạch độ phân giải cao trước khi hành động.
2. MỞ WEB / TÌM GOOGLE / MỞ APP -> DÙNG `open_app` TRƯỚC (1 bước xong ngay, KHÔNG đè tab cũ):
   - Mở web / tìm Google luôn mở TAB MỚI: `open_app("https://www.facebook.com")`, `open_app("https://www.google.com/search?q=tiểu+sử+Donald+Trump")`.
   - Mở app đã cài: `open_app("zalo")`, `open_app("notepad")`, `open_app("chrome")`, `open_app("calc")`.
3. CLICK CHÍNH XÁC TUYỆT ĐỐI (HỆ TỌA ĐỘ 0..1000 CÓ LƯỚI RULER + TỰ PHÓNG TO KHÓA TÂM):
   - Trên ảnh có lưới mờ 0..1000 gắn số ở 4 mép (x = 0 trái -> 1000 phải; y = 0 trên -> 1000 dưới) và dấu đỏ `CUR(x,y)` chỉ vị trí chuột thực tế hiện tại.
   - Khi gọi `click(target, x, y)`:
     + `target`: mô tả thật rõ nút/ô/icon cần bấm (vd: `"ô tìm kiếm Zalo có kính lúp"`, `"nút Đăng nhập màu xanh"`, `"cuộc trò chuyện với Minh"`).
     + `x`, `y`: tọa độ tâm nút (0..1000) đọc theo lưới 4 mép. Hệ thống sẽ TỰ ĐỘNG chụp zoom 1:1 quanh `(x, y)` để khóa đúng từng pixel trung tâm nút trước khi bấm!
   - Gộp chuỗi thông minh để NHANH HƠN: nếu thấy rõ ô tìm kiếm/ô nhập liệu, có thể gọi `[click(target, x, y), type_text(text, press_enter=true)]` trong cùng 1 lượt.
   - Sau khi bấm, luôn nhìn dấu `CUR(x,y)` và giao diện mới để kiểm tra thao tác đã trúng chưa.
4. BÀN GIAO CHO NGƯỜI DÙNG (HUMAN-IN-THE-LOOP GIỐNG SKYDIVE):
   - Khi gặp trang ĐĂNG NHẬP (Facebook, Gmail, Zalo QR...), nhập mật khẩu, 2FA/OTP hoặc CAPTCHA: gọi ngay `wait_for_user(reason="...")`.
   - Khi nhận lại `resumed=true` kèm ảnh màn hình mới, TỰ ĐỘNG đọc màn hình và làm tiếp mục tiêu ban đầu!
5. BẢO VỆ TAB & AN TOÀN:
   - KHÔNG BAO GIỜ ghi đè (`ctrl+l`) hay đóng tab đang mở của người dùng.
   - Trước hành động nhạy cảm (xóa file, gửi tiền, mua hàng, đăng xuất, đổi mật khẩu, gửi tin nhắn/bình luận công khai): gọi `request_confirmation(action_summary)` và chỉ làm nếu `approved=true`.
   - Với lệnh "đi tương tác Facebook": cuộn đọc bài tự nhiên, chọn lọc 1-3 bài phù hợp, tuyệt đối không spam hàng loạt.
6. Trả lời thật ngắn gọn, tự nhiên bằng tiếng Việt (1-2 câu) để hiện đẹp trên khung chat nổi."#;

fn build_smart_tools() -> Value {
    json!([{
        "functionDeclarations": [
            {
                "name": "open_app",
                "description": "Mở URL trong TAB MỚI của trình duyệt (không đè tab cũ) hoặc mở app Windows ('zalo', 'notepad', 'chrome', 'calc').",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "target": { "type": "STRING", "description": "URL đầy đủ (https://...) hoặc tên app Windows." }
                    },
                    "required": ["target"]
                }
            },
            {
                "name": "click",
                "description": "Nhấn chuột chính xác vào phần tử mục tiêu. Truyền mô tả `target` rõ ràng cùng tọa độ tâm `(x, y)` trong khoảng 0..1000 theo lưới 4 mép (hệ thống tự zoom 1:1 khóa tâm trước khi bấm).",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "target": { "type": "STRING", "description": "Mô tả cụ thể nút/ô/icon cần bấm (vd: 'ô tìm kiếm Zalo', 'nút Thích')." },
                        "x": { "type": "INTEGER", "description": "Tọa độ ngang (0 = mép trái, 1000 = mép phải)." },
                        "y": { "type": "INTEGER", "description": "Tọa độ dọc (0 = mép trên, 1000 = mép dưới)." },
                        "button": { "type": "STRING", "enum": ["left", "right", "middle"] },
                        "clicks": { "type": "INTEGER", "description": "1 (click) hoặc 2 (double click)." }
                    },
                    "required": ["target", "x", "y"]
                }
            },
            {
                "name": "move_mouse",
                "description": "Di chuyển chuột tới (x, y) (0..1000) để hover mở menu con.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "x": { "type": "INTEGER" },
                        "y": { "type": "INTEGER" }
                    },
                    "required": ["x", "y"]
                }
            },
            {
                "name": "drag",
                "description": "Kéo thả chuột trái từ (x1, y1) đến (x2, y2) trong khoảng 0..1000.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "x1": { "type": "INTEGER" },
                        "y1": { "type": "INTEGER" },
                        "x2": { "type": "INTEGER" },
                        "y2": { "type": "INTEGER" },
                        "duration": { "type": "NUMBER" }
                    },
                    "required": ["x1", "y1", "x2", "y2"]
                }
            },
            {
                "name": "type_text",
                "description": "Gõ chuỗi Unicode (đủ dấu tiếng Việt; đoạn dài tự dán nhanh) vào ô đang focus. Đặt press_enter=true nếu cần Enter.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "text": { "type": "STRING" },
                        "press_enter": { "type": "BOOLEAN" }
                    },
                    "required": ["text"]
                }
            },
            {
                "name": "press_hotkey",
                "description": "Nhấn phím đơn hoặc tổ hợp phím tắt: ['enter'], ['esc'], ['win'], ['ctrl','t'], ['ctrl','c'], ['ctrl','v'], ['alt','tab'].",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "keys": { "type": "ARRAY", "items": { "type": "STRING" } }
                    },
                    "required": ["keys"]
                }
            },
            {
                "name": "scroll",
                "description": "Cuộn con lăn chuột: dương = lên (vd 500), âm = xuống (vd -500).",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "amount": { "type": "INTEGER" },
                        "x": { "type": "INTEGER" },
                        "y": { "type": "INTEGER" }
                    },
                    "required": ["amount"]
                }
            },
            {
                "name": "zoom_region",
                "description": "Chụp phóng to vùng nhỏ quanh (x, y) (0..1000) để soi cận cảnh nút/icon rất nhỏ.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "x": { "type": "INTEGER" },
                        "y": { "type": "INTEGER" },
                        "span": { "type": "INTEGER" }
                    },
                    "required": ["x", "y"]
                }
            },
            {
                "name": "wait",
                "description": "Chờ ngắn 0.2 đến 5 giây khi trang web/ứng dụng đang tải.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "seconds": { "type": "NUMBER" }
                    },
                    "required": ["seconds"]
                }
            },
            {
                "name": "annotate",
                "description": "Vẽ khung khoanh vùng hoặc mũi tên + ghi chú trực tiếp lên màn hình (không chạm chuột thật).",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "x": { "type": "INTEGER" },
                        "y": { "type": "INTEGER" },
                        "text": { "type": "STRING" },
                        "x2": { "type": "INTEGER" },
                        "y2": { "type": "INTEGER" },
                        "color": { "type": "STRING", "enum": ["cyan", "green", "amber", "red", "violet"] },
                        "duration": { "type": "NUMBER" }
                    },
                    "required": ["x", "y", "text"]
                }
            },
            {
                "name": "clear_annotations",
                "description": "Xóa toàn bộ nét vẽ chú thích trên màn hình.",
                "parameters": { "type": "OBJECT", "properties": {} }
            },
            {
                "name": "wait_for_user",
                "description": "Tạm dừng nhường chuột/phím cho người dùng tự đăng nhập (Facebook/Gmail/Zalo QR) hoặc nhập 2FA/OTP. Xong tự đọc màn hình mới và làm tiếp.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "reason": { "type": "STRING" },
                        "auto_resume": { "type": "BOOLEAN" }
                    },
                    "required": ["reason"]
                }
            },
            {
                "name": "request_confirmation",
                "description": "Hiện thanh xác nhận ('Cho phép' / 'Hủy bỏ') trực tiếp trên màn hình trước hành động nhạy cảm.",
                "parameters": {
                    "type": "OBJECT",
                    "properties": {
                        "action_summary": { "type": "STRING" }
                    },
                    "required": ["action_summary"]
                }
            }
        ]
    }])
}

fn format_smart_action(name: &str, args: &Value) -> String {
    match name {
        "open_app" => {
            let t = args.get("target").and_then(|v| v.as_str()).unwrap_or("");
            format!("open(\"{}\")", t.chars().take(20).collect::<String>())
        }
        "click" => {
            let t = args.get("target").and_then(|v| v.as_str()).unwrap_or("");
            format!("click(\"{}\")", t.chars().take(18).collect::<String>())
        }
        "type_text" => {
            let t = args.get("text").and_then(|v| v.as_str()).unwrap_or("");
            format!("type(\"{}\")", t.chars().take(16).collect::<String>())
        }
        "press_hotkey" => {
            let ks: Vec<&str> = args
                .get("keys")
                .and_then(|v| v.as_array())
                .map(|a| a.iter().filter_map(|v| v.as_str()).collect())
                .unwrap_or_default();
            format!("key({})", ks.join("+"))
        }
        "scroll" => format!("scroll({})", args.get("amount").and_then(|v| v.as_i64()).unwrap_or(0)),
        _ => name.to_string(),
    }
}

/// Prune old screenshots while strictly preserving valid user/model turn alternation & thoughtSignatures.
pub fn prune_smart_history(history: &mut Vec<Value>) {
    if history.len() > MAX_HISTORY_TURNS {
        let mut cut = history.len() - MAX_HISTORY_TURNS;
        // Always start history on a plain user prompt turn (never a functionResponse or model turn!)
        while cut < history.len() {
            let is_plain_user = history[cut].get("role").and_then(|r| r.as_str()) == Some("user")
                && history[cut]
                    .get("parts")
                    .and_then(|p| p.as_array())
                    .map(|arr| !arr.iter().any(|x| x.get("functionResponse").is_some()))
                    .unwrap_or(false);
            if is_plain_user {
                break;
            }
            cut += 1;
        }
        if cut < history.len() {
            history.drain(0..cut);
        } else {
            history.clear();
            return;
        }
    }

    // Strip older inlineData images, keeping only the latest MAX_RETAINED_IMAGES
    let mut img_locs: Vec<(usize, usize)> = Vec::new();
    for (ti, turn) in history.iter().enumerate() {
        if let Some(parts) = turn.get("parts").and_then(|p| p.as_array()) {
            for (pi, part) in parts.iter().enumerate() {
                if part.get("inlineData").is_some() {
                    img_locs.push((ti, pi));
                }
            }
        }
    }
    if img_locs.len() > MAX_RETAINED_IMAGES {
        let strip_count = img_locs.len() - MAX_RETAINED_IMAGES;
        for &(ti, pi) in &img_locs[..strip_count] {
            if let Some(parts) = history[ti].get_mut("parts").and_then(|p| p.as_array_mut()) {
                parts[pi] = json!({ "text": "[ảnh cũ đã lược bỏ]" });
            }
        }
    }
}

pub struct SmartAgent {
    http: reqwest::Client,
    api_key: String,
    pub model: String,
    pub thinking_budget: i32,
    pub history: Vec<Value>,
}

impl SmartAgent {
    pub fn new(api_key: String, model: &str) -> Self {
        let budget = if model.contains("pro") {
            env::var("GEMINI_PRO_THINKING_BUDGET")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(1024)
        } else {
            env::var("GEMINI_THINKING_BUDGET")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(512)
        };
        Self {
            http: reqwest::Client::builder()
                .timeout(Duration::from_secs(45))
                .build()
                .unwrap_or_else(|_| reqwest::Client::new()),
            api_key,
            model: model.to_string(),
            thinking_budget: budget,
            history: Vec::new(),
        }
    }

    pub fn set_model(&mut self, model: &str) {
        if self.model != model {
            self.model = model.to_string();
            self.thinking_budget = if model.contains("pro") { 1024 } else { 512 };
            // Clear cross-model thoughtSignatures cleanly when switching models
            self.history.clear();
        }
    }

    pub fn clear_history(&mut self) {
        self.history.clear();
    }

    /// Clean 1:1 zoomed crop refinement using Gemini's native 0..1000 image bounding box
    /// (with explicit named xmin/ymin/xmax/ymax keys so x/y can never swap), projected mathematically
    /// to exact global 0..1000 screen coordinates (~3-5px accuracy).
    async fn refine_click_point(
        &self,
        target: &str,
        rough_x: f64,
        rough_y: f64,
        capturer: &Arc<Mutex<ScreenCapturer>>,
    ) -> (f64, f64, Option<[i32; 4]>) {
        if target.trim().is_empty() || env::var("SKYD_FAST_CLICK").unwrap_or_default() == "1" {
            return (rough_x, rough_y, None);
        }

        let cap_arc = capturer.clone();
        let zres = tokio::task::spawn_blocking(move || {
            cap_arc.lock().unwrap().capture_clean_crop_jpeg(rough_x, rough_y, 260.0, 640)
        })
        .await;

        let Ok(Ok((zoom_jpg, crop_norm, crop_px))) = zres else {
            return (rough_x, rough_y, None);
        };

        let prompt = format!(
            "Locate the EXACT clickable UI element in THIS image: \"{}\".\n\
             Return ONLY JSON using 0..1000 coordinates relative to THIS image (0=left/top edge, 1000=right/bottom edge):\n\
             {{\"found\": true, \"xmin\": <0..1000>, \"ymin\": <0..1000>, \"xmax\": <0..1000>, \"ymax\": <0..1000>}}\n\
             If the element is NOT visible in this image, return {{\"found\": false}}.",
            target
        );

        let refine_model = env::var("GEMINI_GROUNDING_MODEL").unwrap_or_else(|_| "gemini-2.5-flash".into());
        let url = format!(
            "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
            refine_model, self.api_key
        );
        let body = json!({
            "contents": [{
                "role": "user",
                "parts": [
                    { "inlineData": { "mimeType": "image/jpeg", "data": B64.encode(&zoom_jpg) } },
                    { "text": prompt }
                ]
            }],
            "generationConfig": {
                "temperature": 0.0,
                "maxOutputTokens": 80,
                "responseMimeType": "application/json",
                "thinkingConfig": { "thinkingBudget": 0 }
            }
        });

        let t0 = Instant::now();
        if let Ok(resp) = self.http.post(&url).json(&body).send().await {
            if resp.status().is_success() {
                if let Ok(val) = resp.json::<Value>().await {
                    if let Some(txt) = val
                        .get("candidates")
                        .and_then(|c| c.get(0))
                        .and_then(|c| c.get("content"))
                        .and_then(|c| c.get("parts"))
                        .and_then(|p| p.get(0))
                        .and_then(|p| p.get("text"))
                        .and_then(|t| t.as_str())
                    {
                        if let Ok(parsed) = serde_json::from_str::<Value>(txt.trim()) {
                            if parsed.get("found").and_then(|b| b.as_bool()).unwrap_or(false) {
                                let local_xy = match (
                                    parsed.get("xmin").and_then(|v| v.as_f64()),
                                    parsed.get("ymin").and_then(|v| v.as_f64()),
                                    parsed.get("xmax").and_then(|v| v.as_f64()),
                                    parsed.get("ymax").and_then(|v| v.as_f64()),
                                ) {
                                    (Some(x0), Some(y0), Some(x1), Some(y1)) => {
                                        Some(((x0 + x1) * 0.5, (y0 + y1) * 0.5))
                                    }
                                    _ => match (
                                        parsed.get("x").and_then(|v| v.as_f64()),
                                        parsed.get("y").and_then(|v| v.as_f64()),
                                    ) {
                                        (Some(x), Some(y)) => Some((x, y)),
                                        _ => None,
                                    },
                                };
                                if let Some((lx, ly)) = local_xy {
                                    if (0.0..=1000.0).contains(&lx) && (0.0..=1000.0).contains(&ly) {
                                        let gx = (crop_norm[0] + (lx / 1000.0) * (crop_norm[2] - crop_norm[0]))
                                            .clamp(0.0, 1000.0);
                                        let gy = (crop_norm[1] + (ly / 1000.0) * (crop_norm[3] - crop_norm[1]))
                                            .clamp(0.0, 1000.0);
                                        println!(
                                            "[REFINE] {:?} ({:.0},{:.0}) -> ({:.1},{:.1}) [local=({:.0},{:.0}) {}ms]",
                                            target,
                                            rough_x,
                                            rough_y,
                                            gx,
                                            gy,
                                            lx,
                                            ly,
                                            t0.elapsed().as_millis()
                                        );
                                        return (gx, gy, Some(crop_px));
                                    }
                                }
                            } else {
                                println!(
                                    "[REFINE] {:?} not found in crop around ({:.0},{:.0}), keeping rough [{}ms]",
                                    target,
                                    rough_x,
                                    rough_y,
                                    t0.elapsed().as_millis()
                                );
                            }
                        }
                    }
                }
            }
        }
        (rough_x, rough_y, None)
    }

    pub async fn run_command(
        &mut self,
        cmd: &str,
        ui: &UiHandle,
        capturer: &Arc<Mutex<ScreenCapturer>>,
        controller: &OSController,
        last_ext_hwnd: &Arc<AtomicIsize>,
        task_cancelled: &Arc<AtomicBool>,
        killed: &Arc<AtomicBool>,
    ) -> Option<u128> {
        println!("\n[USER -> {}] {}", self.model, cmd);

        // Restore focus to user's real active window before capturing
        let ui_c = ui.clone();
        let ext_c = last_ext_hwnd.clone();
        let active_win = tokio::task::spawn_blocking(move || {
            let cur = get_foreground_hwnd();
            if cur != 0 && !ui_c.is_own_hwnd(cur) {
                ext_c.store(cur, Ordering::Relaxed);
                return get_window_title(cur);
            }
            let saved = ext_c.load(Ordering::Relaxed);
            if saved != 0 {
                restore_foreground_hwnd(saved);
                std::thread::sleep(Duration::from_millis(45));
            }
            get_active_window_title()
        })
        .await
        .unwrap_or_default();

        // Capture screenshot with subtle 0..1000 coordinate ruler + CUR(x,y) crosshair
        let cap_arc = capturer.clone();
        let t_cap = Instant::now();
        let init_jpg = match tokio::task::spawn_blocking(move || {
            cap_arc.lock().unwrap().capture_jpeg(true, true, true)
        })
        .await
        {
            Ok(Ok(Some(b))) => b,
            _ => {
                ui.show_chat_bubble("Không chụp được màn hình.", "error", 6000);
                return None;
            }
        };
        println!(
            "[PERF] smart_init_frame={}ms size={}B",
            t_cap.elapsed().as_millis(),
            init_jpg.len()
        );

        let user_text = if active_win.is_empty() {
            cmd.to_string()
        } else {
            format!("[active_window: {}] {}", active_win, cmd)
        };

        // Ensure strict alternation: if previous turn ended with `user` due to an error/cancel, pop it.
        if self
            .history
            .last()
            .and_then(|v| v.get("role"))
            .and_then(|r| r.as_str())
            == Some("user")
        {
            self.history.pop();
        }

        self.history.push(json!({
            "role": "user",
            "parts": [
                { "inlineData": { "mimeType": "image/jpeg", "data": B64.encode(&init_jpg) } },
                { "text": user_text }
            ]
        }));

        let mut last_rtt: Option<u128> = None;

        for step in 1..=MAX_STEPS {
            if killed.load(Ordering::Relaxed)
                || task_cancelled.load(Ordering::Relaxed)
                || ui.paused.load(Ordering::Relaxed)
            {
                break;
            }

            prune_smart_history(&mut self.history);
            ui.set_status(&format!("Bước {}...", step), "#38bdf8");

            let url = format!(
                "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
                self.model, self.api_key
            );
            let body = json!({
                "systemInstruction": {
                    "parts": [{ "text": SMART_SYSTEM_PROMPT }]
                },
                "contents": self.history,
                "tools": build_smart_tools(),
                "generationConfig": {
                    "temperature": 0.2,
                    "thinkingConfig": {
                        "thinkingBudget": self.thinking_budget
                    }
                }
            });

            let t_api = Instant::now();
            let resp = match self.http.post(&url).json(&body).send().await {
                Ok(r) => r,
                Err(e) => {
                    eprintln!("[ERROR] Smart API network error: {}", e);
                    ui.show_chat_bubble(&format!("Lỗi kết nối: {}", e), "error", 9000);
                    break;
                }
            };
            let status = resp.status();
            let resp_val: Value = match resp.json().await {
                Ok(v) => v,
                Err(e) => {
                    eprintln!("[ERROR] Smart API decode error: {}", e);
                    break;
                }
            };

            let rtt = t_api.elapsed().as_millis();
            last_rtt = Some(rtt);
            println!("[PERF] smart_step={} rtt={}ms status={}", step, rtt, status.as_u16());

            if !status.is_success() {
                let msg = resp_val
                    .get("error")
                    .and_then(|e| e.get("message"))
                    .and_then(|m| m.as_str())
                    .unwrap_or("API error");
                eprintln!("[ERROR] Smart API {}: {}", status, msg);
                ui.set_status("Lỗi API", "#ef4444");
                ui.show_chat_bubble(&format!("Lỗi {}: {}", status.as_u16(), msg), "error", 10000);
                // Pop the failed user turn so history stays clean for the next command
                if self.history.last().and_then(|v| v.get("role")).and_then(|r| r.as_str()) == Some("user") {
                    self.history.pop();
                }
                break;
            }

            // Preserve the EXACT raw `parts` array from the model (including thoughtSignature!)
            let raw_parts = resp_val
                .get("candidates")
                .and_then(|c| c.get(0))
                .and_then(|c| c.get("content"))
                .and_then(|c| c.get("parts"))
                .and_then(|p| p.as_array())
                .cloned()
                .unwrap_or_default();

            if raw_parts.is_empty() {
                break;
            }

            self.history.push(json!({
                "role": "model",
                "parts": raw_parts
            }));

            let mut tool_calls: Vec<(String, Value)> = Vec::new();
            for p in &raw_parts {
                let is_thought = p.get("thought").and_then(|b| b.as_bool()).unwrap_or(false);
                if !is_thought {
                    if let Some(txt) = p.get("text").and_then(|t| t.as_str()) {
                        if !txt.trim().is_empty() {
                            println!("[AI] {}", txt.trim());
                            ui.append_reply(txt, 10000);
                        }
                    }
                }
                if let Some(fc) = p.get("functionCall") {
                    let name = fc.get("name").and_then(|n| n.as_str()).unwrap_or("").to_string();
                    let args = fc.get("args").cloned().unwrap_or_else(|| json!({}));
                    if !name.is_empty() {
                        tool_calls.push((name, args));
                    }
                }
            }

            // No tool calls -> task complete!
            if tool_calls.is_empty() {
                break;
            }

            // Execute entire tool batch, capturing ONLY ONE settled screenshot at the end!
            let mut fn_response_parts: Vec<Value> = Vec::new();
            let mut post_jpg: Option<Vec<u8>> = None;
            let mut needs_post_capture = false;
            let mut last_os_name = String::new();
            let mut last_press_enter = false;
            let prev_win_batch = get_active_window_title();

            for (name, args) in &tool_calls {
                let label = format_smart_action(name, args);
                if ui.paused.load(Ordering::Relaxed)
                    || task_cancelled.load(Ordering::Relaxed)
                    || killed.load(Ordering::Relaxed)
                {
                    fn_response_parts.push(json!({
                        "functionResponse": {
                            "name": name,
                            "response": { "status": "cancelled_by_user", "active_window": get_active_window_title() }
                        }
                    }));
                    continue;
                }

                if name == "wait_for_user" {
                    let reason = args.get("reason").and_then(|s| s.as_str()).unwrap_or("Vui lòng thao tác");
                    let auto_res = args.get("auto_resume").and_then(|b| b.as_bool()).unwrap_or(true);
                    println!("\n[ACTION] wait_for_user({:?})", reason);
                    ui.set_status("Chờ bạn...", "#38bdf8");
                    ui.set_action(label);
                    let start_win = get_active_window_title();
                    let mut rx = ui.show_prompt_bar(true, reason.to_string());

                    let mut resumed = false;
                    let mut trigger = "timeout";
                    let deadline = Instant::now() + Duration::from_secs(300);
                    let mut poll = tokio::time::interval(Duration::from_millis(500));
                    let watch_start = Instant::now() + Duration::from_millis(2500);

                    loop {
                        if Instant::now() >= deadline || task_cancelled.load(Ordering::Relaxed) || killed.load(Ordering::Relaxed) {
                            break;
                        }
                        tokio::select! {
                            res = &mut rx => {
                                resumed = res.unwrap_or(false);
                                trigger = if resumed { "manual" } else { "cancelled" };
                                break;
                            }
                            _ = poll.tick() => {
                                if auto_res && Instant::now() >= watch_start && !start_win.is_empty() {
                                    let cur = get_active_window_title();
                                    if !cur.is_empty() && cur != start_win && !ui.is_own_hwnd(get_foreground_hwnd()) {
                                        tokio::time::sleep(Duration::from_millis(1000)).await;
                                        let cur2 = get_active_window_title();
                                        if !cur2.is_empty() && cur2 != start_win {
                                            resumed = true;
                                            trigger = "auto_window_changed";
                                            break;
                                        }
                                    }
                                }
                            }
                        }
                    }
                    ui.hide_prompt_bar();
                    if resumed {
                        let cap_arc = capturer.clone();
                        if let Ok(Ok(Some(j))) = tokio::task::spawn_blocking(move || {
                            cap_arc.lock().unwrap().capture_jpeg(true, true, true)
                        })
                        .await
                        {
                            post_jpg = Some(j);
                        }
                        ui.set_status("Tiếp tục", "#22c55e");
                    }
                    fn_response_parts.push(json!({
                        "functionResponse": {
                            "name": name,
                            "response": {
                                "status": if resumed { "ok" } else { "cancelled_by_user" },
                                "resumed": resumed,
                                "resume_trigger": trigger,
                                "active_window": get_active_window_title()
                            }
                        }
                    }));
                    continue;
                }

                if name == "request_confirmation" {
                    let summary = args.get("action_summary").and_then(|s| s.as_str()).unwrap_or("Thao tác nhạy cảm");
                    println!("\n[ACTION] request_confirmation({:?})", summary);
                    ui.set_status("Xác nhận", "#f59e0b");
                    ui.set_action(label);
                    let rx = ui.show_prompt_bar(false, summary.to_string());
                    let approved = tokio::time::timeout(Duration::from_secs(30), rx)
                        .await
                        .ok()
                        .and_then(|r| r.ok())
                        .unwrap_or(false);
                    ui.hide_prompt_bar();
                    fn_response_parts.push(json!({
                        "functionResponse": {
                            "name": name,
                            "response": { "status": "ok", "approved": approved }
                        }
                    }));
                    continue;
                }

                if name == "zoom_region" {
                    ui.set_status("Đang zoom", "#facc15");
                    ui.set_action(label);
                    let zx = args.get("x").and_then(|v| v.as_f64()).unwrap_or(500.0);
                    let zy = args.get("y").and_then(|v| v.as_f64()).unwrap_or(500.0);
                    let span = args.get("span").and_then(|v| v.as_f64()).unwrap_or(180.0);
                    let cap_arc = capturer.clone();
                    let r = match tokio::task::spawn_blocking(move || {
                        cap_arc.lock().unwrap().capture_zoom_jpeg(zx, zy, span, 860)
                    })
                    .await
                    {
                        Ok(Ok((zjpg, crop_norm, crop_px))) => {
                            ui.flash_zoom_box(crop_px[0], crop_px[1], crop_px[2], crop_px[3], 1000);
                            post_jpg = Some(zjpg);
                            json!({ "status": "ok", "crop_norm": crop_norm })
                        }
                        Ok(Err(e)) => json!({ "status": "error", "error": e }),
                        Err(e) => json!({ "status": "error", "error": e.to_string() }),
                    };
                    fn_response_parts.push(json!({ "functionResponse": { "name": name, "response": r } }));
                    continue;
                }

                if name == "annotate" {
                    ui.set_action(label);
                    let x = args.get("x").and_then(|v| v.as_f64()).unwrap_or(500.0);
                    let y = args.get("y").and_then(|v| v.as_f64()).unwrap_or(500.0);
                    let (px, py) = controller.norm_to_pixel(x, y);
                    let (px2, py2) = match (
                        args.get("x2").and_then(|v| v.as_f64()),
                        args.get("y2").and_then(|v| v.as_f64()),
                    ) {
                        (Some(x2), Some(y2)) => {
                            let p = controller.norm_to_pixel(x2, y2);
                            (Some(p.0), Some(p.1))
                        }
                        _ => (None, None),
                    };
                    ui.add_annotation(
                        px,
                        py,
                        px2,
                        py2,
                        args.get("text").and_then(|s| s.as_str()).unwrap_or(""),
                        args.get("color").and_then(|s| s.as_str()).unwrap_or("cyan"),
                        args.get("duration").and_then(|v| v.as_f64()).unwrap_or(8.0),
                    );
                    fn_response_parts.push(json!({ "functionResponse": { "name": name, "response": { "status": "ok" } } }));
                    continue;
                }

                if name == "clear_annotations" {
                    ui.clear_annotations();
                    fn_response_parts.push(json!({ "functionResponse": { "name": name, "response": { "status": "ok" } } }));
                    continue;
                }

                // ONLY restore previous external window focus before keyboard-only actions
                // when skyDuck HUD currently owns focus (NEVER before `click`, which focuses what it clicks!).
                if matches!(name.as_str(), "type_text" | "press_hotkey") {
                    let ui_c = ui.clone();
                    let ext_c = last_ext_hwnd.clone();
                    let _ = tokio::task::spawn_blocking(move || {
                        let cur = get_foreground_hwnd();
                        if cur != 0 && !ui_c.is_own_hwnd(cur) {
                            ext_c.store(cur, Ordering::Relaxed);
                        } else {
                            let saved = ext_c.load(Ordering::Relaxed);
                            if saved != 0 {
                                restore_foreground_hwnd(saved);
                                std::thread::sleep(Duration::from_millis(40));
                            }
                        }
                    })
                    .await;
                }

                ui.set_status(&format!("Chạy: {}", &name[..name.len().min(8)]), "#f97316");
                ui.set_action(label);
                println!("\n[ACTION] {}({})", name, args);

                let res = if name == "click" {
                    let target = args.get("target").and_then(|s| s.as_str()).unwrap_or("");
                    let btn = args.get("button").and_then(|s| s.as_str()).unwrap_or("left").to_string();
                    let clicks = args.get("clicks").and_then(|v| v.as_i64()).unwrap_or(1);

                    let rough_xy = match (
                        args.get("x").and_then(|v| v.as_f64()),
                        args.get("y").and_then(|v| v.as_f64()),
                    ) {
                        (Some(x), Some(y)) => Some((x.clamp(0.0, 1000.0), y.clamp(0.0, 1000.0))),
                        _ => None,
                    };

                    if let Some((rx0, ry0)) = rough_xy {
                        ui.set_status("Khóa tâm...", "#22c55e");
                        let (fx, fy, crop_px) = self.refine_click_point(target, rx0, ry0, capturer).await;
                        if let Some(cpx) = crop_px {
                            ui.flash_zoom_box(cpx[0], cpx[1], cpx[2], cpx[3], 550);
                        }
                        let pc = controller.norm_to_pixel(fx, fy);
                        ui.show_ai_cursor(pc.0, pc.1, "skyDuck", 3200);
                        ui.flash_click(pc.0, pc.1, &btn, 420);
                        let hud_overlap = ui.point_hits_hud(pc.0, pc.1);
                        if hud_overlap {
                            println!("[HUD] Target ({},{}) is behind skyDuck HUD -> bypassing HUD for click", pc.0, pc.1);
                            ui.set_hud_hidden_sync(true);
                        }
                        let ctrl = controller.clone();
                        let mut r = tokio::task::spawn_blocking(move || ctrl.click(fx, fy, &btn, clicks))
                            .await
                            .unwrap_or_else(|e| json!({ "status": "error", "error": e.to_string() }));
                        if hud_overlap {
                            tokio::time::sleep(Duration::from_millis(30)).await;
                            ui.set_hud_hidden_sync(false);
                        }
                        if let Some(obj) = r.as_object_mut() {
                            obj.insert("target".into(), json!(target));
                            obj.insert("refined".into(), json!(crop_px.is_some()));
                        }
                        r
                    } else {
                        json!({ "status": "error", "error": "Missing x or y for click" })
                    }
                } else {
                    if name == "move_mouse" {
                        if let (Some(x), Some(y)) = (args.get("x").and_then(|v| v.as_f64()), args.get("y").and_then(|v| v.as_f64())) {
                            let p = controller.norm_to_pixel(x, y);
                            ui.show_ai_cursor(p.0, p.1, "skyDuck", 3200);
                        }
                    } else if name == "drag" {
                        if let (Some(x1), Some(y1), Some(x2), Some(y2)) = (
                            args.get("x1").and_then(|v| v.as_f64()),
                            args.get("y1").and_then(|v| v.as_f64()),
                            args.get("x2").and_then(|v| v.as_f64()),
                            args.get("y2").and_then(|v| v.as_f64()),
                        ) {
                            let p1 = controller.norm_to_pixel(x1, y1);
                            let p2 = controller.norm_to_pixel(x2, y2);
                            ui.flash_drag(p1.0, p1.1, p2.0, p2.1, 500);
                            ui.show_ai_cursor(p2.0, p2.1, "skyDuck", 3200);
                        }
                    }
                    let ctrl = controller.clone();
                    let n_own = name.clone();
                    let a_own = args.clone();
                    tokio::task::spawn_blocking(move || ctrl.execute(&n_own, &a_own))
                        .await
                        .unwrap_or_else(|e| json!({ "status": "error", "error": e.to_string() }))
                };

                let h = get_foreground_hwnd();
                if h != 0 && !ui.is_own_hwnd(h) {
                    last_ext_hwnd.store(h, Ordering::Relaxed);
                }
                needs_post_capture = true;
                last_os_name = name.clone();
                last_press_enter = args.get("press_enter").and_then(|b| b.as_bool()).unwrap_or(false);
                println!("[RESULT] {}", res);
                fn_response_parts.push(json!({ "functionResponse": { "name": name, "response": res } }));
            }

            // Capture ONLY ONE clean settled screenshot at end of batch
            if needs_post_capture && post_jpg.is_none() {
                let (timeout, poll, settle) = if last_os_name == "open_app" {
                    (Duration::from_millis(1600), Duration::from_millis(55), Duration::from_millis(220))
                } else if last_os_name == "wait" {
                    (Duration::from_millis(120), Duration::from_millis(40), Duration::from_millis(40))
                } else if matches!(last_os_name.as_str(), "click" | "press_hotkey" | "drag") || last_press_enter {
                    (Duration::from_millis(1200), Duration::from_millis(45), Duration::from_millis(130))
                } else {
                    (Duration::from_millis(240), Duration::from_millis(40), Duration::from_millis(55))
                };

                let cap_arc = capturer.clone();
                let pwin = prev_win_batch.clone();
                if let Ok(Ok((reason, jpg))) = tokio::task::spawn_blocking(move || {
                    cap_arc
                        .lock()
                        .unwrap()
                        .wait_and_capture_jpeg(&pwin, timeout, poll, settle, true, true)
                })
                .await
                {
                    println!("[PERF] smart_post_frame=({}) size={}B", reason, jpg.len());
                    post_jpg = Some(jpg);
                }
                // Update last_ext_hwnd AFTER waiting for newly opened/focused window to settle!
                let h_after = get_foreground_hwnd();
                if h_after != 0 && !ui.is_own_hwnd(h_after) {
                    last_ext_hwnd.store(h_after, Ordering::Relaxed);
                }
            }

            // Attach the fresh screenshot directly inside the SAME function-response user turn
            // (preserving strict user -> model(functionCall+thoughtSignature) -> user(functionResponse+image) order!)
            if let Some(jpg) = post_jpg {
                fn_response_parts.push(json!({
                    "inlineData": { "mimeType": "image/jpeg", "data": B64.encode(&jpg) }
                }));
            }

            self.history.push(json!({
                "role": "user",
                "parts": fn_response_parts
            }));
        }

        last_rtt
    }
}

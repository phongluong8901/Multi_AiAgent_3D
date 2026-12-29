use std::cell::RefCell;
use std::path::Path;
use std::ptr::null_mut;
use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Instant;

use serde_json::Value;
use tao::dpi::{LogicalPosition, LogicalSize, PhysicalPosition};
use tao::event::{Event, WindowEvent};
use tao::event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy};
use tao::platform::windows::{WindowBuilderExtWindows, WindowExtWindows};
use tao::window::WindowBuilder;
use tokio::sync::mpsc::UnboundedSender;
use tokio::sync::oneshot;
use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_CONTROL, VK_ESCAPE, VK_SPACE,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, GetAncestor, GetMessageW, GetWindowRect, PostThreadMessageW,
    SetWindowDisplayAffinity, SetWindowsHookExW, ShowWindow, UnhookWindowsHookEx, GA_ROOT, HHOOK,
    KBDLLHOOKSTRUCT, MSG, SW_HIDE, SW_SHOWNOACTIVATE, WDA_EXCLUDEFROMCAPTURE, WH_KEYBOARD_LL,
    WM_HOTKEY, WM_KEYDOWN, WM_QUIT,
};
use wry::{WebViewBuilder, WebViewBuilderExtWindows};

use crate::screen::{force_foreground_hwnd, get_primary_monitor_rect};
use crate::screen_overlay::{OverlayCmd, ScreenOverlayHandle};

const EMBEDDED_UI_HTML: &str = include_str!("../ui/index.html");
const HUD_LOGICAL_W: f64 = 700.0;
const HUD_INIT_H: f64 = 96.0;

#[derive(Debug, Clone)]
pub enum BrainMode {
    SmartFlash,
    SmartPro,
    Live,
}

impl BrainMode {
    pub fn from_str(s: &str) -> Self {
        match s {
            "smart_pro" => BrainMode::SmartPro,
            "live" => BrainMode::Live,
            _ => BrainMode::SmartFlash,
        }
    }

    pub fn as_id(&self) -> &'static str {
        match self {
            BrainMode::SmartFlash => "smart_flash",
            BrainMode::SmartPro => "smart_pro",
            BrainMode::Live => "live",
        }
    }
}

#[derive(Debug)]
pub enum UiAction {
    SubmitCommand(String),
    TogglePause(bool),
    ToggleResolution(usize),
    SetBrain(BrainMode),
    ClearHistory,
    CancelTask,
    ExitApp,
}

#[derive(Debug)]
pub enum UiEvent {
    EvalJs(String),
    FocusInput,
    Close,
    Resize(f64),
    DragWindow,
    PromptDecision(bool),
    SetHudHidden(bool, std::sync::mpsc::SyncSender<()>),
}

#[derive(Clone)]
pub struct UiHandle {
    proxy: EventLoopProxy<UiEvent>,
    overlay: ScreenOverlayHandle,
    hud_root_hwnd: Arc<AtomicIsize>,
    prompt_tx: Arc<Mutex<Option<oneshot::Sender<bool>>>>,
    pub auto_focus: Arc<AtomicBool>,
    pub paused: Arc<AtomicBool>,
}

impl UiHandle {
    fn eval(&self, js: String) {
        let _ = self.proxy.send_event(UiEvent::EvalJs(js));
    }

    pub fn is_own_hwnd(&self, hwnd: isize) -> bool {
        let root = self.hud_root_hwnd.load(Ordering::Relaxed);
        if hwnd == 0 || root == 0 {
            return false;
        }
        if hwnd == root {
            return true;
        }
        unsafe { (GetAncestor(hwnd as HWND, GA_ROOT) as isize) == root }
    }

    /// Returns true if physical screen coordinate (px, py) overlaps the skyDuck HUD window.
    pub fn point_hits_hud(&self, px: i32, py: i32) -> bool {
        let root = self.hud_root_hwnd.load(Ordering::Relaxed);
        if root == 0 {
            return false;
        }
        unsafe {
            let mut r: RECT = std::mem::zeroed();
            if GetWindowRect(root as HWND, &mut r) != 0 {
                return px >= r.left - 4
                    && px <= r.right + 4
                    && py >= r.top - 4
                    && py <= r.bottom + 4;
            }
        }
        false
    }

    /// Synchronously hides or shows (without activating) the HUD on its owning UI thread
    /// so clicks aimed behind the capture-excluded HUD pass straight through to the app underneath.
    pub fn set_hud_hidden_sync(&self, hidden: bool) {
        let (tx, rx) = std::sync::mpsc::sync_channel(1);
        if self.proxy.send_event(UiEvent::SetHudHidden(hidden, tx)).is_ok() {
            let _ = rx.recv_timeout(std::time::Duration::from_millis(80));
        }
    }

    pub fn set_status(&self, text: &str, color: &str) {
        let t = serde_json::to_string(text).unwrap_or_else(|_| "\"\"".into());
        let c = serde_json::to_string(color).unwrap_or_else(|_| "\"#22c55e\"".into());
        self.eval(format!("window.skyduck && window.skyduck.setStatus({}, {});", t, c));
    }

    pub fn set_busy(&self, busy: bool) {
        self.eval(format!("window.skyduck && window.skyduck.setBusy({});", busy));
    }

    pub fn set_brain_badge(&self, mode: &BrainMode) {
        let id = serde_json::to_string(mode.as_id()).unwrap_or_else(|_| "\"smart_flash\"".into());
        self.eval(format!("window.skyduck && window.skyduck.setBrain({});", id));
    }

    pub fn set_telemetry(&self, text: String) {
        let t = serde_json::to_string(&text).unwrap_or_else(|_| "\"\"".into());
        self.eval(format!("window.skyduck && window.skyduck.setTelemetry({});", t));
    }

    pub fn set_action(&self, text: String) {
        let t = serde_json::to_string(&text).unwrap_or_else(|_| "\"\"".into());
        self.eval(format!("window.skyduck && window.skyduck.pushAction({});", t));
    }

    pub fn append_reply(&self, chunk: &str, _fade_ms: u32) {
        let t = serde_json::to_string(chunk).unwrap_or_else(|_| "\"\"".into());
        self.eval(format!("window.skyduck && window.skyduck.appendReply({});", t));
    }

    pub fn show_chat_bubble(&self, text: &str, _tag: &str, _fade_ms: u32) {
        let t = serde_json::to_string(text).unwrap_or_else(|_| "\"\"".into());
        self.eval(format!("window.skyduck && window.skyduck.showNote({});", t));
    }

    pub fn show_ai_cursor(&self, px: i32, py: i32, label: &str, fade_ms: u64) {
        self.overlay.send(OverlayCmd::Cursor {
            px,
            py,
            label: label.to_string(),
            fade_ms,
        });
    }

    pub fn flash_click(&self, px: i32, py: i32, button: &str, duration_ms: u64) {
        self.overlay.send(OverlayCmd::Click {
            px,
            py,
            button: button.to_string(),
            duration_ms,
        });
    }

    pub fn flash_drag(&self, x1: i32, y1: i32, x2: i32, y2: i32, duration_ms: u64) {
        self.overlay.send(OverlayCmd::Drag { x1, y1, x2, y2, duration_ms });
    }

    pub fn flash_zoom_box(&self, x1: i32, y1: i32, x2: i32, y2: i32, duration_ms: u64) {
        self.overlay.send(OverlayCmd::Zoom { x1, y1, x2, y2, duration_ms });
    }

    pub fn add_annotation(
        &self,
        px: i32,
        py: i32,
        px2: Option<i32>,
        py2: Option<i32>,
        text: &str,
        color_name: &str,
        duration_sec: f64,
    ) {
        self.overlay.send(OverlayCmd::Annotate {
            px,
            py,
            px2,
            py2,
            text: text.to_string(),
            color_name: color_name.to_string(),
            duration_sec,
        });
    }

    pub fn clear_annotations(&self) {
        self.overlay.send(OverlayCmd::ClearAnnotations);
    }

    pub fn show_prompt_bar(&self, is_handoff: bool, message: String) -> oneshot::Receiver<bool> {
        let (tx, rx) = oneshot::channel();
        if let Ok(mut slot) = self.prompt_tx.lock() {
            if let Some(old) = slot.take() {
                let _ = old.send(false);
            }
            *slot = Some(tx);
        }
        let m = serde_json::to_string(&message).unwrap_or_else(|_| "\"\"".into());
        self.eval(format!(
            "window.skyduck && window.skyduck.showPrompt({}, {});",
            is_handoff, m
        ));
        rx
    }

    pub fn hide_prompt_bar(&self) {
        if let Ok(mut slot) = self.prompt_tx.lock() {
            if let Some(old) = slot.take() {
                let _ = old.send(false);
            }
        }
        self.eval("window.skyduck && window.skyduck.hidePrompt();".into());
    }

    pub fn focus_input(&self) {
        let _ = self.proxy.send_event(UiEvent::FocusInput);
    }

    pub fn close(&self) {
        self.overlay.send(OverlayCmd::Close);
        let _ = self.proxy.send_event(UiEvent::Close);
    }
}

// ============================================================================
// Global Hotkey Thread (Ctrl+Alt+Space focus chat, Esc cancel, Esc x2 exit)
// ============================================================================
thread_local! {
    static LAST_ESC: RefCell<Option<Instant>> = const { RefCell::new(None) };
}
static HOOK_ACTION_TX: Mutex<Option<UnboundedSender<UiAction>>> = Mutex::new(None);
static HOOK_PROXY: Mutex<Option<EventLoopProxy<UiEvent>>> = Mutex::new(None);
static HOOK_THREAD_ID: AtomicIsize = AtomicIsize::new(0);

unsafe extern "system" fn ll_kb_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && wparam as u32 == WM_KEYDOWN {
        let kb = &*(lparam as *const KBDLLHOOKSTRUCT);
        if kb.vkCode == VK_ESCAPE as u32 {
            let now = Instant::now();
            let is_double = LAST_ESC.with(|c| {
                let mut prev = c.borrow_mut();
                let dbl = prev.map(|t| now.duration_since(t).as_millis() <= 500).unwrap_or(false);
                *prev = Some(now);
                dbl
            });
            if let Ok(g) = HOOK_ACTION_TX.lock() {
                if let Some(tx) = g.as_ref() {
                    if is_double {
                        let _ = tx.send(UiAction::ExitApp);
                        if let Ok(pg) = HOOK_PROXY.lock() {
                            if let Some(p) = pg.as_ref() {
                                let _ = p.send_event(UiEvent::Close);
                            }
                        }
                    } else {
                        let _ = tx.send(UiAction::CancelTask);
                    }
                }
            }
        }
    }
    CallNextHookEx(null_mut(), code, wparam, lparam)
}

fn spawn_hotkey_thread(action_tx: UnboundedSender<UiAction>, proxy: EventLoopProxy<UiEvent>) {
    if let Ok(mut g) = HOOK_ACTION_TX.lock() {
        *g = Some(action_tx);
    }
    if let Ok(mut g) = HOOK_PROXY.lock() {
        *g = Some(proxy.clone());
    }
    std::thread::Builder::new()
        .name("skyduck_hotkeys".into())
        .spawn(move || unsafe {
            let tid = windows_sys::Win32::System::Threading::GetCurrentThreadId();
            HOOK_THREAD_ID.store(tid as isize, Ordering::Relaxed);
            let _ = RegisterHotKey(null_mut(), 1, MOD_CONTROL | MOD_ALT, VK_SPACE as u32);
            let hook: HHOOK = SetWindowsHookExW(WH_KEYBOARD_LL, Some(ll_kb_proc), null_mut(), 0);

            let mut msg: MSG = std::mem::zeroed();
            while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
                if msg.message == WM_HOTKEY && msg.wParam == 1 {
                    let _ = proxy.send_event(UiEvent::FocusInput);
                }
            }
            if !hook.is_null() {
                UnhookWindowsHookEx(hook);
            }
            UnregisterHotKey(null_mut(), 1);
        })
        .ok();
}

fn load_ui_html() -> String {
    // Hot-editable in dev mode; embedded in release binary!
    for candidate in ["rust/ui/index.html", "ui/index.html"] {
        if Path::new(candidate).is_file() {
            if let Ok(s) = std::fs::read_to_string(candidate) {
                return s;
            }
        }
    }
    EMBEDDED_UI_HTML.to_string()
}

pub fn run_webview_ui<F>(action_tx: UnboundedSender<UiAction>, on_ready: F)
where
    F: FnOnce(UiHandle),
{
    let event_loop = EventLoopBuilder::<UiEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    let overlay = ScreenOverlayHandle::spawn();
    let hud_root_hwnd = Arc::new(AtomicIsize::new(0));
    let prompt_tx: Arc<Mutex<Option<oneshot::Sender<bool>>>> = Arc::new(Mutex::new(None));
    let auto_focus = Arc::new(AtomicBool::new(true));
    let paused = Arc::new(AtomicBool::new(false));

    let mon = get_primary_monitor_rect();
    let init_x = mon.left + (mon.width - HUD_LOGICAL_W as i32) / 2;
    let init_y = mon.top + mon.height - HUD_INIT_H as i32 - 48;

    let window = WindowBuilder::new()
        .with_title("skyDuck")
        .with_decorations(false)
        .with_undecorated_shadow(false)
        .with_transparent(true)
        .with_always_on_top(true)
        .with_resizable(false)
        .with_inner_size(LogicalSize::new(HUD_LOGICAL_W, HUD_INIT_H))
        .with_position(LogicalPosition::new(init_x as f64, init_y as f64))
        .build(&event_loop)
        .expect("Failed to create Skydive WebView window");

    let hwnd_val = window.hwnd();
    hud_root_hwnd.store(hwnd_val, Ordering::Relaxed);
    unsafe {
        let _ = SetWindowDisplayAffinity(hwnd_val as HWND, WDA_EXCLUDEFROMCAPTURE);
    }

    let ipc_action_tx = action_tx.clone();
    let ipc_proxy = proxy.clone();
    let ipc_af = auto_focus.clone();
    let ipc_paused = paused.clone();

    let html = load_ui_html();
    let webview = WebViewBuilder::new()
        .with_transparent(true)
        // Override wry 0.50's default `--enable-features=RemoveRedirectionBitmap`, which causes
        // a solid white background on transparent WebView2 windows on Windows 10/11.
        .with_additional_browser_args("--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection")
        .with_html(html)
        .with_ipc_handler(move |req| {
            let body = req.body();
            let Ok(v) = serde_json::from_str::<Value>(body) else { return };
            let kind = v.get("type").and_then(|s| s.as_str()).unwrap_or("");
            match kind {
                "submit" => {
                    if let Some(txt) = v.get("text").and_then(|s| s.as_str()) {
                        let _ = ipc_action_tx.send(UiAction::SubmitCommand(txt.to_string()));
                    }
                }
                "drag" => {
                    let _ = ipc_proxy.send_event(UiEvent::DragWindow);
                }
                "resize" => {
                    if let Some(h) = v.get("height").and_then(|x| x.as_f64()) {
                        let _ = ipc_proxy.send_event(UiEvent::Resize(h.clamp(84.0, 440.0)));
                    }
                }
                "cancel" => {
                    let _ = ipc_action_tx.send(UiAction::CancelTask);
                }
                "set_brain" => {
                    if let Some(m) = v.get("mode").and_then(|s| s.as_str()) {
                        let _ = ipc_action_tx.send(UiAction::SetBrain(BrainMode::from_str(m)));
                    }
                }
                "clear_history" => {
                    let _ = ipc_action_tx.send(UiAction::ClearHistory);
                }
                "toggle_focus" => {
                    let en = v.get("enabled").and_then(|b| b.as_bool()).unwrap_or(true);
                    ipc_af.store(en, Ordering::Relaxed);
                }
                "toggle_res" => {
                    let w = v.get("width").and_then(|n| n.as_u64()).unwrap_or(1280) as usize;
                    let _ = ipc_action_tx.send(UiAction::ToggleResolution(w));
                }
                "toggle_pause" => {
                    let p = v.get("paused").and_then(|b| b.as_bool()).unwrap_or(false);
                    ipc_paused.store(p, Ordering::Relaxed);
                    let _ = ipc_action_tx.send(UiAction::TogglePause(p));
                }
                "prompt_decision" => {
                    let ok = v.get("approved").and_then(|b| b.as_bool()).unwrap_or(false);
                    let _ = ipc_proxy.send_event(UiEvent::PromptDecision(ok));
                }
                "exit" => {
                    let _ = ipc_action_tx.send(UiAction::ExitApp);
                    let _ = ipc_proxy.send_event(UiEvent::Close);
                }
                _ => {}
            }
        })
        .build(&window)
        .expect("Failed to initialize Edge WebView2 (ensure WebView2Loader.dll is next to exe)");

    let handle = UiHandle {
        proxy: proxy.clone(),
        overlay: overlay.clone(),
        hud_root_hwnd: hud_root_hwnd.clone(),
        prompt_tx: prompt_tx.clone(),
        auto_focus,
        paused,
    };

    spawn_hotkey_thread(action_tx.clone(), proxy.clone());
    on_ready(handle);

    let mut cur_h = HUD_INIT_H;

    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        match event {
            Event::UserEvent(ue) => match ue {
                UiEvent::EvalJs(js) => {
                    let _ = webview.evaluate_script(&js);
                }
                UiEvent::FocusInput => {
                    force_foreground_hwnd(hwnd_val);
                    window.set_focus();
                    let _ = webview.evaluate_script("window.skyduck && window.skyduck.focusInput();");
                }
                UiEvent::DragWindow => {
                    let _ = window.drag_window();
                }
                UiEvent::Resize(new_h) => {
                    if (new_h - cur_h).abs() > 1.0 {
                        let sf = window.scale_factor();
                        let delta_phys = ((new_h - cur_h) * sf).round() as i32;
                        if let Ok(pos) = window.outer_position() {
                            let new_y = (pos.y - delta_phys).max(mon.top + 8);
                            window.set_inner_size(LogicalSize::new(HUD_LOGICAL_W, new_h));
                            window.set_outer_position(PhysicalPosition::new(pos.x, new_y));
                        } else {
                            window.set_inner_size(LogicalSize::new(HUD_LOGICAL_W, new_h));
                        }
                        cur_h = new_h;
                    }
                }
                UiEvent::PromptDecision(ok) => {
                    if let Ok(mut slot) = prompt_tx.lock() {
                        if let Some(tx) = slot.take() {
                            let _ = tx.send(ok);
                        }
                    }
                }
                UiEvent::SetHudHidden(hidden, done) => {
                    unsafe {
                        ShowWindow(
                            hwnd_val as HWND,
                            if hidden { SW_HIDE } else { SW_SHOWNOACTIVATE },
                        );
                    }
                    let _ = done.send(());
                }
                UiEvent::Close => {
                    overlay.send(OverlayCmd::Close);
                    let tid = HOOK_THREAD_ID.load(Ordering::Relaxed);
                    if tid != 0 {
                        unsafe { PostThreadMessageW(tid as u32, WM_QUIT, 0, 0); }
                    }
                    *control_flow = ControlFlow::Exit;
                }
            },
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => {
                let _ = action_tx.send(UiAction::ExitApp);
                overlay.send(OverlayCmd::Close);
                *control_flow = ControlFlow::Exit;
            }
            _ => {}
        }
    });
}

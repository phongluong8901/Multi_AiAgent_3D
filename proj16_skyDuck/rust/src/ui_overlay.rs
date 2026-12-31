use std::cell::RefCell;
use std::path::Path;
use std::ptr::null_mut;
use std::sync::atomic::{AtomicBool, AtomicIsize, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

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
    CallNextHookEx, GetAncestor, GetMessageW, GetWindowRect, IsWindowVisible, PostThreadMessageW,
    SetWindowDisplayAffinity, SetWindowsHookExW, ShowWindow, UnhookWindowsHookEx, GA_ROOT, HHOOK,
    KBDLLHOOKSTRUCT, MSG, MSLLHOOKSTRUCT, SW_HIDE, SW_SHOWNOACTIVATE, WDA_EXCLUDEFROMCAPTURE,
    WH_KEYBOARD_LL, WH_MOUSE_LL, WM_HOTKEY, WM_KEYDOWN, WM_LBUTTONDOWN, WM_MBUTTONDOWN,
    WM_MOUSEHWHEEL, WM_MOUSEWHEEL, WM_QUIT, WM_RBUTTONDOWN, WM_SYSKEYDOWN, WM_XBUTTONDOWN,
};
use wry::{WebViewBuilder, WebViewBuilderExtWindows};

use crate::app_log::{dump_text, log};
use crate::os_control::clipboard_set_text;
use crate::screen::{force_foreground_hwnd, get_primary_monitor_rect, MonitorRect};
use crate::screen_overlay::{OverlayCmd, ScreenOverlayHandle};

const EMBEDDED_PILL_HTML: &str = include_str!("../ui/index.html");
const EMBEDDED_DIALOG_HTML: &str = include_str!("../ui/dialog.html");
const WEBVIEW_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";

const PILL_W: f64 = 644.0;
const PILL_H: f64 = 78.0;
const COMPANION_H: f64 = 80.0;
const DIALOG_INIT_W: f64 = 420.0;
const DIALOG_INIT_H: f64 = 200.0;

#[derive(Debug, Clone)]
pub enum BrainMode {
    Auto,
    SmartFlash,
    SmartPro,
    Live,
}

impl BrainMode {
    pub fn from_str(s: &str) -> Self {
        match s {
            "auto" => BrainMode::Auto,
            "smart_pro" => BrainMode::SmartPro,
            "live" => BrainMode::Live,
            _ => BrainMode::SmartFlash,
        }
    }

    pub fn as_id(&self) -> &'static str {
        match self {
            BrainMode::Auto => "auto",
            BrainMode::SmartFlash => "smart_flash",
            BrainMode::SmartPro => "smart_pro",
            BrainMode::Live => "live",
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            BrainMode::Auto => "Auto",
            BrainMode::SmartFlash => "Flash",
            BrainMode::SmartPro => "Pro",
            BrainMode::Live => "Live",
        }
    }
}

#[derive(Debug)]
pub enum UiAction {
    SubmitCommand(String, crate::task::Mode),
    TogglePause(bool),
    ToggleResolution(usize),
    SetBrain(BrainMode),
    ClearHistory,
    CancelTask,
    ExitApp,
}

#[derive(Debug)]
pub enum UiEvent {
    EvalPill(String),
    EvalDialog(String, bool), // (js, ensure_visible)
    FocusInput,
    PillDrag,
    PillCenterTop,
    Companion(bool),
    DialogDrag,
    DialogFlipSide,
    DialogToggle,
    DialogSetVisible(bool),
    DialogResize(f64, f64),
    DialogDodgePoint(i32, i32),
    DialogSetPos(i32, i32),
    PromptDecision(bool),
    Interrupt,
    SetOverlapHidden(bool, std::sync::mpsc::SyncSender<()>),
    Close,
}

#[derive(Clone)]
pub struct UiHandle {
    proxy: EventLoopProxy<UiEvent>,
    overlay: ScreenOverlayHandle,
    pill_hwnd: Arc<AtomicIsize>,
    dialog_hwnd: Arc<AtomicIsize>,
    prompt_tx: Arc<Mutex<Option<oneshot::Sender<bool>>>>,
    pub auto_focus: Arc<AtomicBool>,
    pub auto_dodge: Arc<AtomicBool>,
    pub paused: Arc<AtomicBool>,
    pub live_stop: Arc<AtomicBool>,
    pub acting: Arc<AtomicBool>,
}

// Only the round companion below the command bar receives mouse events.
// The rest of this extra row must stay available to the desktop.
fn shape_companion(window: &tao::window::Window, visible: bool) {
    use windows_sys::Win32::Graphics::Gdi::{
        CombineRgn, CreateEllipticRgn, CreateRectRgn, DeleteObject, SetWindowRgn, RGN_OR,
    };
    let hwnd = window.hwnd() as HWND;
    let height = if visible {
        PILL_H + COMPANION_H
    } else {
        PILL_H
    };
    window.set_inner_size(LogicalSize::new(PILL_W, height));
    unsafe {
        if !visible {
            SetWindowRgn(hwnd, std::ptr::null_mut(), 1);
            return;
        }
        let scale = window.scale_factor();
        let px = |v: f64| (v * scale).round() as i32;
        let bar = CreateRectRgn(0, 0, px(PILL_W), px(PILL_H));
        let head = CreateEllipticRgn(
            px((PILL_W - COMPANION_H) / 2.0),
            px(PILL_H),
            px((PILL_W + COMPANION_H) / 2.0),
            px(height),
        );
        // Windows owns the combined region only after SetWindowRgn succeeds.
        if !bar.is_null()
            && (head.is_null()
                || CombineRgn(bar, bar, head, RGN_OR) == 0
                || SetWindowRgn(hwnd, bar, 1) == 0)
        {
            DeleteObject(bar);
        }
        if !head.is_null() {
            DeleteObject(head);
        }
    }
}

fn hwnd_contains_point(hwnd: isize, px: i32, py: i32, pad: i32) -> bool {
    if hwnd == 0 {
        return false;
    }
    unsafe {
        if IsWindowVisible(hwnd as HWND) == 0 {
            return false;
        }
        let mut r: RECT = std::mem::zeroed();
        if GetWindowRect(hwnd as HWND, &mut r) != 0 {
            if px < r.left - pad || px > r.right + pad || py < r.top - pad || py > r.bottom + pad {
                return false;
            }
            // Respect the same cutout when deciding if a desktop action hits us.
            use windows_sys::Win32::Graphics::Gdi::{
                CreateRectRgn, DeleteObject, GetWindowRgn, PtInRegion, COMPLEXREGION,
            };
            if pad == 4 {
                let region = CreateRectRgn(0, 0, 0, 0);
                if !region.is_null() {
                    let hit = GetWindowRgn(hwnd as HWND, region) != COMPLEXREGION
                        || PtInRegion(region, px - r.left, py - r.top) != 0;
                    DeleteObject(region);
                    return hit;
                }
            }
            return true;
        }
    }
    false
}

impl UiHandle {
    fn eval_pill(&self, js: String) {
        let _ = self.proxy.send_event(UiEvent::EvalPill(js));
    }

    fn eval_dialog(&self, js: String, ensure_visible: bool) {
        let _ = self
            .proxy
            .send_event(UiEvent::EvalDialog(js, ensure_visible));
    }

    pub fn is_own_hwnd(&self, hwnd: isize) -> bool {
        if hwnd == 0 {
            return false;
        }
        let pill = self.pill_hwnd.load(Ordering::Relaxed);
        let dlg = self.dialog_hwnd.load(Ordering::Relaxed);
        if (pill != 0 && hwnd == pill) || (dlg != 0 && hwnd == dlg) {
            return true;
        }
        let root = unsafe { GetAncestor(hwnd as HWND, GA_ROOT) as isize };
        (pill != 0 && root == pill) || (dlg != 0 && root == dlg)
    }

    pub fn point_hits_hud(&self, px: i32, py: i32) -> bool {
        hwnd_contains_point(self.pill_hwnd.load(Ordering::Relaxed), px, py, 4)
            || hwnd_contains_point(self.dialog_hwnd.load(Ordering::Relaxed), px, py, 4)
    }

    /// Smoothly glides ONLY the floating Dialog (Left <-> Right) to stay clear of `(px, py)`.
    /// The Top-Center command pill stays rock-steady where the user expects it.
    pub fn dodge_point_if_needed(&self, px: i32, py: i32) -> bool {
        if !self.auto_dodge.load(Ordering::Relaxed) {
            return false;
        }
        let dlg = self.dialog_hwnd.load(Ordering::Relaxed);
        if dlg == 0 || unsafe { IsWindowVisible(dlg as HWND) == 0 } {
            return false;
        }

        let mut need_dodge = hwnd_contains_point(dlg, px, py, 84);
        if !need_dodge {
            let mon = get_primary_monitor_rect();
            let mid_x = mon.left + mon.width / 2;
            unsafe {
                let mut r: RECT = std::mem::zeroed();
                if GetWindowRect(dlg as HWND, &mut r) != 0 {
                    let dlg_cx = (r.left + r.right) / 2;
                    let dlg_on_right = dlg_cx >= mid_x;
                    let target_on_right = px >= mid_x + 30;
                    let target_on_left = px <= mid_x - 30;
                    if (dlg_on_right && target_on_right) || (!dlg_on_right && target_on_left) {
                        need_dodge = true;
                    }
                }
            }
        }
        if need_dodge {
            let _ = self.proxy.send_event(UiEvent::DialogDodgePoint(px, py));
            return true;
        }
        false
    }

    /// Temporarily hides visible HUD windows during a click when a point lands directly behind
    /// the fixed Top-Center pill (e.g. a browser tab) or a pinned Dialog, then restores without activating.
    pub fn set_hud_hidden_sync(&self, hidden: bool) {
        let (tx, rx) = std::sync::mpsc::sync_channel(1);
        if self
            .proxy
            .send_event(UiEvent::SetOverlapHidden(hidden, tx))
            .is_ok()
        {
            let _ = rx.recv_timeout(Duration::from_millis(80));
        }
    }

    pub fn set_status(&self, text: &str, color: &str) {
        let t = serde_json::to_string(text).unwrap_or_else(|_| "\"\"".into());
        let c = serde_json::to_string(color).unwrap_or_else(|_| "\"#22c55e\"".into());
        self.eval_pill(format!(
            "window.skyduckPill && window.skyduckPill.setStatus({}, {});",
            t, c
        ));
        self.eval_dialog(
            format!(
                "window.skyduckDialog && window.skyduckDialog.setStatus({}, {});",
                t, c
            ),
            false,
        );
    }

    pub fn sync_pause(&self, paused: bool) {
        self.paused.store(paused, Ordering::Release);
        self.eval_pill(format!("window.skyduckPill?.setPaused({paused});"));
    }

    pub fn set_busy(&self, busy: bool) {
        self.eval_pill(format!(
            "window.skyduckPill && window.skyduckPill.setBusy({});",
            busy
        ));
        self.eval_dialog(
            format!(
                "window.skyduckDialog && window.skyduckDialog.setBusy({});",
                busy
            ),
            false,
        );
    }

    pub fn set_brain_badge(&self, mode: &BrainMode) {
        let id = serde_json::to_string(mode.as_id()).unwrap_or_else(|_| "\"smart_flash\"".into());
        let lbl = serde_json::to_string(mode.label()).unwrap_or_else(|_| "\"Flash\"".into());
        self.eval_pill(format!(
            "window.skyduckPill && window.skyduckPill.setBrain({});",
            id
        ));
        self.eval_dialog(
            format!(
                "window.skyduckDialog && window.skyduckDialog.setBrainLabel({});",
                lbl
            ),
            false,
        );
    }

    pub fn set_telemetry(&self, text: String) {
        let t = serde_json::to_string(&text).unwrap_or_else(|_| "\"\"".into());
        self.eval_pill(format!(
            "window.skyduckPill && window.skyduckPill.setTelemetry({});",
            t
        ));
    }

    pub fn plan(&self, progress: Value) {
        self.eval_pill(format!("window.skyduckPill?.plan({progress});"));
        self.eval_dialog(format!("window.skyduckDialog?.plan({progress});"), false);
    }

    pub fn set_action(&self, text: String) {
        let t = serde_json::to_string(&text).unwrap_or_else(|_| "\"\"".into());
        self.eval_dialog(format!("window.skyduckDialog?.pushAction({t});"), false);
    }

    pub fn append_reply(&self, chunk: &str, _fade_ms: u32) {
        self.eval_pill("window.skyduckReact?.('talk');".into());
        let t = serde_json::to_string(chunk).unwrap_or_else(|_| "\"\"".into());
        self.eval_dialog(
            format!(
                "window.skyduckDialog && window.skyduckDialog.appendReply({});",
                t
            ),
            true,
        );
    }

    pub fn show_chat_bubble(&self, text: &str, _tag: &str, _fade_ms: u32) {
        let t = serde_json::to_string(text).unwrap_or_else(|_| "\"\"".into());
        self.eval_dialog(
            format!(
                "window.skyduckDialog && window.skyduckDialog.showNote({},{});",
                t,
                serde_json::json!(_tag)
            ),
            true,
        );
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
        self.overlay.send(OverlayCmd::Drag {
            x1,
            y1,
            x2,
            y2,
            duration_ms,
        });
    }

    pub fn flash_zoom_box(&self, x1: i32, y1: i32, x2: i32, y2: i32, duration_ms: u64) {
        self.overlay.send(OverlayCmd::Zoom {
            x1,
            y1,
            x2,
            y2,
            duration_ms,
        });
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
        self.eval_pill("window.skyduckReact?.('waiting');".into());
        let (tx, rx) = oneshot::channel();
        if let Ok(mut slot) = self.prompt_tx.lock() {
            if let Some(old) = slot.take() {
                let _ = old.send(false);
            }
            *slot = Some(tx);
        }
        let m = serde_json::to_string(&message).unwrap_or_else(|_| "\"\"".into());
        self.eval_dialog(
            format!(
                "window.skyduckDialog && window.skyduckDialog.showPrompt({}, {});",
                is_handoff, m
            ),
            true,
        );
        rx
    }

    pub fn hide_prompt_bar(&self) {
        self.eval_pill("window.skyduckReact?.('');".into());
        if let Ok(mut slot) = self.prompt_tx.lock() {
            if let Some(old) = slot.take() {
                let _ = old.send(false);
            }
        }
        self.eval_dialog(
            "window.skyduckDialog && window.skyduckDialog.hidePrompt();".into(),
            false,
        );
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
// Global Hotkey Thread (Ctrl+Alt+Space focus top pill, Esc cancel, Esc x2 exit)
// ============================================================================
thread_local! {
    static CONTROL:RefCell<Option<UiHandle>>=const {RefCell::new(None)};
    static LAST_ESC: RefCell<Option<Instant>> = const { RefCell::new(None) };
}
static HOOK_ACTION_TX: Mutex<Option<UnboundedSender<UiAction>>> = Mutex::new(None);
static HOOK_PROXY: Mutex<Option<EventLoopProxy<UiEvent>>> = Mutex::new(None);
static HOOK_THREAD_ID: AtomicIsize = AtomicIsize::new(0);

// Both low-level callbacks execute on the hotkey thread. Never retain user
// input or suppress its delivery to the application.
fn yield_to_operator(point: Option<(i32, i32)>) {
    CONTROL.with(|slot| {
        let current = slot.borrow();
        let Some(ui) = current.as_ref() else { return };
        if !ui.acting.load(Ordering::Acquire) || ui.paused.load(Ordering::Acquire) {
            return;
        }
        if ui
            .prompt_tx
            .try_lock()
            .map_or(true, |prompt| prompt.is_some())
        {
            return;
        }
        let on_overlay = match point {
            Some((x, y)) => ui.point_hits_hud(x, y),
            None => ui.is_own_hwnd(crate::screen::get_foreground_hwnd()),
        };
        if on_overlay {
            return;
        }
        if let Ok(tx) = HOOK_ACTION_TX.try_lock() {
            if let Some(tx) = tx.as_ref() {
                if !ui.paused.swap(true, Ordering::AcqRel) {
                    let _ = tx.send(UiAction::TogglePause(true));
                }
            }
        }
    });
}
fn is_operator_click(message: u32, flags: u32) -> bool {
    const LLMHF_INJECTED: u32 = 1;
    flags & LLMHF_INJECTED == 0
        && matches!(
            message,
            WM_LBUTTONDOWN
                | WM_RBUTTONDOWN
                | WM_MBUTTONDOWN
                | WM_XBUTTONDOWN
                | WM_MOUSEWHEEL
                | WM_MOUSEHWHEEL
        )
}
unsafe extern "system" fn on_pointer(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && is_operator_click(wparam as u32, 0) {
        let event = &*(lparam as *const MSLLHOOKSTRUCT);
        if is_operator_click(wparam as u32, event.flags) {
            yield_to_operator(Some((event.pt.x, event.pt.y)));
        }
    }
    CallNextHookEx(null_mut(), code, wparam, lparam)
}

#[test]
fn takeover_ignores_injected_clicks_and_motion() {
    assert!(is_operator_click(WM_LBUTTONDOWN, 0));
    assert!(is_operator_click(WM_MOUSEWHEEL, 0));
    assert!(!is_operator_click(WM_LBUTTONDOWN, 1));
    assert!(!is_operator_click(
        windows_sys::Win32::UI::WindowsAndMessaging::WM_MOUSEMOVE,
        0
    ));
}

const LLKHF_INJECTED: u32 = 0x10;
fn operator_key(message: u32, flags: u32, vk: u32) -> bool {
    matches!(message, WM_KEYDOWN | WM_SYSKEYDOWN)
        && flags & LLKHF_INJECTED == 0
        && vk != VK_ESCAPE as u32
}
#[test]
fn tab_switch_yields_but_synthetic_input_does_not() {
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::VK_TAB;
    for msg in [WM_KEYDOWN, WM_SYSKEYDOWN] {
        assert!(operator_key(msg, 0, VK_TAB as u32));
        assert!(!operator_key(msg, LLKHF_INJECTED, VK_TAB as u32));
        assert!(!operator_key(msg, 0, VK_ESCAPE as u32));
    }
    assert!(is_operator_click(WM_XBUTTONDOWN, 0));
}
unsafe extern "system" fn ll_kb_proc(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 && matches!(wparam as u32, WM_KEYDOWN | WM_SYSKEYDOWN) {
        let kb = &*(lparam as *const KBDLLHOOKSTRUCT);
        // Never touch synthetic/injected keys (e.g. UniKey / EVKey SendInput!)
        if operator_key(wparam as u32, kb.flags, kb.vkCode) {
            yield_to_operator(None);
        }
        if wparam as u32 == WM_KEYDOWN
            && (kb.flags & LLKHF_INJECTED) == 0
            && kb.vkCode == VK_ESCAPE as u32
        {
            let now = Instant::now();
            let is_double = LAST_ESC.with(|c| {
                let mut prev = c.borrow_mut();
                let dbl = prev
                    .map(|t| now.duration_since(t).as_millis() <= 500)
                    .unwrap_or(false);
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
                        if let Ok(p) = HOOK_PROXY.lock() {
                            if let Some(proxy) = p.as_ref() {
                                let _ = proxy.send_event(UiEvent::Interrupt);
                            }
                        }
                        let _ = tx.send(UiAction::CancelTask);
                    }
                }
            }
        }
    }
    CallNextHookEx(null_mut(), code, wparam, lparam)
}

fn spawn_hotkey_thread(
    action_tx: UnboundedSender<UiAction>,
    proxy: EventLoopProxy<UiEvent>,
    handle: UiHandle,
) {
    if let Ok(mut g) = HOOK_ACTION_TX.lock() {
        *g = Some(action_tx);
    }
    if let Ok(mut g) = HOOK_PROXY.lock() {
        *g = Some(proxy.clone());
    }
    std::thread::Builder::new()
        .name("skyduck_hotkeys".into())
        .spawn(move || unsafe {
            CONTROL.with(|slot| slot.replace(Some(handle)));
            let tid = windows_sys::Win32::System::Threading::GetCurrentThreadId();
            HOOK_THREAD_ID.store(tid as isize, Ordering::Relaxed);
            let _ = RegisterHotKey(null_mut(), 1, MOD_CONTROL | MOD_ALT, VK_SPACE as u32);
            let hook: HHOOK = SetWindowsHookExW(WH_KEYBOARD_LL, Some(ll_kb_proc), null_mut(), 0);

            let mouse = SetWindowsHookExW(WH_MOUSE_LL, Some(on_pointer), null_mut(), 0);
            if mouse.is_null() || hook.is_null() {
                log("[WARN] Một số thao tác nhường quyền không khả dụng");
            }
            let mut msg: MSG = std::mem::zeroed();
            while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
                if msg.message == WM_HOTKEY && msg.wParam == 1 {
                    let _ = proxy.send_event(UiEvent::FocusInput);
                }
            }
            if !hook.is_null() {
                UnhookWindowsHookEx(hook);
            }
            if !mouse.is_null() {
                UnhookWindowsHookEx(mouse);
            }
            UnregisterHotKey(null_mut(), 1);
        })
        .ok();
}

fn load_html_or_embedded(candidates: &[&str], embedded: &str) -> String {
    for c in candidates {
        if Path::new(c).is_file() {
            if let Ok(s) = std::fs::read_to_string(c) {
                return s;
            }
        }
    }
    embedded.to_string()
}

fn start_dialog_glide(
    proxy: EventLoopProxy<UiEvent>,
    anim_gen: Arc<AtomicU64>,
    from_x: i32,
    from_y: i32,
    to_x: i32,
    to_y: i32,
) {
    if (from_x - to_x).abs() <= 4 && (from_y - to_y).abs() <= 4 {
        let _ = proxy.send_event(UiEvent::DialogSetPos(to_x, to_y));
        return;
    }
    let my_gen = anim_gen.fetch_add(1, Ordering::Relaxed) + 1;
    std::thread::spawn(move || {
        let steps = 12;
        for i in 1..=steps {
            if anim_gen.load(Ordering::Relaxed) != my_gen {
                return;
            }
            let t = i as f64 / steps as f64;
            let ease = 1.0 - (1.0 - t).powi(3);
            let cx = (from_x as f64 + (to_x - from_x) as f64 * ease).round() as i32;
            let cy = (from_y as f64 + (to_y - from_y) as f64 * ease).round() as i32;
            if proxy.send_event(UiEvent::DialogSetPos(cx, cy)).is_err() {
                return;
            }
            if i < steps {
                std::thread::sleep(Duration::from_millis(14));
            }
        }
    });
}

/// 4 side-docked corners for the dynamic Dialog (stays cleanly on Left or Right edge, below the Top-Center pill).
fn dialog_anchors(mon: MonitorRect, dlg_w: i32, dlg_h: i32) -> [(i32, i32); 4] {
    let left_x = mon.left + 16;
    let right_x = (mon.left + mon.width - dlg_w - 16).max(mon.left + 8);
    let top_y = mon.top + 96; // Clear of the Top-Center command pill
    let bot_y = (mon.top + mon.height - dlg_h - 52).max(top_y);
    [
        (right_x, top_y), // 0: Top-Right (default)
        (left_x, top_y),  // 1: Top-Left
        (right_x, bot_y), // 2: Bottom-Right
        (left_x, bot_y),  // 3: Bottom-Left
    ]
}

fn pick_best_dialog_pos(
    mon: MonitorRect,
    dlg_w: i32,
    dlg_h: i32,
    cur_x: i32,
    cur_y: i32,
    target_px: i32,
    target_py: i32,
) -> (i32, i32) {
    let candidates = dialog_anchors(mon, dlg_w, dlg_h);
    let mid_x = mon.left + mon.width / 2;
    let target_is_right = target_px >= mid_x;
    let mut best = if target_is_right {
        candidates[1]
    } else {
        candidates[0]
    };
    let mut best_score = f64::NEG_INFINITY;
    for &(ax, ay) in &candidates {
        let rx0 = ax - 56;
        let ry0 = ay - 56;
        let rx1 = ax + dlg_w + 56;
        let ry1 = ay + dlg_h + 56;
        let overlaps = target_px >= rx0 && target_px <= rx1 && target_py >= ry0 && target_py <= ry1;
        let anchor_is_right = (ax + dlg_w / 2) >= mid_x;
        let opposite_bonus = if anchor_is_right != target_is_right {
            2600.0
        } else {
            0.0
        };
        let cx = ax as f64 + dlg_w as f64 * 0.5;
        let cy = ay as f64 + dlg_h as f64 * 0.5;
        let dist_target =
            ((cx - target_px as f64).powi(2) + (cy - target_py as f64).powi(2)).sqrt();
        let dist_move = ((ax - cur_x) as f64).hypot((ay - cur_y) as f64);
        let score =
            (if overlaps { -100_000.0 } else { 0.0 }) + opposite_bonus + dist_target.min(900.0)
                - dist_move * 0.08;
        if score > best_score {
            best_score = score;
            best = (ax, ay);
        }
    }
    best
}

pub fn run_webview_ui<F>(action_tx: UnboundedSender<UiAction>, on_ready: F)
where
    F: FnOnce(UiHandle),
{
    let event_loop = EventLoopBuilder::<UiEvent>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    let overlay = ScreenOverlayHandle::spawn();
    let pill_hwnd = Arc::new(AtomicIsize::new(0));
    let dialog_hwnd = Arc::new(AtomicIsize::new(0));
    let prompt_tx: Arc<Mutex<Option<oneshot::Sender<bool>>>> = Arc::new(Mutex::new(None));
    let auto_focus = Arc::new(AtomicBool::new(true));
    let auto_dodge = Arc::new(AtomicBool::new(true));
    let paused = Arc::new(AtomicBool::new(false));
    let anim_gen = Arc::new(AtomicU64::new(0));

    let mon = get_primary_monitor_rect();

    // 1) Fixed Top-Center Command Pill Window
    let pill_x = mon.left + (mon.width - PILL_W as i32) / 2;
    let pill_y = mon.top + 10;
    let pill_window = WindowBuilder::new()
        .with_title("skyDuck")
        .with_decorations(false)
        .with_undecorated_shadow(false)
        .with_transparent(true)
        .with_always_on_top(true)
        .with_resizable(false)
        .with_inner_size(LogicalSize::new(PILL_W, PILL_H))
        .with_position(LogicalPosition::new(pill_x as f64, pill_y as f64))
        .build(&event_loop)
        .expect("Failed to create skyDuck Top-Center Pill window");

    let pill_hwnd_val = pill_window.hwnd();
    pill_hwnd.store(pill_hwnd_val, Ordering::Relaxed);
    unsafe {
        let _ = SetWindowDisplayAffinity(pill_hwnd_val as HWND, WDA_EXCLUDEFROMCAPTURE);
    }

    // 2) Dynamic Left/Right Floating Dialog Window (starts hidden until first command or toggled)
    let dlg_x = (mon.left + mon.width - DIALOG_INIT_W as i32 - 16).max(mon.left + 8);
    let dlg_y = mon.top + 96;
    let dialog_window = WindowBuilder::new()
        .with_title("skyDuck Activity")
        .with_decorations(false)
        .with_undecorated_shadow(false)
        .with_transparent(true)
        .with_always_on_top(true)
        .with_resizable(false)
        .with_visible(false)
        .with_skip_taskbar(true)
        .with_inner_size(LogicalSize::new(DIALOG_INIT_W, DIALOG_INIT_H))
        .with_position(LogicalPosition::new(dlg_x as f64, dlg_y as f64))
        .build(&event_loop)
        .expect("Failed to create skyDuck Dynamic Dialog window");

    let dialog_hwnd_val = dialog_window.hwnd();
    dialog_hwnd.store(dialog_hwnd_val, Ordering::Relaxed);
    unsafe {
        let _ = SetWindowDisplayAffinity(dialog_hwnd_val as HWND, WDA_EXCLUDEFROMCAPTURE);
    }

    // Pill IPC
    let p_action_tx = action_tx.clone();
    let p_proxy = proxy.clone();
    let p_af = auto_focus.clone();
    let p_paused = paused.clone();
    let pill_html =
        load_html_or_embedded(&["rust/ui/index.html", "ui/index.html"], EMBEDDED_PILL_HTML);
    let has_companion = pill_html.contains("id=\"duckSupport\"");
    let pill_webview = WebViewBuilder::new()
        .with_transparent(true)
        .with_additional_browser_args(WEBVIEW_ARGS)
        .with_html(pill_html)
        .with_ipc_handler(move |req| {
            let Ok(v) = serde_json::from_str::<Value>(req.body()) else {
                return;
            };
            match v.get("type").and_then(|s| s.as_str()).unwrap_or("") {
                "submit" => {
                    if let Some(txt) = v.get("text").and_then(|s| s.as_str()) {
                        let jt = serde_json::to_string(txt).unwrap_or_else(|_| "\"\"".into());
                        let _ = p_proxy.send_event(UiEvent::EvalDialog(
                            format!(
                                "window.skyduckDialog && window.skyduckDialog.addUser({},{});",
                                jt, v["mode"]
                            ),
                            false,
                        ));
                        let _ = p_action_tx.send(UiAction::SubmitCommand(
                            txt.to_string(),
                            crate::task::Mode::parse(v["mode"].as_str().unwrap_or("ask")),
                        ));
                    }
                }
                "companion_visible" if has_companion => {
                    if let Some(visible) = v["visible"].as_bool() {
                        let _ = p_proxy.send_event(UiEvent::Companion(visible));
                    }
                }
                "pill_drag" => {
                    let _ = p_proxy.send_event(UiEvent::PillDrag);
                }
                "pill_center_top" => {
                    let _ = p_proxy.send_event(UiEvent::PillCenterTop);
                }
                "dialog_toggle" => {
                    let _ = p_proxy.send_event(UiEvent::DialogToggle);
                }
                "cancel" => {
                    let _ = p_proxy.send_event(UiEvent::Interrupt);
                    let _ = p_action_tx.send(UiAction::CancelTask);
                }
                "set_brain" => {
                    if let Some(m) = v.get("mode").and_then(|s| s.as_str()) {
                        let bm = BrainMode::from_str(m);
                        let lbl = serde_json::to_string(bm.label())
                            .unwrap_or_else(|_| "\"Flash\"".into());
                        let _ = p_proxy.send_event(UiEvent::EvalDialog(
                            format!(
                                "window.skyduckDialog && window.skyduckDialog.setBrainLabel({});",
                                lbl
                            ),
                            false,
                        ));
                        let _ = p_action_tx.send(UiAction::SetBrain(bm));
                    }
                }
                "toggle_focus" => {
                    p_af.store(
                        v.get("enabled").and_then(|b| b.as_bool()).unwrap_or(true),
                        Ordering::Relaxed,
                    );
                }
                "toggle_res" => {
                    let w = v.get("width").and_then(|n| n.as_u64()).unwrap_or(1280) as usize;
                    let _ = p_action_tx.send(UiAction::ToggleResolution(w));
                }
                "toggle_pause" => {
                    let p = v.get("paused").and_then(|b| b.as_bool()).unwrap_or(false);
                    p_paused.store(p, Ordering::Relaxed);
                    let _ = p_action_tx.send(UiAction::TogglePause(p));
                }
                "exit" => {
                    let _ = p_action_tx.send(UiAction::ExitApp);
                    let _ = p_proxy.send_event(UiEvent::Close);
                }
                _ => {}
            }
        })
        .build(&pill_window)
        .expect("Failed to initialize Pill WebView2");

    // Dialog IPC
    let d_action_tx = action_tx.clone();
    let d_proxy = proxy.clone();
    let d_ad = auto_dodge.clone();
    let dialog_html = load_html_or_embedded(
        &["rust/ui/dialog.html", "ui/dialog.html"],
        EMBEDDED_DIALOG_HTML,
    );
    let dialog_webview = WebViewBuilder::new()
        .with_transparent(true)
        .with_additional_browser_args(WEBVIEW_ARGS)
        .with_html(dialog_html)
        .with_ipc_handler(move |req| {
            let Ok(v) = serde_json::from_str::<Value>(req.body()) else {
                return;
            };
            match v.get("type").and_then(|s| s.as_str()).unwrap_or("") {
                "history_load" => {
                    let js = match crate::history::load() {
                        Ok(rows) => format!(
                            "window.skyduckDialog?.loadHistory({});",
                            serde_json::json!(rows)
                        ),
                        Err(_) => "window.skyduckDialog?.storageError()".into(),
                    };
                    let _ = d_proxy.send_event(UiEvent::EvalDialog(js, false));
                }
                "history_save" => {
                    let ok = serde_json::from_value(v["rows"].clone())
                        .is_ok_and(|rows| crate::history::save(rows).is_ok());
                    if !ok {
                        let _ = d_proxy.send_event(UiEvent::EvalDialog(
                            "window.skyduckDialog?.storageError()".into(),
                            false,
                        ));
                    }
                }
                "draft" => {
                    if let Some(text) = v["text"].as_str().filter(|s| s.len() <= 32000) {
                        let js = format!(
                            "window.skyduckPill?.draft({},{});",
                            serde_json::json!(text),
                            v["mode"]
                        );
                        let _ = d_proxy.send_event(UiEvent::EvalPill(js));
                        let _ = d_proxy.send_event(UiEvent::FocusInput);
                    }
                }
                "dialog_drag" => {
                    let _ = d_proxy.send_event(UiEvent::DialogDrag);
                }
                "dialog_flip_side" => {
                    let _ = d_proxy.send_event(UiEvent::DialogFlipSide);
                }
                "dialog_hide" => {
                    let _ = d_proxy.send_event(UiEvent::DialogSetVisible(false));
                }
                "dialog_resize" => {
                    let w = v
                        .get("width")
                        .and_then(|x| x.as_f64())
                        .unwrap_or(DIALOG_INIT_W);
                    let h = v
                        .get("height")
                        .and_then(|x| x.as_f64())
                        .unwrap_or(DIALOG_INIT_H);
                    let _ = d_proxy.send_event(UiEvent::DialogResize(
                        w.clamp(380.0, 680.0),
                        h.clamp(136.0, 640.0),
                    ));
                }
                "toggle_dodge" => {
                    d_ad.store(
                        v.get("enabled").and_then(|b| b.as_bool()).unwrap_or(true),
                        Ordering::Relaxed,
                    );
                }
                "clear_history" => {
                    let _ = d_action_tx.send(UiAction::ClearHistory);
                }
                "prompt_decision" => {
                    let ok = v.get("approved").and_then(|b| b.as_bool()).unwrap_or(false);
                    let _ = d_proxy.send_event(UiEvent::PromptDecision(ok));
                }
                "copy_log" => {
                    let mon_now = get_primary_monitor_rect();
                    let header = format!(
                        "Monitor: {}x{} (origin {},{})",
                        mon_now.width, mon_now.height, mon_now.left, mon_now.top
                    );
                    let (count, text) = dump_text(&header);
                    let _ = std::fs::write("skyduck_last.log", &text);
                    let ok = clipboard_set_text(&text).is_ok();
                    let _ = d_proxy.send_event(UiEvent::EvalDialog(
                        format!(
                            "window.skyduckDialog && window.skyduckDialog.onLogCopied({}, {});",
                            ok, count
                        ),
                        false,
                    ));
                }
                _ => {}
            }
        })
        .build(&dialog_window)
        .expect("Failed to initialize Dialog WebView2");

    let live_stop = Arc::new(AtomicBool::new(false));
    let handle = UiHandle {
        live_stop: live_stop.clone(),
        acting: Arc::default(),
        proxy: proxy.clone(),
        overlay: overlay.clone(),
        pill_hwnd: pill_hwnd.clone(),
        dialog_hwnd: dialog_hwnd.clone(),
        prompt_tx: prompt_tx.clone(),
        auto_focus,
        auto_dodge: auto_dodge.clone(),
        paused,
    };

    spawn_hotkey_thread(action_tx.clone(), proxy.clone(), handle.clone());
    on_ready(handle);

    let pill_id = pill_window.id();
    let dialog_id = dialog_window.id();
    let mut dialog_visible = false;
    let mut dialog_was_visible_before_hide = false;
    let mut cur_dlg_w = DIALOG_INIT_W;
    let mut cur_dlg_h = DIALOG_INIT_H;
    let mut dlg_side_left = false;

    let set_dlg_visible = move |vis: bool, cur_vis: &mut bool, pill_wv: &wry::WebView| {
        if *cur_vis != vis {
            *cur_vis = vis;
            unsafe {
                ShowWindow(
                    dialog_hwnd_val as HWND,
                    if vis { SW_SHOWNOACTIVATE } else { SW_HIDE },
                );
            }
            let _ = pill_wv.evaluate_script(&format!(
                "window.skyduckPill && window.skyduckPill.setDialogVisible({});",
                vis
            ));
        }
    };

    let sync_dialog_side =
        |win: &tao::window::Window, dlg_wv: &wry::WebView, is_left: &mut bool| {
            let m = get_primary_monitor_rect();
            if let Ok(pos) = win.outer_position() {
                let sz = win.outer_size();
                let want_left = (pos.x + sz.width as i32 / 2) < (m.left + m.width / 2);
                if want_left != *is_left {
                    *is_left = want_left;
                    let s = if want_left { "left" } else { "right" };
                    let _ = dlg_wv.evaluate_script(&format!(
                        "window.skyduckDialog && window.skyduckDialog.setSide('{}');",
                        s
                    ));
                }
            }
        };

    // No polling or WebView traffic for the avatar between tasks.
    let mut companion_visible = false;
    let mut next_gaze = Instant::now();
    let mut previous_gaze = None;
    event_loop.run(move |event, _, control_flow| {
        *control_flow = if companion_visible {
            let now = Instant::now();
            if now >= next_gaze {
                let mut moved = false;
                if unsafe { IsWindowVisible(pill_hwnd_val as HWND) } != 0 {
                    if let Ok(origin) = pill_window.inner_position() {
                        let (x, y) = crate::screen::get_cursor_physical();
                        let point = (x - origin.x, y - origin.y);
                        if previous_gaze != Some(point) {
                            previous_gaze = Some(point);
                            moved = true;
                            let _ = pill_webview.evaluate_script(&format!(
                                "window.skyduckGaze?.({},{});",
                                point.0, point.1
                            ));
                        }
                    }
                }
                next_gaze = now + Duration::from_millis(if moved { 32 } else { 100 });
            }
            ControlFlow::WaitUntil(next_gaze)
        } else {
            ControlFlow::Wait
        };
        match event {
            Event::UserEvent(ue) => match ue {
                UiEvent::Companion(visible) => {
                    if companion_visible != visible {
                        companion_visible = visible;
                        previous_gaze = None;
                        next_gaze = Instant::now();
                        shape_companion(&pill_window, visible);
                        *control_flow = if visible {
                            ControlFlow::WaitUntil(next_gaze)
                        } else {
                            ControlFlow::Wait
                        };
                    }
                }
                UiEvent::EvalPill(js) => {
                    let _ = pill_webview.evaluate_script(&js);
                }
                UiEvent::EvalDialog(js, ensure_visible) => {
                    let _ = dialog_webview.evaluate_script(&js);
                    if ensure_visible && !dialog_visible {
                        set_dlg_visible(true, &mut dialog_visible, &pill_webview);
                    }
                }
                UiEvent::FocusInput => {
                    force_foreground_hwnd(pill_hwnd_val);
                    pill_window.set_focus();
                    let _ = pill_webview.focus();
                    let _ = pill_webview
                        .evaluate_script("window.skyduckPill && window.skyduckPill.focusInput();");
                }
                UiEvent::PillDrag => {
                    let _ = pill_window.drag_window();
                }
                UiEvent::PillCenterTop => {
                    let m = get_primary_monitor_rect();
                    let sz = pill_window.outer_size();
                    let cx = m.left + (m.width - sz.width as i32) / 2;
                    pill_window.set_outer_position(PhysicalPosition::new(cx, m.top + 10));
                }
                UiEvent::DialogDrag => {
                    anim_gen.fetch_add(1, Ordering::Relaxed);
                    let _ = dialog_window.drag_window();
                }
                UiEvent::DialogFlipSide => {
                    let m = get_primary_monitor_rect();
                    let sz = dialog_window.outer_size();
                    let (cur_x, cur_y) = dialog_window
                        .outer_position()
                        .map(|p| (p.x, p.y))
                        .unwrap_or((dlg_x, dlg_y));
                    let left_x = m.left + 16;
                    let right_x = (m.left + m.width - sz.width as i32 - 16).max(m.left + 8);
                    let tx = if (cur_x + sz.width as i32 / 2) >= (m.left + m.width / 2) {
                        left_x
                    } else {
                        right_x
                    };
                    start_dialog_glide(proxy.clone(), anim_gen.clone(), cur_x, cur_y, tx, cur_y);
                }
                UiEvent::DialogToggle => {
                    let next = !dialog_visible;
                    set_dlg_visible(next, &mut dialog_visible, &pill_webview);
                }
                UiEvent::DialogSetVisible(vis) => {
                    set_dlg_visible(vis, &mut dialog_visible, &pill_webview);
                }
                UiEvent::DialogResize(new_w, new_h) => {
                    if (new_w - cur_dlg_w).abs() > 2.0 || (new_h - cur_dlg_h).abs() > 2.0 {
                        let m = get_primary_monitor_rect();
                        let sf = dialog_window.scale_factor();
                        let max_logical_w = ((m.width as f64 / sf) * 0.44).clamp(420.0, 660.0);
                        let max_logical_h = ((m.height as f64 / sf) * 0.62).clamp(360.0, 640.0);
                        let w_clamped = new_w.clamp(380.0, max_logical_w);
                        let h_clamped = new_h.clamp(136.0, max_logical_h);

                        let old_sz = dialog_window.outer_size();
                        let new_w_phys = (w_clamped * sf).round() as i32;
                        let new_h_phys = (h_clamped * sf).round() as i32;

                        if let Ok(pos) = dialog_window.outer_position() {
                            // Keep outer edge anchored: right-docked expands leftward, left-docked expands rightward
                            let mut target_x = if dlg_side_left {
                                pos.x
                            } else {
                                let right_edge = pos.x + old_sz.width as i32;
                                right_edge - new_w_phys
                            };
                            target_x = target_x.clamp(
                                m.left + 12,
                                (m.left + m.width - new_w_phys - 12).max(m.left + 12),
                            );
                            let max_y = (m.top + m.height - new_h_phys - 50).max(m.top + 92);
                            let target_y = pos.y.clamp(m.top + 92, max_y);

                            dialog_window.set_inner_size(LogicalSize::new(w_clamped, h_clamped));
                            if target_x != pos.x || target_y != pos.y {
                                dialog_window
                                    .set_outer_position(PhysicalPosition::new(target_x, target_y));
                            }
                        } else {
                            dialog_window.set_inner_size(LogicalSize::new(w_clamped, h_clamped));
                        }
                        cur_dlg_w = w_clamped;
                        cur_dlg_h = h_clamped;
                    }
                }
                UiEvent::DialogDodgePoint(px, py) => {
                    let m = get_primary_monitor_rect();
                    let sz = dialog_window.outer_size();
                    let (cur_x, cur_y) = dialog_window
                        .outer_position()
                        .map(|p| (p.x, p.y))
                        .unwrap_or((dlg_x, dlg_y));
                    let (tx, ty) = pick_best_dialog_pos(
                        m,
                        sz.width as i32,
                        sz.height as i32,
                        cur_x,
                        cur_y,
                        px,
                        py,
                    );
                    log(format!(
                        "[DIALOG] Auto-dodge ({},{}) -> gliding to ({},{})",
                        px, py, tx, ty
                    ));
                    start_dialog_glide(proxy.clone(), anim_gen.clone(), cur_x, cur_y, tx, ty);
                }
                UiEvent::DialogSetPos(x, y) => {
                    dialog_window.set_outer_position(PhysicalPosition::new(x, y));
                    sync_dialog_side(&dialog_window, &dialog_webview, &mut dlg_side_left);
                }
                UiEvent::Interrupt => {
                    live_stop.store(true, Ordering::Release);
                    if let Ok(mut slot) = prompt_tx.lock() {
                        if let Some(tx) = slot.take() {
                            let _ = tx.send(false);
                        }
                    }
                }
                UiEvent::PromptDecision(ok) => {
                    if let Ok(mut slot) = prompt_tx.lock() {
                        if let Some(tx) = slot.take() {
                            let _ = tx.send(ok);
                        }
                    }
                }
                UiEvent::SetOverlapHidden(hidden, done) => {
                    unsafe {
                        if hidden {
                            dialog_was_visible_before_hide = dialog_visible;
                            ShowWindow(pill_hwnd_val as HWND, SW_HIDE);
                            if dialog_visible {
                                ShowWindow(dialog_hwnd_val as HWND, SW_HIDE);
                            }
                        } else {
                            ShowWindow(pill_hwnd_val as HWND, SW_SHOWNOACTIVATE);
                            if dialog_was_visible_before_hide && dialog_visible {
                                ShowWindow(dialog_hwnd_val as HWND, SW_SHOWNOACTIVATE);
                            }
                        }
                    }
                    let _ = done.send(());
                }
                UiEvent::Close => {
                    overlay.send(OverlayCmd::Close);
                    let tid = HOOK_THREAD_ID.load(Ordering::Relaxed);
                    if tid != 0 {
                        unsafe {
                            PostThreadMessageW(tid as u32, WM_QUIT, 0, 0);
                        }
                    }
                    *control_flow = ControlFlow::Exit;
                }
            },
            Event::WindowEvent {
                window_id,
                event: WindowEvent::Focused(true),
                ..
            } => {
                if window_id == pill_id {
                    let _ = pill_webview.focus();
                }
            }
            Event::WindowEvent {
                window_id,
                event: WindowEvent::ScaleFactorChanged { .. },
                ..
            } if window_id == pill_id && companion_visible => {
                shape_companion(&pill_window, true);
            }
            Event::WindowEvent {
                window_id,
                event: WindowEvent::Moved(_),
                ..
            } => {
                if window_id == dialog_id {
                    sync_dialog_side(&dialog_window, &dialog_webview, &mut dlg_side_left);
                }
            }
            Event::WindowEvent {
                window_id,
                event: WindowEvent::CloseRequested,
                ..
            } => {
                if window_id == dialog_id {
                    set_dlg_visible(false, &mut dialog_visible, &pill_webview);
                } else if window_id == pill_id {
                    let _ = action_tx.send(UiAction::ExitApp);
                    overlay.send(OverlayCmd::Close);
                    *control_flow = ControlFlow::Exit;
                }
            }
            _ => {}
        }
    });
}

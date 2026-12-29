use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use std::ptr::{copy_nonoverlapping, null, null_mut};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use serde_json::{json, Value};
use windows_sys::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, GetClipboardData, OpenClipboard, SetClipboardData,
};
use windows_sys::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT, KEYEVENTF_KEYUP,
    KEYEVENTF_UNICODE, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MIDDLEDOWN,
    MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, MOUSEEVENTF_WHEEL,
    MOUSEINPUT, VK_BACK, VK_CONTROL, VK_DELETE, VK_DOWN, VK_END, VK_ESCAPE, VK_F1, VK_F10, VK_F11,
    VK_F12, VK_F2, VK_F3, VK_F4, VK_F5, VK_F6, VK_F7, VK_F8, VK_F9, VK_HOME, VK_LEFT, VK_LWIN,
    VK_MENU, VK_NEXT, VK_PRIOR, VK_RETURN, VK_RIGHT, VK_SHIFT, VK_SPACE, VK_TAB, VK_UP,
};
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::{SetCursorPos, SW_SHOWNORMAL};

use crate::app_log::log;
use crate::screen::{
    get_active_window_title, get_cursor_physical, get_primary_monitor_rect, MonitorRect,
};

const CF_UNICODETEXT: u32 = 13;

fn to_wide(s: &str) -> Vec<u16> {
    OsStr::new(s)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

fn send_vk_down(vk: u16) {
    let inp = INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: 0,
                dwFlags: 0,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    unsafe {
        SendInput(1, &inp, std::mem::size_of::<INPUT>() as i32);
    }
}

fn send_vk_up(vk: u16) {
    let inp = INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: 0,
                dwFlags: KEYEVENTF_KEYUP,
                time: 0,
                dwExtraInfo: 0,
            },
        },
    };
    unsafe {
        SendInput(1, &inp, std::mem::size_of::<INPUT>() as i32);
    }
}

fn send_vk_tap(vk: u16) {
    let inputs = [
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: 0,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        },
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: KEYEVENTF_KEYUP,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        },
    ];
    unsafe {
        SendInput(2, inputs.as_ptr(), std::mem::size_of::<INPUT>() as i32);
    }
}

fn send_unicode_units(units: &[u16]) {
    if units.is_empty() {
        return;
    }
    let mut inputs = Vec::with_capacity(units.len() * 2);
    for &u in units {
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: 0,
                    wScan: u,
                    dwFlags: KEYEVENTF_UNICODE,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        });
        inputs.push(INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: 0,
                    wScan: u,
                    dwFlags: KEYEVENTF_UNICODE | KEYEVENTF_KEYUP,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        });
    }
    unsafe {
        SendInput(
            inputs.len() as u32,
            inputs.as_ptr(),
            std::mem::size_of::<INPUT>() as i32,
        );
    }
}

fn key_name_to_vk(key: &str) -> Option<u16> {
    let k = key.trim().to_lowercase();
    match k.as_str() {
        "ctrl" | "control" | "lctrl" | "rctrl" => Some(VK_CONTROL),
        "alt" | "menu" | "lalt" | "ralt" => Some(VK_MENU),
        "shift" | "lshift" | "rshift" => Some(VK_SHIFT),
        "win" | "windows" | "super" | "meta" | "lwin" | "rwin" => Some(VK_LWIN),
        "enter" | "return" => Some(VK_RETURN),
        "esc" | "escape" => Some(VK_ESCAPE),
        "tab" => Some(VK_TAB),
        "space" | "spacebar" => Some(VK_SPACE),
        "backspace" | "bs" => Some(VK_BACK),
        "delete" | "del" => Some(VK_DELETE),
        "up" => Some(VK_UP),
        "down" => Some(VK_DOWN),
        "left" => Some(VK_LEFT),
        "right" => Some(VK_RIGHT),
        "home" => Some(VK_HOME),
        "end" => Some(VK_END),
        "pageup" | "pgup" => Some(VK_PRIOR),
        "pagedown" | "pgdn" => Some(VK_NEXT),
        "f1" => Some(VK_F1),
        "f2" => Some(VK_F2),
        "f3" => Some(VK_F3),
        "f4" => Some(VK_F4),
        "f5" => Some(VK_F5),
        "f6" => Some(VK_F6),
        "f7" => Some(VK_F7),
        "f8" => Some(VK_F8),
        "f9" => Some(VK_F9),
        "f10" => Some(VK_F10),
        "f11" => Some(VK_F11),
        "f12" => Some(VK_F12),
        _ => {
            let bytes = k.as_bytes();
            if bytes.len() == 1 {
                let b = bytes[0];
                if b.is_ascii_lowercase() {
                    return Some((b - b'a' + b'A') as u16);
                }
                if b.is_ascii_digit() {
                    return Some(b as u16);
                }
            }
            None
        }
    }
}

pub fn clipboard_get_text() -> Result<String, String> {
    unsafe {
        if OpenClipboard(null_mut()) == 0 {
            return Err("OpenClipboard failed".into());
        }
        let handle = GetClipboardData(CF_UNICODETEXT);
        if handle.is_null() {
            CloseClipboard();
            return Ok(String::new());
        }
        let ptr = GlobalLock(handle) as *const u16;
        if ptr.is_null() {
            CloseClipboard();
            return Ok(String::new());
        }
        let mut len = 0usize;
        while *ptr.add(len) != 0 && len < 65536 {
            len += 1;
        }
        let slice = std::slice::from_raw_parts(ptr, len);
        let text = String::from_utf16_lossy(slice);
        GlobalUnlock(handle);
        CloseClipboard();
        Ok(text)
    }
}

pub fn clipboard_set_text(text: &str) -> Result<(), String> {
    let wide = to_wide(text);
    let byte_len = wide.len() * 2;
    unsafe {
        if OpenClipboard(null_mut()) == 0 {
            return Err("OpenClipboard failed".into());
        }
        EmptyClipboard();
        let hmem = GlobalAlloc(GMEM_MOVEABLE, byte_len);
        if hmem.is_null() {
            CloseClipboard();
            return Err("GlobalAlloc failed".into());
        }
        let dst = GlobalLock(hmem) as *mut u16;
        if dst.is_null() {
            CloseClipboard();
            return Err("GlobalLock failed".into());
        }
        copy_nonoverlapping(wide.as_ptr(), dst, wide.len());
        GlobalUnlock(hmem);
        SetClipboardData(CF_UNICODETEXT, hmem);
        CloseClipboard();
        Ok(())
    }
}

fn is_url_unreserved(b: u8) -> bool {
    b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~')
}

pub(crate) fn percent_encode_utf8(s: &str) -> String {
    let mut out = String::with_capacity(s.len() * 2);
    for &b in s.as_bytes() {
        if is_url_unreserved(b) {
            out.push(b as char);
        } else if b == b' ' {
            out.push('+');
        } else {
            out.push('%');
            const HEX: &[u8; 16] = b"0123456789ABCDEF";
            out.push(HEX[(b >> 4) as usize] as char);
            out.push(HEX[(b & 0x0F) as usize] as char);
        }
    }
    out
}

/// Safely encodes raw UTF-8 Vietnamese characters & spaces in URL query values (and repairs broken `%XX` escapes)
/// so browsers NEVER display mojibake like `ThÆ° cÃ³ thá»ƒ`.
fn sanitize_and_encode_url(raw: &str) -> String {
    let Some((base, query)) = raw.split_once('?') else {
        // Encode raw spaces/non-ASCII in path if present
        let mut out = String::with_capacity(raw.len());
        for ch in raw.chars() {
            if ch.is_ascii() && !ch.is_whitespace() {
                out.push(ch);
            } else {
                let mut buf = [0u8; 4];
                for &b in ch.encode_utf8(&mut buf).as_bytes() {
                    const HEX: &[u8; 16] = b"0123456789ABCDEF";
                    out.push('%');
                    out.push(HEX[(b >> 4) as usize] as char);
                    out.push(HEX[(b & 0x0F) as usize] as char);
                }
            }
        }
        return out;
    };

    let (query_part, frag) = match query.split_once('#') {
        Some((q, f)) => (q, Some(f)),
        None => (query, None),
    };

    let mut encoded_pairs = Vec::new();
    for pair in query_part.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            // Decode any valid `%XX` sequences first (if cleanly UTF-8), then re-encode all bytes properly
            let clean_val = decode_if_valid_utf8_percent(v);
            encoded_pairs.push(format!("{}={}", k, percent_encode_utf8(&clean_val)));
        } else if !pair.is_empty() {
            encoded_pairs.push(percent_encode_utf8(pair));
        }
    }

    let mut res = format!("{}?{}", base, encoded_pairs.join("&"));
    if let Some(f) = frag {
        res.push('#');
        res.push_str(f);
    }
    res
}

fn decode_if_valid_utf8_percent(v: &str) -> String {
    if !v.contains('%') && !v.contains('+') {
        return v.to_string();
    }
    let bytes = v.as_bytes();
    let mut decoded: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut i = 0;
    let mut had_broken = false;
    while i < bytes.len() {
        if bytes[i] == b'+' {
            decoded.push(b' ');
            i += 1;
        } else if bytes[i] == b'%' && i + 2 < bytes.len() {
            let h1 = (bytes[i + 1] as char).to_digit(16);
            let h2 = (bytes[i + 2] as char).to_digit(16);
            if let (Some(a), Some(b)) = (h1, h2) {
                decoded.push(((a << 4) | b) as u8);
                i += 3;
            } else {
                had_broken = true;
                decoded.push(bytes[i]);
                i += 1;
            }
        } else {
            decoded.push(bytes[i]);
            i += 1;
        }
    }
    if !had_broken {
        if let Ok(s) = String::from_utf8(decoded) {
            return s;
        }
    }
    // If the LLM produced broken `%` sequences, preserve clean UTF-8 chars via lossy decode
    v.replace('+', " ")
}

pub(crate) fn shell_open(target: &str) -> bool {
    let verb = to_wide("open");
    let file = to_wide(target);
    unsafe {
        let res = ShellExecuteW(
            null_mut(),
            verb.as_ptr(),
            file.as_ptr(),
            null(),
            null(),
            SW_SHOWNORMAL,
        );
        (res as isize) > 32
    }
}

#[derive(Clone)]
pub struct OSController {
    pub killed: Arc<AtomicBool>,
    pub cancelled: Arc<AtomicBool>,
    pub paused: Arc<AtomicBool>,
    pub expected_window: Option<isize>,
    pub expected_child: Option<isize>,
    pub(crate) launch_deadline: Option<crate::launch::Deadline>,
}

impl OSController {
    pub fn new(killed: Arc<AtomicBool>) -> Self {
        Self {
            killed,
            cancelled: Arc::default(),
            paused: Arc::default(),
            expected_window: None,
            expected_child: None,
            launch_deadline: None,
        }
    }

    pub fn stopped(&self) -> bool {
        self.killed.load(Ordering::Acquire)
            || self.cancelled.load(Ordering::Acquire)
            || self.paused.load(Ordering::Acquire)
            || self.launch_deadline.as_ref().is_some_and(|d| d.expired())
            || self
                .expected_window
                .is_some_and(|w| w == 0 || crate::screen::get_foreground_hwnd() != w)
            || self.expected_child.is_some_and(|child| {
                self.expected_window
                    .and_then(crate::uia_control::focused_child)
                    != Some(child)
            })
    }

    pub fn norm_to_pixel(&self, x_1000: f64, y_1000: f64) -> (i32, i32) {
        let mon: MonitorRect = get_primary_monitor_rect();
        let nx = x_1000.clamp(0.0, 1000.0);
        let ny = y_1000.clamp(0.0, 1000.0);
        let px = mon.left + ((nx / 1000.0) * (mon.width - 1).max(1) as f64).round() as i32;
        let py = mon.top + ((ny / 1000.0) * (mon.height - 1).max(1) as f64).round() as i32;
        (px, py)
    }

    pub fn get_cursor_norm(&self) -> [i32; 2] {
        let mon = get_primary_monitor_rect();
        let (cx, cy) = get_cursor_physical();
        let nx = (((cx - mon.left) as f64 / (mon.width - 1).max(1) as f64) * 1000.0)
            .round()
            .clamp(0.0, 1000.0) as i32;
        let ny = (((cy - mon.top) as f64 / (mon.height - 1).max(1) as f64) * 1000.0)
            .round()
            .clamp(0.0, 1000.0) as i32;
        [nx, ny]
    }

    fn mouse_event(flags: u32, data: u32) -> bool {
        let inp = INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT {
                    dx: 0,
                    dy: 0,
                    mouseData: data,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        unsafe { SendInput(1, &inp, std::mem::size_of::<INPUT>() as i32) == 1 }
    }

    pub fn move_mouse(&self, x: f64, y: f64) -> Value {
        if self.stopped() {
            return json!({"status": "aborted", "reason": "kill_switch_active"});
        }
        let (px, py) = self.norm_to_pixel(x, y);
        unsafe {
            SetCursorPos(px, py);
        }
        json!({
            "status": "ok",
            "norm": [x, y],
            "pixel": [px, py],
            "cursor_norm": self.get_cursor_norm(),
            "active_window": get_active_window_title(),
        })
    }

    pub fn click(&self, x: f64, y: f64, button: &str, clicks: i64) -> Value {
        if self.stopped() {
            return json!({"status": "aborted", "reason": "kill_switch_active"});
        }
        let (px, py) = self.norm_to_pixel(x, y);
        if unsafe { SetCursorPos(px, py) } == 0 {
            return json!({"status":"error","error":"SetCursorPos failed"});
        }
        thread::sleep(Duration::from_millis(28));

        let (down, up, btn_name) = match button.to_lowercase().as_str() {
            "right" => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, "right"),
            "middle" => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP, "middle"),
            _ => (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, "left"),
        };

        let count = clicks.clamp(1, 3);
        for i in 0..count {
            if self.stopped() {
                return json!({"status":"aborted"});
            }
            let mut point = windows_sys::Win32::Foundation::POINT { x: 0, y: 0 };
            if unsafe { windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos(&mut point) } == 0
                || (point.x, point.y) != (px, py)
            {
                return json!({"status":"aborted","error":"Cursor moved before click","cursor_px":[point.x,point.y]});
            }
            if !Self::mouse_event(down, 0) {
                return json!({"status":"error","error":"Mouse down rejected by Windows"});
            }
            thread::sleep(Duration::from_millis(22));
            if !Self::mouse_event(up, 0) {
                Self::mouse_event(up, 0);
                return json!({"status":"error","error":"Mouse up rejected by Windows"});
            }
            if i + 1 < count {
                thread::sleep(Duration::from_millis(55));
            }
        }

        json!({
            "status": "ok",
            "action": format!("{}_click x{}", btn_name, count),
            "norm": [x, y],
            "pixel": [px, py],
            "cursor_px": get_cursor_physical(),
            "cursor_norm": self.get_cursor_norm(),
            "active_window": get_active_window_title(),
        })
    }

    pub fn drag(&self, x1: f64, y1: f64, x2: f64, y2: f64, duration_sec: f64) -> Value {
        if self.stopped() {
            return json!({"status": "aborted", "reason": "kill_switch_active"});
        }
        let (px1, py1) = self.norm_to_pixel(x1, y1);
        let (px2, py2) = self.norm_to_pixel(x2, y2);
        let dur = duration_sec.clamp(0.05, 2.0);
        let steps = ((dur / 0.015).round() as i32).max(6);
        let step_ms = ((dur * 1000.0) / steps as f64).round() as u64;

        unsafe {
            SetCursorPos(px1, py1);
        }
        thread::sleep(Duration::from_millis(28));
        Self::mouse_event(MOUSEEVENTF_LEFTDOWN, 0);
        for i in 1..=steps {
            if self.stopped() {
                break;
            }
            let t = i as f64 / steps as f64;
            let cx = (px1 as f64 + (px2 - px1) as f64 * t).round() as i32;
            let cy = (py1 as f64 + (py2 - py1) as f64 * t).round() as i32;
            unsafe {
                SetCursorPos(cx, cy);
            }
            thread::sleep(Duration::from_millis(step_ms.max(4)));
        }
        Self::mouse_event(MOUSEEVENTF_LEFTUP, 0);

        json!({
            "status": "ok",
            "from_pixel": [px1, py1],
            "to_pixel": [px2, py2],
            "cursor_norm": self.get_cursor_norm(),
            "active_window": get_active_window_title(),
        })
    }

    pub fn scroll(&self, amount: i32, x: Option<f64>, y: Option<f64>) -> Value {
        if self.stopped() {
            return json!({"status": "aborted", "reason": "kill_switch_active"});
        }
        if let (Some(nx), Some(ny)) = (x, y) {
            let (px, py) = self.norm_to_pixel(nx, ny);
            unsafe {
                SetCursorPos(px, py);
            }
            thread::sleep(Duration::from_millis(20));
        }
        Self::mouse_event(MOUSEEVENTF_WHEEL, amount as u32);
        json!({
            "status": "ok",
            "scroll": amount,
            "cursor_norm": self.get_cursor_norm(),
            "active_window": get_active_window_title(),
        })
    }

    fn finish_typing(&self, enter: bool, delay_ms: u64) -> bool {
        self.finish_with(
            enter,
            || thread::sleep(Duration::from_millis(delay_ms)),
            || send_vk_tap(VK_RETURN),
        )
    }

    fn finish_with(&self, enter: bool, wait: impl FnOnce(), submit: impl FnOnce()) -> bool {
        if enter {
            wait();
        }
        if self.stopped() {
            return false;
        }
        if enter {
            submit();
        }
        true
    }

    pub fn type_text(&self, text: &str, press_enter: bool) -> Value {
        if self.stopped() {
            return json!({"status": "aborted", "reason": "kill_switch_active"});
        }
        let char_count = text.chars().count();

        // Fast clipboard paste with restore for long blocks (>80 chars)
        if char_count > 80 {
            let prev = clipboard_get_text().ok();
            if clipboard_set_text(text).is_ok() {
                thread::sleep(Duration::from_millis(20));
                let pasted = self.press_hotkey(&["ctrl".into(), "v".into()])["status"] == "ok";
                thread::sleep(Duration::from_millis(45));
                let done = pasted && self.finish_typing(press_enter, 0);
                if let Some(old) = prev {
                    thread::sleep(Duration::from_millis(30));
                    let _ = clipboard_set_text(&old);
                }
                if !done {
                    return json!({"status":"aborted","reason":"input_interrupted"});
                }
                return json!({
                    "status": "ok",
                    "method": "clipboard_paste",
                    "typed_len": char_count,
                    "press_enter": press_enter,
                    "active_window": get_active_window_title(),
                });
            }
        }

        // Paced per-character Unicode SendInput for short strings (Electron/Zalo search friendly)
        if char_count <= 50 {
            let mut chars = text.chars().peekable();
            while let Some(ch) = chars.next() {
                if self.stopped() {
                    return json!({"status": "aborted", "reason": "kill_switch_active"});
                }
                match ch {
                    '\r' => {
                        send_vk_tap(VK_RETURN);
                        if chars.peek() == Some(&'\n') {
                            chars.next();
                        }
                    }
                    '\n' => send_vk_tap(VK_RETURN),
                    '\t' => send_vk_tap(VK_TAB),
                    other => {
                        let mut buf = [0u16; 2];
                        let slice = other.encode_utf16(&mut buf);
                        send_unicode_units(slice);
                    }
                }
                thread::sleep(Duration::from_millis(6));
            }
            if !self.finish_typing(press_enter, 40) {
                return json!({"status":"aborted","reason":"input_interrupted"});
            }
            return json!({
                "status": "ok",
                "method": "unicode_paced",
                "typed_len": char_count,
                "press_enter": press_enter,
                "active_window": get_active_window_title(),
            });
        }

        // Batched Unicode SendInput for medium strings
        let mut batch: Vec<u16> = Vec::with_capacity(64);
        let mut chars = text.chars().peekable();
        while let Some(ch) = chars.next() {
            if self.stopped() {
                return json!({"status": "aborted", "reason": "kill_switch_active"});
            }
            match ch {
                '\r' => {
                    send_unicode_units(&batch);
                    batch.clear();
                    send_vk_tap(VK_RETURN);
                    if chars.peek() == Some(&'\n') {
                        chars.next();
                    }
                }
                '\n' => {
                    send_unicode_units(&batch);
                    batch.clear();
                    send_vk_tap(VK_RETURN);
                }
                '\t' => {
                    send_unicode_units(&batch);
                    batch.clear();
                    send_vk_tap(VK_TAB);
                }
                other => {
                    let mut buf = [0u16; 2];
                    batch.extend_from_slice(other.encode_utf16(&mut buf));
                    if batch.len() >= 32 {
                        send_unicode_units(&batch);
                        batch.clear();
                    }
                }
            }
        }
        send_unicode_units(&batch);
        if !self.finish_typing(press_enter, 25) {
            return json!({"status":"aborted","reason":"input_interrupted"});
        }

        json!({
            "status": "ok",
            "method": "unicode_batched",
            "typed_len": char_count,
            "press_enter": press_enter,
            "active_window": get_active_window_title(),
        })
    }

    pub fn press_hotkey(&self, keys: &[String]) -> Value {
        if self.stopped() {
            return json!({"status": "aborted", "reason": "kill_switch_active"});
        }
        let vks: Vec<u16> = keys.iter().filter_map(|k| key_name_to_vk(k)).collect();
        if vks.is_empty() {
            return json!({"status": "error", "error": "No valid keys provided"});
        }
        if vks.len() == 1 {
            send_vk_tap(vks[0]);
        } else {
            for (index, &vk) in vks.iter().enumerate() {
                if self.stopped() {
                    for &down in vks[..index].iter().rev() {
                        send_vk_up(down);
                    }
                    return json!({"status":"aborted","reason":"input_interrupted"});
                }
                send_vk_down(vk);
                thread::sleep(Duration::from_millis(12));
            }
            thread::sleep(Duration::from_millis(25));
            for &vk in vks.iter().rev() {
                send_vk_up(vk);
                thread::sleep(Duration::from_millis(10));
            }
        }
        json!({
            "status": "ok",
            "hotkey": keys,
            "active_window": get_active_window_title(),
        })
    }

    pub fn clean_app_query(raw: &str) -> String {
        let mut s = raw.trim().to_lowercase();
        for prefix in [
            "ứng dụng ",
            "ung dung ",
            "phần mềm ",
            "phan mem ",
            "trình duyệt ",
            "trinh duyet ",
            "app ",
        ] {
            if let Some(rest) = s.strip_prefix(prefix) {
                s = rest.trim().to_owned();
                break;
            }
        }
        s.split_whitespace().collect::<Vec<_>>().join(" ")
    }

    fn wait_for_launch(&self, before: isize, timeout_ms: u64) {
        let until = std::time::Instant::now() + Duration::from_millis(timeout_ms);
        while !self.stopped() && std::time::Instant::now() < until {
            let now = crate::screen::get_foreground_hwnd();
            if now != 0 && now != before {
                break;
            }
            thread::sleep(Duration::from_millis(20));
        }
    }

    fn open_app(&self, target: &str) -> Value {
        let before = crate::screen::get_foreground_hwnd();
        if self.stopped() {
            return json!({"status": "aborted", "reason": "kill_switch_active"});
        }
        let raw = target.trim();
        if raw.is_empty() {
            return json!({"status": "error", "error": "Empty target"});
        }
        let low = raw.to_lowercase();

        // 1. URL -> open in new browser tab cleanly via ShellExecuteW
        if low.starts_with("http://") || low.starts_with("https://") {
            let safe_url = sanitize_and_encode_url(raw);
            log("[LAUNCH] stage=url_open");
            let ok = !self.stopped() && shell_open(&safe_url);
            self.wait_for_launch(before, 320);
            return json!({
                "status": if ok { "ok" } else { "error" },
                "opened": safe_url,
                "kind": "url_new_tab",
                "active_window": get_active_window_title(),
            });
        }
        if low.starts_with("www.") {
            let safe_url = sanitize_and_encode_url(&format!("https://{}", raw));
            log("[LAUNCH] stage=url_open");
            let ok = !self.stopped() && shell_open(&safe_url);
            self.wait_for_launch(before, 320);
            return json!({
                "status": if ok { "ok" } else { "error" },
                "opened": safe_url,
                "kind": "url_new_tab",
                "active_window": get_active_window_title(),
            });
        }

        self.desktop_action(raw, false)
    }

    pub fn execute(&self, name: &str, args: &Value) -> Value {
        if self.stopped() {
            return json!({"status": "aborted", "reason": "kill_switch_active"});
        }
        match name {
            "find_apps" => self.find_apps(args["query"].as_str().unwrap_or("")),
            "open_app" => self.open_app(args.get("target").and_then(|v| v.as_str()).unwrap_or("")),
            "focus_window" => self.desktop_action(
                args.get("title").and_then(|v| v.as_str()).unwrap_or(""),
                true,
            ),
            "click" => {
                let x = args.get("x").and_then(|v| v.as_f64()).unwrap_or(500.0);
                let y = args.get("y").and_then(|v| v.as_f64()).unwrap_or(500.0);
                let btn = args
                    .get("button")
                    .and_then(|v| v.as_str())
                    .unwrap_or("left");
                let clicks = args.get("clicks").and_then(|v| v.as_i64()).unwrap_or(1);
                self.click(x, y, btn, clicks)
            }
            "move_mouse" => {
                let x = args.get("x").and_then(|v| v.as_f64()).unwrap_or(500.0);
                let y = args.get("y").and_then(|v| v.as_f64()).unwrap_or(500.0);
                self.move_mouse(x, y)
            }
            "drag" => {
                let x1 = args.get("x1").and_then(|v| v.as_f64()).unwrap_or(0.0);
                let y1 = args.get("y1").and_then(|v| v.as_f64()).unwrap_or(0.0);
                let x2 = args.get("x2").and_then(|v| v.as_f64()).unwrap_or(0.0);
                let y2 = args.get("y2").and_then(|v| v.as_f64()).unwrap_or(0.0);
                let dur = args
                    .get("duration")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(0.22);
                self.drag(x1, y1, x2, y2, dur)
            }
            "type_text" => {
                let txt = args.get("text").and_then(|v| v.as_str()).unwrap_or("");
                let enter = args
                    .get("press_enter")
                    .and_then(|v| v.as_bool())
                    .unwrap_or(false);
                self.type_text(txt, enter)
            }
            "press_hotkey" => {
                let keys: Vec<String> = args
                    .get("keys")
                    .and_then(|v| v.as_array())
                    .map(|arr| {
                        arr.iter()
                            .filter_map(|v| v.as_str().map(|s| s.to_string()))
                            .collect()
                    })
                    .unwrap_or_default();
                self.press_hotkey(&keys)
            }
            "scroll" => {
                let amount = args.get("amount").and_then(|v| v.as_i64()).unwrap_or(0) as i32;
                let x = args.get("x").and_then(|v| v.as_f64());
                let y = args.get("y").and_then(|v| v.as_f64());
                self.scroll(amount, x, y)
            }
            "wait" => {
                let sec = args
                    .get("seconds")
                    .and_then(|v| v.as_f64())
                    .unwrap_or(1.0)
                    .clamp(0.1, 5.0);
                let until = std::time::Instant::now() + Duration::from_secs_f64(sec);
                while std::time::Instant::now() < until {
                    if self.stopped() {
                        return json!({"status":"aborted"});
                    }
                    thread::sleep(Duration::from_millis(25));
                }
                json!({"status": "ok", "waited_sec": sec, "active_window": get_active_window_title()})
            }
            "get_clipboard" => match clipboard_get_text() {
                Ok(t) => {
                    let short: String = t.chars().take(4000).collect();
                    json!({"status": "ok", "length": t.len(), "text": short})
                }
                Err(e) => json!({"status": "error", "error": e}),
            },
            "set_clipboard" => {
                let txt = args.get("text").and_then(|v| v.as_str()).unwrap_or("");
                match clipboard_set_text(txt) {
                    Ok(()) => json!({"status": "ok", "length": txt.len()}),
                    Err(e) => json!({"status": "error", "error": e}),
                }
            }
            _ => json!({
                "status": "error",
                "error": format!("Unknown tool: {}", name),
                "active_window": get_active_window_title(),
            }),
        }
    }
}

#[test]
fn cancelled_controller_blocks_all_dispatch() {
    let ctrl = OSController::new(Arc::default());
    ctrl.cancelled.store(true, Ordering::Release);
    assert_eq!(ctrl.execute("unknown", &json!({}))["status"], "aborted");
    ctrl.cancelled.store(false, Ordering::Release);
    ctrl.paused.store(true, Ordering::Release);
    assert!(ctrl.stopped());
    ctrl.paused.store(false, Ordering::Release);
    let mut invalid = ctrl.clone();
    invalid.expected_window = Some(0);
    assert!(invalid.stopped());
}
#[test]
fn operator_takeover_during_delay_cancels_enter() {
    let ctrl = OSController::new(Arc::default());
    let mut sent = false;
    assert!(!ctrl.finish_with(
        true,
        || ctrl.paused.store(true, Ordering::Release),
        || sent = true
    ));
    assert!(!sent);
    ctrl.paused.store(false, Ordering::Release);
    assert!(ctrl.finish_with(true, || {}, || sent = true));
    assert!(sent);
}
#[test]
fn strict_query_encoding() {
    let url = format!(
        "https://www.google.com/search?q={}",
        percent_encode_utf8("C++ & Rust")
    );
    assert_eq!(
        sanitize_and_encode_url(&url),
        "https://www.google.com/search?q=C%2B%2B+%26+Rust"
    );
}

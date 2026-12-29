//! Optional task-local continuity for a visually recognized conversation layout.
//! A matching header detects changes, it does not prove recipient identity.
use crate::screen::{get_foreground_hwnd, get_window_title, ScreenCapturer};
use crate::uia_control::{focused_child, TextFocus, UiElementInfo};
use std::sync::{Arc, Mutex};
use windows_sys::Win32::{
    Foundation::{HWND, RECT},
    UI::WindowsAndMessaging::{GetCursorInfo, GetWindowRect, LoadCursorW, CURSORINFO, IDC_IBEAM},
};

type Point = (i32, i32);

pub fn text_pointer_at(point: Point) -> bool {
    unsafe {
        let mut cursor: CURSORINFO = std::mem::zeroed();
        cursor.cbSize = std::mem::size_of::<CURSORINFO>() as u32;
        GetCursorInfo(&mut cursor) != 0
            && !cursor.hCursor.is_null()
            && cursor.hCursor == LoadCursorW(std::ptr::null_mut(), IDC_IBEAM)
            && (cursor.ptScreenPos.x, cursor.ptScreenPos.y) == point
    }
}

#[derive(PartialEq, Debug, Clone)]
struct Context {
    window: isize,
    child: isize,
    bounds: [i32; 4],
    title: String,
}

impl Context {
    fn read(window: isize) -> Option<Self> {
        if get_foreground_hwnd() != window {
            return None;
        }
        let child = focused_child(window)?;
        let mut rect: RECT = unsafe { std::mem::zeroed() };
        if unsafe { GetWindowRect(window as HWND, &mut rect) } == 0 {
            return None;
        }
        let title = get_window_title(window);
        if title.is_empty() {
            return None;
        }
        Some(Self {
            window,
            child,
            title,
            bounds: [rect.left, rect.top, rect.right, rect.bottom],
        })
    }
}

// A visible heading identified in the full frame can be above a side
// panel, modal, or browser conversation with no searchable sidebar.
fn heading_rect([l, t, r, b]: [i32; 4], (x, y): Point, (_, field_y): Point) -> Option<[i32; 4]> {
    if !(l..r).contains(&x) || !(t..b).contains(&y) || field_y - y < 60 {
        return None;
    }
    let width = ((r - l) / 5).clamp(100, 260);
    let rect = [
        (x - width / 2).max(l),
        (y - 12).max(t),
        (x + width / 2).min(r),
        (y + 12).min(b),
    ];
    (rect[2] - rect[0] >= 80 && rect[3] - rect[1] >= 12).then_some(rect)
}

// The search edit in the sidebar gives us a DPI-independent anchor for
// the top of the adjacent conversation. Exclude the presence line and body.
fn header_rect(
    [l, t, r, b]: [i32; 4],
    [sl, st, sr, sb]: [i32; 4],
    (x, y): Point,
) -> Option<[i32; 4]> {
    let (w, h) = (r - l, b - t);
    let line = sb - st;
    if w < 420
        || h < 300
        || !(14..=90).contains(&line)
        || sl < l
        || sr <= sl
        || sr > l + w * 2 / 3
        || st < t
        || sb > t + h / 3
        || !(sr + line..r).contains(&x)
        || !(b - h / 4..b).contains(&y)
    {
        return None;
    }
    Some([
        sr + line,
        st - line / 3,
        (sr + line * 12).min(r - 10),
        st + line / 2,
    ])
}

#[derive(Debug, Clone)]
pub struct Composer {
    context: Context,
    region: [i32; 4],
    sample: Vec<u8>,
}

#[derive(Debug, PartialEq)]
pub enum Decision {
    Verified,
    Continue,
    Confirm,
    Pause,
    Block,
}

impl Composer {
    pub fn capture(
        hwnd: isize,
        point: Option<Point>,
        heading: Option<Point>,
        elements: &[UiElementInfo],
        cap: &Arc<Mutex<ScreenCapturer>>,
    ) -> Option<Self> {
        let point = point?;
        let context = Context::read(hwnd)?;
        let region = if let Some(p) = heading {
            heading_rect(context.bounds, p, point)?
        } else {
            elements
                .iter()
                .filter(|e| e.role == "Edit")
                .find_map(|e| header_rect(context.bounds, e.rect, point))?
        };
        let sample = cap.lock().ok()?.header_sample(region)?;
        // A blank strip cannot distinguish two conversations.
        let min = *sample.iter().min()?;
        let max = *sample.iter().max()?;
        if max - min < 48 {
            return None;
        }
        Some(Self {
            context,
            region,
            sample,
        })
    }

    pub fn child(&self) -> isize {
        self.context.child
    }

    fn matches(&self, context: &Context, sample: &[u8]) -> bool {
        self.context == *context
            && self.sample.len() == sample.len()
            && self
                .sample
                .iter()
                .zip(sample)
                .filter(|(a, b)| a.abs_diff(**b) > 36)
                .take(12)
                .count()
                < 12
    }

    // The pre-action screen check has already refreshed the native frame.
    pub fn current(&self, hwnd: isize, cap: &Arc<Mutex<ScreenCapturer>>) -> bool {
        let Some(context) = Context::read(hwnd) else {
            return false;
        };
        let sample = cap.lock().ok().and_then(|c| c.header_sample(self.region));
        sample.is_some_and(|s| self.matches(&context, &s))
    }
}

pub fn decide(focus: TextFocus, continuity: Option<bool>) -> Decision {
    match (focus, continuity) {
        (TextFocus::Protected, _) => Decision::Block,
        (TextFocus::LostWindow, _) | (_, Some(false)) | (TextFocus::OtherField, Some(true)) => {
            Decision::Pause
        }
        (TextFocus::Unknown, Some(true)) => Decision::Continue,
        (f, _) if f.verified() => Decision::Verified,
        _ => Decision::Confirm,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn browser_heading_without_sidebar() {
        let bounds = [80, 40, 1000, 700];
        assert!(heading_rect(bounds, (320, 230), (410, 588)).is_some());
        assert!(heading_rect(bounds, (320, 574), (410, 588)).is_none());
        assert!(heading_rect(bounds, (45, 140), (410, 588)).is_none());
    }
    #[test]
    fn chat_not_search_or_message_list() {
        let sample = |point| header_rect([450, 165, 1470, 915], [550, 210, 781, 240], point);
        assert!(sample((989, 847)).is_some());
        assert!(sample((666, 225)).is_none());
        assert!(sample((701, 483)).is_none());
        assert!(sample((661, 847)).is_none());
    }
    #[test]
    fn unknown_is_only_reusable_with_continuity() {
        assert_eq!(decide(TextFocus::Unknown, None), Decision::Confirm);
        for _ in 0..3 {
            assert_eq!(decide(TextFocus::Unknown, Some(true)), Decision::Continue);
        }
        for focus in [TextFocus::Unknown, TextFocus::Edit, TextFocus::NativeCaret] {
            assert_eq!(decide(focus, Some(false)), Decision::Pause);
        }
        assert_eq!(decide(TextFocus::OtherField, Some(true)), Decision::Pause);
        assert_eq!(decide(TextFocus::LostWindow, Some(true)), Decision::Pause);
        assert_eq!(decide(TextFocus::Protected, Some(true)), Decision::Block);
    }
    #[test]
    fn changed_header_child_or_title_invalidates_session() {
        let context = Context {
            window: 1,
            child: 2,
            bounds: [0, 0, 1000, 800],
            title: "Chat A".into(),
        };
        let chat = Composer {
            context: context.clone(),
            region: [0; 4],
            sample: vec![100; 500],
        };
        let mut pixels = chat.sample.clone();
        pixels[0] = 220;
        assert!(chat.matches(&context, &pixels));
        pixels[..16].fill(200);
        assert!(!chat.matches(&context, &pixels));
        for changed in [
            Context {
                child: 3,
                ..context.clone()
            },
            Context {
                title: "New".into(),
                ..context.clone()
            },
            Context {
                window: 4,
                ..context.clone()
            },
        ] {
            assert!(!chat.matches(&changed, &chat.sample));
        }
    }
}

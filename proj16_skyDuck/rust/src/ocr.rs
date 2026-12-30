//! Local Windows OCR. Only match a literal label, never a guessed description.
use crate::{
    app_log::log,
    screen::{get_foreground_hwnd, get_primary_monitor_rect, get_window_title, ScreenCapturer},
};
use std::{
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use windows::{
    Graphics::Imaging::{BitmapAlphaMode, BitmapPixelFormat, SoftwareBitmap},
    Media::Ocr::OcrEngine,
    Storage::Streams::DataWriter,
    Win32::System::WinRT::{RoInitialize, RoUninitialize, RO_INIT_MULTITHREADED},
};
use windows_sys::Win32::{
    Foundation::{HWND, POINT, RECT},
    UI::WindowsAndMessaging::{GetAncestor, GetWindowRect, WindowFromPoint, GA_ROOT},
};

pub type Rect = [i32; 4];
type Point = (i32, i32);
struct Line {
    text: String,
    rect: Rect,
}
fn normalize(s: &str) -> String {
    s.split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

fn recognize(pixels: &[u8], [left, top, right, bottom]: Rect) -> windows::core::Result<Vec<Line>> {
    struct Apartment;
    impl Drop for Apartment {
        fn drop(&mut self) {
            unsafe { RoUninitialize() }
        }
    }
    unsafe { RoInitialize(RO_INIT_MULTITHREADED)? };
    let _com = Apartment;
    let engine = OcrEngine::TryCreateFromUserProfileLanguages()?;
    let writer = DataWriter::new()?;
    writer.WriteBytes(pixels)?;
    let bitmap = SoftwareBitmap::CreateCopyWithAlphaFromBuffer(
        &writer.DetachBuffer()?,
        BitmapPixelFormat::Bgra8,
        right - left,
        bottom - top,
        BitmapAlphaMode::Ignore,
    )?;
    let lines = engine.RecognizeAsync(&bitmap)?.get()?.Lines()?;
    let mut output = Vec::new();
    for i in 0..lines.Size()? {
        let line = lines.GetAt(i)?;
        let words = line.Words()?;
        if words.Size()? == 0 {
            continue;
        }
        let mut rect = [right, bottom, left, top];
        for j in 0..words.Size()? {
            let b = words.GetAt(j)?.BoundingRect()?;
            rect[0] = rect[0].min(left + b.X.floor() as i32);
            rect[1] = rect[1].min(top + b.Y.floor() as i32);
            rect[2] = rect[2].max(left + (b.X + b.Width).ceil() as i32);
            rect[3] = rect[3].max(top + (b.Y + b.Height).ceil() as i32);
        }
        output.push(Line {
            text: normalize(&line.Text()?.to_string()),
            rect,
        });
    }
    Ok(output)
}

fn region(hwnd: isize, near: Option<Point>) -> Option<Rect> {
    let mut rect: RECT = unsafe { std::mem::zeroed() };
    if hwnd == 0 || unsafe { GetWindowRect(hwnd as HWND, &mut rect) } == 0 {
        return None;
    }
    let m = get_primary_monitor_rect();
    let (mut l, mut t, mut r, mut b) = (
        rect.left.max(m.left),
        rect.top.max(m.top),
        rect.right.min(m.left + m.width),
        rect.bottom.min(m.top + m.height),
    );
    if let Some((x, y)) = near {
        l = l.max(x - 310);
        r = r.min(x + 310);
        t = t.max(y - 160);
        b = b.min(y + 160);
    }
    (r - l >= 32 && b - t >= 32).then_some([l, t, r, b])
}

pub fn owns(hwnd: isize, (x, y): Point) -> bool {
    hwnd != 0
        && get_foreground_hwnd() == hwnd
        && unsafe { GetAncestor(WindowFromPoint(POINT { x, y }), GA_ROOT) as isize == hwnd }
}

fn unique(lines: &[Line], target: &str, area: Rect, near: Option<Point>) -> Option<Rect> {
    let needle = normalize(target);
    if needle.chars().filter(|c| c.is_alphanumeric()).count() < 2 || needle.len() > 180 {
        return None;
    }
    let mut matches = lines.iter().filter(|line| line.text == needle);
    let [l, t, r, b] = matches.next()?.rect;
    if matches.next().is_some()
        || l <= area[0] + 2
        || t <= area[1] + 2
        || r >= area[2] - 2
        || b >= area[3] - 2
        || b - t < 8
        || r <= l
    {
        return None;
    }
    if let Some((x, y)) = near {
        // Stay within one text row. Do not snap to another row or column.
        if !(t - 6..=b + 6).contains(&y)
            || !(l - 28..=r + 28).contains(&x)
            || b - t > 80
            || r - l > 440
        {
            return None;
        }
    }
    Some([l, t, r, b])
}

pub async fn locate(
    cap: &Arc<Mutex<ScreenCapturer>>,
    hwnd: isize,
    target: &str,
    near: Option<Point>,
) -> Option<Rect> {
    static SLOTS: tokio::sync::Semaphore = tokio::sync::Semaphore::const_new(1);
    let permit = SLOTS.try_acquire().ok()?;
    if target.trim().is_empty() || get_foreground_hwnd() != hwnd {
        return None;
    }
    let title = get_window_title(hwnd);
    let area = region(hwnd, near)?;
    let pixels = cap.clone();
    let target = target.to_owned();
    let start = Instant::now();
    let job = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        let data = pixels.lock().ok()?.ocr_crop(area)?;
        let lines = recognize(&data, area)
            .map_err(|e| log(format!("[OCR] unavailable code={:?}", e.code())))
            .ok()?;
        unique(&lines, &target, area, near)
    });
    let found = tokio::time::timeout(Duration::from_millis(1200), job)
        .await
        .ok()?
        .ok()?;
    log(format!(
        "[OCR] match={} elapsed_ms={}",
        found.is_some(),
        start.elapsed().as_millis()
    ));
    let [l, t, r, b] = found?;
    if get_window_title(hwnd) != title
        || region(hwnd, near) != Some(area)
        || !owns(hwnd, ((l + r) / 2, (t + b) / 2))
    {
        return None;
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn exact_unique_label_must_be_in_same_row_and_unclipped() {
        let area = [0, 0, 640, 320];
        let line = || Line {
            text: "anh thư".into(),
            rect: [180, 110, 247, 132],
        };
        let point = Some((190, 115));
        assert!(unique(&[line()], " Anh   Thư ", area, point).is_some());
        assert!(unique(&[line()], "Anh Thu", area, point).is_none());
        assert!(unique(&[line(), line()], "Anh Thư", area, point).is_none());
        assert!(unique(&[line()], "Anh Thư", area, Some((190, 165))).is_none());
        assert!(unique(&[line()], "Anh Thư", [179, 0, 640, 320], point).is_none());
    }
}

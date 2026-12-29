use std::collections::HashMap;
use std::ptr::null_mut;
use std::time::{Duration, Instant};

use jpeg_encoder::{ColorType, Encoder};
use windows_sys::Win32::Foundation::{HWND, POINT};
use windows_sys::Win32::Graphics::Gdi::{
    BitBlt, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, ReleaseDC,
    SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HBITMAP, HDC, HGDIOBJ,
    SRCCOPY,
};
use windows_sys::Win32::System::Threading::GetCurrentThreadId;
use windows_sys::Win32::UI::HiDpi::{
    SetProcessDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    AllowSetForegroundWindow, BringWindowToTop, GetCursorPos, GetForegroundWindow,
    GetSystemMetrics, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsIconic,
    IsWindow, IsWindowVisible, SetForegroundWindow, ShowWindow, ASFW_ANY, SM_CXSCREEN, SM_CYSCREEN,
    SW_RESTORE,
};
use windows_sys::Win32::System::Threading::AttachThreadInput;

#[derive(Debug, Clone, Copy)]
pub struct MonitorRect {
    pub left: i32,
    pub top: i32,
    pub width: i32,
    pub height: i32,
}

pub fn enable_dpi_awareness() {
    unsafe {
        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    }
}

pub fn get_primary_monitor_rect() -> MonitorRect {
    unsafe {
        let w = GetSystemMetrics(SM_CXSCREEN).max(640);
        let h = GetSystemMetrics(SM_CYSCREEN).max(480);
        MonitorRect {
            left: 0,
            top: 0,
            width: w,
            height: h,
        }
    }
}

pub fn get_foreground_hwnd() -> isize {
    unsafe { GetForegroundWindow() as isize }
}

pub fn get_window_title(hwnd: isize) -> String {
    if hwnd == 0 {
        return String::new();
    }
    unsafe {
        let h = hwnd as HWND;
        if IsWindow(h) == 0 {
            return String::new();
        }
        let len = GetWindowTextLengthW(h);
        if len <= 0 {
            return String::new();
        }
        let mut buf = vec![0u16; (len + 1) as usize];
        let written = GetWindowTextW(h, buf.as_mut_ptr(), buf.len() as i32);
        if written <= 0 {
            return String::new();
        }
        String::from_utf16_lossy(&buf[..written as usize])
            .trim()
            .to_string()
    }
}

pub fn get_active_window_title() -> String {
    get_window_title(get_foreground_hwnd())
}

pub fn force_foreground_hwnd(hwnd: isize) -> bool {
    if hwnd == 0 {
        return false;
    }
    unsafe {
        let h = hwnd as HWND;
        if IsWindow(h) == 0 {
            return false;
        }
        if IsIconic(h) != 0 {
            ShowWindow(h, SW_RESTORE);
        }
        let fg = GetForegroundWindow();
        if fg == h {
            return true;
        }

        let cur_tid = GetCurrentThreadId();
        let fg_tid = if !fg.is_null() {
            GetWindowThreadProcessId(fg, null_mut())
        } else {
            0
        };
        let tgt_tid = GetWindowThreadProcessId(h, null_mut());

        let _ = AllowSetForegroundWindow(ASFW_ANY);
        let mut attached_fg = false;
        let mut attached_tgt = false;
        if fg_tid != 0 && fg_tid != cur_tid {
            attached_fg = AttachThreadInput(cur_tid, fg_tid, 1) != 0;
        }
        if tgt_tid != 0 && tgt_tid != cur_tid && tgt_tid != fg_tid {
            attached_tgt = AttachThreadInput(cur_tid, tgt_tid, 1) != 0;
        }

        let _ = BringWindowToTop(h);
        let ok = SetForegroundWindow(h) != 0;

        if attached_tgt {
            AttachThreadInput(cur_tid, tgt_tid, 0);
        }
        if attached_fg {
            AttachThreadInput(cur_tid, fg_tid, 0);
        }
        ok
    }
}

pub fn restore_foreground_hwnd(hwnd: isize) -> bool {
    if hwnd == 0 {
        return false;
    }
    unsafe {
        let h = hwnd as HWND;
        if IsWindow(h) == 0 || IsWindowVisible(h) == 0 {
            return false;
        }
    }
    force_foreground_hwnd(hwnd)
}

pub fn get_cursor_physical() -> (i32, i32) {
    unsafe {
        let mut pt = POINT { x: 0, y: 0 };
        if GetCursorPos(&mut pt) != 0 {
            (pt.x, pt.y)
        } else {
            (0, 0)
        }
    }
}

// ============================================================================
// Compact 5x7 bitmap font for crisp zero-allocation grid & cursor labels
// ============================================================================
fn glyph_5x7(ch: char) -> [u8; 7] {
    match ch {
        '0' => [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
        '1' => [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
        '2' => [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
        '3' => [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
        '4' => [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
        '5' => [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
        '6' => [0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110],
        '7' => [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
        '8' => [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
        '9' => [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100],
        'C' => [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
        'U' => [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
        'R' => [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
        'Z' => [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
        'O' => [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
        'M' => [0b10001, 0b11011, 0b10101, 0b10001, 0b10001, 0b10001, 0b10001],
        'X' | 'x' => [0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b01010, 0b10001],
        'Y' | 'y' => [0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
        '(' => [0b00010, 0b00100, 0b01000, 0b01000, 0b01000, 0b00100, 0b00010],
        ')' => [0b01000, 0b00100, 0b00010, 0b00010, 0b00010, 0b00100, 0b01000],
        ',' => [0b00000, 0b00000, 0b00000, 0b00000, 0b00100, 0b00100, 0b01000],
        ':' => [0b00000, 0b00100, 0b00100, 0b00000, 0b00100, 0b00100, 0b00000],
        '.' => [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b01100, 0b01100],
        '[' => [0b01110, 0b01000, 0b01000, 0b01000, 0b01000, 0b01000, 0b01110],
        ']' => [0b01110, 0b00010, 0b00010, 0b00010, 0b00010, 0b00010, 0b01110],
        '-' => [0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000],
        _ => [0; 7],
    }
}

#[inline]
fn blend_px(rgb: &mut [u8], w: usize, h: usize, x: i32, y: i32, r: u8, g: u8, b: u8, a: u8) {
    if x < 0 || y < 0 || (x as usize) >= w || (y as usize) >= h {
        return;
    }
    let idx = ((y as usize) * w + (x as usize)) * 3;
    let alpha = a as u16;
    let inv = 255 - alpha;
    rgb[idx] = ((rgb[idx] as u16 * inv + r as u16 * alpha) >> 8) as u8;
    rgb[idx + 1] = ((rgb[idx + 1] as u16 * inv + g as u16 * alpha) >> 8) as u8;
    rgb[idx + 2] = ((rgb[idx + 2] as u16 * inv + b as u16 * alpha) >> 8) as u8;
}

fn fill_rect_alpha(
    rgb: &mut [u8],
    w: usize,
    h: usize,
    x0: i32,
    y0: i32,
    x1: i32,
    y1: i32,
    r: u8,
    g: u8,
    b: u8,
    a: u8,
) {
    let sx = x0.max(0).min(w as i32);
    let ex = x1.max(0).min(w as i32);
    let sy = y0.max(0).min(h as i32);
    let ey = y1.max(0).min(h as i32);
    for y in sy..ey {
        for x in sx..ex {
            blend_px(rgb, w, h, x, y, r, g, b, a);
        }
    }
}

fn draw_text_5x7(
    rgb: &mut [u8],
    w: usize,
    h: usize,
    mut x: i32,
    y: i32,
    text: &str,
    r: u8,
    g: u8,
    b: u8,
) {
    for ch in text.chars() {
        let rows = glyph_5x7(ch);
        for (ry, bits) in rows.iter().enumerate() {
            for rx in 0..5 {
                if (bits >> (4 - rx)) & 1 != 0 {
                    blend_px(rgb, w, h, x + rx, y + ry as i32, r, g, b, 255);
                }
            }
        }
        x += 6;
    }
}

fn draw_circle_outline(
    rgb: &mut [u8],
    w: usize,
    h: usize,
    cx: i32,
    cy: i32,
    radius: i32,
    r: u8,
    g: u8,
    b: u8,
) {
    let r2_min = (radius - 1) * (radius - 1);
    let r2_max = (radius + 1) * (radius + 1);
    for dy in -(radius + 1)..=(radius + 1) {
        for dx in -(radius + 1)..=(radius + 1) {
            let d2 = dx * dx + dy * dy;
            if d2 >= r2_min && d2 <= r2_max {
                blend_px(rgb, w, h, cx + dx, cy + dy, r, g, b, 240);
            }
        }
    }
}

/// Persistent Win32 GDI DIBSection screen capturer + pure Rust SIMD JPEG encoder.
pub struct ScreenCapturer {
    pub max_width: usize,
    pub jpeg_quality: u8,
    pub diff_threshold: f32,
    mon: MonitorRect,
    mem_dc: HDC,
    bitmap: HBITMAP,
    old_obj: HGDIOBJ,
    bits_ptr: *mut u8,
    raw_w: usize,
    raw_h: usize,
    last_thumb: Option<Vec<u8>>,
    grid_cache: HashMap<(usize, usize), Vec<u8>>, // RGBA pre-rendered grid
    rgb_scratch: Vec<u8>,
}

// ScreenCapturer is owned exclusively by one dedicated capture worker thread.
unsafe impl Send for ScreenCapturer {}

impl ScreenCapturer {
    pub fn new(max_width: usize, jpeg_quality: u8, diff_threshold: f32) -> Self {
        enable_dpi_awareness();
        let mon = get_primary_monitor_rect();
        let mut cap = Self {
            max_width,
            jpeg_quality,
            diff_threshold,
            mon,
            mem_dc: null_mut(),
            bitmap: null_mut(),
            old_obj: null_mut(),
            bits_ptr: null_mut(),
            raw_w: 0,
            raw_h: 0,
            last_thumb: None,
            grid_cache: HashMap::new(),
            rgb_scratch: Vec::new(),
        };
        cap.ensure_dib(mon.width as usize, mon.height as usize);
        cap
    }

    pub fn backend_label(&self) -> &'static str {
        "gdi-dib+simd-jpeg"
    }

    pub fn monitor_rect(&self) -> MonitorRect {
        self.mon
    }

    pub fn set_resolution(&mut self, max_width: usize, jpeg_quality: u8) {
        self.max_width = max_width.clamp(640, 1920);
        self.jpeg_quality = jpeg_quality.clamp(40, 95);
    }

    fn release_dib(&mut self) {
        unsafe {
            if !self.mem_dc.is_null() {
                if !self.old_obj.is_null() {
                    SelectObject(self.mem_dc, self.old_obj);
                    self.old_obj = null_mut();
                }
                if !self.bitmap.is_null() {
                    DeleteObject(self.bitmap as HGDIOBJ);
                    self.bitmap = null_mut();
                }
                DeleteDC(self.mem_dc);
                self.mem_dc = null_mut();
            }
        }
        self.bits_ptr = null_mut();
        self.raw_w = 0;
        self.raw_h = 0;
    }

    fn ensure_dib(&mut self, w: usize, h: usize) {
        if self.raw_w == w && self.raw_h == h && !self.bits_ptr.is_null() {
            return;
        }
        self.release_dib();
        unsafe {
            let screen_dc = GetDC(null_mut());
            let mem_dc = CreateCompatibleDC(screen_dc);
            let bmi = BITMAPINFO {
                bmiHeader: BITMAPINFOHEADER {
                    biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                    biWidth: w as i32,
                    biHeight: -(h as i32), // Top-down DIB
                    biPlanes: 1,
                    biBitCount: 32,
                    biCompression: BI_RGB,
                    biSizeImage: 0,
                    biXPelsPerMeter: 0,
                    biYPelsPerMeter: 0,
                    biClrUsed: 0,
                    biClrImportant: 0,
                },
                bmiColors: [std::mem::zeroed()],
            };
            let mut bits: *mut std::ffi::c_void = null_mut();
            let bmp = CreateDIBSection(screen_dc, &bmi, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
            let old = SelectObject(mem_dc, bmp as HGDIOBJ);
            ReleaseDC(null_mut(), screen_dc);

            self.mem_dc = mem_dc;
            self.bitmap = bmp;
            self.old_obj = old;
            self.bits_ptr = bits as *mut u8;
            self.raw_w = w;
            self.raw_h = h;
        }
    }

    fn grab_raw_bgra(&mut self) -> &[u8] {
        let mon = get_primary_monitor_rect();
        self.mon = mon;
        self.ensure_dib(mon.width as usize, mon.height as usize);
        unsafe {
            let screen_dc = GetDC(null_mut());
            let _ = BitBlt(
                self.mem_dc,
                0,
                0,
                mon.width,
                mon.height,
                screen_dc,
                mon.left,
                mon.top,
                SRCCOPY,
            );
            ReleaseDC(null_mut(), screen_dc);
            std::slice::from_raw_parts(self.bits_ptr, self.raw_w * self.raw_h * 4)
        }
    }

    fn make_thumb(bgra: &[u8], w: usize, h: usize) -> Vec<u8> {
        let step_x = (w / 160).max(1);
        let step_y = (h / 90).max(1);
        let mut out = Vec::with_capacity(160 * 90 * 3);
        let mut y = 0;
        while y < h {
            let row = y * w * 4;
            let mut x = 0;
            while x < w {
                let p = row + x * 4;
                out.push(bgra[p + 2]);
                out.push(bgra[p + 1]);
                out.push(bgra[p]);
                x += step_x;
            }
            y += step_y;
        }
        out
    }

    fn thumb_diff(a: &[u8], b: &[u8]) -> f32 {
        if a.len() != b.len() || a.is_empty() {
            return 999.0;
        }
        let mut sum: u64 = 0;
        for (&x, &y) in a.iter().zip(b.iter()) {
            sum += x.abs_diff(y) as u64;
        }
        sum as f32 / a.len() as f32
    }

    /// Fast fixed-point bilinear resize from BGRA directly to RGB.
    fn resize_bgra_to_rgb(
        bgra: &[u8],
        sw: usize,
        sh: usize,
        dw: usize,
        dh: usize,
        out: &mut Vec<u8>,
    ) {
        out.resize(dw * dh * 3, 0);
        let x_ratio = ((sw - 1) as u64 * 65536) / (dw.saturating_sub(1).max(1) as u64);
        let y_ratio = ((sh - 1) as u64 * 65536) / (dh.saturating_sub(1).max(1) as u64);

        for dy in 0..dh {
            let sy_fp = (dy as u64) * y_ratio;
            let sy = (sy_fp >> 16) as usize;
            let fy = (sy_fp & 0xFFFF) as u32;
            let inv_fy = 65536 - fy;
            let sy1 = (sy + 1).min(sh - 1);

            let row0 = sy * sw * 4;
            let row1 = sy1 * sw * 4;
            let dst_row = dy * dw * 3;

            for dx in 0..dw {
                let sx_fp = (dx as u64) * x_ratio;
                let sx = (sx_fp >> 16) as usize;
                let fx = (sx_fp & 0xFFFF) as u32;
                let inv_fx = 65536 - fx;
                let sx1 = (sx + 1).min(sw - 1);

                let p00 = row0 + sx * 4;
                let p10 = row0 + sx1 * 4;
                let p01 = row1 + sx * 4;
                let p11 = row1 + sx1 * 4;

                let w00 = ((inv_fx as u64 * inv_fy as u64) >> 16) as u32;
                let w10 = ((fx as u64 * inv_fy as u64) >> 16) as u32;
                let w01 = ((inv_fx as u64 * fy as u64) >> 16) as u32;
                let w11 = ((fx as u64 * fy as u64) >> 16) as u32;

                let r = (bgra[p00 + 2] as u32 * w00
                    + bgra[p10 + 2] as u32 * w10
                    + bgra[p01 + 2] as u32 * w01
                    + bgra[p11 + 2] as u32 * w11)
                    >> 16;
                let g = (bgra[p00 + 1] as u32 * w00
                    + bgra[p10 + 1] as u32 * w10
                    + bgra[p01 + 1] as u32 * w01
                    + bgra[p11 + 1] as u32 * w11)
                    >> 16;
                let b = (bgra[p00] as u32 * w00
                    + bgra[p10] as u32 * w10
                    + bgra[p01] as u32 * w01
                    + bgra[p11] as u32 * w11)
                    >> 16;

                let d = dst_row + dx * 3;
                out[d] = r as u8;
                out[d + 1] = g as u8;
                out[d + 2] = b as u8;
            }
        }
    }

    fn build_grid_overlay(w: usize, h: usize) -> Vec<u8> {
        // Pre-render sparse RGBA overlay (only non-zero alpha pixels get blended)
        let mut rgba = vec![0u8; w * h * 4];
        let mut set_px = |x: i32, y: i32, r: u8, g: u8, b: u8, a: u8| {
            if x >= 0 && y >= 0 && (x as usize) < w && (y as usize) < h {
                let i = ((y as usize) * w + (x as usize)) * 4;
                rgba[i] = r;
                rgba[i + 1] = g;
                rgba[i + 2] = b;
                rgba[i + 3] = a;
            }
        };

        for step in (50..1000).step_by(50) {
            let gx = ((w as f64) * (step as f64) / 1000.0).round() as i32;
            let gy = ((h as f64) * (step as f64) / 1000.0).round() as i32;
            let is_major = step % 100 == 0;
            // Subtle hairlines so icons & text stay crystal clear while giving an exact ruler
            let alpha = if is_major { 42 } else { 16 };

            for y in 0..h as i32 {
                set_px(gx, y, 0, 220, 255, alpha);
            }
            for x in 0..w as i32 {
                set_px(x, gy, 0, 220, 255, alpha);
            }

            if is_major {
                let label = step.to_string();
                let mut draw_tag = |bx: i32, by: i32| {
                    for dy in 0..11 {
                        for dx in 0..22 {
                            set_px(bx + dx, by + dy, 0, 0, 0, 185);
                        }
                    }
                    let mut tx = bx + 2;
                    for ch in label.chars() {
                        let rows = glyph_5x7(ch);
                        for (ry, bits) in rows.iter().enumerate() {
                            for rx in 0..5 {
                                if (bits >> (4 - rx)) & 1 != 0 {
                                    set_px(tx + rx, by + 2 + ry as i32, 0, 255, 255, 255);
                                }
                            }
                        }
                        tx += 6;
                    }
                };
                draw_tag(gx + 2, 2);
                draw_tag(gx + 2, h as i32 - 13);
                draw_tag(2, gy + 2);
                draw_tag(w as i32 - 24, gy + 2);
            }
        }
        rgba
    }

    fn apply_cached_grid(&mut self, dw: usize, dh: usize) {
        let grid = self
            .grid_cache
            .entry((dw, dh))
            .or_insert_with(|| Self::build_grid_overlay(dw, dh));

        let rgb = &mut self.rgb_scratch;
        for i in 0..(dw * dh) {
            let gi = i * 4;
            let a = grid[gi + 3] as u16;
            if a == 0 {
                continue;
            }
            let ri = i * 3;
            if a == 255 {
                rgb[ri] = grid[gi];
                rgb[ri + 1] = grid[gi + 1];
                rgb[ri + 2] = grid[gi + 2];
            } else {
                let inv = 255 - a;
                rgb[ri] = ((rgb[ri] as u16 * inv + grid[gi] as u16 * a) >> 8) as u8;
                rgb[ri + 1] = ((rgb[ri + 1] as u16 * inv + grid[gi + 1] as u16 * a) >> 8) as u8;
                rgb[ri + 2] = ((rgb[ri + 2] as u16 * inv + grid[gi + 2] as u16 * a) >> 8) as u8;
            }
        }
    }

    fn draw_cursor_on_scratch(&mut self, dw: usize, dh: usize) {
        let (cx_phys, cy_phys) = get_cursor_physical();
        let rel_x = cx_phys - self.mon.left;
        let rel_y = cy_phys - self.mon.top;
        if rel_x < 0 || rel_y < 0 || rel_x >= self.mon.width || rel_y >= self.mon.height {
            return;
        }
        let nx = ((rel_x as f64 / (self.mon.width - 1).max(1) as f64) * 1000.0).round() as i32;
        let ny = ((rel_y as f64 / (self.mon.height - 1).max(1) as f64) * 1000.0).round() as i32;
        let px = ((rel_x as f64) * (dw as f64 / self.mon.width as f64)).round() as i32;
        let py = ((rel_y as f64) * (dh as f64 / self.mon.height as f64)).round() as i32;

        let rgb = &mut self.rgb_scratch;
        draw_circle_outline(rgb, dw, dh, px, py, 11, 255, 30, 60);
        for d in -17..=17 {
            blend_px(rgb, dw, dh, px + d, py, 255, 30, 60, 240);
            blend_px(rgb, dw, dh, px, py + d, 255, 30, 60, 240);
        }

        let tag = format!("CUR({},{})", nx, ny);
        let tw = (tag.len() as i32) * 6 + 6;
        let tx = (px + 14).clamp(2, (dw as i32 - tw - 2).max(2));
        let ty = (py - 18).clamp(14, (dh as i32 - 14).max(14));
        fill_rect_alpha(rgb, dw, dh, tx - 2, ty - 2, tx + tw, ty + 10, 200, 0, 40, 225);
        draw_text_5x7(rgb, dw, dh, tx + 1, ty, &tag, 255, 255, 255);
    }

    fn encode_rgb_jpeg(rgb: &[u8], w: usize, h: usize, quality: u8) -> Result<Vec<u8>, String> {
        let mut out = Vec::with_capacity(w * h / 4);
        let encoder = Encoder::new(&mut out, quality);
        encoder
            .encode(rgb, w as u16, h as u16, ColorType::Rgb)
            .map_err(|e| format!("JPEG encode failed: {}", e))?;
        Ok(out)
    }

    fn render_current_raw_to_jpeg(
        &mut self,
        draw_grid: bool,
        draw_cursor: bool,
    ) -> Result<Vec<u8>, String> {
        let sw = self.raw_w;
        let sh = self.raw_h;
        let (dw, dh) = if sw > self.max_width {
            let ratio = self.max_width as f64 / sw as f64;
            (self.max_width, (sh as f64 * ratio).round() as usize)
        } else {
            (sw, sh)
        };

        let bgra = unsafe { std::slice::from_raw_parts(self.bits_ptr, sw * sh * 4) };
        let mut scratch = std::mem::take(&mut self.rgb_scratch);
        Self::resize_bgra_to_rgb(bgra, sw, sh, dw, dh, &mut scratch);
        self.rgb_scratch = scratch;

        if draw_grid {
            self.apply_cached_grid(dw, dh);
        }
        if draw_cursor {
            self.draw_cursor_on_scratch(dw, dh);
        }

        Self::encode_rgb_jpeg(&self.rgb_scratch, dw, dh, self.jpeg_quality)
    }

    pub fn capture_jpeg(
        &mut self,
        force: bool,
        draw_grid: bool,
        draw_cursor: bool,
    ) -> Result<Option<Vec<u8>>, String> {
        let _ = self.grab_raw_bgra();
        let sw = self.raw_w;
        let sh = self.raw_h;
        let bgra = unsafe { std::slice::from_raw_parts(self.bits_ptr, sw * sh * 4) };
        let thumb = Self::make_thumb(bgra, sw, sh);

        if !force {
            if let Some(prev) = &self.last_thumb {
                let diff = Self::thumb_diff(prev, &thumb);
                if diff < self.diff_threshold {
                    return Ok(None);
                }
            }
        }
        self.last_thumb = Some(thumb);
        Ok(Some(self.render_current_raw_to_jpeg(draw_grid, draw_cursor)?))
    }

    pub fn wait_and_capture_jpeg(
        &mut self,
        prev_window: &str,
        timeout: Duration,
        poll_interval: Duration,
        settle_time: Duration,
        draw_grid: bool,
        draw_cursor: bool,
    ) -> Result<(String, Vec<u8>), String> {
        let start = Instant::now();
        let mut changed = false;
        let mut last_change = start;

        let _ = self.grab_raw_bgra();
        let sw = self.raw_w;
        let sh = self.raw_h;
        let mut prev = {
            let bgra = unsafe { std::slice::from_raw_parts(self.bits_ptr, sw * sh * 4) };
            Self::make_thumb(bgra, sw, sh)
        };
        std::thread::sleep(Duration::from_millis(35).min(poll_interval));

        let mut reason = "timeout";
        while start.elapsed() < timeout {
            if !prev_window.is_empty() {
                let cur_win = get_active_window_title();
                if !cur_win.is_empty() && cur_win != prev_window {
                    std::thread::sleep(settle_time);
                    let _ = self.grab_raw_bgra();
                    reason = "window_changed";
                    break;
                }
            }

            let _ = self.grab_raw_bgra();
            let curr = {
                let bgra =
                    unsafe { std::slice::from_raw_parts(self.bits_ptr, self.raw_w * self.raw_h * 4) };
                Self::make_thumb(bgra, self.raw_w, self.raw_h)
            };
            let diff = Self::thumb_diff(&prev, &curr);
            prev = curr;

            if diff >= self.diff_threshold {
                changed = true;
                last_change = Instant::now();
            } else if changed && last_change.elapsed() >= settle_time {
                reason = "screen_changed";
                break;
            }
            std::thread::sleep(poll_interval);
        }

        if reason == "timeout" && changed {
            reason = "screen_changed";
        }
        self.last_thumb = Some(prev);
        let jpg = self.render_current_raw_to_jpeg(draw_grid, draw_cursor)?;
        Ok((reason.to_string(), jpg))
    }

    pub fn capture_zoom_jpeg(
        &mut self,
        cx_1000: f64,
        cy_1000: f64,
        span: f64,
        output_width: usize,
    ) -> Result<(Vec<u8>, [i32; 4], [i32; 4]), String> {
        let _ = self.grab_raw_bgra();
        let mw = self.raw_w;
        let mh = self.raw_h;

        let half = (span / 2.0).clamp(30.0, 250.0);
        let width_n = half * 2.0;
        let x0_n = (cx_1000 - half).clamp(0.0, 1000.0 - width_n).round() as i32;
        let y0_n = (cy_1000 - half).clamp(0.0, 1000.0 - width_n).round() as i32;
        let x1_n = (x0_n as f64 + width_n).round() as i32;
        let y1_n = (y0_n as f64 + width_n).round() as i32;

        let px0 = ((x0_n as f64 / 1000.0) * mw as f64).round() as usize;
        let py0 = ((y0_n as f64 / 1000.0) * mh as f64).round() as usize;
        let px1 = (((x1_n as f64 / 1000.0) * mw as f64).round() as usize)
            .clamp(px0 + 16, mw);
        let py1 = (((y1_n as f64 / 1000.0) * mh as f64).round() as usize)
            .clamp(py0 + 16, mh);

        let cw = px1 - px0;
        let ch = py1 - py0;
        let out_w = output_width.max(320);
        let out_h = ((ch as f64 * (out_w as f64 / cw as f64)).round() as usize).max(120);

        let bgra = unsafe { std::slice::from_raw_parts(self.bits_ptr, mw * mh * 4) };
        let mut crop_bgra = vec![0u8; cw * ch * 4];
        for row in 0..ch {
            let src_off = ((py0 + row) * mw + px0) * 4;
            let dst_off = row * cw * 4;
            crop_bgra[dst_off..dst_off + cw * 4]
                .copy_from_slice(&bgra[src_off..src_off + cw * 4]);
        }

        let mut zoomed = Vec::new();
        Self::resize_bgra_to_rgb(&crop_bgra, cw, ch, out_w, out_h, &mut zoomed);

        // Draw global 0..1000 grid on the zoomed crop
        let span_x = (x1_n - x0_n).max(1) as f64;
        let span_y = (y1_n - y0_n).max(1) as f64;
        let step = if x1_n - x0_n <= 220 { 20 } else { 25 };

        let gx_to_px = |gx: f64| -> i32 { (((gx - x0_n as f64) / span_x) * out_w as f64).round() as i32 };
        let gy_to_px = |gy: f64| -> i32 { (((gy - y0_n as f64) / span_y) * out_h as f64).round() as i32 };

        let first_x = ((x0_n + step - 1) / step) * step;
        for gx in (first_x..x1_n).step_by(step as usize) {
            let lx = gx_to_px(gx as f64);
            for y in 0..out_h as i32 {
                blend_px(&mut zoomed, out_w, out_h, lx, y, 0, 235, 255, 110);
            }
            let lbl = gx.to_string();
            fill_rect_alpha(&mut zoomed, out_w, out_h, lx + 1, 16, lx + 23, 27, 0, 0, 0, 200);
            draw_text_5x7(&mut zoomed, out_w, out_h, lx + 3, 18, &lbl, 0, 255, 255);
            fill_rect_alpha(&mut zoomed, out_w, out_h, lx + 1, out_h as i32 - 13, lx + 23, out_h as i32 - 2, 0, 0, 0, 200);
            draw_text_5x7(&mut zoomed, out_w, out_h, lx + 3, out_h as i32 - 11, &lbl, 0, 255, 255);
        }

        let first_y = ((y0_n + step - 1) / step) * step;
        for gy in (first_y..y1_n).step_by(step as usize) {
            let ly = gy_to_px(gy as f64);
            for x in 0..out_w as i32 {
                blend_px(&mut zoomed, out_w, out_h, x, ly, 0, 235, 255, 110);
            }
            let lbl = gy.to_string();
            fill_rect_alpha(&mut zoomed, out_w, out_h, 2, ly + 1, 24, ly + 12, 0, 0, 0, 200);
            draw_text_5x7(&mut zoomed, out_w, out_h, 4, ly + 3, &lbl, 0, 255, 255);
            fill_rect_alpha(&mut zoomed, out_w, out_h, out_w as i32 - 24, ly + 1, out_w as i32 - 2, ly + 12, 0, 0, 0, 200);
            draw_text_5x7(&mut zoomed, out_w, out_h, out_w as i32 - 22, ly + 3, &lbl, 0, 255, 255);
        }

        // Top banner reminding global coordinates
        fill_rect_alpha(&mut zoomed, out_w, out_h, 0, 0, out_w as i32, 14, 12, 20, 32, 230);
        let banner = format!("ZOOM X:[{}..{}] Y:[{}..{}]", x0_n, x1_n, y0_n, y1_n);
        draw_text_5x7(&mut zoomed, out_w, out_h, 6, 4, &banner, 56, 189, 248);

        let q = (self.jpeg_quality + 8).clamp(72, 85);
        let jpg = Self::encode_rgb_jpeg(&zoomed, out_w, out_h, q)?;
        let crop_norm = [x0_n, y0_n, x1_n, y1_n];
        let crop_px = [
            self.mon.left + px0 as i32,
            self.mon.top + py0 as i32,
            self.mon.left + px1 as i32,
            self.mon.top + py1 as i32,
        ];
        Ok((jpg, crop_norm, crop_px))
    }

    /// Clean 1:1 zoomed crop WITHOUT grid lines or banner so Gemini's native 0..1000
    /// bounding-box grounding can lock onto small buttons/icons with ~3-5px precision.
    /// Returns `(jpeg_bytes, exact_global_crop_norm [x0, y0, x1, y1], crop_px [left, top, right, bottom])`.
    pub fn capture_clean_crop_jpeg(
        &mut self,
        cx_1000: f64,
        cy_1000: f64,
        span: f64,
        output_width: usize,
    ) -> Result<(Vec<u8>, [f64; 4], [i32; 4]), String> {
        let _ = self.grab_raw_bgra();
        let mw = self.raw_w;
        let mh = self.raw_h;

        let half = (span / 2.0).clamp(40.0, 260.0);
        let width_n = half * 2.0;
        let x0_n = (cx_1000 - half).clamp(0.0, 1000.0 - width_n);
        let y0_n = (cy_1000 - half).clamp(0.0, 1000.0 - width_n);
        let x1_n = (x0_n + width_n).min(1000.0);
        let y1_n = (y0_n + width_n).min(1000.0);

        let px0 = ((x0_n / 1000.0) * (mw - 1).max(1) as f64).round() as usize;
        let py0 = ((y0_n / 1000.0) * (mh - 1).max(1) as f64).round() as usize;
        let px1 = (((x1_n / 1000.0) * (mw - 1).max(1) as f64).round() as usize + 1)
            .clamp(px0 + 16, mw);
        let py1 = (((y1_n / 1000.0) * (mh - 1).max(1) as f64).round() as usize + 1)
            .clamp(py0 + 16, mh);

        let cw = px1 - px0;
        let ch = py1 - py0;
        let out_w = output_width.max(320);
        let out_h = ((ch as f64 * (out_w as f64 / cw as f64)).round() as usize).max(120);

        let bgra = unsafe { std::slice::from_raw_parts(self.bits_ptr, mw * mh * 4) };
        let mut crop_bgra = vec![0u8; cw * ch * 4];
        for row in 0..ch {
            let src_off = ((py0 + row) * mw + px0) * 4;
            let dst_off = row * cw * 4;
            crop_bgra[dst_off..dst_off + cw * 4]
                .copy_from_slice(&bgra[src_off..src_off + cw * 4]);
        }

        let mut zoomed = Vec::new();
        Self::resize_bgra_to_rgb(&crop_bgra, cw, ch, out_w, out_h, &mut zoomed);

        let jpg = Self::encode_rgb_jpeg(&zoomed, out_w, out_h, 84)?;
        let exact_norm = [
            (px0 as f64 / (mw - 1).max(1) as f64) * 1000.0,
            (py0 as f64 / (mh - 1).max(1) as f64) * 1000.0,
            ((px1 - 1) as f64 / (mw - 1).max(1) as f64) * 1000.0,
            ((py1 - 1) as f64 / (mh - 1).max(1) as f64) * 1000.0,
        ];
        let crop_px = [
            self.mon.left + px0 as i32,
            self.mon.top + py0 as i32,
            self.mon.left + px1 as i32,
            self.mon.top + py1 as i32,
        ];
        Ok((jpg, exact_norm, crop_px))
    }
}

impl Drop for ScreenCapturer {
    fn drop(&mut self) {
        self.release_dib();
    }
}

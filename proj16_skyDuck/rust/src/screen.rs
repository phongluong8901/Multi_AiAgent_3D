use std::collections::HashMap;
use std::ptr::null_mut;
use std::time::{Duration, Instant};

use jpeg_encoder::{ColorType, Encoder};
use windows::core::Interface;
use windows::Win32::Foundation::HMODULE;
use windows::Win32::Graphics::Direct3D::{D3D_DRIVER_TYPE_HARDWARE, D3D_FEATURE_LEVEL_11_0};
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, ID3D11DeviceContext, ID3D11Texture2D, D3D11_CPU_ACCESS_READ,
    D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_MAPPED_SUBRESOURCE, D3D11_MAP_READ, D3D11_SDK_VERSION,
    D3D11_TEXTURE2D_DESC, D3D11_USAGE_STAGING,
};
use windows::Win32::Graphics::Dxgi::Common::{DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC};
use windows::Win32::Graphics::Dxgi::{
    IDXGIDevice, IDXGIOutput1, IDXGIOutputDuplication, IDXGIResource, DXGI_ERROR_ACCESS_LOST,
    DXGI_ERROR_WAIT_TIMEOUT, DXGI_OUTDUPL_FRAME_INFO,
};
use windows_sys::Win32::Foundation::{HWND, POINT};
use windows_sys::Win32::Graphics::Gdi::{
    BitBlt, CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, ReleaseDC,
    SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS, HBITMAP, HDC, HGDIOBJ,
    SRCCOPY,
};
use windows_sys::Win32::System::Threading::AttachThreadInput;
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
        '0' => [
            0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110,
        ],
        '1' => [
            0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110,
        ],
        '2' => [
            0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111,
        ],
        '3' => [
            0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110,
        ],
        '4' => [
            0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010,
        ],
        '5' => [
            0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110,
        ],
        '6' => [
            0b01110, 0b10000, 0b11110, 0b10001, 0b10001, 0b10001, 0b01110,
        ],
        '7' => [
            0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000,
        ],
        '8' => [
            0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110,
        ],
        '9' => [
            0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100,
        ],
        'C' => [
            0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110,
        ],
        'U' => [
            0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110,
        ],
        'R' => [
            0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001,
        ],
        'Z' => [
            0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111,
        ],
        'O' => [
            0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110,
        ],
        'M' => [
            0b10001, 0b11011, 0b10101, 0b10001, 0b10001, 0b10001, 0b10001,
        ],
        'X' | 'x' => [
            0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b01010, 0b10001,
        ],
        'Y' | 'y' => [
            0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100,
        ],
        '(' => [
            0b00010, 0b00100, 0b01000, 0b01000, 0b01000, 0b00100, 0b00010,
        ],
        ')' => [
            0b01000, 0b00100, 0b00010, 0b00010, 0b00010, 0b00100, 0b01000,
        ],
        ',' => [
            0b00000, 0b00000, 0b00000, 0b00000, 0b00100, 0b00100, 0b01000,
        ],
        ':' => [
            0b00000, 0b00100, 0b00100, 0b00000, 0b00100, 0b00100, 0b00000,
        ],
        '.' => [
            0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b01100, 0b01100,
        ],
        '[' => [
            0b01110, 0b01000, 0b01000, 0b01000, 0b01000, 0b01000, 0b01110,
        ],
        ']' => [
            0b01110, 0b00010, 0b00010, 0b00010, 0b00010, 0b00010, 0b01110,
        ],
        '-' => [
            0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000,
        ],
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

/// Hardware-accelerated DXGI Desktop Duplication capturer (<10ms GPU frame capture on Windows).
struct DxgiDuplicator {
    _device: ID3D11Device,
    context: ID3D11DeviceContext,
    dupl: IDXGIOutputDuplication,
    staging: ID3D11Texture2D,
    width: usize,
    height: usize,
    has_frame: bool,
}

impl DxgiDuplicator {
    fn try_new() -> Result<Self, String> {
        unsafe {
            let mut device: Option<ID3D11Device> = None;
            let mut context: Option<ID3D11DeviceContext> = None;
            D3D11CreateDevice(
                None,
                D3D_DRIVER_TYPE_HARDWARE,
                HMODULE(null_mut()),
                D3D11_CREATE_DEVICE_BGRA_SUPPORT,
                Some(&[D3D_FEATURE_LEVEL_11_0]),
                D3D11_SDK_VERSION,
                Some(&mut device),
                None,
                Some(&mut context),
            )
            .map_err(|e| format!("D3D11CreateDevice: {}", e))?;

            let device = device.ok_or_else(|| "D3D11 device null".to_string())?;
            let context = context.ok_or_else(|| "D3D11 context null".to_string())?;

            let dxgi_dev: IDXGIDevice = device
                .cast()
                .map_err(|e| format!("cast IDXGIDevice: {}", e))?;
            let adapter = dxgi_dev
                .GetAdapter()
                .map_err(|e| format!("GetAdapter: {}", e))?;
            let output = adapter
                .EnumOutputs(0)
                .map_err(|e| format!("EnumOutputs(0): {}", e))?;
            let output1: IDXGIOutput1 = output
                .cast()
                .map_err(|e| format!("cast IDXGIOutput1: {}", e))?;
            let desc = output1.GetDesc().map_err(|e| format!("GetDesc: {}", e))?;
            let width =
                (desc.DesktopCoordinates.right - desc.DesktopCoordinates.left).max(1) as usize;
            let height =
                (desc.DesktopCoordinates.bottom - desc.DesktopCoordinates.top).max(1) as usize;

            let dupl = output1
                .DuplicateOutput(&device)
                .map_err(|e| format!("DuplicateOutput: {}", e))?;

            let tex_desc = D3D11_TEXTURE2D_DESC {
                Width: width as u32,
                Height: height as u32,
                MipLevels: 1,
                ArraySize: 1,
                Format: DXGI_FORMAT_B8G8R8A8_UNORM,
                SampleDesc: DXGI_SAMPLE_DESC {
                    Count: 1,
                    Quality: 0,
                },
                Usage: D3D11_USAGE_STAGING,
                BindFlags: 0,
                CPUAccessFlags: D3D11_CPU_ACCESS_READ.0 as u32,
                MiscFlags: 0,
            };
            let mut staging: Option<ID3D11Texture2D> = None;
            device
                .CreateTexture2D(&tex_desc, None, Some(&mut staging))
                .map_err(|e| format!("CreateTexture2D: {}", e))?;
            let staging = staging.ok_or_else(|| "staging texture null".to_string())?;

            Ok(Self {
                _device: device,
                context,
                dupl,
                staging,
                width,
                height,
                has_frame: false,
            })
        }
    }

    /// Captures latest GPU frame into `dst_bgra` (`width * height * 4`).
    /// Returns `Ok(true)` if a fresh frame was copied, `Ok(false)` if desktop was unchanged (0ms cache hit!).
    fn grab_into(
        &mut self,
        dst_bgra: &mut [u8],
        expected_w: usize,
        expected_h: usize,
    ) -> Result<bool, String> {
        if self.width != expected_w || self.height != expected_h {
            return Err("resolution_changed".into());
        }
        unsafe {
            let mut info = DXGI_OUTDUPL_FRAME_INFO::default();
            let mut resource: Option<IDXGIResource> = None;
            let timeout_ms = if self.has_frame { 8 } else { 40 };
            match self
                .dupl
                .AcquireNextFrame(timeout_ms, &mut info, &mut resource)
            {
                Ok(()) => {
                    let res = (|| -> Result<bool, String> {
                        let res_obj = resource.ok_or_else(|| "null dxgi resource".to_string())?;
                        let tex: ID3D11Texture2D = res_obj
                            .cast()
                            .map_err(|e| format!("cast ID3D11Texture2D: {}", e))?;
                        self.context.CopyResource(&self.staging, &tex);

                        let mut mapped = D3D11_MAPPED_SUBRESOURCE::default();
                        self.context
                            .Map(&self.staging, 0, D3D11_MAP_READ, 0, Some(&mut mapped))
                            .map_err(|e| format!("Map staging: {}", e))?;

                        let row_bytes = self.width * 4;
                        let pitch = mapped.RowPitch as usize;
                        let src_base = mapped.pData as *const u8;
                        if pitch == row_bytes {
                            std::ptr::copy_nonoverlapping(
                                src_base,
                                dst_bgra.as_mut_ptr(),
                                row_bytes * self.height,
                            );
                        } else {
                            for y in 0..self.height {
                                std::ptr::copy_nonoverlapping(
                                    src_base.add(y * pitch),
                                    dst_bgra.as_mut_ptr().add(y * row_bytes),
                                    row_bytes,
                                );
                            }
                        }
                        self.context.Unmap(&self.staging, 0);
                        self.has_frame = true;
                        Ok(true)
                    })();
                    let _ = self.dupl.ReleaseFrame();
                    res
                }
                Err(e) if e.code() == DXGI_ERROR_WAIT_TIMEOUT => {
                    if self.has_frame {
                        Ok(false)
                    } else {
                        Err("initial_timeout".into())
                    }
                }
                Err(e) if e.code() == DXGI_ERROR_ACCESS_LOST => Err("access_lost".into()),
                Err(e) => Err(format!("AcquireNextFrame: {}", e)),
            }
        }
    }
}

/// Persistent GPU (DXGI Desktop Duplication) + GDI DIBSection fallback capturer + pure Rust SIMD JPEG encoder.
pub struct ScreenCapturer {
    pub max_width: usize,
    pub jpeg_quality: u8,
    pub diff_threshold: f32,
    mon: MonitorRect,
    dxgi: Option<DxgiDuplicator>,
    dxgi_disabled: bool,
    mem_dc: HDC,
    bitmap: HBITMAP,
    old_obj: HGDIOBJ,
    bits_ptr: *mut u8,
    raw_w: usize,
    raw_h: usize,
    last_thumb: Option<Vec<u8>>,
    grid_cache: HashMap<(usize, usize), Vec<(usize, [u8; 4])>>, // non-transparent grid pixels
    rgb_scratch: Vec<u8>,
}

// ScreenCapturer is owned exclusively by one dedicated capture worker thread.
unsafe impl Send for ScreenCapturer {}

impl ScreenCapturer {
    pub fn new(max_width: usize, jpeg_quality: u8, diff_threshold: f32) -> Self {
        enable_dpi_awareness();
        let mon = get_primary_monitor_rect();
        let force_gdi = std::env::var("SKYD_CAPTURE_BACKEND")
            .unwrap_or_default()
            .eq_ignore_ascii_case("gdi");
        let dxgi = if force_gdi {
            None
        } else {
            match DxgiDuplicator::try_new() {
                Ok(d) => Some(d),
                Err(_) => None,
            }
        };
        let mut cap = Self {
            max_width,
            jpeg_quality,
            diff_threshold,
            mon,
            dxgi,
            dxgi_disabled: force_gdi,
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
        if self.dxgi.is_some() {
            "dxgi-gpu+simd"
        } else {
            "gdi-dib+simd"
        }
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
        let w = mon.width as usize;
        let h = mon.height as usize;
        self.ensure_dib(w, h);

        // Fast path: DXGI Desktop Duplication (GPU DMA, <10ms or 0ms if unchanged!)
        if let Some(ref mut dxgi) = self.dxgi {
            let dst = unsafe { std::slice::from_raw_parts_mut(self.bits_ptr, w * h * 4) };
            match dxgi.grab_into(dst, w, h) {
                Ok(_) => return unsafe { std::slice::from_raw_parts(self.bits_ptr, w * h * 4) },
                Err(ref err) if err == "initial_timeout" => {
                    // Desktop hasn't painted a new frame yet; prime buffer once via GDI and keep DXGI alive!
                    self.grab_gdi_into_dib(mon);
                    if let Some(ref mut d) = self.dxgi {
                        d.has_frame = true;
                    }
                    return unsafe { std::slice::from_raw_parts(self.bits_ptr, w * h * 4) };
                }
                Err(_) => {
                    // Access lost (e.g. UAC / mode change): drop and recreate DXGI once
                    self.dxgi = None;
                    if !self.dxgi_disabled {
                        if let Ok(new_d) = DxgiDuplicator::try_new() {
                            self.dxgi = Some(new_d);
                        }
                    }
                }
            }
        }

        // Reliable fallback: Win32 GDI DIBSection
        self.grab_gdi_into_dib(mon);
        unsafe { std::slice::from_raw_parts(self.bits_ptr, self.raw_w * self.raw_h * 4) }
    }

    fn grab_gdi_into_dib(&self, mon: MonitorRect) {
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
        }
    }

    fn make_thumb(bgra: &[u8], w: usize, h: usize) -> Vec<u8> {
        let step_x = (w / 160).max(1);
        let step_y = (h / 90).max(1);
        let mut out = Vec::with_capacity(w.div_ceil(step_x) * h.div_ceil(step_y) * 3);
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

    // Local changes such as a menu or a focused field are often invisible
    // in the whole-screen mean. Ignore isolated pixel/caret noise.
    fn changed_region(a: &[u8], b: &[u8], stride: usize) -> bool {
        if a.len() != b.len() || stride == 0 {
            return true;
        }
        for row in a.chunks(stride * 3 * 6).zip(b.chunks(stride * 3 * 6)) {
            for x in (0..stride).step_by(8) {
                let mut votes = 0;
                for (r1, r2) in row.0.chunks(stride * 3).zip(row.1.chunks(stride * 3)) {
                    for col in x..(x + 8).min(stride) {
                        let i = col * 3;
                        if r1[i].abs_diff(r2[i]) > 28
                            || r1[i + 1].abs_diff(r2[i + 1]) > 28
                            || r1[i + 2].abs_diff(r2[i + 2]) > 28
                        {
                            votes += 1;
                            if votes >= 12 {
                                return true;
                            }
                        }
                    }
                }
            }
        }
        false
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
        if (sw, sh) == (dw, dh) {
            for (src, dst) in bgra.chunks_exact(4).zip(out.chunks_exact_mut(3)) {
                dst.copy_from_slice(&[src[2], src[1], src[0]]);
            }
            return;
        }
        // Precompute horizontal offsets once per frame. Q8 weights keep all
        // products in u32 and align the outer pixels with norm_to_pixel.
        let coord = |i: usize, src: usize, dst: usize| {
            let fp = (i as u64 * (src - 1) as u64 * 256 + (dst - 1) as u64 / 2)
                / (dst - 1).max(1) as u64;
            ((fp / 256) as usize, (fp % 256) as u32)
        };
        let cols: Vec<_> = (0..dw)
            .map(|i| {
                let (x, fx) = coord(i, sw, dw);
                (x * 4, (x + 1).min(sw - 1) * 4, fx)
            })
            .collect();
        for (j, line) in out.chunks_exact_mut(dw * 3).enumerate() {
            let (y, fy) = coord(j, sh, dh);
            let top = &bgra[y * sw * 4..][..sw * 4];
            let bot = &bgra[(y + 1).min(sh - 1) * sw * 4..][..sw * 4];
            for (dst, &(a, b, fx)) in line.chunks_exact_mut(3).zip(&cols) {
                let wa = (256 - fx) * (256 - fy);
                let wb = fx * (256 - fy);
                let wc = (256 - fx) * fy;
                let wd = fx * fy;
                let mix = |c: usize| {
                    ((top[a + c] as u32 * wa
                        + top[b + c] as u32 * wb
                        + bot[a + c] as u32 * wc
                        + bot[b + c] as u32 * wd
                        + 32768)
                        >> 16) as u8
                };
                dst.copy_from_slice(&[mix(2), mix(1), mix(0)]);
            }
        }
    }

    fn build_grid_overlay(w: usize, h: usize) -> Vec<(usize, [u8; 4])> {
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
            let gx = (((w - 1) as f64) * (step as f64) / 1000.0).round() as i32;
            let gy = (((h - 1) as f64) * (step as f64) / 1000.0).round() as i32;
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
        rgba.chunks_exact(4)
            .enumerate()
            .filter(|(_, p)| p[3] != 0)
            .map(|(i, p)| (i * 3, [p[0], p[1], p[2], p[3]]))
            .collect()
    }

    fn apply_cached_grid(&mut self, dw: usize, dh: usize) {
        let grid = self
            .grid_cache
            .entry((dw, dh))
            .or_insert_with(|| Self::build_grid_overlay(dw, dh));
        for &(offset, [r, g, b, a]) in grid.iter() {
            let pixel = &mut self.rgb_scratch[offset..offset + 3];
            if a == 255 {
                pixel.copy_from_slice(&[r, g, b]);
                continue;
            }
            let a = u16::from(a);
            for (channel, value) in pixel.iter_mut().zip([r, g, b]) {
                *channel = ((u16::from(*channel) * (255 - a) + u16::from(value) * a) >> 8) as u8;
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
        fill_rect_alpha(
            rgb,
            dw,
            dh,
            tx - 2,
            ty - 2,
            tx + tw,
            ty + 10,
            200,
            0,
            40,
            225,
        );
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

    /// Draws crisp Visual Set-of-Mark (`#id`) badges on top of the current captured RGB frame
    /// for discovered Windows UIA elements, then encodes to JPEG.
    pub fn render_current_with_som_jpeg(
        &mut self,
        draw_grid: bool,
        draw_cursor: bool,
        width_limit: usize,
        som_marks: &[(usize, i32, i32)], // (id, phys_x, phys_y)
    ) -> Result<Vec<u8>, String> {
        let width_limit = self.max_width.min(width_limit);
        let sw = self.raw_w;
        let sh = self.raw_h;
        let (dw, dh) = if sw > width_limit {
            let ratio = width_limit as f64 / sw as f64;
            (width_limit, (sh as f64 * ratio).round() as usize)
        } else {
            (sw, sh)
        };

        if width_limit == self.max_width && !draw_cursor && !som_marks.is_empty() {
            crate::app_log::log(format!("[FRAME] raw={sw}x{sh} encoded={dw}x{dh}"));
        }
        let bgra = unsafe { std::slice::from_raw_parts(self.bits_ptr, sw * sh * 4) };
        let mut scratch = std::mem::take(&mut self.rgb_scratch);
        Self::resize_bgra_to_rgb(bgra, sw, sh, dw, dh, &mut scratch);
        self.rgb_scratch = scratch;

        if draw_grid {
            self.apply_cached_grid(dw, dh);
        }

        // Keep the control center visible. A short leader connects each badge to its target.
        if !som_marks.is_empty() {
            let sx = (dw - 1) as f64 / (self.mon.width - 1).max(1) as f64;
            let sy = (dh - 1) as f64 / (self.mon.height - 1).max(1) as f64;
            let rgb = &mut self.rgb_scratch;
            for &(id, px_phys, py_phys) in som_marks {
                let lx = (((px_phys - self.mon.left) as f64) * sx).round() as i32;
                let ly = (((py_phys - self.mon.top) as f64) * sy).round() as i32;
                if lx < 4 || ly < 4 || lx >= dw as i32 - 4 || ly >= dh as i32 - 4 {
                    continue;
                }
                let tag = format!("{}", id);
                let tw = (tag.len() as i32) * 6 + 4;
                let bx = (lx - tw / 2).clamp(2, (dw as i32 - tw - 2).max(2));
                let by = if ly >= 20 { ly - 17 } else { ly + 7 };
                for dy in 1..7 {
                    let y = if by < ly { ly - dy } else { ly + dy };
                    blend_px(rgb, dw, dh, lx, y, 245, 158, 11, 210);
                }
                fill_rect_alpha(
                    rgb,
                    dw,
                    dh,
                    bx - 1,
                    by - 1,
                    bx + tw,
                    by + 10,
                    245,
                    158,
                    11,
                    210,
                );
                draw_text_5x7(rgb, dw, dh, bx + 1, by + 1, &tag, 10, 14, 22);
            }
        }

        if draw_cursor {
            self.draw_cursor_on_scratch(dw, dh);
        }

        Self::encode_rgb_jpeg(&self.rgb_scratch, dw, dh, self.jpeg_quality)
    }

    /// Snapshots current screen thumbnail as baseline for `wait_for_screen_change`.
    pub fn reset_diff_baseline(&mut self) {
        let _ = self.grab_raw_bgra();
        let sw = self.raw_w;
        let sh = self.raw_h;
        let bgra = unsafe { std::slice::from_raw_parts(self.bits_ptr, sw * sh * 4) };
        self.last_thumb = Some(Self::make_thumb(bgra, sw, sh));
    }

    // Compare only a requested area of the thumbnail. A blinking caret or
    // unrelated animation outside the area should not wake the planner.
    pub fn watched_change(&mut self, area: Option<[usize; 4]>) -> bool {
        let _ = self.grab_raw_bgra();
        let (w, h) = (self.raw_w, self.raw_h);
        let pixels = unsafe { std::slice::from_raw_parts(self.bits_ptr, w * h * 4) };
        let current = Self::make_thumb(pixels, w, h);
        let Some(base) = self.last_thumb.as_deref() else {
            return false;
        };
        Self::watch_diff(base, &current, w.div_ceil((w / 160).max(1)), area)
    }

    fn watch_diff(a: &[u8], b: &[u8], stride: usize, area: Option<[usize; 4]>) -> bool {
        if stride == 0 || a.len() != b.len() || a.is_empty() {
            return true;
        }
        let Some([x0, y0, x1, y1]) = area else {
            return Self::thumb_diff(a, b) >= 0.85;
        };
        let rows = a.len() / (stride * 3);
        let l = stride * x0 / 1000;
        let r = (stride * x1).div_ceil(1000).min(stride);
        let mut votes = 0;
        for row in (rows * y0 / 1000)..(rows * y1).div_ceil(1000).min(rows) {
            for col in l..r {
                let i = (row * stride + col) * 3;
                if (0..3).any(|c| a[i + c].abs_diff(b[i + c]) >= 36) {
                    votes += 1;
                    if votes >= 7 {
                        return true;
                    }
                }
            }
        }
        false
    }

    pub fn compare_frame(&mut self, target: Option<(i32, i32)>) -> (f32, bool) {
        let _ = self.grab_raw_bgra();
        let sw = self.raw_w;
        let sh = self.raw_h;
        let bgra = unsafe { std::slice::from_raw_parts(self.bits_ptr, sw * sh * 4) };
        let curr = Self::make_thumb(bgra, sw, sh);
        let Some(prev) = self.last_thumb.as_deref() else {
            return (0., false);
        };
        let moved = target.is_some_and(|(px, py)| {
            let dx = (sw / 160).max(1);
            let dy = (sh / 90).max(1);
            let x = (px - self.mon.left).max(0) as usize / dx;
            let y = (py - self.mon.top).max(0) as usize / dy;
            Self::patch_changed(prev, &curr, sw.div_ceil(dx), x, y)
        });
        (Self::thumb_diff(prev, &curr), moved)
    }

    fn patch_changed(before: &[u8], after: &[u8], cols: usize, x: usize, y: usize) -> bool {
        if before.len() != after.len() || cols == 0 {
            return true;
        }
        let rows = before.len() / (cols * 3);
        if x >= cols || y >= rows {
            return true;
        }
        let mut votes = 0;
        for j in y.saturating_sub(2)..(y + 3).min(rows) {
            for i in x.saturating_sub(3)..(x + 4).min(cols) {
                let offset = (j * cols + i) * 3;
                if (0..3).any(|k| before[offset + k].abs_diff(after[offset + k]) >= 40) {
                    votes += 1;
                    if votes >= 6 {
                        return true;
                    }
                }
            }
        }
        false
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
        Ok(Some(
            self.render_current_raw_to_jpeg(draw_grid, draw_cursor)?,
        ))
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
        let reason = self.wait_raw(prev_window, timeout, poll_interval, settle_time);
        Ok((
            reason,
            self.render_current_raw_to_jpeg(draw_grid, draw_cursor)?,
        ))
    }

    pub fn wait_raw(
        &mut self,
        prev_window: &str,
        timeout: Duration,
        poll_interval: Duration,
        settle_time: Duration,
    ) -> String {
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
        let stride = sw.div_ceil((sw / 160).max(1));
        // A fast app may have finished repainting before the first poll.
        if self.last_thumb.as_ref().is_some_and(|old| {
            Self::thumb_diff(old, &prev) >= self.diff_threshold
                || Self::changed_region(old, &prev, stride)
        }) {
            changed = true;
        }
        std::thread::sleep(Duration::from_millis(35).min(poll_interval));

        let mut reason = "timeout";
        let mut switched = false;
        while start.elapsed() < timeout {
            if !prev_window.is_empty() {
                let cur_win = get_active_window_title();
                if !cur_win.is_empty() && cur_win != prev_window {
                    switched = true;
                }
            }

            let _ = self.grab_raw_bgra();
            let curr = {
                let bgra = unsafe {
                    std::slice::from_raw_parts(self.bits_ptr, self.raw_w * self.raw_h * 4)
                };
                Self::make_thumb(bgra, self.raw_w, self.raw_h)
            };
            let differs = Self::thumb_diff(&prev, &curr) >= self.diff_threshold
                || (self.raw_w == sw && Self::changed_region(&prev, &curr, stride));
            prev = curr;
            if differs {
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
        if switched && changed {
            "window_changed".to_owned()
        } else {
            reason.to_string()
        }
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
        let px1 = (((x1_n as f64 / 1000.0) * mw as f64).round() as usize).clamp(px0 + 16, mw);
        let py1 = (((y1_n as f64 / 1000.0) * mh as f64).round() as usize).clamp(py0 + 16, mh);

        let cw = px1 - px0;
        let ch = py1 - py0;
        let out_w = output_width.max(320);
        let out_h = ((ch as f64 * (out_w as f64 / cw as f64)).round() as usize).max(120);

        let bgra = unsafe { std::slice::from_raw_parts(self.bits_ptr, mw * mh * 4) };
        let mut crop_bgra = vec![0u8; cw * ch * 4];
        for row in 0..ch {
            let src_off = ((py0 + row) * mw + px0) * 4;
            let dst_off = row * cw * 4;
            crop_bgra[dst_off..dst_off + cw * 4].copy_from_slice(&bgra[src_off..src_off + cw * 4]);
        }

        let mut zoomed = Vec::new();
        Self::resize_bgra_to_rgb(&crop_bgra, cw, ch, out_w, out_h, &mut zoomed);

        // Draw global 0..1000 grid on the zoomed crop
        let span_x = (x1_n - x0_n).max(1) as f64;
        let span_y = (y1_n - y0_n).max(1) as f64;
        let step = if x1_n - x0_n <= 220 { 20 } else { 25 };

        let gx_to_px =
            |gx: f64| -> i32 { (((gx - x0_n as f64) / span_x) * out_w as f64).round() as i32 };
        let gy_to_px =
            |gy: f64| -> i32 { (((gy - y0_n as f64) / span_y) * out_h as f64).round() as i32 };

        let first_x = ((x0_n + step - 1) / step) * step;
        for gx in (first_x..x1_n).step_by(step as usize) {
            let lx = gx_to_px(gx as f64);
            for y in 0..out_h as i32 {
                blend_px(&mut zoomed, out_w, out_h, lx, y, 0, 235, 255, 110);
            }
            let lbl = gx.to_string();
            fill_rect_alpha(
                &mut zoomed,
                out_w,
                out_h,
                lx + 1,
                16,
                lx + 23,
                27,
                0,
                0,
                0,
                200,
            );
            draw_text_5x7(&mut zoomed, out_w, out_h, lx + 3, 18, &lbl, 0, 255, 255);
            fill_rect_alpha(
                &mut zoomed,
                out_w,
                out_h,
                lx + 1,
                out_h as i32 - 13,
                lx + 23,
                out_h as i32 - 2,
                0,
                0,
                0,
                200,
            );
            draw_text_5x7(
                &mut zoomed,
                out_w,
                out_h,
                lx + 3,
                out_h as i32 - 11,
                &lbl,
                0,
                255,
                255,
            );
        }

        let first_y = ((y0_n + step - 1) / step) * step;
        for gy in (first_y..y1_n).step_by(step as usize) {
            let ly = gy_to_px(gy as f64);
            for x in 0..out_w as i32 {
                blend_px(&mut zoomed, out_w, out_h, x, ly, 0, 235, 255, 110);
            }
            let lbl = gy.to_string();
            fill_rect_alpha(
                &mut zoomed,
                out_w,
                out_h,
                2,
                ly + 1,
                24,
                ly + 12,
                0,
                0,
                0,
                200,
            );
            draw_text_5x7(&mut zoomed, out_w, out_h, 4, ly + 3, &lbl, 0, 255, 255);
            fill_rect_alpha(
                &mut zoomed,
                out_w,
                out_h,
                out_w as i32 - 24,
                ly + 1,
                out_w as i32 - 2,
                ly + 12,
                0,
                0,
                0,
                200,
            );
            draw_text_5x7(
                &mut zoomed,
                out_w,
                out_h,
                out_w as i32 - 22,
                ly + 3,
                &lbl,
                0,
                255,
                255,
            );
        }

        // Top banner reminding global coordinates
        fill_rect_alpha(
            &mut zoomed,
            out_w,
            out_h,
            0,
            0,
            out_w as i32,
            14,
            12,
            20,
            32,
            230,
        );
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

    /// Copy a bounded native BGRA region for offline recognition. The worker
    /// never keeps a reference to the DIB or holds the capture lock during OCR.
    pub fn ocr_crop(&mut self, rect: [i32; 4]) -> Option<Vec<u8>> {
        let _ = self.grab_raw_bgra();
        let [l, t, r, b] = rect;
        let (x, y, w, h) = (l - self.mon.left, t - self.mon.top, r - l, b - t);
        if self.bits_ptr.is_null()
            || x < 0
            || y < 0
            || w < 16
            || h < 16
            || x + w > self.raw_w as i32
            || y + h > self.raw_h as i32
            || w as i64 * h as i64 > 9_000_000
        {
            return None;
        }
        let source =
            unsafe { std::slice::from_raw_parts(self.bits_ptr, self.raw_w * self.raw_h * 4) };
        let mut out = Vec::with_capacity((w * h * 4) as usize);
        for row in y..y + h {
            let start = (row as usize * self.raw_w + x as usize) * 4;
            out.extend_from_slice(&source[start..start + (w * 4) as usize]);
        }
        Some(out)
    }

    /// Sample a narrow header strip from the latest native frame. This never
    /// changes the baseline used to watch for replies or encodes another JPEG.
    pub fn header_sample(&self, rect: [i32; 4]) -> Option<Vec<u8>> {
        let [l, t, r, b] = rect;
        let (x, y) = (l - self.mon.left, t - self.mon.top);
        let (w, h) = (r - l, b - t);
        if self.bits_ptr.is_null()
            || x < 0
            || y < 0
            || w < 80
            || h < 8
            || x + w > self.raw_w as i32
            || y + h > self.raw_h as i32
        {
            return None;
        }
        let pixels =
            unsafe { std::slice::from_raw_parts(self.bits_ptr, self.raw_w * self.raw_h * 4) };
        let mut luma = Vec::with_capacity((w * h) as usize / 4);
        for row in (y..y + h).step_by(2) {
            for col in (x..x + w).step_by(2) {
                let i = (row as usize * self.raw_w + col as usize) * 4;
                luma.push(
                    ((pixels[i] as u16 + 2 * pixels[i + 1] as u16 + pixels[i + 2] as u16) / 4)
                        as u8,
                );
            }
        }
        Some(luma)
    }

    // The last raw buffer is the frame used for the clean crop. Compare only
    // the proposed target so unrelated chat activity cannot invalidate it.
    pub fn target_still_visible(&mut self, (x, y): (i32, i32)) -> bool {
        let (w, h) = (self.raw_w, self.raw_h);
        let (x, y) = (x - self.mon.left, y - self.mon.top);
        if self.bits_ptr.is_null() || x < 0 || y < 0 || x as usize >= w || y as usize >= h {
            return false;
        }
        let (x, y) = (x as usize, y as usize);
        let patch = |frame: &[u8]| {
            let mut pixels = Vec::with_capacity(40 * 28 * 3);
            for row in y.saturating_sub(14)..(y + 14).min(h) {
                let start = (row * w + x.saturating_sub(20)) * 4;
                let end = (row * w + (x + 20).min(w)) * 4;
                for pixel in frame[start..end].chunks_exact(4) {
                    pixels.extend_from_slice(&pixel[..3]);
                }
            }
            pixels
        };
        let before = patch(unsafe { std::slice::from_raw_parts(self.bits_ptr, w * h * 4) });
        self.grab_raw_bgra();
        if (w, h) != (self.raw_w, self.raw_h) {
            return false;
        }
        let after = patch(unsafe { std::slice::from_raw_parts(self.bits_ptr, w * h * 4) });
        Self::thumb_diff(&before, &after) < 6.0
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
        let px1 =
            (((x1_n / 1000.0) * (mw - 1).max(1) as f64).round() as usize + 1).clamp(px0 + 16, mw);
        let py1 =
            (((y1_n / 1000.0) * (mh - 1).max(1) as f64).round() as usize + 1).clamp(py0 + 16, mh);

        let cw = px1 - px0;
        let ch = py1 - py0;
        let out_w = output_width.max(320);
        let out_h = ((ch as f64 * (out_w as f64 / cw as f64)).round() as usize).max(120);

        let bgra = unsafe { std::slice::from_raw_parts(self.bits_ptr, mw * mh * 4) };
        let mut crop_bgra = vec![0u8; cw * ch * 4];
        for row in 0..ch {
            let src_off = ((py0 + row) * mw + px0) * 4;
            let dst_off = row * cw * 4;
            crop_bgra[dst_off..dst_off + cw * 4].copy_from_slice(&bgra[src_off..src_off + cw * 4]);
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

#[cfg(test)]
mod vision_tests {
    use super::ScreenCapturer as C;
    #[test]
    fn local_menu_change() {
        let before = vec![0; 160 * 90 * 3];
        let mut after = before.clone();
        after[..3].fill(255);
        assert!(!C::changed_region(&before, &after, 160));
        for i in 0..4 {
            after[i * 480..i * 480 + 12].fill(255)
        }
        assert!(C::thumb_diff(&before, &after) < 1.5);
        assert!(C::changed_region(&before, &after, 160));
    }
    #[test]
    fn resize_preserves_corner_pixels_and_center() {
        let mut out = vec![];
        C::resize_bgra_to_rgb(
            &[0, 0, 255, 0, 0, 255, 0, 0, 255, 0, 0, 0, 255, 255, 255, 0],
            2,
            2,
            3,
            3,
            &mut out,
        );
        assert_eq!(&out[..3], &[255, 0, 0]);
        assert_eq!(&out[12..15], &[128, 128, 128]);
        assert_eq!(&out[24..], &[255, 255, 255]);
    }
    #[test]
    fn sparse_grid() {
        let pixels = C::build_grid_overlay(1280, 720);
        assert!(pixels.len() < 1280 * 720 / 10);
        assert!(pixels.iter().all(|(i, p)| *i < 1280 * 720 * 3 && p[3] > 0));
    }
}

#[test]
fn patch_guard_is_spatial() {
    let old = vec![0; 160 * 90 * 3];
    let mut new = old.clone();
    for row in 0..3 {
        new[row * 480..row * 480 + 9].fill(255)
    }
    assert!(ScreenCapturer::patch_changed(&old, &new, 160, 0, 0));
    assert!(!ScreenCapturer::patch_changed(&old, &new, 160, 80, 50));
    assert!(!ScreenCapturer::patch_changed(&old, &new, 160, 159, 89));
}

#[test]
fn watch_region_filters_caret_and_outside_motion() {
    let base = vec![0; 160 * 90 * 3];
    let mut frame = base.clone();
    let area = Some([500, 500, 1000, 1000]);
    frame[..3000].fill(255);
    frame[(160 * 60 + 90) * 3] = 255;
    assert!(!ScreenCapturer::watch_diff(&base, &frame, 160, area));
    frame[(160 * 60 + 90) * 3..(160 * 60 + 110) * 3].fill(255);
    assert!(ScreenCapturer::watch_diff(&base, &frame, 160, area));
}

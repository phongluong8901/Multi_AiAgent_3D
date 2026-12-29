use std::cell::RefCell;
use std::ffi::OsStr;
use std::os::windows::ffi::OsStrExt;
use std::ptr::{null, null_mut};
use std::sync::atomic::{AtomicIsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, SIZE, WPARAM};
use windows_sys::Win32::Graphics::Gdi::{
    CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GetDC, ReleaseDC, SelectObject,
    AC_SRC_ALPHA, AC_SRC_OVER, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, BLENDFUNCTION, DIB_RGB_COLORS,
    HBITMAP, HGDIOBJ,
};
use windows_sys::Win32::Graphics::GdiPlus::{
    DashStyleDash, FontStyleBold, GdipAddPathArc, GdipClosePathFigure, GdipCreateFont,
    GdipCreateFontFamilyFromName, GdipCreateFromHDC, GdipCreatePath, GdipCreatePen1,
    GdipCreateSolidFill, GdipCreateStringFormat, GdipDeleteBrush, GdipDeleteFont,
    GdipDeleteFontFamily, GdipDeleteGraphics, GdipDeletePath, GdipDeletePen,
    GdipDeleteStringFormat, GdipDrawEllipse, GdipDrawLine, GdipDrawPath, GdipDrawPolygon,
    GdipDrawString, GdipFillEllipse, GdipFillPath, GdipFillPolygon, GdipSetPenDashStyle,
    GdipSetPenEndCap, GdipSetPenStartCap, GdipSetSmoothingMode, GdipSetStringFormatAlign,
    GdipSetStringFormatLineAlign, GdipSetTextRenderingHint, GdiplusShutdown, GdiplusStartup,
    GdiplusStartupInput, GpBrush, GpFont, GpFontFamily, GpGraphics, GpPath, GpPen, GpSolidFill,
    GpStringFormat, LineCapArrowAnchor, LineCapRound, PointF, RectF, SmoothingModeHighQuality,
    StringAlignmentCenter, StringAlignmentNear, TextRenderingHintAntiAliasGridFit, UnitPixel,
};
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetMessageW, KillTimer,
    PostMessageW, PostQuitMessage, RegisterClassW, SetTimer, SetWindowDisplayAffinity, ShowWindow,
    TranslateMessage, UpdateLayeredWindow, CS_HREDRAW, CS_VREDRAW, MSG, SW_HIDE, SW_SHOWNOACTIVATE,
    ULW_ALPHA, WDA_EXCLUDEFROMCAPTURE, WM_APP, WM_DESTROY, WM_TIMER, WNDCLASSW, WS_EX_LAYERED,
    WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_POPUP,
};

use crate::screen::{get_primary_monitor_rect, MonitorRect};

const WM_APP_OVERLAY: u32 = WM_APP + 21;
const TIMER_TICK: usize = 201;

#[inline]
const fn argb(a: u8, r: u8, g: u8, b: u8) -> u32 {
    ((a as u32) << 24) | ((r as u32) << 16) | ((g as u32) << 8) | (b as u32)
}

fn with_alpha(c: u32, a: u8) -> u32 {
    (c & 0x00FF_FFFF) | ((a as u32) << 24)
}

const COL_CYAN: u32 = argb(255, 76, 232, 197);
const COL_GREEN: u32 = argb(255, 34, 197, 94);
const COL_AMBER: u32 = argb(255, 245, 158, 11);
const COL_RED: u32 = argb(255, 239, 68, 68);
const COL_VIOLET: u32 = argb(255, 167, 139, 250);
const COL_WHITE: u32 = argb(255, 248, 250, 252);

fn to_wide(s: &str) -> Vec<u16> {
    OsStr::new(s)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

pub enum OverlayCmd {
    Cursor {
        px: i32,
        py: i32,
        label: String,
        fade_ms: u64,
    },
    Click {
        px: i32,
        py: i32,
        button: String,
        duration_ms: u64,
    },
    Drag {
        x1: i32,
        y1: i32,
        x2: i32,
        y2: i32,
        duration_ms: u64,
    },
    Zoom {
        x1: i32,
        y1: i32,
        x2: i32,
        y2: i32,
        duration_ms: u64,
    },
    Annotate {
        px: i32,
        py: i32,
        px2: Option<i32>,
        py2: Option<i32>,
        text: String,
        color_name: String,
        duration_sec: f64,
    },
    ClearAnnotations,
    Close,
}

enum Shape {
    Cursor {
        px: i32,
        py: i32,
        label: String,
        from: (i32, i32),
        start: Instant,
        expires: Instant,
    },
    Click {
        px: i32,
        py: i32,
        color: u32,
        start: Instant,
        expires: Instant,
    },
    Drag {
        x1: i32,
        y1: i32,
        x2: i32,
        y2: i32,
        expires: Instant,
    },
    Zoom {
        x1: i32,
        y1: i32,
        x2: i32,
        y2: i32,
        expires: Instant,
    },
    Annotate {
        px: i32,
        py: i32,
        px2: Option<i32>,
        py2: Option<i32>,
        text: String,
        color: u32,
        expires: Instant,
    },
}

impl Shape {
    fn expiry(&self) -> Instant {
        match self {
            Shape::Cursor { expires, .. }
            | Shape::Click { expires, .. }
            | Shape::Drag { expires, .. }
            | Shape::Zoom { expires, .. }
            | Shape::Annotate { expires, .. } => *expires,
        }
    }
}

#[derive(Clone)]
pub struct ScreenOverlayHandle {
    queue: Arc<Mutex<Vec<OverlayCmd>>>,
    hwnd: Arc<AtomicIsize>,
}

impl ScreenOverlayHandle {
    pub fn spawn() -> Self {
        let queue = Arc::new(Mutex::new(Vec::new()));
        let hwnd = Arc::new(AtomicIsize::new(0));
        let q_bg = queue.clone();
        let h_bg = hwnd.clone();
        std::thread::Builder::new()
            .name("skyduck_overlay".into())
            .spawn(move || run_overlay_thread(q_bg, h_bg))
            .expect("spawn overlay thread");
        Self { queue, hwnd }
    }

    pub fn send(&self, cmd: OverlayCmd) {
        if let Ok(mut q) = self.queue.lock() {
            q.push(cmd);
        }
        let h = self.hwnd.load(Ordering::Relaxed);
        if h != 0 {
            unsafe {
                PostMessageW(h as HWND, WM_APP_OVERLAY, 0, 0);
            }
        }
    }
}

struct OvState {
    mon: MonitorRect,
    hwnd: HWND,
    queue: Arc<Mutex<Vec<OverlayCmd>>>,
    shapes: Vec<Shape>,
    visible: bool,
    last_target: Option<(i32, i32)>,
}

thread_local! {
    static OV_STATE: RefCell<Option<OvState>> = const { RefCell::new(None) };
}

fn create_round_path(x: f32, y: f32, w: f32, h: f32, r: f32) -> *mut GpPath {
    unsafe {
        let r = r.min(w / 2.0).min(h / 2.0).max(1.0);
        let d = r * 2.0;
        let mut path: *mut GpPath = null_mut();
        GdipCreatePath(0, &mut path);
        GdipAddPathArc(path, x, y, d, d, 180.0, 90.0);
        GdipAddPathArc(path, x + w - d, y, d, d, 270.0, 90.0);
        GdipAddPathArc(path, x + w - d, y + h - d, d, d, 0.0, 90.0);
        GdipAddPathArc(path, x, y + h - d, d, d, 90.0, 90.0);
        GdipClosePathFigure(path);
        path
    }
}

unsafe fn fill_rr(g: *mut GpGraphics, x: f32, y: f32, w: f32, h: f32, r: f32, color: u32) {
    let path = create_round_path(x, y, w, h, r);
    let mut b: *mut GpSolidFill = null_mut();
    GdipCreateSolidFill(color, &mut b);
    GdipFillPath(g, b as *mut GpBrush, path);
    GdipDeleteBrush(b as *mut GpBrush);
    GdipDeletePath(path);
}

unsafe fn stroke_rr(
    g: *mut GpGraphics,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    r: f32,
    color: u32,
    width: f32,
    dashed: bool,
) {
    let path = create_round_path(x, y, w, h, r);
    let mut p: *mut GpPen = null_mut();
    GdipCreatePen1(color, width, UnitPixel, &mut p);
    if dashed {
        GdipSetPenDashStyle(p, DashStyleDash);
    }
    GdipDrawPath(g, p, path);
    GdipDeletePen(p);
    GdipDeletePath(path);
}

unsafe fn draw_label(
    g: *mut GpGraphics,
    text: &str,
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    size: f32,
    color: u32,
    center: bool,
) {
    let fam_name = to_wide("Segoe UI");
    let mut fam: *mut GpFontFamily = null_mut();
    GdipCreateFontFamilyFromName(fam_name.as_ptr(), null_mut(), &mut fam);
    let mut font: *mut GpFont = null_mut();
    GdipCreateFont(fam, size, FontStyleBold, UnitPixel, &mut font);
    let mut fmt: *mut GpStringFormat = null_mut();
    GdipCreateStringFormat(0, 0, &mut fmt);
    GdipSetStringFormatAlign(
        fmt,
        if center {
            StringAlignmentCenter
        } else {
            StringAlignmentNear
        },
    );
    GdipSetStringFormatLineAlign(fmt, StringAlignmentCenter);
    let mut br: *mut GpSolidFill = null_mut();
    GdipCreateSolidFill(color, &mut br);
    let wt: Vec<u16> = OsStr::new(text).encode_wide().collect();
    let rc = RectF {
        X: x,
        Y: y,
        Width: w,
        Height: h,
    };
    GdipDrawString(
        g,
        wt.as_ptr(),
        wt.len() as i32,
        font,
        &rc,
        fmt,
        br as *mut GpBrush,
    );
    GdipDeleteBrush(br as *mut GpBrush);
    GdipDeleteStringFormat(fmt);
    GdipDeleteFont(font);
    GdipDeleteFontFamily(fam);
}

// Visual movement is independent of SendInput. Never interpolate actual click coordinates.
fn cursor_position(from: (i32, i32), to: (i32, i32), ms: u128) -> (i32, i32) {
    let t = (ms.min(130) as f64) / 130.;
    let remaining = (1. - t).powi(3);
    (
        (to.0 as f64 + (from.0 - to.0) as f64 * remaining).round() as i32,
        (to.1 as f64 + (from.1 - to.1) as f64 * remaining).round() as i32,
    )
}

fn paint_area(mon: MonitorRect, shapes: &[Shape], now: Instant) -> MonitorRect {
    let (mut l, mut t, mut r, mut b) = (
        mon.left + mon.width,
        mon.top + mon.height,
        mon.left,
        mon.top,
    );
    for shape in shapes {
        let (x0, y0, x1, y1) = match shape {
            Shape::Cursor {
                px,
                py,
                from,
                start,
                ..
            } => {
                let (x, y) = cursor_position(
                    *from,
                    (*px, *py),
                    now.saturating_duration_since(*start).as_millis(),
                );
                if x + 300 > mon.left + mon.width {
                    (x - 300, y - 52, x + 36, y + 52)
                } else {
                    (x - 12, y - 52, x + 300, y + 52)
                }
            }
            Shape::Click { px, py, .. } => (*px - 34, *py - 34, *px + 35, *py + 35),
            Shape::Zoom { x1, y1, x2, y2, .. } => (
                *x1.min(x2) - 6,
                *y1.min(y2) - 6,
                *x1.max(x2) + 16,
                *y1.max(y2) + 16,
            ),
            _ => return mon,
        };
        l = l.min(x0);
        t = t.min(y0);
        r = r.max(x1);
        b = b.max(y1);
    }
    l = l.max(mon.left);
    t = t.max(mon.top);
    let width = (r.min(mon.left + mon.width) - l).max(1);
    let height = (b.min(mon.top + mon.height) - t).max(1);
    MonitorRect {
        left: l,
        top: t,
        width,
        height,
    }
}

fn repaint_overlay(st: &mut OvState) {
    let now = Instant::now();
    unsafe {
        KillTimer(st.hwnd, TIMER_TICK);
    }
    st.shapes.retain(|s| now < s.expiry());
    if st.shapes.is_empty() {
        if st.visible {
            unsafe {
                ShowWindow(st.hwnd, SW_HIDE);
            }
            st.visible = false;
        }
        return;
    }

    unsafe {
        let area = paint_area(st.mon, &st.shapes, now);
        let mut animate = false;
        let w = area.width;
        let h = area.height;
        let screen_dc = GetDC(null_mut());
        let mem_dc = CreateCompatibleDC(screen_dc);
        let bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w,
                biHeight: -h,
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
        let bmp: HBITMAP =
            CreateDIBSection(screen_dc, &bmi, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
        if !bits.is_null() {
            std::ptr::write_bytes(bits as *mut u8, 0, (w * h * 4) as usize);
        }
        let old = SelectObject(mem_dc, bmp as HGDIOBJ);

        let mut g: *mut GpGraphics = null_mut();
        GdipCreateFromHDC(mem_dc, &mut g);
        GdipSetSmoothingMode(g, SmoothingModeHighQuality);
        GdipSetTextRenderingHint(g, TextRenderingHintAntiAliasGridFit);

        for shape in &st.shapes {
            match shape {
                Shape::Click {
                    px,
                    py,
                    color,
                    start,
                    ..
                } => {
                    let ms = now.saturating_duration_since(*start).as_millis();
                    animate |= ms < 260;
                    let radius = 9. + 15. * (ms.min(260) as f32 / 260.).sqrt();
                    let fx = (*px - area.left) as f32;
                    let fy = (*py - area.top) as f32;
                    let mut b: *mut GpSolidFill = null_mut();
                    GdipCreateSolidFill(with_alpha(*color, 36), &mut b);
                    GdipFillEllipse(g, b as *mut GpBrush, fx - 20.0, fy - 20.0, 40.0, 40.0);
                    GdipDeleteBrush(b as *mut GpBrush);

                    let mut p: *mut GpPen = null_mut();
                    GdipCreatePen1(*color, 2.6, UnitPixel, &mut p);
                    GdipDrawEllipse(g, p, fx - radius, fy - radius, 2. * radius, 2. * radius);
                    GdipDeletePen(p);

                    let mut b2: *mut GpSolidFill = null_mut();
                    GdipCreateSolidFill(*color, &mut b2);
                    GdipFillEllipse(g, b2 as *mut GpBrush, fx - 4.0, fy - 4.0, 8.0, 8.0);
                    GdipDeleteBrush(b2 as *mut GpBrush);
                }
                Shape::Cursor {
                    px,
                    py,
                    label,
                    from,
                    start,
                    ..
                } => {
                    let ms = now.saturating_duration_since(*start).as_millis();
                    animate |= ms < 130 && *from != (*px, *py);
                    let (x, y) = cursor_position(*from, (*px, *py), ms);
                    let fx = (x - area.left) as f32;
                    let fy = (y - area.top) as f32;
                    let pts = [
                        PointF { X: fx, Y: fy },
                        PointF {
                            X: fx + 15.0,
                            Y: fy + 11.0,
                        },
                        PointF {
                            X: fx + 8.0,
                            Y: fy + 12.0,
                        },
                        PointF {
                            X: fx + 4.5,
                            Y: fy + 19.0,
                        },
                    ];
                    let mut b: *mut GpSolidFill = null_mut();
                    GdipCreateSolidFill(COL_CYAN, &mut b);
                    GdipFillPolygon(g, b as *mut GpBrush, pts.as_ptr(), 4, 0);
                    GdipDeleteBrush(b as *mut GpBrush);
                    let mut p: *mut GpPen = null_mut();
                    GdipCreatePen1(argb(230, 12, 16, 24), 1.3, UnitPixel, &mut p);
                    GdipDrawPolygon(g, p, pts.as_ptr(), 4);
                    GdipDeletePen(p);

                    let tw = ((label.chars().count() as f32) * 6.8 + 20.0).clamp(64.0, 260.0);
                    let lx = (if x + 300 > st.mon.left + st.mon.width {
                        fx - tw - 12.
                    } else {
                        fx + 18.
                    })
                    .clamp(3., (w as f32 - tw - 3.).max(3.));
                    let ly = (if fy + 44. > h as f32 {
                        fy - 33.
                    } else {
                        fy + 14.
                    })
                    .clamp(2., (h as f32 - 26.).max(2.));
                    fill_rr(g, lx, ly, tw, 24.0, 12.0, argb(242, 18, 20, 26));
                    stroke_rr(
                        g,
                        lx,
                        ly,
                        tw,
                        24.0,
                        12.0,
                        with_alpha(COL_CYAN, 210),
                        1.2,
                        false,
                    );
                    draw_label(
                        g,
                        label,
                        lx + 8.0,
                        ly,
                        tw - 16.0,
                        24.0,
                        11.0,
                        COL_WHITE,
                        true,
                    );
                }
                Shape::Drag { x1, y1, x2, y2, .. } => {
                    let mut p: *mut GpPen = null_mut();
                    GdipCreatePen1(COL_CYAN, 2.5, UnitPixel, &mut p);
                    GdipSetPenStartCap(p, LineCapRound);
                    GdipSetPenEndCap(p, LineCapArrowAnchor);
                    GdipSetPenDashStyle(p, DashStyleDash);
                    GdipDrawLine(
                        g,
                        p,
                        (*x1 - area.left) as f32,
                        (*y1 - area.top) as f32,
                        (*x2 - area.left) as f32,
                        (*y2 - area.top) as f32,
                    );
                    GdipDeletePen(p);
                }
                Shape::Zoom { x1, y1, x2, y2, .. } => {
                    let bx = ((*x1).min(*x2) - area.left) as f32;
                    let by = ((*y1).min(*y2) - area.top) as f32;
                    let bw = ((*x2 - *x1).abs()).max(10) as f32;
                    let bh = ((*y2 - *y1).abs()).max(10) as f32;
                    fill_rr(g, bx, by, bw, bh, 8.0, with_alpha(COL_AMBER, 16));
                    stroke_rr(g, bx, by, bw, bh, 8.0, COL_AMBER, 2.0, true);
                }
                Shape::Annotate {
                    px,
                    py,
                    px2,
                    py2,
                    text,
                    color,
                    ..
                } => {
                    let fx = (*px - area.left) as f32;
                    let fy = (*py - area.top) as f32;
                    let (lx, ly) = if let (Some(x2), Some(y2)) = (px2, py2) {
                        let fx2 = (*x2 - area.left) as f32;
                        let fy2 = (*y2 - area.top) as f32;
                        let bx = fx.min(fx2);
                        let by = fy.min(fy2);
                        let bw = (fx2 - fx).abs().max(12.0);
                        let bh = (fy2 - fy).abs().max(12.0);
                        fill_rr(g, bx, by, bw, bh, 10.0, with_alpha(*color, 22));
                        stroke_rr(g, bx, by, bw, bh, 10.0, *color, 2.4, false);
                        (bx, (by - 30.0).max(12.0))
                    } else {
                        let mut p: *mut GpPen = null_mut();
                        GdipCreatePen1(*color, 2.6, UnitPixel, &mut p);
                        GdipDrawEllipse(g, p, fx - 16.0, fy - 16.0, 32.0, 32.0);
                        GdipSetPenEndCap(p, LineCapArrowAnchor);
                        let ax = if fx + 220.0 < w as f32 {
                            fx + 34.0
                        } else {
                            fx - 34.0
                        };
                        let ay = (fy - 32.0).max(20.0);
                        GdipDrawLine(g, p, ax, ay, fx, fy);
                        GdipDeletePen(p);
                        (
                            if ax > fx { ax } else { (ax - 220.0).max(12.0) },
                            (ay - 28.0).max(12.0),
                        )
                    };
                    if !text.trim().is_empty() {
                        let tw = ((text.chars().count() as f32) * 7.6 + 22.0).clamp(84.0, 280.0);
                        let tx = lx.clamp(12.0, w as f32 - tw - 12.0);
                        let ty = ly.clamp(12.0, h as f32 - 110.0);
                        fill_rr(g, tx, ty, tw, 26.0, 12.0, argb(242, 20, 22, 28));
                        stroke_rr(g, tx, ty, tw, 26.0, 12.0, *color, 1.3, false);
                        draw_label(
                            g,
                            text.trim(),
                            tx + 10.0,
                            ty,
                            tw - 20.0,
                            26.0,
                            11.5,
                            COL_WHITE,
                            false,
                        );
                    }
                }
            }
        }

        let pt_src = POINT { x: 0, y: 0 };
        let pt_dst = POINT {
            x: area.left,
            y: area.top,
        };
        let sz = SIZE { cx: w, cy: h };
        let blend = BLENDFUNCTION {
            BlendOp: AC_SRC_OVER as u8,
            BlendFlags: 0,
            SourceConstantAlpha: 255,
            AlphaFormat: AC_SRC_ALPHA as u8,
        };
        UpdateLayeredWindow(
            st.hwnd, screen_dc, &pt_dst, &sz, mem_dc, &pt_src, 0, &blend, ULW_ALPHA,
        );

        GdipDeleteGraphics(g);
        SelectObject(mem_dc, old);
        DeleteObject(bmp as HGDIOBJ);
        DeleteDC(mem_dc);
        ReleaseDC(null_mut(), screen_dc);

        if !st.visible {
            ShowWindow(st.hwnd, SW_SHOWNOACTIVATE);
            st.visible = true;
        }
        let next = st.shapes.iter().map(Shape::expiry).min().unwrap_or(now);
        let delay = next
            .saturating_duration_since(Instant::now())
            .as_millis()
            .clamp(10, 60000) as u32;
        SetTimer(
            st.hwnd,
            TIMER_TICK,
            if animate { delay.min(16) } else { delay },
            None,
        );
    }
}

unsafe extern "system" fn overlay_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_APP_OVERLAY => {
            let mut close = false;
            OV_STATE.with(|c| {
                if let Ok(mut b) = c.try_borrow_mut() {
                    if let Some(st) = b.as_mut() {
                        let cmds: Vec<OverlayCmd> = st
                            .queue
                            .lock()
                            .map(|mut q| std::mem::take(&mut *q))
                            .unwrap_or_default();
                        if cmds.is_empty() {
                            return;
                        }
                        for cmd in cmds {
                            match cmd {
                                OverlayCmd::Cursor {
                                    px,
                                    py,
                                    label,
                                    fade_ms,
                                } => {
                                    st.shapes.retain(|s| !matches!(s, Shape::Cursor { .. }));
                                    let from = st
                                        .last_target
                                        .unwrap_or_else(crate::screen::get_cursor_physical);
                                    st.last_target = Some((px, py));
                                    st.shapes.push(Shape::Cursor {
                                        from,
                                        start: Instant::now(),
                                        px,
                                        py,
                                        label,
                                        expires: Instant::now() + Duration::from_millis(fade_ms),
                                    });
                                }
                                OverlayCmd::Click {
                                    px,
                                    py,
                                    button,
                                    duration_ms,
                                } => {
                                    let color = if button == "left" {
                                        COL_CYAN
                                    } else {
                                        COL_AMBER
                                    };
                                    st.shapes.push(Shape::Click {
                                        start: Instant::now(),
                                        px,
                                        py,
                                        color,
                                        expires: Instant::now()
                                            + Duration::from_millis(duration_ms),
                                    });
                                }
                                OverlayCmd::Drag {
                                    x1,
                                    y1,
                                    x2,
                                    y2,
                                    duration_ms,
                                } => {
                                    st.shapes.push(Shape::Drag {
                                        x1,
                                        y1,
                                        x2,
                                        y2,
                                        expires: Instant::now()
                                            + Duration::from_millis(duration_ms),
                                    });
                                }
                                OverlayCmd::Zoom {
                                    x1,
                                    y1,
                                    x2,
                                    y2,
                                    duration_ms,
                                } => {
                                    st.shapes.push(Shape::Zoom {
                                        x1,
                                        y1,
                                        x2,
                                        y2,
                                        expires: Instant::now()
                                            + Duration::from_millis(duration_ms),
                                    });
                                }
                                OverlayCmd::Annotate {
                                    px,
                                    py,
                                    px2,
                                    py2,
                                    text,
                                    color_name,
                                    duration_sec,
                                } => {
                                    let color = match color_name.to_lowercase().as_str() {
                                        "green" => COL_GREEN,
                                        "amber" => COL_AMBER,
                                        "red" => COL_RED,
                                        "violet" => COL_VIOLET,
                                        _ => COL_CYAN,
                                    };
                                    st.shapes.push(Shape::Annotate {
                                        px,
                                        py,
                                        px2,
                                        py2,
                                        text,
                                        color,
                                        expires: Instant::now()
                                            + Duration::from_secs_f64(
                                                duration_sec.clamp(0.4, 60.0),
                                            ),
                                    });
                                }
                                OverlayCmd::ClearAnnotations => {
                                    st.shapes.retain(|s| !matches!(s, Shape::Annotate { .. }));
                                }
                                OverlayCmd::Close => {
                                    close = true;
                                }
                            }
                        }
                        if !close {
                            repaint_overlay(st);
                        }
                    }
                }
            });
            if close {
                DestroyWindow(hwnd);
            }
            return 0;
        }
        WM_TIMER => {
            OV_STATE.with(|c| {
                if let Ok(mut b) = c.try_borrow_mut() {
                    if let Some(st) = b.as_mut() {
                        repaint_overlay(st);
                    }
                }
            });
            return 0;
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            return 0;
        }
        _ => {}
    }
    DefWindowProcW(hwnd, msg, wparam, lparam)
}

fn run_overlay_thread(queue: Arc<Mutex<Vec<OverlayCmd>>>, hwnd_out: Arc<AtomicIsize>) {
    unsafe {
        let mut token: usize = 0;
        let startup = GdiplusStartupInput {
            GdiplusVersion: 1,
            DebugEventCallback: 0,
            SuppressBackgroundThread: 0,
            SuppressExternalCodecs: 0,
        };
        GdiplusStartup(&mut token, &startup, null_mut());

        let mon = get_primary_monitor_rect();
        let hinst = GetModuleHandleW(null());
        let cls = to_wide("SkyDuckScreenOverlayClass");
        let wc = WNDCLASSW {
            style: CS_HREDRAW | CS_VREDRAW,
            lpfnWndProc: Some(overlay_proc),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: hinst,
            hIcon: null_mut(),
            hCursor: null_mut(),
            hbrBackground: null_mut(),
            lpszMenuName: null(),
            lpszClassName: cls.as_ptr(),
        };
        RegisterClassW(&wc);

        let hwnd = CreateWindowExW(
            WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE,
            cls.as_ptr(),
            null(),
            WS_POPUP,
            mon.left,
            mon.top,
            mon.width,
            mon.height,
            null_mut(),
            null_mut(),
            hinst,
            null(),
        );
        let _ = SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE);
        hwnd_out.store(hwnd as isize, Ordering::Relaxed);

        OV_STATE.with(|c| {
            *c.borrow_mut() = Some(OvState {
                mon,
                hwnd,
                queue,
                shapes: Vec::new(),
                visible: false,
                last_target: None,
            });
        });

        let mut msg: MSG = std::mem::zeroed();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }

        if token != 0 {
            GdiplusShutdown(token);
        }
    }
}

#[test]
fn cursor_lands_exactly_and_uses_small_surface() {
    let now = Instant::now();
    let mon = MonitorRect {
        left: 0,
        top: 0,
        width: 1920,
        height: 1080,
    };
    for (x, y) in [(0, 0), (988, 847), (1919, 1079)] {
        assert_eq!(cursor_position((123, 245), (x, y), 130), (x, y));
        let shape = Shape::Cursor {
            px: x,
            py: y,
            label: String::new(),
            from: (x, y),
            start: now,
            expires: now + Duration::from_secs(1),
        };
        let r = paint_area(mon, &[shape], now);
        assert!((r.left..r.left + r.width).contains(&x) && (r.top..r.top + r.height).contains(&y));
        assert!(r.width * r.height < 40000);
    }
}

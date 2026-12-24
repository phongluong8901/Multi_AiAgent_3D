from concurrent.futures import ThreadPoolExecutor
import ctypes
from ctypes import wintypes
import io
import os
from pathlib import Path
import time
from typing import Dict, Optional, Tuple

import mss
import numpy as np
from PIL import Image, ImageDraw, ImageFont

try:
    import simplejpeg
except Exception:
    simplejpeg = None

try:
    import dxcam
except Exception:
    dxcam = None


def enable_dpi_awareness() -> None:
    """Lock DPI awareness 1:1 to physical pixels on Windows."""
    try:
        user32 = ctypes.windll.user32
        user32.SetProcessDpiAwarenessContext.argtypes = [ctypes.c_void_p]
        user32.SetProcessDpiAwarenessContext.restype = ctypes.c_bool
        # -4 = DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2
        if user32.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4)):
            return
    except Exception:
        pass
    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(2)
    except Exception:
        try:
            ctypes.windll.user32.SetProcessDPIAware()
        except Exception:
            pass


enable_dpi_awareness()

_user32 = ctypes.windll.user32
_kernel32 = ctypes.windll.kernel32
_user32.GetForegroundWindow.argtypes = []
_user32.GetForegroundWindow.restype = wintypes.HWND
_user32.SetForegroundWindow.argtypes = [wintypes.HWND]
_user32.SetForegroundWindow.restype = wintypes.BOOL
_user32.BringWindowToTop.argtypes = [wintypes.HWND]
_user32.BringWindowToTop.restype = wintypes.BOOL
_user32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
_user32.ShowWindow.restype = wintypes.BOOL
_user32.IsIconic.argtypes = [wintypes.HWND]
_user32.IsIconic.restype = wintypes.BOOL
_user32.IsWindow.argtypes = [wintypes.HWND]
_user32.IsWindow.restype = wintypes.BOOL
_user32.IsWindowVisible.argtypes = [wintypes.HWND]
_user32.IsWindowVisible.restype = wintypes.BOOL
_user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
_user32.GetWindowThreadProcessId.restype = wintypes.DWORD
_user32.AttachThreadInput.argtypes = [wintypes.DWORD, wintypes.DWORD, wintypes.BOOL]
_user32.AttachThreadInput.restype = wintypes.BOOL
_user32.AllowSetForegroundWindow.argtypes = [wintypes.DWORD]
_user32.AllowSetForegroundWindow.restype = wintypes.BOOL
_kernel32.GetCurrentThreadId.argtypes = []
_kernel32.GetCurrentThreadId.restype = wintypes.DWORD
_user32.GetWindowTextLengthW.argtypes = [wintypes.HWND]
_user32.GetWindowTextLengthW.restype = ctypes.c_int
_user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
_user32.GetWindowTextW.restype = ctypes.c_int
_user32.GetCursorPos.argtypes = [ctypes.POINTER(wintypes.POINT)]
_user32.GetCursorPos.restype = wintypes.BOOL

SW_RESTORE = 9
ASFW_ANY = 0xFFFFFFFF


def get_monitor_rect(monitor_index: int = 1) -> dict:
    """Return physical bounds dict {left, top, width, height} for target monitor."""
    with mss.mss() as sct:
        idx = monitor_index if 0 <= monitor_index < len(sct.monitors) else 1
        if idx >= len(sct.monitors):
            idx = 0
        return dict(sct.monitors[idx])


def get_foreground_hwnd() -> int:
    """Return the HWND of the current foreground window (0 if none)."""
    hwnd = _user32.GetForegroundWindow()
    return int(hwnd) if hwnd else 0


def get_window_title(hwnd: int) -> str:
    """Return the title of a specific HWND via Win32 API."""
    if not hwnd or not _user32.IsWindow(hwnd):
        return ""
    length = _user32.GetWindowTextLengthW(hwnd)
    if length <= 0:
        return ""
    buf = ctypes.create_unicode_buffer(length + 1)
    _user32.GetWindowTextW(hwnd, buf, length + 1)
    return buf.value.strip()


def get_active_window_title() -> str:
    """Return the title of the current foreground window via Win32 API."""
    return get_window_title(get_foreground_hwnd())


def force_foreground_hwnd(hwnd: int) -> bool:
    """Reliably bring any window to foreground on Windows using AttachThreadInput."""
    if not hwnd or not _user32.IsWindow(hwnd):
        return False
    try:
        if _user32.IsIconic(hwnd):
            _user32.ShowWindow(hwnd, SW_RESTORE)

        fg_hwnd = _user32.GetForegroundWindow()
        if fg_hwnd and int(fg_hwnd) == int(hwnd):
            return True

        cur_tid = _kernel32.GetCurrentThreadId()
        fg_tid = _user32.GetWindowThreadProcessId(fg_hwnd, None) if fg_hwnd else 0
        tgt_tid = _user32.GetWindowThreadProcessId(hwnd, None)

        attached_fg = False
        attached_tgt = False
        try:
            _user32.AllowSetForegroundWindow(ASFW_ANY)
            if fg_tid and fg_tid != cur_tid:
                attached_fg = bool(_user32.AttachThreadInput(cur_tid, fg_tid, True))
            if tgt_tid and tgt_tid != cur_tid and tgt_tid != fg_tid:
                attached_tgt = bool(_user32.AttachThreadInput(cur_tid, tgt_tid, True))

            _user32.BringWindowToTop(hwnd)
            ok = bool(_user32.SetForegroundWindow(hwnd))
            return ok
        finally:
            if attached_tgt:
                _user32.AttachThreadInput(cur_tid, tgt_tid, False)
            if attached_fg:
                _user32.AttachThreadInput(cur_tid, fg_tid, False)
    except Exception:
        return False


def restore_foreground_hwnd(hwnd: int) -> bool:
    """Bring a previously tracked external window back into foreground focus."""
    if not hwnd or not _user32.IsWindow(hwnd) or not _user32.IsWindowVisible(hwnd):
        return False
    return force_foreground_hwnd(hwnd)


def get_cursor_physical() -> Tuple[int, int]:
    """Return current physical screen coordinates of the mouse cursor."""
    pt = wintypes.POINT()
    _user32.GetCursorPos(ctypes.byref(pt))
    return pt.x, pt.y


class ScreenCapturer:
    """Ultra-low-latency capturer: DXGI (dxcam) + libjpeg-turbo (simplejpeg) with automatic mss/PIL fallback."""

    def __init__(
        self,
        monitor_index: int = 1,
        max_width: int = 1280,
        jpeg_quality: int = 68,
        diff_threshold: float = 1.5,
    ):
        self.monitor_index = monitor_index
        self.max_width = max_width
        self.jpeg_quality = jpeg_quality
        self.diff_threshold = diff_threshold
        self.debug_frames = os.getenv("SKYD_DEBUG_FRAMES", "0") == "1"
        self._debug_dir = Path("debug_frames")
        self._debug_seq = 0

        self._last_thumb: Optional[np.ndarray] = None
        self._last_raw_rgb: Optional[np.ndarray] = None
        self._font = self._load_font(13)
        self._grid_cache: Dict[Tuple[int, int], Image.Image] = {}
        self._mon_rect = get_monitor_rect(monitor_index)

        # Pin capture backend to one dedicated worker thread (COM/DXGI & GDI safe).
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="skyduck_capture")
        self._sct = None
        self._dxcam = None
        self._dxcam_failed = os.getenv("SKYD_DISABLE_DXCAM", "0") == "1"
        self.capture_backend = "mss"
        self.encoder_backend = "turbo" if simplejpeg is not None else "pil"

    @property
    def backend_label(self) -> str:
        return f"{self.capture_backend}+{self.encoder_backend}"

    def close(self) -> None:
        def _cleanup():
            if self._dxcam is not None:
                try:
                    del self._dxcam
                except Exception:
                    pass
                self._dxcam = None
            if self._sct is not None:
                try:
                    self._sct.close()
                except Exception:
                    pass
                self._sct = None

        try:
            self._executor.submit(_cleanup).result(timeout=1.0)
        except Exception:
            pass
        self._executor.shutdown(wait=False)

    def _load_font(self, size: int):
        try:
            return ImageFont.truetype("arial.ttf", size)
        except Exception:
            try:
                return ImageFont.load_default(size=size)
            except TypeError:
                return ImageFont.load_default()

    def _get_sct(self):
        if self._sct is None:
            self._sct = mss.mss()
        return self._sct

    def _get_dxcam(self):
        if self._dxcam_failed or dxcam is None:
            return None
        if self._dxcam is None:
            try:
                output_idx = max(0, self.monitor_index - 1)
                cam = dxcam.create(output_idx=output_idx, output_color="RGB")
                if cam is not None:
                    self._dxcam = cam
                    self.capture_backend = "dxcam"
                else:
                    self._dxcam_failed = True
            except Exception:
                self._dxcam_failed = True
        return self._dxcam

    def _grab_mss_rgb_on_thread(self) -> Tuple[np.ndarray, dict]:
        sct = self._get_sct()
        idx = self.monitor_index if 0 <= self.monitor_index < len(sct.monitors) else 0
        mon = dict(sct.monitors[idx])
        self._mon_rect = mon
        raw = sct.grab(mon)
        arr = np.frombuffer(raw.bgra, dtype=np.uint8).reshape(raw.height, raw.width, 4)
        # BGRA -> contiguous RGB
        rgb = np.ascontiguousarray(arr[:, :, 2::-1])
        self._last_raw_rgb = rgb
        return rgb, mon

    def _grab_rgb_on_thread(self) -> Tuple[np.ndarray, dict, bool]:
        """Return (rgb_array, monitor_rect, frame_is_new). Uses DXGI when available."""
        cam = self._get_dxcam()
        if cam is not None:
            try:
                frame = cam.grab()
                if frame is not None and frame.size > 0:
                    self._last_raw_rgb = frame
                    if (
                        frame.shape[1] != self._mon_rect["width"]
                        or frame.shape[0] != self._mon_rect["height"]
                    ):
                        self._mon_rect = get_monitor_rect(self.monitor_index)
                    return frame, self._mon_rect, True
                # DXGI returns None when screen pixels have not changed since last grab.
                if self._last_raw_rgb is not None:
                    return self._last_raw_rgb, self._mon_rect, False
            except Exception:
                self._dxcam_failed = True
                self._dxcam = None
                self.capture_backend = "mss"

        rgb, mon = self._grab_mss_rgb_on_thread()
        return rgb, mon, True

    @staticmethod
    def _make_thumb_from_rgb(rgb: np.ndarray) -> np.ndarray:
        step_y = max(1, rgb.shape[0] // 90)
        step_x = max(1, rgb.shape[1] // 160)
        return rgb[::step_y, ::step_x, :].astype(np.float32, copy=False)

    def _compute_diff_rgb(self, rgb: np.ndarray) -> Tuple[float, np.ndarray]:
        thumb = self._make_thumb_from_rgb(rgb)
        if self._last_thumb is None or self._last_thumb.shape != thumb.shape:
            return 999.0, thumb
        diff = float(np.mean(np.abs(thumb - self._last_thumb)))
        return diff, thumb

    def _get_grid_overlay(self, w: int, h: int) -> Image.Image:
        key = (w, h)
        cached = self._grid_cache.get(key)
        if cached is not None:
            return cached

        overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        draw = ImageDraw.Draw(overlay, "RGBA")

        for step in range(50, 1000, 50):
            gx = int(round(w * step / 1000.0))
            gy = int(round(h * step / 1000.0))
            if step % 100 == 0:
                draw.line([(gx, 0), (gx, h)], fill=(0, 220, 255, 78), width=1)
                draw.line([(0, gy), (w, gy)], fill=(0, 220, 255, 78), width=1)

                label = str(step)
                draw.rectangle([gx + 1, 1, gx + 30, 16], fill=(0, 0, 0, 175))
                draw.text((gx + 3, 1), label, fill=(0, 255, 255, 255), font=self._font)
                draw.rectangle([gx + 1, h - 17, gx + 30, h - 2], fill=(0, 0, 0, 175))
                draw.text((gx + 3, h - 17), label, fill=(0, 255, 255, 255), font=self._font)

                draw.rectangle([1, gy + 1, 30, gy + 16], fill=(0, 0, 0, 175))
                draw.text((3, gy + 1), label, fill=(0, 255, 255, 255), font=self._font)
                draw.rectangle([w - 31, gy + 1, w - 2, gy + 16], fill=(0, 0, 0, 175))
                draw.text((w - 29, gy + 1), label, fill=(0, 255, 255, 255), font=self._font)
            else:
                draw.line([(gx, 0), (gx, h)], fill=(0, 220, 255, 32), width=1)
                draw.line([(0, gy), (w, gy)], fill=(0, 220, 255, 32), width=1)

        self._grid_cache[key] = overlay
        return overlay

    def _draw_cursor(self, img: Image.Image, mon: dict) -> None:
        cx_phys, cy_phys = get_cursor_physical()
        rel_x = cx_phys - mon["left"]
        rel_y = cy_phys - mon["top"]
        if not (0 <= rel_x < mon["width"] and 0 <= rel_y < mon["height"]):
            return

        w, h = img.size
        nx = int(round((rel_x / float(max(1, mon["width"] - 1))) * 1000.0))
        ny = int(round((rel_y / float(max(1, mon["height"] - 1))) * 1000.0))
        px = int(round(rel_x * (w / float(mon["width"]))))
        py = int(round(rel_y * (h / float(mon["height"]))))

        draw = ImageDraw.Draw(img, "RGBA")
        r = 12
        draw.ellipse([px - r, py - r, px + r, py + r], outline=(255, 30, 60, 240), width=3)
        draw.line([(px - 18, py), (px + 18, py)], fill=(255, 30, 60, 240), width=2)
        draw.line([(px, py - 18), (px, py + 18)], fill=(255, 30, 60, 240), width=2)

        tag = f"CUR({nx},{ny})"
        tx = min(w - 98, max(2, px + 14))
        ty = max(18, py - 20)
        draw.rectangle([tx - 2, ty - 2, tx + 94, ty + 15], fill=(200, 0, 40, 225))
        draw.text((tx, ty), tag, fill=(255, 255, 255, 255), font=self._font)

    def _encode_jpeg(self, img: Image.Image, quality: int) -> bytes:
        if simplejpeg is not None:
            arr = np.ascontiguousarray(img, dtype=np.uint8)
            return simplejpeg.encode_jpeg(arr, quality=quality, colorspace="RGB", fastdct=True)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=quality)
        return buf.getvalue()

    def _maybe_save_debug(self, jpg: bytes, tag: str) -> None:
        if not self.debug_frames:
            return
        try:
            self._debug_dir.mkdir(exist_ok=True)
            self._debug_seq += 1
            path = self._debug_dir / f"{self._debug_seq:04d}_{tag}.jpg"
            path.write_bytes(jpg)
            # Keep only the latest 40 debug frames
            files = sorted(self._debug_dir.glob("*.jpg"))
            for old in files[:-40]:
                old.unlink(missing_ok=True)
        except Exception:
            pass

    def _render_rgb_to_jpeg(
        self,
        rgb: np.ndarray,
        mon: dict,
        draw_grid: bool = True,
        draw_cursor: bool = True,
        tag: str = "frame",
    ) -> bytes:
        img = Image.fromarray(rgb, mode="RGB")
        w, h = img.size
        if w > self.max_width:
            ratio = self.max_width / float(w)
            img = img.resize((self.max_width, int(round(h * ratio))), Image.Resampling.BILINEAR)

        if draw_grid:
            grid = self._get_grid_overlay(img.size[0], img.size[1])
            img.paste(grid, (0, 0), grid)

        if draw_cursor:
            self._draw_cursor(img, mon)

        jpg = self._encode_jpeg(img, self.jpeg_quality)
        self._maybe_save_debug(jpg, tag)
        return jpg

    def _capture_jpeg_on_thread(
        self,
        force: bool,
        draw_grid: bool,
        draw_cursor: bool,
        tag: str,
    ) -> Optional[bytes]:
        rgb, mon, is_new = self._grab_rgb_on_thread()

        if not force and not is_new and self._last_thumb is not None:
            return None

        diff, thumb = self._compute_diff_rgb(rgb)
        if not force and diff < self.diff_threshold:
            return None
        self._last_thumb = thumb

        return self._render_rgb_to_jpeg(rgb, mon, draw_grid=draw_grid, draw_cursor=draw_cursor, tag=tag)

    def capture_jpeg(
        self,
        force: bool = False,
        draw_grid: bool = True,
        draw_cursor: bool = True,
        tag: str = "frame",
    ) -> Optional[bytes]:
        """Capture monitor frame as JPEG on the pinned capture thread."""
        return self._executor.submit(
            self._capture_jpeg_on_thread,
            force,
            draw_grid,
            draw_cursor,
            tag,
        ).result()

    def set_resolution(self, max_width: int, jpeg_quality: Optional[int] = None) -> None:
        """Dynamically switch capture resolution (both grid sizes remain cached)."""
        self.max_width = max(640, min(1920, int(max_width)))
        if jpeg_quality is not None:
            self.jpeg_quality = max(40, min(95, int(jpeg_quality)))

    def _compute_crop_bounds(self, cx: float, cy: float, span: float) -> Tuple[int, int, int, int]:
        half = max(30.0, min(250.0, float(span) / 2.0))
        width = half * 2.0
        x0 = max(0.0, min(1000.0 - width, float(cx) - half))
        y0 = max(0.0, min(1000.0 - width, float(cy) - half))
        return int(round(x0)), int(round(y0)), int(round(x0 + width)), int(round(y0 + width))

    def _capture_zoom_on_thread(
        self,
        cx_1000: float,
        cy_1000: float,
        span: float,
        output_width: int,
        draw_cursor: bool,
    ) -> Tuple[bytes, dict]:
        rgb, mon, _ = self._grab_rgb_on_thread()
        mh, mw = rgb.shape[:2]

        x0_n, y0_n, x1_n, y1_n = self._compute_crop_bounds(cx_1000, cy_1000, span)
        px0 = int(round((x0_n / 1000.0) * mw))
        py0 = int(round((y0_n / 1000.0) * mh))
        px1 = max(px0 + 16, min(mw, int(round((x1_n / 1000.0) * mw))))
        py1 = max(py0 + 16, min(mh, int(round((y1_n / 1000.0) * mh))))

        crop_rgb = rgb[py0:py1, px0:px1]
        crop = Image.fromarray(crop_rgb, mode="RGB")
        cw, ch = crop.size
        scale = float(output_width) / float(max(1, cw))
        out_w = int(output_width)
        out_h = max(120, int(round(ch * scale)))
        zoomed = crop.resize((out_w, out_h), Image.Resampling.BILINEAR)

        draw = ImageDraw.Draw(zoomed, "RGBA")
        span_x = max(1, x1_n - x0_n)
        span_y = max(1, y1_n - y0_n)
        step = 20 if span_x <= 220 else 25
        minor_step = step / 2.0

        def _gx_to_px(gx: float) -> int:
            return int(round(((gx - x0_n) / float(span_x)) * out_w))

        def _gy_to_px(gy: float) -> int:
            return int(round(((gy - y0_n) / float(span_y)) * out_h))

        g = (int(x0_n // minor_step) + 1) * minor_step
        while g < x1_n:
            if abs(g % step) > 0.1:
                lx = _gx_to_px(g)
                draw.line([(lx, 0), (lx, out_h)], fill=(0, 220, 255, 38), width=1)
            g += minor_step
        g = (int(y0_n // minor_step) + 1) * minor_step
        while g < y1_n:
            if abs(g % step) > 0.1:
                ly = _gy_to_px(g)
                draw.line([(0, ly), (out_w, ly)], fill=(0, 220, 255, 38), width=1)
            g += minor_step

        first_x = ((x0_n + step - 1) // step) * step
        for gx in range(first_x, x1_n, step):
            lx = _gx_to_px(gx)
            draw.line([(lx, 0), (lx, out_h)], fill=(0, 235, 255, 110), width=1)
            lbl = str(gx)
            draw.rectangle([lx + 1, 20, lx + 31, 35], fill=(0, 0, 0, 195))
            draw.text((lx + 3, 20), lbl, fill=(0, 255, 255, 255), font=self._font)
            draw.rectangle([lx + 1, out_h - 17, lx + 31, out_h - 2], fill=(0, 0, 0, 195))
            draw.text((lx + 3, out_h - 17), lbl, fill=(0, 255, 255, 255), font=self._font)

        first_y = ((y0_n + step - 1) // step) * step
        for gy in range(first_y, y1_n, step):
            ly = _gy_to_px(gy)
            draw.line([(0, ly), (out_w, ly)], fill=(0, 235, 255, 110), width=1)
            lbl = str(gy)
            draw.rectangle([1, ly + 1, 31, ly + 16], fill=(0, 0, 0, 195))
            draw.text((3, ly + 1), lbl, fill=(0, 255, 255, 255), font=self._font)
            draw.rectangle([out_w - 32, ly + 1, out_w - 2, ly + 16], fill=(0, 0, 0, 195))
            draw.text((out_w - 30, ly + 1), lbl, fill=(0, 255, 255, 255), font=self._font)

        tcx = _gx_to_px(cx_1000)
        tcy = _gy_to_px(cy_1000)
        draw.line([(tcx - 10, tcy), (tcx + 10, tcy)], fill=(250, 204, 21, 180), width=1)
        draw.line([(tcx, tcy - 10), (tcx, tcy + 10)], fill=(250, 204, 21, 180), width=1)

        if draw_cursor:
            cx_phys, cy_phys = get_cursor_physical()
            rel_x = cx_phys - mon["left"]
            rel_y = cy_phys - mon["top"]
            if px0 <= rel_x < px1 and py0 <= rel_y < py1:
                gnx = int(round((rel_x / float(max(1, mon["width"] - 1))) * 1000.0))
                gny = int(round((rel_y / float(max(1, mon["height"] - 1))) * 1000.0))
                clx = int(round((rel_x - px0) * scale))
                cly = int(round((rel_y - py0) * (out_h / float(max(1, ch)))))
                r = 10
                draw.ellipse([clx - r, cly - r, clx + r, cly + r], outline=(255, 30, 60, 240), width=3)
                draw.line([(clx - 16, cly), (clx + 16, cly)], fill=(255, 30, 60, 240), width=2)
                draw.line([(clx, cly - 16), (clx, cly + 16)], fill=(255, 30, 60, 240), width=2)
                tag = f"CUR({gnx},{gny})"
                tx = min(out_w - 98, max(2, clx + 12))
                ty = max(22, cly - 18)
                draw.rectangle([tx - 2, ty - 2, tx + 94, ty + 15], fill=(200, 0, 40, 225))
                draw.text((tx, ty), tag, fill=(255, 255, 255, 255), font=self._font)

        banner = f"ZOOM x:[{x0_n}..{x1_n}] y:[{y0_n}..{y1_n}] - READ GLOBAL 0..1000 COORDS"
        draw.rectangle([0, 0, out_w, 19], fill=(12, 20, 32, 230))
        draw.text((8, 2), banner, fill=(56, 189, 248, 255), font=self._font)

        q = min(85, max(72, self.jpeg_quality + 8))
        jpg = self._encode_jpeg(zoomed, q)
        self._maybe_save_debug(jpg, "zoom")
        meta = {
            "status": "ok",
            "crop_norm": [x0_n, y0_n, x1_n, y1_n],
            "crop_pixel": [mon["left"] + px0, mon["top"] + py0, mon["left"] + px1, mon["top"] + py1],
            "center": [round(float(cx_1000), 1), round(float(cy_1000), 1)],
            "zoom_size": [out_w, out_h],
        }
        return jpg, meta

    def capture_zoom_jpeg(
        self,
        cx_1000: float,
        cy_1000: float,
        span: float = 180.0,
        output_width: int = 860,
        draw_cursor: bool = True,
    ) -> Tuple[bytes, dict]:
        """Capture a zoomed crop with exact GLOBAL 0..1000 coordinate labels."""
        return self._executor.submit(
            self._capture_zoom_on_thread,
            cx_1000,
            cy_1000,
            span,
            output_width,
            draw_cursor,
        ).result()

    def capture_clean_jpeg(self, max_width: int = 1600, quality: int = 80) -> bytes:
        """Capture a crisp, unobstructed screenshot (no grid/cursor) for dedicated Vision Grounding."""
        def _run():
            rgb, mon, _ = self._grab_rgb_on_thread()
            img = Image.fromarray(rgb, mode="RGB")
            w, h = img.size
            if w > max_width:
                ratio = max_width / float(w)
                img = img.resize((max_width, int(round(h * ratio))), Image.Resampling.BILINEAR)
            jpg = self._encode_jpeg(img, quality)
            self._maybe_save_debug(jpg, "clean_ground")
            return jpg

        return self._executor.submit(_run).result()

    def _capture_som_on_thread(self, elements: list) -> bytes:
        rgb, mon, _ = self._grab_rgb_on_thread()
        img = Image.fromarray(rgb, mode="RGB")
        w, h = img.size
        scale = 1.0
        if w > self.max_width:
            scale = self.max_width / float(w)
            img = img.resize((self.max_width, int(round(h * scale))), Image.Resampling.BILINEAR)

        draw = ImageDraw.Draw(img, "RGBA")
        sw, sh = img.size

        for el in elements:
            tid = el["id"]
            b = el["box_pixel"]
            x1 = max(0, min(sw - 1, int(round((b[0] - mon["left"]) * scale))))
            y1 = max(0, min(sh - 1, int(round((b[1] - mon["top"]) * scale))))
            x2 = max(x1 + 2, min(sw - 1, int(round((b[2] - mon["left"]) * scale))))
            y2 = max(y1 + 2, min(sh - 1, int(round((b[3] - mon["top"]) * scale))))

            draw.rectangle([x1, y1, x2, y2], outline=(56, 189, 248, 220), width=2)
            label = str(tid)
            tw = 8 + len(label) * 7
            bx = max(0, min(sw - tw - 2, x1))
            by = max(0, y1 - 16 if y1 >= 18 else y1)
            draw.rectangle([bx, by, bx + tw, by + 16], fill=(220, 38, 38, 240))
            draw.text((bx + 4, by + 1), label, fill=(255, 255, 255, 255), font=self._font)

        banner = f"SET-OF-MARK ({len(elements)} TAGS) - CALL click_tag(id) FOR 0px ACCURACY"
        draw.rectangle([0, 0, sw, 19], fill=(12, 20, 32, 230))
        draw.text((8, 2), banner, fill=(250, 204, 21, 255), font=self._font)

        jpg = self._encode_jpeg(img, min(80, max(70, self.jpeg_quality + 6)))
        self._maybe_save_debug(jpg, "som")
        return jpg

    def capture_som_jpeg(self, elements: list) -> bytes:
        """Capture screenshot with numbered Set-of-Mark [1..N] badges drawn over UIA controls."""
        return self._executor.submit(self._capture_som_on_thread, elements).result()

    def _wait_and_capture_on_thread(
        self,
        prev_window: str,
        timeout: float,
        poll_interval: float,
        change_threshold: float,
        settle_time: float,
        encode_frame: bool,
    ) -> Tuple[str, Optional[bytes]]:
        start = time.perf_counter()
        changed = False
        last_change_t = start

        rgb, mon, _ = self._grab_rgb_on_thread()
        prev = self._make_thumb_from_rgb(rgb)
        time.sleep(min(0.04, poll_interval))

        reason = "timeout"
        while time.perf_counter() - start < timeout:
            if prev_window:
                cur_win = get_active_window_title()
                if cur_win and cur_win != prev_window:
                    time.sleep(settle_time)
                    rgb, mon, _ = self._grab_rgb_on_thread()
                    reason = "window_changed"
                    break

            rgb, mon, is_new = self._grab_rgb_on_thread()
            if is_new:
                curr = self._make_thumb_from_rgb(rgb)
                if curr.shape == prev.shape:
                    diff = float(np.mean(np.abs(curr - prev)))
                    if diff >= change_threshold:
                        changed = True
                        last_change_t = time.perf_counter()
                    elif changed and (time.perf_counter() - last_change_t >= settle_time):
                        reason = "screen_changed"
                        break
                prev = curr
            elif changed and (time.perf_counter() - last_change_t >= settle_time):
                reason = "screen_changed"
                break

            time.sleep(poll_interval)
        else:
            reason = "screen_changed" if changed else "timeout"

        if not encode_frame:
            return reason, None

        self._last_thumb = self._make_thumb_from_rgb(rgb)
        jpg = self._render_rgb_to_jpeg(rgb, mon, draw_grid=True, draw_cursor=True, tag="post")
        return reason, jpg

    def wait_and_capture_jpeg(
        self,
        prev_window: str = "",
        timeout: float = 1.4,
        poll_interval: float = 0.05,
        change_threshold: float = 1.5,
        settle_time: float = 0.12,
        draw_grid: bool = True,
        draw_cursor: bool = True,
    ) -> Tuple[str, bytes]:
        """Wait for UI settle and encode the final settled frame directly (zero double capture)."""
        def _run():
            reason, _ = self._wait_and_capture_on_thread(
                prev_window,
                timeout,
                poll_interval,
                change_threshold,
                settle_time,
                False,
            )
            rgb, mon, _ = self._grab_rgb_on_thread()
            self._last_thumb = self._make_thumb_from_rgb(rgb)
            jpg = self._render_rgb_to_jpeg(
                rgb, mon, draw_grid=draw_grid, draw_cursor=draw_cursor, tag="post"
            )
            return reason, jpg

        return self._executor.submit(_run).result()

    def smart_wait_for_ui(
        self,
        prev_window: str = "",
        timeout: float = 1.4,
        poll_interval: float = 0.06,
        change_threshold: float = 1.5,
        settle_time: float = 0.14,
    ) -> str:
        """Wait until active window changes or UI pixels update and settle."""
        reason, _ = self._executor.submit(
            self._wait_and_capture_on_thread,
            prev_window,
            timeout,
            poll_interval,
            change_threshold,
            settle_time,
            False,
        ).result()
        return reason

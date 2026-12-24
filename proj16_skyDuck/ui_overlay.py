import ctypes
from ctypes import wintypes
import tkinter as tk
from typing import Callable, List, Optional, Set, Tuple

from screen import force_foreground_hwnd, get_monitor_rect

GWL_EXSTYLE = -20
WS_EX_LAYERED = 0x00080000
WS_EX_TRANSPARENT = 0x00000020
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_NOACTIVATE = 0x08000000
WDA_EXCLUDEFROMCAPTURE = 0x00000011

_user32 = ctypes.windll.user32
_user32.GetParent.argtypes = [wintypes.HWND]
_user32.GetParent.restype = wintypes.HWND
_user32.SetWindowDisplayAffinity.argtypes = [wintypes.HWND, wintypes.DWORD]
_user32.SetWindowDisplayAffinity.restype = wintypes.BOOL
_user32.GetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int]
_user32.GetWindowLongW.restype = wintypes.LONG
_user32.SetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int, wintypes.LONG]
_user32.SetWindowLongW.restype = wintypes.LONG

_COLOR_MAP = {
    "cyan": "#38bdf8",
    "green": "#22c55e",
    "amber": "#f59e0b",
    "red": "#ef4444",
    "violet": "#a78bfa",
}


def _get_top_hwnd(win: tk.Misc) -> int:
    win.update_idletasks()
    wid = win.winfo_id()
    parent = _user32.GetParent(wid)
    return int(parent if parent else wid)


def _exclude_from_capture(win: tk.Misc, label: str) -> bool:
    """Hide window from screen capture (Windows 10 2004+ / Windows 11)."""
    try:
        top_hwnd = _get_top_hwnd(win)
        ok = bool(_user32.SetWindowDisplayAffinity(top_hwnd, WDA_EXCLUDEFROMCAPTURE))
        if not ok:
            ok = bool(_user32.SetWindowDisplayAffinity(win.winfo_id(), WDA_EXCLUDEFROMCAPTURE))
        if not ok:
            print(f"[WARN] Capture exclusion unsupported for {label}")
        return ok
    except Exception as exc:
        print(f"[WARN] Capture exclusion failed for {label}: {exc}")
        return False


def _rounded_rect_points(x1: int, y1: int, x2: int, y2: int, r: int = 10) -> List[int]:
    r = max(2, min(r, (x2 - x1) // 2, (y2 - y1) // 2))
    return [
        x1 + r, y1,
        x2 - r, y1,
        x2, y1,
        x2, y1 + r,
        x2, y2 - r,
        x2, y2,
        x2 - r, y2,
        x1 + r, y2,
        x1, y2,
        x1, y2 - r,
        x1, y1 + r,
        x1, y1,
    ]


class SkyDuckUI:
    def __init__(
        self,
        on_command: Callable[[str], None],
        on_toggle_pause: Callable[[bool], None],
        on_exit: Callable[[], None],
        on_toggle_resolution: Optional[Callable[[int], None]] = None,
        on_cancel: Optional[Callable[[], None]] = None,
        initial_width: int = 1280,
        monitor_index: int = 1,
    ):
        self.on_command = on_command
        self.on_toggle_pause = on_toggle_pause
        self.on_exit = on_exit
        self.on_toggle_resolution = on_toggle_resolution
        self.on_cancel = on_cancel
        self.current_width = int(initial_width)
        self.monitor_index = monitor_index
        self.paused = False
        self.auto_focus = True
        self._closed = False
        self._drag_origin = (0, 0)

        # Persistent AI cursor state (smooth glide without delete/recreate flicker)
        self._cursor_pos: Optional[Tuple[float, float]] = None
        self._cursor_poly: Optional[int] = None
        self._cursor_tag_bg: Optional[int] = None
        self._cursor_tag_txt: Optional[int] = None
        self._cursor_anim_id: Optional[str] = None
        self._cursor_fade_id: Optional[str] = None
        self._last_anchor_px: Optional[Tuple[int, int]] = None

        # Persistent chat bubble state (in-place updates + 48ms coalescing = zero flicker)
        self._reply_text = ""
        self._last_action = ""
        self._bubble_bg: Optional[int] = None
        self._bubble_header: Optional[int] = None
        self._bubble_body: Optional[int] = None
        self._bubble_visible = False
        self._bubble_fade_ms = 9000
        self._bubble_fade_id: Optional[str] = None
        self._bubble_flush_id: Optional[str] = None
        self._bubble_geo: Optional[Tuple[int, int, int, int]] = None
        self._bubble_pinned_anchor: Optional[Tuple[int, int]] = None

        self._annotations: List[Tuple[List[int], Optional[str]]] = []
        self._confirm_win: Optional[tk.Toplevel] = None
        self._confirm_cb: Optional[Callable[[bool], None]] = None

        self.mon = get_monitor_rect(monitor_index)

        self.root = tk.Tk()
        self.root.title("skyDuck")
        self.root.overrideredirect(True)
        self.root.attributes("-topmost", True)
        self.root.attributes("-alpha", 0.94)
        self.root.configure(bg="#2a3140")
        self.root.protocol("WM_DELETE_WINDOW", self._handle_exit)

        hud_w, hud_h = 790, 68
        x = self.mon["left"] + (self.mon["width"] - hud_w) // 2
        y = self.mon["top"] + self.mon["height"] - hud_h - 56
        self.root.geometry(f"{hud_w}x{hud_h}+{x}+{y}")

        self._build_hud()
        self._build_click_overlay()

        self.own_hwnds: Set[int] = {
            _get_top_hwnd(self.root),
            int(self.root.winfo_id()),
            _get_top_hwnd(self.overlay),
            int(self.overlay.winfo_id()),
        }

        _exclude_from_capture(self.root, "HUD")
        _exclude_from_capture(self.overlay, "Overlay")

    def _build_hud(self):
        outer = tk.Frame(self.root, bg="#11151d", padx=10, pady=5)
        outer.pack(fill="both", expand=True, padx=1, pady=1)

        row = tk.Frame(outer, bg="#11151d")
        row.pack(fill="x")

        self.dot_canvas = tk.Canvas(
            row,
            width=12,
            height=12,
            bg="#11151d",
            highlightthickness=0,
            cursor="fleur",
        )
        self.dot_canvas.pack(side="left", padx=(0, 6))
        self.dot_oval = self.dot_canvas.create_oval(1, 1, 11, 11, fill="#eab308", outline="")

        self.status_var = tk.StringVar(value="Đang kết nối...")
        self.status_label = tk.Label(
            row,
            textvariable=self.status_var,
            fg="#f3f4f6",
            bg="#11151d",
            font=("Segoe UI", 9, "bold"),
            width=14,
            anchor="w",
            cursor="fleur",
        )
        self.status_label.pack(side="left", padx=(0, 6))

        for widget in (self.dot_canvas, self.status_label):
            widget.bind("<ButtonPress-1>", self._start_drag)
            widget.bind("<B1-Motion>", self._on_drag)

        self.entry = tk.Entry(
            row,
            bg="#1c222e",
            fg="#f9fafb",
            insertbackground="#38bdf8",
            relief="flat",
            font=("Segoe UI", 10),
            highlightthickness=1,
            highlightbackground="#2e3646",
            highlightcolor="#38bdf8",
        )
        self.entry.pack(side="left", fill="x", expand=True, ipady=4, padx=(0, 7))
        self.entry.bind("<Return>", self._submit)

        self.focus_btn = tk.Button(
            row,
            text="Focus",
            command=self._toggle_auto_focus,
            bg="#164e63",
            fg="#e0f2fe",
            activebackground="#0e7490",
            activeforeground="#ffffff",
            relief="flat",
            font=("Segoe UI", 8, "bold"),
            padx=6,
            pady=3,
            cursor="hand2",
        )
        self.focus_btn.pack(side="left", padx=(0, 4))

        self.res_btn = tk.Button(
            row,
            text=f"{self.current_width}px",
            command=self._toggle_resolution,
            bg="#1f2735",
            fg="#38bdf8" if self.current_width <= 960 else "#cbd5e1",
            activebackground="#2e384b",
            activeforeground="#ffffff",
            relief="flat",
            font=("Consolas", 8, "bold"),
            padx=6,
            pady=3,
            cursor="hand2",
        )
        self.res_btn.pack(side="left", padx=(0, 4))

        self.clear_btn = tk.Button(
            row,
            text="Xóa vẽ",
            command=self.clear_annotations,
            bg="#1f2735",
            fg="#cbd5e1",
            activebackground="#2e384b",
            activeforeground="#ffffff",
            relief="flat",
            font=("Segoe UI", 8, "bold"),
            padx=6,
            pady=3,
            cursor="hand2",
        )
        self.clear_btn.pack(side="left", padx=(0, 4))

        self.cancel_btn = tk.Button(
            row,
            text="Hủy",
            command=self._handle_cancel,
            bg="#1f2735",
            fg="#64748b",
            activebackground="#d97706",
            activeforeground="#ffffff",
            relief="flat",
            font=("Segoe UI", 8, "bold"),
            padx=7,
            pady=3,
            cursor="hand2",
        )
        self.cancel_btn.pack(side="left", padx=(0, 4))

        self.pause_btn = tk.Button(
            row,
            text="Tạm dừng",
            command=self._toggle_pause,
            bg="#2e3646",
            fg="#f3f4f6",
            activebackground="#3f4a60",
            activeforeground="#ffffff",
            relief="flat",
            font=("Segoe UI", 8, "bold"),
            padx=7,
            pady=3,
            cursor="hand2",
        )
        self.pause_btn.pack(side="left", padx=(0, 4))

        exit_btn = tk.Button(
            row,
            text="Tắt",
            command=self._handle_exit,
            bg="#b91c1c",
            fg="#ffffff",
            activebackground="#dc2626",
            activeforeground="#ffffff",
            relief="flat",
            font=("Segoe UI", 8, "bold"),
            padx=7,
            pady=3,
            cursor="hand2",
        )
        exit_btn.pack(side="left")

        # Compact bottom telemetry strip
        meta_row = tk.Frame(outer, bg="#11151d")
        meta_row.pack(fill="x", pady=(3, 0))

        self.telemetry_var = tk.StringVar(value="Esc: hủy lệnh  |  Esc x2: tắt")
        self.telemetry_label = tk.Label(
            meta_row,
            textvariable=self.telemetry_var,
            fg="#64748b",
            bg="#11151d",
            font=("Consolas", 8),
            anchor="w",
        )
        self.telemetry_label.pack(side="left", fill="x", expand=True)

    def _build_click_overlay(self):
        self.overlay = tk.Toplevel(self.root)
        self.overlay.overrideredirect(True)
        self.overlay.attributes("-topmost", True)
        self.overlay.attributes("-transparentcolor", "#010101")
        self.overlay.geometry(
            f"{self.mon['width']}x{self.mon['height']}+{self.mon['left']}+{self.mon['top']}"
        )
        self.overlay.configure(bg="#010101")

        self.canvas = tk.Canvas(
            self.overlay,
            width=self.mon["width"],
            height=self.mon["height"],
            bg="#010101",
            highlightthickness=0,
        )
        self.canvas.pack()

        hwnd = _get_top_hwnd(self.overlay)
        style = _user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        _user32.SetWindowLongW(
            hwnd,
            GWL_EXSTYLE,
            style | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
        )

    def is_own_hwnd(self, hwnd: int) -> bool:
        return bool(hwnd) and int(hwnd) in self.own_hwnds

    def _start_drag(self, event):
        self._drag_origin = (event.x_root - self.root.winfo_x(), event.y_root - self.root.winfo_y())

    def _on_drag(self, event):
        nx = event.x_root - self._drag_origin[0]
        ny = event.y_root - self._drag_origin[1]
        self.root.geometry(f"+{nx}+{ny}")

    def _submit(self, event=None):
        text = self.entry.get().strip()
        if not text:
            return
        self.entry.delete(0, tk.END)
        self.clear_reply()
        self.on_command(text)

    def _toggle_auto_focus(self):
        self.auto_focus = not self.auto_focus
        self.focus_btn.config(
            bg="#164e63" if self.auto_focus else "#1f2735",
            fg="#e0f2fe" if self.auto_focus else "#64748b",
        )
        self.show_chat_bubble(
            "Tự focus ô chat khi xong lệnh: BẬT" if self.auto_focus else "Tự focus ô chat khi xong lệnh: TẮT",
            action_tag="config",
            fade_ms=2200,
        )

    def focus_input(self):
        """Force Windows foreground focus directly into skyDuck's chat entry box."""
        def _apply():
            try:
                hwnd = _get_top_hwnd(self.root)
                force_foreground_hwnd(hwnd)
                self.root.lift()
                self.root.focus_force()
                self.entry.focus_force()
                self.entry.icursor(tk.END)
            except Exception:
                pass

        self._safe_after(_apply)

    def _toggle_resolution(self):
        self.current_width = 960 if self.current_width > 960 else 1280
        self.res_btn.config(
            text=f"{self.current_width}px",
            fg="#38bdf8" if self.current_width <= 960 else "#cbd5e1",
        )
        if self.on_toggle_resolution:
            self.on_toggle_resolution(self.current_width)

    def _handle_cancel(self):
        if self.on_cancel:
            self.on_cancel()

    def _toggle_pause(self):
        self.paused = not self.paused
        self.pause_btn.config(text="Tiếp tục" if self.paused else "Tạm dừng")
        self.set_status(
            "Đang tạm dừng" if self.paused else "Sẵn sàng",
            "#eab308" if self.paused else "#22c55e",
        )
        self.on_toggle_pause(self.paused)

    def _handle_exit(self):
        if self._closed:
            return
        self.on_exit()
        self.close()

    def _safe_after(self, fn):
        if self._closed:
            return
        try:
            self.root.after(0, fn)
        except (RuntimeError, tk.TclError):
            pass

    def _to_local(self, px: int, py: int) -> Tuple[int, int]:
        return px - self.mon["left"], py - self.mon["top"]

    # ========================================================================
    # On-screen confirmation bar (for sensitive/destructive actions)
    # ========================================================================
    def show_confirmation(self, message: str, on_decision: Callable[[bool], None]):
        def _open():
            self._close_confirmation_now(resolve_false=True)
            self._confirm_cb = on_decision

            win = tk.Toplevel(self.root)
            win.overrideredirect(True)
            win.attributes("-topmost", True)
            win.attributes("-alpha", 0.96)
            win.configure(bg="#f59e0b")

            w, h = 560, 56
            x = self.mon["left"] + (self.mon["width"] - w) // 2
            y = self.mon["top"] + self.mon["height"] - h - 134
            win.geometry(f"{w}x{h}+{x}+{y}")

            inner = tk.Frame(win, bg="#18120a", padx=12, pady=8)
            inner.pack(fill="both", expand=True, padx=1, pady=1)

            lbl = tk.Label(
                inner,
                text=f"Xác nhận: {message[:72]}",
                fg="#fef3c7",
                bg="#18120a",
                font=("Segoe UI", 9, "bold"),
                anchor="w",
            )
            lbl.pack(side="left", fill="x", expand=True, padx=(0, 10))

            allow_btn = tk.Button(
                inner,
                text="Cho phép",
                command=lambda: self._resolve_confirmation(True),
                bg="#15803d",
                fg="#ffffff",
                activebackground="#16a34a",
                activeforeground="#ffffff",
                relief="flat",
                font=("Segoe UI", 8, "bold"),
                padx=10,
                pady=4,
                cursor="hand2",
            )
            allow_btn.pack(side="left", padx=(0, 6))

            deny_btn = tk.Button(
                inner,
                text="Hủy bỏ",
                command=lambda: self._resolve_confirmation(False),
                bg="#991b1b",
                fg="#ffffff",
                activebackground="#dc2626",
                activeforeground="#ffffff",
                relief="flat",
                font=("Segoe UI", 8, "bold"),
                padx=10,
                pady=4,
                cursor="hand2",
            )
            deny_btn.pack(side="left")

            self._confirm_win = win
            self.own_hwnds.add(_get_top_hwnd(win))
            self.own_hwnds.add(int(win.winfo_id()))
            _exclude_from_capture(win, "ConfirmBar")

        self._safe_after(_open)

    def _resolve_confirmation(self, approved: bool):
        cb = self._confirm_cb
        self._confirm_cb = None
        self._close_confirmation_now(resolve_false=False)
        if cb:
            cb(approved)

    def _close_confirmation_now(self, resolve_false: bool = False):
        if resolve_false and self._confirm_cb is not None:
            cb = self._confirm_cb
            self._confirm_cb = None
            cb(False)
        if self._confirm_win is not None:
            try:
                self._confirm_win.destroy()
            except tk.TclError:
                pass
            self._confirm_win = None

    def hide_confirmation(self):
        self._safe_after(lambda: self._close_confirmation_now(resolve_false=False))

    # ========================================================================
    # Flicker-free persistent chat bubble (in-place updates + 48ms coalescing)
    # ========================================================================
    def _ensure_bubble_items(self):
        if self._bubble_bg is not None:
            return
        self._bubble_bg = self.canvas.create_polygon(
            _rounded_rect_points(0, 0, 200, 50, r=12),
            fill="#0f141d",
            outline="#38bdf8",
            width=1.5,
            smooth=True,
            state="hidden",
        )
        self._bubble_header = self.canvas.create_text(
            0, 0,
            text="skyDuck",
            fill="#38bdf8",
            font=("Segoe UI", 8, "bold"),
            anchor="nw",
            state="hidden",
        )
        self._bubble_body = self.canvas.create_text(
            0, 0,
            text="",
            fill="#f1f5f9",
            font=("Segoe UI", 10),
            width=360,
            anchor="nw",
            state="hidden",
        )

    def _hide_bubble_now(self):
        self._bubble_visible = False
        self._bubble_geo = None
        self._bubble_pinned_anchor = None
        if self._bubble_fade_id is not None:
            try:
                self.overlay.after_cancel(self._bubble_fade_id)
            except tk.TclError:
                pass
            self._bubble_fade_id = None
        for item in (self._bubble_bg, self._bubble_header, self._bubble_body):
            if item is not None:
                self.canvas.itemconfig(item, state="hidden")

    def _schedule_bubble_flush(self):
        if self._closed or self._bubble_flush_id is not None:
            return
        self._bubble_flush_id = self.overlay.after(48, self._flush_bubble_now)

    def _flush_bubble_now(self):
        self._bubble_flush_id = None
        if self._closed:
            return

        clean = " ".join(self._reply_text.strip().split())
        action_tag = self._last_action.strip()
        if not clean and not action_tag:
            self._hide_bubble_now()
            return

        self._ensure_bubble_items()
        w, h = self.mon["width"], self.mon["height"]
        pad_x, pad_y = 14, 10
        header_h = 18

        header_text = f"skyDuck  |  {action_tag}" if action_tag else "skyDuck"
        body_text = clean if clean else "..."

        self.canvas.itemconfig(self._bubble_header, text=header_text, state="normal")
        self.canvas.itemconfig(self._bubble_body, text=body_text, state="normal")

        hb = self.canvas.bbox(self._bubble_header)
        hw = (hb[2] - hb[0]) if hb else 100
        bb = self.canvas.bbox(self._bubble_body)
        bw = (bb[2] - bb[0]) if bb else 120
        bh = (bb[3] - bb[1]) if bb else 18

        prev_w = self._bubble_geo[2] - self._bubble_geo[0] if self._bubble_geo else 240
        target_w = max(240, max(hw, bw) + pad_x * 2)
        box_w = max(target_w, prev_w) if self._bubble_visible else target_w
        box_h = pad_y * 2 + header_h + bh + 2

        anchor = self._bubble_pinned_anchor or self._last_anchor_px
        if self._bubble_pinned_anchor is None and anchor is not None:
            self._bubble_pinned_anchor = anchor

        if anchor is not None:
            ax, ay = self._to_local(anchor[0], anchor[1])
            bx = ax + 24
            by = ay - box_h - 14
            if bx + box_w > w - 16:
                bx = ax - box_w - 24
            if by < 16:
                by = ay + 28
        else:
            bx = (w - box_w) // 2
            by = h - 142 - box_h

        bx = max(16, min(w - box_w - 16, bx))
        by = max(16, min(h - box_h - 86, by))
        new_geo = (bx, by, bx + box_w, by + box_h)

        if new_geo != self._bubble_geo:
            self._bubble_geo = new_geo
            self.canvas.coords(
                self._bubble_bg,
                *_rounded_rect_points(bx, by, bx + box_w, by + box_h, r=12),
            )
            self.canvas.coords(self._bubble_header, bx + pad_x, by + pad_y)
            self.canvas.coords(self._bubble_body, bx + pad_x, by + pad_y + header_h)

        self.canvas.itemconfig(self._bubble_bg, state="normal")
        self.canvas.tag_raise(self._bubble_bg)
        self.canvas.tag_raise(self._bubble_header)
        self.canvas.tag_raise(self._bubble_body)
        self._bubble_visible = True

        if self._bubble_fade_id is not None:
            try:
                self.overlay.after_cancel(self._bubble_fade_id)
            except tk.TclError:
                pass
            self._bubble_fade_id = None
        if self._bubble_fade_ms > 0:
            self._bubble_fade_id = self.overlay.after(self._bubble_fade_ms, self._hide_bubble_now)

    # ========================================================================
    # Thread-safe UI update methods
    # ========================================================================
    def set_status(self, text: str, color: str = "#22c55e"):
        def _apply():
            self.status_var.set(text[:20])
            self.dot_canvas.itemconfig(self.dot_oval, fill=color)

        self._safe_after(_apply)

    def set_busy(self, busy: bool):
        def _apply():
            if busy:
                self.cancel_btn.config(bg="#b45309", fg="#ffffff")
            else:
                self.cancel_btn.config(bg="#1f2735", fg="#64748b")

        self._safe_after(_apply)

    def set_telemetry(self, text: str):
        self._safe_after(lambda: self.telemetry_var.set(text[:95]))

    def set_action(self, text: str):
        def _apply():
            self._last_action = text[:36]
            self._bubble_fade_ms = 6500
            self._schedule_bubble_flush()

        self._safe_after(_apply)

    def clear_reply(self):
        def _apply():
            self._reply_text = ""
            self._last_action = ""
            self._bubble_pinned_anchor = None
            if self._bubble_flush_id is not None:
                try:
                    self.overlay.after_cancel(self._bubble_flush_id)
                except tk.TclError:
                    pass
                self._bubble_flush_id = None
            self._hide_bubble_now()

        self._safe_after(_apply)

    def append_reply(self, chunk: str, fade_ms: int = 9000):
        def _apply():
            self._reply_text += chunk
            if len(self._reply_text) > 360:
                self._reply_text = "..." + self._reply_text[-355:]
            self._bubble_fade_ms = fade_ms
            self._schedule_bubble_flush()

        self._safe_after(_apply)

    def show_chat_bubble(self, text: str, action_tag: str = "skyDuck", fade_ms: int = 9000):
        def _apply():
            self._reply_text = text
            self._last_action = action_tag[:36]
            self._bubble_fade_ms = fade_ms
            self._bubble_pinned_anchor = self._last_anchor_px
            self._schedule_bubble_flush()

        self._safe_after(_apply)

    # Smooth-gliding persistent AI cursor
    def _ensure_cursor_items(self, label: str):
        if self._cursor_poly is not None:
            self.canvas.itemconfig(self._cursor_tag_txt, text=label)
            return
        self._cursor_poly = self.canvas.create_polygon(
            0, 0, 14, 10, 7, 11, 4, 18,
            fill="#38bdf8",
            outline="#0f172a",
            width=1,
            state="hidden",
        )
        tag_w = max(48, len(label) * 6 + 10)
        self._cursor_tag_bg = self.canvas.create_rectangle(
            15, 12, 15 + tag_w, 28,
            fill="#0f172a",
            outline="#38bdf8",
            width=1,
            state="hidden",
        )
        self._cursor_tag_txt = self.canvas.create_text(
            20, 20,
            text=label,
            fill="#e0f2fe",
            font=("Segoe UI", 8, "bold"),
            anchor="w",
            state="hidden",
        )

    def _place_cursor(self, lx: float, ly: float, label: str = "skyDuck"):
        tag_w = max(48, len(label) * 6 + 10)
        self.canvas.coords(
            self._cursor_poly,
            lx, ly, lx + 14, ly + 10, lx + 7, ly + 11, lx + 4, ly + 18,
        )
        self.canvas.coords(self._cursor_tag_bg, lx + 15, ly + 12, lx + 15 + tag_w, ly + 28)
        self.canvas.coords(self._cursor_tag_txt, lx + 20, ly + 20)
        for item in (self._cursor_poly, self._cursor_tag_bg, self._cursor_tag_txt):
            self.canvas.itemconfig(item, state="normal")
            self.canvas.tag_raise(item)

    def _hide_cursor(self):
        self._cursor_fade_id = None
        for item in (self._cursor_poly, self._cursor_tag_bg, self._cursor_tag_txt):
            if item is not None:
                self.canvas.itemconfig(item, state="hidden")

    def show_ai_cursor(self, px: int, py: int, label: str = "skyDuck", fade_ms: int = 4000):
        self._last_anchor_px = (px, py)
        tx, ty = self._to_local(px, py)

        def _animate_to():
            self._ensure_cursor_items(label)
            if self._cursor_anim_id is not None:
                try:
                    self.overlay.after_cancel(self._cursor_anim_id)
                except tk.TclError:
                    pass
                self._cursor_anim_id = None
            if self._cursor_fade_id is not None:
                try:
                    self.overlay.after_cancel(self._cursor_fade_id)
                except tk.TclError:
                    pass
                self._cursor_fade_id = None

            sx, sy = self._cursor_pos if self._cursor_pos is not None else (float(tx), float(ty))
            dist = ((tx - sx) ** 2 + (ty - sy) ** 2) ** 0.5
            steps = 1 if dist < 12 else 7

            def _step(i: int):
                if self._closed:
                    return
                t = i / float(steps)
                eased = 1.0 - (1.0 - t) ** 3
                cx = sx + (tx - sx) * eased
                cy = sy + (ty - sy) * eased
                self._cursor_pos = (cx, cy)
                self._place_cursor(cx, cy, label)
                if i < steps:
                    self._cursor_anim_id = self.overlay.after(16, lambda: _step(i + 1))
                else:
                    self._cursor_anim_id = None
                    self._cursor_fade_id = self.overlay.after(fade_ms, self._hide_cursor)

            _step(1)

        self._safe_after(_animate_to)

    def flash_click(self, px: int, py: int, button: str = "left", duration_ms: int = 480):
        self._last_anchor_px = (px, py)
        lx, ly = self._to_local(px, py)
        color = "#38bdf8" if button == "left" else "#f59e0b"

        def _draw():
            steps = 6
            step_delay = max(30, duration_ms // steps)
            ring = self.canvas.create_oval(lx - 8, ly - 8, lx + 8, ly + 8, outline=color, width=3)
            dot = self.canvas.create_oval(lx - 3, ly - 3, lx + 3, ly + 3, fill=color, outline="")

            def _animate(step: int):
                if self._closed:
                    return
                if step >= steps:
                    self.canvas.delete(ring)
                    self.canvas.delete(dot)
                    return
                r = 8 + step * 4
                width = max(1, 3 - (step // 2))
                self.canvas.coords(ring, lx - r, ly - r, lx + r, ly + r)
                self.canvas.itemconfig(ring, width=width)
                self.overlay.after(step_delay, lambda: _animate(step + 1))

            self.overlay.after(step_delay, lambda: _animate(1))

        self._safe_after(_draw)

    def flash_drag(self, px1: int, py1: int, px2: int, py2: int, duration_ms: int = 550):
        self._last_anchor_px = (px2, py2)
        x1, y1 = self._to_local(px1, py1)
        x2, y2 = self._to_local(px2, py2)

        def _draw():
            line = self.canvas.create_line(x1, y1, x2, y2, fill="#38bdf8", width=3, dash=(6, 4))
            p1 = self.canvas.create_oval(x1 - 5, y1 - 5, x1 + 5, y1 + 5, fill="#38bdf8", outline="")
            p2 = self.canvas.create_oval(x2 - 6, y2 - 6, x2 + 6, y2 + 6, outline="#38bdf8", width=2)
            self.overlay.after(
                duration_ms,
                lambda: (self.canvas.delete(line), self.canvas.delete(p1), self.canvas.delete(p2)),
            )

        self._safe_after(_draw)

    def flash_grounding_box(
        self,
        px1: int,
        py1: int,
        px2: int,
        py2: int,
        label: str = "",
        duration_ms: int = 650,
    ):
        x1, y1 = self._to_local(px1, py1)
        x2, y2 = self._to_local(px2, py2)
        self._last_anchor_px = ((px1 + px2) // 2, (py1 + py2) // 2)

        def _draw():
            rect = self.canvas.create_rectangle(x1, y1, x2, y2, outline="#22c55e", width=2)
            tag_item = None
            if label:
                tag_item = self.canvas.create_text(
                    max(6, x1),
                    max(10, y1 - 11),
                    text=label[:28],
                    fill="#4ade80",
                    font=("Consolas", 8, "bold"),
                    anchor="w",
                )

            def _clear():
                self.canvas.delete(rect)
                if tag_item is not None:
                    self.canvas.delete(tag_item)

            self.overlay.after(duration_ms, _clear)

        self._safe_after(_draw)

    def flash_zoom_box(self, px1: int, py1: int, px2: int, py2: int, duration_ms: int = 900):
        x1, y1 = self._to_local(px1, py1)
        x2, y2 = self._to_local(px2, py2)
        self._last_anchor_px = ((px1 + px2) // 2, (py1 + py2) // 2)

        def _draw():
            rect = self.canvas.create_rectangle(
                x1, y1, x2, y2,
                outline="#facc15",
                width=2,
                dash=(6, 4),
            )
            tag = self.canvas.create_text(
                max(8, x1), max(12, y1 - 12),
                text="ZOOM",
                fill="#facc15",
                font=("Consolas", 8, "bold"),
                anchor="w",
            )
            self.overlay.after(
                duration_ms,
                lambda: (self.canvas.delete(rect), self.canvas.delete(tag)),
            )

        self._safe_after(_draw)

    def add_annotation(
        self,
        px: int,
        py: int,
        text: str,
        px2: Optional[int] = None,
        py2: Optional[int] = None,
        color: str = "cyan",
        duration_sec: float = 8.0,
    ):
        """Draw a Skydive-style highlight box or callout arrow with a floating label."""
        hex_color = _COLOR_MAP.get(str(color).lower(), "#38bdf8")
        lx, ly = self._to_local(px, py)
        self._last_anchor_px = (px, py)

        def _draw():
            items: List[int] = []
            w, h = self.mon["width"], self.mon["height"]

            if px2 is not None and py2 is not None:
                lx2, ly2 = self._to_local(px2, py2)
                bx1, bx2 = min(lx, lx2), max(lx, lx2)
                by1, by2 = min(ly, ly2), max(ly, ly2)
                rect = self.canvas.create_rectangle(
                    bx1, by1, bx2, by2,
                    outline=hex_color,
                    width=3,
                )
                items.append(rect)
                label_anchor_x = bx1
                label_anchor_y = max(14, by1 - 32)
            else:
                ring = self.canvas.create_oval(
                    lx - 18, ly - 18, lx + 18, ly + 18,
                    outline=hex_color,
                    width=3,
                )
                dot = self.canvas.create_oval(
                    lx - 4, ly - 4, lx + 4, ly + 4,
                    fill=hex_color,
                    outline="",
                )
                ax_end = lx + 34 if lx + 220 < w else lx - 34
                ay_end = max(24, ly - 32)
                arrow = self.canvas.create_line(
                    ax_end, ay_end, lx, ly,
                    fill=hex_color,
                    width=2,
                    arrow=tk.LAST,
                )
                items.extend([ring, dot, arrow])
                label_anchor_x = ax_end if ax_end > lx else max(14, ax_end - 220)
                label_anchor_y = max(14, ay_end - 24)

            if text.strip():
                tmp = self.canvas.create_text(
                    0, 0,
                    text=text.strip(),
                    fill="#f8fafc",
                    font=("Segoe UI", 9, "bold"),
                    width=260,
                    anchor="nw",
                )
                bb = self.canvas.bbox(tmp)
                tw = (bb[2] - bb[0]) if bb else 90
                th = (bb[3] - bb[1]) if bb else 18
                tx = max(14, min(w - tw - 28, label_anchor_x))
                ty = max(14, min(h - th - 86, label_anchor_y))
                pts = _rounded_rect_points(tx - 8, ty - 5, tx + tw + 8, ty + th + 5, r=8)
                pill = self.canvas.create_polygon(
                    pts, fill="#0f141d", outline=hex_color, width=1.5, smooth=True
                )
                self.canvas.coords(tmp, tx, ty)
                self.canvas.tag_raise(tmp)
                items.extend([pill, tmp])

            after_id = None
            entry = (items, after_id)

            def _remove():
                for it in items:
                    self.canvas.delete(it)
                if entry in self._annotations:
                    self._annotations.remove(entry)

            if duration_sec and duration_sec > 0:
                after_id = self.overlay.after(int(duration_sec * 1000), _remove)
                entry = (items, after_id)
            self._annotations.append(entry)

        self._safe_after(_draw)

    def clear_annotations(self):
        def _clear():
            for items, after_id in list(self._annotations):
                if after_id is not None:
                    try:
                        self.overlay.after_cancel(after_id)
                    except tk.TclError:
                        pass
                for it in items:
                    self.canvas.delete(it)
            self._annotations.clear()

        self._safe_after(_clear)

    def close(self):
        if self._closed:
            return
        self._closed = True

        def _shutdown():
            self._close_confirmation_now(resolve_false=True)
            try:
                self.root.quit()
                self.root.destroy()
            except tk.TclError:
                pass

        try:
            self.root.after(0, _shutdown)
        except (RuntimeError, tk.TclError):
            pass

    def run(self):
        try:
            self.root.mainloop()
        finally:
            self._closed = True

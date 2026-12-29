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

# Windows 11 DWM hardware-accelerated rounded corners & border
DWMWA_WINDOW_CORNER_PREFERENCE = 33
DWMWA_BORDER_COLOR = 34
DWMWCP_ROUND = 2

_user32 = ctypes.windll.user32
_user32.GetParent.argtypes = [wintypes.HWND]
_user32.GetParent.restype = wintypes.HWND
_user32.SetWindowDisplayAffinity.argtypes = [wintypes.HWND, wintypes.DWORD]
_user32.SetWindowDisplayAffinity.restype = wintypes.BOOL
_user32.GetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int]
_user32.GetWindowLongW.restype = wintypes.LONG
_user32.SetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int, wintypes.LONG]
_user32.SetWindowLongW.restype = wintypes.LONG

try:
    _dwmapi = ctypes.windll.dwmapi
    _dwmapi.DwmSetWindowAttribute.argtypes = [
        wintypes.HWND,
        wintypes.DWORD,
        ctypes.c_void_p,
        wintypes.DWORD,
    ]
    _dwmapi.DwmSetWindowAttribute.restype = ctypes.c_long
except Exception:
    _dwmapi = None

_TRANSPARENT_KEY = "#010101"

# Skydive dark glass palette
_BG_PILL = "#141821"
_BG_CARD = "#131722"
_BG_BTN = "#202736"
_BG_BTN_HOVER = "#2d374c"
_BORDER_IDLE = "#2b3344"
_BORDER_ACTIVE = "#38bdf8"
_TEXT_PRIMARY = "#f8fafc"
_TEXT_MUTED = "#94a3b8"
_TEXT_DIM = "#64748b"

_COLOR_MAP = {
    "cyan": "#38bdf8",
    "green": "#22c55e",
    "amber": "#f59e0b",
    "red": "#ef4444",
    "violet": "#a78bfa",
}


def _hex_to_colorref(hex_color: str) -> int:
    h = hex_color.lstrip("#")
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return (b << 16) | (g << 8) | r


def _get_top_hwnd(win: tk.Misc) -> int:
    win.update_idletasks()
    wid = win.winfo_id()
    parent = _user32.GetParent(wid)
    return int(parent if parent else wid)


def _apply_dwm_rounded(win: tk.Misc, border_hex: str = _BORDER_IDLE) -> None:
    """Apply native GPU-accelerated Windows 11 rounded corners + subtle border (zero GDI lag)."""
    if _dwmapi is None:
        return
    try:
        hwnd = _get_top_hwnd(win)
        pref = ctypes.c_int(DWMWCP_ROUND)
        _dwmapi.DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            ctypes.byref(pref),
            ctypes.sizeof(pref),
        )
        colorref = wintypes.DWORD(_hex_to_colorref(border_hex))
        _dwmapi.DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            ctypes.byref(colorref),
            ctypes.sizeof(colorref),
        )
    except Exception:
        pass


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


def _make_click_through(win: tk.Misc) -> None:
    hwnd = _get_top_hwnd(win)
    style = _user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
    _user32.SetWindowLongW(
        hwnd,
        GWL_EXSTYLE,
        style | WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
    )


class _IconButton:
    """Lightweight circular vector icon button on a tiny non-colorkey Canvas."""

    def __init__(
        self,
        parent: tk.Misc,
        size: int,
        icon_kind: str,
        command: Callable[[], None],
        bg: str = _BG_BTN,
        hover_bg: str = _BG_BTN_HOVER,
        fg: str = _TEXT_PRIMARY,
        tooltip: str = "",
        on_hover: Optional[Callable[[str], None]] = None,
    ):
        self.size = size
        self.icon_kind = icon_kind
        self.command = command
        self.bg = bg
        self.hover_bg = hover_bg
        self.fg = fg
        self.tooltip = tooltip
        self.on_hover = on_hover
        self._hovered = False

        self.canvas = tk.Canvas(
            parent,
            width=size,
            height=size,
            bg=_BG_PILL,
            highlightthickness=0,
            bd=0,
            cursor="hand2",
        )
        self.cx = size // 2
        self.cy = size // 2
        r = size // 2 - 1
        self.bg_item = self.canvas.create_oval(
            self.cx - r, self.cy - r, self.cx + r, self.cy + r,
            fill=bg, outline="",
        )
        self.icon_items: List[int] = []
        self._draw_icon(icon_kind, fg)

        self.canvas.bind("<Enter>", self._on_enter)
        self.canvas.bind("<Leave>", self._on_leave)
        self.canvas.bind("<Button-1>", self._on_click)

    def pack(self, **kwargs):
        self.canvas.pack(**kwargs)

    def _clear_icon(self):
        for it in self.icon_items:
            self.canvas.delete(it)
        self.icon_items.clear()

    def _draw_icon(self, kind: str, fg: str):
        cx, cy = self.cx, self.cy
        c = self.canvas
        if kind == "send":
            self.icon_items.append(c.create_line(cx, cy + 5, cx, cy - 5, fill=fg, width=2, capstyle=tk.ROUND))
            self.icon_items.append(c.create_line(cx - 4, cy - 1, cx, cy - 5, fill=fg, width=2, capstyle=tk.ROUND))
            self.icon_items.append(c.create_line(cx + 4, cy - 1, cx, cy - 5, fill=fg, width=2, capstyle=tk.ROUND))
        elif kind == "stop":
            self.icon_items.append(c.create_rectangle(cx - 4, cy - 4, cx + 4, cy + 4, fill=fg, outline=""))
        elif kind == "pause":
            self.icon_items.append(c.create_line(cx - 3, cy - 5, cx - 3, cy + 5, fill=fg, width=2, capstyle=tk.ROUND))
            self.icon_items.append(c.create_line(cx + 3, cy - 5, cx + 3, cy + 5, fill=fg, width=2, capstyle=tk.ROUND))
        elif kind == "play":
            self.icon_items.append(c.create_polygon(cx - 3, cy - 5, cx + 5, cy, cx - 3, cy + 5, fill=fg, outline=""))
        elif kind == "focus":
            self.icon_items.append(c.create_oval(cx - 5, cy - 5, cx + 5, cy + 5, outline=fg, width=1.6))
            self.icon_items.append(c.create_oval(cx - 1.5, cy - 1.5, cx + 1.5, cy + 1.5, fill=fg, outline=""))
        elif kind == "clear":
            self.icon_items.append(c.create_line(cx - 5, cy + 4, cx + 5, cy + 4, fill=fg, width=1.6, capstyle=tk.ROUND))
            self.icon_items.append(c.create_line(cx - 3, cy - 4, cx + 4, cy + 1, fill=fg, width=1.6, capstyle=tk.ROUND))
            self.icon_items.append(c.create_line(cx + 4, cy - 4, cx - 3, cy + 1, fill=fg, width=1.6, capstyle=tk.ROUND))
        elif kind == "close":
            self.icon_items.append(c.create_line(cx - 4, cy - 4, cx + 4, cy + 4, fill=fg, width=1.8, capstyle=tk.ROUND))
            self.icon_items.append(c.create_line(cx + 4, cy - 4, cx - 4, cy + 4, fill=fg, width=1.8, capstyle=tk.ROUND))
        elif kind.startswith("text:"):
            txt = kind.split(":", 1)[1]
            self.icon_items.append(c.create_text(cx, cy, text=txt, fill=fg, font=("Consolas", 7, "bold")))

    def set_appearance(
        self,
        icon_kind: Optional[str] = None,
        bg: Optional[str] = None,
        hover_bg: Optional[str] = None,
        fg: Optional[str] = None,
        tooltip: Optional[str] = None,
    ):
        if bg is not None:
            self.bg = bg
        if hover_bg is not None:
            self.hover_bg = hover_bg
        if fg is not None:
            self.fg = fg
        if tooltip is not None:
            self.tooltip = tooltip
        self.canvas.itemconfig(self.bg_item, fill=self.hover_bg if self._hovered else self.bg)
        if icon_kind is not None or fg is not None:
            self.icon_kind = icon_kind or self.icon_kind
            self._clear_icon()
            self._draw_icon(self.icon_kind, self.fg)

    def _on_enter(self, _event):
        self._hovered = True
        self.canvas.itemconfig(self.bg_item, fill=self.hover_bg)
        if self.on_hover and self.tooltip:
            self.on_hover(self.tooltip)

    def _on_leave(self, _event):
        self._hovered = False
        self.canvas.itemconfig(self.bg_item, fill=self.bg)
        if self.on_hover:
            self.on_hover("")

    def _on_click(self, _event):
        self.command()


class SkyDuckUI:
    """Zero-lag Skydive UI: DWM GPU-rounded HUD + lightweight dedicated chat bubble + lazy overlay."""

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
        self._busy = False
        self._closed = False
        self._drag_origin = (0, 0)
        self._status_color = "#eab308"
        self._placeholder_active = False
        self._placeholder_text = "Hỏi skyDuck hoặc nhập lệnh...  (Ctrl+Alt+Space)"
        self._telemetry_text = "Esc: hủy  |  Esc x2: tắt"

        # Chat bubble state (dedicated small GPU-composited Toplevel -> <0.2ms update, zero lag!)
        self._reply_text = ""
        self._last_action = ""
        self._bubble_fade_ms = 9000
        self._bubble_fade_id: Optional[str] = None
        self._bubble_flush_id: Optional[str] = None
        self._bubble_visible = False

        # Overlay cursor & annotation state (only drawn when actually active)
        self._cursor_pos: Optional[Tuple[float, float]] = None
        self._cursor_poly: Optional[int] = None
        self._cursor_tag_bg: Optional[int] = None
        self._cursor_tag_txt: Optional[int] = None
        self._cursor_anim_id: Optional[str] = None
        self._cursor_fade_id: Optional[str] = None
        self._last_anchor_px: Optional[Tuple[int, int]] = None
        self._annotations: List[Tuple[List[int], Optional[str]]] = []

        self._confirm_win: Optional[tk.Toplevel] = None
        self._confirm_cb: Optional[Callable[[bool], None]] = None
        self._handoff_win: Optional[tk.Toplevel] = None
        self._handoff_cb: Optional[Callable[[bool], None]] = None

        self.mon = get_monitor_rect(monitor_index)

        # 1. Main HUD window: NO -transparentcolor (uses fast Windows 11 DWM rounded corners!)
        self.root = tk.Tk()
        self.root.title("skyDuck")
        self.root.overrideredirect(True)
        self.root.attributes("-topmost", True)
        self.root.attributes("-alpha", 0.96)
        self.root.configure(bg=_BG_PILL)
        self.root.protocol("WM_DELETE_WINDOW", self._handle_exit)

        self.hud_w = 680
        self.hud_h = 64
        x = self.mon["left"] + (self.mon["width"] - self.hud_w) // 2
        y = self.mon["top"] + self.mon["height"] - self.hud_h - 54
        self.root.geometry(f"{self.hud_w}x{self.hud_h}+{x}+{y}")

        self._build_hud()
        self._build_chat_card()
        self._build_click_overlay()

        _apply_dwm_rounded(self.root, _BORDER_IDLE)
        _apply_dwm_rounded(self.chat_win, "#2a3548")

        self.own_hwnds: Set[int] = {
            _get_top_hwnd(self.root),
            int(self.root.winfo_id()),
            _get_top_hwnd(self.chat_win),
            int(self.chat_win.winfo_id()),
            _get_top_hwnd(self.overlay),
            int(self.overlay.winfo_id()),
        }

        _exclude_from_capture(self.root, "HUD")
        _exclude_from_capture(self.chat_win, "ChatCard")
        _exclude_from_capture(self.overlay, "Overlay")

    def _build_hud(self):
        container = tk.Frame(self.root, bg=_BG_PILL, padx=12, pady=6)
        container.pack(fill="both", expand=True)

        top_row = tk.Frame(container, bg=_BG_PILL)
        top_row.pack(fill="x")

        # Status orb (static vector, color changes on state transitions -> zero idle repaints)
        self.orb_canvas = tk.Canvas(
            top_row, width=18, height=18, bg=_BG_PILL, highlightthickness=0, cursor="fleur"
        )
        self.orb_canvas.pack(side="left", padx=(0, 6))
        self.orb_ring = self.orb_canvas.create_oval(2, 2, 16, 16, outline="#eab308", width=1.4)
        self.orb_core = self.orb_canvas.create_oval(5, 5, 13, 13, fill="#eab308", outline="")

        self.status_var = tk.StringVar(value="Kết nối...")
        self.status_label = tk.Label(
            top_row,
            textvariable=self.status_var,
            fg=_TEXT_MUTED,
            bg=_BG_PILL,
            font=("Segoe UI", 8, "bold"),
            width=11,
            anchor="w",
            cursor="fleur",
        )
        self.status_label.pack(side="left", padx=(0, 6))

        for w in (self.orb_canvas, self.status_label, container):
            w.bind("<ButtonPress-1>", self._start_drag)
            w.bind("<B1-Motion>", self._on_drag)

        # Thin vertical divider
        tk.Frame(top_row, bg="#252e3f", width=1, height=22).pack(side="left", padx=(0, 8))

        # Clean frameless chat input
        self.entry = tk.Entry(
            top_row,
            bg=_BG_PILL,
            fg=_TEXT_PRIMARY,
            insertbackground="#38bdf8",
            relief="flat",
            borderwidth=0,
            highlightthickness=0,
            font=("Segoe UI", 10),
        )
        self.entry.pack(side="left", fill="x", expand=True, ipady=4, padx=(0, 8))
        self.entry.bind("<Return>", self._submit)
        self.entry.bind("<FocusIn>", self._on_entry_focus_in)
        self.entry.bind("<FocusOut>", self._on_entry_focus_out)
        self.entry.bind("<KeyRelease>", self._on_entry_key)
        self._set_placeholder()

        # Right-side circular vector icon cluster
        self.btn_action = _IconButton(
            top_row, 30, "send",
            command=self._on_primary_btn,
            bg="#f8fafc", hover_bg="#e2e8f0", fg="#0f172a",
            tooltip="Gửi lệnh (Enter)",
            on_hover=self._set_hover_hint,
        )
        self.btn_action.pack(side="left", padx=(0, 5))

        self.btn_focus = _IconButton(
            top_row, 28, "focus",
            command=self._toggle_auto_focus,
            bg="#164e63", hover_bg="#0e7490", fg="#e0f2fe",
            tooltip="Tự focus ô chat: BẬT",
            on_hover=self._set_hover_hint,
        )
        self.btn_focus.pack(side="left", padx=(0, 4))

        self.btn_res = _IconButton(
            top_row, 28,
            f"text:{'960' if self.current_width <= 960 else 'HD'}",
            command=self._toggle_resolution,
            bg=_BG_BTN, hover_bg=_BG_BTN_HOVER,
            fg="#38bdf8" if self.current_width <= 960 else _TEXT_MUTED,
            tooltip=f"Độ phân giải: {self.current_width}px (bấm để đổi)",
            on_hover=self._set_hover_hint,
        )
        self.btn_res.pack(side="left", padx=(0, 4))

        self.btn_clear = _IconButton(
            top_row, 28, "clear",
            command=self.clear_annotations,
            bg=_BG_BTN, hover_bg=_BG_BTN_HOVER, fg=_TEXT_MUTED,
            tooltip="Xóa nét vẽ trên màn hình",
            on_hover=self._set_hover_hint,
        )
        self.btn_clear.pack(side="left", padx=(0, 4))

        self.btn_pause = _IconButton(
            top_row, 28, "pause",
            command=self._toggle_pause,
            bg=_BG_BTN, hover_bg=_BG_BTN_HOVER, fg=_TEXT_PRIMARY,
            tooltip="Tạm dừng / Tiếp tục",
            on_hover=self._set_hover_hint,
        )
        self.btn_pause.pack(side="left", padx=(0, 4))

        self.btn_close = _IconButton(
            top_row, 28, "close",
            command=self._handle_exit,
            bg="#3b181c", hover_bg="#dc2626", fg="#fca5a5",
            tooltip="Tắt skyDuck (Esc x2)",
            on_hover=self._set_hover_hint,
        )
        self.btn_close.pack(side="left")

        # Subtle single-line telemetry / tooltip strip
        self.meta_var = tk.StringVar(value=self._telemetry_text)
        self.meta_label = tk.Label(
            container,
            textvariable=self.meta_var,
            fg=_TEXT_DIM,
            bg=_BG_PILL,
            font=("Consolas", 8),
            anchor="center",
        )
        self.meta_label.pack(fill="x", pady=(2, 0))

    def _build_chat_card(self):
        """Dedicated tiny GPU-composited floating chat card above HUD (eliminates fullscreen repaint lag)."""
        self.chat_win = tk.Toplevel(self.root)
        self.chat_win.overrideredirect(True)
        self.chat_win.attributes("-topmost", True)
        self.chat_win.attributes("-alpha", 0.95)
        self.chat_win.configure(bg=_BG_CARD)

        frame = tk.Frame(self.chat_win, bg=_BG_CARD, padx=14, pady=9)
        frame.pack(fill="both", expand=True)

        header_row = tk.Frame(frame, bg=_BG_CARD)
        header_row.pack(fill="x")

        dot = tk.Canvas(header_row, width=8, height=8, bg=_BG_CARD, highlightthickness=0)
        dot.pack(side="left", padx=(0, 6), pady=2)
        dot.create_oval(1, 1, 7, 7, fill="#38bdf8", outline="")

        self.chat_header_var = tk.StringVar(value="skyDuck")
        tk.Label(
            header_row,
            textvariable=self.chat_header_var,
            fg="#7dd3fc",
            bg=_BG_CARD,
            font=("Segoe UI", 8, "bold"),
            anchor="w",
        ).pack(side="left")

        self.chat_body_var = tk.StringVar(value="")
        self.chat_body_label = tk.Label(
            frame,
            textvariable=self.chat_body_var,
            fg=_TEXT_PRIMARY,
            bg=_BG_CARD,
            font=("Segoe UI", 10),
            justify="left",
            wraplength=440,
            anchor="w",
        )
        self.chat_body_label.pack(fill="x", pady=(3, 0))

        self.chat_win.update_idletasks()
        _make_click_through(self.chat_win)
        self.chat_win.withdraw()

    def _build_click_overlay(self):
        self.overlay = tk.Toplevel(self.root)
        self.overlay.overrideredirect(True)
        self.overlay.attributes("-topmost", True)
        self.overlay.attributes("-transparentcolor", _TRANSPARENT_KEY)
        self.overlay.geometry(
            f"{self.mon['width']}x{self.mon['height']}+{self.mon['left']}+{self.mon['top']}"
        )
        self.overlay.configure(bg=_TRANSPARENT_KEY)

        self.canvas = tk.Canvas(
            self.overlay,
            width=self.mon["width"],
            height=self.mon["height"],
            bg=_TRANSPARENT_KEY,
            highlightthickness=0,
        )
        self.canvas.pack()
        _make_click_through(self.overlay)

    def _set_hover_hint(self, hint: str):
        if hint:
            self.meta_var.set(hint[:78])
            self.meta_label.config(fg=_TEXT_MUTED)
        else:
            self.meta_var.set(self._telemetry_text)
            self.meta_label.config(fg=_TEXT_DIM)

    def _set_placeholder(self):
        if self.entry.get():
            return
        self._placeholder_active = True
        self.entry.insert(0, self._placeholder_text)
        self.entry.config(fg=_TEXT_DIM)

    def _clear_placeholder(self):
        if self._placeholder_active:
            self._placeholder_active = False
            self.entry.delete(0, tk.END)
            self.entry.config(fg=_TEXT_PRIMARY)

    def _on_entry_focus_in(self, _event=None):
        self._clear_placeholder()
        _apply_dwm_rounded(self.root, _BORDER_ACTIVE)

    def _on_entry_focus_out(self, _event=None):
        if not self.entry.get().strip():
            self._set_placeholder()
        _apply_dwm_rounded(self.root, self._status_color if self._busy else _BORDER_IDLE)

    def _on_entry_key(self, _event=None):
        if self._busy:
            return
        has_text = (not self._placeholder_active) and bool(self.entry.get().strip())
        if has_text:
            self.btn_action.set_appearance(bg="#38bdf8", hover_bg="#0ea5e9", fg="#082f49")
        else:
            self.btn_action.set_appearance(bg="#f8fafc", hover_bg="#e2e8f0", fg="#0f172a")

    def _on_primary_btn(self):
        if self._busy:
            self._handle_cancel()
        else:
            self._submit()

    def is_own_hwnd(self, hwnd: int) -> bool:
        return bool(hwnd) and int(hwnd) in self.own_hwnds

    def _start_drag(self, event):
        self._drag_origin = (event.x_root - self.root.winfo_x(), event.y_root - self.root.winfo_y())

    def _on_drag(self, event):
        nx = event.x_root - self._drag_origin[0]
        ny = event.y_root - self._drag_origin[1]
        self.root.geometry(f"+{nx}+{ny}")
        if self._bubble_visible:
            self._position_chat_card()

    def _submit(self, _event=None):
        if self._placeholder_active:
            return
        text = self.entry.get().strip()
        if not text:
            return
        self.entry.delete(0, tk.END)
        self._on_entry_key()
        self.clear_reply()
        self.on_command(text)

    def _toggle_auto_focus(self):
        self.auto_focus = not self.auto_focus
        self.btn_focus.set_appearance(
            bg="#164e63" if self.auto_focus else _BG_BTN,
            hover_bg="#0e7490" if self.auto_focus else _BG_BTN_HOVER,
            fg="#e0f2fe" if self.auto_focus else _TEXT_DIM,
            tooltip="Tự focus ô chat: BẬT" if self.auto_focus else "Tự focus ô chat: TẮT",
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
                self._clear_placeholder()
                self.entry.focus_force()
                self.entry.icursor(tk.END)
            except Exception:
                pass

        self._safe_after(_apply)

    def _toggle_resolution(self):
        self.current_width = 960 if self.current_width > 960 else 1280
        self.btn_res.set_appearance(
            icon_kind=f"text:{'960' if self.current_width <= 960 else 'HD'}",
            fg="#38bdf8" if self.current_width <= 960 else _TEXT_MUTED,
            tooltip=f"Độ phân giải: {self.current_width}px (bấm để đổi)",
        )
        if self.on_toggle_resolution:
            self.on_toggle_resolution(self.current_width)

    def _handle_cancel(self):
        if self.on_cancel:
            self.on_cancel()

    def _toggle_pause(self):
        self.paused = not self.paused
        self.btn_pause.set_appearance(
            icon_kind="play" if self.paused else "pause",
            bg="#713f12" if self.paused else _BG_BTN,
            hover_bg="#a16207" if self.paused else _BG_BTN_HOVER,
            fg="#fef08a" if self.paused else _TEXT_PRIMARY,
        )
        self.set_status(
            "Tạm dừng" if self.paused else "Sẵn sàng",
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
    # Human-in-the-loop Handoff Bar (e.g. Login / 2FA / CAPTCHA -> Auto-Resume)
    # ========================================================================
    def show_handoff_bar(self, reason: str, on_done: Callable[[bool], None]):
        def _open():
            self._close_handoff_now(resolve_false=True)
            self._handoff_cb = on_done

            win = tk.Toplevel(self.root)
            win.overrideredirect(True)
            win.attributes("-topmost", True)
            win.attributes("-alpha", 0.97)
            win.configure(bg="#111d2c")

            w, h = 580, 50
            x = self.mon["left"] + (self.mon["width"] - w) // 2
            y = self.mon["top"] + self.mon["height"] - h - 128
            win.geometry(f"{w}x{h}+{x}+{y}")

            inner = tk.Frame(win, bg="#111d2c", padx=14, pady=8)
            inner.pack(fill="both", expand=True)

            dot = tk.Canvas(inner, width=10, height=10, bg="#111d2c", highlightthickness=0)
            dot.pack(side="left", padx=(0, 8))
            dot.create_oval(1, 1, 9, 9, fill="#38bdf8", outline="")

            tk.Label(
                inner,
                text=f"Cần bạn thao tác: {reason[:52]}",
                fg="#e0f2fe",
                bg="#111d2c",
                font=("Segoe UI", 9, "bold"),
                anchor="w",
            ).pack(side="left", fill="x", expand=True, padx=(0, 10))

            tk.Button(
                inner,
                text="Đã xong, tiếp tục",
                command=lambda: self._resolve_handoff(True),
                bg="#0284c7",
                fg="#ffffff",
                activebackground="#0ea5e9",
                activeforeground="#ffffff",
                relief="flat",
                font=("Segoe UI", 8, "bold"),
                padx=10,
                pady=4,
                cursor="hand2",
            ).pack(side="left", padx=(0, 6))

            tk.Button(
                inner,
                text="Hủy",
                command=lambda: self._resolve_handoff(False),
                bg="#334155",
                fg="#e2e8f0",
                activebackground="#475569",
                activeforeground="#ffffff",
                relief="flat",
                font=("Segoe UI", 8, "bold"),
                padx=8,
                pady=4,
                cursor="hand2",
            ).pack(side="left")

            _apply_dwm_rounded(win, "#38bdf8")
            self._handoff_win = win
            self.own_hwnds.add(_get_top_hwnd(win))
            self.own_hwnds.add(int(win.winfo_id()))
            _exclude_from_capture(win, "HandoffBar")

        self._safe_after(_open)

    def _resolve_handoff(self, done: bool):
        cb = self._handoff_cb
        self._handoff_cb = None
        self._close_handoff_now(resolve_false=False)
        if cb:
            cb(done)

    def _close_handoff_now(self, resolve_false: bool = False):
        if resolve_false and self._handoff_cb is not None:
            cb = self._handoff_cb
            self._handoff_cb = None
            cb(False)
        if self._handoff_win is not None:
            try:
                self._handoff_win.destroy()
            except tk.TclError:
                pass
            self._handoff_win = None

    def hide_handoff_bar(self):
        self._safe_after(lambda: self._close_handoff_now(resolve_false=False))

    # ========================================================================
    # Confirmation Bar (for sensitive/destructive actions)
    # ========================================================================
    def show_confirmation(self, message: str, on_decision: Callable[[bool], None]):
        def _open():
            self._close_confirmation_now(resolve_false=True)
            self._confirm_cb = on_decision

            win = tk.Toplevel(self.root)
            win.overrideredirect(True)
            win.attributes("-topmost", True)
            win.attributes("-alpha", 0.97)
            win.configure(bg="#1d160b")

            w, h = 560, 50
            x = self.mon["left"] + (self.mon["width"] - w) // 2
            y = self.mon["top"] + self.mon["height"] - h - 128
            win.geometry(f"{w}x{h}+{x}+{y}")

            inner = tk.Frame(win, bg="#1d160b", padx=14, pady=8)
            inner.pack(fill="both", expand=True)

            tk.Label(
                inner,
                text=f"Xác nhận: {message[:56]}",
                fg="#fef3c7",
                bg="#1d160b",
                font=("Segoe UI", 9, "bold"),
                anchor="w",
            ).pack(side="left", fill="x", expand=True, padx=(0, 10))

            tk.Button(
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
            ).pack(side="left", padx=(0, 6))

            tk.Button(
                inner,
                text="Hủy bỏ",
                command=lambda: self._resolve_confirmation(False),
                bg="#7f1d1d",
                fg="#fecaca",
                activebackground="#dc2626",
                activeforeground="#ffffff",
                relief="flat",
                font=("Segoe UI", 8, "bold"),
                padx=10,
                pady=4,
                cursor="hand2",
            ).pack(side="left")

            _apply_dwm_rounded(win, "#f59e0b")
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
    # Ultra-fast GPU-composited floating chat card (zero lag while streaming!)
    # ========================================================================
    def _position_chat_card(self):
        try:
            self.chat_win.update_idletasks()
            cw = max(260, min(480, self.chat_win.winfo_reqwidth()))
            ch = max(48, min(180, self.chat_win.winfo_reqheight()))
            hx = self.root.winfo_x()
            hy = self.root.winfo_y()
            bx = hx + (self.hud_w - cw) // 2
            by = hy - ch - 10
            bx = max(self.mon["left"] + 16, min(self.mon["left"] + self.mon["width"] - cw - 16, bx))
            by = max(self.mon["top"] + 16, by)
            self.chat_win.geometry(f"{cw}x{ch}+{bx}+{by}")
        except tk.TclError:
            pass

    def _hide_bubble_now(self):
        self._bubble_visible = False
        if self._bubble_fade_id is not None:
            try:
                self.root.after_cancel(self._bubble_fade_id)
            except tk.TclError:
                pass
            self._bubble_fade_id = None
        try:
            self.chat_win.withdraw()
        except tk.TclError:
            pass

    def _schedule_bubble_flush(self):
        if self._closed or self._bubble_flush_id is not None:
            return
        # 80ms coalescing on native Label -> silky smooth streaming, <1% CPU!
        self._bubble_flush_id = self.root.after(80, self._flush_bubble_now)

    def _flush_bubble_now(self):
        self._bubble_flush_id = None
        if self._closed:
            return

        clean = " ".join(self._reply_text.strip().split())
        action_tag = self._last_action.strip()
        if not clean and not action_tag:
            self._hide_bubble_now()
            return

        header_text = f"skyDuck  /  {action_tag}" if action_tag else "skyDuck"
        self.chat_header_var.set(header_text)
        self.chat_body_var.set(clean if clean else "...")

        if not self._bubble_visible:
            self.chat_win.deiconify()
            self._bubble_visible = True
        self._position_chat_card()

        if self._bubble_fade_id is not None:
            try:
                self.root.after_cancel(self._bubble_fade_id)
            except tk.TclError:
                pass
            self._bubble_fade_id = None
        if self._bubble_fade_ms > 0:
            self._bubble_fade_id = self.root.after(self._bubble_fade_ms, self._hide_bubble_now)

    # ========================================================================
    # Thread-safe UI update methods
    # ========================================================================
    def set_status(self, text: str, color: str = "#22c55e"):
        def _apply():
            self._status_color = color
            short = text.replace("Đang ", "").strip()[:12]
            self.status_var.set(short)
            self.status_label.config(fg=_TEXT_PRIMARY if self._busy else _TEXT_MUTED)
            self.orb_canvas.itemconfig(self.orb_core, fill=color)
            self.orb_canvas.itemconfig(self.orb_ring, outline=color)
            if self._busy:
                _apply_dwm_rounded(self.root, color)

        self._safe_after(_apply)

    def set_busy(self, busy: bool):
        def _apply():
            self._busy = busy
            if busy:
                self.btn_action.set_appearance(
                    icon_kind="stop",
                    bg="#d97706",
                    hover_bg="#f59e0b",
                    fg="#ffffff",
                    tooltip="Hủy tác vụ đang chạy (Esc)",
                )
            else:
                self.btn_action.set_appearance(
                    icon_kind="send",
                    bg="#f8fafc",
                    hover_bg="#e2e8f0",
                    fg="#0f172a",
                    tooltip="Gửi lệnh (Enter)",
                )
                _apply_dwm_rounded(self.root, _BORDER_IDLE)

        self._safe_after(_apply)

    def set_telemetry(self, text: str):
        def _apply():
            self._telemetry_text = text[:78]
            self.meta_var.set(self._telemetry_text)

        self._safe_after(_apply)

    def set_action(self, text: str):
        def _apply():
            self._last_action = text[:34]
            self._bubble_fade_ms = 6500
            self._schedule_bubble_flush()

        self._safe_after(_apply)

    def clear_reply(self):
        def _apply():
            self._reply_text = ""
            self._last_action = ""
            if self._bubble_flush_id is not None:
                try:
                    self.root.after_cancel(self._bubble_flush_id)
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
            self._last_action = action_tag[:34]
            self._bubble_fade_ms = fade_ms
            self._schedule_bubble_flush()

        self._safe_after(_apply)

    # ========================================================================
    # Lightweight click-through screen overlay (cursor, click, grounding, annotations)
    # ========================================================================
    def _ensure_cursor_items(self, label: str):
        if self._cursor_poly is not None:
            self.canvas.itemconfig(self._cursor_tag_txt, text=label)
            return
        self._cursor_poly = self.canvas.create_polygon(
            0, 0, 15, 11, 8, 12, 5, 19,
            fill="#38bdf8",
            outline="#0f172a",
            width=1.2,
            state="hidden",
        )
        tag_w = max(52, len(label) * 6 + 14)
        self._cursor_tag_bg = self.canvas.create_rectangle(
            14, 13, 14 + tag_w, 30,
            fill="#131823",
            outline="#38bdf8",
            width=1,
            state="hidden",
        )
        self._cursor_tag_txt = self.canvas.create_text(
            20, 21,
            text=label,
            fill="#e0f2fe",
            font=("Segoe UI", 8, "bold"),
            anchor="w",
            state="hidden",
        )

    def _place_cursor(self, lx: float, ly: float, label: str = "skyDuck"):
        tag_w = max(52, len(label) * 6 + 14)
        self.canvas.coords(
            self._cursor_poly,
            lx, ly, lx + 15, ly + 11, lx + 8, ly + 12, lx + 5, ly + 19,
        )
        self.canvas.coords(self._cursor_tag_bg, lx + 14, ly + 13, lx + 14 + tag_w, ly + 30)
        self.canvas.coords(self._cursor_tag_txt, lx + 20, ly + 21)
        for item in (self._cursor_poly, self._cursor_tag_bg, self._cursor_tag_txt):
            self.canvas.itemconfig(item, state="normal")
            self.canvas.tag_raise(item)

    def _hide_cursor(self):
        self._cursor_fade_id = None
        for item in (self._cursor_poly, self._cursor_tag_bg, self._cursor_tag_txt):
            if item is not None:
                self.canvas.itemconfig(item, state="hidden")

    def show_ai_cursor(self, px: int, py: int, label: str = "skyDuck", fade_ms: int = 3500):
        self._last_anchor_px = (px, py)
        tx, ty = self._to_local(px, py)

        def _place():
            self._ensure_cursor_items(label)
            if self._cursor_fade_id is not None:
                try:
                    self.overlay.after_cancel(self._cursor_fade_id)
                except tk.TclError:
                    pass
                self._cursor_fade_id = None
            # Single crisp placement (avoids 7 fullscreen GDI repaints per move!)
            self._cursor_pos = (float(tx), float(ty))
            self._place_cursor(tx, ty, label)
            self._cursor_fade_id = self.overlay.after(fade_ms, self._hide_cursor)

        self._safe_after(_place)

    def flash_click(self, px: int, py: int, button: str = "left", duration_ms: int = 420):
        self._last_anchor_px = (px, py)
        lx, ly = self._to_local(px, py)
        color = "#38bdf8" if button == "left" else "#f59e0b"

        def _draw():
            ring = self.canvas.create_oval(lx - 16, ly - 16, lx + 16, ly + 16, outline=color, width=3)
            dot = self.canvas.create_oval(lx - 4, ly - 4, lx + 4, ly + 4, fill=color, outline="")
            self.overlay.after(
                duration_ms,
                lambda: (self.canvas.delete(ring), self.canvas.delete(dot)),
            )

        self._safe_after(_draw)

    def flash_drag(self, px1: int, py1: int, px2: int, py2: int, duration_ms: int = 500):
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
        duration_ms: int = 600,
    ):
        x1, y1 = self._to_local(px1, py1)
        x2, y2 = self._to_local(px2, py2)
        self._last_anchor_px = ((px1 + px2) // 2, (py1 + py2) // 2)

        def _draw():
            rect = self.canvas.create_rectangle(x1 - 2, y1 - 2, x2 + 2, y2 + 2, outline="#22c55e", width=2)
            tag_item = None
            if label:
                tag_item = self.canvas.create_text(
                    max(6, x1),
                    max(10, y1 - 12),
                    text=label[:28],
                    fill="#4ade80",
                    font=("Segoe UI", 8, "bold"),
                    anchor="w",
                )

            def _clear():
                self.canvas.delete(rect)
                if tag_item is not None:
                    self.canvas.delete(tag_item)

            self.overlay.after(duration_ms, _clear)

        self._safe_after(_draw)

    def flash_zoom_box(self, px1: int, py1: int, px2: int, py2: int, duration_ms: int = 850):
        x1, y1 = self._to_local(px1, py1)
        x2, y2 = self._to_local(px2, py2)
        self._last_anchor_px = ((px1 + px2) // 2, (py1 + py2) // 2)

        def _draw():
            rect = self.canvas.create_rectangle(x1, y1, x2, y2, outline="#facc15", width=2, dash=(6, 4))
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
        """Draw a highlight box or callout arrow with a floating label."""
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
                rect = self.canvas.create_rectangle(bx1, by1, bx2, by2, outline=hex_color, width=3)
                items.append(rect)
                label_anchor_x = bx1
                label_anchor_y = max(14, by1 - 32)
            else:
                ring = self.canvas.create_oval(lx - 18, ly - 18, lx + 18, ly + 18, outline=hex_color, width=3)
                dot = self.canvas.create_oval(lx - 4, ly - 4, lx + 4, ly + 4, fill=hex_color, outline="")
                ax_end = lx + 34 if lx + 220 < w else lx - 34
                ay_end = max(24, ly - 32)
                arrow = self.canvas.create_line(ax_end, ay_end, lx, ly, fill=hex_color, width=2, arrow=tk.LAST)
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
                ty = max(14, min(h - th - 140, label_anchor_y))
                pill = self.canvas.create_rectangle(
                    tx - 8, ty - 5, tx + tw + 8, ty + th + 5,
                    fill="#131823", outline=hex_color, width=1.5,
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
            self._close_handoff_now(resolve_false=True)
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

import ctypes
from ctypes import wintypes
import os
from pathlib import Path
import re
import subprocess
import time
from typing import Callable, List, Optional, Tuple
import webbrowser

import pyautogui
from pynput import keyboard
import pyperclip

from screen import (
    enable_dpi_awareness,
    get_active_window_title,
    get_cursor_physical,
    get_monitor_rect,
)
from uia_control import find_ui_element, list_ui_elements

enable_dpi_awareness()

pyautogui.PAUSE = 0.0
pyautogui.FAILSAFE = False

MOUSEEVENTF_LEFTDOWN = 0x0002
MOUSEEVENTF_LEFTUP = 0x0004
MOUSEEVENTF_RIGHTDOWN = 0x0008
MOUSEEVENTF_RIGHTUP = 0x0010
MOUSEEVENTF_MIDDLEDOWN = 0x0020
MOUSEEVENTF_MIDDLEUP = 0x0040

# Win32 SendInput constants and 32/64-bit safe structs for Unicode typing
INPUT_KEYBOARD = 1
KEYEVENTF_KEYUP = 0x0002
KEYEVENTF_UNICODE = 0x0004
VK_RETURN = 0x0D
VK_TAB = 0x09

ULONG_PTR = ctypes.c_size_t


class _MOUSEINPUT(ctypes.Structure):
    _fields_ = [
        ("dx", wintypes.LONG),
        ("dy", wintypes.LONG),
        ("mouseData", wintypes.DWORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class _KEYBDINPUT(ctypes.Structure):
    _fields_ = [
        ("wVk", wintypes.WORD),
        ("wScan", wintypes.WORD),
        ("dwFlags", wintypes.DWORD),
        ("time", wintypes.DWORD),
        ("dwExtraInfo", ULONG_PTR),
    ]


class _HARDWAREINPUT(ctypes.Structure):
    _fields_ = [
        ("uMsg", wintypes.DWORD),
        ("wParamL", wintypes.WORD),
        ("wParamH", wintypes.WORD),
    ]


class _INPUT_UNION(ctypes.Union):
    _fields_ = [
        ("mi", _MOUSEINPUT),
        ("ki", _KEYBDINPUT),
        ("hi", _HARDWAREINPUT),
    ]


class _INPUT(ctypes.Structure):
    _fields_ = [
        ("type", wintypes.DWORD),
        ("union", _INPUT_UNION),
    ]


_KEY_ALIASES = {
    "control": "ctrl",
    "lctrl": "ctrl",
    "rctrl": "ctrl",
    "windows": "win",
    "super": "win",
    "meta": "win",
    "lwin": "win",
    "rwin": "win",
    "escape": "esc",
    "return": "enter",
    "del": "delete",
    "bs": "backspace",
    "spacebar": "space",
    "pgup": "pageup",
    "pgdn": "pagedown",
}


def _normalize_key(key: str) -> str:
    k = str(key).strip().lower()
    return _KEY_ALIASES.get(k, k)


_user32 = ctypes.windll.user32
_user32.SendInput.argtypes = [wintypes.UINT, ctypes.POINTER(_INPUT), ctypes.c_int]
_user32.SendInput.restype = wintypes.UINT


def _send_vk(vk: int) -> None:
    events = (_INPUT * 2)()
    events[0].type = INPUT_KEYBOARD
    events[0].union.ki = _KEYBDINPUT(vk, 0, 0, 0, 0)
    events[1].type = INPUT_KEYBOARD
    events[1].union.ki = _KEYBDINPUT(vk, 0, KEYEVENTF_KEYUP, 0, 0)
    _user32.SendInput(2, events, ctypes.sizeof(_INPUT))


def _send_unicode_units_batch(units: List[int]) -> None:
    """Send a batch of UTF-16LE code units in a single SendInput call for instant typing."""
    if not units:
        return
    count = len(units) * 2
    events = (_INPUT * count)()
    idx = 0
    for unit in units:
        events[idx].type = INPUT_KEYBOARD
        events[idx].union.ki = _KEYBDINPUT(0, unit, KEYEVENTF_UNICODE, 0, 0)
        idx += 1
        events[idx].type = INPUT_KEYBOARD
        events[idx].union.ki = _KEYBDINPUT(0, unit, KEYEVENTF_UNICODE | KEYEVENTF_KEYUP, 0, 0)
        idx += 1
    _user32.SendInput(count, events, ctypes.sizeof(_INPUT))


class OSController:
    def __init__(
        self,
        monitor_index: int = 1,
        on_kill: Optional[Callable[[], None]] = None,
        on_cancel: Optional[Callable[[], None]] = None,
        on_focus_chat: Optional[Callable[[], None]] = None,
    ):
        self.monitor_index = monitor_index
        self.killed = False
        self._on_kill = on_kill
        self._on_cancel = on_cancel
        self._on_focus_chat = on_focus_chat
        self._last_esc_time = 0.0
        self._pressed_mods = set()
        self._listener: Optional[keyboard.Listener] = None

    def start_kill_switch(self) -> None:
        """Esc cancels task; Esc x2 exits skyDuck; Ctrl+Alt+Space focuses chat input."""
        if self._listener is not None:
            return

        def on_press(key):
            if key in (keyboard.Key.ctrl_l, keyboard.Key.ctrl_r):
                self._pressed_mods.add("ctrl")
            elif key in (keyboard.Key.alt_l, keyboard.Key.alt_r, keyboard.Key.alt_gr):
                self._pressed_mods.add("alt")
            elif key == keyboard.Key.space and "ctrl" in self._pressed_mods and "alt" in self._pressed_mods:
                if self._on_focus_chat:
                    self._on_focus_chat()
            elif key == keyboard.Key.esc:
                now = time.perf_counter()
                if now - self._last_esc_time <= 0.5:
                    self.killed = True
                    if self._on_kill:
                        self._on_kill()
                else:
                    if self._on_cancel:
                        self._on_cancel()
                self._last_esc_time = now

        def on_release(key):
            if key in (keyboard.Key.ctrl_l, keyboard.Key.ctrl_r):
                self._pressed_mods.discard("ctrl")
            elif key in (keyboard.Key.alt_l, keyboard.Key.alt_r, keyboard.Key.alt_gr):
                self._pressed_mods.discard("alt")

        self._listener = keyboard.Listener(on_press=on_press, on_release=on_release, daemon=True)
        self._listener.start()

    def stop_kill_switch(self) -> None:
        if self._listener is not None:
            self._listener.stop()
            self._listener = None

    def norm_to_pixel(self, x_1000: float, y_1000: float) -> Tuple[int, int]:
        """Convert normalized 0..1000 coordinates to physical screen pixels."""
        mon = get_monitor_rect(self.monitor_index)
        nx = max(0.0, min(1000.0, float(x_1000)))
        ny = max(0.0, min(1000.0, float(y_1000)))
        px = mon["left"] + int(round((nx / 1000.0) * max(1, mon["width"] - 1)))
        py = mon["top"] + int(round((ny / 1000.0) * max(1, mon["height"] - 1)))
        return px, py

    def get_cursor_norm(self) -> List[int]:
        """Return actual physical cursor position normalized to 0..1000."""
        mon = get_monitor_rect(self.monitor_index)
        cx, cy = get_cursor_physical()
        nx = int(round(((cx - mon["left"]) / float(max(1, mon["width"] - 1))) * 1000.0))
        ny = int(round(((cy - mon["top"]) / float(max(1, mon["height"] - 1))) * 1000.0))
        return [max(0, min(1000, nx)), max(0, min(1000, ny))]

    def _win32_move(self, px: int, py: int) -> None:
        ctypes.windll.user32.SetCursorPos(int(px), int(py))

    def _win32_click(self, button: str = "left", clicks: int = 1) -> None:
        user32 = ctypes.windll.user32
        btn = str(button).lower()
        if btn == "right":
            down, up = MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP
        elif btn == "middle":
            down, up = MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP
        else:
            down, up = MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP

        count = max(1, min(3, int(clicks)))
        for i in range(count):
            user32.mouse_event(down, 0, 0, 0, 0)
            time.sleep(0.022)
            user32.mouse_event(up, 0, 0, 0, 0)
            if i < count - 1:
                time.sleep(0.055)

    def move(self, x: float, y: float) -> dict:
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        px, py = self.norm_to_pixel(x, y)
        self._win32_move(px, py)
        return {
            "status": "ok",
            "norm": [round(float(x), 1), round(float(y), 1)],
            "pixel": [px, py],
            "cursor_norm": self.get_cursor_norm(),
            "active_window": get_active_window_title(),
        }

    def click(self, x: float, y: float, button: str = "left", clicks: int = 1) -> dict:
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        btn = str(button).lower()
        if btn not in ("left", "right", "middle"):
            btn = "left"
        px, py = self.norm_to_pixel(x, y)
        self._win32_move(px, py)
        time.sleep(0.03)
        self._win32_click(button=btn, clicks=clicks)
        return {
            "status": "ok",
            "action": f"{btn}_click x{max(1, min(3, int(clicks)))}",
            "norm": [round(float(x), 1), round(float(y), 1)],
            "pixel": [px, py],
            "cursor_norm": self.get_cursor_norm(),
            "active_window": get_active_window_title(),
        }

    def click_pixel(self, px: int, py: int, button: str = "left", clicks: int = 1) -> dict:
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        btn = str(button).lower()
        if btn not in ("left", "right", "middle"):
            btn = "left"
        self._win32_move(int(px), int(py))
        time.sleep(0.03)
        self._win32_click(button=btn, clicks=clicks)
        return {
            "status": "ok",
            "action": f"{btn}_click x{max(1, min(3, int(clicks)))}",
            "pixel": [int(px), int(py)],
            "cursor_norm": self.get_cursor_norm(),
            "active_window": get_active_window_title(),
        }

    def drag(self, x1: float, y1: float, x2: float, y2: float, duration: float = 0.22) -> dict:
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        dur = max(0.05, min(2.0, float(duration)))
        px1, py1 = self.norm_to_pixel(x1, y1)
        px2, py2 = self.norm_to_pixel(x2, y2)
        user32 = ctypes.windll.user32

        self._win32_move(px1, py1)
        time.sleep(0.03)
        user32.mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, 0)

        steps = max(6, int(dur / 0.015))
        step_sleep = dur / steps
        for i in range(1, steps + 1):
            if self.killed:
                break
            t = i / float(steps)
            cx = int(round(px1 + (px2 - px1) * t))
            cy = int(round(py1 + (py2 - py1) * t))
            self._win32_move(cx, cy)
            time.sleep(step_sleep)

        user32.mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, 0)
        return {
            "status": "ok" if not self.killed else "aborted",
            "from_pixel": [px1, py1],
            "to_pixel": [px2, py2],
            "cursor_norm": self.get_cursor_norm(),
            "active_window": get_active_window_title(),
        }

    def scroll(self, amount: int, x: Optional[float] = None, y: Optional[float] = None) -> dict:
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        if x is not None and y is not None:
            px, py = self.norm_to_pixel(x, y)
            self._win32_move(px, py)
            time.sleep(0.02)
        amt = int(amount)
        pyautogui.scroll(amt)
        return {
            "status": "ok",
            "scroll": amt,
            "cursor_norm": self.get_cursor_norm(),
            "active_window": get_active_window_title(),
        }

    def _paste_via_clipboard(self, text: str, press_enter: bool = False) -> bool:
        """Fast clipboard paste for long strings while preserving previous clipboard content."""
        prev_clip = None
        try:
            prev_clip = pyperclip.paste()
        except Exception:
            prev_clip = None

        try:
            pyperclip.copy(text)
            time.sleep(0.02)
            pyautogui.hotkey("ctrl", "v")
            time.sleep(0.04)
            if press_enter and not self.killed:
                _send_vk(VK_RETURN)
            return True
        except Exception:
            return False
        finally:
            if prev_clip is not None:
                try:
                    time.sleep(0.03)
                    pyperclip.copy(prev_clip)
                except Exception:
                    pass

    def type_text(self, text: str, press_enter: bool = False) -> dict:
        """Type full Unicode text fast via batched SendInput, or clipboard paste for long blocks."""
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        s = str(text)

        # For long paragraphs (>80 chars), clipboard paste is near-instant and preserves clipboard.
        if len(s) > 80 and self._paste_via_clipboard(s, press_enter=press_enter):
            return {
                "status": "ok",
                "method": "clipboard_paste",
                "typed_len": len(s),
                "press_enter": bool(press_enter),
                "active_window": get_active_window_title(),
            }

        # For short search queries / chat inputs (<= 50 chars), send per-character with 6ms pacing
        # so Electron/React apps (Zalo, Discord, VS Code, Chrome) trigger onInput/search reliably.
        if len(s) <= 50:
            i = 0
            while i < len(s):
                if self.killed:
                    return {"status": "aborted", "reason": "kill_switch_active"}
                ch = s[i]
                if ch == "\r":
                    _send_vk(VK_RETURN)
                    if i + 1 < len(s) and s[i + 1] == "\n":
                        i += 1
                elif ch == "\n":
                    _send_vk(VK_RETURN)
                elif ch == "\t":
                    _send_vk(VK_TAB)
                else:
                    raw = ch.encode("utf-16-le")
                    units = [int.from_bytes(raw[j : j + 2], "little") for j in range(0, len(raw), 2)]
                    _send_unicode_units_batch(units)
                time.sleep(0.006)
                i += 1

            if press_enter and not self.killed:
                time.sleep(0.05)
                _send_vk(VK_RETURN)

            return {
                "status": "ok",
                "method": "unicode_paced",
                "typed_len": len(s),
                "press_enter": bool(press_enter),
                "active_window": get_active_window_title(),
            }

        batch: List[int] = []

        def _flush():
            nonlocal batch
            if batch:
                for start in range(0, len(batch), 32):
                    if self.killed:
                        return
                    _send_unicode_units_batch(batch[start : start + 32])
                batch = []

        i = 0
        while i < len(s):
            if self.killed:
                return {"status": "aborted", "reason": "kill_switch_active"}
            ch = s[i]
            if ch == "\r":
                _flush()
                _send_vk(VK_RETURN)
                if i + 1 < len(s) and s[i + 1] == "\n":
                    i += 1
            elif ch == "\n":
                _flush()
                _send_vk(VK_RETURN)
            elif ch == "\t":
                _flush()
                _send_vk(VK_TAB)
            else:
                raw = ch.encode("utf-16-le")
                for j in range(0, len(raw), 2):
                    batch.append(int.from_bytes(raw[j : j + 2], "little"))
            i += 1

        _flush()
        if press_enter and not self.killed:
            time.sleep(0.025)
            _send_vk(VK_RETURN)

        return {
            "status": "ok",
            "method": "unicode_sendinput",
            "typed_len": len(s),
            "press_enter": bool(press_enter),
            "active_window": get_active_window_title(),
        }

    def press_key(self, key: str) -> dict:
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        norm = _normalize_key(key)
        pyautogui.press(norm)
        return {
            "status": "ok",
            "key": norm,
            "active_window": get_active_window_title(),
        }

    def hotkey(self, keys: List[str]) -> dict:
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        norm_keys = [_normalize_key(k) for k in keys if str(k).strip()]
        if not norm_keys:
            return {"status": "error", "error": "Empty keys list"}
        if len(norm_keys) == 1:
            pyautogui.press(norm_keys[0])
        else:
            pyautogui.hotkey(*norm_keys)
        return {
            "status": "ok",
            "hotkey": norm_keys,
            "active_window": get_active_window_title(),
        }

    @staticmethod
    def _clean_app_query(raw: str) -> str:
        s = raw.strip().lower()
        for noise in ("ứng dụng", "ung dung", "phần mềm", "phan mem", "app", "trình duyệt", "trinh duyet"):
            s = re.sub(rf"\b{re.escape(noise)}\b", " ", s)
        return " ".join(s.split())

    @staticmethod
    def _find_shortcut(query: str) -> Optional[Path]:
        q = query.lower().strip()
        if not q:
            return None
        search_dirs = []
        for env_key, sub in (
            ("APPDATA", r"Microsoft\Windows\Start Menu\Programs"),
            ("PROGRAMDATA", r"Microsoft\Windows\Start Menu\Programs"),
            ("USERPROFILE", "Desktop"),
            ("PUBLIC", "Desktop"),
        ):
            base = os.environ.get(env_key)
            if base:
                p = Path(base) / sub
                try:
                    if p.is_dir():
                        search_dirs.append(p)
                except OSError:
                    continue

        best: Optional[Tuple[int, int, Path]] = None
        for d in search_dirs:
            try:
                for lnk in d.rglob("*.lnk"):
                    stem = lnk.stem.lower()
                    if stem == q:
                        return lnk
                    if stem.startswith(q):
                        cand = (2, len(stem), lnk)
                    elif q in stem:
                        cand = (1, len(stem), lnk)
                    else:
                        continue
                    if best is None or (cand[0] > best[0]) or (cand[0] == best[0] and cand[1] < best[1]):
                        best = cand
            except Exception:
                continue
        return best[2] if best else None

    @staticmethod
    def _find_local_exe(query: str) -> Optional[Path]:
        q = query.lower().replace(" ", "")
        local = os.environ.get("LOCALAPPDATA")
        if not local or not q:
            return None
        base = Path(local)
        candidates = [
            base / "Programs" / q / f"{q}.exe",
            base / "Programs" / query / f"{query}.exe",
            base / f"{q}pc" / f"{q}.exe",
            base / q / f"{q}.exe",
        ]
        for c in candidates:
            try:
                if c.is_file():
                    return c
            except Exception:
                pass
        return None

    def open_app(self, target: str) -> dict:
        """Open a URL in a new browser tab or launch any installed Windows app (Start Menu, EXE, or Start Search)."""
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        raw = str(target).strip()
        if not raw:
            return {"status": "error", "error": "Empty target"}

        low = raw.lower()
        if low.startswith(("http://", "https://")):
            webbrowser.open_new_tab(raw)
            time.sleep(0.35)
            return {
                "status": "ok",
                "opened": raw,
                "kind": "url_new_tab",
                "active_window": get_active_window_title(),
            }
        if low.startswith("www."):
            url = "https://" + raw
            webbrowser.open_new_tab(url)
            time.sleep(0.35)
            return {
                "status": "ok",
                "opened": url,
                "kind": "url_new_tab",
                "active_window": get_active_window_title(),
            }

        cleaned = self._clean_app_query(raw) or low
        app_map = {
            "notepad": "notepad.exe",
            "notetab": "notepad.exe",
            "calc": "calc.exe",
            "calculator": "calc.exe",
            "explorer": "explorer.exe",
            "cmd": "cmd.exe",
            "powershell": "powershell.exe",
            "paint": "mspaint.exe",
            "mspaint": "mspaint.exe",
            "chrome": "chrome",
            "google chrome": "chrome",
            "edge": "msedge",
            "microsoft edge": "msedge",
            "msedge": "msedge",
            "vscode": "code",
            "visual studio code": "code",
            "code": "code",
            "word": "winword",
            "excel": "excel",
        }

        # 1. Built-in / PATH app map
        if cleaned in app_map:
            cmd = app_map[cleaned]
            try:
                subprocess.Popen([cmd], shell=False)
                time.sleep(0.45)
                return {
                    "status": "ok",
                    "opened": cmd,
                    "kind": "app_map",
                    "active_window": get_active_window_title(),
                }
            except Exception:
                try:
                    os.startfile(cmd)
                    time.sleep(0.45)
                    return {
                        "status": "ok",
                        "opened": cmd,
                        "kind": "startfile",
                        "active_window": get_active_window_title(),
                    }
                except Exception:
                    pass

        # 2. Start Menu / Desktop shortcut lookup (handles Zalo, Discord, Telegram, Spotify, etc.)
        shortcut = self._find_shortcut(cleaned)
        if shortcut is not None:
            try:
                os.startfile(str(shortcut))
                time.sleep(0.65)
                return {
                    "status": "ok",
                    "opened": str(shortcut),
                    "kind": "shortcut",
                    "active_window": get_active_window_title(),
                }
            except Exception:
                pass

        # 3. Direct LocalAppData executable lookup (e.g., ZaloPC / Programs/Zalo)
        local_exe = self._find_local_exe(cleaned)
        if local_exe is not None:
            try:
                subprocess.Popen([str(local_exe)], shell=False)
                time.sleep(0.65)
                return {
                    "status": "ok",
                    "opened": str(local_exe),
                    "kind": "local_exe",
                    "active_window": get_active_window_title(),
                }
            except Exception:
                pass

        # 4. Direct os.startfile attempt
        try:
            os.startfile(cleaned)
            time.sleep(0.5)
            return {
                "status": "ok",
                "opened": cleaned,
                "kind": "startfile",
                "active_window": get_active_window_title(),
            }
        except Exception:
            pass

        # 5. Universal Windows Start Search fallback (handles UWP / Store apps and custom installs)
        pyautogui.press("win")
        time.sleep(0.4)
        self.type_text(cleaned, press_enter=False)
        time.sleep(0.45)
        _send_vk(VK_RETURN)
        time.sleep(0.75)
        return {
            "status": "ok",
            "opened": cleaned,
            "kind": "start_search_fallback",
            "active_window": get_active_window_title(),
        }

    def get_clipboard(self) -> dict:
        try:
            txt = pyperclip.paste() or ""
            return {
                "status": "ok",
                "length": len(txt),
                "text": txt[:4000],
            }
        except Exception as exc:
            return {"status": "error", "error": f"{type(exc).__name__}: {exc}"}

    def set_clipboard(self, text: str) -> dict:
        try:
            pyperclip.copy(str(text))
            return {"status": "ok", "length": len(str(text))}
        except Exception as exc:
            return {"status": "error", "error": f"{type(exc).__name__}: {exc}"}

    def wait(self, seconds: float = 1.0) -> dict:
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        dur = max(0.1, min(5.0, float(seconds)))
        time.sleep(dur)
        return {
            "status": "ok",
            "waited_sec": dur,
            "active_window": get_active_window_title(),
        }

    def click_element(
        self,
        name: str,
        control_type: str = "",
        button: str = "left",
        clicks: int = 1,
        index: int = 0,
    ) -> dict:
        """Locate a UI element via Windows UIA and click its exact center (0px error)."""
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        found = find_ui_element(
            name=name,
            control_type=control_type,
            index=index,
            monitor_index=self.monitor_index,
        )
        if found.get("status") != "ok":
            return found

        px, py = found["pixel"]
        res = self.click_pixel(px, py, button=button, clicks=clicks)
        res["element_name"] = found["name"]
        res["element_type"] = found["type"]
        res["norm"] = found["norm"]
        res["box_pixel"] = found["box_pixel"]
        return res

    def execute(self, name: str, args: dict) -> dict:
        """Dispatch a tool call name and arguments dict to the matching OS action."""
        if self.killed:
            return {"status": "aborted", "reason": "kill_switch_active"}
        try:
            if name == "open_app":
                return self.open_app(str(args.get("target", "")))
            if name == "get_clipboard":
                return self.get_clipboard()
            if name == "set_clipboard":
                return self.set_clipboard(str(args.get("text", "")))
            if name == "wait":
                return self.wait(float(args.get("seconds", 1.0)))
            if name == "click":
                return self.click(
                    x=args["x"],
                    y=args["y"],
                    button=args.get("button", "left"),
                    clicks=args.get("clicks", 1),
                )
            if name == "click_element":
                return self.click_element(
                    name=str(args.get("name", "")),
                    control_type=str(args.get("control_type", "")),
                    button=str(args.get("button", "left")),
                    clicks=int(args.get("clicks", 1)),
                    index=int(args.get("index", 0)),
                )
            if name == "list_ui_elements":
                return list_ui_elements(
                    monitor_index=self.monitor_index,
                    query=str(args.get("query", "")),
                    control_type=str(args.get("control_type", "")),
                    max_items=int(args.get("max_items", 25)),
                )
            if name == "move_mouse":
                return self.move(x=args["x"], y=args["y"])
            if name == "drag":
                return self.drag(
                    x1=args["x1"],
                    y1=args["y1"],
                    x2=args["x2"],
                    y2=args["y2"],
                    duration=args.get("duration", 0.22),
                )
            if name == "type_text":
                return self.type_text(
                    text=args.get("text", ""),
                    press_enter=bool(args.get("press_enter", False)),
                )
            if name == "press_hotkey":
                return self.hotkey(list(args.get("keys", [])))
            if name == "press_key":
                return self.press_key(str(args.get("key", "")))
            if name == "scroll":
                return self.scroll(
                    amount=args.get("amount", 0),
                    x=args.get("x"),
                    y=args.get("y"),
                )
            return {
                "status": "error",
                "error": f"Unknown tool: {name}",
                "active_window": get_active_window_title(),
            }
        except Exception as exc:
            return {
                "status": "error",
                "error": f"{type(exc).__name__}: {exc}",
                "active_window": get_active_window_title(),
            }

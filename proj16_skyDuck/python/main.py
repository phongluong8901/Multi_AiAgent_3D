import asyncio
from collections import deque
import os
import threading
import time
from typing import Deque, Optional, Tuple

from dotenv import load_dotenv
from google.genai import types

from screen import (
    ScreenCapturer,
    enable_dpi_awareness,
    get_active_window_title,
    get_foreground_hwnd,
    get_window_title,
    restore_foreground_hwnd,
)

enable_dpi_awareness()

from agent import create_client_and_config
from os_control import OSController
from uia_control import scan_som_elements
from ui_overlay import SkyDuckUI

load_dotenv()


def _format_action(name: str, args: dict) -> str:
    if name == "open_app":
        t = str(args.get("target", ""))
        short = t if len(t) <= 24 else t[:21] + "..."
        return f'open("{short}")'
    if name == "click":
        btn = args.get("button", "left")
        clk = args.get("clicks", 1)
        prefix = "dblclick" if clk == 2 else ("rclick" if btn == "right" else "click")
        tgt = str(args.get("target", "")).strip()
        if tgt:
            return f'{prefix}("{tgt[:18]}")'
        return f"{prefix}({args.get('x')}, {args.get('y')})"
    if name == "click_element":
        return f'uia_click("{str(args.get("name", ""))[:20]}")'
    if name == "list_ui_elements":
        q = str(args.get("query", ""))
        return f'uia_scan("{q[:16]}")' if q else "uia_scan()"
    if name == "tag_ui_elements":
        q = str(args.get("query", ""))
        return f'tag_ui("{q[:16]}")' if q else "tag_ui()"
    if name == "click_tag":
        return f"click_tag(#{args.get('id')})"
    if name == "move_mouse":
        return f"move({args.get('x')}, {args.get('y')})"
    if name == "drag":
        return f"drag({args.get('x1')},{args.get('y1')}->{args.get('x2')},{args.get('y2')})"
    if name == "type_text":
        txt = str(args.get("text", ""))
        short = txt if len(txt) <= 18 else txt[:15] + "..."
        return f'type("{short}")'
    if name == "press_hotkey":
        return f"key({'+'.join(str(k) for k in args.get('keys', []))})"
    if name == "scroll":
        return f"scroll({args.get('amount')})"
    if name == "wait":
        return f"wait({args.get('seconds', 1.0)}s)"
    if name == "zoom_region":
        return f"zoom({args.get('x')}, {args.get('y')})"
    if name == "annotate":
        return f"annotate({args.get('x')}, {args.get('y')})"
    if name == "clear_annotations":
        return "clear_annotations"
    if name == "get_clipboard":
        return "get_clipboard()"
    if name == "set_clipboard":
        return f"set_clipboard({len(str(args.get('text', '')))}c)"
    if name == "wait_for_user":
        return "wait_for_user"
    if name == "request_confirmation":
        return "confirm_action"
    return name


class SkyDuckRuntime:
    """Real-time Gemini Live streaming desktop agent with zero-lag DWM UI & batch-aware tool execution."""

    def __init__(self):
        self.monitor_index = int(os.getenv("SKYD_MONITOR", "1"))
        self.loop = asyncio.new_event_loop()
        self.stop_event = asyncio.Event()
        self.cmd_queue: asyncio.Queue[str] = asyncio.Queue()

        self.paused = False
        self._busy = False
        self._task_cancelled = False
        self._turn_had_text = False
        self._capture_lock = asyncio.Lock()

        # Track real active external window BEFORE creating HUD.
        self._last_external_hwnd = get_foreground_hwnd()
        self._last_stream_window = get_window_title(self._last_external_hwnd)
        self._fast_stream_until = 0.0

        self._model_name = os.getenv("GEMINI_LIVE_MODEL") or os.getenv("SKYDUCK_MODEL") or "gemini-live-1"
        self._last_rtt_ms: Optional[int] = None
        self._cmd_sent_at = 0.0
        self._awaiting_first_response = False
        self._resumption_handle: Optional[str] = None
        self._recent_actions: Deque[str] = deque(maxlen=6)
        self._last_user_cmd = ""
        self._confirm_future: Optional[asyncio.Future] = None
        self._handoff_future: Optional[asyncio.Future] = None
        self._som_elements = {}

        initial_width = int(os.getenv("SKYD_CAPTURE_WIDTH", "1280"))
        self.capturer = ScreenCapturer(
            monitor_index=self.monitor_index,
            max_width=initial_width,
            jpeg_quality=62 if initial_width <= 960 else 68,
            diff_threshold=1.5,
        )
        self.ui = SkyDuckUI(
            on_command=self.submit_command,
            on_toggle_pause=self.set_paused,
            on_exit=self.request_stop,
            on_toggle_resolution=self.set_resolution,
            on_cancel=self.cancel_current_task,
            initial_width=initial_width,
            monitor_index=self.monitor_index,
        )
        self.controller = OSController(
            monitor_index=self.monitor_index,
            on_kill=self.request_stop,
            on_cancel=self._on_single_esc,
            on_focus_chat=self.ui.focus_input,
        )

    def _refresh_telemetry(self):
        rtt_part = f"RTT {self._last_rtt_ms}ms" if self._last_rtt_ms is not None else "RTT --"
        short_model = self._model_name.replace("gemini-live-", "live-")
        self.ui.set_telemetry(
            f"{short_model} | {self.capturer.backend_label} | {rtt_part} | Ctrl+Alt+Space: chat | Esc: hủy"
        )

    def _set_busy(self, busy: bool):
        self._busy = busy
        self.ui.set_busy(busy)

    def _track_external_window(self) -> None:
        hwnd = get_foreground_hwnd()
        if hwnd and not self.ui.is_own_hwnd(hwnd):
            self._last_external_hwnd = hwnd

    def _ensure_external_focus(self) -> str:
        cur = get_foreground_hwnd()
        if cur and not self.ui.is_own_hwnd(cur):
            self._last_external_hwnd = cur
            return get_window_title(cur)
        if self._last_external_hwnd:
            restore_foreground_hwnd(self._last_external_hwnd)
            time.sleep(0.05)
            return get_active_window_title()
        return get_active_window_title()

    def _on_single_esc(self):
        if self._busy or self._confirm_future is not None or self._handoff_future is not None:
            self.cancel_current_task()

    def cancel_current_task(self):
        if not self._busy and self._confirm_future is None and self._handoff_future is None:
            return
        self._task_cancelled = True
        self._set_busy(False)
        self.ui.hide_confirmation()
        self.ui.hide_handoff_bar()
        for fut in (self._confirm_future, self._handoff_future):
            if fut is not None and not fut.done():
                try:
                    self.loop.call_soon_threadsafe(fut.set_result, False)
                except RuntimeError:
                    pass
        print("\n[INFO] Active task cancelled by user")
        self.ui.set_status("Đã hủy", "#f59e0b")
        self.ui.show_chat_bubble("Đã dừng tác vụ hiện tại.", action_tag="cancelled", fade_ms=3000)

    def submit_command(self, text: str):
        if self.paused:
            self.ui.set_status("Tạm dừng", "#eab308")
            self.ui.show_chat_bubble("Đang tạm dừng. Bấm Tiếp tục để chạy lệnh.", action_tag="paused")
            return
        self._task_cancelled = False
        self.loop.call_soon_threadsafe(self.cmd_queue.put_nowait, text)

    def set_paused(self, paused: bool):
        self.paused = paused
        if paused:
            self.ui.show_chat_bubble("Đã tạm dừng điều khiển.", action_tag="paused", fade_ms=3500)
        else:
            self.ui.show_chat_bubble("Tiếp tục quan sát màn hình.", action_tag="ready", fade_ms=2500)

    def set_resolution(self, max_width: int):
        quality = 62 if max_width <= 960 else 68
        self.capturer.set_resolution(max_width, jpeg_quality=quality)
        mode = "Nhanh" if max_width <= 960 else "Nét"
        print(f"\n[CONFIG] Capture resolution: {max_width}px (quality={quality}, mode={mode})")
        self._refresh_telemetry()
        self.ui.show_chat_bubble(
            f"Đã chuyển độ phân giải: {max_width}px ({mode})",
            action_tag="config",
            fade_ms=2400,
        )

    def request_stop(self):
        print("\n[INFO] Stopping skyDuck...")
        self.controller.killed = True
        for fut in (self._confirm_future, self._handoff_future):
            if fut is not None and not fut.done():
                try:
                    self.loop.call_soon_threadsafe(fut.set_result, False)
                except RuntimeError:
                    pass
        if not self.loop.is_closed():
            try:
                self.loop.call_soon_threadsafe(self.stop_event.set)
            except RuntimeError:
                pass
        self.ui.close()

    async def _send_jpeg_bytes(self, session, jpg: bytes) -> None:
        async with self._capture_lock:
            await session.send_realtime_input(
                media=types.Blob(data=jpg, mime_type="image/jpeg")
            )

    async def _capture_and_send(self, session, force: bool = False, tag: str = "stream") -> Tuple[bool, int]:
        t0 = time.perf_counter()
        async with self._capture_lock:
            frame = await asyncio.to_thread(self.capturer.capture_jpeg, force, True, True, tag)
            if not frame:
                return False, 0
            await session.send_realtime_input(
                media=types.Blob(data=frame, mime_type="image/jpeg")
            )
            return True, int((time.perf_counter() - t0) * 1000)

    async def _stream_screen_loop(self, session, session_stop: asyncio.Event):
        first_frame = True
        while not self.stop_event.is_set() and not session_stop.is_set():
            try:
                self._track_external_window()
                cur_win = get_window_title(self._last_external_hwnd)
                win_changed = bool(cur_win and cur_win != self._last_stream_window)
                if win_changed:
                    self._last_stream_window = cur_win
                    self._fast_stream_until = time.perf_counter() + 2.0

                if not self.paused and not self._busy:
                    sent, _ = await self._capture_and_send(
                        session,
                        force=(first_frame or win_changed),
                        tag="stream",
                    )
                    if sent:
                        if first_frame:
                            self._refresh_telemetry()
                        first_frame = False
                        self._fast_stream_until = max(self._fast_stream_until, time.perf_counter() + 1.8)

                interval = 0.30 if time.perf_counter() < self._fast_stream_until else 0.85
                await asyncio.sleep(interval)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                print(f"\n[ERROR] Frame stream failed: {exc}")
                session_stop.set()
                break

    async def _command_loop(self, session, session_stop: asyncio.Event):
        while not self.stop_event.is_set() and not session_stop.is_set():
            try:
                cmd = await self.cmd_queue.get()
                print(f"\n[USER] {cmd}")
                self._last_user_cmd = cmd
                self._task_cancelled = False
                self._set_busy(True)
                self.ui.set_status("Đang xử lý", "#38bdf8")

                active_win = await asyncio.to_thread(self._ensure_external_focus)
                self.ui.show_chat_bubble(f"Đang xử lý: {cmd}", action_tag="thinking", fade_ms=10000)

                _, cap_ms = await self._capture_and_send(session, force=True, tag="cmd")
                prompt_text = f"[active_window: {active_win}] {cmd}" if active_win else cmd
                self._cmd_sent_at = time.perf_counter()
                self._awaiting_first_response = True
                await session.send_client_content(
                    turns=types.Content(role="user", parts=[types.Part(text=prompt_text)]),
                    turn_complete=True,
                )
                print(f"[PERF] cmd_frame={cap_ms}ms backend={self.capturer.backend_label}")
                self._refresh_telemetry()
            except asyncio.CancelledError:
                break
            except Exception as exc:
                print(f"\n[ERROR] Command send failed: {exc}")
                session_stop.set()
                break

    async def _wait_for_user_handoff(
        self,
        reason: str,
        auto_resume: bool = True,
        timeout_sec: float = 300.0,
    ) -> Tuple[bool, str]:
        fut: asyncio.Future = self.loop.create_future()
        self._handoff_future = fut
        start_win = get_active_window_title()

        def _on_done(done: bool):
            if not fut.done():
                try:
                    self.loop.call_soon_threadsafe(fut.set_result, ("manual" if done else "cancelled"))
                except RuntimeError:
                    pass

        self.ui.set_status("Chờ bạn...", "#38bdf8")
        self.ui.show_handoff_bar(reason, _on_done)
        self.ui.show_chat_bubble(
            f"Mình nhường màn hình cho bạn: {reason}. Làm xong bấm 'Đã xong, tiếp tục' nhé.",
            action_tag="handoff",
            fade_ms=12000,
        )

        async def _watch_window_change():
            if not auto_resume or not start_win:
                return
            await asyncio.sleep(2.5)
            while not fut.done() and not self.stop_event.is_set():
                cur = get_active_window_title()
                if cur and cur != start_win and not self.ui.is_own_hwnd(get_foreground_hwnd()):
                    await asyncio.sleep(1.2)
                    cur2 = get_active_window_title()
                    if cur2 and cur2 != start_win and not fut.done():
                        fut.set_result("auto_window_changed")
                        return
                await asyncio.sleep(0.6)

        watcher = asyncio.create_task(_watch_window_change())
        try:
            outcome = await asyncio.wait_for(fut, timeout=timeout_sec)
            resumed = outcome in ("manual", "auto_window_changed")
            return resumed, str(outcome)
        except asyncio.TimeoutError:
            return False, "timeout"
        finally:
            watcher.cancel()
            self.ui.hide_handoff_bar()
            self._handoff_future = None

    async def _ask_user_confirmation(self, summary: str, timeout_sec: float = 30.0) -> bool:
        fut: asyncio.Future = self.loop.create_future()
        self._confirm_future = fut

        def _on_decision(approved: bool):
            if not fut.done():
                try:
                    self.loop.call_soon_threadsafe(fut.set_result, approved)
                except RuntimeError:
                    pass

        self.ui.set_status("Xác nhận", "#f59e0b")
        self.ui.show_confirmation(summary, _on_decision)
        try:
            return bool(await asyncio.wait_for(fut, timeout=timeout_sec))
        except asyncio.TimeoutError:
            self.ui.hide_confirmation()
            return False
        finally:
            self._confirm_future = None

    async def _handle_tool_call(self, session, function_calls):
        func_responses = []
        post_frame_jpg: Optional[bytes] = None
        last_os_call_name = ""
        last_os_args = {}
        prev_win_before_batch = get_active_window_title()
        needs_post_capture = False

        for fc in function_calls:
            args = dict(fc.args) if fc.args else {}
            label = _format_action(fc.name, args)

            if self.paused or self._task_cancelled or self.controller.killed:
                status = (
                    "paused_by_user"
                    if self.paused
                    else ("cancelled_by_user" if self._task_cancelled else "aborted")
                )
                func_responses.append(
                    types.FunctionResponse(
                        id=fc.id,
                        name=fc.name,
                        response={"status": status, "active_window": get_active_window_title()},
                    )
                )
                continue

            if fc.name == "wait_for_user":
                reason = str(args.get("reason", "Vui lòng hoàn thành thao tác"))
                auto_res = bool(args.get("auto_resume", True))
                print(f"\n[ACTION] wait_for_user({reason!r}, auto_resume={auto_res})")
                resumed, how = await self._wait_for_user_handoff(reason, auto_resume=auto_res)
                if resumed:
                    post_frame_jpg = await asyncio.to_thread(
                        self.capturer.capture_jpeg, True, True, True, "post_handoff"
                    )
                    self.ui.set_status("Tiếp tục...", "#22c55e")
                result = {
                    "status": "ok" if resumed else "cancelled_by_user",
                    "resumed": resumed,
                    "resume_trigger": how,
                    "active_window": get_active_window_title(),
                }
                print(f"[RESULT] {result}")
                func_responses.append(types.FunctionResponse(id=fc.id, name=fc.name, response=result))
                continue

            if fc.name == "request_confirmation":
                summary = str(args.get("action_summary", "Thao tác nhạy cảm"))
                print(f"\n[ACTION] request_confirmation({summary!r})")
                approved = await self._ask_user_confirmation(summary)
                result = {"status": "ok", "approved": approved}
                print(f"[RESULT] {result}")
                func_responses.append(types.FunctionResponse(id=fc.id, name=fc.name, response=result))
                continue

            if fc.name == "tag_ui_elements":
                self.ui.set_status("Gắn thẻ UI", "#38bdf8")
                self.ui.set_action(label)
                await asyncio.to_thread(self._ensure_external_focus)
                print(f"\n[ACTION] tag_ui_elements({args})")
                try:
                    win_title, tagged = await asyncio.to_thread(
                        scan_som_elements, self.monitor_index, str(args.get("query", "")), 35
                    )
                    self._som_elements = {el["id"]: el for el in tagged}
                    som_jpg = await asyncio.to_thread(self.capturer.capture_som_jpeg, tagged)
                    await self._send_jpeg_bytes(session, som_jpg)
                    compact = [{"id": el["id"], "name": el["name"][:45], "type": el["type"]} for el in tagged]
                    result = {"status": "ok", "window": win_title, "count": len(compact), "tags": compact}
                    self._recent_actions.append(label)
                    print(f"[RESULT] som count={len(compact)}")
                except Exception as exc:
                    result = {"status": "error", "error": f"{type(exc).__name__}: {exc}"}
                func_responses.append(types.FunctionResponse(id=fc.id, name=fc.name, response=result))
                continue

            if fc.name == "zoom_region":
                self.ui.set_status("Đang zoom", "#facc15")
                self.ui.set_action(label)
                print(f"\n[ACTION] zoom_region({args})")
                try:
                    zoom_jpg, meta = await asyncio.to_thread(
                        self.capturer.capture_zoom_jpeg,
                        float(args["x"]),
                        float(args["y"]),
                        float(args.get("span", 180)),
                        860,
                        True,
                    )
                    cp = meta["crop_pixel"]
                    self.ui.flash_zoom_box(cp[0], cp[1], cp[2], cp[3], duration_ms=1000)
                    await self._send_jpeg_bytes(session, zoom_jpg)
                    meta["note"] = "Coordinates on edges are GLOBAL 0..1000; pass directly to click(x, y)."
                    result = meta
                    self._recent_actions.append(label)
                    print(f"[RESULT] zoom={meta['crop_norm']}")
                except Exception as exc:
                    result = {"status": "error", "error": f"{type(exc).__name__}: {exc}"}
                func_responses.append(types.FunctionResponse(id=fc.id, name=fc.name, response=result))
                continue

            if fc.name == "annotate":
                self.ui.set_status("Chỉ dẫn", "#38bdf8")
                self.ui.set_action(label)
                print(f"\n[ACTION] annotate({args})")
                try:
                    px, py = self.controller.norm_to_pixel(args["x"], args["y"])
                    px2 = py2 = None
                    if args.get("x2") is not None and args.get("y2") is not None:
                        px2, py2 = self.controller.norm_to_pixel(args["x2"], args["y2"])
                    self.ui.add_annotation(
                        px,
                        py,
                        text=str(args.get("text", "")),
                        px2=px2,
                        py2=py2,
                        color=str(args.get("color", "cyan")),
                        duration_sec=float(args.get("duration", 8.0)),
                    )
                    result = {"status": "ok", "annotation": str(args.get("text", ""))}
                    self._recent_actions.append(label)
                except Exception as exc:
                    result = {"status": "error", "error": f"{type(exc).__name__}: {exc}"}
                func_responses.append(types.FunctionResponse(id=fc.id, name=fc.name, response=result))
                continue

            if fc.name == "clear_annotations":
                print("\n[ACTION] clear_annotations()")
                self.ui.clear_annotations()
                func_responses.append(types.FunctionResponse(id=fc.id, name=fc.name, response={"status": "ok"}))
                continue

            if fc.name in ("list_ui_elements", "get_clipboard", "set_clipboard"):
                self.ui.set_action(label)
                if fc.name == "list_ui_elements":
                    await asyncio.to_thread(self._ensure_external_focus)
                print(f"\n[ACTION] {fc.name}({args})")
                result = await asyncio.to_thread(self.controller.execute, fc.name, args)
                print(f"[RESULT] {fc.name} status={result.get('status')}")
                func_responses.append(types.FunctionResponse(id=fc.id, name=fc.name, response=result))
                continue

            # Active OS actions: execute fast, capture ONLY ONCE at the end of the batch!
            if fc.name in ("click", "click_tag", "click_element", "type_text", "press_hotkey", "press_key"):
                await asyncio.to_thread(self._ensure_external_focus)

            self.ui.set_status(f"Chạy: {fc.name[:9]}", "#f97316")
            self.ui.set_action(label)
            print(f"\n[ACTION] {fc.name}({args})")

            t_exec = time.perf_counter()
            if fc.name == "click_tag":
                tid = int(args.get("id", -1))
                el = self._som_elements.get(tid)
                if not el:
                    result = {"status": "error", "error": f"Tag #{tid} not found. Call tag_ui_elements() first."}
                else:
                    px, py = el["pixel"]
                    self.ui.show_ai_cursor(px, py)
                    self.ui.flash_click(px, py, button=args.get("button", "left"))
                    result = await asyncio.to_thread(
                        self.controller.click_pixel,
                        px,
                        py,
                        args.get("button", "left"),
                        int(args.get("clicks", 1)),
                    )
                    result["tag_id"] = tid
                    result["element_name"] = el["name"]
            else:
                if fc.name in ("click", "move_mouse") and "x" in args and "y" in args:
                    px, py = self.controller.norm_to_pixel(args["x"], args["y"])
                    self.ui.show_ai_cursor(px, py)
                    if fc.name == "click":
                        self.ui.flash_click(px, py, button=args.get("button", "left"))
                elif fc.name == "drag" and all(k in args for k in ("x1", "y1", "x2", "y2")):
                    p1 = self.controller.norm_to_pixel(args["x1"], args["y1"])
                    p2 = self.controller.norm_to_pixel(args["x2"], args["y2"])
                    self.ui.flash_drag(p1[0], p1[1], p2[0], p2[1])
                    self.ui.show_ai_cursor(p2[0], p2[1])

                result = await asyncio.to_thread(self.controller.execute, fc.name, args)
                if fc.name == "click_element" and result.get("status") == "ok" and "pixel" in result:
                    px, py = result["pixel"]
                    self.ui.show_ai_cursor(px, py)
                    self.ui.flash_click(px, py, button=args.get("button", "left"))

            exec_ms = int((time.perf_counter() - t_exec) * 1000)
            self._track_external_window()
            self._recent_actions.append(label)
            needs_post_capture = True
            last_os_call_name = fc.name
            last_os_args = args
            print(f"[RESULT] {result}  [PERF exec={exec_ms}ms]")
            func_responses.append(types.FunctionResponse(id=fc.id, name=fc.name, response=result))

        # Capture ONLY ONE settled frame after the entire tool_call batch (no per-step capture overhead)
        if needs_post_capture and post_frame_jpg is None:
            if last_os_call_name == "open_app":
                timeout, poll, settle = 1.6, 0.06, 0.20
            elif last_os_call_name == "wait":
                timeout, poll, settle = 0.12, 0.04, 0.04
            elif last_os_call_name in ("click", "click_tag", "click_element", "press_hotkey", "drag") or last_os_args.get("press_enter"):
                timeout, poll, settle = 1.1, 0.05, 0.12
            else:
                timeout, poll, settle = 0.22, 0.04, 0.05

            t_wait = time.perf_counter()
            wait_reason, post_frame_jpg = await asyncio.to_thread(
                self.capturer.wait_and_capture_jpeg,
                prev_win_before_batch,
                timeout,
                poll,
                1.5,
                settle,
                True,
                True,
            )
            wait_ms = int((time.perf_counter() - t_wait) * 1000)
            print(f"[PERF] batch_wait+enc={wait_ms}ms ({wait_reason})")

        if post_frame_jpg is not None:
            await self._send_jpeg_bytes(session, post_frame_jpg)
            self._fast_stream_until = time.perf_counter() + 2.0

        await session.send_tool_response(function_responses=func_responses)
        if not self._task_cancelled:
            self.ui.set_status("Quan sát", "#22c55e")

    async def _receive_loop(self, session, session_stop: asyncio.Event):
        try:
            while not self.stop_event.is_set() and not session_stop.is_set():
                async for response in session.receive():
                    if self.stop_event.is_set() or session_stop.is_set():
                        break

                    sru = getattr(response, "session_resumption_update", None)
                    if sru and getattr(sru, "resumable", False) and getattr(sru, "new_handle", None):
                        self._resumption_handle = sru.new_handle

                    go_away = getattr(response, "go_away", None)
                    if go_away is not None:
                        print(f"\n[WARN] Server go_away received (time_left={getattr(go_away, 'time_left', None)})")

                    sc = response.server_content
                    if sc:
                        if self._awaiting_first_response and (
                            (sc.output_transcription and sc.output_transcription.text)
                            or (sc.model_turn and sc.model_turn.parts)
                        ):
                            rtt = int((time.perf_counter() - self._cmd_sent_at) * 1000)
                            self._last_rtt_ms = rtt
                            print(f"[PERF] first_token_rtt={rtt}ms")
                            self._refresh_telemetry()
                            self._awaiting_first_response = False

                        if sc.output_transcription and sc.output_transcription.text:
                            chunk = sc.output_transcription.text
                            print(chunk, end="", flush=True)
                            self.ui.append_reply(chunk, fade_ms=9500)
                            self._turn_had_text = True
                        elif sc.model_turn and sc.model_turn.parts:
                            for part in sc.model_turn.parts:
                                if getattr(part, "text", None):
                                    print(part.text, end="", flush=True)
                                    self.ui.append_reply(part.text, fade_ms=9500)
                                    self._turn_had_text = True

                        if getattr(sc, "turn_complete", False):
                            self._set_busy(False)
                            if self._turn_had_text:
                                print()
                                self._turn_had_text = False
                            if self.paused:
                                self.ui.set_status("Tạm dừng", "#eab308")
                            else:
                                self.ui.set_status("Sẵn sàng", "#22c55e")
                                if self.ui.auto_focus and not self._task_cancelled:
                                    self._track_external_window()

                                    async def _delayed_focus():
                                        await asyncio.sleep(0.32)
                                        if not self._busy and not self.paused and self.ui.auto_focus:
                                            self.ui.focus_input()

                                    asyncio.create_task(_delayed_focus())

                    if response.tool_call and response.tool_call.function_calls:
                        if self._awaiting_first_response:
                            rtt = int((time.perf_counter() - self._cmd_sent_at) * 1000)
                            self._last_rtt_ms = rtt
                            print(f"[PERF] first_tool_rtt={rtt}ms")
                            self._refresh_telemetry()
                            self._awaiting_first_response = False
                        self._set_busy(True)
                        await self._handle_tool_call(session, response.tool_call.function_calls)
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            print(f"\n[WARN] Session closed: {exc}")
            session_stop.set()

    async def _run_forever(self):
        reconnect_count = 0
        backoff_sec = 2.0
        override_model: Optional[str] = None

        while not self.stop_event.is_set():
            try:
                client, model, config = create_client_and_config(
                    resumption_handle=self._resumption_handle
                )
                if override_model:
                    model = override_model
                self._model_name = model
            except Exception as exc:
                print(f"[ERROR] Startup config failed: {exc}")
                self.ui.set_status("Lỗi cấu hình", "#ef4444")
                self.ui.show_chat_bubble(str(exc), action_tag="config_error", fade_ms=12000)
                return

            session_stop = asyncio.Event()
            connected_ok = False
            try:
                self.ui.set_status("Kết nối...", "#eab308")
                mode_tag = "resuming" if self._resumption_handle else "fresh"
                print(f"\n[CONNECTING] Model: {model} ({mode_tag})")
                async with client.aio.live.connect(model=model, config=config) as session:
                    connected_ok = True
                    backoff_sec = 2.0
                    print("[SUCCESS] Connected to Gemini Live API")
                    self.ui.set_status("Sẵn sàng", "#22c55e")
                    self._refresh_telemetry()

                    if reconnect_count == 0:
                        self.ui.show_chat_bubble(
                            "Live Stream sẵn sàng. Nhập yêu cầu bên dưới.",
                            action_tag="online",
                            fade_ms=4000,
                        )
                    elif not self._resumption_handle and self._recent_actions:
                        summary = (
                            f"[CONTEXT_RESTORED] Kết nối vừa khôi phục. "
                            f"Mục tiêu gần nhất: {self._last_user_cmd!r}. "
                            f"Các bước đã chạy: {', '.join(self._recent_actions)}. "
                            f"Hãy chờ lệnh mới từ người dùng."
                        )
                        await session.send_client_content(
                            turns=types.Content(role="user", parts=[types.Part(text=summary)]),
                            turn_complete=False,
                        )

                    reconnect_count += 1
                    tasks = [
                        asyncio.create_task(self._stream_screen_loop(session, session_stop)),
                        asyncio.create_task(self._command_loop(session, session_stop)),
                        asyncio.create_task(self._receive_loop(session, session_stop)),
                    ]
                    stop_wait = asyncio.create_task(self.stop_event.wait())
                    session_wait = asyncio.create_task(session_stop.wait())
                    await asyncio.wait(
                        [stop_wait, session_wait],
                        return_when=asyncio.FIRST_COMPLETED,
                    )
                    for t in (*tasks, stop_wait, session_wait):
                        t.cancel()
                    await asyncio.gather(*tasks, stop_wait, session_wait, return_exceptions=True)
            except Exception as exc:
                err_str = str(exc)
                err_low = err_str.lower()
                print(f"\n[ERROR] Connection error: {err_str}")

                if self._resumption_handle:
                    print("[INFO] Clearing stale session_resumption handle for clean reconnect")
                    self._resumption_handle = None

                is_quota = (
                    "quota" in err_low
                    or "billing" in err_low
                    or "resource_exhausted" in err_low
                )
                is_auth = "api_key_invalid" in err_low or "permission_denied" in err_low

                if is_auth:
                    self.ui.set_status("Lỗi API Key", "#ef4444")
                    self.ui.show_chat_bubble(
                        "API Key không hợp lệ hoặc bị từ chối. Kiểm tra lại file .env.",
                        action_tag="auth_error",
                        fade_ms=15000,
                    )
                    return

                if is_quota and model != "gemini-live-1":
                    override_model = "gemini-live-1"
                    self.ui.set_status("Đổi live-1", "#eab308")
                    await asyncio.sleep(1.0)
                    continue

                if is_quota:
                    self._set_busy(False)
                    self.ui.set_status("Hết quota", "#ef4444")
                    self.ui.show_chat_bubble(
                        "API key đã hết quota/billing cho Gemini Live. Vui lòng kiểm tra gói API trong .env.",
                        action_tag="quota_error",
                        fade_ms=20000,
                    )
                    return

            if not self.stop_event.is_set():
                self._set_busy(False)
                self.ui.set_status(f"Thử lại {int(backoff_sec)}s", "#eab308")
                await asyncio.sleep(backoff_sec)
                if not connected_ok:
                    backoff_sec = min(30.0, backoff_sec * 2.0)

    def start(self):
        self.controller.start_kill_switch()

        def _bg():
            asyncio.set_event_loop(self.loop)
            try:
                self.loop.run_until_complete(self._run_forever())
            finally:
                pending = asyncio.all_tasks(self.loop)
                for task in pending:
                    task.cancel()
                if pending:
                    self.loop.run_until_complete(asyncio.gather(*pending, return_exceptions=True))
                self.loop.close()

        bg_thread = threading.Thread(target=_bg, daemon=True)
        bg_thread.start()
        try:
            self.ui.run()
        finally:
            self.controller.killed = True
            self.controller.stop_kill_switch()
            self.capturer.close()
            if not self.loop.is_closed():
                try:
                    self.loop.call_soon_threadsafe(self.stop_event.set)
                except RuntimeError:
                    pass
            bg_thread.join(timeout=2.0)


if __name__ == "__main__":
    SkyDuckRuntime().start()

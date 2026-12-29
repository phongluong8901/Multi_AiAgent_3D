from collections import deque
import time
import unicodedata
from typing import Dict, List, Optional, Tuple

from screen import get_active_window_title, get_foreground_hwnd, get_monitor_rect

try:
    import uiautomation as auto
except Exception:
    auto = None

INTERACTIVE_TYPES = {
    "ButtonControl",
    "TabItemControl",
    "EditControl",
    "MenuItemControl",
    "HyperlinkControl",
    "CheckBoxControl",
    "RadioButtonControl",
    "ComboBoxControl",
    "ListItemControl",
    "TreeItemControl",
    "SliderControl",
    "SplitButtonControl",
    "DataItemControl",
}


def _strip_accents(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch)).lower().strip()


def _pixel_to_norm(px: int, py: int, mon: dict) -> Tuple[int, int]:
    nx = int(round(((px - mon["left"]) / float(max(1, mon["width"] - 1))) * 1000.0))
    ny = int(round(((py - mon["top"]) / float(max(1, mon["height"] - 1))) * 1000.0))
    return max(0, min(1000, nx)), max(0, min(1000, ny))


def _collect_controls(
    monitor_index: int = 1,
    query: str = "",
    control_type: str = "",
    max_items: int = 25,
    max_depth: int = 7,
    time_budget_sec: float = 0.75,
) -> Tuple[str, List[Dict]]:
    if auto is None:
        raise RuntimeError("uiautomation package is not installed.")

    mon = get_monitor_rect(monitor_index)
    m_left, m_top = mon["left"], mon["top"]
    m_right, m_bottom = m_left + mon["width"], m_top + mon["height"]

    q_norm = _strip_accents(query) if query else ""
    t_norm = control_type.strip().lower() if control_type else ""
    deadline = time.perf_counter() + time_budget_sec
    results: List[Dict] = []
    seen_keys = set()

    with auto.UIAutomationInitializerInThread():
        hwnd = get_foreground_hwnd()
        root = auto.ControlFromHandle(hwnd) if hwnd else auto.GetForegroundControl()
        if root is None:
            return get_active_window_title(), []

        win_title = (root.Name or "").strip() or get_active_window_title()
        queue = deque([(root, 0)])

        while queue and time.perf_counter() < deadline:
            ctrl, depth = queue.popleft()
            if depth > max_depth:
                continue

            try:
                ctype = ctrl.ControlTypeName or ""
                name = (ctrl.Name or "").strip()
                rect = ctrl.BoundingRectangle
            except Exception:
                continue

            if rect and rect.width() > 2 and rect.height() > 2:
                cx = int((rect.left + rect.right) // 2)
                cy = int((rect.top + rect.bottom) // 2)
                in_monitor = m_left <= cx < m_right and m_top <= cy < m_bottom

                if in_monitor and depth > 0 and name:
                    short_type = ctype.replace("Control", "")
                    is_interactive = ctype in INTERACTIVE_TYPES
                    type_ok = (not t_norm) or (t_norm in ctype.lower()) or (t_norm in short_type.lower())

                    if type_ok and (is_interactive or bool(q_norm) or bool(t_norm)):
                        name_norm = _strip_accents(name)
                        score = 0
                        if q_norm:
                            if name_norm == q_norm:
                                score = 100
                            elif name_norm.startswith(q_norm):
                                score = 80
                            elif q_norm in name_norm:
                                score = 60
                            elif q_norm in short_type.lower():
                                score = 30
                            else:
                                score = -1
                        else:
                            score = 50 if is_interactive else 10

                        if score >= 0:
                            nx, ny = _pixel_to_norm(cx, cy, mon)
                            dedup = (name_norm[:40], short_type, nx // 4, ny // 4)
                            if dedup not in seen_keys:
                                seen_keys.add(dedup)
                                results.append(
                                    {
                                        "name": name[:80],
                                        "type": short_type,
                                        "x": nx,
                                        "y": ny,
                                        "pixel": [cx, cy],
                                        "box_pixel": [rect.left, rect.top, rect.right, rect.bottom],
                                        "_score": score + (10 if is_interactive else 0),
                                    }
                                )
                                if not q_norm and len(results) >= max_items * 2:
                                    break

            if depth < max_depth:
                try:
                    children = ctrl.GetChildren()
                    for child in children:
                        queue.append((child, depth + 1))
                except Exception:
                    pass

    if q_norm:
        results.sort(key=lambda item: (-item["_score"], len(item["name"])))
    return win_title, results[:max_items]


def list_ui_elements(
    monitor_index: int = 1,
    query: str = "",
    control_type: str = "",
    max_items: int = 25,
) -> dict:
    """List clickable UI elements in the active window with exact 0..1000 coordinates."""
    if auto is None:
        return {"status": "error", "error": "uiautomation is not installed"}
    try:
        t0 = time.perf_counter()
        win_title, items = _collect_controls(
            monitor_index=monitor_index,
            query=query,
            control_type=control_type,
            max_items=max(1, min(40, int(max_items))),
        )
        compact = [
            {"name": it["name"], "type": it["type"], "x": it["x"], "y": it["y"]}
            for it in items
        ]
        return {
            "status": "ok",
            "window": win_title,
            "count": len(compact),
            "scan_ms": int((time.perf_counter() - t0) * 1000),
            "elements": compact,
        }
    except Exception as exc:
        return {"status": "error", "error": f"{type(exc).__name__}: {exc}"}


def scan_som_elements(
    monitor_index: int = 1,
    query: str = "",
    max_items: int = 35,
) -> Tuple[str, List[Dict]]:
    """Scan interactive controls and assign sequential 1-based Set-of-Mark IDs."""
    win_title, items = _collect_controls(
        monitor_index=monitor_index,
        query=query,
        max_items=max(1, min(45, int(max_items))),
        max_depth=8,
        time_budget_sec=0.85,
    )
    tagged: List[Dict] = []
    for idx, it in enumerate(items, start=1):
        tagged.append(
            {
                "id": idx,
                "name": it["name"],
                "type": it["type"],
                "x": it["x"],
                "y": it["y"],
                "pixel": it["pixel"],
                "box_pixel": it["box_pixel"],
            }
        )
    return win_title, tagged


def find_ui_element(
    name: str,
    control_type: str = "",
    index: int = 0,
    monitor_index: int = 1,
) -> dict:
    """Find a specific UI element by name/type and return its exact center pixel & 0..1000 coords."""
    if auto is None:
        return {"status": "error", "error": "uiautomation is not installed"}
    query = str(name).strip()
    if not query:
        return {"status": "error", "error": "Empty element name"}
    try:
        win_title, items = _collect_controls(
            monitor_index=monitor_index,
            query=query,
            control_type=control_type,
            max_items=15,
            max_depth=8,
            time_budget_sec=0.85,
        )
        if not items:
            return {
                "status": "not_found",
                "window": win_title,
                "query": query,
                "hint": "Use zoom_region or click(x, y) if this element is not exposed to UIA.",
            }
        idx = max(0, min(len(items) - 1, int(index)))
        chosen = items[idx]
        return {
            "status": "ok",
            "window": win_title,
            "name": chosen["name"],
            "type": chosen["type"],
            "norm": [chosen["x"], chosen["y"]],
            "pixel": chosen["pixel"],
            "box_pixel": chosen["box_pixel"],
            "matches_count": len(items),
        }
    except Exception as exc:
        return {"status": "error", "error": f"{type(exc).__name__}: {exc}"}

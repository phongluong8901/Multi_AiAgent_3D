import hashlib
import re
from html.parser import HTMLParser
from typing import Any

TOOL_SCHEMA = {
    "name": "skill_web_visual_diff_comparator",
    "description": (
        "Parse HTML into lightweight structural DOM snapshots, diff two DOM snapshots for added/removed/changed "
        "elements, detect broken CSS selectors/IDs, and compute bounding-box layout drift."
    ),
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "snapshot_dom_tree",
                    "diff_dom_snapshots",
                    "detect_broken_selectors",
                    "compute_layout_drift",
                ],
                "description": "Action to execute.",
            },
            "html": {"type": "string", "description": "Raw HTML string."},
            "before": {"type": "object", "description": "Before snapshot dict or HTML string."},
            "after": {"type": "object", "description": "After snapshot dict or HTML string."},
            "snapshot": {"type": "object", "description": "Pre-built DOM snapshot dict."},
            "selectors": {"type": "array", "description": "List of watched CSS selectors (#id, .class, tag, [attr=val])."},
            "before_rects": {"type": "object", "description": "Map of selector -> {x, y, width, height} before."},
            "after_rects": {"type": "object", "description": "Map of selector -> {x, y, width, height} after."},
            "tolerance_px": {"type": "number", "description": "Pixel tolerance before flagging drift."},
        },
        "required": ["action"],
    },
}

_VOID_TAGS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"}
_KEY_ATTRS = {"id", "name", "role", "type", "href", "data-testid"}


class _DOMSnapshotParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.stack: list[tuple[str, int]] = []
        self.nodes: list[dict[str, Any]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        t = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        classes = sorted(c for c in attr_map.get("class", "").split() if c)
        node_id = attr_map.get("id", "")
        kept = {k: v for k, v in attr_map.items() if k in _KEY_ATTRS and v}
        path = "/".join(item[0] for item in self.stack) + ("/" if self.stack else "") + t
        idx = len(self.nodes)
        self.nodes.append(
            {
                "path": path,
                "tag": t,
                "id": node_id,
                "classes": classes,
                "attrs": kept,
                "_text_parts": [],
            }
        )
        if t not in _VOID_TAGS:
            self.stack.append((t, idx))

    def handle_data(self, data: str) -> None:
        if self.stack and data.strip():
            self.nodes[self.stack[-1][1]]["_text_parts"].append(data.strip())

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        for i in range(len(self.stack) - 1, -1, -1):
            if self.stack[i][0] == t:
                del self.stack[i:]
                break

    def finalize(self) -> list[dict[str, Any]]:
        out = []
        for n in self.nodes:
            txt = " ".join(n.pop("_text_parts", []))
            n["text_hash"] = hashlib.sha256(txt.encode("utf-8")).hexdigest()[:12]
            out.append(n)
        return out


def snapshot_dom_tree(html: str = "") -> dict[str, Any]:
    if not isinstance(html, str) or not html.strip():
        return {"ok": False, "error": "html must be a non-empty string"}
    parser = _DOMSnapshotParser()
    parser.feed(html)
    nodes = parser.finalize()
    ids = sorted({n["id"] for n in nodes if n["id"]})
    classes = sorted({c for n in nodes for c in n["classes"]})
    return {
        "ok": True,
        "node_count": len(nodes),
        "ids": ids,
        "classes": classes,
        "nodes": nodes,
    }


def _ensure_snapshot(obj: Any) -> dict[str, Any] | None:
    if isinstance(obj, str):
        snap = snapshot_dom_tree(obj)
        return snap if snap.get("ok") else None
    if isinstance(obj, dict) and isinstance(obj.get("nodes"), list):
        return obj
    return None


def _node_key(n: dict[str, Any]) -> str:
    cls = ".".join(n.get("classes", []))
    return f"{n.get('path','')}|#{n.get('id','')}|.{cls}"


def diff_dom_snapshots(before: Any = None, after: Any = None) -> dict[str, Any]:
    s_before = _ensure_snapshot(before)
    s_after = _ensure_snapshot(after)
    if not s_before or not s_after:
        return {"ok": False, "error": "Both before and after must be valid snapshots or HTML strings"}

    map_b = {_node_key(n): n for n in s_before["nodes"]}
    map_a = {_node_key(n): n for n in s_after["nodes"]}

    added = [k for k in map_a if k not in map_b]
    removed = [k for k in map_b if k not in map_a]
    changed = [
        k
        for k in map_a
        if k in map_b
        and (map_a[k].get("text_hash") != map_b[k].get("text_hash") or map_a[k].get("attrs") != map_b[k].get("attrs"))
    ]
    unchanged = len([k for k in map_a if k in map_b and k not in changed])
    return {
        "ok": True,
        "added": added,
        "removed": removed,
        "changed": changed,
        "unchanged_count": unchanged,
        "has_changes": bool(added or removed or changed),
    }


def _selector_matches_node(selector: str, node: dict[str, Any]) -> bool:
    sel = selector.strip()
    if not sel:
        return False
    m_attr = re.fullmatch(r"\[([a-zA-Z0-9_-]+)(?:=['\"]?([^'\"]+)['\"]?)?\]", sel)
    if m_attr:
        k, v = m_attr.group(1).lower(), m_attr.group(2)
        if k not in node.get("attrs", {}):
            return False
        return True if v is None else node["attrs"][k] == v
    if sel.startswith("#"):
        return node.get("id") == sel[1:]
    if sel.startswith("."):
        return sel[1:] in node.get("classes", [])
    if "#" in sel:
        t, i = sel.split("#", 1)
        return node.get("tag") == t.lower() and node.get("id") == i
    if "." in sel:
        t, c = sel.split(".", 1)
        return node.get("tag") == t.lower() and c in node.get("classes", [])
    return node.get("tag") == sel.lower()


def detect_broken_selectors(
    html: str = "",
    snapshot: dict[str, Any] | None = None,
    selectors: list[str] | None = None,
) -> dict[str, Any]:
    snap = _ensure_snapshot(snapshot if snapshot is not None else html)
    if not snap:
        return {"ok": False, "error": "Provide valid html or snapshot"}
    if not isinstance(selectors, list) or not selectors:
        return {"ok": False, "error": "selectors must be a non-empty list"}

    working, broken = [], []
    for sel in selectors:
        s = str(sel).strip()
        if any(_selector_matches_node(s, n) for n in snap["nodes"]):
            working.append(s)
        else:
            broken.append(s)
    return {"ok": True, "working": working, "broken": broken, "all_ok": len(broken) == 0}


def compute_layout_drift(
    before_rects: dict[str, dict[str, float]] | None = None,
    after_rects: dict[str, dict[str, float]] | None = None,
    tolerance_px: float = 5.0,
) -> dict[str, Any]:
    if not isinstance(before_rects, dict) or not isinstance(after_rects, dict):
        return {"ok": False, "error": "before_rects and after_rects must be dicts"}
    tol = float(tolerance_px)
    drifted = []
    max_delta = 0.0
    common = set(before_rects) & set(after_rects)
    for sel in sorted(common):
        b, a = before_rects[sel], after_rects[sel]
        deltas = {k: abs(float(a.get(k, 0)) - float(b.get(k, 0))) for k in ("x", "y", "width", "height")}
        peak = max(deltas.values())
        max_delta = max(max_delta, peak)
        if peak > tol:
            drifted.append({"selector": sel, "max_delta_px": round(peak, 2), "deltas": deltas})
    drift_score = round(len(drifted) / max(1, len(common)), 4)
    return {
        "ok": True,
        "checked_count": len(common),
        "drifted": drifted,
        "max_delta_px": round(max_delta, 2),
        "drift_score": drift_score,
    }


def execute(action: str = "", **kwargs: Any) -> dict[str, Any]:
    if not action or not isinstance(action, str):
        return {"ok": False, "error": "Missing action"}
    if action == "snapshot_dom_tree":
        return snapshot_dom_tree(html=kwargs.get("html", ""))
    if action == "diff_dom_snapshots":
        return diff_dom_snapshots(before=kwargs.get("before"), after=kwargs.get("after"))
    if action == "detect_broken_selectors":
        return detect_broken_selectors(
            html=kwargs.get("html", ""),
            snapshot=kwargs.get("snapshot"),
            selectors=kwargs.get("selectors"),
        )
    if action == "compute_layout_drift":
        return compute_layout_drift(
            before_rects=kwargs.get("before_rects"),
            after_rects=kwargs.get("after_rects"),
            tolerance_px=kwargs.get("tolerance_px", 5.0),
        )
    return {"ok": False, "error": f"Unknown action: {action}"}

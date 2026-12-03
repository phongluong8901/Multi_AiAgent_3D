import os
import json

TOOL_SCHEMA = {
    "name": "skill_win_virtual_desktop_snap",
    "description": "chuyển màn hình ảo Virtual Desktop Windows, chia bố cục cửa sổ đa màn hình snap trái phải lưới 4 ô theo preset làm việc",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "compute_snap_rect",
                    "plan_virtual_desktop_op",
                    "manage_layout_preset"
                ]
            },
            "screen_w": {
                "type": "integer"
            },
            "screen_h": {
                "type": "integer"
            },
            "zone": {
                "type": "string"
            },
            "margin": {
                "type": "integer"
            },
            "op": {
                "type": "string"
            },
            "preset_name": {
                "type": "string"
            },
            "windows": {
                "type": "array"
            },
            "store_path": {
                "type": "string"
            },
            "dry_run": {
                "type": "boolean"
            },
            "count": {
                "type": "integer"
            }
        },
        "required": [
            "action"
        ]
    }
}

def execute(action: str = "", **kwargs) -> dict:
    if action == "compute_snap_rect":
        return compute_snap_rect(**kwargs)
    elif action == "plan_virtual_desktop_op":
        return plan_virtual_desktop_op(**kwargs)
    elif action == "manage_layout_preset":
        return manage_layout_preset(**kwargs)
    else:
        return {"ok": False, "error": "Unsupported action"}

def compute_snap_rect(screen_w: int, screen_h: int, zone: str, margin: int = 0) -> dict:
    if screen_w <= 0 or screen_h <= 0:
        return {"ok": False, "error": "Invalid screen dimensions"}
    
    if margin < 0:
        return {"ok": False, "error": "Margin cannot be negative"}
    
    if margin * 2 >= screen_w or margin * 2 >= screen_h:
        return {"ok": False, "error": "Margin too large for screen dimensions"}
    
    zones = {
        "left_half": {"x": margin, "y": margin, "w": (screen_w // 2) - margin, "h": screen_h - 2 * margin},
        "right_half": {"x": (screen_w // 2) + margin, "y": margin, "w": (screen_w // 2) - margin, "h": screen_h - 2 * margin},
        "top_left": {"x": margin, "y": margin, "w": (screen_w // 2) - margin, "h": (screen_h // 2) - margin},
        "bottom_right": {"x": (screen_w // 2) + margin, "y": (screen_h // 2) + margin, "w": (screen_w // 2) - margin, "h": (screen_h // 2) - margin},
        "center_focus": {"x": (screen_w // 4) + margin, "y": (screen_h // 4) + margin, "w": (screen_w // 2) - 2 * margin, "h": (screen_h // 2) - 2 * margin}
    }
    
    if zone not in zones:
        return {"ok": False, "error": "Invalid zone"}
    
    return {"ok": True, "rect": zones[zone]}

def plan_virtual_desktop_op(op: str, count: int = 1) -> dict:
    valid_ops = ["next", "prev", "create", "close"]
    
    if op not in valid_ops:
        return {"ok": False, "error": "Invalid operation"}
    
    if count <= 0:
        return {"ok": False, "error": "Count must be positive"}
    
    plans = {
        "next": {"hotkey": "Ctrl+Win+Right", "sequence": ["Ctrl+Win+Right"] * count},
        "prev": {"hotkey": "Ctrl+Win+Left", "sequence": ["Ctrl+Win+Left"] * count},
        "create": {"hotkey": "Ctrl+Win+D", "sequence": ["Ctrl+Win+D"] * count},
        "close": {"hotkey": "Ctrl+Win+F4", "sequence": ["Ctrl+Win+F4"] * count}
    }
    
    return {"ok": True, "plan": plans[op], "sequence": plans[op]["sequence"]}

def manage_layout_preset(op: str, preset_name: str = "", windows: list = None, store_path: str = "", dry_run: bool = False) -> dict:
    if op not in ["save", "load", "list", "delete"]:
        return {"ok": False, "error": "Invalid operation"}

    if op != "list" and not preset_name:
        return {"ok": False, "error": "Preset name cannot be empty"}
    
    if op == "save" and not windows:
        return {"ok": False, "error": "Windows list cannot be empty for save operation"}
    
    if op in ["load", "delete"] and (not store_path or not os.path.exists(store_path)):
        return {"ok": False, "error": "Store file does not exist"}
    
    try:
        if store_path and os.path.exists(store_path):
            with open(store_path, "r", encoding="utf-8") as f:
                layouts = json.load(f)
        else:
            layouts = {}
    except Exception as e:
        return {"ok": False, "error": str(e)}
    
    if op == "save":
        layouts[preset_name] = windows
        if store_path and not dry_run:
            with open(store_path, "w", encoding="utf-8") as f:
                json.dump(layouts, f, indent=4)
        return {"ok": True}
    
    if op == "load":
        if preset_name in layouts:
            return {"ok": True, "windows": layouts[preset_name], "preset": layouts[preset_name]}
        else:
            return {"ok": False, "error": "Preset not found"}
    
    if op == "list":
        return {"ok": True, "presets": list(layouts.keys())}
    
    if op == "delete":
        if preset_name in layouts:
            del layouts[preset_name]
            if store_path and not dry_run:
                with open(store_path, "w", encoding="utf-8") as f:
                    json.dump(layouts, f, indent=4)
            return {"ok": True}
        else:
            return {"ok": False, "error": "Preset not found"}
    
    return {"ok": False, "error": "Unknown error"}

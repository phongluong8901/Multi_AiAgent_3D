import math

TOOL_SCHEMA = {
    "name": "skill_chrome_canvas_vision_driver",
    "description": "Drive Canvas/WebGL/Flutter-Web/TradingView UIs where DOM selectors do not exist.",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "map_normalized_coords",
                    "build_cdp_mouse_sequence",
                    "build_cdp_drag_drop",
                    "build_vision_grid_spec"
                ]
            },
            "x": {"type": "number"},
            "y": {"type": "number"},
            "x1": {"type": "number"},
            "y1": {"type": "number"},
            "x2": {"type": "number"},
            "y2": {"type": "number"},
            "viewport_width": {"type": "number"},
            "viewport_height": {"type": "number"},
            "device_pixel_ratio": {"type": "number"},
            "scale": {"type": "number"},
            "button": {"type": "string", "enum": ["left", "right"]},
            "click_count": {"type": "integer"},
            "steps": {"type": "integer"},
            "cols": {"type": "integer"},
            "rows": {"type": "integer"}
        },
        "required": ["action"]
    }
}

def execute(action: str = '', **kwargs) -> dict:
    if action == "map_normalized_coords":
        return map_normalized_coords(**kwargs)
    elif action == "build_cdp_mouse_sequence":
        return build_cdp_mouse_sequence(**kwargs)
    elif action == "build_cdp_drag_drop":
        return build_cdp_drag_drop(**kwargs)
    elif action == "build_vision_grid_spec":
        return build_vision_grid_spec(**kwargs)
    else:
        return {'ok': False, 'error': 'Unknown action'}

def map_normalized_coords(x: float, y: float, viewport_width: int, viewport_height: int, device_pixel_ratio: float = 1.0, scale: float = 1000.0) -> dict:
    try:
        if not all(isinstance(i, (int, float)) for i in [x, y, viewport_width, viewport_height, device_pixel_ratio, scale]):
            raise ValueError("Invalid numeric parameters")
        if viewport_width <= 0 or viewport_height <= 0:
            raise ValueError("Viewport dimensions must be positive")
        
        # Normalized coordinates are mapped directly via scale
        norm_x = min(max(x / scale, 0.0), 1.0)
        norm_y = min(max(y / scale, 0.0), 1.0)
        
        css_x = norm_x * viewport_width
        css_y = norm_y * viewport_height
        
        return {
            'ok': True,
            'css_x': css_x,
            'css_y': css_y,
            'device_pixel_ratio': device_pixel_ratio
        }
    except Exception as e:
        return {'ok': False, 'error': str(e)}

def build_cdp_mouse_sequence(x: float, y: float, button: str = "left", click_count: int = 1) -> dict:
    try:
        if not all(isinstance(i, (int, float)) for i in [x, y]):
            raise ValueError("Invalid numeric parameters")
        if button not in ["left", "right"]:
            raise ValueError("Invalid button type")
        if click_count < 1:
            raise ValueError("Click count must be at least 1")
        
        events = [
            {"type": "mouseMoved", "x": x, "y": y},
            {"type": "mousePressed", "x": x, "y": y, "button": button, "clickCount": click_count},
            {"type": "mouseReleased", "x": x, "y": y, "button": button, "clickCount": click_count}
        ]
        
        return {'ok': True, 'events': events}
    except Exception as e:
        return {'ok': False, 'error': str(e)}

def build_cdp_drag_drop(x1: float, y1: float, x2: float, y2: float, steps: int = 5) -> dict:
    try:
        if not all(isinstance(i, (int, float)) for i in [x1, y1, x2, y2, steps]):
            raise ValueError("Invalid numeric parameters")
        if steps < 1:
            raise ValueError("Steps must be at least 1")
        
        events = [
            {"type": "mousePressed", "x": x1, "y": y1, "button": "left", "clickCount": 1}
        ]
        
        # Generate `steps` movement events plus final release
        for i in range(1, steps + 1):
            t = i / steps
            cx = x1 + (x2 - x1) * t
            cy = y1 + (y2 - y1) * t
            events.append({"type": "mouseMoved", "x": cx, "y": cy})
        
        events.append({"type": "mouseReleased", "x": x2, "y": y2, "button": "left", "clickCount": 1})
        
        return {'ok': True, 'events': events}
    except Exception as e:
        return {'ok': False, 'error': str(e)}

def build_vision_grid_spec(viewport_width: int, viewport_height: int, cols: int, rows: int) -> dict:
    try:
        if not all(isinstance(i, int) for i in [viewport_width, viewport_height, cols, rows]):
            raise ValueError("Invalid numeric parameters")
        if viewport_width <= 0 or viewport_height <= 0 or cols <= 0 or rows <= 0:
            raise ValueError("Dimensions must be positive")
        
        cell_width = viewport_width / cols
        cell_height = viewport_height / rows
        cells = []
        
        for row in range(rows):
            for col in range(cols):
                center_x = (col + 0.5) * cell_width
                center_y = (row + 0.5) * cell_height
                label = f"cell_{row}_{col}"
                cells.append({"label": label, "center_x": center_x, "center_y": center_y})
        
        return {'ok': True, 'grid_spec': {"cols": cols, "rows": rows, "cells": cells}}
    except Exception as e:
        return {'ok': False, 'error': str(e)}

import pytest
import skill_chrome_canvas_vision_driver as mod

def test_tool_schema_contract():
    """Verify that TOOL_SCHEMA is strictly defined with the exact module name and required properties."""
    assert mod.TOOL_SCHEMA["name"] == "skill_chrome_canvas_vision_driver"
    assert mod.TOOL_SCHEMA["parameters"]["type"] == "object"
    
    required_params = mod.TOOL_SCHEMA["parameters"]["required"]
    assert "action" in required_params
    
    action_enum = mod.TOOL_SCHEMA["parameters"]["properties"]["action"]["enum"]
    expected_actions = [
        "map_normalized_coords",
        "build_cdp_mouse_sequence",
        "build_cdp_drag_drop",
        "build_vision_grid_spec"
    ]
    for act in expected_actions:
        assert act in action_enum


def test_unknown_action():
    """Verify that calling an unknown action returns an error dictionary with ok=False."""
    result = mod.execute(action="invalid_xyz")
    assert isinstance(result, dict)
    assert result["ok"] is False
    assert "error" in result


def test_map_normalized_coords():
    """Test mapping normalized Vision coordinates (both 0..1 and 0..1000 scales) to viewport CSS pixels with clamping."""
    # 0..1000 scale
    res_1000 = mod.execute(
        action="map_normalized_coords",
        x=500.0,
        y=250.0,
        viewport_width=1920,
        viewport_height=1080,
        device_pixel_ratio=2.0,
        scale=1000.0
    )
    assert res_1000["ok"] is True
    assert res_1000["css_x"] == 960.0
    assert res_1000["css_y"] == 270.0
    assert res_1000["device_pixel_ratio"] == 2.0

    # 0..1 scale with clamping check (out-of-bound coords should be clamped)
    res_1 = mod.execute(
        action="map_normalized_coords",
        x=1.5,
        y=-0.2,
        viewport_width=800,
        viewport_height=600,
        device_pixel_ratio=1.0,
        scale=1.0
    )
    assert res_1["ok"] is True
    assert res_1["css_x"] == 800.0  # Clamped to max width
    assert res_1["css_y"] == 0.0    # Clamped to min 0

    # Edge case: missing required numeric parameters or zero dimensions handled gracefully
    res_err = mod.execute(
        action="map_normalized_coords",
        x="invalid",
        y=100,
        viewport_width=0,
        viewport_height=0
    )
    assert res_err["ok"] is False


def test_build_cdp_mouse_sequence():
    """Test generating CDP mouse event sequences (move, press, release) for click operations."""
    res = mod.execute(
        action="build_cdp_mouse_sequence",
        x=100.0,
        y=200.0,
        button="left",
        click_count=1
    )
    assert res["ok"] is True
    events = res["events"]
    # Expect at least mouseMoved, mousePressed, mouseReleased
    assert len(events) >= 3
    
    types = [e["type"] for e in events]
    assert "mouseMoved" in types
    assert "mousePressed" in types
    assert "mouseReleased" in types
    
    # Test double click and right button
    res_double = mod.execute(
        action="build_cdp_mouse_sequence",
        x=50.0,
        y=50.0,
        button="right",
        click_count=2
    )
    assert res_double["ok"] is True
    assert len(res_double["events"]) >= 3
    assert res_double["events"][1]["button"] == "right"
    assert res_double["events"][1]["clickCount"] == 2


def test_build_cdp_drag_drop():
    """Test generating a multi-step CDP drag-and-drop sequence from start to end coordinates."""
    res = mod.execute(
        action="build_cdp_drag_drop",
        x1=100.0,
        y1=100.0,
        x2=500.0,
        y2=500.0,
        steps=5
    )
    assert res["ok"] is True
    events = res["events"]
    assert len(events) > 0
    
    # Verify sequence begins with press and ends with release
    assert events[0]["type"] == "mousePressed"
    assert events[-1]["type"] == "mouseReleased"
    
    # Check intermediate movement steps exist
    move_events = [e for e in events if e["type"] == "mouseMoved"]
    assert len(move_events) >= 5


def test_build_vision_grid_spec():
    """Test generating a Vision Set-of-Mark coordinate grid specification with labeled cells."""
    res = mod.execute(
        action="build_vision_grid_spec",
        viewport_width=1000,
        viewport_height=1000,
        cols=2,
        rows=2
    )
    assert res["ok"] is True
    grid = res["grid_spec"]
    assert grid["cols"] == 2
    assert grid["rows"] == 2
    assert "cells" in grid
    
    cells = grid["cells"]
    assert len(cells) == 4
    # Check cell structure
    first_cell = cells[0]
    assert "label" in first_cell
    assert "center_x" in first_cell
    assert "center_y" in first_cell
    
    # Test edge case with invalid grid dimensions
    res_err = mod.execute(
        action="build_vision_grid_spec",
        viewport_width=0,
        viewport_height=100,
        cols=0,
        rows=1
    )
    assert res_err["ok"] is False

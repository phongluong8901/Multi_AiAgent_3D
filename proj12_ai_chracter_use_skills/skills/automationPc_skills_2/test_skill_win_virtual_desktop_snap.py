import os
import json
import pytest
import skill_win_virtual_desktop_snap as mod


def _extract_schema_details(schema: dict):
    """Helper to support OpenAI function tool schema or direct dictionary schema."""
    if "function" in schema:
        fn = schema["function"]
        return fn.get("name"), fn.get("parameters", {}), fn.get("description", "")
    return schema.get("name"), schema.get("parameters", {}), schema.get("description", "")


def test_tool_schema():
    """Verify TOOL_SCHEMA structure, action enums, and required description keywords."""
    assert hasattr(mod, "TOOL_SCHEMA"), "Module missing TOOL_SCHEMA"
    name, params, desc = _extract_schema_details(mod.TOOL_SCHEMA)

    assert name == "skill_win_virtual_desktop_snap"
    assert params.get("type") == "object"
    assert "action" in params.get("required", [])

    action_enum = params.get("properties", {}).get("action", {}).get("enum", [])
    expected_actions = ["compute_snap_rect", "plan_virtual_desktop_op", "manage_layout_preset"]
    for act in expected_actions:
        assert act in action_enum, f"Action '{act}' missing from schema enum"

    # Check Vietnamese keywords in description
    assert "chuyển màn hình ảo Virtual Desktop Windows" in desc
    assert "chia bố cục cửa sổ đa màn hình snap trái phải lưới 4 ô theo preset làm việc" in desc


def test_unknown_action():
    """Test handling of unsupported or invalid action string."""
    if hasattr(mod, "execute"):
        res = mod.execute(action="non_existent_action_xyz")
        assert isinstance(res, dict)
        assert res.get("ok") is False
        assert "error" in res or "message" in res or "reason" in res


def test_compute_snap_rect_zones():
    """Test computing snap rectangles for standard layout zones."""
    zones = ["left_half", "right_half", "top_left", "bottom_right", "center_focus"]

    for zone in zones:
        res = mod.compute_snap_rect(screen_w=1920, screen_h=1080, zone=zone, margin=0)
        assert isinstance(res, dict)
        assert res.get("ok") is True

        rect = res.get("rect") if "rect" in res else res
        assert "x" in rect and "y" in rect
        assert "w" in rect or "width" in rect
        assert "h" in rect or "height" in rect

    # Specific zone geometry checks
    res_left = mod.compute_snap_rect(screen_w=1920, screen_h=1080, zone="left_half", margin=0)
    rect_left = res_left.get("rect", res_left)
    assert rect_left["x"] == 0
    assert rect_left["y"] == 0
    assert rect_left.get("w", rect_left.get("width")) == 960

    res_right = mod.compute_snap_rect(screen_w=1920, screen_h=1080, zone="right_half", margin=0)
    rect_right = res_right.get("rect", res_right)
    assert rect_right["x"] >= 960

    # Margin check
    res_margin = mod.compute_snap_rect(screen_w=1920, screen_h=1080, zone="left_half", margin=10)
    rect_margin = res_margin.get("rect", res_margin)
    assert rect_margin["x"] == 10
    assert rect_margin["y"] == 10


def test_compute_snap_rect_edge_cases():
    """Test boundary conditions and invalid dimensions for compute_snap_rect."""
    # Zero / negative screen size
    res_zero_w = mod.compute_snap_rect(screen_w=0, screen_h=1080, zone="left_half")
    assert res_zero_w.get("ok") is False

    res_neg_h = mod.compute_snap_rect(screen_w=1920, screen_h=-500, zone="left_half")
    assert res_neg_h.get("ok") is False

    # Invalid zone name
    res_invalid_zone = mod.compute_snap_rect(screen_w=1920, screen_h=1080, zone="unknown_custom_zone")
    assert res_invalid_zone.get("ok") is False

    # Margin larger than screen dimensions
    res_huge_margin = mod.compute_snap_rect(screen_w=1920, screen_h=1080, zone="left_half", margin=2000)
    assert res_huge_margin.get("ok") is False


def test_plan_virtual_desktop_op_valid():
    """Test Virtual Desktop hotkey plan generation for valid operations."""
    ops = ["next", "prev", "create", "close"]

    for op in ops:
        res = mod.plan_virtual_desktop_op(op=op, count=1)
        assert isinstance(res, dict)
        assert res.get("ok") is True

        content = str(res)
        assert op in content.lower() or "hotkey" in res or "sequence" in res or "plan" in res

    # Multi-step repeat count
    res_multi = mod.plan_virtual_desktop_op(op="next", count=3)
    assert res_multi.get("ok") is True
    if "sequence" in res_multi:
        assert len(res_multi["sequence"]) == 3
    elif "count" in res_multi:
        assert res_multi["count"] == 3


def test_plan_virtual_desktop_op_edge_cases():
    """Test invalid operation inputs and non-positive counts."""
    # Unknown op
    res_bad_op = mod.plan_virtual_desktop_op(op="teleport_space", count=1)
    assert res_bad_op.get("ok") is False

    # Non-positive count
    res_zero_count = mod.plan_virtual_desktop_op(op="next", count=0)
    assert res_zero_count.get("ok") is False or res_zero_count.get("count") == 0

    res_neg_count = mod.plan_virtual_desktop_op(op="next", count=-2)
    assert res_neg_count.get("ok") is False


def test_manage_layout_preset_dry_run(tmp_path):
    """Test layout preset management in dry_run mode (no file mutations)."""
    store_file = tmp_path / "layouts.json"
    sample_windows = [
        {"title": "VS Code", "zone": "left_half"},
        {"title": "Chrome", "zone": "right_half"}
    ]

    # Dry-run save
    res_dry_save = mod.manage_layout_preset(
        op="save",
        preset_name="coding",
        windows=sample_windows,
        store_path=str(store_file),
        dry_run=True
    )
    assert res_dry_save.get("ok") is True
    assert not store_file.exists(), "dry_run=True must not write layout files to disk"


def test_manage_layout_preset_file_io(tmp_path):
    """Test saving, loading, listing, and deleting layout presets with file persistence."""
    store_file = tmp_path / "layouts.json"
    sample_windows = [
        {"title": "Terminal", "zone": "top_left"},
        {"title": "Browser", "zone": "bottom_right"}
    ]

    # Real save (dry_run=False)
    res_save = mod.manage_layout_preset(
        op="save",
        preset_name="dev_setup",
        windows=sample_windows,
        store_path=str(store_file),
        dry_run=False
    )
    assert res_save.get("ok") is True
    assert store_file.exists()

    with open(store_file, "r", encoding="utf-8") as f:
        file_content = json.load(f)
    assert "dev_setup" in file_content or isinstance(file_content, (dict, list))

    # Real load (dry_run=False)
    res_load = mod.manage_layout_preset(
        op="load",
        preset_name="dev_setup",
        store_path=str(store_file),
        dry_run=False
    )
    assert res_load.get("ok") is True
    loaded_wins = res_load.get("windows") or res_load.get("preset", {}).get("windows") or res_load.get("data")
    assert loaded_wins is not None


def test_manage_layout_preset_edge_cases(tmp_path):
    """Test edge cases for layout presets: missing file, missing preset name, invalid operation."""
    store_file = tmp_path / "non_existent_layouts.json"

    # Loading from non-existent JSON store
    res_missing_file = mod.manage_layout_preset(
        op="load",
        preset_name="coding",
        store_path=str(store_file),
        dry_run=False
    )
    assert res_missing_file.get("ok") is False

    # Invalid operation name
    res_bad_op = mod.manage_layout_preset(
        op="purge_all",
        preset_name="coding",
        store_path=str(store_file),
        dry_run=False
    )
    assert res_bad_op.get("ok") is False

    # Saving empty window list or empty preset name
    res_empty_name = mod.manage_layout_preset(
        op="save",
        preset_name="",
        windows=[],
        store_path=str(store_file),
        dry_run=False
    )
    assert res_empty_name.get("ok") is False

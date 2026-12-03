import json
import pytest
import skill_win_desktop_control_macros as mod

@pytest.fixture(autouse=True)
def clean_macro_store(tmp_path, monkeypatch):
    store_file = tmp_path / "macros.json"
    monkeypatch.setattr(mod, "DEFAULT_STORE_PATH", str(store_file))

def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_desktop_control_macros"
    params = schema["parameters"]
    assert params["type"] == "object"
    
    actions = params["properties"]["action"]["enum"]
    expected_actions = ["validate_macro_workflow", "save_load_macro", "execute_macro_plan"]
    for act in expected_actions:
        assert act in actions
    assert "action" in params["required"]

def test_unknown_action():
    res = mod.skill_win_desktop_control_macros(action="invalid_action")
    assert res["ok"] is False
    assert "error" in res

def test_validate_macro_workflow_happy():
    valid_steps = [
        {"action": "launch_app", "path": r"C:\\Windows\\notepad.exe"},
        {"action": "sleep", "duration": 1.0},
        {"action": "click_point", "x": 100, "y": 200},
        {"action": "send_keys", "text": "hello"},
        {"action": "wait_window", "title": "Notepad"},
        {"action": "capture_check", "region": [0, 0, 100, 100]}
    ]
    res = mod.skill_win_desktop_control_macros(
        action="validate_macro_workflow", steps=valid_steps
    )
    assert res["ok"] is True
    assert res["valid"] is True

def test_validate_macro_workflow_edge():
    # Unknown step action
    invalid_steps = [{"action": "unknown_step"}]
    res = mod.skill_win_desktop_control_macros(
        action="validate_macro_workflow", steps=invalid_steps
    )
    assert res["ok"] is True
    assert res["valid"] is False

def test_save_load_macro_operations(tmp_path):
    store = str(tmp_path / "custom_macros.json")
    steps = [{"action": "sleep", "duration": 0.5}]
    
    # Save
    res_save = mod.skill_win_desktop_control_macros(
        action="save_load_macro", op="save", name="test_macro", steps=steps, store_path=store
    )
    assert res_save["ok"] is True

    # Load
    res_load = mod.skill_win_desktop_control_macros(
        action="save_load_macro", op="load", name="test_macro", store_path=store
    )
    assert res_load["ok"] is True
    assert res_load["steps"] == steps

    # Edge case: Load non-existent
    res_missing = mod.skill_win_desktop_control_macros(
        action="save_load_macro", op="load", name="missing", store_path=store
    )
    assert res_missing["ok"] is False

def test_execute_macro_plan_dry_run():
    steps = [
        {"action": "launch_app", "path": r"C:\\Windows\\calc.exe"},
        {"action": "click_point", "x": 50, "y": 50}
    ]
    res = mod.skill_win_desktop_control_macros(
        action="execute_macro_plan", steps=steps, dry_run=True
    )
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert len(res["trace"]) == 2

def test_execute_macro_plan_validation_fail():
    invalid_steps = [{"action": "launch_app"}]  # missing 'path'
    res = mod.skill_win_desktop_control_macros(
        action="execute_macro_plan", steps=invalid_steps, dry_run=True
    )
    assert res["ok"] is False
    assert "Invalid macro steps" in res["error"]

import json
import pytest
import skill_win_trigger_rule_engine as mod


def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_trigger_rule_engine"
    params = schema["parameters"]
    assert params["type"] == "object"
    enums = params["properties"]["action"]["enum"]
    assert "validate_trigger_rule" in enums
    assert "save_load_rules" in enums
    assert "evaluate_trigger_rules" in enums
    assert "action" in params["required"]


def test_unknown_action():
    res = mod.skill_win_trigger_rule_engine(action="unknown_action")
    assert res["ok"] is False
    assert "error" in res


def test_validate_trigger_rule_happy_and_edge():
    valid_rule = {
        "metric": "cpu_pct",
        "op": ">",
        "threshold": 90.0,
        "action_name": "notify",
    }
    res = mod.skill_win_trigger_rule_engine(
        action="validate_trigger_rule", rule=valid_rule
    )
    assert res["ok"] is True

    invalid_rule = {
        "metric": "unknown_metric",
        "op": "invalid_op",
        "threshold": "not_a_number",
        "action_name": "",
    }
    res_inv = mod.skill_win_trigger_rule_engine(
        action="validate_trigger_rule", rule=invalid_rule
    )
    assert res_inv["ok"] is False
    assert "errors" in res_inv


def test_save_load_rules(tmp_path):
    store_file = tmp_path / r"sub\\rules.json"
    rules_data = [{"metric": "ram_pct", "op": ">=", "threshold": 80.0}]

    # Save
    res_save = mod.skill_win_trigger_rule_engine(
        action="save_load_rules",
        op="save",
        rules=rules_data,
        store_path=str(store_file),
    )
    assert res_save["ok"] is True
    assert store_file.exists()

    # Load
    res_load = mod.skill_win_trigger_rule_engine(
        action="save_load_rules",
        op="load",
        store_path=str(store_file),
    )
    assert res_load["ok"] is True
    assert res_load["rules"] == rules_data

    # Invalid op
    res_err = mod.skill_win_trigger_rule_engine(
        action="save_load_rules", op="delete", store_path=str(store_file)
    )
    assert res_err["ok"] is False


def test_evaluate_trigger_rules():
    rules = [
        {"metric": "cpu_pct", "op": ">", "threshold": 80, "name": "high_cpu"},
        {
            "metric": "battery_pct",
            "op": "<=",
            "threshold": 20,
            "name": "low_battery",
        },
        {"metric": "disk_free_gb", "op": "==", "threshold": 10, "name": "exact_disk"},
    ]
    telemetry = {"cpu_pct": 85, "battery_pct": 15, "disk_free_gb": 50}

    res = mod.skill_win_trigger_rule_engine(
        action="evaluate_trigger_rules", rules=rules, telemetry=telemetry
    )
    assert res["ok"] is True
    triggered = res["triggered"]
    assert len(triggered) == 2
    names = [r["name"] for r in triggered]
    assert "high_cpu" in names
    assert "low_battery" in names
    assert "exact_disk" not in names

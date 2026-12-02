import ast
import json
import os
import pytest
import skill_win_remote_worker_client as mod


def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_remote_worker_client"
    params = schema["parameters"]
    assert params["type"] == "object"
    action_enum = params["properties"]["action"]["enum"]
    expected_actions = [
        "build_worker_payload",
        "validate_worker_config",
        "generate_worker_client_script",
    ]
    for act in expected_actions:
        assert act in action_enum
    assert "action" in params["required"]


def test_unknown_action():
    res = mod.run_skill(action="invalid_action")
    assert res["ok"] is False


def test_build_worker_payload():
    res = mod.run_skill(
        action="build_worker_payload",
        msg_type="heartbeat",
        node_id="worker-01",
        payload={"cpu": 15.0},
    )
    assert res["ok"] is True
    data = json.loads(res["payload_json"])
    assert data["type"] == "heartbeat"
    assert data["node_id"] == "worker-01"
    assert data["payload"]["cpu"] == 15.0


def test_validate_worker_config():
    valid_cfg = {
        "node_id": "win-node-1",
        "hub_ws_url": "wss://hub.local/ws",
        "api_key": "secret",
    }
    res = mod.run_skill(action="validate_worker_config", config=valid_cfg)
    assert res["ok"] is True

    invalid_cfg = {"node_id": ""}
    res_err = mod.run_skill(action="validate_worker_config", config=invalid_cfg)
    assert res_err["ok"] is False


def test_generate_worker_client_script(tmp_path):
    out_file = tmp_path / r"sub\\worker_client.py"
    res = mod.run_skill(
        action="generate_worker_client_script",
        hub_url="wss://hub.example.com/ws",
        node_id="test-node-99",
        api_key_env="MY_KEY",
        output_path=str(out_file),
        dry_run=False,
    )
    assert res["ok"] is True
    assert out_file.exists()
    content = out_file.read_text(encoding="utf-8")
    assert "wss://hub.example.com/ws" in content
    assert "test-node-99" in content
    # Validate generated code validity
    ast.parse(content)


def test_generate_worker_client_script_dry_run():
    res = mod.run_skill(
        action="generate_worker_client_script",
        hub_url="wss://hub.example.com/ws",
        node_id="dry-node",
        dry_run=True,
    )
    assert res["ok"] is True
    assert "dry_run" in res

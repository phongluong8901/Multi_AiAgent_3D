import json
import pytest
import skill_win_vpn_tailscale_control as mod


def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_vpn_tailscale_control"
    params = schema["parameters"]
    assert params["type"] == "object"
    
    action_enum = params["properties"]["action"]["enum"]
    assert "parse_tailscale_status_json" in action_enum
    assert "build_tailscale_cmd" in action_enum
    assert "build_rdp_toggle_cmd" in action_enum
    assert "action" in params["required"]


def test_unknown_action():
    res = mod.execute_action("invalid_action")
    assert res["ok"] is False
    assert "error" in res


def test_parse_tailscale_status_json():
    sample_json = json.dumps({
        "Self": {"TailscaleIPs": ["100.64.0.1"], "HostName": "my-pc"},
        "Peer": {
            "node1": {"TailscaleIPs": ["100.64.0.2"], "HostName": "peer-pc", "Online": True}
        }
    })
    res = mod.parse_tailscale_status_json(sample_json)
    assert res["ok"] is True
    assert "100.64.0.1" in res["self_ips"]


def test_build_tailscale_cmd():
    res_dry = mod.build_tailscale_cmd(op="up", extra_args=["--accept-routes"], dry_run=True)
    assert res_dry["ok"] is True
    assert "dry_run" in res_dry

    res_run = mod.build_tailscale_cmd(op="down", dry_run=False)
    assert res_run["ok"] is True
    assert "tailscale" in res_run["command"]


def test_build_rdp_toggle_cmd():
    res = mod.build_rdp_toggle_cmd(enable=True, dry_run=True)
    assert res["ok"] is True
    assert "powershell" in res["command"].lower() or "dry_run" in res

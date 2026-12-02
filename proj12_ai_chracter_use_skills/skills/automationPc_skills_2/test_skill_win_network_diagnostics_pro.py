import pytest
import skill_win_network_diagnostics_pro as mod

def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_network_diagnostics_pro"
    params = schema["parameters"]
    assert params["type"] == "object"
    action_enum = params["properties"]["action"]["enum"]
    assert "parse_ping_output" in action_enum
    assert "parse_ipconfig_output" in action_enum
    assert "run_network_diag" in action_enum
    assert "action" in params["required"]

def test_unknown_action():
    res = mod.skill_win_network_diagnostics_pro(action="unknown_action")
    assert res["ok"] is False

def test_parse_ping_output():
    raw = r"""
    Pinging 8.8.8.8 with 32 bytes of data:
    Reply from 8.8.8.8: bytes=32 time=14ms TTL=117
    Reply from 8.8.8.8: bytes=32 time=15ms TTL=117
    
    Ping statistics for 8.8.8.8:
        Packets: Sent = 2, Received = 2, Lost = 0 (0% loss),
    Approximate round trip times in milli-seconds:
        Minimum = 14ms, Maximum = 15ms, Average = 14ms
    """
    res = mod.skill_win_network_diagnostics_pro(action="parse_ping_output", raw_text=raw)
    assert res["ok"] is True
    assert res["packet_loss_pct"] == 0.0
    assert res["avg_latency_ms"] == 14.0

def test_parse_ipconfig_output():
    raw = r"""
    Windows IP Configuration
    Ethernet adapter Ethernet:
       IPv4 Address. . . . . . . . . . . : 192.168.1.50
       Default Gateway . . . . . . . . . : 192.168.1.1
    """
    res = mod.skill_win_network_diagnostics_pro(action="parse_ipconfig_output", raw_text=raw)
    assert res["ok"] is True
    assert res["adapters"][0]["ipv4"] == "192.168.1.50"
    assert res["adapters"][0]["gateway"] == "192.168.1.1"

def test_run_network_diag_dry_run():
    res = mod.skill_win_network_diagnostics_pro(action="run_network_diag", tool="ping", target="8.8.8.8", dry_run=True)
    assert res["ok"] is True
    assert "cmd" in res

def test_run_network_diag_injection_blocked():
    res = mod.skill_win_network_diagnostics_pro(action="run_network_diag", tool="ping", target="8.8.8.8 & calc", dry_run=False)
    assert res["ok"] is False

def test_run_network_diag_mocked(monkeypatch):
    monkeypatch.setattr(mod, "_run_cmd", lambda cmd: (0, "Pinging success", ""))
    res = mod.skill_win_network_diagnostics_pro(action="run_network_diag", tool="ping", target="8.8.8.8", dry_run=False)
    assert res["ok"] is True
    assert res["returncode"] == 0
    assert "success" in res["stdout"]

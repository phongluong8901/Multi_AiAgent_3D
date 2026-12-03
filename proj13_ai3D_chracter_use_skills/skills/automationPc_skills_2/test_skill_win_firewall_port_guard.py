import pytest
import skill_win_firewall_port_guard as mod

# Sample raw netstat -ano output for testing
SAMPLE_NETSTAT_OUTPUT = """
Active Connections

  Proto  Local Address          Foreign Address        State           PID
  TCP    0.0.0.0:80             0.0.0.0:0              LISTENING       1234
  TCP    127.0.0.1:8080         0.0.0.0:0              LISTENING       5678
  TCP    [::]:443               [::]:0                 LISTENING       9012
  UDP    0.0.0.0:5353           *:*                                    3456
"""


def test_tool_schema():
    """Verify mod.TOOL_SCHEMA follows OpenAI/Gemini JSON schema standards strictly."""
    schema = getattr(mod, "TOOL_SCHEMA", None)
    assert schema is not None, "TOOL_SCHEMA must be defined in the module"
    assert schema.get("name") == "skill_win_firewall_port_guard"

    desc = schema.get("description", "")
    assert "kiểm tra cổng đang mở Windows netstat tìm tiến trình chiếm port" in desc
    assert "tạo và xóa rule Windows Firewall an toàn" in desc

    params = schema.get("parameters", {})
    assert params.get("type") == "object"
    
    properties = params.get("properties", {})
    assert "action" in properties
    
    action_enum = properties["action"].get("enum", [])
    required_actions = [
        "parse_netstat_output",
        "find_port_owner",
        "build_firewall_rule_cmd",
    ]
    for action in required_actions:
        assert action in action_enum, f"Action '{action}' missing from schema enum"

    required_fields = params.get("required", [])
    assert "action" in required_fields


def test_unknown_action():
    """Verify that dispatching an unknown action returns ok: False."""
    if hasattr(mod, "execute"):
        res = mod.execute(action="unknown_action_foo")
    elif hasattr(mod, "run"):
        res = mod.run(action="unknown_action_foo")
    else:
        res = mod.main({"action": "unknown_action_foo"})

    assert isinstance(res, dict)
    assert res.get("ok") is False
    assert "error" in res or "message" in res or "reason" in res


def test_parse_netstat_output_all():
    """Test parsing raw netstat output with filter_port=0 (all entries)."""
    res = mod.parse_netstat_output(raw_text=SAMPLE_NETSTAT_OUTPUT, filter_port=0)
    
    assert isinstance(res, dict)
    assert res.get("ok") is True
    entries = res.get("entries") or res.get("data")
    assert isinstance(entries, list)
    assert len(entries) == 4

    # Validate parsed fields of first entry
    first = entries[0]
    assert first.get("protocol") == "TCP"
    assert first.get("port") == 80
    assert first.get("pid") == 1234
    assert first.get("state") == "LISTENING"


def test_parse_netstat_output_filtered():
    """Test parsing raw netstat output filtered by specific port."""
    res = mod.parse_netstat_output(raw_text=SAMPLE_NETSTAT_OUTPUT, filter_port=8080)
    
    assert res.get("ok") is True
    entries = res.get("entries") or res.get("data")
    assert len(entries) == 1
    assert entries[0]["port"] == 8080
    assert entries[0]["pid"] == 5678


def test_parse_netstat_output_empty_and_malformed():
    """Test parse_netstat_output handles empty strings or headers without crashing."""
    res_empty = mod.parse_netstat_output(raw_text="", filter_port=80)
    assert res_empty.get("ok") is True
    assert len(res_empty.get("entries", res_empty.get("data", []))) == 0

    res_header_only = mod.parse_netstat_output(
        raw_text="Active Connections\n\n  Proto  Local Address", filter_port=0
    )
    assert res_header_only.get("ok") is True
    assert len(res_header_only.get("entries", res_header_only.get("data", []))) == 0


def test_find_port_owner_success(monkeypatch):
    """Test find_port_owner when the target port exists."""
    def mock_run_cmd(cmd):
        assert cmd[0] == "netstat"
        return (0, SAMPLE_NETSTAT_OUTPUT, "")

    monkeypatch.setattr(mod, "_run_cmd", mock_run_cmd)

    res = mod.find_port_owner(port=443)
    assert isinstance(res, dict)
    assert res.get("ok") is True
    assert res.get("found") is True
    assert res.get("pid") == 9012
    assert res.get("protocol") == "TCP"


def test_find_port_owner_not_found(monkeypatch):
    """Test find_port_owner when the target port does not exist in netstat output."""
    def mock_run_cmd(cmd):
        return (0, SAMPLE_NETSTAT_OUTPUT, "")

    monkeypatch.setattr(mod, "_run_cmd", mock_run_cmd)

    res = mod.find_port_owner(port=9999)
    assert isinstance(res, dict)
    assert res.get("ok") is True
    assert res.get("found") is False
    assert res.get("pid") is None


def test_find_port_owner_cmd_failure(monkeypatch):
    """Test find_port_owner when _run_cmd fails with non-zero exit code."""
    def mock_run_cmd(cmd):
        return (1, "", "Access denied / netstat error")

    monkeypatch.setattr(mod, "_run_cmd", mock_run_cmd)

    res = mod.find_port_owner(port=80)
    assert isinstance(res, dict)
    assert res.get("ok") is False
    assert "error" in res or "message" in res


def test_build_firewall_rule_cmd_dry_run_allow():
    """Test building allow firewall command in dry_run mode (no command execution)."""
    called = False

    def mock_run_cmd(cmd):
        nonlocal called
        called = True
        return (0, "Ok.", "")

    # Attach mock to verify _run_cmd is NOT executed during dry_run
    mod._run_cmd = mock_run_cmd

    res = mod.build_firewall_rule_cmd(
        rule_name="Allow_Inbound_80",
        port=80,
        protocol="TCP",
        direction="in",
        mode="allow",
        dry_run=True,
    )

    assert called is False, "_run_cmd should not be called when dry_run=True"
    assert res.get("ok") is True
    assert res.get("dry_run") is True
    
    cmd = res.get("cmd")
    if isinstance(cmd, list):
        cmd_str = " ".join(cmd)
    else:
        cmd_str = str(cmd)

    assert "netsh" in cmd_str
    assert "advfirewall" in cmd_str
    assert "firewall" in cmd_str
    assert "Allow_Inbound_80" in cmd_str
    assert "80" in cmd_str
    assert "allow" in cmd_str.lower()


def test_build_firewall_rule_cmd_dry_run_delete():
    """Test building delete firewall command in dry_run mode."""
    res = mod.build_firewall_rule_cmd(
        rule_name="Block_Bad_Port",
        port=8080,
        mode="delete",
        dry_run=True,
    )

    assert res.get("ok") is True
    assert res.get("dry_run") is True

    cmd = res.get("cmd")
    cmd_str = " ".join(cmd) if isinstance(cmd, list) else str(cmd)
    
    assert "delete" in cmd_str.lower()
    assert "Block_Bad_Port" in cmd_str


def test_build_firewall_rule_cmd_execution(monkeypatch):
    """Test building and executing firewall command when dry_run=False."""
    executed_cmd = []

    def mock_run_cmd(cmd):
        nonlocal executed_cmd
        executed_cmd = cmd
        return (0, "Ok.", "")

    monkeypatch.setattr(mod, "_run_cmd", mock_run_cmd)

    res = mod.build_firewall_rule_cmd(
        rule_name="Block_Inbound_22",
        port=22,
        protocol="TCP",
        direction="in",
        mode="block",
        dry_run=False,
    )

    assert res.get("ok") is True
    assert res.get("dry_run") is False
    assert len(executed_cmd) > 0
    assert "netsh" in executed_cmd[0]


def test_build_firewall_rule_cmd_invalid_params():
    """Test build_firewall_rule_cmd handles invalid port numbers gracefully."""
    res = mod.build_firewall_rule_cmd(
        rule_name="Invalid_Port",
        port=70000,
        dry_run=True,
    )
    assert res.get("ok") is False
    assert "error" in res or "message" in res

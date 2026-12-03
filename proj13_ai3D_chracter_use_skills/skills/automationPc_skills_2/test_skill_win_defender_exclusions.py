import json
import skill_win_defender_exclusions as mod


def test_tool_schema_contract():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_defender_exclusions"
    params = schema["parameters"]
    assert params["type"] == "object"
    assert "action" in params["required"]
    enum = params["properties"]["action"]["enum"]
    for expected in (
        "parse_defender_status_json",
        "build_defender_scan_cmd",
        "build_exclusion_cmd",
    ):
        assert expected in enum


def test_unknown_action():
    res = mod.execute(action="non_existent_action")
    assert isinstance(res, dict)
    assert res.get("ok") is False


def test_parse_defender_status_json():
    payload = json.dumps(
        {
            "AntivirusEnabled": True,
            "RealTimeProtectionEnabled": True,
            "IoavProtectionEnabled": True,
            "BehaviorMonitorEnabled": True,
            "AntivirusSignatureAge": 1,
            "ExclusionPath": [r"C:\Dev\RustProjects", r"D:\Workspace"],
        }
    )
    res = mod.execute(action="parse_defender_status_json", raw_json=payload)
    assert res["ok"] is True
    assert res["real_time_protection_enabled"] is True
    assert res["healthy"] is True
    assert len(res["exclusions"]) == 2

    bad = mod.execute(action="parse_defender_status_json", raw_json="{broken")
    assert bad["ok"] is False


def test_build_defender_scan_cmd():
    res = mod.execute(
        action="build_defender_scan_cmd",
        target_path=r"C:\Dev\AutoEvolve_WinPC",
        scan_type="CustomScan",
        dry_run=True,
    )
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert "Start-MpScan" in res["ps_command"]
    assert r"C:\Dev\AutoEvolve_WinPC" in res["ps_command"]

    quick = mod.execute(action="build_defender_scan_cmd", scan_type="QuickScan")
    assert quick["ok"] is True
    assert "QuickScan" in quick["ps_command"]

    missing_target = mod.execute(action="build_defender_scan_cmd", scan_type="CustomScan", target_path="")
    assert missing_target["ok"] is False


def test_build_exclusion_cmd_and_blocklist():
    add_res = mod.execute(
        action="build_exclusion_cmd",
        op="add",
        path=r"C:\Dev\AutoEvolve_WinPC",
        dry_run=True,
    )
    assert add_res["ok"] is True
    assert "Add-MpPreference" in add_res["ps_command"]

    rem_res = mod.execute(
        action="build_exclusion_cmd",
        op="remove",
        path=r"C:\Dev\AutoEvolve_WinPC",
    )
    assert rem_res["ok"] is True
    assert "Remove-MpPreference" in rem_res["ps_command"]

    for blocked in (r"C:\\", "C:", r"C:\Windows", r"C:\Windows\System32"):
        bad = mod.execute(action="build_exclusion_cmd", op="add", path=blocked)
        assert bad["ok"] is False

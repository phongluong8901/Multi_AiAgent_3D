import json
import pytest
import skill_win_powershell_pipeline_pro as mod


def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_powershell_pipeline_pro"
    params = schema["parameters"]
    assert params["type"] == "object"
    assert "action" in params["required"]
    assert set(params["properties"]["action"]["enum"]) == {
        "build_ps_json_cmd",
        "build_cim_query_cmd",
        "parse_ps_json_output",
    }


def test_unknown_action():
    res = mod.run_skill(action="invalid_action")
    assert res["ok"] is False


def test_build_ps_json_cmd():
    # Test valid expression and depth
    res = mod.run_skill(
        action="build_ps_json_cmd", ps_expr="Get-Process", depth=2
    )
    assert res["ok"] is True
    assert "ConvertTo-Json" in res["command"]
    assert "-Depth 2" in res["command"]

    # Test empty expression error
    res_err = mod.run_skill(action="build_ps_json_cmd", ps_expr="   ")
    assert res_err["ok"] is False


def test_build_cim_query_cmd():
    # Test valid CIM query building with properties and filter
    res = mod.run_skill(
        action="build_cim_query_cmd",
        class_name="Win32_OperatingSystem",
        properties=["Caption", "Version"],
        filter_expr="Primary=True",
    )
    assert res["ok"] is True
    assert "Get-CimInstance" in res["command"]
    assert "Win32_OperatingSystem" in res["command"]
    assert "ConvertTo-Json" in res["command"]

    # Test invalid class_name injection attempt
    res_bad = mod.run_skill(
        action="build_cim_query_cmd",
        class_name="Win32_OS; Remove-Item C:\\Windows",
    )
    assert res_bad["ok"] is False


def test_parse_ps_json_output():
    # Test valid JSON list
    list_json = json.dumps([{"Name": "proc1"}, {"Name": "proc2"}])
    res1 = mod.run_skill(action="parse_ps_json_output", raw_stdout=list_json)
    assert res1["ok"] is True
    assert len(res1["data"]) == 2

    # Test valid JSON single object (should normalize to list)
    single_json = json.dumps({"Name": "proc1"})
    res2 = mod.run_skill(action="parse_ps_json_output", raw_stdout=single_json)
    assert res2["ok"] is True
    assert isinstance(res2["data"], list)
    assert res2["data"][0]["Name"] == "proc1"

    # Test invalid JSON payload
    res_err = mod.run_skill(
        action="parse_ps_json_output", raw_stdout="not json"
    )
    assert res_err["ok"] is False

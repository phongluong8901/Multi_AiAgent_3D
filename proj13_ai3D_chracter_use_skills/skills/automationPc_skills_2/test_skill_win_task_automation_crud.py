import json
import pytest
import skill_win_task_automation_crud as mod

def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_task_automation_crud"
    params = schema["parameters"]
    assert params["type"] == "object"
    assert "action" in params["required"]
    actions = params["properties"]["action"]["enum"]
    for act in ["create", "delete", "enable", "disable", "run", "query"]:
        assert act in actions

def test_unknown_action():
    res = mod.build_schtasks_crud_cmd(op="unknown", task_name="TestTask", dry_run=True)
    assert res["ok"] is False
    assert "error" in res

@pytest.mark.parametrize("op,schedule,start_time", [
    ("create", "DAILY", "08:00"),
    ("create", "HOURLY", "00:30"),
    ("create", "ONLOGON", ""),
    ("delete", "", ""),
    ("enable", "", ""),
    ("disable", "", ""),
    ("run", "", ""),
    ("query", "", "")
])
def test_crud_actions(op, schedule, start_time):
    task_run = r"C:\Windows\System32\notepad.exe" if op == "create" else ""
    res = mod.build_schtasks_crud_cmd(
        op=op,
        task_name=r"MyTestTask",
        task_run=task_run,
        schedule=schedule,
        start_time=start_time,
        dry_run=True
    )
    assert res["ok"] is True
    assert "cmd" in res
    assert isinstance(res["cmd"], list)

def test_parse_schtasks_csv():
    sample_csv = (
        r'"TaskName","Next Run Time","Status"' + "\r\n"
        r'"\MyTestTask","N/A","Ready"' + "\r\n"
    )
    tasks = mod.parse_schtasks_csv(sample_csv)
    assert isinstance(tasks, list)
    assert len(tasks) == 1
    assert tasks[0]["TaskName"] == r"\MyTestTask"
    assert tasks[0]["Status"] == "Ready"

def test_parse_schtasks_csv_empty():
    assert mod.parse_schtasks_csv("") == []

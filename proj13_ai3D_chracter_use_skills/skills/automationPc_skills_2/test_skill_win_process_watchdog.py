import pytest
import skill_win_process_watchdog as mod


def test_tool_schema_compliance():
    """Verify TOOL_SCHEMA adheres strictly to OpenAI/Gemini JSON Schema specifications and contains required keywords."""
    schema = getattr(mod, "TOOL_SCHEMA", None)
    assert schema is not None, "TOOL_SCHEMA must be defined in the module"

    # Name check
    assert schema.get("name") == "skill_win_process_watchdog"

    # Risk level check
    assert getattr(mod, "RISK_LEVEL", None) == "confirm" or schema.get("risk_level") == "confirm"

    # Description and Vietnamese keywords check
    description = schema.get("description", "")
    assert isinstance(description, str) and len(description) > 0

    required_keywords = [
        "giám sát",
        "tiến trình",
        "Windows",
        "watchdog",
        "phát hiện",
        "crash",
        "vượt ngưỡng",
        "CPU",
        "RAM",
        "tự khởi động lại",
    ]
    for kw in required_keywords:
        assert kw in description, f"Description missing Vietnamese keyword: {kw}"

    # Parameters structure check
    params = schema.get("parameters", {})
    assert params.get("type") == "object"
    assert "properties" in params
    assert "action" in params["properties"]

    action_prop = params["properties"]["action"]
    assert "enum" in action_prop

    required_actions = ["parse_tasklist_csv", "evaluate_watchdog_rules", "build_restart_plan"]
    for action in required_actions:
        assert action in action_prop["enum"], f"Action enum missing required action: {action}"

    assert "action" in params.get("required", [])


def test_unknown_action():
    """Verify calling an unknown action returns an error result with ok=False."""
    if hasattr(mod, "execute"):
        res = mod.execute(action="non_existent_action")
    else:
        res = mod.run(action="non_existent_action")

    assert isinstance(res, dict)
    assert res.get("ok") is False
    assert "error" in res or "message" in res or "reason" in res


def test_parse_tasklist_csv_happy_path():
    """Test parsing standard tasklist /FO CSV formatted string."""
    raw_csv = (
        '"Image Name","PID","Session Name","Session#","Mem Usage"\n'
        '"chrome.exe","1234","Console","1","150,000 K"\n'
        '"notepad.exe","5678","Console","1","12,345 K"\n'
    )

    if hasattr(mod, "execute"):
        res = mod.execute(action="parse_tasklist_csv", raw_csv=raw_csv)
    else:
        res = mod.parse_tasklist_csv(raw_csv=raw_csv)

    if isinstance(res, dict):
        assert res.get("ok") is True
        processes = res.get("processes", res.get("data", []))
    else:
        processes = res

    assert isinstance(processes, list)
    assert len(processes) == 2

    proc1 = processes[0]
    assert proc1.get("name") == "chrome.exe" or proc1.get("Image Name") == "chrome.exe"
    assert str(proc1.get("pid", proc1.get("PID", ""))) in ["1234", 1234]

    proc2 = processes[1]
    assert proc2.get("name") == "notepad.exe" or proc2.get("Image Name") == "notepad.exe"
    assert str(proc2.get("pid", proc2.get("PID", ""))) in ["5678", 5678]


def test_parse_tasklist_csv_edge_cases():
    """Test parsing empty, header-only, or malformed tasklist CSV inputs."""
    # Empty string
    if hasattr(mod, "execute"):
        res_empty = mod.execute(action="parse_tasklist_csv", raw_csv="")
    else:
        res_empty = mod.parse_tasklist_csv(raw_csv="")

    if isinstance(res_empty, dict):
        procs_empty = res_empty.get("processes", res_empty.get("data", []))
    else:
        procs_empty = res_empty
    assert isinstance(procs_empty, list)
    assert len(procs_empty) == 0

    # Header only
    header_only = '"Image Name","PID","Session Name","Session#","Mem Usage"\n'
    if hasattr(mod, "execute"):
        res_header = mod.execute(action="parse_tasklist_csv", raw_csv=header_only)
    else:
        res_header = mod.parse_tasklist_csv(raw_csv=header_only)

    if isinstance(res_header, dict):
        procs_header = res_header.get("processes", res_header.get("data", []))
    else:
        procs_header = res_header
    assert isinstance(procs_header, list)
    assert len(procs_header) == 0


def test_evaluate_watchdog_rules_happy_path():
    """Test evaluating threshold rules for high CPU/RAM and process crash/liveness."""
    processes = [
        {"name": "worker.exe", "pid": 101, "cpu_percent": 95.0, "mem_kb": 300000},
        {"name": "web.exe", "pid": 102, "cpu_percent": 10.0, "mem_kb": 50000},
    ]
    rules = [
        {"process_name": "worker.exe", "max_cpu_percent": 80.0, "max_mem_kb": 500000, "restart_on_crash": True},
        {"process_name": "web.exe", "max_cpu_percent": 80.0, "max_mem_kb": 100000, "restart_on_crash": True},
        {"process_name": "database.exe", "max_cpu_percent": 50.0, "max_mem_kb": 100000, "restart_on_crash": True},
    ]

    if hasattr(mod, "execute"):
        res = mod.execute(action="evaluate_watchdog_rules", processes=processes, rules=rules)
    else:
        res = mod.evaluate_watchdog_rules(processes=processes, rules=rules)

    assert isinstance(res, dict)
    assert res.get("ok") is True

    alerts = res.get("alerts", res.get("evaluations", res.get("violations", [])))
    assert isinstance(alerts, list)

    # worker.exe violates CPU threshold
    # database.exe is missing (crashed)
    names_alerted = [a.get("process_name", a.get("name")) for a in alerts if isinstance(a, dict)]
    assert "worker.exe" in names_alerted or any("worker.exe" in str(a) for a in alerts)
    assert "database.exe" in names_alerted or any("database.exe" in str(a) for a in alerts)


def test_evaluate_watchdog_rules_empty():
    """Test evaluation with empty process lists or rules."""
    if hasattr(mod, "execute"):
        res = mod.execute(action="evaluate_watchdog_rules", processes=[], rules=[])
    else:
        res = mod.evaluate_watchdog_rules(processes=[], rules=[])

    assert isinstance(res, dict)
    assert res.get("ok") is True


def test_build_restart_plan_dry_run_default(monkeypatch):
    """Test building a restart plan with dry_run defaulting to True."""
    # Ensure no OS processes are actually invoked
    def raise_on_exec(*args, **kwargs):
        raise RuntimeError("Real OS command execution is strictly forbidden in tests")

    monkeypatch.setattr("subprocess.run", raise_on_exec, raising=False)
    monkeypatch.setattr("subprocess.Popen", raise_on_exec, raising=False)
    monkeypatch.setattr("os.system", raise_on_exec, raising=False)

    process_name = "app.exe"
    start_cmd = "C:\\Apps\\app.exe --service"

    if hasattr(mod, "execute"):
        res = mod.execute(action="build_restart_plan", process_name=process_name, start_cmd=start_cmd)
    else:
        res = mod.build_restart_plan(process_name=process_name, start_cmd=start_cmd)

    assert isinstance(res, dict)
    assert res.get("ok") is True

    plan = res.get("plan", res)
    assert plan.get("dry_run", True) is True
    assert plan.get("process_name") == process_name

    kill_cmd = plan.get("kill_cmd", plan.get("stop_cmd", ""))
    assert "taskkill" in kill_cmd.lower() or "app.exe" in kill_cmd
    assert start_cmd in plan.get("start_cmd", "")


def test_build_restart_plan_explicit_dry_run_false(monkeypatch):
    """Test building a restart plan with dry_run explicitly set to False without executing real commands."""
    def raise_on_exec(*args, **kwargs):
        raise RuntimeError("Real OS command execution is strictly forbidden in tests")

    monkeypatch.setattr("subprocess.run", raise_on_exec, raising=False)
    monkeypatch.setattr("subprocess.Popen", raise_on_exec, raising=False)
    monkeypatch.setattr("os.system", raise_on_exec, raising=False)

    process_name = "service.exe"
    start_cmd = "net start my_service"

    if hasattr(mod, "execute"):
        res = mod.execute(
            action="build_restart_plan",
            process_name=process_name,
            start_cmd=start_cmd,
            dry_run=False,
        )
    else:
        res = mod.build_restart_plan(
            process_name=process_name,
            start_cmd=start_cmd,
            dry_run=False,
        )

    assert isinstance(res, dict)
    assert res.get("ok") is True

    plan = res.get("plan", res)
    assert plan.get("dry_run") is False
    assert plan.get("process_name") == process_name

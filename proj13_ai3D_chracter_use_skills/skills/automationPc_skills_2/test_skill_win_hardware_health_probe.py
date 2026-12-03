import pytest
import skill_win_hardware_health_probe as mod


def test_tool_schema_structure_and_keywords():
    """Verify TOOL_SCHEMA strictly complies with JSON Schema standards and includes required keywords."""
    schema = getattr(mod, "TOOL_SCHEMA", None)
    assert schema is not None, "mod.TOOL_SCHEMA must be defined"
    assert schema.get("name") == "skill_win_hardware_health_probe"

    # Description and Vietnamese keywords check
    description = schema.get("description", "")
    assert isinstance(description, str) and len(description) > 0

    required_keywords = [
        "giám sát phần cứng Windows",
        "sức khỏe ổ cứng",
        "SMART",
        "pin laptop",
        "GPU",
        "nvidia-smi",
        "nhiệt độ",
        "uptime",
    ]
    for kw in required_keywords:
        assert (
            kw.lower() in description.lower()
        ), f"Missing required keyword '{kw}' in TOOL_SCHEMA description"

    # Parameters schema checks
    params = schema.get("parameters", {})
    assert params.get("type") == "object"
    assert "properties" in params
    assert "action" in params["properties"]
    assert "required" in params
    assert "action" in params["required"]

    # Action enum verification
    actions_enum = params["properties"]["action"].get("enum", [])
    expected_actions = [
        "parse_nvidia_smi_csv",
        "parse_disk_health_json",
        "summarize_hardware_health",
    ]
    for action in expected_actions:
        assert action in actions_enum, f"Action '{action}' missing from action enum"


def test_unknown_action_returns_error():
    """Verify executing an unknown action returns ok=False response."""
    if hasattr(mod, "execute"):
        res = mod.execute(action="non_existent_action", raw_csv="")
        assert res.get("ok") is False
        assert "error" in res or "message" in res or "reason" in res
    elif hasattr(mod, "run"):
        res = mod.run(action="non_existent_action")
        assert res.get("ok") is False


def test_parse_nvidia_smi_csv_happy_path():
    """Test parsing standard nvidia-smi CSV output."""
    sample_csv = (
        "index, name, temperature.gpu, utilization.gpu [%], memory.used [MiB], memory.total [MiB]\n"
        "0, NVIDIA GeForce RTX 3080, 65, 45 %, 4200 MiB, 10240 MiB\n"
        "1, NVIDIA GeForce GTX 1060, 52, 10 %, 500 MiB, 6144 MiB\n"
    )

    # Call direct function if present, or fallback via module dispatcher
    if hasattr(mod, "parse_nvidia_smi_csv"):
        res = mod.parse_nvidia_smi_csv(raw_csv=sample_csv)
    else:
        res = mod.execute(action="parse_nvidia_smi_csv", raw_csv=sample_csv)

    gpus = res.get("gpus", res.get("data", res)) if isinstance(res, dict) else res
    assert res.get("ok", True) is not False
    assert isinstance(gpus, list)
    assert len(gpus) == 2
    assert "3080" in str(gpus[0])
    assert "1060" in str(gpus[1])


def test_parse_nvidia_smi_csv_empty_and_malformed():
    """Test parse_nvidia_smi_csv with empty or malformed CSV string."""
    empty_csv = ""
    if hasattr(mod, "parse_nvidia_smi_csv"):
        res_empty = mod.parse_nvidia_smi_csv(raw_csv=empty_csv)
    else:
        res_empty = mod.execute(action="parse_nvidia_smi_csv", raw_csv=empty_csv)

    assert isinstance(res_empty, (dict, list))
    if isinstance(res_empty, dict):
        gpus = res_empty.get("gpus", [])
        assert len(gpus) == 0 or res_empty.get("ok") is True

    malformed_csv = "not,a,valid,nvidia,smi,csv,format\nrandom_text"
    if hasattr(mod, "parse_nvidia_smi_csv"):
        res_malformed = mod.parse_nvidia_smi_csv(raw_csv=malformed_csv)
    else:
        res_malformed = mod.execute(
            action="parse_nvidia_smi_csv", raw_csv=malformed_csv
        )

    assert isinstance(res_malformed, (dict, list))


def test_parse_disk_health_json_happy_path():
    """Test parsing valid PowerShell / smartctl disk health JSON."""
    sample_json = """
    [
        {
            "DeviceId": "0",
            "Model": "Samsung SSD 970 EVO 1TB",
            "HealthStatus": "Healthy",
            "SmartStatus": "OK",
            "FreeSpaceGB": 350.5,
            "TotalSizeGB": 1000.0
        },
        {
            "DeviceId": "1",
            "Model": "WDC WD20EZAZ 2TB",
            "HealthStatus": "Healthy",
            "SmartStatus": "OK",
            "FreeSpaceGB": 120.0,
            "TotalSizeGB": 2000.0
        }
    ]
    """
    if hasattr(mod, "parse_disk_health_json"):
        res = mod.parse_disk_health_json(raw_json=sample_json)
    else:
        res = mod.execute(action="parse_disk_health_json", raw_json=sample_json)

    assert res.get("ok", True) is not False
    disks = res.get("disks", res.get("data", res)) if isinstance(res, dict) else res
    assert isinstance(disks, list)
    assert len(disks) == 2
    assert disks[0].get("Model", disks[0].get("model", "")) == "Samsung SSD 970 EVO 1TB"


def test_parse_disk_health_json_invalid_json():
    """Test parse_disk_health_json with invalid JSON string."""
    invalid_json = "{ invalid_json: true, "
    if hasattr(mod, "parse_disk_health_json"):
        res = mod.parse_disk_health_json(raw_json=invalid_json)
    else:
        res = mod.execute(action="parse_disk_health_json", raw_json=invalid_json)

    assert isinstance(res, dict)
    assert res.get("ok") is False or "error" in res or res.get("disks") == []


def test_summarize_hardware_health_normal():
    """Test hardware summary with healthy metrics (no warnings)."""
    gpu_data = [
        {"index": "0", "name": "NVIDIA RTX 3080", "temperature": 55, "utilization": 30}
    ]
    disk_data = [
        {"model": "NVMe SSD", "health_status": "Healthy", "free_space_gb": 250}
    ]
    battery_pct = 85

    if hasattr(mod, "summarize_hardware_health"):
        res = mod.summarize_hardware_health(
            gpu=gpu_data, disks=disk_data, battery_pct=battery_pct
        )
    else:
        res = mod.execute(
            action="summarize_hardware_health",
            gpu=gpu_data,
            disks=disk_data,
            battery_pct=battery_pct,
        )

    assert res.get("ok", True) is not False
    summary = res.get("summary", res)
    warnings = summary.get("warnings", res.get("warnings", []))
    assert isinstance(warnings, list)
    assert len(warnings) == 0 or all(
        "critical" not in str(w).lower() for w in warnings
    )


def test_summarize_hardware_health_warning_flags():
    """Test hardware summary triggers warning flags for high temp, poor disk health, low battery."""
    gpu_data = [
        {"index": "0", "name": "NVIDIA RTX 3080", "temperature": 88, "utilization": 99}
    ]
    disk_data = [
        {"model": "Old HDD", "health_status": "Unhealthy", "free_space_gb": 2.0}
    ]
    battery_pct = 12

    if hasattr(mod, "summarize_hardware_health"):
        res = mod.summarize_hardware_health(
            gpu=gpu_data, disks=disk_data, battery_pct=battery_pct
        )
    else:
        res = mod.execute(
            action="summarize_hardware_health",
            gpu=gpu_data,
            disks=disk_data,
            battery_pct=battery_pct,
        )

    assert res.get("ok", True) is not False
    summary = res.get("summary", res)
    warnings = summary.get("warnings", res.get("warnings", []))
    assert isinstance(warnings, list)
    assert len(warnings) > 0, "Warnings should be generated for abnormal hardware stats"


def test_summarize_hardware_health_defaults():
    """Test summarize_hardware_health with default arguments."""
    if hasattr(mod, "summarize_hardware_health"):
        res = mod.summarize_hardware_health()
    else:
        res = mod.execute(action="summarize_hardware_health")

    assert isinstance(res, dict)
    assert res.get("ok", True) is not False

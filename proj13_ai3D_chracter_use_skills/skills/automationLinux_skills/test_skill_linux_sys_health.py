import pytest
from pathlib import Path
import skill_linux_sys_health

def test_execute_unknown_action():
    res = skill_linux_sys_health.execute(action="unknown_action")
    assert res["ok"] is False
    assert "Unknown action" in res["error"]

def test_get_cpu_ram_summary_dry_run():
    res = skill_linux_sys_health.execute(action="get_cpu_ram_summary", dry_run=True)
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert res["data"] == {}

def test_get_cpu_ram_summary_live(tmp_path):
    proc_dir = tmp_path / "proc"
    proc_dir.mkdir()
    
    meminfo_file = proc_dir / "meminfo"
    meminfo_file.write_text(
        "MemTotal:       8000000 kB\n"
        "MemFree:        2000000 kB\n"
        "MemAvailable:   4000000 kB\n"
    )
    
    loadavg_file = proc_dir / "loadavg"
    loadavg_file.write_text("0.15 0.10 0.05 2/120 12345\n")
    
    res = skill_linux_sys_health.execute(
        action="get_cpu_ram_summary",
        proc_dir=str(proc_dir),
        dry_run=False
    )
    assert res["ok"] is True
    assert res["data"]["total_memory"] == 8000000 * 1024
    assert res["data"]["free_memory"] == 2000000 * 1024
    assert res["data"]["available_memory"] == 4000000 * 1024
    assert res["data"]["load_average"]["1min"] == 0.15
    assert res["data"]["load_average"]["5min"] == 0.10
    assert res["data"]["load_average"]["15min"] == 0.05
    assert res["data"]["load_average"]["running_processes"] == 2
    assert res["data"]["load_average"]["total_processes"] == 120
    assert res["data"]["load_average"]["last_pid"] == 12345

def test_get_cpu_ram_summary_error(tmp_path):
    # Point to a non-existent proc_dir to trigger exception
    res = skill_linux_sys_health.execute(
        action="get_cpu_ram_summary",
        proc_dir=str(tmp_path / "nonexistent"),
        dry_run=False
    )
    assert res["ok"] is False
    assert "error" in res

def test_get_disk_usage_dry_run():
    res = skill_linux_sys_health.execute(action="get_disk_usage", dry_run=True)
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert res["data"] == {}

def test_get_disk_usage_live(tmp_path):
    res = skill_linux_sys_health.execute(
        action="get_disk_usage",
        paths=[str(tmp_path)],
        dry_run=False
    )
    assert res["ok"] is True
    assert str(tmp_path) in res["data"]
    assert "total" in res["data"][str(tmp_path)]
    assert "used" in res["data"][str(tmp_path)]
    assert "free" in res["data"][str(tmp_path)]

def test_get_disk_usage_error():
    res = skill_linux_sys_health.execute(
        action="get_disk_usage",
        paths=["/nonexistent_path_abc_123"],
        dry_run=False
    )
    assert res["ok"] is False
    assert "error" in res

def test_parse_uptime_load_dry_run():
    res = skill_linux_sys_health.execute(action="parse_uptime_load", dry_run=True)
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert res["data"] == {}

def test_parse_uptime_load_live_matched():
    raw = " 12:34:56 up 5 days,  3:20,  2 users,  load average: 0.00, 0.01, 0.05"
    res = skill_linux_sys_health.execute(
        action="parse_uptime_load",
        raw_uptime=raw,
        dry_run=False
    )
    assert res["ok"] is True
    # 5 days * 86400 + 3 hours * 3600 + 20 minutes * 60
    expected_seconds = (5 * 86400) + (3 * 3600) + (20 * 60)
    assert res["data"]["uptime_seconds"] == expected_seconds

def test_parse_uptime_load_live_unmatched():
    raw = "some weird uptime format"
    res = skill_linux_sys_health.execute(
        action="parse_uptime_load",
        raw_uptime=raw,
        dry_run=False
    )
    assert res["ok"] is True
    assert res["data"]["uptime_seconds"] == 0

def test_get_system_info_dry_run():
    res = skill_linux_sys_health.execute(action="get_system_info", dry_run=True)
    assert res["ok"] is True
    assert res["dry_run"] is True
    assert res["data"] == {}

def test_get_system_info_live(monkeypatch, tmp_path):
    os_release = tmp_path / "os-release"
    os_release.write_text('NAME="Ubuntu"\nPRETTY_NAME="Ubuntu 22.04 LTS"\n')
    
    monkeypatch.setattr(skill_linux_sys_health, "Path", lambda p: os_release if str(p) == "/etc/os-release" else Path(p))
    
    res = skill_linux_sys_health.execute(action="get_system_info", dry_run=False)
    assert res["ok"] is True
    assert res["data"]["os_release"]["NAME"] == "Ubuntu"
    assert res["data"]["os_release"]["PRETTY_NAME"] == "Ubuntu 22.04 LTS"
    assert res["data"]["distribution"] == "Ubuntu 22.04 LTS"
    assert "uname" in res["data"]
import pytest

import skill_win_acl_symlink_ops as mod


def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_acl_symlink_ops"
    params = schema["parameters"]
    assert params["type"] == "object"
    action_prop = params["properties"]["action"]
    assert set(action_prop["enum"]) == {
        "build_icacls_cmd",
        "build_attrib_cmd",
        "build_mklink_cmd",
    }
    assert "action" in params["required"]


def test_unknown_action():
    res = mod.run_skill(action="invalid_action", target_path=r"C:\test")
    assert res["ok"] is False
    assert "Unknown action" in res["error"]


def test_build_icacls_cmd(monkeypatch, tmp_path):
    called = []
    monkeypatch.setattr(mod, "_run_cmd", lambda cmd: (0, "".join(cmd), ""))

    # Happy path
    target = str(tmp_path / r"folder")
    res = mod.run_skill(
        action="build_icacls_cmd",
        target_path=target,
        principal="Everyone",
        permission="F",
        mode="grant",
        dry_run=False,
    )
    assert res["ok"] is True
    assert "icacls" in res["output"]


def test_build_attrib_cmd(monkeypatch, tmp_path):
    monkeypatch.setattr(mod, "_run_cmd", lambda cmd: (0, " ".join(cmd), ""))

    target = str(tmp_path / r"file.txt")
    res = mod.run_skill(
        action="build_attrib_cmd",
        target_path=target,
        hidden=True,
        readonly=False,
        dry_run=False,
    )
    assert res["ok"] is True
    assert "+H" in res["output"]
    assert "-R" in res["output"]


def test_build_mklink_cmd(monkeypatch, tmp_path):
    monkeypatch.setattr(mod, "_run_cmd", lambda cmd: (0, " ".join(cmd), ""))

    link = str(tmp_path / r"link_dir")
    target = str(tmp_path / r"real_dir")
    res = mod.run_skill(
        action="build_mklink_cmd",
        link_path=link,
        target_path=target,
        link_type="junction",
        dry_run=False,
    )
    assert res["ok"] is True
    assert "mklink" in res["output"]
    assert "/J" in res["output"]


def test_dry_run_default(monkeypatch):
    called = False

    def mock_run(cmd):
        nonlocal called
        called = True
        return 0, "", ""

    monkeypatch.setattr(mod, "_run_cmd", mock_run)

    res = mod.run_skill(
        action="build_icacls_cmd",
        target_path=r"C:\Windows",
        principal="Users",
        dry_run=True,
    )
    assert res["ok"] is True
    assert called is False
    assert res["dry_run"] is True

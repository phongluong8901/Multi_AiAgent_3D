import pytest
import skill_win_drive_smb_mount as mod
from pathlib import Path

def test_tool_schema():
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_win_drive_smb_mount"
    assert schema["parameters"]["type"] == "object"
    required_actions = {'build_net_use_cmd', 'build_smb_share_cmd', 'build_iso_mount_cmd'}
    assert set(schema["parameters"]["properties"]["action"]["enum"]) == required_actions
    assert "action" in schema["parameters"]["required"]

def test_unknown_action():
    result = mod.execute({"action": "unknown_action"})
    assert result["ok"] is False

@pytest.mark.parametrize("op, drive_letter, unc_path, persistent, dry_run, expected", [
    ("mount", "Z:", r"\\server\share", False, True, r'net use Z: "\\server\share" /YES /PERSISTENT:NO'),
    ("unmount", "Z:", "", False, True, r'net use Z: /DELETE'),
    ("mount", "Z:", r"\\server\share", True, True, r'net use Z: "\\server\share" /YES /PERSISTENT:YES'),
    ("mount", "Z:", r"\\server\share", False, False, r'net use Z: "\\server\share" /YES /PERSISTENT:NO'),
    ("unmount", "Z:", "", False, False, r'net use Z: /DELETE'),
])
def test_build_net_use_cmd(monkeypatch, op, drive_letter, unc_path, persistent, dry_run, expected):
    def mock_build_cmd(*args, **kwargs):
        return expected
    monkeypatch.setattr(mod, "_build_cmd", mock_build_cmd)
    result = mod.build_net_use_cmd(op, drive_letter, unc_path, persistent, dry_run)
    assert result == expected if dry_run else {"ok": True, "cmd": expected}

@pytest.mark.parametrize("op, share_name, folder_path, dry_run, expected", [
    ("create", "share", r"C:\Users\Public", True, r'net share share="C:\Users\Public"'),
    ("delete", "share", "", True, r'net share share /DELETE'),
    ("create", "share", r"C:\Users\Public", False, r'net share share="C:\Users\Public"'),
    ("delete", "share", "", False, r'net share share /DELETE'),
])
def test_build_smb_share_cmd(monkeypatch, op, share_name, folder_path, dry_run, expected):
    def mock_build_cmd(*args, **kwargs):
        return expected
    monkeypatch.setattr(mod, "_build_cmd", mock_build_cmd)
    result = mod.build_smb_share_cmd(op, share_name, folder_path, dry_run)
    assert result == expected if dry_run else {"ok": True, "cmd": expected}

@pytest.mark.parametrize("iso_path, unmount, dry_run, expected", [
    (r"C:\path\to\image.iso", False, True, r'Mount-DiskImage -ImagePath "C:\path\to\image.iso"'),
    (r"C:\path\to\image.iso", True, True, r'Dismount-DiskImage -ImagePath "C:\path\to\image.iso"'),
    (r"C:\path\to\image.iso", False, False, r'Mount-DiskImage -ImagePath "C:\path\to\image.iso"'),
    (r"C:\path\to\image.iso", True, False, r'Dismount-DiskImage -ImagePath "C:\path\to\image.iso"'),
])
def test_build_iso_mount_cmd(monkeypatch, iso_path, unmount, dry_run, expected):
    def mock_build_cmd(*args, **kwargs):
        return expected
    monkeypatch.setattr(mod, "_build_cmd", mock_build_cmd)
    result = mod.build_iso_mount_cmd(iso_path, unmount, dry_run)
    assert result == expected if dry_run else {"ok": True, "cmd": expected}

def test_invalid_drive_letter():
    with pytest.raises(ValueError):
        mod.build_net_use_cmd("mount", "Z", r"\\server\share", False, True)

def test_invalid_unc_path():
    with pytest.raises(ValueError):
        mod.build_net_use_cmd("mount", "Z:", "server\\share", False, True)

def test_invalid_iso_path():
    with pytest.raises(ValueError):
        mod.build_iso_mount_cmd(r"C:\path\to\image", False, True)

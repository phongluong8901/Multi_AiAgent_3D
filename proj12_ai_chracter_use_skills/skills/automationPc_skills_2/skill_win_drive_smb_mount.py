import os
import re

TOOL_SCHEMA = {
    "name": "skill_win_drive_smb_mount",
    "description": "Gắn gỡ ổ đĩa mạng LAN SMB net use tạo xóa thư mục chia sẻ net share mount unmount file ISO Windows",
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "build_net_use_cmd",
                    "build_smb_share_cmd",
                    "build_iso_mount_cmd"
                ]
            },
            "iso_path": {
                "type": "string"
            },
            "unmount": {
                "type": "boolean"
            },
            "dry_run": {
                "type": "boolean"
            },
            "op": {
                "type": "string"
            },
            "drive_letter": {
                "type": "string"
            },
            "unc_path": {
                "type": "string"
            },
            "persistent": {
                "type": "boolean"
            },
            "share_name": {
                "type": "string"
            },
            "folder_path": {
                "type": "string"
            }
        },
        "required": [
            "action"
        ]
    }
}

def execute(action=None, **kwargs) -> dict:
    if isinstance(action, dict):
        kwargs.update(action)
        action = kwargs.pop("action", None)
    
    action_map = {
        "build_net_use_cmd": build_net_use_cmd,
        "build_smb_share_cmd": build_smb_share_cmd,
        "build_iso_mount_cmd": build_iso_mount_cmd
    }
    action_func = action_map.get(action)
    if action_func:
        return action_func(**kwargs)
    return {"ok": False}

def build_net_use_cmd(op: str, drive_letter: str, unc_path: str, persistent: bool, dry_run: bool) -> dict:
    if not re.match(r'^[A-Z]:$', drive_letter):
        raise ValueError("Invalid drive letter")
    if op == "unmount":
        cmd = f'net use {drive_letter} /DELETE'
    else:
        if not unc_path.startswith("\\\\"):
            raise ValueError("Invalid UNC path")
        template = 'net use {drive_letter} "{unc_path}" /YES /PERSISTENT:{persistent}'
        cmd = template.format(drive_letter=drive_letter, unc_path=unc_path, persistent="YES" if persistent else "NO")
    
    cmd = _build_cmd(cmd) or cmd
    if dry_run:
        return cmd
    return {"ok": True, "cmd": cmd}

def build_smb_share_cmd(op: str, share_name: str, folder_path: str, dry_run: bool) -> dict:
    if op == "create":
        template = 'net share {share_name}="{folder_path}"'
        cmd = template.format(share_name=share_name, folder_path=folder_path)
    elif op == "delete":
        cmd = f'net share {share_name} /DELETE'
    else:
        return {"ok": False}
    
    cmd = _build_cmd(cmd) or cmd
    if dry_run:
        return cmd
    return {"ok": True, "cmd": cmd}

def build_iso_mount_cmd(iso_path: str, unmount: bool, dry_run: bool) -> dict:
    if not iso_path.endswith(".iso"):
        raise ValueError("Invalid ISO path")
    if unmount:
        cmd = f'Dismount-DiskImage -ImagePath "{iso_path}"'
    else:
        cmd = f'Mount-DiskImage -ImagePath "{iso_path}"'
    
    cmd = _build_cmd(cmd) or cmd
    if dry_run:
        return cmd
    return {"ok": True, "cmd": cmd}

def _build_cmd(*args, **kwargs):
    # Placeholder for actual command execution logic
    pass

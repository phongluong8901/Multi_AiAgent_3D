import json
import re
from typing import Any

TOOL_SCHEMA = {
    "name": "skill_win_defender_exclusions",
    "description": (
        "Manage Windows Defender status and exclusions safely: kiểm tra trạng thái Windows Defender, "
        "quét virus nhanh thư mục, thêm xóa đường dẫn loại trừ exclusion cho tool dev. "
        "Supports dry_run=True default and blocks dangerous root/system paths."
    ),
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "parse_defender_status_json",
                    "build_defender_scan_cmd",
                    "build_exclusion_cmd",
                ],
                "description": "Action to execute.",
            },
            "raw_json": {
                "type": "string",
                "description": "JSON output from Get-MpComputerStatus | ConvertTo-Json.",
            },
            "target_path": {
                "type": "string",
                "description": "Target file or folder path to scan.",
            },
            "scan_type": {
                "type": "string",
                "description": "Scan mode: QuickScan, FullScan, or CustomScan.",
            },
            "op": {
                "type": "string",
                "description": "Operation for exclusion: add or remove.",
            },
            "path": {
                "type": "string",
                "description": "Folder path to add or remove from Defender exclusions.",
            },
            "dry_run": {
                "type": "boolean",
                "description": "If True, return planned command without executing.",
            },
        },
        "required": ["action"],
    },
}

_BLOCKED_PATHS = {
    "c:",
    "c:\\",
    "c:/",
    "c:\\windows",
    "c:/windows",
    "c:\\windows\\system32",
    "c:\\program files",
    "c:\\program files (x86)",
    "/",
    "/*",
}


def _normalize_win_path(p: str) -> str:
    cleaned = (p or "").strip().strip('"').strip("'")
    cleaned = re.sub(r"/+", r"\\", cleaned)
    cleaned = re.sub(r"\\{2,}", r"\\", cleaned)
    if len(cleaned) > 3 and cleaned.endswith("\\"):
        cleaned = cleaned.rstrip("\\")
    return cleaned


def _ps_single_quote(val: str) -> str:
    return "'" + val.replace("'", "''") + "'"


def parse_defender_status_json(raw_json: str) -> dict[str, Any]:
    if not isinstance(raw_json, str) or not raw_json.strip():
        return {"ok": False, "error": "raw_json must be a non-empty JSON string"}
    try:
        data = json.loads(raw_json)
    except json.JSONDecodeError as exc:
        return {"ok": False, "error": f"Invalid JSON: {exc}"}

    if isinstance(data, list):
        data = data[0] if data else {}
    if not isinstance(data, dict):
        return {"ok": False, "error": "JSON payload must be an object"}

    antivirus_enabled = bool(data.get("AntivirusEnabled", False))
    real_time_enabled = bool(data.get("RealTimeProtectionEnabled", False))
    io_av_enabled = bool(data.get("IoavProtectionEnabled", False))
    behavior_monitor = bool(data.get("BehaviorMonitorEnabled", False))
    sig_age_days = data.get("AntivirusSignatureAge", -1)
    exclusions = data.get("ExclusionPath") or []
    if isinstance(exclusions, str):
        exclusions = [exclusions]

    healthy = antivirus_enabled and real_time_enabled and (
        isinstance(sig_age_days, (int, float)) and sig_age_days < 0 or sig_age_days <= 7
    )
    return {
        "ok": True,
        "antivirus_enabled": antivirus_enabled,
        "real_time_protection_enabled": real_time_enabled,
        "ioav_protection_enabled": io_av_enabled,
        "behavior_monitor_enabled": behavior_monitor,
        "signature_age_days": sig_age_days,
        "exclusions": list(exclusions),
        "healthy": healthy,
    }


def build_defender_scan_cmd(
    target_path: str = "",
    scan_type: str = "CustomScan",
    dry_run: bool = True,
) -> dict[str, Any]:
    mode = (scan_type or "CustomScan").strip()
    valid_modes = {"QuickScan", "FullScan", "CustomScan"}
    if mode not in valid_modes:
        return {"ok": False, "error": f"Unsupported scan_type: {mode}"}

    norm_target = _normalize_win_path(target_path)
    if mode == "CustomScan":
        if not norm_target:
            return {"ok": False, "error": "target_path is required for CustomScan"}
        ps_cmd = f"Start-MpScan -ScanType CustomScan -ScanPath {_ps_single_quote(norm_target)}"
    else:
        ps_cmd = f"Start-MpScan -ScanType {mode}"

    cmd = ["powershell", "-NoProfile", "-Command", ps_cmd]
    return {
        "ok": True,
        "dry_run": bool(dry_run),
        "scan_type": mode,
        "target_path": norm_target,
        "cmd": cmd,
        "ps_command": ps_cmd,
    }


def build_exclusion_cmd(
    op: str = "add",
    path: str = "",
    dry_run: bool = True,
) -> dict[str, Any]:
    operation = (op or "").strip().lower()
    if operation not in {"add", "remove"}:
        return {"ok": False, "error": f"Unsupported op: {op}. Use 'add' or 'remove'."}

    norm_path = _normalize_win_path(path)
    if not norm_path:
        return {"ok": False, "error": "path is required"}

    lower_path = norm_path.lower()
    if lower_path in _BLOCKED_PATHS or re.fullmatch(r"[a-z]:", lower_path):
        return {
            "ok": False,
            "error": f"Blocked dangerous exclusion path: {norm_path}",
        }

    cmdlet = "Add-MpPreference" if operation == "add" else "Remove-MpPreference"
    ps_cmd = f"{cmdlet} -ExclusionPath {_ps_single_quote(norm_path)}"
    cmd = ["powershell", "-NoProfile", "-Command", ps_cmd]
    return {
        "ok": True,
        "dry_run": bool(dry_run),
        "op": operation,
        "path": norm_path,
        "cmd": cmd,
        "ps_command": ps_cmd,
    }


def execute(action: str = "", **kwargs: Any) -> dict[str, Any]:
    if not action or not isinstance(action, str):
        return {"ok": False, "error": "Missing action"}

    if action == "parse_defender_status_json":
        return parse_defender_status_json(kwargs.get("raw_json", ""))
    if action == "build_defender_scan_cmd":
        return build_defender_scan_cmd(
            target_path=kwargs.get("target_path", ""),
            scan_type=kwargs.get("scan_type", "CustomScan"),
            dry_run=kwargs.get("dry_run", True),
        )
    if action == "build_exclusion_cmd":
        return build_exclusion_cmd(
            op=kwargs.get("op", "add"),
            path=kwargs.get("path", ""),
            dry_run=kwargs.get("dry_run", True),
        )
    return {"ok": False, "error": f"Unknown action: {action}"}

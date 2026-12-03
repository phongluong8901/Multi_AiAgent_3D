import json
import os
from typing import Any

TOOL_SCHEMA = {
    "name": "skill_chrome_extension_manager",
    "description": (
        "Inspect Chrome extension manifest.json (MV2/MV3), scan directories for unpacked extensions, "
        "flag risky permissions, and build Chrome --load-extension CLI flags safely (dry_run=True default)."
    ),
    "risk_level": "confirm",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "audit_manifest_json",
                    "list_unpacked_extensions",
                    "build_load_extension_flags",
                    "check_risky_permissions",
                ],
                "description": "Action to execute.",
            },
            "manifest_path": {"type": "string", "description": "Path to manifest.json."},
            "raw_json": {"type": "string", "description": "Raw JSON content of manifest.json."},
            "root_dir": {"type": "string", "description": "Directory containing unpacked extensions."},
            "extension_paths": {"type": "array", "description": "List of unpacked extension folder paths."},
            "disable_others": {"type": "boolean", "description": "Also add --disable-extensions-except flag."},
            "dry_run": {"type": "boolean", "description": "Default True; return planned flags without launching."},
            "permissions": {"type": "array", "description": "List of extension permission strings."},
            "host_permissions": {"type": "array", "description": "List of MV3 host_permissions strings."},
        },
        "required": ["action"],
    },
}

_HIGH_RISK = {
    "<all_urls>",
    "*://*/*",
    "http://*/*",
    "https://*/*",
    "webRequestBlocking",
    "debugger",
    "nativeMessaging",
    "cookies",
    "proxy",
}
_MEDIUM_RISK = {"tabs", "clipboardRead", "management", "webNavigation", "downloads", "history"}


def check_risky_permissions(
    permissions: list[str] | None = None,
    host_permissions: list[str] | None = None,
) -> dict[str, Any]:
    all_perms = [str(p).strip() for p in (permissions or []) + (host_permissions or []) if str(p).strip()]
    high = sorted({p for p in all_perms if p in _HIGH_RISK})
    medium = sorted({p for p in all_perms if p in _MEDIUM_RISK})
    score = len(high) * 3 + len(medium)
    return {
        "ok": True,
        "total_permissions": len(all_perms),
        "high_risk_permissions": high,
        "medium_risk_permissions": medium,
        "risky": high + medium,
        "risk_score": score,
        "high_risk": len(high) > 0,
    }


def audit_manifest_json(manifest_path: str = "", raw_json: str = "") -> dict[str, Any]:
    payload = None
    if raw_json:
        try:
            payload = json.loads(raw_json)
        except json.JSONDecodeError as exc:
            return {"ok": False, "error": f"Invalid manifest JSON: {exc}"}
    elif manifest_path:
        if not os.path.isfile(manifest_path):
            return {"ok": False, "error": f"manifest.json not found: {manifest_path}"}
        try:
            with open(manifest_path, "r", encoding="utf-8") as f:
                payload = json.load(f)
        except Exception as exc:
            return {"ok": False, "error": f"Failed to parse manifest.json: {exc}"}
    else:
        return {"ok": False, "error": "Provide manifest_path or raw_json"}

    if not isinstance(payload, dict):
        return {"ok": False, "error": "Manifest must be a JSON object"}

    mv = payload.get("manifest_version")
    perms = payload.get("permissions") or []
    host_perms = payload.get("host_permissions") or []
    risk = check_risky_permissions(perms, host_perms)
    warnings = []
    if mv == 2:
        warnings.append("Manifest V2 is deprecated in modern Chrome.")
    if not payload.get("name") or not payload.get("version"):
        warnings.append("Missing required name or version field.")

    return {
        "ok": True,
        "name": payload.get("name", ""),
        "version": payload.get("version", ""),
        "manifest_version": mv,
        "warnings": warnings,
        "risk_audit": risk,
    }


def list_unpacked_extensions(root_dir: str = "") -> dict[str, Any]:
    if not root_dir or not os.path.isdir(root_dir):
        return {"ok": False, "error": f"Directory not found: {root_dir}"}

    candidates = []
    root_manifest = os.path.join(root_dir, "manifest.json")
    if os.path.isfile(root_manifest):
        candidates.append(root_dir)
    for entry in sorted(os.listdir(root_dir)):
        sub = os.path.join(root_dir, entry)
        if os.path.isdir(sub) and os.path.isfile(os.path.join(sub, "manifest.json")):
            candidates.append(sub)

    extensions = []
    for ext_dir in candidates:
        audit = audit_manifest_json(manifest_path=os.path.join(ext_dir, "manifest.json"))
        if audit.get("ok"):
            extensions.append(
                {
                    "path": ext_dir,
                    "name": audit["name"],
                    "version": audit["version"],
                    "manifest_version": audit["manifest_version"],
                    "high_risk": audit["risk_audit"]["high_risk"],
                }
            )
    return {"ok": True, "count": len(extensions), "extensions": extensions}


def build_load_extension_flags(
    extension_paths: list[str] | None = None,
    disable_others: bool = False,
    dry_run: bool = True,
) -> dict[str, Any]:
    if not isinstance(extension_paths, list) or not extension_paths:
        return {"ok": False, "error": "extension_paths must be a non-empty list"}
    cleaned = [str(p).strip() for p in extension_paths if str(p).strip()]
    if not cleaned:
        return {"ok": False, "error": "extension_paths contains no valid paths"}

    joined = ",".join(cleaned)
    flags = [f"--load-extension={joined}"]
    if disable_others:
        flags.append(f"--disable-extensions-except={joined}")
    return {
        "ok": True,
        "dry_run": bool(dry_run),
        "flags": flags,
        "cmd_fragment": " ".join(flags),
    }


def execute(action: str = "", **kwargs: Any) -> dict[str, Any]:
    if not action or not isinstance(action, str):
        return {"ok": False, "error": "Missing action"}
    if action == "audit_manifest_json":
        return audit_manifest_json(
            manifest_path=kwargs.get("manifest_path", ""),
            raw_json=kwargs.get("raw_json", ""),
        )
    if action == "list_unpacked_extensions":
        return list_unpacked_extensions(root_dir=kwargs.get("root_dir", ""))
    if action == "build_load_extension_flags":
        return build_load_extension_flags(
            extension_paths=kwargs.get("extension_paths"),
            disable_others=kwargs.get("disable_others", False),
            dry_run=kwargs.get("dry_run", True),
        )
    if action == "check_risky_permissions":
        return check_risky_permissions(
            permissions=kwargs.get("permissions"),
            host_permissions=kwargs.get("host_permissions"),
        )
    return {"ok": False, "error": f"Unknown action: {action}"}

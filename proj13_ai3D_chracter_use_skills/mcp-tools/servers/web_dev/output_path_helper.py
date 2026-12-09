"""Shared path resolver routing generated web apps into output_web_product/ by default."""

import os

WORKSPACE_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUTPUT_WEB_ROOT = os.path.join(WORKSPACE_ROOT, "output_web_product")

PROTECTED_TOP_ITEMS = {
    "servers", "src", "skills", "web", ".venv", ".git", "__pycache__",
    "node_modules", "output_web_product", "screenshots",
    "web.py", "main.py", "mcp_servers.json", "requirements.txt",
    "MCP_TOOLS_ROADMAP.md", ".env", ".env.example", ".gitignore",
}


def resolve_web_output_path(raw_path: str, is_dir: bool = False) -> str:
    """Route generated web app paths into output_web_product/ unless targeting a protected system path."""
    os.makedirs(OUTPUT_WEB_ROOT, exist_ok=True)
    cleaned = os.path.expanduser(str(raw_path or "").strip())
    abs_target = os.path.abspath(cleaned if os.path.isabs(cleaned) else os.path.join(WORKSPACE_ROOT, cleaned))

    try:
        in_workspace = os.path.commonpath([WORKSPACE_ROOT, abs_target]) == WORKSPACE_ROOT
    except ValueError:
        return abs_target

    if not in_workspace:
        return abs_target

    try:
        if os.path.commonpath([OUTPUT_WEB_ROOT, abs_target]) == OUTPUT_WEB_ROOT:
            return abs_target
    except ValueError:
        pass

    rel = os.path.relpath(abs_target, WORKSPACE_ROOT).replace("\\", "/")
    if rel in (".", ""):
        return OUTPUT_WEB_ROOT

    top = rel.split("/", 1)[0]
    if top in PROTECTED_TOP_ITEMS or top.startswith("."):
        return abs_target

    # If model tries to write a bare file like "index.html" at root, place in output_web_product/web_app/
    if not is_dir and "/" not in rel:
        return os.path.join(OUTPUT_WEB_ROOT, "web_app", rel)

    return os.path.join(OUTPUT_WEB_ROOT, rel)

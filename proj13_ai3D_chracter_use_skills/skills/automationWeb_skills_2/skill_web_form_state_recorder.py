import copy
import re
from typing import Any

TOOL_SCHEMA = {
    "name": "skill_web_form_state_recorder",
    "description": (
        "Validate multi-step browser interaction macros (goto, click, fill, select, wait_for, assert_text), "
        "parameterize sensitive credentials into {{ENV_VAR}} placeholders, export Playwright Python code, "
        "and simulate dry_run execution."
    ),
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "validate_macro_steps",
                    "parameterize_sensitive_inputs",
                    "export_playwright_python",
                    "simulate_dry_run",
                ],
                "description": "Action to execute.",
            },
            "steps": {"type": "array", "description": "Ordered list of workflow step dicts."},
            "headless": {"type": "boolean", "description": "Headless mode for exported Playwright script."},
        },
        "required": ["action"],
    },
}

_SUPPORTED = {"goto", "click", "fill", "select", "wait_for", "assert_text"}
_SENSITIVE_RE = re.compile(r"(pass|pwd|secret|token|api[_-]?key|otp|pin|auth)", re.IGNORECASE)
_PLACEHOLDER_RE = re.compile(r"^\{\{([A-Z0-9_]+)\}\}$")


def _step_kind(step: dict[str, Any]) -> str:
    return str(step.get("action") or step.get("type") or "").strip().lower()


def validate_macro_steps(steps: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    if not isinstance(steps, list) or not steps:
        return {"ok": False, "valid": False, "errors": ["steps must be a non-empty list"], "step_count": 0}

    errors: list[str] = []
    for idx, step in enumerate(steps):
        if not isinstance(step, dict):
            errors.append(f"Step {idx}: must be a dict")
            continue
        kind = _step_kind(step)
        if kind not in _SUPPORTED:
            errors.append(f"Step {idx}: unsupported action '{kind}'")
            continue
        if kind == "goto" and not step.get("url"):
            errors.append(f"Step {idx}: goto requires 'url'")
        elif kind in {"click", "wait_for"} and not step.get("selector"):
            errors.append(f"Step {idx}: {kind} requires 'selector'")
        elif kind in {"fill", "select"}:
            if not step.get("selector"):
                errors.append(f"Step {idx}: {kind} requires 'selector'")
            if "value" not in step:
                errors.append(f"Step {idx}: {kind} requires 'value'")
        elif kind == "assert_text" and not step.get("text"):
            errors.append(f"Step {idx}: assert_text requires 'text'")

    valid = len(errors) == 0
    return {"ok": valid, "valid": valid, "errors": errors, "step_count": len(steps)}


def parameterize_sensitive_inputs(steps: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    val = validate_macro_steps(steps)
    if not val["valid"]:
        return {"ok": False, "error": "; ".join(val["errors"])}

    sanitized = copy.deepcopy(steps)
    replaced: list[str] = []
    counter = 1
    for step in sanitized:
        if _step_kind(step) != "fill":
            continue
        hint = f"{step.get('selector', '')} {step.get('field', '')}"
        raw_val = str(step.get("value", ""))
        if _SENSITIVE_RE.search(hint) and not _PLACEHOLDER_RE.match(raw_val):
            m = _SENSITIVE_RE.search(hint)
            base = re.sub(r"[^A-Z0-9]+", "_", m.group(1).upper()).strip("_") or "SECRET"
            var_name = f"WEB_{base}_{counter}"
            counter += 1
            step["value"] = f"{{{{{var_name}}}}}"
            replaced.append(var_name)

    return {"ok": True, "steps": sanitized, "replaced_vars": replaced}


def _value_expr(raw: Any) -> str:
    s = str(raw)
    m = _PLACEHOLDER_RE.match(s)
    if m:
        return f"os.environ.get({m.group(1)!r}, '')"
    return repr(s)


def export_playwright_python(
    steps: list[dict[str, Any]] | None = None,
    headless: bool = True,
) -> dict[str, Any]:
    val = validate_macro_steps(steps)
    if not val["valid"]:
        return {"ok": False, "error": "; ".join(val["errors"])}

    lines = [
        "import os",
        "from playwright.sync_api import sync_playwright",
        "",
        "def run():",
        "    with sync_playwright() as p:",
        f"        browser = p.chromium.launch(headless={bool(headless)!r})",
        "        page = browser.new_page()",
    ]
    for step in steps or []:
        kind = _step_kind(step)
        if kind == "goto":
            lines.append(f"        page.goto({step['url']!r})")
        elif kind == "click":
            lines.append(f"        page.click({step['selector']!r})")
        elif kind == "fill":
            lines.append(f"        page.fill({step['selector']!r}, {_value_expr(step['value'])})")
        elif kind == "select":
            lines.append(f"        page.select_option({step['selector']!r}, {_value_expr(step['value'])})")
        elif kind == "wait_for":
            lines.append(f"        page.wait_for_selector({step['selector']!r})")
        elif kind == "assert_text":
            lines.append(f"        assert {step['text']!r} in page.content()")
    lines.extend(["        browser.close()", "", "if __name__ == '__main__':", "    run()"])
    return {"ok": True, "code": "\n".join(lines) + "\n", "step_count": len(steps or [])}


def simulate_dry_run(steps: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    val = validate_macro_steps(steps)
    if not val["valid"]:
        return {"ok": False, "error": "; ".join(val["errors"])}

    trace = []
    for idx, step in enumerate(steps or [], 1):
        kind = _step_kind(step)
        trace.append(
            {
                "step": idx,
                "action": kind,
                "target": step.get("url") or step.get("selector") or step.get("text"),
                "status": "simulated_ok",
            }
        )
    return {"ok": True, "dry_run": True, "steps_executed": len(trace), "trace": trace}


def execute(action: str = "", **kwargs: Any) -> dict[str, Any]:
    if not action or not isinstance(action, str):
        return {"ok": False, "error": "Missing action"}
    if action == "validate_macro_steps":
        return validate_macro_steps(steps=kwargs.get("steps"))
    if action == "parameterize_sensitive_inputs":
        return parameterize_sensitive_inputs(steps=kwargs.get("steps"))
    if action == "export_playwright_python":
        return export_playwright_python(steps=kwargs.get("steps"), headless=kwargs.get("headless", True))
    if action == "simulate_dry_run":
        return simulate_dry_run(steps=kwargs.get("steps"))
    return {"ok": False, "error": f"Unknown action: {action}"}

import ast
import skill_web_form_state_recorder as mod

SAMPLE_STEPS = [
    {"action": "goto", "url": "https://example.com/login"},
    {"action": "fill", "selector": "#email", "value": "dev@example.com"},
    {"action": "fill", "selector": "input[name='password']", "value": "superSecret123"},
    {"action": "click", "selector": "button[type='submit']"},
    {"action": "wait_for", "selector": ".dashboard"},
    {"action": "assert_text", "text": "Welcome"},
]


def test_tool_schema_contract():
    sc = mod.TOOL_SCHEMA
    assert sc["name"] == "skill_web_form_state_recorder"
    assert sc["parameters"]["type"] == "object"
    assert "action" in sc["parameters"]["required"]
    enum = sc["parameters"]["properties"]["action"]["enum"]
    for act in ("validate_macro_steps", "parameterize_sensitive_inputs", "export_playwright_python", "simulate_dry_run"):
        assert act in enum


def test_unknown_action():
    assert mod.execute(action="noop")["ok"] is False


def test_validate_and_parameterize():
    v = mod.execute(action="validate_macro_steps", steps=SAMPLE_STEPS)
    assert v["ok"] is True
    assert v["step_count"] == 6

    p = mod.execute(action="parameterize_sensitive_inputs", steps=SAMPLE_STEPS)
    assert p["ok"] is True
    assert len(p["replaced_vars"]) == 1
    assert "superSecret123" not in str(p["steps"])


def test_export_playwright_and_dry_run():
    p = mod.execute(action="parameterize_sensitive_inputs", steps=SAMPLE_STEPS)
    exp = mod.execute(action="export_playwright_python", steps=p["steps"], headless=True)
    assert exp["ok"] is True
    ast.parse(exp["code"])
    assert "os.environ.get(" in exp["code"]

    sim = mod.execute(action="simulate_dry_run", steps=SAMPLE_STEPS)
    assert sim["ok"] is True
    assert sim["dry_run"] is True
    assert sim["steps_executed"] == 6

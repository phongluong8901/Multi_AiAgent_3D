import json
import pytest
import skill_chrome_dialog_target_router as mod


def test_tool_schema_contract():
    """Verify that TOOL_SCHEMA meets all structural and naming requirements."""
    schema = mod.TOOL_SCHEMA
    assert schema["name"] == "skill_chrome_dialog_target_router"
    assert schema["parameters"]["type"] == "object"
    assert "action" in schema["parameters"]["required"]
    
    actions = schema["parameters"]["properties"]["action"]["enum"]
    expected_actions = [
        "parse_frame_and_targets",
        "build_attach_target_cdp",
        "build_js_dialog_handler_cdp",
        "build_os_dialog_handoff",
    ]
    for act in expected_actions:
        assert act in actions


def test_unknown_action():
    """Verify that an unknown action returns an error response."""
    result = mod.execute(action="invalid_xyz")
    assert isinstance(result, dict)
    assert result.get("ok") is False
    assert "error" in result


def test_parse_frame_and_targets_happy_and_edge():
    """Test parsing CDP frameTree and targets with filtering."""
    frame_tree = {
        "frame": {"id": "main-frame", "url": "https://example.com/index.html"},
        "childFrames": [
            {
                "frame": {"id": "iframe-1", "url": "https://cross-origin.com/sub"},
            }
        ],
    }
    targets = [
        {"targetId": "t1", "type": "page", "url": "https://example.com/popup1", "title": "Popup Window"},
        {"targetId": "t2", "type": "iframe", "url": "https://other.org/embed", "title": "Embed"},
    ]

    # Happy path: matching keyword
    res = mod.execute(
        action="parse_frame_and_targets",
        frame_tree=frame_tree,
        targets=targets,
        filter_keyword="cross-origin",
    )
    assert res["ok"] is True
    assert "matches" in res
    assert len(res["matches"]) >= 1

    # Edge case: no matches
    res_empty = mod.execute(
        action="parse_frame_and_targets",
        frame_tree=frame_tree,
        targets=targets,
        filter_keyword="nonexistent-xyz",
    )
    assert res_empty["ok"] is True
    assert len(res_empty["matches"]) == 0


def test_build_attach_target_cdp():
    """Test building Target.attachToTarget CDP command."""
    res = mod.execute(
        action="build_attach_target_cdp",
        target_id="target-123",
        flatten=True,
    )
    assert res["ok"] is True
    assert "command" in res
    cmd = res["command"]
    assert cmd["method"] == "Target.attachToTarget"
    assert cmd["params"]["targetId"] == "target-123"
    assert cmd["params"]["flatten"] is True


def test_build_js_dialog_handler_cdp():
    """Test building Page.handleJavaScriptDialog CDP command."""
    # Test accept with prompt text
    res = mod.execute(
        action="build_js_dialog_handler_cdp",
        accept=True,
        prompt_text="my input text",
    )
    assert res["ok"] is True
    cmd = res["command"]
    assert cmd["method"] == "Page.handleJavaScriptDialog"
    assert cmd["params"]["accept"] is True
    assert cmd["params"]["promptText"] == "my input text"

    # Test dismiss without prompt text
    res_dismiss = mod.execute(
        action="build_js_dialog_handler_cdp",
        accept=False,
    )
    assert res_dismiss["ok"] is True
    assert res_dismiss["command"]["params"]["accept"] is False
    assert "promptText" not in res_dismiss["command"]["params"]


def test_build_os_dialog_handoff():
    """Test building structured OS-handoff task dict for WinPC automation."""
    res = mod.execute(
        action="build_os_dialog_handoff",
        dialog_type="file_picker",
        file_path="/path/to/upload.png",
        dry_run=True,
    )
    assert res["ok"] is True
    assert "handoff_task" in res
    task = res["handoff_task"]
    assert task["dialog_type"] == "file_picker"
    assert task["file_path"] == "/path/to/upload.png"
    assert task["dry_run"] is True

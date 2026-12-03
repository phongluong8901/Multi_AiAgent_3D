import pytest
import skill_web_virtual_list_merger as mod

def test_tool_schema_contract():
    """Verify TOOL_SCHEMA structure, exact name match, and required enum actions."""
    assert mod.TOOL_SCHEMA["name"] == "skill_web_virtual_list_merger"
    assert mod.TOOL_SCHEMA["parameters"]["type"] == "object"
    
    required_keys = mod.TOOL_SCHEMA["parameters"]["required"]
    assert "action" in required_keys
    
    action_prop = mod.TOOL_SCHEMA["parameters"]["properties"]["action"]
    assert action_prop["type"] == "string"
    
    expected_actions = [
        "merge_viewport_batches",
        "deduplicate_items",
        "detect_scroll_end",
        "compute_coverage_stats"
    ]
    for act in expected_actions:
        assert act in action_prop["enum"]

def test_unknown_action():
    """Ensure invalid or unknown actions return standard failure dict."""
    result = mod.execute(action="invalid_xyz")
    assert isinstance(result, dict)
    assert result.get("ok") is False
    assert "error" in result

def test_merge_viewport_batches():
    """Test merging ordered batches of item dicts while preserving order and removing duplicates."""
    batches = [
        [{"id": 1, "text": "A"}, {"id": 2, "text": "B"}],
        [{"id": 2, "text": "B"}, {"id": 3, "text": "C"}]
    ]
    result = mod.execute(
        action="merge_viewport_batches",
        batches=batches,
        key_field="id"
    )
    assert result.get("ok") is True
    items = result.get("items", [])
    assert len(items) == 3
    assert [item["id"] for item in items] == [1, 2, 3]

def test_deduplicate_items():
    """Test deduplicating flat lists with keep_first and keep_last strategies."""
    items = [
        {"id": 1, "val": "first"},
        {"id": 2, "val": "middle"},
        {"id": 1, "val": "second"}
    ]
    
    # Test keep_first
    res_first = mod.execute(
        action="deduplicate_items",
        items=items,
        key_field="id",
        strategy="keep_first"
    )
    assert res_first.get("ok") is True
    unique_first = res_first.get("items", [])
    assert len(unique_first) == 2
    assert unique_first[0]["val"] == "first"
    
    # Test keep_last
    res_last = mod.execute(
        action="deduplicate_items",
        items=items,
        key_field="id",
        strategy="keep_last"
    )
    assert res_last.get("ok") is True
    unique_last = res_last.get("items", [])
    assert len(unique_last) == 2
    assert unique_last[0]["val"] == "second"

def test_detect_scroll_end():
    """Test detection of scroll termination based on zero new unique items or static scrollTop."""
    # Scroll end detected via zero new unique items or static scrollTop
    history_ended = [
        {"batch_items": [{"id": 1}], "scroll_top": 100},
        {"batch_items": [{"id": 1}], "scroll_top": 100}
    ]
    result = mod.execute(
        action="detect_scroll_end",
        scroll_history=history_ended
    )
    assert result.get("ok") is True
    assert result.get("scroll_ended") is True

    # Scroll active
    history_active = [
        {"batch_items": [{"id": 1}], "scroll_top": 100},
        {"batch_items": [{"id": 2}], "scroll_top": 250}
    ]
    result_active = mod.execute(
        action="detect_scroll_end",
        scroll_history=history_active
    )
    assert result_active.get("ok") is True
    assert result_active.get("scroll_ended") is False

def test_compute_coverage_stats():
    """Test computing coverage stats including total unique items, duplicates removed, and growth metrics."""
    batches = [
        [{"id": 1}, {"id": 2}],
        [{"id": 2}, {"id": 3}]
    ]
    result = mod.execute(
        action="compute_coverage_stats",
        batches=batches,
        key_field="id"
    )
    assert result.get("ok") is True
    assert result.get("total_unique") == 3
    assert result.get("duplicates_removed") == 1
    assert result.get("batch_count") == 2
    assert "growth_per_batch" in result

import skill_web_visual_diff_comparator as mod

HTML_V1 = '<html><body><main id="app"><h1 class="hero">Title</h1><button data-testid="buy">Buy</button></main></body></html>'
HTML_V2 = '<html><body><main id="app"><h1 class="hero">New Title</h1><div class="banner">Promo</div></main></body></html>'


def test_tool_schema_contract():
    sc = mod.TOOL_SCHEMA
    assert sc["name"] == "skill_web_visual_diff_comparator"
    assert sc["parameters"]["type"] == "object"
    assert "action" in sc["parameters"]["required"]
    enum = sc["parameters"]["properties"]["action"]["enum"]
    for act in ("snapshot_dom_tree", "diff_dom_snapshots", "detect_broken_selectors", "compute_layout_drift"):
        assert act in enum


def test_unknown_action():
    assert mod.execute(action="bad")["ok"] is False


def test_snapshot_and_diff():
    s1 = mod.execute(action="snapshot_dom_tree", html=HTML_V1)
    assert s1["ok"] is True
    assert "app" in s1["ids"]

    diff = mod.execute(action="diff_dom_snapshots", before=HTML_V1, after=HTML_V2)
    assert diff["ok"] is True
    assert diff["has_changes"] is True
    assert len(diff["added"]) >= 1
    assert len(diff["removed"]) >= 1


def test_detect_broken_selectors_and_layout_drift():
    chk = mod.execute(
        action="detect_broken_selectors",
        html=HTML_V2,
        selectors=["#app", ".hero", "[data-testid=buy]"],
    )
    assert chk["ok"] is True
    assert "#app" in chk["working"]
    assert "[data-testid=buy]" in chk["broken"]
    assert chk["all_ok"] is False

    drift = mod.execute(
        action="compute_layout_drift",
        before_rects={"#app": {"x": 0, "y": 10, "width": 800, "height": 600}},
        after_rects={"#app": {"x": 0, "y": 42, "width": 800, "height": 600}},
        tolerance_px=5.0,
    )
    assert drift["ok"] is True
    assert drift["max_delta_px"] == 32.0
    assert len(drift["drifted"]) == 1

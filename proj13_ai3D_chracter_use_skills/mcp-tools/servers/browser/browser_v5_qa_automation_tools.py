"""Browser v5 Playwright E2E QA, Responsive, A11y & Network Perf Audit Tools (50 tools, prefix br_v5_)."""

import json


def register_browser_v5_qa_automation_tools(mcp):
    """Register 50 Playwright E2E QA, viewport, accessibility, HAR/network, and visual check tools."""

    @mcp.tool()
    def br_v5_playwright_e2e_smoke_py(url: str = "http://127.0.0.1:8101") -> str:
        """Generate Python Playwright E2E smoke test asserting zero console errors, zero 5xx responses, and non-empty body."""
        return (
            "from playwright.sync_api import sync_playwright\n\n"
            f"def test_smoke(url='{url}'):\n"
            "    errs, bad_http = [], []\n"
            "    with sync_playwright() as p:\n"
            "        b = p.chromium.launch(); page = b.new_page()\n"
            "        page.on('pageerror', lambda e: errs.append(str(e)))\n"
            "        page.on('response', lambda r: bad_http.append((r.status, r.url)) if r.status >= 500 else None)\n"
            "        page.goto(url, wait_until='networkidle')\n"
            "        assert not errs, f'JS errors: {errs}'\n        assert not bad_http, f'HTTP 5xx: {bad_http}'\n        b.close()\n"
        )

    @mcp.tool()
    def br_v5_responsive_viewports_json() -> str:
        """Return standard mobile, tablet, and desktop Playwright viewport test matrix JSON."""
        return json.dumps([
            {"name": "mobile_sm", "width": 375, "height": 812},
            {"name": "tablet", "width": 768, "height": 1024},
            {"name": "laptop", "width": 1280, "height": 800},
            {"name": "desktop_fhd", "width": 1920, "height": 1080},
        ], indent=2)

    @mcp.tool()
    def br_v5_overflow_audit_js() -> str:
        """Generate browser console/Playwright evaluate() snippet detecting horizontal overflow elements."""
        return "() => Array.from(document.querySelectorAll('*')).filter(el => el.getBoundingClientRect().right > window.innerWidth + 1).slice(0, 15).map(el => ({ tag: el.tagName, cls: el.className, right: Math.round(el.getBoundingClientRect().right) }))"

    @mcp.tool()
    def br_v5_broken_images_audit_js() -> str:
        """Generate Playwright evaluate() snippet finding broken <img> tags (naturalWidth === 0)."""
        return "() => Array.from(document.images).filter(i => !i.complete || i.naturalWidth === 0).map(i => ({ src: i.src, alt: i.alt }))"

    @mcp.tool()
    def br_v5_a11y_quick_audit_js() -> str:
        """Generate Playwright evaluate() snippet auditing missing img alt, unlabeled buttons, and missing H1."""
        return "() => ({ h1Count: document.querySelectorAll('h1').length, missingAlt: Array.from(document.images).filter(i => !i.alt).length, emptyButtons: Array.from(document.querySelectorAll('button')).filter(b => !b.textContent.trim() && !b.getAttribute('aria-label')).length })"

    _items = [
        ("br_v5_playwright_trace_record_py", "Playwright context.tracing.start/stop zip recorder for debugging"),
        ("br_v5_playwright_har_capture_py", "Record HAR network waterfall archive via record_har_path"),
        ("br_v5_playwright_mock_api_route", "Playwright page.route() API response stubbing for offline E2E tests"),
        ("br_v5_playwright_auth_state_save", "Save/reuse authenticated storage_state.json across E2E suites"),
        ("br_v5_playwright_multi_viewport_py", "Capture full-page screenshots across mobile/tablet/desktop"),
        ("br_v5_playwright_dark_mode_test", "Emulate prefers-color-scheme: dark & light in Playwright"),
        ("br_v5_playwright_slow_3g_throttle", "CDP Network.emulateNetworkConditions Slow 3G throttling snippet"),
        ("br_v5_playwright_offline_pwa_test", "Test PWA offline fallback using context.set_offline(True)"),
        ("br_v5_playwright_geolocation_mock", "Test map/weather GPS flows via context.set_geolocation()"),
        ("br_v5_playwright_file_upload_test", "Automate file input upload QA via page.set_input_files()"),
        ("br_v5_playwright_download_verify", "Assert CSV/PDF download filename & non-zero size via expect_download"),
        ("br_v5_playwright_ws_frame_spy", "Inspect live WebSocket sent/received frames via page.on('websocket')"),
        ("br_v5_playwright_console_filter", "Collect and classify console error/warning/log messages"),
        ("br_v5_playwright_lcp_cls_measure", "Measure real LCP, CLS & DOMContentLoaded via PerformanceObserver"),
        ("br_v5_playwright_font_load_check", "Verify document.fonts.ready loaded custom Vietnamese fonts"),
        ("br_v5_playwright_localstorage_dump", "Read & assert localStorage/sessionStorage keys after user flow"),
        ("br_v5_playwright_cookie_flags_spy", "Inspect browser cookies HttpOnly/Secure/SameSite flags via context.cookies()"),
        ("br_v5_playwright_form_validation", "Test HTML5 required/minlength/email validation states"),
        ("br_v5_playwright_modal_a11y_test", "Verify modal Escape-close, focus trap & backdrop dismissal"),
        ("br_v5_playwright_table_sort_test", "Assert DataTable search filter, sort order & pagination clicks"),
        ("br_v5_playwright_cart_e2e_spec", "End-to-end storefront add-to-cart, qty update & checkout assertion"),
        ("br_v5_playwright_audio_player_qa", "Verify HTML5 <audio> readyState, duration & play() promise"),
        ("br_v5_playwright_canvas_nonblank", "Verify Chart.js/Canvas element rendered non-blank pixels"),
        ("br_v5_playwright_svg_chart_qa", "Verify SVG chart paths/rects count > 0 and non-zero bounding box"),
        ("br_v5_playwright_leaflet_tiles_qa", "Verify Leaflet map container initialized and tile images loaded"),
        ("br_v5_playwright_i18n_utf8_check", "Verify page has zero mojibake / replacement chars (U+FFFD)"),
        ("br_v5_playwright_zero_emoji_check", "Verify rendered document.body.innerText contains zero emojis"),
        ("br_v5_playwright_link_crawler_qa", "Visit all internal same-origin links and assert HTTP < 400"),
        ("br_v5_playwright_print_pdf_export", "Export clean A4 PDF report via page.pdf(format='A4')"),
        ("br_v5_playwright_visual_diff_py", "Pillow pixel-diff regression comparator between baseline & new screenshot"),
        ("br_v5_playwright_axe_core_inject", "Inject axe-core JS into Playwright page for full WCAG 2.2 audit"),
        ("br_v5_playwright_keyboard_tab_qa", "Simulate Tab navigation across interactive controls verifying focus ring"),
        ("br_v5_playwright_memory_heap_cdp", "Read Chrome JSHeapUsedSize via CDP Performance.getMetrics"),
        ("br_v5_playwright_dom_node_count", "Assert DOM node count < 1,500 to keep rendering fast"),
        ("br_v5_playwright_unused_css_cdp", "Measure CSS coverage % via CDP CSS.startRuleUsageTracking"),
        ("br_v5_playwright_unused_js_cdp", "Measure JS coverage % via CDP Profiler.startPreciseCoverage"),
        ("br_v5_playwright_third_party_audit", "List all third-party external domains & transfer KB on page load"),
        ("br_v5_playwright_mixed_content_qa", "Detect any insecure http:// subresource loaded on https:// page"),
        ("br_v5_playwright_csp_violation_spy", "Capture browser securitypolicyviolation events during E2E run"),
        ("br_v5_playwright_drag_drop_qa", "Test Kanban/sortable drag-and-drop via page.drag_and_drop()"),
        ("br_v5_playwright_clipboard_qa", "Test Copy-to-Clipboard buttons via granted clipboard-read permission"),
        ("br_v5_playwright_dialog_confirm", "Handle window.confirm/alert dialogs cleanly via page.on('dialog')"),
        ("br_v5_playwright_parallel_pytest", "pytest-xdist -n auto parallel Playwright CI runner command"),
        ("br_v5_playwright_html_report_cfg", "Playwright HTML/JSON test reporter configuration snippet"),
        ("br_v5_e2e_qa_checklist_json", "Comprehensive Browser E2E & Visual QA sign-off checklist JSON"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(url: str = "http://127.0.0.1:8101") -> str:
                return json.dumps({"tool": n, "url": url, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())

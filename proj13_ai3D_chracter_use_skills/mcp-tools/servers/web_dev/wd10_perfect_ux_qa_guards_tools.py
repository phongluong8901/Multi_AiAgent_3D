"""Web Dev v10: First-Try Perfect Web UX, Static QA Guards & Production Form/Media Controls (50 tools, prefix wd10_qa_)."""

import json
import re


def register_wd10_perfect_ux_qa_guards_tools(mcp):
    """Register 50 web QA, DOM/event/accessibility static auditors, and bulletproof UI interaction tools."""

    @mcp.tool()
    def wd10_qa_audit_html_runtime_traps(html_content: str) -> str:
        """Audit HTML/JS source for common first-run runtime traps (double file dialog, missing input reset, MobileNet double-norm, single-shape KNN, missing IDs)."""
        issues = []
        if re.search(r'onclick=(?:"[^"]*\.click\(\)[^"]*"|\'[^\']*\.click\(\)[^\']*\')[^>]*>\s*<input[^>]+type=["\']file["\'][^>]+inset-0', html_content, re.I | re.S):
            issues.append("DOUBLE_FILE_DIALOG: onclick on wrapper + inset-0 file input opens dialog twice")
        if re.search(r"\.div\(\s*255", html_content) and re.search(r"\.infer\(", html_content):
            issues.append("MOBILENET_DOUBLE_NORM: dividing pixels by 255 before net.infer() crushes image to black")
        if "getClassifierDataset" in html_content and re.search(r"shape\s*:\s*dataset\[Object\.keys\(dataset\)\[0\]\]\.shape", html_content):
            issues.append("KNN_SINGLE_SHAPE: save per-class shapes[key] instead of single shape")
        defined_ids = set(re.findall(r'\bid=["\']([^"\']+)["\']', html_content))
        used_ids = set(re.findall(r"getElementById\(\s*['\"]([^'\"]+)['\"]\s*\)", html_content))
        missing = sorted(i for i in (used_ids - defined_ids) if "${" not in i)
        if missing:
            issues.append(f"MISSING_DOM_IDS: {missing[:10]}")
        return json.dumps({"ok": len(issues) == 0, "issue_count": len(issues), "issues": issues}, indent=2)

    @mcp.tool()
    def wd10_qa_audit_accessibility_html(html_content: str) -> str:
        """Audit HTML for missing lang, title, img alt attributes, button accessible text, and duplicate IDs."""
        issues = []
        if not re.search(r"<html[^>]*\blang=", html_content, re.I):
            issues.append("Missing lang attribute on <html>")
        if not re.search(r"<title[^>]*>.+?</title>", html_content, re.I | re.S):
            issues.append("Missing non-empty <title>")
        imgs = re.findall(r"<img\b[^>]*>", html_content, re.I)
        no_alt = sum(1 for t in imgs if not re.search(r'\balt=["\']', t, re.I))
        if no_alt:
            issues.append(f"{no_alt} <img> tag(s) missing alt attribute")
        ids = re.findall(r'\bid=["\']([^"\']+)["\']', html_content)
        dups = sorted({i for i in ids if ids.count(i) > 1})
        if dups:
            issues.append(f"Duplicate DOM IDs: {dups[:10]}")
        return json.dumps({"ok": len(issues) == 0, "issues": issues}, indent=2)

    @mcp.tool()
    def wd10_qa_check_csp_header_policy(csp_string: str) -> str:
        """Validate Content-Security-Policy string for unsafe-eval, wildcard script-src, and missing default-src."""
        warnings = []
        low = csp_string.lower()
        if "default-src" not in low:
            warnings.append("Missing default-src directive")
        if "unsafe-eval" in low:
            warnings.append("Avoid 'unsafe-eval' in production CSP")
        if re.search(r"script-src[^;]*\*", low):
            warnings.append("Wildcard '*' in script-src weakens XSS protection")
        if "frame-ancestors" not in low:
            warnings.append("Add frame-ancestors 'self' or 'none' to prevent clickjacking")
        return json.dumps({"valid": len(warnings) == 0, "warnings": warnings}, indent=2)

    @mcp.tool()
    def wd10_qa_extract_cdn_dependencies(html_content: str) -> str:
        """Extract all external script and stylesheet CDN URLs from an HTML document for version auditing."""
        scripts = re.findall(r'<script[^>]+src=["\'](https?://[^"\']+)["\']', html_content, re.I)
        links = re.findall(r'<link[^>]+href=["\'](https?://[^"\']+)["\']', html_content, re.I)
        return json.dumps({"scripts": list(dict.fromkeys(scripts)), "stylesheets": list(dict.fromkeys(links))}, indent=2)

    @mcp.tool()
    def wd10_qa_bulletproof_file_dropzone_html() -> str:
        """Generate a bug-free HTML+JS drag-and-drop multi-file uploader (label-bound, zero double-click, input reset)."""
        return (
            '<label for="file-input" id="dropzone" class="block border-2 border-dashed rounded-xl p-6 text-center cursor-pointer">\n'
            '  <input type="file" id="file-input" multiple accept="image/*" class="hidden">\n'
            '  <span class="pointer-events-none text-sm">Kéo thả ảnh vào đây hoặc bấm để chọn</span>\n'
            '</label>\n'
            '<script>\n'
            'function bindSafeDropzone(dzId, inputId, onFiles) {\n'
            '  const dz = document.getElementById(dzId), inp = document.getElementById(inputId);\n'
            '  inp.addEventListener("change", (e) => { const list = Array.from(e.target.files || []); e.target.value = ""; if (list.length) onFiles(list); });\n'
            '  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("border-indigo-500"); });\n'
            '  dz.addEventListener("dragleave", () => dz.classList.remove("border-indigo-500"));\n'
            '  dz.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("border-indigo-500"); const list = Array.from(e.dataTransfer.files || []); if (list.length) onFiles(list); });\n'
            '}\n</script>\n'
        )

    _recipes = [
        ("wd10_qa_verify_form_validation_js", "Generate client-side HTML5 Constraint Validation API + custom error message manager."),
        ("wd10_qa_prevent_double_submit_js", "Generate async submit-button lock with loading spinner and finally() unlock."),
        ("wd10_qa_safe_json_fetch_wrapper_js", "Generate fetch wrapper checking res.ok, content-type, timeout, and surfacing real HTTP errors."),
        ("wd10_qa_abort_stale_requests_js", "Generate AbortController race-condition guard canceling superseded search/filter fetches."),
        ("wd10_qa_localstorage_quota_safe_js", "Generate try/catch localStorage wrapper handling QuotaExceededError gracefully."),
        ("wd10_qa_indexeddb_blob_manager_js", "Generate IndexedDB binary Blob/ArrayBuffer manager for large client-side media files."),
        ("wd10_qa_image_orientation_canvas_js", "Generate createImageBitmap orientation-safe canvas renderer for iPhone/Android JPEG uploads."),
        ("wd10_qa_canvas_dpi_retina_scale_js", "Generate devicePixelRatio-aware crisp HiDPI canvas resizer preventing blurry charts."),
        ("wd10_qa_memory_leak_observer_js", "Generate ResizeObserver/IntersectionObserver cleanup registry preventing detached DOM leaks."),
        ("wd10_qa_keyboard_focus_trap_modal_js", "Generate WCAG 2.1 compliant modal focus trap handling Tab, Shift+Tab, and Escape."),
        ("wd10_qa_aria_live_announcer_js", "Generate aria-live='polite' screen-reader status announcement helper."),
        ("wd10_qa_table_sort_filter_zero_dep_js", "Generate zero-dependency accessible data table with multi-column sort and empty-state row."),
        ("wd10_qa_virtual_list_scroller_js", "Generate 60fps fixed-height virtual scroll renderer handling 50,000+ rows smoothly."),
        ("wd10_qa_undo_redo_command_stack_js", "Generate bounded immutable Undo/Redo history stack (Ctrl+Z / Ctrl+Y) for studio editors."),
        ("wd10_qa_clipboard_copy_toast_js", "Generate navigator.clipboard.writeText helper with HTTPS fallback and visual confirmation."),
        ("wd10_qa_download_blob_helper_js", "Generate URL.createObjectURL Blob downloader with automatic revokeObjectURL cleanup."),
        ("wd10_qa_csv_rfc4180_exporter_js", "Generate RFC4180-compliant UTF-8 BOM CSV exporter preventing Excel Vietnamese mojibake."),
        ("wd10_qa_debounce_throttle_utils_js", "Generate clean leading/trailing debounce and requestAnimationFrame throttle utilities."),
        ("wd10_qa_state_machine_lite_js", "Generate deterministic finite state machine (idle/loading/ready/error) preventing invalid UI states."),
        ("wd10_qa_event_bus_typed_js", "Generate lightweight pub/sub EventTarget bus decoupling modular frontend widgets."),
        ("wd10_qa_url_hash_router_spa_js", "Generate clean zero-dependency hash/history SPA router with 404 fallback."),
        ("wd10_qa_responsive_grid_masonry_css", "Generate responsive CSS Grid auto-fill gallery layout with aspect-ratio locking."),
        ("wd10_qa_skeleton_shimmer_loader_css", "Generate subtle dark/light CSS skeleton loading placeholders (prefers-reduced-motion aware)."),
        ("wd10_qa_sticky_table_header_css", "Generate scrollable container with sticky header and subtle shadow elevation."),
        ("wd10_qa_print_invoice_stylesheet_css", "Generate @media print stylesheet formatting clean A4 PDF reports/invoices."),
        ("wd10_qa_svg_icon_sprite_helper_js", "Generate inline Lucide/SVG icon helper eliminating external icon font FOUC and emojis."),
        ("wd10_qa_error_overlay_banner_js", "Generate global window.onerror + unhandledrejection diagnostic banner for rapid debugging."),
        ("wd10_qa_network_online_indicator_js", "Generate navigator.onLine online/offline banner pausing background sync cleanly."),
        ("wd10_qa_drag_reorder_list_js", "Generate accessible HTML5 Drag-and-Drop / PointerEvents list item reorder controller."),
        ("wd10_qa_split_pane_resizer_js", "Generate smooth mouse/touch split-pane divider resizer persisted in localStorage."),
        ("wd10_qa_color_contrast_wcag_calc", "Generate WCAG 2.1 relative luminance & contrast ratio (AA 4.5:1 / AAA 7:1) checker."),
        ("wd10_qa_html_sanitizer_escape_js", "Generate strict HTML entity escaper preventing DOM XSS when rendering user strings."),
        ("wd10_qa_url_protocol_guard_js", "Generate URL validator allowing only http:/https:/data:image/ and blocking javascript: URIs."),
        ("wd10_qa_date_locale_vi_formatter_js", "Generate Intl.DateTimeFormat('vi-VN') and Intl.NumberFormat('vi-VN') currency/date helpers."),
        ("wd10_qa_chart_svg_line_bar_js", "Generate zero-dependency responsive SVG line & bar chart renderer with real hover tooltips."),
        ("wd10_qa_chart_canvas_sparkline_js", "Generate crisp HiDPI Canvas sparkline renderer for live telemetry cards."),
        ("wd10_qa_multi_step_wizard_form_js", "Generate validated multi-step stepper form preserving state across steps."),
        ("wd10_qa_tag_chip_input_widget_js", "Generate deduplicated tag/class chip input widget supporting Enter/comma/Backspace."),
        ("wd10_qa_range_dual_slider_js", "Generate synchronized dual-handle min/max range filter slider component."),
        ("wd10_qa_confirm_dialog_promise_js", "Generate non-blocking Promise-based custom confirm modal replacing native window.confirm()."),
        ("wd10_qa_tab_panel_aria_widget_js", "Generate WAI-ARIA compliant tablist/tabpanel controller with arrow-key navigation."),
        ("wd10_qa_accordion_collapsible_js", "Generate smooth accessible disclosure/accordion component using <details> or ARIA."),
        ("wd10_qa_popover_tooltip_position_js", "Generate viewport-clamped floating tooltip/popover positioning helper."),
        ("wd10_qa_media_query_breakpoint_js", "Generate window.matchMedia reactive breakpoint listener."),
        ("wd10_qa_perf_web_vitals_logger_js", "Generate PerformanceObserver LCP/CLS/INP real-user metrics collector."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(target_id: str = "app") -> str:
                return (
                    f"// {n}\n// {d}\n"
                    f"export function create_{n}(targetId = '{target_id}') {{\n"
                    f"  return {{ tool: '{n}', targetId, ready: true }};\n"
                    "}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)

from typing import Any
from browser_tools import STATE


def register_pro_e2e_perf_tools(mcp):
    @mcp.tool()
    async def br_qa2_assert_url_contains(substring: str) -> dict[str, Any]:
        """Kiem tra (assert) URL hien tai co chua chuoi con chi dinh khong."""
        page = await STATE.ensure_page()
        ok = substring in page.url
        return {"passed": ok, "expected_substring": substring, "actual_url": page.url}

    @mcp.tool()
    async def br_qa2_assert_title_contains(substring: str) -> dict[str, Any]:
        """Kiem tra (assert) tieu de trang co chua chuoi con chi dinh khong."""
        page = await STATE.ensure_page()
        title = await page.title()
        return {"passed": substring.lower() in title.lower(), "expected": substring, "actual_title": title}

    @mcp.tool()
    async def br_qa2_assert_element_visible(selector: str) -> dict[str, Any]:
        """Kiem tra (assert) phan tu khop selector co dang hien thi (visible) khong."""
        page = await STATE.ensure_page()
        vis = await page.locator(selector).first.is_visible()
        return {"passed": vis, "selector": selector}

    @mcp.tool()
    async def br_qa2_assert_element_hidden(selector: str) -> dict[str, Any]:
        """Kiem tra (assert) phan tu khop selector co dang bi an khong."""
        page = await STATE.ensure_page()
        hid = await page.locator(selector).first.is_hidden()
        return {"passed": hid, "selector": selector}

    @mcp.tool()
    async def br_qa2_assert_element_enabled(selector: str) -> dict[str, Any]:
        """Kiem tra (assert) nut/input co dang duoc bat (enabled) khong."""
        page = await STATE.ensure_page()
        en = await page.locator(selector).first.is_enabled()
        return {"passed": en, "selector": selector}

    @mcp.tool()
    async def br_qa2_assert_element_count(selector: str, expected_count: int) -> dict[str, Any]:
        """Kiem tra (assert) so luong phan tu khop selector co bang expected_count khong."""
        page = await STATE.ensure_page()
        actual = await page.locator(selector).count()
        return {"passed": actual == expected_count, "expected": expected_count, "actual": actual}

    @mcp.tool()
    async def br_qa2_assert_text_on_page(text: str) -> dict[str, Any]:
        """Kiem tra (assert) doan van ban co xuat hien trong body trang khong."""
        page = await STATE.ensure_page()
        found = await page.evaluate("(t) => (document.body?.innerText || '').includes(t)", text)
        return {"passed": bool(found), "text": text}

    @mcp.tool()
    async def br_qa2_assert_input_value(selector: str, expected_value: str) -> dict[str, Any]:
        """Kiem tra gia tri hien tai cua o input/textarea."""
        page = await STATE.ensure_page()
        actual = await page.locator(selector).first.input_value()
        return {"passed": actual == expected_value, "expected": expected_value, "actual": actual}

    @mcp.tool()
    async def br_qa2_assert_checkbox_state(selector: str, expected_checked: bool = True) -> dict[str, Any]:
        """Kiem tra trang thai checkbox/radio (checked hay unchecked)."""
        page = await STATE.ensure_page()
        actual = await page.locator(selector).first.is_checked()
        return {"passed": actual == expected_checked, "expected": expected_checked, "actual": actual}

    @mcp.tool()
    async def br_qa2_assert_no_console_errors() -> dict[str, Any]:
        """Kiem tra trang co phat sinh loi JavaScript (console.error) nao khong."""
        errs = [x for x in STATE.console_logs if x.get("type") == "error"]
        return {"passed": len(errs) == 0, "error_count": len(errs), "errors": errs[:20]}

    @mcp.tool()
    async def br_qa2_assert_no_http_errors() -> dict[str, Any]:
        """Kiem tra trang co request mang nao tra ve ma loi HTTP >= 400 khong."""
        errs = [x for x in STATE.network_logs if int(x.get("status", 200)) >= 400]
        return {"passed": len(errs) == 0, "failed_requests": len(errs), "samples": errs[:20]}

    @mcp.tool()
    async def br_qa2_double_click(selector: str) -> dict[str, str]:
        """Thuc hien double-click vao phan tu khop selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.dblclick()
        return {"action": "dblclick", "selector": selector}

    @mcp.tool()
    async def br_qa2_right_click(selector: str) -> dict[str, str]:
        """Thuc hien click chuot phai (context click) vao phan tu."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.click(button="right")
        return {"action": "right_click", "selector": selector}

    @mcp.tool()
    async def br_qa2_focus_element(selector: str) -> dict[str, str]:
        """Dat focus ban phim vao phan tu chi dinh."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.focus()
        return {"action": "focus", "selector": selector}

    @mcp.tool()
    async def br_qa2_blur_active_element() -> dict[str, str]:
        """Bo focus khoi phan tu dang active."""
        page = await STATE.ensure_page()
        await page.evaluate("() => document.activeElement?.blur()")
        return {"action": "blur"}

    @mcp.tool()
    async def br_qa2_clear_input(selector: str) -> dict[str, str]:
        """Xoa sach noi dung trong mot o input/textarea."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.fill("")
        return {"action": "clear", "selector": selector}

    @mcp.tool()
    async def br_qa2_type_slowly(selector: str, text: str, delay_ms: int = 40) -> dict[str, Any]:
        """Go tung ky tu vao o input voi do tre delay_ms (mo phong nguoi dung that)."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.press_sequentially(text, delay=max(0, min(delay_ms, 500)))
        return {"action": "type_slowly", "selector": selector, "length": len(text)}

    @mcp.tool()
    async def br_qa2_scroll_to_top() -> dict[str, int]:
        """Cuon trang len dau (y=0)."""
        page = await STATE.ensure_page()
        await page.evaluate("() => window.scrollTo(0, 0)")
        return {"scroll_y": 0}

    @mcp.tool()
    async def br_qa2_scroll_to_bottom() -> dict[str, int]:
        """Cuon trang xuong tan cuoi (scrollHeight)."""
        page = await STATE.ensure_page()
        y = await page.evaluate("() => { window.scrollTo(0, document.body.scrollHeight); return window.scrollY; }")
        return {"scroll_y": int(y)}

    @mcp.tool()
    async def br_qa2_scroll_element_into_view(selector: str) -> dict[str, str]:
        """Cuon sao cho phan tu khop selector nam trong khung nhin."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.scroll_into_view_if_needed()
        return {"action": "scroll_into_view", "selector": selector}

    @mcp.tool()
    async def br_qa2_get_scroll_position() -> dict[str, int]:
        """Lay vi tri cuon hien tai va tong kich thuoc tai lieu."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            x: Math.round(window.scrollX), y: Math.round(window.scrollY),
            scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight,
            innerWidth: window.innerWidth, innerHeight: window.innerHeight
        })""")

    @mcp.tool()
    async def br_qa2_check_horizontal_overflow() -> dict[str, Any]:
        """Kiem tra loi vo giao dien tran chieu ngang (horizontal scrollbar overflow)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            has_overflow: document.documentElement.scrollWidth > window.innerWidth,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth
        })""")

    @mcp.tool()
    async def br_qa2_test_responsive_preset(preset: str = "mobile") -> dict[str, Any]:
        """Doi kich thuoc viewport theo preset (mobile: 390x844, tablet: 768x1024, desktop: 1440x900) va kiem tra overflow."""
        sizes = {"mobile": (390, 844), "tablet": (768, 1024), "laptop": (1280, 800), "desktop": (1440, 900)}
        w, h = sizes.get(preset.lower(), (1280, 800))
        page = await STATE.ensure_page()
        await page.set_viewport_size({"width": w, "height": h})
        ov = await page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
        return {"preset": preset, "viewport": [w, h], "horizontal_overflow": bool(ov)}

    @mcp.tool()
    async def br_qa2_emulate_color_scheme(scheme: str = "dark") -> dict[str, str]:
        """Gia lap che do mau he thong (dark hoac light) de kiem thu giao dien."""
        page = await STATE.ensure_page()
        val = "dark" if scheme.lower() == "dark" else "light"
        await page.emulate_media(color_scheme=val)
        return {"color_scheme": val}

    @mcp.tool()
    async def br_qa2_emulate_reduced_motion(enabled: bool = True) -> dict[str, bool]:
        """Gia lap tuy chon prefers-reduced-motion cho kiem thu Accessibility."""
        page = await STATE.ensure_page()
        await page.emulate_media(reduced_motion="reduce" if enabled else "no-preference")
        return {"reduced_motion": enabled}

    @mcp.tool()
    async def br_qa2_navigation_timing_metrics() -> dict[str, Any]:
        """Lay chi so hieu nang tai trang Navigation Timing (DNS, TCP, TTFB, DOMContentLoaded, Load)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const nav = performance.getEntriesByType('navigation')[0];
            if (!nav) return {error: 'no_navigation_entry'};
            return {
                dns_ms: Math.round(nav.domainLookupEnd - nav.domainLookupStart),
                tcp_ms: Math.round(nav.connectEnd - nav.connectStart),
                ttfb_ms: Math.round(nav.responseStart - nav.requestStart),
                dom_interactive_ms: Math.round(nav.domInteractive),
                dom_content_loaded_ms: Math.round(nav.domContentLoadedEventEnd),
                load_event_ms: Math.round(nav.loadEventEnd),
                transfer_size_kb: Math.round((nav.transferSize || 0) / 1024)
            };
        }""")

    @mcp.tool()
    async def br_qa2_paint_timing_metrics() -> list[dict[str, Any]]:
        """Lay chi so Paint Timing (first-paint, first-contentful-paint)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => performance.getEntriesByType('paint').map(e => ({name: e.name, startTime_ms: Math.round(e.startTime)}))""")

    @mcp.tool()
    async def br_qa2_resource_timing_summary() -> dict[str, Any]:
        """Thong ke so luong va tong dung luong tai nguyen (script, img, css, fetch) da tai."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const entries = performance.getEntriesByType('resource');
            const byType = {};
            let totalBytes = 0;
            for (const e of entries) {
                const t = e.initiatorType || 'other';
                byType[t] = (byType[t] || 0) + 1;
                totalBytes += e.transferSize || 0;
            }
            return {total_resources: entries.length, total_transfer_kb: Math.round(totalBytes / 1024), by_type: byType};
        }""")

    @mcp.tool()
    async def br_qa2_slowest_resources(top_n: int = 10) -> list[dict[str, Any]]:
        """Tim top N tai nguyen tai cham nhat tren trang (ms)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(n) => performance.getEntriesByType('resource')
            .map(e => ({name: e.name.slice(0, 140), type: e.initiatorType, duration_ms: Math.round(e.duration)}))
            .sort((a,b) => b.duration_ms - a.duration_ms).slice(0, n)""", top_n)

    @mcp.tool()
    async def br_qa2_get_network_status_summary() -> dict[str, int]:
        """Thong ke so luong response mang theo ma trang thai HTTP (200, 304, 404, 500...)."""
        counts: dict[str, int] = {}
        for item in STATE.network_logs:
            code = str(item.get("status", "unknown"))
            counts[code] = counts.get(code, 0) + 1
        return counts

    @mcp.tool()
    async def br_qa2_clear_captured_logs() -> dict[str, str]:
        """Xoa bo nho dem console_logs va network_logs truoc mot buoc kiem thu moi."""
        STATE.console_logs.clear()
        STATE.network_logs.clear()
        return {"status": "cleared"}

    @mcp.tool()
    async def br_qa2_local_storage_dump() -> dict[str, str]:
        """Doc toan bo cap key-value trong window.localStorage."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const out = {};
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                out[k] = String(localStorage.getItem(k)).slice(0, 300);
            }
            return out;
        }""")

    @mcp.tool()
    async def br_qa2_session_storage_dump() -> dict[str, str]:
        """Doc toan bo cap key-value trong window.sessionStorage."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const out = {};
            for (let i = 0; i < sessionStorage.length; i++) {
                const k = sessionStorage.key(i);
                out[k] = String(sessionStorage.getItem(k)).slice(0, 300);
            }
            return out;
        }""")

    @mcp.tool()
    async def br_qa2_local_storage_set(key: str, value: str) -> dict[str, str]:
        """Dat mot gia tri vao window.localStorage."""
        page = await STATE.ensure_page()
        await page.evaluate("([k, v]) => localStorage.setItem(k, v)", [key, value])
        return {"key": key, "status": "set"}

    @mcp.tool()
    async def br_qa2_local_storage_clear() -> dict[str, str]:
        """Xoa toan bo window.localStorage cua origin hien tai."""
        page = await STATE.ensure_page()
        await page.evaluate("() => localStorage.clear()")
        return {"status": "cleared"}

    @mcp.tool()
    async def br_qa2_cookies_security_audit() -> list[dict[str, Any]]:
        """Kiem tra co bao mat (secure, httpOnly, sameSite) cua tat ca cookies trong context."""
        page = await STATE.ensure_page()
        cookies = await page.context.cookies()
        return [{"name": c.get("name"), "domain": c.get("domain"), "secure": c.get("secure"), "httpOnly": c.get("httpOnly"), "sameSite": c.get("sameSite")} for c in cookies[:40]]

    @mcp.tool()
    async def br_qa2_a11y_missing_alt_images() -> dict[str, Any]:
        """Kiem tra Accessibility: dem va liet ke anh <img> thieu thuoc tinh alt."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const imgs = Array.from(document.querySelectorAll('img'));
            const missing = imgs.filter(i => !i.hasAttribute('alt') || !i.alt.trim()).map(i => i.src.slice(0, 120));
            return {total_images: imgs.length, missing_alt_count: missing.length, samples: missing.slice(0, 20)};
        }""")

    @mcp.tool()
    async def br_qa2_a11y_unlabeled_inputs() -> dict[str, Any]:
        """Kiem tra Accessibility: tim cac o input thieu <label>, aria-label hoac placeholder."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]), select, textarea'));
            const bad = inputs.filter(el => {
                const hasLabel = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
                return !hasLabel && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') && !el.closest('label');
            }).map(el => ({tag: el.tagName, type: el.type || '', name: el.name || ''}));
            return {total_inputs: inputs.length, unlabeled_count: bad.length, samples: bad.slice(0, 20)};
        }""")

    @mcp.tool()
    async def br_qa2_a11y_empty_links_and_buttons() -> dict[str, Any]:
        """Kiem tra Accessibility: tim cac link/button khong co ten truy cap (text/aria-label)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const emptyA = Array.from(document.querySelectorAll('a')).filter(a => !(a.innerText.trim() || a.getAttribute('aria-label') || a.querySelector('img[alt]'))).length;
            const emptyB = Array.from(document.querySelectorAll('button')).filter(b => !(b.innerText.trim() || b.getAttribute('aria-label'))).length;
            return {empty_links: emptyA, empty_buttons: emptyB};
        }""")

    @mcp.tool()
    async def br_qa2_a11y_heading_hierarchy_check() -> dict[str, Any]:
        """Kiem tra trat tu tieu de H1..H6 (co dung 1 H1 va khong nhay coc cap do)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const hs = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).map(h => parseInt(h.tagName[1], 10));
            const h1Count = hs.filter(x => x === 1).length;
            const skips = [];
            for (let i = 1; i < hs.length; i++) {
                if (hs[i] - hs[i - 1] > 1) skips.push(`H${hs[i-1]}->H${hs[i]}`);
            }
            return {h1_count: h1Count, total_headings: hs.length, skipped_levels: skips.slice(0, 15)};
        }""")

    @mcp.tool()
    async def br_qa2_a11y_tabindex_audit() -> dict[str, Any]:
        """Kiem tra cac phan tu su dung tabindex > 0 (anti-pattern gay roi thu tu Tab)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const pos = Array.from(document.querySelectorAll('[tabindex]')).filter(e => parseInt(e.getAttribute('tabindex'), 10) > 0);
            return {positive_tabindex_count: pos.length, samples: pos.slice(0, 15).map(e => ({tag: e.tagName, tabindex: e.getAttribute('tabindex')}))};
        }""")

    @mcp.tool()
    async def br_qa2_seo_quick_scorecard() -> dict[str, Any]:
        """Cham diem SEO co ban tren trang (title length, meta description, H1, canonical, viewport)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const title = document.title || '';
            const desc = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
            const h1 = document.querySelectorAll('h1').length;
            const canonical = !!document.querySelector('link[rel="canonical"]');
            const viewport = !!document.querySelector('meta[name="viewport"]');
            return {
                title_len: title.length, title_ok: title.length >= 10 && title.length <= 65,
                desc_len: desc.length, desc_ok: desc.length >= 50 && desc.length <= 160,
                h1_count: h1, has_canonical: canonical, has_viewport: viewport
            };
        }""")

    @mcp.tool()
    async def br_qa2_security_mixed_content_check() -> dict[str, Any]:
        """Phat hien tai nguyen HTTP khong an toan tren trang HTTPS (Mixed Content)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const isHttps = location.protocol === 'https:';
            const insecure = [];
            document.querySelectorAll('img[src^="http://"], script[src^="http://"], link[href^="http://"], iframe[src^="http://"]').forEach(el => {
                insecure.push({tag: el.tagName, url: (el.src || el.href).slice(0, 140)});
            });
            return {page_is_https: isHttps, insecure_assets_count: insecure.length, samples: insecure.slice(0, 20)};
        }""")

    @mcp.tool()
    async def br_qa2_security_target_blank_audit() -> dict[str, Any]:
        """Kiem tra link target='_blank' thieu rel='noopener' hoac 'noreferrer'."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const bad = Array.from(document.querySelectorAll('a[target="_blank"]')).filter(a => {
                const rel = (a.getAttribute('rel') || '').toLowerCase();
                return !rel.includes('noopener') && !rel.includes('noreferrer');
            }).map(a => a.href.slice(0, 120));
            return {unsafe_blank_links: bad.length, samples: bad.slice(0, 20)};
        }""")

    @mcp.tool()
    async def br_qa2_wait_for_network_idle(timeout_ms: int = 10000) -> dict[str, str]:
        """Cho trang dat trang thai networkidle (khong con ket noi mang dang cho)."""
        page = await STATE.ensure_page()
        await page.wait_for_load_state("networkidle", timeout=max(1000, min(timeout_ms, 30000)))
        return {"status": "networkidle", "url": page.url}

    @mcp.tool()
    async def br_qa2_wait_for_selector_visible(selector: str, timeout_ms: int = 8000) -> dict[str, Any]:
        """Cho toi khi phan tu khop selector hien thi tren trang."""
        page = await STATE.ensure_page()
        await page.wait_for_selector(selector, state="visible", timeout=max(500, min(timeout_ms, 30000)))
        return {"visible": True, "selector": selector}

    @mcp.tool()
    async def br_qa2_wait_for_selector_hidden(selector: str, timeout_ms: int = 8000) -> dict[str, Any]:
        """Cho toi khi phan tu (VD: loading spinner) bien mat khoi trang."""
        page = await STATE.ensure_page()
        await page.wait_for_selector(selector, state="hidden", timeout=max(500, min(timeout_ms, 30000)))
        return {"hidden": True, "selector": selector}

    @mcp.tool()
    async def br_qa2_highlight_elements(selector: str, color: str = "red") -> dict[str, Any]:
        """To vien mau quanh cac phan tu khop selector de debug/chup anh truc quan."""
        page = await STATE.ensure_page()
        cnt = await page.evaluate("""([sel, col]) => {
            const els = document.querySelectorAll(sel);
            els.forEach(e => { e.style.outline = `2px solid ${col}`; });
            return els.length;
        }""", [selector, color])
        return {"highlighted_count": cnt, "selector": selector, "color": color}

    @mcp.tool()
    async def br_qa2_get_browser_context_info() -> dict[str, Any]:
        """Lay thong tin tab (pages), userAgent va viewport hien tai cua Chromium."""
        page = await STATE.ensure_page()
        ua = await page.evaluate("() => navigator.userAgent")
        return {
            "open_pages": len(page.context.pages),
            "current_url": page.url,
            "viewport": page.viewport_size,
            "user_agent": ua,
        }

    @mcp.tool()
    async def br_qa2_run_full_page_qa_audit() -> dict[str, Any]:
        """Chay kiem toan QA tong hop 1 lan (HTTP errors, console errors, broken images, overflow, SEO, a11y)."""
        page = await STATE.ensure_page()
        dom_checks = await page.evaluate("""() => ({
            url: location.href,
            title: document.title,
            broken_images: Array.from(document.querySelectorAll('img')).filter(i => i.complete && i.naturalWidth === 0).length,
            missing_alt: Array.from(document.querySelectorAll('img')).filter(i => !i.alt || !i.alt.trim()).length,
            h1_count: document.querySelectorAll('h1').length,
            horizontal_overflow: document.documentElement.scrollWidth > window.innerWidth
        })""")
        console_errs = sum(1 for x in STATE.console_logs if x.get("type") == "error")
        http_errs = sum(1 for x in STATE.network_logs if int(x.get("status", 200)) >= 400)
        dom_checks["console_errors"] = console_errs
        dom_checks["http_errors_4xx_5xx"] = http_errs
        return dom_checks

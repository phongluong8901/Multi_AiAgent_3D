import os
from datetime import datetime
from pathlib import Path
from typing import Any

from browser_tools import PROJECT_ROOT, STATE


def register_ultra_e2e_network_tools(mcp):
    @mcp.tool()
    async def br_e2e3_click_by_role(role: str, name: str) -> dict[str, str]:
        """Click phan tu theo ARIA role va accessible name (VD: role='button', name='Submit')."""
        page = await STATE.ensure_page()
        await page.get_by_role(role, name=name).first.click()
        return {"clicked": f"{role}:{name}"}

    @mcp.tool()
    async def br_e2e3_click_by_text(text: str, exact: bool = False) -> dict[str, str]:
        """Click phan tu chua doan van ban chi dinh."""
        page = await STATE.ensure_page()
        await page.get_by_text(text, exact=exact).first.click()
        return {"clicked_text": text}

    @mcp.tool()
    async def br_e2e3_click_by_testid(test_id: str) -> dict[str, str]:
        """Click phan tu theo thuoc tinh data-testid."""
        page = await STATE.ensure_page()
        await page.get_by_test_id(test_id).first.click()
        return {"clicked_testid": test_id}

    @mcp.tool()
    async def br_e2e3_fill_by_label(label: str, value: str) -> dict[str, str]:
        """Dien gia tri vao o input theo nhan <label>."""
        page = await STATE.ensure_page()
        await page.get_by_label(label).first.fill(value)
        return {"filled_label": label}

    @mcp.tool()
    async def br_e2e3_fill_by_placeholder(placeholder: str, value: str) -> dict[str, str]:
        """Dien gia tri vao o input theo thuoc tinh placeholder."""
        page = await STATE.ensure_page()
        await page.get_by_placeholder(placeholder).first.fill(value)
        return {"filled_placeholder": placeholder}

    @mcp.tool()
    async def br_e2e3_fill_form_map(selector_to_value: dict[str, str]) -> dict[str, Any]:
        """Dien hang loat nhieu truong trong form tu dictionary {css_selector: value}."""
        page = await STATE.ensure_page()
        for sel, val in selector_to_value.items():
            await page.locator(sel).first.fill(str(val))
        return {"filled_fields": len(selector_to_value)}

    @mcp.tool()
    async def br_e2e3_check_box(selector: str) -> dict[str, str]:
        """Tich chon checkbox/radio."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.check()
        return {"checked": selector}

    @mcp.tool()
    async def br_e2e3_uncheck_box(selector: str) -> dict[str, str]:
        """Bo tich chon checkbox."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.uncheck()
        return {"unchecked": selector}

    @mcp.tool()
    async def br_e2e3_select_by_label(selector: str, label: str) -> dict[str, str]:
        """Chon option trong <select> theo ten hien thi (label)."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.select_option(label=label)
        return {"selector": selector, "selected_label": label}

    @mcp.tool()
    async def br_e2e3_drag_and_drop(source_selector: str, target_selector: str) -> dict[str, str]:
        """Keo tha phan tu tu source_selector sang target_selector."""
        page = await STATE.ensure_page()
        await page.drag_and_drop(source_selector, target_selector)
        return {"dragged": source_selector, "to": target_selector}

    @mcp.tool()
    async def br_e2e3_press_key(key: str) -> dict[str, str]:
        """Nhan 1 phim hoac to hop phim (VD: 'Enter', 'Escape', 'Control+A')."""
        page = await STATE.ensure_page()
        await page.keyboard.press(key)
        return {"pressed": key}

    @mcp.tool()
    async def br_e2e3_mouse_wheel_scroll(delta_x: int = 0, delta_y: int = 600) -> dict[str, int]:
        """Cuon con lan chuot theo delta_x, delta_y pixel."""
        page = await STATE.ensure_page()
        await page.mouse.wheel(delta_x, delta_y)
        return {"delta_x": delta_x, "delta_y": delta_y}

    @mcp.tool()
    async def br_e2e3_hover_by_text(text: str) -> dict[str, str]:
        """Di chuot (hover) len phan tu chua doan van ban chi dinh."""
        page = await STATE.ensure_page()
        await page.get_by_text(text).first.hover()
        return {"hovered_text": text}

    @mcp.tool()
    async def br_e2e3_wait_for_url_pattern(url_glob: str, timeout_ms: int = 8000) -> dict[str, str]:
        """Cho URL chuyen sang mau khop glob (VD: '**/dashboard*')."""
        page = await STATE.ensure_page()
        await page.wait_for_url(url_glob, timeout=max(500, min(timeout_ms, 30000)))
        return {"matched_url": page.url}

    @mcp.tool()
    async def br_e2e3_wait_for_function(js_predicate: str, timeout_ms: int = 8000) -> dict[str, Any]:
        """Cho cho toi khi ham JavaScript tra ve gia tri truthy."""
        page = await STATE.ensure_page()
        await page.wait_for_function(js_predicate, timeout=max(500, min(timeout_ms, 30000)))
        return {"satisfied": True}

    @mcp.tool()
    async def br_e2e3_wait_timeout_ms(ms: int = 1000) -> dict[str, int]:
        """Tam dung cho N mili-giay (toi da 10000ms)."""
        page = await STATE.ensure_page()
        clamped = max(100, min(ms, 10000))
        await page.wait_for_timeout(clamped)
        return {"waited_ms": clamped}

    @mcp.tool()
    async def br_e2e3_screenshot_element(selector: str, save_path: str = "") -> dict[str, str]:
        """Chup anh rieng 1 phan tu cu the theo CSS selector."""
        page = await STATE.ensure_page()
        out = save_path or os.path.join(PROJECT_ROOT, f"elem_{datetime.now().strftime('%Y%m%d_%H%M%S')}.png")
        await page.locator(selector).first.screenshot(path=out)
        return {"saved_to": out, "selector": selector}

    @mcp.tool()
    async def br_e2e3_screenshot_fullpage_ts(prefix: str = "page") -> dict[str, str]:
        """Chup anh toan bo trang (full_page=True) co gan timestamp."""
        page = await STATE.ensure_page()
        out = os.path.join(PROJECT_ROOT, f"{prefix}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.png")
        await page.screenshot(path=out, full_page=True)
        return {"saved_to": out, "url": page.url}

    @mcp.tool()
    async def br_e2e3_export_pdf_a4(save_path: str = "") -> dict[str, str]:
        """Xuat trang web hien tai ra file PDF kho A4 kem mau nen."""
        page = await STATE.ensure_page()
        out = save_path or os.path.join(PROJECT_ROOT, f"page_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf")
        await page.pdf(path=out, format="A4", print_background=True)
        return {"saved_to": out, "format": "A4"}

    @mcp.tool()
    async def br_e2e3_set_extra_http_headers(headers: dict[str, str]) -> dict[str, Any]:
        """Gan them HTTP headers mac dinh cho moi request trong tab hien tai."""
        page = await STATE.ensure_page()
        await page.set_extra_http_headers(headers)
        return {"headers_set": list(headers.keys())}

    @mcp.tool()
    async def br_e2e3_toggle_offline_mode(offline: bool = True) -> dict[str, bool]:
        """Bat/tat che do ngoai tuyen (Offline) de test PWA / xu ly mat mang."""
        page = await STATE.ensure_page()
        await page.context.set_offline(offline)
        return {"offline": offline}

    @mcp.tool()
    async def br_e2e3_set_geolocation(latitude: float, longitude: float) -> dict[str, Any]:
        """Gia lap vi tri GPS cho browser context."""
        page = await STATE.ensure_page()
        await page.context.set_geolocation({"latitude": latitude, "longitude": longitude})
        return {"latitude": latitude, "longitude": longitude}

    @mcp.tool()
    async def br_e2e3_cookie_add(name: str, value: str, url: str = "") -> dict[str, str]:
        """Them 1 cookie vao browser context hien tai."""
        page = await STATE.ensure_page()
        target_url = url or page.url
        await page.context.add_cookies([{"name": name, "value": value, "url": target_url}])
        return {"added_cookie": name, "url": target_url}

    @mcp.tool()
    async def br_e2e3_cookies_clear_all() -> dict[str, str]:
        """Xoa toan bo cookies trong browser context."""
        page = await STATE.ensure_page()
        await page.context.clear_cookies()
        return {"status": "cookies_cleared"}

    @mcp.tool()
    async def br_e2e3_session_storage_set(key: str, value: str) -> dict[str, str]:
        """Dat 1 cap key-value vao window.sessionStorage."""
        page = await STATE.ensure_page()
        await page.evaluate("([k, v]) => sessionStorage.setItem(k, v)", [key, value])
        return {"key": key, "status": "set"}

    @mcp.tool()
    async def br_e2e3_session_storage_clear() -> dict[str, str]:
        """Xoa sach window.sessionStorage."""
        page = await STATE.ensure_page()
        await page.evaluate("() => sessionStorage.clear()")
        return {"status": "session_storage_cleared"}

    @mcp.tool()
    async def br_e2e3_list_indexeddb_names() -> list[dict[str, Any]]:
        """Liet ke ten cac co so du lieu IndexedDB tren origin hien tai."""
        page = await STATE.ensure_page()
        return await page.evaluate("async () => indexedDB.databases ? await indexedDB.databases() : []")

    @mcp.tool()
    async def br_e2e3_list_service_workers() -> list[dict[str, Any]]:
        """Kiem tra cac Service Worker dang dang ky tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""async () => {
            if (!navigator.serviceWorker) return [];
            const regs = await navigator.serviceWorker.getRegistrations();
            return regs.map(r => ({scope: r.scope, active: !!r.active, state: r.active?.state || ''}));
        }""")

    @mcp.tool()
    async def br_e2e3_list_cache_storage_keys() -> list[str]:
        """Liet ke ten cac bo nho dem CacheStorage (PWA) cua trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("async () => window.caches ? await caches.keys() : []")

    @mcp.tool()
    async def br_e2e3_list_frames() -> list[dict[str, str]]:
        """Liet ke tat ca frames (main frame + iframes) dang mo trong tab."""
        page = await STATE.ensure_page()
        return [{"name": f.name, "url": f.url[:180]} for f in page.frames]

    @mcp.tool()
    async def br_e2e3_go_back() -> dict[str, str]:
        """Quay lai trang truoc trong lich su tab."""
        page = await STATE.ensure_page()
        await page.go_back()
        return {"url": page.url}

    @mcp.tool()
    async def br_e2e3_go_forward() -> dict[str, str]:
        """Di tiep trang sau trong lich su tab."""
        page = await STATE.ensure_page()
        await page.go_forward()
        return {"url": page.url}

    @mcp.tool()
    async def br_e2e3_reload_hard() -> dict[str, str]:
        """Tai lai trang (reload) va cho load xong."""
        page = await STATE.ensure_page()
        await page.reload(wait_until="load")
        return {"url": page.url, "title": await page.title()}

    @mcp.tool()
    async def br_e2e3_open_new_tab(url: str) -> dict[str, Any]:
        """Mo 1 tab moi trong cung context va chuyen focus sang tab do."""
        page = await STATE.ensure_page()
        new_p = await page.context.new_page()
        await new_p.goto(url, wait_until="domcontentloaded", timeout=20000)
        STATE.page = new_p
        return {"url": new_p.url, "title": await new_p.title(), "total_tabs": len(page.context.pages)}

    @mcp.tool()
    async def br_e2e3_switch_tab(index: int = 0) -> dict[str, Any]:
        """Chuyen tab dang dieu khien theo chi so (0-indexed)."""
        page = await STATE.ensure_page()
        pages = page.context.pages
        if 0 <= index < len(pages):
            STATE.page = pages[index]
            await STATE.page.bring_to_front()
            return {"active_index": index, "url": STATE.page.url}
        return {"error": f"invalid_index (0..{len(pages)-1})"}

    @mcp.tool()
    async def br_e2e3_list_open_tabs() -> list[dict[str, Any]]:
        """Liet ke tat ca cac tab dang mo trong browser context."""
        page = await STATE.ensure_page()
        out = []
        for i, p in enumerate(page.context.pages):
            out.append({"index": i, "url": p.url, "title": await p.title()})
        return out

    @mcp.tool()
    async def br_e2e3_get_network_errors_only() -> list[dict[str, Any]]:
        """Loc rieng cac request mang bi loi HTTP >= 400 tu network_logs."""
        return [x for x in STATE.network_logs if int(x.get("status", 200)) >= 400][:40]

    @mcp.tool()
    async def br_e2e3_get_console_warnings_and_errors() -> list[dict[str, Any]]:
        """Loc rieng cac thong bao warning va error tu console_logs."""
        return [x for x in STATE.console_logs if x.get("type") in ("warning", "error")][:40]

    @mcp.tool()
    async def br_e2e3_filter_network_logs_by_url(substring: str) -> list[dict[str, Any]]:
        """Tim cac request mang trong network_logs co URL chua chuoi con (VD: '/api/')."""
        return [x for x in STATE.network_logs if substring.lower() in str(x.get("url", "")).lower()][:40]

    @mcp.tool()
    async def br_e2e3_count_requests_by_domain() -> dict[str, int]:
        """Thong ke so luong request mang theo tung ten mien (phat hien third-party trackers)."""
        from urllib.parse import urlparse
        counts: dict[str, int] = {}
        for x in STATE.network_logs:
            host = urlparse(x.get("url", "")).hostname or "unknown"
            counts[host] = counts.get(host, 0) + 1
        return dict(sorted(counts.items(), key=lambda kv: kv[1], reverse=True)[:25])

    @mcp.tool()
    async def br_e2e3_measure_goto_load_ms(url: str) -> dict[str, Any]:
        """Do tong thoi gian tai trang (ms) cho 1 URL tu luc goto den load."""
        import time
        page = await STATE.ensure_page()
        t0 = time.perf_counter()
        resp = await page.goto(url, wait_until="load", timeout=25000)
        ms = round((time.perf_counter() - t0) * 1000, 1)
        return {"url": page.url, "status": resp.status if resp else None, "load_ms": ms, "title": await page.title()}

    @mcp.tool()
    async def br_e2e3_check_element_text_equals(selector: str, expected: str) -> dict[str, Any]:
        """So sanh chinh xac innerText cua phan tu voi gia tri ky vong."""
        page = await STATE.ensure_page()
        actual = (await page.locator(selector).first.inner_text()).strip()
        return {"passed": actual == expected.strip(), "expected": expected, "actual": actual}

    @mcp.tool()
    async def br_e2e3_get_active_focused_element() -> dict[str, str]:
        """Xem phan tu nao dang giu focus ban phim (document.activeElement)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const e = document.activeElement; return e ? {tag: e.tagName, id: e.id || '', name: e.getAttribute('name') || '', text: (e.innerText || '').slice(0, 60)} : {}; }")

    @mcp.tool()
    async def br_e2e3_tab_key_focus_sequence(steps: int = 8) -> list[dict[str, str]]:
        """Nhan phim Tab N lan lien tiep va ghi lai thu tu focus ban phim (kiem thu Keyboard Accessibility)."""
        page = await STATE.ensure_page()
        seq = []
        for _ in range(max(1, min(steps, 25))):
            await page.keyboard.press("Tab")
            el = await page.evaluate("() => { const e = document.activeElement; return e ? {tag: e.tagName, id: e.id || '', text: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 40)} : {}; }")
            seq.append(el)
        return seq

    @mcp.tool()
    async def br_e2e3_save_page_html_snapshot(output_html: str) -> dict[str, Any]:
        """Luu toan bo HTML da render (DOM sau JS) ra file cuc bo."""
        page = await STATE.ensure_page()
        content = await page.content()
        p = Path(output_html).expanduser().resolve()
        p.write_text(content, encoding="utf-8")
        return {"saved_to": str(p), "chars": len(content)}

    @mcp.tool()
    async def br_e2e3_get_window_navigator_info() -> dict[str, Any]:
        """Xem thong tin moi truong trinh duyet (language, platform, cookieEnabled, devicePixelRatio)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({lang: navigator.language, platform: navigator.platform, cookies: navigator.cookieEnabled, dpr: window.devicePixelRatio, online: navigator.onLine})")

    @mcp.tool()
    async def br_e2e3_eval_safe_expression(js_expression: str) -> Any:
        """Chay 1 bieu thuc JavaScript doc nhanh tren trang va tra ve ket qua JSON."""
        page = await STATE.ensure_page()
        return await page.evaluate(f"() => ({js_expression})")

    @mcp.tool()
    async def br_e2e3_scroll_to_percent(percent: int = 50) -> dict[str, int]:
        """Cuon trang den dung vi tri phan tram (0..100%) chieu cao trang."""
        page = await STATE.ensure_page()
        pct = max(0, min(percent, 100))
        y = await page.evaluate("(p) => { const target = Math.round((document.body.scrollHeight - window.innerHeight) * (p / 100)); window.scrollTo(0, target); return window.scrollY; }", pct)
        return {"percent": pct, "scroll_y": int(y)}

    @mcp.tool()
    async def br_e2e3_check_links_have_href() -> dict[str, int]:
        """Dem so the <a> bi thieu href hoac dung href='#' / 'javascript:void(0)'."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const links = Array.from(document.querySelectorAll('a'));
            const empty = links.filter(a => !a.getAttribute('href') || a.getAttribute('href') === '#' || a.getAttribute('href').startsWith('javascript:')).length;
            return {total_links: links.length, placeholder_or_empty_href: empty};
        }""")

    @mcp.tool()
    async def br_e2e3_run_smoke_test_url(url: str) -> dict[str, Any]:
        """Chay Smoke Test nhanh 1 lenh cho URL: mo trang, do thoi gian tai, kiem tra status 200, console errors va HTTP errors."""
        import time
        page = await STATE.ensure_page()
        STATE.console_logs.clear()
        STATE.network_logs.clear()
        t0 = time.perf_counter()
        resp = await page.goto(url, wait_until="load", timeout=25000)
        ms = round((time.perf_counter() - t0) * 1000, 1)
        c_errs = sum(1 for x in STATE.console_logs if x.get("type") == "error")
        h_errs = sum(1 for x in STATE.network_logs if int(x.get("status", 200)) >= 400)
        status = resp.status if resp else 0
        return {
            "url": page.url,
            "http_status": status,
            "load_ms": ms,
            "title": await page.title(),
            "console_errors": c_errs,
            "http_errors": h_errs,
            "passed": (200 <= status < 400) and c_errs == 0 and h_errs == 0,
        }

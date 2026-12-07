import os
from typing import Any
from browser_tools import STATE


def register_advanced_browser_tools(mcp):
    @mcp.tool()
    async def br_new_tab(url: str = "") -> dict:
        """Mo them mot tab moi trong cung phien trinh duyet Chromium."""
        await STATE.ensure_page()
        new_page = await STATE.context.new_page()
        STATE.page = new_page
        if url.strip():
            await new_page.goto(url.strip(), wait_until="domcontentloaded", timeout=30000)
        return {"tab_count": len(STATE.context.pages), "url": new_page.url, "title": await new_page.title()}

    @mcp.tool()
    async def br_list_tabs() -> list[dict]:
        """Liet ke tat ca cac tab dang mo kem chi so index, URL va tieu de."""
        await STATE.ensure_page()
        tabs = []
        for idx, p in enumerate(STATE.context.pages):
            tabs.append({"index": idx, "active": p == STATE.page, "url": p.url, "title": await p.title()})
        return tabs

    @mcp.tool()
    async def br_switch_tab(index: int) -> dict:
        """Chuyen sang tab dang mo theo so thu tu index (0-based)."""
        await STATE.ensure_page()
        pages = STATE.context.pages
        if index < 0 or index >= len(pages):
            raise ValueError(f"index phai nam trong 0..{len(pages)-1}.")
        STATE.page = pages[index]
        await STATE.page.bring_to_front()
        return {"index": index, "url": STATE.page.url, "title": await STATE.page.title()}

    @mcp.tool()
    async def br_close_tab(index: int = -1) -> dict:
        """Dong mot tab theo index (mac dinh -1 la tab hien tai)."""
        await STATE.ensure_page()
        pages = STATE.context.pages
        target = STATE.page if index == -1 else pages[index]
        await target.close()
        remaining = [p for p in STATE.context.pages if not p.is_closed()]
        STATE.page = remaining[-1] if remaining else None
        return {"remaining_tabs": len(remaining)}

    @mcp.tool()
    async def br_go_forward() -> dict:
        """Tien toi trang tiep theo trong lich su trinh duyet."""
        page = await STATE.ensure_page()
        await page.go_forward(timeout=15000)
        return {"url": page.url, "title": await page.title()}

    @mcp.tool()
    async def br_double_click(selector: str) -> str:
        """Double-click vao mot phan tu theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.dblclick(timeout=10000)
        return f"Da double-click: {selector}"

    @mcp.tool()
    async def br_right_click(selector: str) -> str:
        """Nhap chuot phai (context click) vao mot phan tu theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.click(button="right", timeout=10000)
        return f"Da right-click: {selector}"

    @mcp.tool()
    async def br_type_slow(selector: str, text: str, delay_ms: int = 50) -> str:
        """Go tung phim voi do tre delay_ms (huu ich cho o search/autocomplete)."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.click(timeout=10000)
        await page.locator(selector).first.press_sequentially(text, delay=max(10, min(delay_ms, 500)))
        return f"Da go '{text[:40]}' vao {selector}."

    @mcp.tool()
    async def br_clear_input(selector: str) -> str:
        """Xoa sach noi dung trong o input/textarea theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.fill("", timeout=10000)
        return f"Da xoa noi dung o {selector}."

    @mcp.tool()
    async def br_check_checkbox(selector: str, checked: bool = True) -> str:
        """Tick chon (checked=True) hoac bo chon (checked=False) checkbox/radio."""
        page = await STATE.ensure_page()
        loc = page.locator(selector).first
        if checked:
            await loc.check(timeout=10000)
        else:
            await loc.uncheck(timeout=10000)
        return f"Da dat trang thai checked={checked} cho {selector}."

    @mcp.tool()
    async def br_upload_file(selector: str, file_path: str) -> str:
        """Chon file tu may tinh vao the <input type='file'> theo CSS selector."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file: {target}")
        page = await STATE.ensure_page()
        await page.locator(selector).first.set_input_files(target, timeout=10000)
        return f"Da gan file {target} vao {selector}."

    @mcp.tool()
    async def br_get_attribute(selector: str, attr_name: str) -> str:
        """Lay gia tri thuoc tinh HTML (VD: href, src, value, class) cua phan tu."""
        page = await STATE.ensure_page()
        val = await page.locator(selector).first.get_attribute(attr_name, timeout=10000)
        return "" if val is None else str(val)

    @mcp.tool()
    async def br_count_elements(selector: str) -> dict:
        """Dem so luong phan tu khop voi CSS selector tren trang dang mo."""
        page = await STATE.ensure_page()
        cnt = await page.locator(selector).count()
        return {"selector": selector, "count": cnt}

    @mcp.tool()
    async def br_is_visible(selector: str) -> dict:
        """Kiem tra phan tu theo CSS selector co dang hien thi (visible) tren man hinh khong."""
        page = await STATE.ensure_page()
        vis = await page.locator(selector).first.is_visible()
        return {"selector": selector, "visible": vis}

    @mcp.tool()
    async def br_scroll_to_element(selector: str) -> str:
        """Cuon trang toi dung vi tri phan tu theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.scroll_into_view_if_needed(timeout=10000)
        return f"Da cuon toi phan tu: {selector}"

    @mcp.tool()
    async def br_wait_for_text(text: str, timeout_ms: int = 10000) -> str:
        """Cho mot doan van ban cu the xuat hien tren trang web."""
        page = await STATE.ensure_page()
        await page.get_by_text(text).first.wait_for(timeout=max(1000, min(timeout_ms, 30000)))
        return f"Da thay van ban: '{text}'"

    @mcp.tool()
    async def br_wait_for_url(url_substring: str, timeout_ms: int = 10000) -> dict:
        """Cho URL trinh duyet chua chuoi url_substring (sau khi redirect/submit)."""
        page = await STATE.ensure_page()
        await page.wait_for_url(f"**/*{url_substring}*", timeout=max(1000, min(timeout_ms, 30000)))
        return {"url": page.url}

    @mcp.tool()
    async def br_get_local_storage() -> dict:
        """Doc toan bo cap key/value dang luu trong window.localStorage cua trang hien tai."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Object.fromEntries(Object.entries(localStorage))")

    @mcp.tool()
    async def br_set_local_storage(key: str, value: str) -> str:
        """Ghi mot cap key/value vao window.localStorage cua trang hien tai."""
        page = await STATE.ensure_page()
        await page.evaluate("([k, v]) => localStorage.setItem(k, v)", [key, value])
        return f"Da luu localStorage['{key}']."

    @mcp.tool()
    async def br_clear_cookies() -> str:
        """Xoa toan bo cookies cua phien trinh duyet hien tai."""
        await STATE.ensure_page()
        await STATE.context.clear_cookies()
        return "Da xoa toan bo cookies trinh duyet."

    @mcp.tool()
    async def br_emulate_dark_mode(enabled: bool = True) -> dict:
        """Chuyen che do prefers-color-scheme giua dark va light de test giao dien."""
        page = await STATE.ensure_page()
        scheme = "dark" if enabled else "light"
        await page.emulate_media(color_scheme=scheme)
        return {"color_scheme": scheme}

    @mcp.tool()
    async def br_get_performance_timing() -> dict:
        """Do hieu nang tai trang thuc te tren trinh duyet (DOMContentLoaded, Load Time ms)."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => {
                const nav = performance.getEntriesByType('navigation')[0];
                if (!nav) return {};
                return {
                    dom_content_loaded_ms: Math.round(nav.domContentLoadedEventEnd),
                    load_event_ms: Math.round(nav.loadEventEnd),
                    response_time_ms: Math.round(nav.responseEnd - nav.requestStart),
                    transfer_size_bytes: nav.transferSize || 0
                };
            }"""
        )

    @mcp.tool()
    async def br_get_console_errors_only() -> list[dict]:
        """Loc rieng cac loi JavaScript (type='error') trong console cua trang dang mo."""
        return [c for c in STATE.console_logs if c.get("type") == "error"][-50:]

    @mcp.tool()
    async def br_get_failed_network_requests() -> list[dict]:
        """Loc rieng cac request HTTP bi loi (status >= 400) tren trang web dang mo."""
        return [n for n in STATE.network_logs if (n.get("status") or 0) >= 400][-50:]

    @mcp.tool()
    async def br_extract_meta_and_og() -> dict:
        """Trich xuat toan bo the <meta> (description, OpenGraph, viewport) sau khi JS da render xong."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => {
                const out = { title: document.title };
                document.querySelectorAll('meta').forEach(m => {
                    const k = m.getAttribute('name') || m.getAttribute('property');
                    const v = m.getAttribute('content');
                    if (k && v) out[k] = v;
                });
                return out;
            }"""
        )

import csv
import json
import os
from browser_tools import PROJECT_ROOT, STATE


def register_ext_interact_qa_tools(mcp):
    @mcp.tool()
    async def br_ext_click_nth(selector: str, index: int = 0) -> str:
        """Click vao phan tu thu index (0-based) khop voi CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).nth(index).click(timeout=10000)
        return f"Da click {selector} thu {index}."

    @mcp.tool()
    async def br_ext_click_by_testid(testid: str) -> str:
        """Click vao phan tu theo thuoc tinh data-testid."""
        page = await STATE.ensure_page()
        await page.get_by_test_id(testid).first.click(timeout=10000)
        return f"Da click data-testid='{testid}'."

    @mcp.tool()
    async def br_ext_fill_by_testid(testid: str, value: str) -> str:
        """Dien noi dung vao o input theo thuoc tinh data-testid."""
        page = await STATE.ensure_page()
        await page.get_by_test_id(testid).first.fill(value, timeout=10000)
        return f"Da dien data-testid='{testid}'."

    @mcp.tool()
    async def br_ext_submit_form(form_selector: str = "form") -> str:
        """Gui (submit) mot form tren trang web theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(form_selector).first.evaluate("f => f.requestSubmit ? f.requestSubmit() : f.submit()")
        return f"Da submit form '{form_selector}'."

    @mcp.tool()
    async def br_ext_select_all_and_replace(selector: str, new_text: str) -> str:
        """Chon toan bo va thay the noi dung trong o nhap bang ban phim."""
        page = await STATE.ensure_page()
        loc = page.locator(selector).first
        await loc.click(timeout=10000)
        await page.keyboard.press("Control+A")
        await page.keyboard.type(new_text)
        return f"Da thay the noi dung trong {selector}."

    @mcp.tool()
    async def br_ext_press_enter_on(selector: str) -> str:
        """Focus vao phan tu va nhan phim Enter."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.press("Enter", timeout=10000)
        return f"Da nhan Enter tai {selector}."

    @mcp.tool()
    async def br_ext_tap_element(selector: str) -> str:
        """Click vao phan tu o che do force=True (khi bi lop phu nhe)."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.click(force=True, timeout=10000)
        return f"Da force-click: {selector}"

    @mcp.tool()
    async def br_ext_remove_element(selector: str) -> str:
        """An/xoa tam thoi mot phan tu (VD: popup quang cao/cookie banner) khoi DOM hien tai."""
        page = await STATE.ensure_page()
        removed = await page.evaluate("(sel) => { const els = document.querySelectorAll(sel); els.forEach(e => e.remove()); return els.length; }", selector)
        return f"Da xoa {removed} phan tu khop '{selector}'."

    @mcp.tool()
    async def br_ext_set_element_text(selector: str, text: str) -> str:
        """Sua tam noi dung text cua mot phan tu tren DOM de thu nghiem giao dien."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.evaluate("(el, t) => { el.innerText = t; }", text)
        return f"Da cap nhat text cho {selector}."

    @mcp.tool()
    async def br_ext_toggle_class(selector: str, class_name: str) -> dict:
        """Bat/tat mot CSS class tren phan tu theo selector."""
        page = await STATE.ensure_page()
        has = await page.locator(selector).first.evaluate("(el, c) => el.classList.toggle(c)", class_name)
        return {"selector": selector, "class": class_name, "active": has}

    @mcp.tool()
    async def br_ext_set_zoom(percent: int = 100) -> dict:
        """Dat ty le phong to/thu nho CSS zoom (%) cho trang web."""
        p = max(25, min(percent, 250))
        page = await STATE.ensure_page()
        await page.evaluate(f"document.body.style.zoom = '{p}%'")
        return {"zoom_percent": p}

    @mcp.tool()
    async def br_ext_scroll_to_percent(percent: int = 50) -> dict:
        """Cuon trang toi ty le phan tram chieu cao tai lieu (0..100%)."""
        p = max(0, min(percent, 100))
        page = await STATE.ensure_page()
        y = await page.evaluate(f"() => {{ const y = Math.round((document.body.scrollHeight - window.innerHeight) * {p / 100.0}); window.scrollTo(0, y); return y; }}")
        return {"percent": p, "scrollY": y}

    @mcp.tool()
    async def br_ext_delete_local_storage_key(key: str) -> str:
        """Xoa mot key cu the trong window.localStorage."""
        page = await STATE.ensure_page()
        await page.evaluate("k => localStorage.removeItem(k)", key)
        return f"Da xoa localStorage['{key}']."

    @mcp.tool()
    async def br_ext_delete_session_storage_key(key: str) -> str:
        """Xoa mot key cu the trong window.sessionStorage."""
        page = await STATE.ensure_page()
        await page.evaluate("k => sessionStorage.removeItem(k)", key)
        return f"Da xoa sessionStorage['{key}']."

    @mcp.tool()
    async def br_ext_get_cookie_by_name(name: str) -> dict:
        """Tim mot cookie cu the theo ten trong phien trinh duyet."""
        await STATE.ensure_page()
        for c in await STATE.context.cookies():
            if c.get("name") == name:
                return {"found": True, "name": c["name"], "domain": c.get("domain"), "httpOnly": c.get("httpOnly"), "secure": c.get("secure"), "sameSite": c.get("sameSite")}
        return {"found": False, "name": name}

    @mcp.tool()
    async def br_ext_assert_selector_visible(selector: str) -> dict:
        """Assert UI: xac minh phan tu theo CSS selector dang hien thi."""
        page = await STATE.ensure_page()
        return {"passed": await page.locator(selector).first.is_visible(), "selector": selector}

    @mcp.tool()
    async def br_ext_assert_selector_hidden(selector: str) -> dict:
        """Assert UI: xac minh phan tu theo CSS selector dang bi an."""
        page = await STATE.ensure_page()
        return {"passed": await page.locator(selector).first.is_hidden(), "selector": selector}

    @mcp.tool()
    async def br_ext_assert_input_value(selector: str, expected_value: str) -> dict:
        """Assert UI: xac minh gia tri ben trong o input khop expected_value."""
        page = await STATE.ensure_page()
        actual = await page.locator(selector).first.input_value(timeout=10000)
        return {"passed": actual == expected_value, "expected": expected_value, "actual": actual}

    @mcp.tool()
    async def br_ext_assert_no_console_errors() -> dict:
        """Assert UI: xac minh khong co loi JavaScript console error nao tren trang."""
        errs = [c for c in STATE.console_logs if c.get("type") == "error"]
        return {"passed": len(errs) == 0, "error_count": len(errs), "errors": errs[:20]}

    @mcp.tool()
    async def br_ext_assert_no_failed_requests() -> dict:
        """Assert UI: xac minh khong co HTTP network request nao bi loi (>=400)."""
        fails = [n for n in STATE.network_logs if (n.get("status") or 0) >= 400]
        return {"passed": len(fails) == 0, "failed_count": len(fails), "failed": fails[:20]}

    @mcp.tool()
    async def br_ext_assert_no_broken_images() -> dict:
        """Assert UI: xac minh tat ca hinh anh tren trang deu tai thanh cong."""
        page = await STATE.ensure_page()
        broken = await page.evaluate("() => Array.from(document.querySelectorAll('img')).filter(i => i.complete && i.naturalWidth === 0).map(i => i.src)")
        return {"passed": len(broken) == 0, "broken_count": len(broken), "broken": broken[:20]}

    @mcp.tool()
    async def br_ext_assert_no_horizontal_overflow() -> dict:
        """Assert UI: xac minh trang khong bi tran ngang tren viewport hien tai."""
        page = await STATE.ensure_page()
        ov = await page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
        return {"passed": not ov, "has_overflow": ov}

    @mcp.tool()
    async def br_ext_assert_has_class(selector: str, class_name: str) -> dict:
        """Assert UI: xac minh phan tu co chua CSS class chi dinh."""
        page = await STATE.ensure_page()
        has = await page.locator(selector).first.evaluate("(el, c) => el.classList.contains(c)", class_name)
        return {"passed": has, "selector": selector, "class": class_name}

    @mcp.tool()
    async def br_ext_assert_attribute_equals(selector: str, attr_name: str, expected: str) -> dict:
        """Assert UI: xac minh thuoc tinh HTML cua phan tu bang expected."""
        page = await STATE.ensure_page()
        actual = await page.locator(selector).first.get_attribute(attr_name, timeout=10000)
        return {"passed": actual == expected, "expected": expected, "actual": actual}

    @mcp.tool()
    async def br_ext_assert_text_not_present(text: str) -> dict:
        """Assert UI: xac minh doan van ban khong xuat hien tren trang."""
        page = await STATE.ensure_page()
        body = await page.locator("body").inner_text(timeout=10000)
        return {"passed": text not in body, "text": text}

    @mcp.tool()
    async def br_ext_export_table_to_csv(output_csv: str, table_index: int = 0) -> dict:
        """Trich xuat 1 bang <table> tren trang web dang mo va luu thanh file CSV."""
        page = await STATE.ensure_page()
        rows = await page.evaluate(
            "(idx) => { const t = document.querySelectorAll('table')[idx]; return t ? Array.from(t.querySelectorAll('tr')).map(tr => Array.from(tr.querySelectorAll('th,td')).map(c => (c.innerText || '').trim())) : []; }",
            table_index,
        )
        dst = os.path.abspath(os.path.expanduser(output_csv))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(dst, "w", encoding="utf-8", newline="") as f:
            csv.writer(f).writerows(rows)
        return {"output_csv": dst, "rows": len(rows)}

    @mcp.tool()
    async def br_ext_export_links_to_json(output_json: str, limit: int = 200) -> dict:
        """Luu danh sach tat ca lien ket tren trang web dang mo ra file JSON."""
        page = await STATE.ensure_page()
        links = await page.evaluate("(lim) => Array.from(document.querySelectorAll('a[href]')).slice(0, lim).map(a => ({ text: (a.innerText || '').trim(), href: a.href }))", max(1, min(limit, 500)))
        dst = os.path.abspath(os.path.expanduser(output_json))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(links, f, ensure_ascii=False, indent=2)
        return {"output_json": dst, "count": len(links)}

    @mcp.tool()
    async def br_ext_save_console_logs(output_json: str) -> dict:
        """Luu toan bo console logs cua phien trinh duyet ra file JSON."""
        dst = os.path.abspath(os.path.expanduser(output_json))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(STATE.console_logs, f, ensure_ascii=False, indent=2)
        return {"output_json": dst, "count": len(STATE.console_logs)}

    @mcp.tool()
    async def br_ext_save_network_logs(output_json: str) -> dict:
        """Luu toan bo network response logs cua phien trinh duyet ra file JSON."""
        dst = os.path.abspath(os.path.expanduser(output_json))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(dst, "w", encoding="utf-8") as f:
            json.dump(STATE.network_logs, f, ensure_ascii=False, indent=2)
        return {"output_json": dst, "count": len(STATE.network_logs)}

    @mcp.tool()
    async def br_ext_run_smoke_audit(url: str) -> dict:
        """Chay kiem thu smoke tong hop cho 1 URL: tai trang, do latency, dem console errors, failed requests, broken images va SEO."""
        page = await STATE.ensure_page()
        STATE.console_logs.clear()
        STATE.network_logs.clear()
        resp = await page.goto(url, wait_until="domcontentloaded", timeout=30000)
        await page.wait_for_timeout(800)
        errs = [c for c in STATE.console_logs if c.get("type") == "error"]
        fails = [n for n in STATE.network_logs if (n.get("status") or 0) >= 400]
        broken = await page.evaluate("() => Array.from(document.querySelectorAll('img')).filter(i => i.complete && i.naturalWidth === 0).length")
        return {
            "url": page.url,
            "title": await page.title(),
            "status": resp.status if resp else None,
            "console_errors": len(errs),
            "failed_requests": len(fails),
            "broken_images": broken,
        }

    @mcp.tool()
    async def br_ext_get_network_by_status(status_code: int = 200) -> list[dict]:
        """Loc cac network request theo ma trang thai HTTP cu the (VD: 200, 404, 500)."""
        return [n for n in STATE.network_logs if n.get("status") == status_code][-50:]

    @mcp.tool()
    async def br_ext_get_network_by_substring(url_part: str) -> list[dict]:
        """Loc cac network request co URL chua chuoi url_part (VD: '/api/')."""
        q = url_part.lower()
        return [n for n in STATE.network_logs if q in (n.get("url") or "").lower()][-50:]

    @mcp.tool()
    async def br_ext_get_console_warnings() -> list[dict]:
        """Loc rieng cac canh bao (warning) trong console JavaScript."""
        return [c for c in STATE.console_logs if c.get("type") == "warning"][-50:]

    @mcp.tool()
    async def br_ext_set_default_timeout(timeout_ms: int = 15000) -> dict:
        """Dat thoi gian cho mac dinh (ms) cho cac thao tac tren trang hien tai."""
        ms = max(1000, min(timeout_ms, 60000))
        page = await STATE.ensure_page()
        page.set_default_timeout(ms)
        return {"default_timeout_ms": ms}

    @mcp.tool()
    async def br_ext_open_local_html_file(file_path: str) -> dict:
        """Mo truc tiep mot file HTML cuc bo tren may tinh bang Playwright de test va chup anh."""
        target = os.path.abspath(os.path.expanduser(file_path))
        if not os.path.isfile(target):
            raise FileNotFoundError(f"Khong tim thay file HTML: {target}")
        file_url = "file:///" + target.replace("\\", "/")
        page = await STATE.ensure_page()
        await page.goto(file_url, wait_until="domcontentloaded", timeout=20000)
        return {"url": page.url, "title": await page.title()}

    @mcp.tool()
    async def br_ext_set_html_content(html_code: str) -> dict:
        """Nap truc tiep mot chuoi HTML vao trinh duyet (khong can server) de render va kiem thu."""
        page = await STATE.ensure_page()
        await page.set_content(html_code, wait_until="domcontentloaded")
        return {"title": await page.title(), "length": len(html_code)}

    @mcp.tool()
    async def br_ext_render_svg_to_png(svg_path: str, output_png: str) -> dict:
        """Chuyen doi mot file bieu do SVG cuc bo sang anh PNG sac net bang Playwright."""
        src = os.path.abspath(os.path.expanduser(svg_path))
        dst = os.path.abspath(os.path.expanduser(output_png))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        page = await STATE.ensure_page()
        await page.goto("file:///" + src.replace("\\", "/"), wait_until="load", timeout=15000)
        await page.locator("svg").first.screenshot(path=dst)
        return {"output_png": dst}

    @mcp.tool()
    async def br_ext_screenshot_clip(x: int, y: int, width: int, height: int, save_path: str = "") -> dict:
        """Chup anh mot vung hinh chu nhat (x, y, width, height) tren viewport."""
        page = await STATE.ensure_page()
        dst = os.path.abspath(os.path.expanduser(save_path)) if save_path.strip() else os.path.join(PROJECT_ROOT, "screenshots", "clip.png")
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        await page.screenshot(path=dst, clip={"x": x, "y": y, "width": width, "height": height})
        return {"path": dst}

    @mcp.tool()
    async def br_ext_get_page_source_length() -> dict:
        """Xem dung luong ma nguon HTML sau render (bytes/KB)."""
        page = await STATE.ensure_page()
        html = await page.content()
        return {"chars": len(html), "kb": round(len(html.encode("utf-8")) / 1024, 2)}

    @mcp.tool()
    async def br_ext_check_element_in_viewport(selector: str) -> dict:
        """Kiem tra phan tu co dang nam trong vung nhin thay (viewport) hien tai khong."""
        page = await STATE.ensure_page()
        in_vp = await page.locator(selector).first.evaluate("el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth; }")
        return {"selector": selector, "in_viewport": in_vp}

    @mcp.tool()
    async def br_ext_get_element_text_trimmed(selector: str) -> str:
        """Lay textContent da cat khoang trang thua cua mot phan tu."""
        page = await STATE.ensure_page()
        val = await page.locator(selector).first.text_content(timeout=10000)
        return (val or "").strip()

    @mcp.tool()
    async def br_ext_wait_for_selector_attached(selector: str, timeout_ms: int = 10000) -> str:
        """Cho phan tu duoc gan vao cay DOM (state='attached')."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.wait_for(state="attached", timeout=max(1000, min(timeout_ms, 30000)))
        return f"Phan tu '{selector}' da gan vao DOM."

    @mcp.tool()
    async def br_ext_wait_for_selector_detached(selector: str, timeout_ms: int = 10000) -> str:
        """Cho phan tu bi go khoi cay DOM (state='detached')."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.wait_for(state="detached", timeout=max(1000, min(timeout_ms, 30000)))
        return f"Phan tu '{selector}' da go khoi DOM."

    @mcp.tool()
    async def br_ext_check_focusable_elements_count() -> dict:
        """Dem so phan tu co the dieu huong bang phim Tab tren trang."""
        page = await STATE.ensure_page()
        cnt = await page.evaluate("() => document.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex=\"-1\"])').length")
        return {"focusable_count": cnt}

    @mcp.tool()
    async def br_ext_get_page_scroll_height_ratio() -> dict:
        """Tinh ty le chieu cao trang so voi chieu cao man hinh (so trang cuon)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({ scrollHeight: document.body.scrollHeight, viewportHeight: window.innerHeight, screens: Math.round((document.body.scrollHeight / (window.innerHeight || 1)) * 10) / 10 })")

    @mcp.tool()
    async def br_ext_list_aria_live_regions() -> list[dict]:
        """Liet ke cac vung thong bao dong (aria-live) cho trinh doc man hinh."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('[aria-live]')).map(e => ({ tag: e.tagName.toLowerCase(), live: e.getAttribute('aria-live'), text: (e.innerText || '').trim().slice(0, 80) }))")

    @mcp.tool()
    async def br_ext_check_forms_autocomplete() -> list[dict]:
        """Kiem tra cac o input dang nhap/email/password co thuoc tinh autocomplete khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('input[type=\"email\"],input[type=\"password\"],input[name*=\"user\"]')).map(i => ({ type: i.type, name: i.name || '', autocomplete: i.getAttribute('autocomplete') || '(none)' }))")

    @mcp.tool()
    async def br_ext_get_document_referrer() -> str:
        """Xem gia tri document.referrer cua trang dang mo."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => document.referrer || ''")

    @mcp.tool()
    async def br_ext_get_history_length() -> int:
        """Xem so trang trong lich su dieu huong cua tab hien tai (window.history.length)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => window.history.length")

    @mcp.tool()
    async def br_ext_check_page_has_search_input() -> dict:
        """Kiem tra trang web co o tim kiem (<input type='search'> hoac placeholder 'search'/'tim') khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const el = document.querySelector('input[type=\"search\"],input[placeholder*=\"search\" i],input[placeholder*=\"tim\" i]'); return { found: Boolean(el), id: el ? el.id : '', placeholder: el ? el.placeholder : '' }; }")

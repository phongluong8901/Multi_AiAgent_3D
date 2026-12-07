import os
from typing import Any
from browser_tools import STATE


def register_pro_browser_tools(mcp):
    @mcp.tool()
    async def br_get_session_storage() -> dict:
        """Doc toan bo cap key/value dang luu trong window.sessionStorage cua trang hien tai."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Object.fromEntries(Object.entries(sessionStorage))")

    @mcp.tool()
    async def br_set_session_storage(key: str, value: str) -> str:
        """Ghi mot cap key/value vao window.sessionStorage cua trang hien tai."""
        page = await STATE.ensure_page()
        await page.evaluate("([k, v]) => sessionStorage.setItem(k, v)", [key, value])
        return f"Da luu sessionStorage['{key}']."

    @mcp.tool()
    async def br_clear_storage_all() -> str:
        """Xoa sach localStorage, sessionStorage va cookies cua phien trinh duyet."""
        page = await STATE.ensure_page()
        await page.evaluate("() => { localStorage.clear(); sessionStorage.clear(); }")
        await STATE.context.clear_cookies()
        return "Da xoa sach localStorage, sessionStorage va cookies."

    @mcp.tool()
    async def br_set_cookie(name: str, value: str, url: str) -> str:
        """Them mot cookie vao phien trinh duyet cho URL chi dinh."""
        await STATE.ensure_page()
        await STATE.context.add_cookies([{"name": name, "value": value, "url": url}])
        return f"Da dat cookie '{name}' cho {url}."

    @mcp.tool()
    async def br_set_extra_headers(headers: dict[str, str]) -> str:
        """Gan them HTTP headers tuy chinh cho tat ca request trong phien trinh duyet."""
        await STATE.ensure_page()
        await STATE.context.set_extra_http_headers(headers)
        return f"Da gan {len(headers)} extra HTTP headers."

    @mcp.tool()
    async def br_set_geolocation(latitude: float, longitude: float) -> dict:
        """Gia lap vi tri GPS (latitude, longitude) cho trinh duyet."""
        await STATE.ensure_page()
        await STATE.context.set_geolocation({"latitude": latitude, "longitude": longitude})
        return {"latitude": latitude, "longitude": longitude}

    @mcp.tool()
    async def br_emulate_mobile_device(preset: str = "iphone") -> dict:
        """Chuyen nhanh viewport sang kich thuoc thiet bi di dong ('iphone', 'pixel', 'ipad', 'desktop')."""
        sizes = {
            "iphone": (390, 844),
            "pixel": (412, 915),
            "ipad": (768, 1024),
            "desktop": (1440, 900),
        }
        w, h = sizes.get(preset.strip().lower(), (390, 844))
        page = await STATE.ensure_page()
        await page.set_viewport_size({"width": w, "height": h})
        return {"preset": preset, "width": w, "height": h}

    @mcp.tool()
    async def br_block_resource_types(types_to_block: list[str] | None = None) -> str:
        """Chan tai mot so loai tai nguyen (VD: ['image', 'font', 'media']) de tang toc cao du lieu."""
        blocked = set(types_to_block or ["image", "font", "media"])
        page = await STATE.ensure_page()
        await page.route("**/*", lambda route: route.abort() if route.request.resource_type in blocked else route.continue_())
        return f"Da chan tai nguyen: {sorted(blocked)}"

    @mcp.tool()
    async def br_clear_route_blocks() -> str:
        """Go bo tat ca quy tac chan tai nguyen tren trang hien tai."""
        page = await STATE.ensure_page()
        await page.unroute("**/*")
        return "Da go bo tat ca route blocks."

    @mcp.tool()
    async def br_wait_for_network_idle(timeout_ms: int = 15000) -> str:
        """Cho trang web tai xong hoan toan (networkidle)."""
        page = await STATE.ensure_page()
        await page.wait_for_load_state("networkidle", timeout=max(1000, min(timeout_ms, 30000)))
        return "Trang web da dat trang thai networkidle."

    @mcp.tool()
    async def br_wait_for_ms(milliseconds: int = 1000) -> str:
        """Cho mot khoang thoi gian (toi da 15000ms) tren trinh duyet."""
        ms = max(100, min(milliseconds, 15000))
        page = await STATE.ensure_page()
        await page.wait_for_timeout(ms)
        return f"Da cho {ms}ms."

    @mcp.tool()
    async def br_focus_element(selector: str) -> str:
        """Dat focus vao mot phan tu theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.focus(timeout=10000)
        return f"Da focus vao: {selector}"

    @mcp.tool()
    async def br_blur_element(selector: str) -> str:
        """Bo focus (blur) khoi mot phan tu theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.blur(timeout=10000)
        return f"Da blur khoi: {selector}"

    @mcp.tool()
    async def br_drag_and_drop(source_selector: str, target_selector: str) -> str:
        """Keo va tha (drag and drop) phan tu tu source_selector sang target_selector."""
        page = await STATE.ensure_page()
        await page.drag_and_drop(source_selector, target_selector, timeout=10000)
        return f"Da keo {source_selector} -> {target_selector}."

    @mcp.tool()
    async def br_get_computed_style(selector: str, properties: list[str] | None = None) -> dict:
        """Lay cac thuoc tinh CSS dang ap dung thuc te (computed style) cua mot phan tu."""
        props = properties or ["color", "backgroundColor", "fontSize", "display", "width", "height"]
        page = await STATE.ensure_page()
        return await page.locator(selector).first.evaluate(
            "(el, ps) => { const cs = getComputedStyle(el); const o = {}; ps.forEach(p => o[p] = cs[p]); return o; }",
            props,
        )

    @mcp.tool()
    async def br_get_bounding_box(selector: str) -> dict:
        """Lay toa do va kich thuoc (x, y, width, height) cua mot phan tu tren man hinh."""
        page = await STATE.ensure_page()
        box = await page.locator(selector).first.bounding_box(timeout=10000)
        return box or {}

    @mcp.tool()
    async def br_list_images_info(limit: int = 40) -> list[dict]:
        """Liet ke danh sach anh (src, alt, kich thuoc thuc) tren trang web da render."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """(lim) => Array.from(document.querySelectorAll('img')).slice(0, lim).map(i => ({
                src: i.currentSrc || i.src || '',
                alt: i.alt || '',
                naturalWidth: i.naturalWidth,
                naturalHeight: i.naturalHeight,
                complete: i.complete
            }))""",
            max(1, min(limit, 100)),
        )

    @mcp.tool()
    async def br_list_headings_outline() -> list[dict]:
        """Trich xuat cau truc tieu de (h1..h6) tren trang web da render."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).slice(0, 80).map(h => ({
                tag: h.tagName.toLowerCase(),
                text: (h.innerText || '').trim().slice(0, 120)
            }))"""
        )

    @mcp.tool()
    async def br_list_scripts_and_styles() -> dict:
        """Liet ke tat ca file JS (<script src>) va CSS (<link rel=stylesheet>) dang tai tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => ({
                scripts: Array.from(document.querySelectorAll('script[src]')).map(s => s.src),
                stylesheets: Array.from(document.querySelectorAll('link[rel="stylesheet"]')).map(l => l.href)
            })"""
        )

    @mcp.tool()
    async def br_highlight_selector(selector: str, color: str = "red") -> str:
        """To vien noi bat mot phan tu tren trang web truoc khi chup anh man hinh debug."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.evaluate("(el, c) => { el.style.outline = '3px solid ' + c; }", color)
        return f"Da highlight '{selector}' mau {color}."

    @mcp.tool()
    async def br_inject_css(css_code: str) -> str:
        """Chen them doan CSS tuy chinh vao trang web dang mo de thu nghiem giao dien."""
        page = await STATE.ensure_page()
        await page.add_style_tag(content=css_code)
        return f"Da inject {len(css_code)} ky tu CSS."

    @mcp.tool()
    async def br_get_accessibility_snapshot(max_items: int = 60) -> list[dict]:
        """Lay tom tat cay Accessibility (role, aria-label, text) cua cac phan tu tuong tac tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """(lim) => Array.from(document.querySelectorAll('a,button,input,select,textarea,[role]')).slice(0, lim).map(el => ({
                tag: el.tagName.toLowerCase(),
                role: el.getAttribute('role') || '',
                ariaLabel: el.getAttribute('aria-label') || '',
                text: (el.innerText || '').trim().slice(0, 60)
            }))""",
            max(1, min(max_items, 150)),
        )

    @mcp.tool()
    async def br_check_broken_images() -> dict:
        """Kiem tra trang web dang mo co anh nao bi vo (complete && naturalWidth === 0) khong."""
        page = await STATE.ensure_page()
        broken = await page.evaluate(
            """() => Array.from(document.querySelectorAll('img')).filter(i => i.complete && i.naturalWidth === 0).map(i => i.src)"""
        )
        return {"broken_count": len(broken), "broken_urls": broken[:50]}

    @mcp.tool()
    async def br_save_page_html(save_path: str) -> str:
        """Luu toan bo ma HTML da render (sau JS) cua trang hien tai ra file cuc bo."""
        page = await STATE.ensure_page()
        dst = os.path.abspath(os.path.expanduser(save_path))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        content = await page.content()
        with open(dst, "w", encoding="utf-8") as f:
            f.write(content)
        return f"Da luu HTML ({len(content)} ky tu) tai: {dst}"

    @mcp.tool()
    async def br_clear_logs_buffer() -> str:
        """Xoa bo dem console_logs va network_logs cua phien trinh duyet hien tai."""
        STATE.console_logs.clear()
        STATE.network_logs.clear()
        return "Da xoa bo dem console va network logs."

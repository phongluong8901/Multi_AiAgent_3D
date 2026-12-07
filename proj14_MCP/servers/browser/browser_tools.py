import os
from datetime import datetime
from typing import Any

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(BASE_DIR, "..", ".."))


class _BrowserState:
    def __init__(self):
        self.pw = None
        self.browser = None
        self.context = None
        self.page = None
        self.console_logs: list[dict] = []
        self.network_logs: list[dict] = []

    async def ensure_page(self):
        if self.page is not None and not self.page.is_closed():
            return self.page
        from playwright.async_api import async_playwright

        self.pw = await async_playwright().start()
        self.browser = await self.pw.chromium.launch(headless=True)
        self.context = await self.browser.new_context(viewport={"width": 1280, "height": 800})
        self.page = await self.context.new_page()
        self.console_logs.clear()
        self.network_logs.clear()

        self.page.on(
            "console",
            lambda msg: self.console_logs.append({"type": msg.type, "text": msg.text[:300]}),
        )
        self.page.on(
            "response",
            lambda res: self.network_logs.append({"status": res.status, "url": res.url[:200]}),
        )
        return self.page

    async def close(self):
        if self.browser is not None:
            await self.browser.close()
        if self.pw is not None:
            await self.pw.stop()
        self.pw = self.browser = self.context = self.page = None


STATE = _BrowserState()


def _default_output(prefix: str, ext: str) -> str:
    out_dir = os.path.join(PROJECT_ROOT, "screenshots")
    os.makedirs(out_dir, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    return os.path.join(out_dir, f"{prefix}_{ts}.{ext}")


def register_browser_tools(mcp):
    @mcp.tool()
    async def br_goto(url: str, wait_until: str = "domcontentloaded") -> dict:
        """Mo mot URL bang trinh duyet Chromium (Playwright) va tra ve tieu de + status."""
        page = await STATE.ensure_page()
        resp = await page.goto(url, wait_until=wait_until, timeout=30000)
        return {"url": page.url, "title": await page.title(), "status": resp.status if resp else None}

    @mcp.tool()
    async def br_get_page_info() -> dict:
        """Xem URL, tieu de va kich thuoc viewport cua trang dang mo."""
        page = await STATE.ensure_page()
        return {"url": page.url, "title": await page.title(), "viewport": page.viewport_size}

    @mcp.tool()
    async def br_get_text(selector: str = "body", max_chars: int = 12000) -> str:
        """Lay noi dung van ban hien thi cua trang hoac mot CSS selector cu the."""
        page = await STATE.ensure_page()
        txt = await page.locator(selector).first.inner_text(timeout=10000)
        return txt[:max_chars]

    @mcp.tool()
    async def br_get_html(selector: str = "body", max_chars: int = 15000) -> str:
        """Lay ma HTML da render (sau khi chay JS) cua trang hoac mot CSS selector."""
        page = await STATE.ensure_page()
        html = await page.locator(selector).first.inner_html(timeout=10000)
        return html[:max_chars]

    @mcp.tool()
    async def br_screenshot(save_path: str = "", full_page: bool = False) -> dict:
        """Chup anh trang web dang mo va luu thanh file PNG (mac dinh trong screenshots/)."""
        page = await STATE.ensure_page()
        dst = os.path.abspath(os.path.expanduser(save_path)) if save_path.strip() else _default_output("web", "png")
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        await page.screenshot(path=dst, full_page=full_page)
        return {"path": dst, "url": page.url, "full_page": full_page}

    @mcp.tool()
    async def br_screenshot_element(selector: str, save_path: str = "") -> dict:
        """Chup anh rieng mot phan tu tren trang web theo CSS selector."""
        page = await STATE.ensure_page()
        dst = os.path.abspath(os.path.expanduser(save_path)) if save_path.strip() else _default_output("elem", "png")
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        await page.locator(selector).first.screenshot(path=dst, timeout=10000)
        return {"path": dst, "selector": selector}

    @mcp.tool()
    async def br_click(selector: str) -> str:
        """Click vao mot nut/link/phan tu tren trang web theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.click(timeout=10000)
        return f"Da click: {selector} (URL hien tai: {page.url})"

    @mcp.tool()
    async def br_fill(selector: str, value: str) -> str:
        """Dien noi dung vao o input/textarea theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.fill(value, timeout=10000)
        return f"Da dien gia tri vao {selector}."

    @mcp.tool()
    async def br_press_key(key: str) -> str:
        """Nhan mot phim tren trinh duyet (VD: 'Enter', 'Escape', 'Tab', 'ArrowDown')."""
        page = await STATE.ensure_page()
        await page.keyboard.press(key)
        return f"Da nhan phim: {key}"

    @mcp.tool()
    async def br_select_option(selector: str, value: str) -> str:
        """Chon mot gia tri trong the <select> theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.select_option(value, timeout=10000)
        return f"Da chon '{value}' tai {selector}."

    @mcp.tool()
    async def br_hover(selector: str) -> str:
        """Di chuot (hover) len mot phan tu theo CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.hover(timeout=10000)
        return f"Da hover: {selector}"

    @mcp.tool()
    async def br_scroll(direction: str = "down", pixels: int = 800) -> str:
        """Cuon trang web len ('up') hoac xuong ('down') theo so pixel."""
        page = await STATE.ensure_page()
        dy = -abs(pixels) if direction.strip().lower() == "up" else abs(pixels)
        await page.evaluate(f"window.scrollBy(0, {dy})")
        return f"Da cuon trang {direction} {abs(pixels)}px."

    @mcp.tool()
    async def br_wait_for_selector(selector: str, timeout_ms: int = 10000) -> str:
        """Cho mot phan tu xuat hien tren trang web theo CSS selector."""
        page = await STATE.ensure_page()
        await page.wait_for_selector(selector, timeout=max(1000, min(timeout_ms, 30000)))
        return f"Phan tu '{selector}' da xuat hien."

    @mcp.tool()
    async def br_go_back() -> dict:
        """Quay lai trang truoc do trong lich su trinh duyet."""
        page = await STATE.ensure_page()
        await page.go_back(timeout=15000)
        return {"url": page.url, "title": await page.title()}

    @mcp.tool()
    async def br_reload() -> dict:
        """Tai lai (refresh) trang web dang mo."""
        page = await STATE.ensure_page()
        await page.reload(timeout=20000)
        return {"url": page.url, "title": await page.title()}

    @mcp.tool()
    async def br_list_links(limit: int = 50) -> list[dict]:
        """Liet ke danh sach cac lien ket (<a href>) tren trang web da render."""
        page = await STATE.ensure_page()
        links = await page.evaluate(
            """(lim) => Array.from(document.querySelectorAll('a[href]')).slice(0, lim).map(a => ({
                text: (a.innerText || '').trim().slice(0, 80),
                href: a.href
            }))""",
            max(1, min(limit, 150)),
        )
        return links

    @mcp.tool()
    async def br_list_inputs_and_forms() -> list[dict]:
        """Liet ke cac o input, textarea, select va button tren trang web (tien tu dong hoa & test UI)."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => Array.from(document.querySelectorAll('input, textarea, select, button')).slice(0, 80).map(el => ({
                tag: el.tagName.toLowerCase(),
                type: el.type || '',
                id: el.id || '',
                name: el.name || '',
                placeholder: el.placeholder || '',
                text: (el.innerText || '').trim().slice(0, 60)
            }))"""
        )

    @mcp.tool()
    async def br_extract_tables(max_tables: int = 5) -> list[list[list[str]]]:
        """Trich xuat du lieu tu cac the <table> tren trang web thanh mang 2 chieu."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """(maxT) => Array.from(document.querySelectorAll('table')).slice(0, maxT).map(t =>
                Array.from(t.querySelectorAll('tr')).slice(0, 50).map(tr =>
                    Array.from(tr.querySelectorAll('th, td')).map(c => (c.innerText || '').trim())
                )
            )""",
            max(1, min(max_tables, 15)),
        )

    @mcp.tool()
    async def br_eval_js(expression: str) -> Any:
        """Thuc thi mot bieu thuc JavaScript tren trang web dang mo va tra ve ket qua."""
        page = await STATE.ensure_page()
        return await page.evaluate(expression)

    @mcp.tool()
    async def br_get_console_logs(limit: int = 50) -> list[dict]:
        """Xem cac dong console log/error/warning cua JavaScript tren trang web dang mo."""
        return STATE.console_logs[-max(1, min(limit, 200)) :]

    @mcp.tool()
    async def br_get_network_requests(limit: int = 50) -> list[dict]:
        """Xem danh sach HTTP network responses (status + URL) duoc trang web goi gan nhat."""
        return STATE.network_logs[-max(1, min(limit, 200)) :]

    @mcp.tool()
    async def br_get_cookies() -> list[dict]:
        """Xem danh sach cookies cua phien trinh duyet hien tai."""
        await STATE.ensure_page()
        cookies = await STATE.context.cookies()
        return [
            {
                "name": c.get("name", ""),
                "domain": c.get("domain", ""),
                "httpOnly": c.get("httpOnly", False),
                "secure": c.get("secure", False),
                "sameSite": c.get("sameSite", ""),
            }
            for c in cookies
        ]

    @mcp.tool()
    async def br_set_viewport(width: int = 1280, height: int = 800) -> dict:
        """Doi kich thuoc man hinh trinh duyet (VD: 390x844 cho mobile, 1440x900 cho desktop)."""
        page = await STATE.ensure_page()
        await page.set_viewport_size({"width": width, "height": height})
        return {"width": width, "height": height}

    @mcp.tool()
    async def br_export_pdf(save_path: str = "") -> dict:
        """Xuat trang web dang mo thanh file PDF."""
        page = await STATE.ensure_page()
        dst = os.path.abspath(os.path.expanduser(save_path)) if save_path.strip() else _default_output("page", "pdf")
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        await page.pdf(path=dst, format="A4")
        return {"path": dst, "url": page.url}

    @mcp.tool()
    async def br_close_session() -> str:
        """Dong phien trinh duyet Chromium de giai phong RAM."""
        await STATE.close()
        return "Da dong phien trinh duyet Playwright."

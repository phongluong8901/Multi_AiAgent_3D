import os
from datetime import datetime
from browser_tools import PROJECT_ROOT, STATE


def register_automation_qa_browser_tools(mcp):
    @mcp.tool()
    async def br_click_by_text(text: str, exact: bool = False) -> str:
        """Click vao phan tu chua doan van ban hien thi (khong can biet CSS selector)."""
        page = await STATE.ensure_page()
        await page.get_by_text(text, exact=exact).first.click(timeout=10000)
        return f"Da click vao text '{text}' (URL: {page.url})"

    @mcp.tool()
    async def br_click_by_role(role: str, name: str) -> str:
        """Click vao phan tu theo ARIA role va ten (VD: role='button', name='Gui')."""
        page = await STATE.ensure_page()
        await page.get_by_role(role, name=name).first.click(timeout=10000)
        return f"Da click {role} '{name}'."

    @mcp.tool()
    async def br_fill_by_placeholder(placeholder: str, value: str) -> str:
        """Dien noi dung vao o input tim theo placeholder."""
        page = await STATE.ensure_page()
        await page.get_by_placeholder(placeholder).first.fill(value, timeout=10000)
        return f"Da dien vao o co placeholder '{placeholder}'."

    @mcp.tool()
    async def br_fill_by_label(label_text: str, value: str) -> str:
        """Dien noi dung vao o input tim theo nhan <label>."""
        page = await STATE.ensure_page()
        await page.get_by_label(label_text).first.fill(value, timeout=10000)
        return f"Da dien vao o co label '{label_text}'."

    @mcp.tool()
    async def br_press_shortcut(shortcut: str) -> str:
        """Nhan to hop phim tren trinh duyet (VD: 'Control+A', 'Control+C', 'Shift+Tab')."""
        page = await STATE.ensure_page()
        await page.keyboard.press(shortcut)
        return f"Da nhan to hop phim: {shortcut}"

    @mcp.tool()
    async def br_mouse_move(x: int, y: int) -> str:
        """Di chuyen con tro chuot toi toa do (x, y) tren viewport."""
        page = await STATE.ensure_page()
        await page.mouse.move(x, y)
        return f"Da di chuyen chuot toi ({x}, {y})."

    @mcp.tool()
    async def br_mouse_click_xy(x: int, y: int) -> str:
        """Click chuot trai tai toa do (x, y) tren viewport."""
        page = await STATE.ensure_page()
        await page.mouse.click(x, y)
        return f"Da click tai ({x}, {y})."

    @mcp.tool()
    async def br_mouse_wheel(delta_x: int = 0, delta_y: int = 500) -> str:
        """Cuon banh xe chuot theo delta_x, delta_y."""
        page = await STATE.ensure_page()
        await page.mouse.wheel(delta_x, delta_y)
        return f"Da cuon mouse wheel ({delta_x}, {delta_y})."

    @mcp.tool()
    async def br_wait_for_load_state(state: str = "load", timeout_ms: int = 15000) -> str:
        """Cho trang dat trang thai tai ('load', 'domcontentloaded', 'networkidle')."""
        st = state if state in {"load", "domcontentloaded", "networkidle"} else "load"
        page = await STATE.ensure_page()
        await page.wait_for_load_state(st, timeout=max(1000, min(timeout_ms, 30000)))
        return f"Trang da dat trang thai: {st}"

    @mcp.tool()
    async def br_wait_for_selector_hidden(selector: str, timeout_ms: int = 10000) -> str:
        """Cho mot phan tu (VD: loading spinner) bien mat khoi man hinh."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.wait_for(state="hidden", timeout=max(1000, min(timeout_ms, 30000)))
        return f"Phan tu '{selector}' da an."

    @mcp.tool()
    async def br_wait_for_function(js_expression: str, timeout_ms: int = 10000) -> str:
        """Cho mot bieu thuc JavaScript tra ve truthy tren trang web."""
        page = await STATE.ensure_page()
        await page.wait_for_function(js_expression, timeout=max(1000, min(timeout_ms, 30000)))
        return "Dieu kien JS da thoa man."

    @mcp.tool()
    async def br_set_offline_mode(offline: bool = True) -> dict:
        """Gia lap mat mang (offline=True) hoac co mang lai de test che do offline/PWA."""
        await STATE.ensure_page()
        await STATE.context.set_offline(offline)
        return {"offline": offline}

    @mcp.tool()
    async def br_emulate_reduced_motion(enabled: bool = True) -> dict:
        """Bat/tat che do prefers-reduced-motion de kiem thu kha nang tiep can (Accessibility)."""
        page = await STATE.ensure_page()
        val = "reduce" if enabled else "no-preference"
        await page.emulate_media(reduced_motion=val)
        return {"reduced_motion": val}

    @mcp.tool()
    async def br_emulate_print_media(enabled: bool = True) -> dict:
        """Chuyen che do media='print' hoac 'screen' de xem truoc giao dien khi in/xuat PDF."""
        page = await STATE.ensure_page()
        m = "print" if enabled else "screen"
        await page.emulate_media(media=m)
        return {"media": m}

    @mcp.tool()
    async def br_add_init_script(js_code: str) -> str:
        """Gan doan JS tu dong chay truoc moi trang moi tai trong context hien tai."""
        await STATE.ensure_page()
        await STATE.context.add_init_script(js_code)
        return f"Da them init script ({len(js_code)} ky tu)."

    @mcp.tool()
    async def br_get_window_vars(var_names: list[str]) -> dict:
        """Doc gia tri cua cac bien toan cuc tren doi tuong window (VD: ['__NEXT_DATA__', 'navigator.userAgent'])."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """(names) => {
                const out = {};
                names.forEach(n => {
                    try {
                        let cur = window;
                        for (const p of n.split('.')) cur = cur[p];
                        out[n] = typeof cur === 'object' ? JSON.stringify(cur).slice(0, 500) : String(cur);
                    } catch (e) { out[n] = null; }
                });
                return out;
            }""",
            var_names[:20],
        )

    @mcp.tool()
    async def br_get_dom_node_count() -> dict:
        """Dem tong so node DOM tren trang (canh bao neu > 1500 node theo tieu chuan Lighthouse)."""
        page = await STATE.ensure_page()
        cnt = await page.evaluate("() => document.getElementsByTagName('*').length")
        return {"dom_node_count": cnt, "lighthouse_warning": cnt > 1500}

    @mcp.tool()
    async def br_get_font_families_used() -> list[str]:
        """Liet ke cac font-family thuc te dang duoc su dung tren trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => {
                const s = new Set();
                Array.from(document.querySelectorAll('body,h1,h2,p,a,button')).slice(0, 80).forEach(el => {
                    s.add(getComputedStyle(el).fontFamily);
                });
                return Array.from(s);
            }"""
        )

    @mcp.tool()
    async def br_get_color_palette_live() -> dict:
        """Trich xuat cac mau chu va mau nen thuc te dang hien thi tren trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => {
                const bg = new Set(), fg = new Set();
                Array.from(document.querySelectorAll('body,header,main,section,button,a,h1,p')).slice(0, 100).forEach(el => {
                    const cs = getComputedStyle(el);
                    if (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') bg.add(cs.backgroundColor);
                    if (cs.color) fg.add(cs.color);
                });
                return { background_colors: Array.from(bg).slice(0, 20), text_colors: Array.from(fg).slice(0, 20) };
            }"""
        )

    @mcp.tool()
    async def br_assert_text_visible(text: str) -> dict:
        """Kiem thu UI (Assert): xac minh mot doan van ban dang hien thi tren man hinh."""
        page = await STATE.ensure_page()
        vis = await page.get_by_text(text).first.is_visible()
        return {"passed": vis, "text": text}

    @mcp.tool()
    async def br_assert_url_contains(substring: str) -> dict:
        """Kiem thu UI (Assert): xac minh URL hien tai co chua chuoi substring khong."""
        page = await STATE.ensure_page()
        return {"passed": substring in page.url, "expected_substring": substring, "actual_url": page.url}

    @mcp.tool()
    async def br_assert_element_count(selector: str, expected_count: int) -> dict:
        """Kiem thu UI (Assert): xac minh so luong phan tu khop CSS selector bang expected_count."""
        page = await STATE.ensure_page()
        actual = await page.locator(selector).count()
        return {"passed": actual == expected_count, "selector": selector, "expected": expected_count, "actual": actual}

    @mcp.tool()
    async def br_assert_title_contains(substring: str) -> dict:
        """Kiem thu UI (Assert): xac minh tieu de trang web co chua chuoi substring khong."""
        page = await STATE.ensure_page()
        title = await page.title()
        return {"passed": substring.lower() in title.lower(), "expected_substring": substring, "actual_title": title}

    @mcp.tool()
    async def br_capture_responsive_set(prefix: str = "resp") -> list[dict]:
        """Chup lien tiep 3 anh man hinh Responsive (mobile 390px, tablet 768px, desktop 1440px) vao screenshots/."""
        page = await STATE.ensure_page()
        out_dir = os.path.join(PROJECT_ROOT, "screenshots")
        os.makedirs(out_dir, exist_ok=True)
        ts = datetime.now().strftime("%Y%m%d_%H%M%S")
        saved = []
        for label, w, h in [("mobile", 390, 844), ("tablet", 768, 1024), ("desktop", 1440, 900)]:
            await page.set_viewport_size({"width": w, "height": h})
            path = os.path.join(out_dir, f"{prefix}_{label}_{ts}.png")
            await page.screenshot(path=path)
            saved.append({"device": label, "width": w, "height": h, "path": path})
        return saved

    @mcp.tool()
    async def br_get_session_summary() -> dict:
        """Xem tom tat trang thai phien trinh duyet Playwright (so tab, URL hien tai, so console/network logs)."""
        if STATE.page is None or STATE.page.is_closed():
            return {"active": False, "tabs": 0}
        return {
            "active": True,
            "tabs": len(STATE.context.pages) if STATE.context else 0,
            "url": STATE.page.url,
            "title": await STATE.page.title(),
            "console_logs": len(STATE.console_logs),
            "network_logs": len(STATE.network_logs),
        }

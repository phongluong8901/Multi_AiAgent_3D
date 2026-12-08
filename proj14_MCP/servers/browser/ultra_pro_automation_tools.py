import csv
import hashlib
import json
import time
from pathlib import Path
from typing import Any

from browser_tools import PROJECT_ROOT, STATE


def register_ultra_pro_automation_tools(mcp):
    @mcp.tool()
    async def br_pro3_batch_smoke_urls(urls: list[str]) -> list[dict[str, Any]]:
        """Chay Smoke Test hang loat cho danh sach URL (status, load_ms, title, console errors)."""
        page = await STATE.ensure_page()
        out = []
        for u in urls[:12]:
            STATE.console_logs.clear()
            t0 = time.perf_counter()
            try:
                r = await page.goto(u, wait_until="domcontentloaded", timeout=15000)
                out.append({"url": u, "status": r.status if r else 0, "ms": round((time.perf_counter() - t0) * 1000, 1), "title": await page.title(), "console_errs": sum(1 for x in STATE.console_logs if x.get("type") == "error")})
            except Exception as e:
                out.append({"url": u, "error": str(e)[:120]})
        return out

    @mcp.tool()
    async def br_pro3_export_table_to_csv(output_csv: str, table_index: int = 0) -> dict[str, Any]:
        """Trich xuat bang HTML <table> thu table_index tren trang va luu thanh file CSV."""
        page = await STATE.ensure_page()
        rows = await page.evaluate("""(idx) => {
            const t = document.querySelectorAll('table')[idx];
            if (!t) return [];
            return Array.from(t.querySelectorAll('tr')).map(r => Array.from(r.querySelectorAll('th,td')).map(c => c.innerText.trim()));
        }""", table_index)
        p = Path(output_csv).expanduser().resolve()
        with open(p, "w", encoding="utf-8", newline="") as f:
            csv.writer(f).writerows(rows)
        return {"output_csv": str(p), "rows": len(rows)}

    @mcp.tool()
    async def br_pro3_export_table_to_json(output_json: str, table_index: int = 0) -> dict[str, Any]:
        """Trich xuat bang HTML <table> thu table_index tren trang thanh file JSON."""
        page = await STATE.ensure_page()
        rows = await page.evaluate("""(idx) => {
            const t = document.querySelectorAll('table')[idx];
            if (!t) return [];
            return Array.from(t.querySelectorAll('tr')).map(r => Array.from(r.querySelectorAll('th,td')).map(c => c.innerText.trim()));
        }""", table_index)
        if len(rows) < 2:
            data = []
        else:
            hdr = rows[0]
            data = [dict(zip(hdr, r)) for r in rows[1:]]
        p = Path(output_json).expanduser().resolve()
        p.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        return {"output_json": str(p), "records": len(data)}

    @mcp.tool()
    async def br_pro3_dom_structure_hash() -> dict[str, Any]:
        """Tinh ma bam SHA-256 cua cau truc DOM hien tai de phat hien thay doi giao dien."""
        page = await STATE.ensure_page()
        skel = await page.evaluate("() => Array.from(document.querySelectorAll('*')).slice(0, 1500).map(e => e.tagName + ':' + (e.id || '')).join('|')")
        return {"url": page.url, "dom_hash": hashlib.sha256(skel.encode()).hexdigest()[:24]}

    @mcp.tool()
    async def br_pro3_js_heap_memory_info() -> dict[str, Any]:
        """Lay thong tin bo nho JS Heap (performance.memory) tren Chromium."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => performance.memory ? {used_mb: Number((performance.memory.usedJSHeapSize/1048576).toFixed(2)), total_mb: Number((performance.memory.totalJSHeapSize/1048576).toFixed(2))} : {supported: false}")

    @mcp.tool()
    async def br_pro3_check_form_validation_messages() -> list[dict[str, str]]:
        """Doc thong bao validation HTML5 (validationMessage) cua cac field khong hop le trong form."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('input,select,textarea')).filter(e => !e.checkValidity()).slice(0, 20).map(e => ({name: e.name || e.id || e.tagName, msg: e.validationMessage}))""")

    @mcp.tool()
    async def br_pro3_submit_form(selector: str = "form") -> dict[str, str]:
        """Gui (requestSubmit) mot form HTML theo selector."""
        page = await STATE.ensure_page()
        await page.evaluate("(s) => document.querySelector(s)?.requestSubmit()", selector)
        return {"submitted": selector}

    @mcp.tool()
    async def br_pro3_click_nth_match(selector: str, index: int = 0) -> dict[str, Any]:
        """Click phan tu thu index (0-indexed) khop CSS selector."""
        page = await STATE.ensure_page()
        await page.locator(selector).nth(max(0, index)).click()
        return {"selector": selector, "index": index}

    @mcp.tool()
    async def br_pro3_get_nth_text(selector: str, index: int = 0) -> str:
        """Lay innerText cua phan tu thu index khop selector."""
        page = await STATE.ensure_page()
        return (await page.locator(selector).nth(max(0, index)).inner_text()).strip()

    @mcp.tool()
    async def br_pro3_get_outer_html(selector: str, max_chars: int = 4000) -> str:
        """Lay ma HTML (outerHTML) cua phan tu dau tien khop selector."""
        page = await STATE.ensure_page()
        h = await page.evaluate("(s) => document.querySelector(s)?.outerHTML || ''", selector)
        return h[:max_chars]

    @mcp.tool()
    async def br_pro3_set_input_files(selector: str, file_paths: list[str]) -> dict[str, Any]:
        """Nap file cuc bo vao o <input type='file'> de test chuc nang upload."""
        page = await STATE.ensure_page()
        resolved = [str(Path(fp).expanduser().resolve()) for fp in file_paths]
        await page.locator(selector).first.set_input_files(resolved)
        return {"selector": selector, "files_set": len(resolved)}

    @mcp.tool()
    async def br_pro3_social_preview_simulator() -> dict[str, Any]:
        """Mo phong the chia se mang xa hoi (Title, Description, Image, URL) tu OpenGraph/Twitter/Title."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            title: document.querySelector('meta[property="og:title"]')?.content || document.title,
            description: document.querySelector('meta[property="og:description"]')?.content || document.querySelector('meta[name="description"]')?.content || '',
            image: document.querySelector('meta[property="og:image"]')?.content || null,
            url: document.querySelector('meta[property="og:url"]')?.content || location.href
        })""")

    @mcp.tool()
    async def br_pro3_check_robots_meta_directive() -> dict[str, Any]:
        """Kiem tra the <meta name='robots'> xem trang co bi noindex/nofollow khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const c = (document.querySelector('meta[name="robots"]')?.content || '').toLowerCase();
            return {content: c, noindex: c.includes('noindex'), nofollow: c.includes('nofollow')};
        }""")

    @mcp.tool()
    async def br_pro3_list_all_ids_on_page(limit: int = 60) -> list[str]:
        """Liet ke danh sach tat ca thuoc tinh id tren trang hien tai."""
        page = await STATE.ensure_page()
        return await page.evaluate("(lim) => Array.from(document.querySelectorAll('[id]')).map(e => e.id).filter(Boolean).slice(0, lim)", limit)

    @mcp.tool()
    async def br_pro3_list_all_testids() -> list[str]:
        """Liet ke tat ca gia tri data-testid co tren trang de viet Playwright E2E."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('[data-testid]')).map(e => e.getAttribute('data-testid')).slice(0, 80)")

    @mcp.tool()
    async def br_pro3_find_clickables_by_keyword(keyword: str) -> list[dict[str, str]]:
        """Tim nhanh nut/link co the click chua tu khoa chi dinh."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(kw) => {
            const low = kw.toLowerCase();
            return Array.from(document.querySelectorAll('a,button,[role="button"],input[type="submit"]'))
                .filter(e => (e.innerText || e.value || e.getAttribute('aria-label') || '').toLowerCase().includes(low))
                .slice(0, 20)
                .map(e => ({tag: e.tagName, text: (e.innerText || e.value || '').trim().slice(0, 60), id: e.id || ''}));
        }""", keyword)

    @mcp.tool()
    async def br_pro3_check_element_in_viewport(selector: str) -> dict[str, Any]:
        """Kiem tra phan tu khop selector co dang nam trong khung nhin viewport hien tai khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(s) => {
            const e = document.querySelector(s);
            if (!e) return {found: false};
            const r = e.getBoundingClientRect();
            return {found: true, in_viewport: r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth};
        }""", selector)

    @mcp.tool()
    async def br_pro3_get_page_selection_text() -> str:
        """Lay doan van ban dang duoc boi den (window.getSelection)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => String(window.getSelection() || '')")

    @mcp.tool()
    async def br_pro3_select_all_and_copy_text() -> str:
        """Lay toan bo van ban hien thi cua <main> hoac <body> (toi da 12000 ky tu)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => (document.querySelector('main')?.innerText || document.body?.innerText || '').slice(0, 12000)")

    @mcp.tool()
    async def br_pro3_check_document_ready_state() -> dict[str, Any]:
        """Kiem tra document.readyState va so luong anh chua tai xong."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({readyState: document.readyState, pending_images: Array.from(document.querySelectorAll('img')).filter(i => !i.complete).length})")

    @mcp.tool()
    async def br_pro3_list_window_globals_custom() -> list[str]:
        """Liet ke cac bien/SDK toan cuc phat hien duoc tren window (analytics, frameworks)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ['gtag','ga','fbq','hj','Sentry','Intercom','Stripe','__NEXT_DATA__','__NUXT__','Alpine','htmx'].filter(k => k in window)")

    @mcp.tool()
    async def br_pro3_check_iframe_count_and_origins() -> list[str]:
        """Liet ke cac origin cua cac the <iframe> nhung tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('iframe')).map(f => { try { return new URL(f.src).origin; } catch { return 'inline'; } })")

    @mcp.tool()
    async def br_pro3_count_words_per_heading_section() -> list[dict[str, Any]]:
        """Thong ke so tu trong tung <section> / <article> tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('section,article')).slice(0, 20).map((s, i) => ({index: i, heading: s.querySelector('h1,h2,h3')?.innerText?.trim().slice(0, 60) || '', words: (s.innerText || '').split(/\\s+/).filter(Boolean).length}))")

    @mcp.tool()
    async def br_pro3_check_css_stylesheet_rules_count() -> dict[str, int]:
        """Dem tong so stylesheet va tong so CSS rules dang nap tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            let rules = 0;
            for (const s of document.styleSheets) { try { rules += s.cssRules.length; } catch {} }
            return {stylesheets: document.styleSheets.length, accessible_rules: rules};
        }""")

    @mcp.tool()
    async def br_pro3_check_large_dom_subtrees() -> list[dict[str, Any]]:
        """Tim cac phan tu cha chua qua nhieu node con (> 100) gay cham render DOM."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('div,section,main,ul,table,tbody')).filter(e => e.children.length > 30).slice(0, 15).map(e => ({tag: e.tagName, id: e.id || '', direct_children: e.children.length}))""")

    @mcp.tool()
    async def br_pro3_toggle_dark_mode_and_screenshot(prefix: str = "theme") -> dict[str, str]:
        """Chup lien tiep 2 anh man hinh o che do Light va Dark mode de so sanh giao dien."""
        page = await STATE.ensure_page()
        ts = time.strftime("%Y%m%d_%H%M%S")
        p_light = str(Path(PROJECT_ROOT) / f"{prefix}_light_{ts}.png")
        p_dark = str(Path(PROJECT_ROOT) / f"{prefix}_dark_{ts}.png")
        await page.emulate_media(color_scheme="light")
        await page.screenshot(path=p_light)
        await page.emulate_media(color_scheme="dark")
        await page.screenshot(path=p_dark)
        await page.emulate_media(color_scheme="light")
        return {"light_screenshot": p_light, "dark_screenshot": p_dark}

    @mcp.tool()
    async def br_pro3_set_viewport_custom(width: int, height: int) -> dict[str, int]:
        """Dat kich thuoc viewport tuy chinh (width x height)."""
        page = await STATE.ensure_page()
        w, h = max(320, min(width, 3840)), max(320, min(height, 2160))
        await page.set_viewport_size({"width": w, "height": h})
        return {"width": w, "height": h}

    @mcp.tool()
    async def br_pro3_scroll_by_pixels(dx: int = 0, dy: int = 500) -> dict[str, int]:
        """Cuon trang tuong doi theo (dx, dy) pixel."""
        page = await STATE.ensure_page()
        pos = await page.evaluate("([x, y]) => { window.scrollBy(x, y); return {x: Math.round(window.scrollX), y: Math.round(window.scrollY)}; }", [dx, dy])
        return pos

    @mcp.tool()
    async def br_pro3_click_coordinates(x: int, y: int) -> dict[str, int]:
        """Click chuot tai toa do (x, y) tren viewport."""
        page = await STATE.ensure_page()
        await page.mouse.click(x, y)
        return {"clicked_x": x, "clicked_y": y}

    @mcp.tool()
    async def br_pro3_move_mouse(x: int, y: int) -> dict[str, int]:
        """Di chuyen con tro chuot toi toa do (x, y)."""
        page = await STATE.ensure_page()
        await page.mouse.move(x, y)
        return {"x": x, "y": y}

    @mcp.tool()
    async def br_pro3_keyboard_type_text(text: str) -> dict[str, int]:
        """Go chuoi ky tu truc tiep vao phan tu dang giu focus."""
        page = await STATE.ensure_page()
        await page.keyboard.type(text)
        return {"typed_chars": len(text)}

    @mcp.tool()
    async def br_pro3_wait_for_load_state(state: str = "load") -> dict[str, str]:
        """Cho trang dat trang thai load / domcontentloaded / networkidle."""
        page = await STATE.ensure_page()
        st = state if state in ("load", "domcontentloaded", "networkidle") else "load"
        await page.wait_for_load_state(st, timeout=20000)
        return {"state": st, "url": page.url}

    @mcp.tool()
    async def br_pro3_open_local_html_file(file_path: str) -> dict[str, Any]:
        """Mo truc tiep mot file .html cuc bo tren o dia bang giao thuc file:/// trong Chromium."""
        page = await STATE.ensure_page()
        p = Path(file_path).expanduser().resolve()
        url = p.as_uri()
        await page.goto(url, wait_until="load", timeout=15000)
        return {"url": url, "title": await page.title()}

    @mcp.tool()
    async def br_pro3_check_all_images_loaded() -> dict[str, int]:
        """Kiem tra trang thai tai cua toan bo anh <img> (loaded vs broken)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const imgs = Array.from(document.querySelectorAll('img'));
            const ok = imgs.filter(i => i.complete && i.naturalWidth > 0).length;
            return {total: imgs.length, loaded_ok: ok, broken_or_pending: imgs.length - ok};
        }""")

    @mcp.tool()
    async def br_pro3_extract_all_aria_labels() -> list[dict[str, str]]:
        """Liet ke cac phan tu co thuoc tinh aria-label tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('[aria-label]')).slice(0, 40).map(e => ({tag: e.tagName, aria_label: e.getAttribute('aria-label')}))")

    @mcp.tool()
    async def br_pro3_check_lang_and_title_present() -> dict[str, Any]:
        """Kiem tra nhanh trang co thuoc tinh html[lang] va <title> khac rong khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({lang: document.documentElement.lang || '', title: document.title || '', valid: !!(document.documentElement.lang && document.title)})")

    @mcp.tool()
    async def br_pro3_get_http_referrer_and_origin() -> dict[str, str]:
        """Lay location.origin, protocol, pathname va document.referrer."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({origin: location.origin, protocol: location.protocol, pathname: location.pathname, referrer: document.referrer})")

    @mcp.tool()
    async def br_pro3_count_third_party_scripts() -> dict[str, Any]:
        """Dem so the <script src> den tu ten mien ben thu ba."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const ext = Array.from(document.querySelectorAll('script[src]')).filter(s => { try { return new URL(s.src).hostname !== location.hostname; } catch { return false; } });
            return {third_party_scripts: ext.length, domains: Array.from(new Set(ext.map(s => new URL(s.src).hostname))).slice(0, 20)};
        }""")

    @mcp.tool()
    async def br_pro3_get_local_storage_keys() -> list[str]:
        """Liet ke danh sach ten cac key trong localStorage."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Object.keys(localStorage)")

    @mcp.tool()
    async def br_pro3_remove_local_storage_key(key: str) -> dict[str, str]:
        """Xoa 1 key cu the trong localStorage."""
        page = await STATE.ensure_page()
        await page.evaluate("(k) => localStorage.removeItem(k)", key)
        return {"removed": key}

    @mcp.tool()
    async def br_pro3_check_pwa_installability_hints() -> dict[str, Any]:
        """Kiem tra cac dieu kien co ban cua PWA (HTTPS, manifest link, serviceWorker API)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({is_https: location.protocol === 'https:', has_manifest: !!document.querySelector('link[rel=\"manifest\"]'), has_sw_api: 'serviceWorker' in navigator})")

    @mcp.tool()
    async def br_pro3_extract_structured_cards(card_selector: str = "article, .card", limit: int = 20) -> list[dict[str, str]]:
        """Trich xuat tieu de va mo ta cua cac the Card/Article tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""([sel, lim]) => Array.from(document.querySelectorAll(sel)).slice(0, lim).map(c => ({
            title: (c.querySelector('h1,h2,h3,h4')?.innerText || '').trim().slice(0, 100),
            text: (c.innerText || '').trim().slice(0, 200)
        }))""", [card_selector, limit])

    @mcp.tool()
    async def br_pro3_get_form_values_snapshot(form_selector: str = "form") -> dict[str, Any]:
        """Doc toan bo gia tri hien tai cua cac truong trong form."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(sel) => {
            const f = document.querySelector(sel);
            if (!f) return {error: 'form_not_found'};
            const out = {};
            f.querySelectorAll('input,select,textarea').forEach((e, i) => {
                const k = e.name || e.id || ('field_' + i);
                out[k] = e.type === 'checkbox' ? e.checked : e.value;
            });
            return out;
        }""", form_selector)

    @mcp.tool()
    async def br_pro3_reset_form(form_selector: str = "form") -> dict[str, str]:
        """Dat lai (reset) toan bo gia tri trong form HTML."""
        page = await STATE.ensure_page()
        await page.evaluate("(s) => document.querySelector(s)?.reset()", form_selector)
        return {"reset": form_selector}

    @mcp.tool()
    async def br_pro3_check_buttons_accessible_name() -> dict[str, Any]:
        """Kiem tra tat ca nut <button> co ten hien thi hoac aria-label hop le khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const btns = Array.from(document.querySelectorAll('button'));
            const bad = btns.filter(b => !(b.innerText.trim() || b.getAttribute('aria-label') || b.title)).length;
            return {total_buttons: btns.length, missing_name: bad};
        }""")

    @mcp.tool()
    async def br_pro3_get_console_log_counts_by_type() -> dict[str, int]:
        """Thong ke so luong log console theo loai (log, info, warning, error)."""
        c: dict[str, int] = {}
        for x in STATE.console_logs:
            t = str(x.get("type", "log"))
            c[t] = c.get(t, 0) + 1
        return c

    @mcp.tool()
    async def br_pro3_get_page_dimensions() -> dict[str, int]:
        """Lay kich thuoc tai lieu va viewport hien tai cua trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({innerW: window.innerWidth, innerH: window.innerHeight, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight})")

    @mcp.tool()
    async def br_pro3_set_page_zoom_css(percent: int = 100) -> dict[str, int]:
        """Thu nghiem phong to/thu nho giao dien (CSS zoom %) de kiem tra vo layout."""
        page = await STATE.ensure_page()
        pct = max(50, min(percent, 200))
        await page.evaluate("(p) => { document.body.style.zoom = p + '%'; }", pct)
        return {"zoom_percent": pct}

    @mcp.tool()
    async def br_pro3_close_extra_tabs() -> dict[str, int]:
        """Dong tat ca cac tab phu, chi giu lai tab dau tien."""
        page = await STATE.ensure_page()
        pages = page.context.pages
        closed = 0
        for p in pages[1:]:
            await p.close()
            closed += 1
        STATE.page = pages[0]
        return {"closed_tabs": closed, "remaining_tabs": len(page.context.pages)}

    @mcp.tool()
    async def br_pro3_full_webapp_release_gate(url: str) -> dict[str, Any]:
        """Chay cong kiem duyet truoc khi release Web App (HTTP status, console errors, mobile overflow, broken imgs, title/lang)."""
        page = await STATE.ensure_page()
        STATE.console_logs.clear()
        STATE.network_logs.clear()
        resp = await page.goto(url, wait_until="load", timeout=25000)
        desktop_check = await page.evaluate("""() => ({
            title: document.title,
            has_lang: !!document.documentElement.lang,
            broken_imgs: Array.from(document.querySelectorAll('img')).filter(i => i.complete && i.naturalWidth === 0).length,
            desktop_overflow: document.documentElement.scrollWidth > window.innerWidth
        })""")
        orig = page.viewport_size or {"width": 1280, "height": 800}
        await page.set_viewport_size({"width": 390, "height": 844})
        mobile_ov = await page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
        await page.set_viewport_size(orig)
        c_errs = sum(1 for x in STATE.console_logs if x.get("type") == "error")
        h_errs = sum(1 for x in STATE.network_logs if int(x.get("status", 200)) >= 400)
        passed = (resp is not None and 200 <= resp.status < 400) and c_errs == 0 and h_errs == 0 and desktop_check["broken_imgs"] == 0 and not mobile_ov
        return {"url": page.url, "status": resp.status if resp else 0, "console_errors": c_errs, "http_errors": h_errs, "mobile_overflow": bool(mobile_ov), **desktop_check, "release_gate_passed": passed}

import re
from browser_tools import STATE


def register_dom_audit_browser_tools(mcp):
    @mcp.tool()
    async def br_list_buttons(limit: int = 50) -> list[dict]:
        """Liet ke tat ca cac nut (<button>, role='button', input submit) tren trang dang mo."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """(lim) => Array.from(document.querySelectorAll('button, [role="button"], input[type="submit"]')).slice(0, lim).map(b => ({
                tag: b.tagName.toLowerCase(),
                id: b.id || '',
                text: (b.innerText || b.value || b.getAttribute('aria-label') || '').trim().slice(0, 80),
                disabled: Boolean(b.disabled)
            }))""",
            max(1, min(limit, 120)),
        )

    @mcp.tool()
    async def br_list_select_options(selector: str) -> list[dict]:
        """Liet ke tat ca cac tuy chon (<option>) ben trong mot the <select>."""
        page = await STATE.ensure_page()
        return await page.locator(selector).first.evaluate(
            "el => Array.from(el.options || []).map(o => ({ value: o.value, text: o.text, selected: o.selected }))"
        )

    @mcp.tool()
    async def br_list_checkboxes_radios() -> list[dict]:
        """Liet ke tat ca checkbox va radio button kem trang thai checked tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => Array.from(document.querySelectorAll('input[type="checkbox"], input[type="radio"]')).slice(0, 80).map(i => ({
                type: i.type, id: i.id || '', name: i.name || '', value: i.value || '', checked: Boolean(i.checked)
            }))"""
        )

    @mcp.tool()
    async def br_list_iframes() -> list[dict]:
        """Liet ke tat ca the <iframe> dang nhung tren trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            "() => Array.from(document.querySelectorAll('iframe')).map(f => ({ src: f.src || '', id: f.id || '', title: f.title || '' }))"
        )

    @mcp.tool()
    async def br_list_svgs_count() -> dict:
        """Dem so luong the <svg> va icon inline tren trang web."""
        page = await STATE.ensure_page()
        cnt = await page.locator("svg").count()
        return {"svg_count": cnt}

    @mcp.tool()
    async def br_list_videos_audios() -> dict:
        """Liet ke cac the <video> va <audio> dang co tren trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => ({
                videos: Array.from(document.querySelectorAll('video')).map(v => ({ src: v.currentSrc || v.src || '', paused: v.paused })),
                audios: Array.from(document.querySelectorAll('audio')).map(a => ({ src: a.currentSrc || a.src || '', paused: a.paused }))
            })"""
        )

    @mcp.tool()
    async def br_list_data_attributes(selector: str) -> dict:
        """Lay tat ca thuoc tinh data-* (dataset) cua mot phan tu theo CSS selector."""
        page = await STATE.ensure_page()
        return await page.locator(selector).first.evaluate("el => Object.assign({}, el.dataset)")

    @mcp.tool()
    async def br_get_element_text_all(selector: str, limit: int = 50) -> list[str]:
        """Lay noi dung van ban cua TAT CA cac phan tu khop voi CSS selector."""
        page = await STATE.ensure_page()
        texts = await page.locator(selector).all_inner_texts()
        return [t.strip() for t in texts[: max(1, min(limit, 150))]]

    @mcp.tool()
    async def br_get_inner_text_by_role(role: str, limit: int = 30) -> list[str]:
        """Lay danh sach text cua cac phan tu theo ARIA role (VD: 'button', 'link', 'heading', 'listitem')."""
        page = await STATE.ensure_page()
        texts = await page.get_by_role(role).all_inner_texts()
        return [t.strip() for t in texts[: max(1, min(limit, 100))]]

    @mcp.tool()
    async def br_get_element_classes(selector: str) -> list[str]:
        """Lay danh sach CSS class cua mot phan tu theo CSS selector."""
        page = await STATE.ensure_page()
        return await page.locator(selector).first.evaluate("el => Array.from(el.classList)")

    @mcp.tool()
    async def br_get_element_tag_and_attrs(selector: str) -> dict:
        """Xem ten the HTML va toan bo thuoc tinh (attributes) cua mot phan tu."""
        page = await STATE.ensure_page()
        return await page.locator(selector).first.evaluate(
            "el => ({ tag: el.tagName.toLowerCase(), attrs: Object.fromEntries(Array.from(el.attributes).map(a => [a.name, a.value])) })"
        )

    @mcp.tool()
    async def br_is_enabled(selector: str) -> dict:
        """Kiem tra phan tu co dang enabled (khong bi disabled) khong."""
        page = await STATE.ensure_page()
        return {"selector": selector, "enabled": await page.locator(selector).first.is_enabled()}

    @mcp.tool()
    async def br_is_checked(selector: str) -> dict:
        """Kiem tra checkbox/radio theo selector co dang duoc tick khong."""
        page = await STATE.ensure_page()
        return {"selector": selector, "checked": await page.locator(selector).first.is_checked()}

    @mcp.tool()
    async def br_is_hidden(selector: str) -> dict:
        """Kiem tra phan tu theo selector co dang bi an (hidden) khong."""
        page = await STATE.ensure_page()
        return {"selector": selector, "hidden": await page.locator(selector).first.is_hidden()}

    @mcp.tool()
    async def br_get_input_value(selector: str) -> str:
        """Lay gia tri hien tai ben trong mot o input/textarea/select."""
        page = await STATE.ensure_page()
        return await page.locator(selector).first.input_value(timeout=10000)

    @mcp.tool()
    async def br_get_scroll_position() -> dict:
        """Xem vi tri cuon trang (scrollX, scrollY) hien tai."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({ scrollX: window.scrollX, scrollY: window.scrollY })")

    @mcp.tool()
    async def br_scroll_to_top() -> str:
        """Cuon trang web len dau trang (0, 0)."""
        page = await STATE.ensure_page()
        await page.evaluate("window.scrollTo(0, 0)")
        return "Da cuon len dau trang."

    @mcp.tool()
    async def br_scroll_to_bottom() -> str:
        """Cuon trang web xuong cuoi trang."""
        page = await STATE.ensure_page()
        await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        return "Da cuon xuong cuoi trang."

    @mcp.tool()
    async def br_get_document_dimensions() -> dict:
        """Xem kich thuoc toan bo tai lieu (scrollWidth, scrollHeight) so voi viewport."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            "() => ({ innerWidth: window.innerWidth, innerHeight: window.innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight })"
        )

    @mcp.tool()
    async def br_check_horizontal_overflow() -> dict:
        """Kiem tra giao dien co bi tran ngang (horizontal overflow / vo layout mobile) khong."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            "() => ({ has_overflow: document.documentElement.scrollWidth > window.innerWidth, scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth })"
        )

    @mcp.tool()
    async def br_find_text_occurrences(keyword: str) -> dict:
        """Dem so lan mot tu khoa xuat hien trong noi dung hien thi cua trang web."""
        page = await STATE.ensure_page()
        txt = await page.locator("body").inner_text(timeout=10000)
        cnt = len(re.findall(re.escape(keyword), txt, re.I))
        return {"keyword": keyword, "occurrences": cnt}

    @mcp.tool()
    async def br_extract_json_ld() -> list[str]:
        """Trich xuat du lieu cau truc JSON-LD (<script type='application/ld+json'>) tren trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            "() => Array.from(document.querySelectorAll('script[type=\"application/ld+json\"]')).map(s => s.textContent.trim().slice(0, 2000))"
        )

    @mcp.tool()
    async def br_extract_canonical_and_hreflang() -> dict:
        """Trich xuat the canonical va danh sach hreflang SEO cua trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => ({
                canonical: (document.querySelector('link[rel="canonical"]') || {}).href || '',
                hreflangs: Array.from(document.querySelectorAll('link[rel="alternate"][hreflang]')).map(l => ({ lang: l.hreflang, href: l.href }))
            })"""
        )

    @mcp.tool()
    async def br_extract_emails_and_phones() -> dict:
        """Trich xuat cac dia chi email va so dien thoai hien thi tren trang web dang mo."""
        page = await STATE.ensure_page()
        txt = await page.locator("body").inner_text(timeout=10000)
        emails = sorted(set(re.findall(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", txt)))
        phones = sorted(set(re.findall(r"\b(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{2,4}\)?[-.\s]?){2,3}\d{3,4}\b", txt)))
        return {"emails": emails[:50], "phones": phones[:50]}

    @mcp.tool()
    async def br_audit_page_seo_live() -> dict:
        """Kiem toan SEO truc tiep tren DOM da render (title, description, h1, canonical, anh thieu alt, viewport)."""
        page = await STATE.ensure_page()
        return await page.evaluate(
            """() => {
                const desc = (document.querySelector('meta[name="description"]') || {}).content || '';
                const vp = (document.querySelector('meta[name="viewport"]') || {}).content || '';
                const canonical = (document.querySelector('link[rel="canonical"]') || {}).href || '';
                const imgs = Array.from(document.querySelectorAll('img'));
                return {
                    url: location.href,
                    title: document.title,
                    title_length: document.title.length,
                    description_length: desc.length,
                    has_viewport: Boolean(vp),
                    canonical: canonical,
                    h1_count: document.querySelectorAll('h1').length,
                    total_images: imgs.length,
                    images_missing_alt: imgs.filter(i => !i.alt || !i.alt.trim()).length
                };
            }"""
        )

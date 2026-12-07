from browser_tools import STATE


def register_ext_dom_inspect_tools(mcp):
    @mcp.tool()
    async def br_ext_list_forms_summary() -> list[dict]:
        """Liet ke tat ca the <form> tren trang (action, method, so luong input)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('form')).map(f => ({ id: f.id || '', action: f.action || '', method: (f.method || 'GET').toUpperCase(), inputs: f.querySelectorAll('input,select,textarea').length }))")

    @mcp.tool()
    async def br_ext_list_labels() -> list[dict]:
        """Liet ke tat ca the <label> va thuoc tinh for cua chung."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('label')).slice(0, 80).map(l => ({ htmlFor: l.htmlFor || '', text: (l.innerText || '').trim().slice(0, 80) }))")

    @mcp.tool()
    async def br_ext_list_nav_links() -> list[dict]:
        """Liet ke cac lien ket ben trong the <nav> (menu dieu huong)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('nav a[href]')).slice(0, 60).map(a => ({ text: (a.innerText || '').trim().slice(0, 60), href: a.href }))")

    @mcp.tool()
    async def br_ext_list_footer_links() -> list[dict]:
        """Liet ke cac lien ket ben trong the <footer>."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('footer a[href]')).slice(0, 60).map(a => ({ text: (a.innerText || '').trim().slice(0, 60), href: a.href }))")

    @mcp.tool()
    async def br_ext_list_external_links(limit: int = 50) -> list[str]:
        """Liet ke cac lien ket tro ra ten mien ben ngoai (external links)."""
        page = await STATE.ensure_page()
        return await page.evaluate("(lim) => Array.from(new Set(Array.from(document.querySelectorAll('a[href]')).map(a => a.href).filter(h => h.startsWith('http') && !h.includes(location.hostname)))).slice(0, lim)", max(1, min(limit, 150)))

    @mcp.tool()
    async def br_ext_list_internal_links(limit: int = 50) -> list[str]:
        """Liet ke cac lien ket noi bo cung ten mien (internal links)."""
        page = await STATE.ensure_page()
        return await page.evaluate("(lim) => Array.from(new Set(Array.from(document.querySelectorAll('a[href]')).map(a => a.href).filter(h => h.includes(location.hostname)))).slice(0, lim)", max(1, min(limit, 150)))

    @mcp.tool()
    async def br_ext_list_download_links() -> list[dict]:
        """Tim cac lien ket tai file (.pdf, .zip, .xlsx, .csv, .docx) tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('a[href]')).filter(a => /\\.(pdf|zip|xlsx|csv|docx|pptx)(\\?|$)/i.test(a.href)).slice(0, 50).map(a => ({ text: (a.innerText || '').trim().slice(0, 60), href: a.href }))")

    @mcp.tool()
    async def br_ext_list_mailto_tel_links() -> dict:
        """Trich xuat cac lien ket mailto: va tel: tren trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({ mailto: Array.from(document.querySelectorAll('a[href^=\"mailto:\"]')).map(a => a.href), tel: Array.from(document.querySelectorAll('a[href^=\"tel:\"]')).map(a => a.href) })")

    @mcp.tool()
    async def br_ext_list_canvas_elements() -> list[dict]:
        """Liet ke cac the <canvas> (bieu do/game/WebGL) kem kich thuoc."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('canvas')).map(c => ({ id: c.id || '', width: c.width, height: c.height }))")

    @mcp.tool()
    async def br_ext_list_aria_landmarks() -> list[dict]:
        """Liet ke cac vung landmark ngu nghia (header, nav, main, aside, footer, role)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('header,nav,main,aside,footer,[role=\"banner\"],[role=\"main\"],[role=\"navigation\"]')).map(e => ({ tag: e.tagName.toLowerCase(), role: e.getAttribute('role') || '', id: e.id || '' }))")

    @mcp.tool()
    async def br_ext_list_ids_on_page(limit: int = 80) -> list[str]:
        """Liet ke danh sach tat ca thuoc tinh id dang co trong DOM."""
        page = await STATE.ensure_page()
        return await page.evaluate("(lim) => Array.from(document.querySelectorAll('[id]')).map(e => e.id).filter(Boolean).slice(0, lim)", max(1, min(limit, 200)))

    @mcp.tool()
    async def br_ext_check_duplicate_ids() -> list[str]:
        """Phat hien cac id bi trung lap trong DOM (loi HTML pho bien)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const c = {}; document.querySelectorAll('[id]').forEach(e => { if (e.id) c[e.id] = (c[e.id] || 0) + 1; }); return Object.keys(c).filter(k => c[k] > 1); }")

    @mcp.tool()
    async def br_ext_list_testids(limit: int = 80) -> list[str]:
        """Liet ke cac thuoc tinh data-testid / data-cy phuc vu viet test E2E."""
        page = await STATE.ensure_page()
        return await page.evaluate("(lim) => Array.from(document.querySelectorAll('[data-testid],[data-cy]')).map(e => e.getAttribute('data-testid') || e.getAttribute('data-cy')).slice(0, lim)", max(1, min(limit, 200)))

    @mcp.tool()
    async def br_ext_get_page_lang_and_dir() -> dict:
        """Xem thuoc tinh lang, dir va charset cua tai lieu HTML."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({ lang: document.documentElement.lang || '', dir: document.documentElement.dir || 'ltr', charset: document.characterSet || '' })")

    @mcp.tool()
    async def br_ext_get_favicon_links() -> list[str]:
        """Liet ke cac duong dan icon / favicon khai bao trong <head>."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('link[rel*=\"icon\"]')).map(l => l.href)")

    @mcp.tool()
    async def br_ext_get_open_graph_tags() -> dict:
        """Trich xuat rieng cac the Open Graph (og:*) va Twitter Card (twitter:*)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const o = {}; document.querySelectorAll('meta[property^=\"og:\"],meta[name^=\"twitter:\"]').forEach(m => { o[m.getAttribute('property') || m.getAttribute('name')] = m.content; }); return o; }")

    @mcp.tool()
    async def br_ext_get_preload_hints() -> list[dict]:
        """Liet ke cac the <link rel='preload'|'prefetch'|'preconnect'> toi uu tai trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('link[rel=\"preload\"],link[rel=\"prefetch\"],link[rel=\"preconnect\"]')).map(l => ({ rel: l.rel, as: l.as || '', href: l.href }))")

    @mcp.tool()
    async def br_ext_count_tags_breakdown() -> dict:
        """Thong ke so luong theo tung loai the HTML (div, span, a, img, button, script...)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const c = {}; document.querySelectorAll('*').forEach(e => { const t = e.tagName.toLowerCase(); c[t] = (c[t] || 0) + 1; }); return Object.fromEntries(Object.entries(c).sort((a,b) => b[1]-a[1]).slice(0, 25)); }")

    @mcp.tool()
    async def br_ext_get_max_dom_depth() -> dict:
        """Tinh do sau toi da cua cay DOM (canh bao neu > 32 cap)."""
        page = await STATE.ensure_page()
        depth = await page.evaluate("() => { let max = 0; function walk(el, d) { if (d > max) max = d; for (const c of el.children) walk(c, d + 1); } walk(document.documentElement, 1); return max; }")
        return {"max_dom_depth": depth, "deep_warning": depth > 32}

    @mcp.tool()
    async def br_ext_check_empty_links_buttons() -> dict:
        """Phat hien cac the <a> hoac <button> rong (khong co text va khong co aria-label)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const badA = Array.from(document.querySelectorAll('a')).filter(a => !(a.innerText || '').trim() && !a.getAttribute('aria-label') && !a.querySelector('img[alt]')).length; const badB = Array.from(document.querySelectorAll('button')).filter(b => !(b.innerText || '').trim() && !b.getAttribute('aria-label')).length; return { empty_links: badA, empty_buttons: badB }; }")

    @mcp.tool()
    async def br_ext_check_h1_hierarchy() -> dict:
        """Kiem tra trat tu tieu de H1..H6 (co dung 1 H1 va khong nhay cap bat thuong)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const hs = Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).map(h => parseInt(h.tagName[1])); let skips = 0; for (let i=1;i<hs.length;i++) if (hs[i] - hs[i-1] > 1) skips++; return { total_headings: hs.length, h1_count: hs.filter(x => x===1).length, level_skips: skips }; }")

    @mcp.tool()
    async def br_ext_list_fixed_sticky_elements() -> list[dict]:
        """Liet ke cac phan tu dang dung CSS position: fixed hoac sticky."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('*')).filter(e => { const p = getComputedStyle(e).position; return p === 'fixed' || p === 'sticky'; }).slice(0, 30).map(e => ({ tag: e.tagName.toLowerCase(), id: e.id || '', position: getComputedStyle(e).position }))")

    @mcp.tool()
    async def br_ext_list_high_zindex_elements() -> list[dict]:
        """Tim cac phan tu co z-index cao (>= 100) de debug loi che khuat giao dien."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('*')).map(e => ({ tag: e.tagName.toLowerCase(), id: e.id || '', z: parseInt(getComputedStyle(e).zIndex) })).filter(x => !isNaN(x.z) && x.z >= 100).sort((a,b) => b.z - a.z).slice(0, 25)")

    @mcp.tool()
    async def br_ext_get_element_outer_html(selector: str, max_chars: int = 8000) -> str:
        """Lay outerHTML cua mot phan tu cu the theo CSS selector."""
        page = await STATE.ensure_page()
        val = await page.locator(selector).first.evaluate("el => el.outerHTML")
        return val[:max_chars]

    @mcp.tool()
    async def br_ext_get_element_children_count(selector: str) -> dict:
        """Dem so phan tu con truc tiep cua mot container theo CSS selector."""
        page = await STATE.ensure_page()
        cnt = await page.locator(selector).first.evaluate("el => el.children.length")
        return {"selector": selector, "children_count": cnt}

    @mcp.tool()
    async def br_ext_get_parent_info(selector: str) -> dict:
        """Xem thong tin the cha (tag, id, className) cua mot phan tu."""
        page = await STATE.ensure_page()
        return await page.locator(selector).first.evaluate("el => el.parentElement ? { tag: el.parentElement.tagName.toLowerCase(), id: el.parentElement.id || '', className: el.parentElement.className || '' } : {}")

    @mcp.tool()
    async def br_ext_get_table_headers(table_index: int = 0) -> list[str]:
        """Lay danh sach tieu de cot (<th>) cua bang thu table_index tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("(idx) => { const t = document.querySelectorAll('table')[idx]; return t ? Array.from(t.querySelectorAll('th')).map(x => (x.innerText || '').trim()) : []; }", table_index)

    @mcp.tool()
    async def br_ext_get_list_items(selector: str = "ul li", limit: int = 50) -> list[str]:
        """Trich xuat cac muc danh sach (<li>) theo CSS selector."""
        page = await STATE.ensure_page()
        texts = await page.locator(selector).all_inner_texts()
        return [t.strip() for t in texts[: max(1, min(limit, 150))]]

    @mcp.tool()
    async def br_ext_get_code_blocks_live(limit: int = 15) -> list[str]:
        """Trich xuat cac khoi code <pre><code> sau khi JS da render."""
        page = await STATE.ensure_page()
        return await page.evaluate("(lim) => Array.from(document.querySelectorAll('pre')).slice(0, lim).map(p => (p.innerText || '').trim().slice(0, 1200))", max(1, min(limit, 30)))

    @mcp.tool()
    async def br_ext_get_paragraphs_text(limit: int = 30) -> list[str]:
        """Trich xuat noi dung cac doan van (<p>) chinh tren trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate("(lim) => Array.from(document.querySelectorAll('p')).map(p => (p.innerText || '').trim()).filter(t => t.length > 10).slice(0, lim)", max(1, min(limit, 80)))

    @mcp.tool()
    async def br_ext_get_word_count_live() -> dict:
        """Dem tong so tu va ky tu hien thi thuc te tren trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const t = (document.body.innerText || '').trim(); const w = t ? t.split(/\\s+/).length : 0; return { words: w, chars: t.length }; }")

    @mcp.tool()
    async def br_ext_check_lazy_images() -> dict:
        """Thong ke so anh dung loading='lazy' so voi tong so anh tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const imgs = Array.from(document.querySelectorAll('img')); return { total_images: imgs.length, lazy_images: imgs.filter(i => i.loading === 'lazy').length }; }")

    @mcp.tool()
    async def br_ext_list_stylesheets_rules_count() -> list[dict]:
        """Thong ke so luong CSS rules cua tung stylesheet tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.styleSheets).map(s => { let cnt = -1; try { cnt = s.cssRules.length; } catch(e) {} return { href: s.href || '(inline)', rules: cnt }; })")

    @mcp.tool()
    async def br_ext_get_css_custom_properties() -> dict:
        """Doc cac bien CSS (--*) khai bao tren :root cua trang dang mo."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const out = {}; for (const s of document.styleSheets) { try { for (const r of s.cssRules) { if (r.selectorText === ':root') { for (const p of r.style) { if (p.startsWith('--')) out[p] = r.style.getPropertyValue(p).trim(); } } } } catch(e) {} } return out; }")

    @mcp.tool()
    async def br_ext_get_active_element() -> dict:
        """Xem phan tu nao dang duoc focus (document.activeElement) tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const e = document.activeElement; return e ? { tag: e.tagName.toLowerCase(), id: e.id || '', name: e.name || '' } : {}; }")

    @mcp.tool()
    async def br_ext_get_selected_text() -> str:
        """Doc doan van ban dang duoc boi den (selection) tren trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => (window.getSelection() || '').toString()")

    @mcp.tool()
    async def br_ext_check_service_workers() -> dict:
        """Kiem tra trang web co dang ky Service Worker (PWA) khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("async () => { if (!('serviceWorker' in navigator)) return { supported: false }; const regs = await navigator.serviceWorker.getRegistrations(); return { supported: true, count: regs.length, scopes: regs.map(r => r.scope) }; }")

    @mcp.tool()
    async def br_ext_get_user_agent_live() -> dict:
        """Xem User-Agent, ngon ngu va platform hien tai cua trinh duyet Playwright."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({ userAgent: navigator.userAgent, language: navigator.language, platform: navigator.platform, onLine: navigator.onLine })")

    @mcp.tool()
    async def br_ext_check_web_vitals_basic() -> dict:
        """Doc thong so First Paint va First Contentful Paint (FCP) co ban cua trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Object.fromEntries(performance.getEntriesByType('paint').map(p => [p.name, Math.round(p.startTime)]))")

    @mcp.tool()
    async def br_ext_get_resource_timings_top(limit: int = 15) -> list[dict]:
        """Liet ke top tai nguyen (JS/CSS/API/Image) tai cham nhat tren trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate("(lim) => performance.getEntriesByType('resource').map(r => ({ name: r.name.slice(0, 120), type: r.initiatorType, duration_ms: Math.round(r.duration), size: r.transferSize || 0 })).sort((a,b) => b.duration_ms - a.duration_ms).slice(0, lim)", max(1, min(limit, 40)))

    @mcp.tool()
    async def br_ext_get_total_transfer_kb() -> dict:
        """Tinh tong dung luong tai nguyen (KB) ma trang web da tai ve."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { const rs = performance.getEntriesByType('resource'); const bytes = rs.reduce((s, r) => s + (r.transferSize || 0), 0); return { resource_count: rs.length, total_kb: Math.round(bytes / 102.4) / 10 }; }")

    @mcp.tool()
    async def br_ext_check_mixed_content_live() -> list[str]:
        """Phat hien tai nguyen HTTP khong ma hoa duoc tai tren trang HTTPS hien tai."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => location.protocol === 'https:' ? performance.getEntriesByType('resource').map(r => r.name).filter(u => u.startsWith('http://')).slice(0, 40) : []")

    @mcp.tool()
    async def br_ext_list_third_party_domains() -> list[str]:
        """Liet ke tat ca ten mien ben thu 3 (third-party) ma trang web dang ket noi toi."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(new Set(performance.getEntriesByType('resource').map(r => { try { return new URL(r.name).hostname; } catch(e) { return ''; } }).filter(h => h && h !== location.hostname))).sort()")

    @mcp.tool()
    async def br_ext_check_manifest_link() -> str:
        """Lay duong dan file PWA manifest.json khai bao tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => (document.querySelector('link[rel=\"manifest\"]') || {}).href || ''")

    @mcp.tool()
    async def br_ext_get_document_ready_state() -> str:
        """Xem trang thai document.readyState hien tai ('loading', 'interactive', 'complete')."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => document.readyState")

    @mcp.tool()
    async def br_ext_list_aria_errors_basic() -> dict:
        """Kiem tra nhanh cac loi ARIA pho bien (aria-labelledby/aria-describedby tro toi id khong ton tai)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => { let broken = 0; document.querySelectorAll('[aria-labelledby],[aria-describedby]').forEach(e => { const ids = ((e.getAttribute('aria-labelledby') || '') + ' ' + (e.getAttribute('aria-describedby') || '')).trim().split(/\\s+/); ids.forEach(id => { if (id && !document.getElementById(id)) broken++; }); }); return { broken_aria_refs: broken }; }")

    @mcp.tool()
    async def br_ext_get_meta_robots() -> str:
        """Xem noi dung the <meta name='robots'> cua trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => (document.querySelector('meta[name=\"robots\"]') || {}).content || ''")

    @mcp.tool()
    async def br_ext_get_viewport_meta() -> str:
        """Xem noi dung the <meta name='viewport'> cua trang web."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => (document.querySelector('meta[name=\"viewport\"]') || {}).content || ''")

    @mcp.tool()
    async def br_ext_list_disabled_controls() -> list[dict]:
        """Liet ke tat ca nut va o nhap dang o trang thai disabled."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('button:disabled,input:disabled,select:disabled,textarea:disabled')).slice(0, 50).map(e => ({ tag: e.tagName.toLowerCase(), id: e.id || '', name: e.name || '', text: (e.innerText || '').trim().slice(0, 50) }))")

    @mcp.tool()
    async def br_ext_get_page_text_stats_by_section() -> list[dict]:
        """Thong ke so tu ben trong tung the <section> hoac <article> tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('section, article')).slice(0, 20).map((s, i) => ({ index: i, tag: s.tagName.toLowerCase(), id: s.id || '', words: ((s.innerText || '').trim().split(/\\s+/).filter(Boolean)).length }))")

from typing import Any
from browser_tools import STATE


def register_pro_dom_scrape_tools(mcp):
    @mcp.tool()
    async def br_dom2_get_doctype_and_lang() -> dict[str, Any]:
        """Lay khai bao DOCTYPE, thuoc tinh lang va dir cua trang hien tai."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            doctype: document.doctype ? document.doctype.name : null,
            lang: document.documentElement.lang || null,
            dir: document.documentElement.dir || 'ltr',
            charset: document.characterSet
        })""")

    @mcp.tool()
    async def br_dom2_get_all_meta_tags() -> list[dict[str, str]]:
        """Trich xuat tat ca the <meta> (name, property, content, http-equiv)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('meta')).map(m => ({
            name: m.getAttribute('name') || '',
            property: m.getAttribute('property') || '',
            http_equiv: m.getAttribute('http-equiv') || '',
            content: (m.getAttribute('content') || '').slice(0, 300)
        }))""")

    @mcp.tool()
    async def br_dom2_get_open_graph_tags() -> dict[str, str]:
        """Trich xuat tat ca the Open Graph (og:*) tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const out = {};
            document.querySelectorAll('meta[property^="og:"]').forEach(m => {
                out[m.getAttribute('property')] = m.getAttribute('content') || '';
            });
            return out;
        }""")

    @mcp.tool()
    async def br_dom2_get_twitter_card_tags() -> dict[str, str]:
        """Trich xuat tat ca the Twitter Card (twitter:*) tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const out = {};
            document.querySelectorAll('meta[name^="twitter:"]').forEach(m => {
                out[m.getAttribute('name')] = m.getAttribute('content') || '';
            });
            return out;
        }""")

    @mcp.tool()
    async def br_dom2_get_canonical_and_alternates() -> dict[str, Any]:
        """Lay link canonical va cac link alternate (hreflang, rss, mobile)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            canonical: document.querySelector('link[rel="canonical"]')?.href || null,
            alternates: Array.from(document.querySelectorAll('link[rel="alternate"]')).map(l => ({
                href: l.href, hreflang: l.hreflang || '', type: l.type || ''
            }))
        })""")

    @mcp.tool()
    async def br_dom2_get_json_ld_blocks() -> list[str]:
        """Trich xuat toan bo du lieu cau truc JSON-LD (<script type='application/ld+json'>)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map(s => s.textContent.trim().slice(0, 4000))""")

    @mcp.tool()
    async def br_dom2_get_heading_outline() -> list[dict[str, Any]]:
        """Lay cay de muc H1..H6 theo dung thu tu xuat hien tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('h1,h2,h3,h4,h5,h6')).map(h => ({
            tag: h.tagName, text: h.innerText.trim().slice(0, 200)
        }))""")

    @mcp.tool()
    async def br_dom2_get_landmarks() -> list[dict[str, Any]]:
        """Liet ke cac vung ngu nghia / ARIA landmarks (header, nav, main, aside, footer)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('header,nav,main,aside,footer,[role="banner"],[role="navigation"],[role="main"],[role="contentinfo"]')).map(e => ({
            tag: e.tagName, role: e.getAttribute('role') || '', id: e.id || '', aria_label: e.getAttribute('aria-label') || ''
        }))""")

    @mcp.tool()
    async def br_dom2_extract_all_tables(max_tables: int = 5) -> list[list[list[str]]]:
        """Trich xuat du lieu cac bang HTML <table> thanh mang 2 chieu."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(lim) => Array.from(document.querySelectorAll('table')).slice(0, lim).map(t =>
            Array.from(t.querySelectorAll('tr')).slice(0, 50).map(r =>
                Array.from(r.querySelectorAll('th,td')).map(c => c.innerText.trim().slice(0, 150))
            )
        )""", max_tables)

    @mcp.tool()
    async def br_dom2_extract_lists(max_lists: int = 10) -> list[dict[str, Any]]:
        """Trich xuat cac danh sach <ul>/<ol> tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(lim) => Array.from(document.querySelectorAll('ul,ol')).slice(0, lim).map(l => ({
            tag: l.tagName,
            items: Array.from(l.children).filter(c => c.tagName === 'LI').slice(0, 30).map(li => li.innerText.trim().slice(0, 150))
        }))""", max_lists)

    @mcp.tool()
    async def br_dom2_extract_definition_lists() -> list[dict[str, str]]:
        """Trich xuat cac cap thuat ngu/dinh nghia tu the <dl><dt><dd>."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const out = [];
            document.querySelectorAll('dl').forEach(dl => {
                const dts = dl.querySelectorAll('dt');
                const dds = dl.querySelectorAll('dd');
                for (let i = 0; i < Math.min(dts.length, dds.length); i++) {
                    out.push({term: dts[i].innerText.trim(), def: dds[i].innerText.trim().slice(0, 300)});
                }
            });
            return out.slice(0, 50);
        }""")

    @mcp.tool()
    async def br_dom2_extract_breadcrumbs() -> list[str]:
        """Tim va trich xuat thanh dieu huong breadcrumb tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const nav = document.querySelector('[aria-label*="breadcrumb" i], .breadcrumb, .breadcrumbs, nav ol');
            return nav ? Array.from(nav.querySelectorAll('a, li, span')).map(e => e.innerText.trim()).filter(Boolean).slice(0, 15) : [];
        }""")

    @mcp.tool()
    async def br_dom2_extract_pagination_links() -> list[dict[str, str]]:
        """Tim cac lien ket phan trang (next, prev, page numbers)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const sel = 'a[rel="next"], a[rel="prev"], .pagination a, [aria-label*="pagination" i] a';
            return Array.from(document.querySelectorAll(sel)).slice(0, 20).map(a => ({text: a.innerText.trim(), href: a.href, rel: a.rel || ''}));
        }""")

    @mcp.tool()
    async def br_dom2_extract_mailto_and_tel() -> dict[str, list[str]]:
        """Trich xuat tat ca lien ket email (mailto:) va so dien thoai (tel:) tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            mailto: Array.from(document.querySelectorAll('a[href^="mailto:"]')).map(a => a.href),
            tel: Array.from(document.querySelectorAll('a[href^="tel:"]')).map(a => a.href)
        })""")

    @mcp.tool()
    async def br_dom2_extract_external_links(limit: int = 40) -> list[dict[str, str]]:
        """Loc cac lien ket ra ten mien ben ngoai (external links)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(lim) => Array.from(document.querySelectorAll('a[href^="http"]'))
            .filter(a => a.hostname && a.hostname !== location.hostname)
            .slice(0, lim)
            .map(a => ({text: a.innerText.trim().slice(0, 100), href: a.href, rel: a.rel || ''}))""", limit)

    @mcp.tool()
    async def br_dom2_extract_internal_links(limit: int = 40) -> list[dict[str, str]]:
        """Loc cac lien ket noi bo cung ten mien (internal links)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(lim) => Array.from(document.querySelectorAll('a[href]'))
            .filter(a => a.hostname === location.hostname)
            .slice(0, lim)
            .map(a => ({text: a.innerText.trim().slice(0, 100), href: a.href}))""", limit)

    @mcp.tool()
    async def br_dom2_extract_anchor_hashes() -> list[dict[str, str]]:
        """Trich xuat cac lien ket neo noi trang (#section)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('a[href^="#"]')).slice(0, 40).map(a => ({text: a.innerText.trim(), href: a.getAttribute('href')}))""")

    @mcp.tool()
    async def br_dom2_extract_images_detailed(limit: int = 30) -> list[dict[str, Any]]:
        """Lay danh sach anh <img> kem src, alt, kich thuoc thuc va loading."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(lim) => Array.from(document.querySelectorAll('img')).slice(0, lim).map(i => ({
            src: i.currentSrc || i.src, alt: i.alt || '', naturalWidth: i.naturalWidth, naturalHeight: i.naturalHeight, loading: i.loading || ''
        }))""", limit)

    @mcp.tool()
    async def br_dom2_find_broken_images() -> list[dict[str, Any]]:
        """Phat hien cac anh <img> tai that bai (complete && naturalWidth === 0)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('img'))
            .filter(i => i.complete && i.naturalWidth === 0)
            .map(i => ({src: i.src, alt: i.alt || ''}))""")

    @mcp.tool()
    async def br_dom2_extract_svgs_summary() -> dict[str, Any]:
        """Thong ke so luong the <svg> inline va kich thuoc cua chung."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const svgs = Array.from(document.querySelectorAll('svg'));
            return {count: svgs.length, sample: svgs.slice(0, 15).map(s => ({w: s.getAttribute('width'), h: s.getAttribute('height'), viewBox: s.getAttribute('viewBox')}))};
        }""")

    @mcp.tool()
    async def br_dom2_extract_videos_and_audio() -> dict[str, list[dict[str, Any]]]:
        """Liet ke tat ca the <video> va <audio> tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            videos: Array.from(document.querySelectorAll('video')).map(v => ({src: v.currentSrc || v.src, poster: v.poster || '', autoplay: v.autoplay})),
            audios: Array.from(document.querySelectorAll('audio')).map(a => ({src: a.currentSrc || a.src, controls: a.controls}))
        })""")

    @mcp.tool()
    async def br_dom2_extract_iframes_detailed() -> list[dict[str, str]]:
        """Liet ke tat ca <iframe> kem src, title, sandbox va kich thuoc."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('iframe')).map(f => ({
            src: f.src || '', title: f.title || '', sandbox: f.getAttribute('sandbox') || '', w: f.width || '', h: f.height || ''
        }))""")

    @mcp.tool()
    async def br_dom2_extract_forms_detailed() -> list[dict[str, Any]]:
        """Phan tich chi tiet cac <form> (action, method, danh sach field)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('form')).map(f => ({
            action: f.action || '', method: (f.method || 'GET').toUpperCase(), id: f.id || '',
            fields: Array.from(f.querySelectorAll('input,select,textarea,button')).slice(0, 30).map(el => ({
                tag: el.tagName, type: el.type || '', name: el.name || '', id: el.id || '', required: !!el.required
            }))
        }))""")

    @mcp.tool()
    async def br_dom2_extract_select_options(selector: str = "select") -> list[dict[str, Any]]:
        """Trich xuat tat ca cac tuy chon <option> tu cac the <select>."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(sel) => Array.from(document.querySelectorAll(sel)).slice(0, 10).map(s => ({
            name: s.name || s.id || '',
            options: Array.from(s.options).slice(0, 50).map(o => ({value: o.value, text: o.text, selected: o.selected}))
        }))""", selector)

    @mcp.tool()
    async def br_dom2_extract_buttons_inventory() -> list[dict[str, Any]]:
        """Liet ke tat ca nut bam (<button>, input[type=submit/button], role=button)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('button, input[type="submit"], input[type="button"], [role="button"]')).slice(0, 50).map(b => ({
            tag: b.tagName, text: (b.innerText || b.value || b.getAttribute('aria-label') || '').trim().slice(0, 80), disabled: !!b.disabled
        }))""")

    @mcp.tool()
    async def br_dom2_extract_scripts_inventory() -> list[dict[str, Any]]:
        """Liet ke tat ca the <script> (external src, async, defer, type)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('script')).slice(0, 50).map(s => ({
            src: s.src || '(inline)', type: s.type || 'text/javascript', async: s.async, defer: s.defer
        }))""")

    @mcp.tool()
    async def br_dom2_extract_stylesheets_inventory() -> list[dict[str, str]]:
        """Liet ke tat ca stylesheet CSS (<link rel='stylesheet'> va <style>)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).slice(0, 40).map(s => ({
            tag: s.tagName, href: s.href || '(inline)', media: s.media || 'all'
        }))""")

    @mcp.tool()
    async def br_dom2_get_css_custom_properties() -> dict[str, str]:
        """Trich xuat cac bien CSS (--*) dinh nghia tren :root."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const out = {};
            const st = getComputedStyle(document.documentElement);
            for (let i = 0; i < st.length; i++) {
                const name = st[i];
                if (name.startsWith('--')) out[name] = st.getPropertyValue(name).trim();
            }
            return out;
        }""")

    @mcp.tool()
    async def br_dom2_get_fonts_used() -> list[str]:
        """Liet ke cac font-family thuc te dang duoc ap dung tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const set = new Set();
            document.querySelectorAll('body,h1,h2,h3,p,a,button,input').forEach(el => set.add(getComputedStyle(el).fontFamily));
            return Array.from(set).slice(0, 20);
        }""")

    @mcp.tool()
    async def br_dom2_get_colors_palette() -> dict[str, list[str]]:
        """Trich xuat cac mau chu (color) va mau nen (backgroundColor) pho bien tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const fg = new Set(), bg = new Set();
            Array.from(document.querySelectorAll('*')).slice(0, 200).forEach(el => {
                const s = getComputedStyle(el);
                if (s.color) fg.add(s.color);
                if (s.backgroundColor && s.backgroundColor !== 'rgba(0, 0, 0, 0)') bg.add(s.backgroundColor);
            });
            return {text_colors: Array.from(fg).slice(0, 20), bg_colors: Array.from(bg).slice(0, 20)};
        }""")

    @mcp.tool()
    async def br_dom2_count_dom_nodes() -> dict[str, Any]:
        """Dem tong so phan tu DOM va top 10 the HTML pho bien nhat."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const all = document.querySelectorAll('*');
            const counts = {};
            all.forEach(e => { counts[e.tagName] = (counts[e.tagName] || 0) + 1; });
            const top = Object.entries(counts).sort((a,b) => b[1]-a[1]).slice(0, 10);
            return {total_elements: all.length, top_tags: top};
        }""")

    @mcp.tool()
    async def br_dom2_max_dom_depth() -> dict[str, int]:
        """Do do sau toi da cua cay DOM hien tai."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            let maxD = 0;
            function walk(node, d) {
                if (d > maxD) maxD = d;
                for (const c of node.children) walk(c, d + 1);
            }
            walk(document.documentElement, 1);
            return {max_dom_depth: maxD};
        }""")

    @mcp.tool()
    async def br_dom2_find_duplicate_ids() -> list[str]:
        """Phat hien cac thuoc tinh id bi trung lap trong DOM."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const seen = new Set(), dups = new Set();
            document.querySelectorAll('[id]').forEach(e => {
                if (e.id) { if (seen.has(e.id)) dups.add(e.id); else seen.add(e.id); }
            });
            return Array.from(dups);
        }""")

    @mcp.tool()
    async def br_dom2_find_shadow_hosts() -> list[dict[str, str]]:
        """Tim cac phan tu co gan Shadow DOM (shadowRoot)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('*')).filter(e => e.shadowRoot).slice(0, 30).map(e => ({tag: e.tagName, id: e.id || '', cls: e.className || ''}))""")

    @mcp.tool()
    async def br_dom2_extract_data_attributes(selector: str = "*", limit: int = 30) -> list[dict[str, Any]]:
        """Trich xuat cac thuoc tinh data-* cua cac phan tu khop selector."""
        page = await STATE.ensure_page()
        return await page.evaluate("""([sel, lim]) => {
            const out = [];
            for (const el of document.querySelectorAll(sel)) {
                const ds = {...el.dataset};
                if (Object.keys(ds).length > 0) {
                    out.push({tag: el.tagName, id: el.id || '', dataset: ds});
                    if (out.length >= lim) break;
                }
            }
            return out;
        }""", [selector, limit])

    @mcp.tool()
    async def br_dom2_get_element_bounding_box(selector: str) -> dict[str, Any]:
        """Lay toa do va kich thuoc (x, y, width, height) cua mot phan tu theo CSS selector."""
        page = await STATE.ensure_page()
        box = await page.locator(selector).first.bounding_box()
        return box or {"error": "element_not_visible_or_not_found"}

    @mcp.tool()
    async def br_dom2_get_computed_style_subset(selector: str) -> dict[str, str]:
        """Lay cac thuoc tinh CSS tinh toan quan trong (display, position, fontSize, color, margin, padding) cua phan tu."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(sel) => {
            const el = document.querySelector(sel);
            if (!el) return {error: 'not_found'};
            const s = getComputedStyle(el);
            return {display: s.display, position: s.position, visibility: s.visibility, opacity: s.opacity, fontSize: s.fontSize, color: s.color, backgroundColor: s.backgroundColor, width: s.width, height: s.height};
        }""", selector)

    @mcp.tool()
    async def br_dom2_query_all_texts(selector: str, limit: int = 40) -> list[str]:
        """Lay innerText cua tat ca phan tu khop CSS selector."""
        page = await STATE.ensure_page()
        return await page.evaluate("""([sel, lim]) => Array.from(document.querySelectorAll(sel)).slice(0, lim).map(e => (e.innerText || '').trim())""", [selector, limit])

    @mcp.tool()
    async def br_dom2_query_all_attributes(selector: str, attr: str, limit: int = 40) -> list[str]:
        """Lay gia tri thuoc tinh `attr` cua tat ca phan tu khop CSS selector."""
        page = await STATE.ensure_page()
        return await page.evaluate("""([sel, a, lim]) => Array.from(document.querySelectorAll(sel)).slice(0, lim).map(e => e.getAttribute(a) || '')""", [selector, attr, limit])

    @mcp.tool()
    async def br_dom2_extract_article_paragraphs(min_chars: int = 40, limit: int = 30) -> list[str]:
        """Trich xuat cac doan van ban <p> co y nghia (do dai >= min_chars)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""([mc, lim]) => Array.from(document.querySelectorAll('p')).map(p => p.innerText.trim()).filter(t => t.length >= mc).slice(0, lim)""", [min_chars, limit])

    @mcp.tool()
    async def br_dom2_extract_code_snippets(limit: int = 20) -> list[str]:
        """Trich xuat cac khoi ma nguon <pre>/<code> tren trang tai lieu ky thuat."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(lim) => Array.from(document.querySelectorAll('pre, pre code')).slice(0, lim).map(e => e.innerText.trim().slice(0, 1000))""", limit)

    @mcp.tool()
    async def br_dom2_extract_prices_regex() -> list[str]:
        """Quet nhanh cac gia tien ($, EUR, VND, d) hien thi tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const txt = document.body ? document.body.innerText : '';
            const m = txt.match(/(?:\\$|€|£|¥)\\s?\\d[\\d,.]*|\\d[\\d,.]*\\s?(?:VND|VNĐ|USD|EUR|đ)/gi) || [];
            return Array.from(new Set(m)).slice(0, 50);
        }""")

    @mcp.tool()
    async def br_dom2_extract_emails_on_page() -> list[str]:
        """Quet cac dia chi email hien thi cong khai trong noi dung trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const txt = document.body ? document.body.innerText : '';
            const m = txt.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}/g) || [];
            return Array.from(new Set(m)).slice(0, 40);
        }""")

    @mcp.tool()
    async def br_dom2_extract_social_links() -> dict[str, list[str]]:
        """Trich xuat cac lien ket mang xa hoi (GitHub, X/Twitter, LinkedIn, Facebook, YouTube)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const nets = ['github.com','twitter.com','x.com','linkedin.com','facebook.com','youtube.com','instagram.com','tiktok.com'];
            const out = {};
            Array.from(document.querySelectorAll('a[href]')).forEach(a => {
                for (const n of nets) {
                    if (a.href.includes(n)) { (out[n] = out[n] || []).push(a.href); }
                }
            });
            for (const k in out) out[k] = Array.from(new Set(out[k])).slice(0, 10);
            return out;
        }""")

    @mcp.tool()
    async def br_dom2_get_favicons() -> list[dict[str, str]]:
        """Lay danh sach icon/favicon khai bao trong <head>."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('link[rel*="icon"]')).map(l => ({rel: l.rel, href: l.href, sizes: l.getAttribute('sizes') || ''}))""")

    @mcp.tool()
    async def br_dom2_get_manifest_link() -> dict[str, Any]:
        """Kiem tra khai bao Web App Manifest (PWA) cua trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const l = document.querySelector('link[rel="manifest"]');
            return {has_manifest: !!l, href: l ? l.href : null};
        }""")

    @mcp.tool()
    async def br_dom2_detect_frontend_frameworks() -> dict[str, bool]:
        """Phat hien nhanh framework frontend dang chay tren trang (React, Next.js, Vue, Angular, Svelte, jQuery)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            react: !!(window.__REACT_DEVTOOLS_GLOBAL_HOOK__ || document.querySelector('[data-reactroot], #__next')),
            nextjs: !!document.querySelector('#__next, script[src*="_next"]'),
            vue: !!(window.__VUE__ || document.querySelector('[data-v-]')),
            angular: !!(window.ng || document.querySelector('[ng-version]')),
            jquery: !!window.jQuery,
            bootstrap: !!document.querySelector('link[href*="bootstrap"], .container-fluid')
        })""")

    @mcp.tool()
    async def br_dom2_get_page_word_count() -> dict[str, int]:
        """Dem tong so tu, so ky tu va so doan van hien thi tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const t = (document.body ? document.body.innerText : '').trim();
            return {chars: t.length, words: t ? t.split(/\\s+/).length : 0, paragraphs: document.querySelectorAll('p').length};
        }""")

    @mcp.tool()
    async def br_dom2_find_elements_by_text(text: str, limit: int = 20) -> list[dict[str, str]]:
        """Tim cac phan tu DOM co chua doan van ban chi dinh."""
        page = await STATE.ensure_page()
        return await page.evaluate("""([needle, lim]) => {
            const low = needle.toLowerCase();
            const out = [];
            for (const el of document.querySelectorAll('a,button,h1,h2,h3,h4,p,span,li,label,td')) {
                const t = (el.innerText || '').trim();
                if (t && t.toLowerCase().includes(low)) {
                    out.push({tag: el.tagName, id: el.id || '', text: t.slice(0, 120)});
                    if (out.length >= lim) break;
                }
            }
            return out;
        }""", [text, limit])

    @mcp.tool()
    async def br_dom2_get_full_page_digest() -> dict[str, Any]:
        """Tong hop nhanh ho so trang web (URL, title, lang, H1, so link/img/form/DOM nodes)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            url: location.href,
            title: document.title,
            lang: document.documentElement.lang || '',
            h1: document.querySelector('h1')?.innerText?.trim() || '',
            links: document.querySelectorAll('a').length,
            images: document.querySelectorAll('img').length,
            forms: document.querySelectorAll('form').length,
            dom_nodes: document.querySelectorAll('*').length
        })""")

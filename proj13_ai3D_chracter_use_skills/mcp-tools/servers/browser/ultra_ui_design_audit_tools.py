from typing import Any
from browser_tools import STATE


def register_ultra_ui_design_audit_tools(mcp):
    @mcp.tool()
    async def br_ui3_typography_scale_audit() -> dict[str, Any]:
        """Kiem tra kich thuoc chu, fontWeight va lineHeight cua body va H1..H6 tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const tags = ['body','h1','h2','h3','h4','h5','h6','p','button'];
            const out = {};
            for (const t of tags) {
                const el = document.querySelector(t);
                if (el) {
                    const s = getComputedStyle(el);
                    out[t] = {fontFamily: s.fontFamily.slice(0, 60), fontSize: s.fontSize, fontWeight: s.fontWeight, lineHeight: s.lineHeight};
                }
            }
            return out;
        }""")

    @mcp.tool()
    async def br_ui3_loaded_fonts_status() -> list[dict[str, str]]:
        """Kiem tra danh sach Web Fonts da tai qua document.fonts."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.fonts || []).slice(0, 30).map(f => ({family: f.family, weight: f.weight, status: f.status}))""")

    @mcp.tool()
    async def br_ui3_touch_targets_audit(min_px: int = 44) -> dict[str, Any]:
        """Kiem tra kich thuoc nut/link tuong tac co dat toi thieu 44x44px cho mobile khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(m) => {
            const els = Array.from(document.querySelectorAll('a, button, input[type="submit"], [role="button"]'));
            const small = [];
            for (const el of els) {
                const r = el.getBoundingClientRect();
                if (r.width > 0 && r.height > 0 && (r.width < m || r.height < m)) {
                    small.push({tag: el.tagName, text: (el.innerText || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height)});
                }
            }
            return {total_interactive: els.length, too_small_count: small.length, samples: small.slice(0, 20)};
        }""", min_px)

    @mcp.tool()
    async def br_ui3_fixed_and_sticky_elements() -> list[dict[str, Any]]:
        """Liet ke cac phan tu co position: fixed hoac sticky (de che noi dung tren mobile)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const out = [];
            for (const el of document.querySelectorAll('*')) {
                const s = getComputedStyle(el);
                if (s.position === 'fixed' || s.position === 'sticky') {
                    const r = el.getBoundingClientRect();
                    out.push({tag: el.tagName, id: el.id || '', pos: s.position, zIndex: s.zIndex, h: Math.round(r.height)});
                    if (out.length >= 25) break;
                }
            }
            return out;
        }""")

    @mcp.tool()
    async def br_ui3_zindex_layers_audit() -> list[dict[str, Any]]:
        """Thong ke cac phan tu co z-index cao nhat tren trang de debug chong lap layer."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const rows = [];
            for (const el of document.querySelectorAll('*')) {
                const z = parseInt(getComputedStyle(el).zIndex, 10);
                if (!isNaN(z) && z !== 0) rows.push({tag: el.tagName, id: el.id || '', zIndex: z});
            }
            return rows.sort((a, b) => b.zIndex - a.zIndex).slice(0, 25);
        }""")

    @mcp.tool()
    async def br_ui3_overflowing_elements_find() -> list[dict[str, Any]]:
        """Tim chinh xac cac phan tu vuot qua chieu rong viewport gay thanh cuon ngang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const vw = window.innerWidth;
            const bad = [];
            for (const el of document.querySelectorAll('*')) {
                const r = el.getBoundingClientRect();
                if (r.right > vw + 1 || r.left < -1) {
                    bad.push({tag: el.tagName, id: el.id || '', cls: String(el.className || '').slice(0, 50), right: Math.round(r.right), vw});
                    if (bad.length >= 20) break;
                }
            }
            return bad;
        }""")

    @mcp.tool()
    async def br_ui3_cls_risk_images_without_dims() -> dict[str, Any]:
        """Tim anh <img> thieu thuoc tinh width/height HTML (nguy co gay giat bo cuc CLS)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const imgs = Array.from(document.querySelectorAll('img'));
            const risky = imgs.filter(i => !i.getAttribute('width') || !i.getAttribute('height')).map(i => i.src.slice(0, 120));
            return {total: imgs.length, missing_dims: risky.length, samples: risky.slice(0, 20)};
        }""")

    @mcp.tool()
    async def br_ui3_hidden_elements_count() -> dict[str, int]:
        """Dem so phan tu bi an (display:none, visibility:hidden, opacity:0)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            let d = 0, v = 0, o = 0;
            Array.from(document.querySelectorAll('*')).slice(0, 1000).forEach(el => {
                const s = getComputedStyle(el);
                if (s.display === 'none') d++;
                if (s.visibility === 'hidden') v++;
                if (s.opacity === '0') o++;
            });
            return {display_none: d, visibility_hidden: v, opacity_zero: o};
        }""")

    @mcp.tool()
    async def br_ui3_grid_and_flex_containers() -> dict[str, int]:
        """Dem so container su dung CSS Grid va Flexbox tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            let grid = 0, flex = 0;
            Array.from(document.querySelectorAll('*')).slice(0, 1000).forEach(el => {
                const d = getComputedStyle(el).display;
                if (d.includes('grid')) grid++;
                if (d.includes('flex')) flex++;
            });
            return {grid_containers: grid, flex_containers: flex};
        }""")

    @mcp.tool()
    async def br_ui3_border_radius_tokens_used() -> list[str]:
        """Trich xuat cac gia tri border-radius dang dung tren trang de kiem tra tinh dong nhat UI."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const s = new Set();
            Array.from(document.querySelectorAll('button,input,div,section,article,img')).slice(0, 250).forEach(e => {
                const r = getComputedStyle(e).borderRadius;
                if (r && r !== '0px') s.add(r);
            });
            return Array.from(s).slice(0, 20);
        }""")

    @mcp.tool()
    async def br_ui3_box_shadows_used() -> list[str]:
        """Trich xuat cac gia tri box-shadow dang dung tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const s = new Set();
            Array.from(document.querySelectorAll('*')).slice(0, 250).forEach(e => {
                const sh = getComputedStyle(e).boxShadow;
                if (sh && sh !== 'none') s.add(sh.slice(0, 100));
            });
            return Array.from(s).slice(0, 15);
        }""")

    @mcp.tool()
    async def br_ui3_css_animations_inventory() -> list[dict[str, str]]:
        """Liet ke cac phan tu dang co CSS animationName hoat dong."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const out = [];
            Array.from(document.querySelectorAll('*')).slice(0, 400).forEach(e => {
                const s = getComputedStyle(e);
                if (s.animationName && s.animationName !== 'none') out.push({tag: e.tagName, animation: s.animationName, duration: s.animationDuration});
            });
            return out.slice(0, 25);
        }""")

    @mcp.tool()
    async def br_ui3_spacing_padding_audit() -> list[str]:
        """Lay mau cac gia tri padding tren cac container/card chinh."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const s = new Set();
            Array.from(document.querySelectorAll('section,main,article,header,footer,div')).slice(0, 150).forEach(e => {
                const p = getComputedStyle(e).padding;
                if (p && p !== '0px') s.add(p);
            });
            return Array.from(s).slice(0, 20);
        }""")

    @mcp.tool()
    async def br_ui3_viewport_meta_audit() -> dict[str, Any]:
        """Kiem tra the meta viewport (co chan zoom user-scalable=no khong)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const c = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
            return {content: c, has_device_width: c.includes('device-width'), blocks_zoom: /user-scalable\\s*=\\s*no|maximum-scale\\s*=\\s*1(\\.0)?\\b/i.test(c)};
        }""")

    @mcp.tool()
    async def br_ui3_body_background_and_ink() -> dict[str, str]:
        """Lay mau nen, mau chu va font chinh cua <body>."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const s = getComputedStyle(document.body);
            return {backgroundColor: s.backgroundColor, color: s.color, fontSize: s.fontSize, fontFamily: s.fontFamily};
        }""")

    @mcp.tool()
    async def br_ui3_small_text_audit(min_px: float = 12.0) -> dict[str, Any]:
        """Phat hien cac van ban co co chu qua nho (< 12px) gay kho doc."""
        page = await STATE.ensure_page()
        return await page.evaluate("""(m) => {
            const small = [];
            Array.from(document.querySelectorAll('p,span,a,li,td,label')).slice(0, 300).forEach(e => {
                const fs = parseFloat(getComputedStyle(e).fontSize);
                if (fs > 0 && fs < m && (e.innerText || '').trim()) small.push({tag: e.tagName, fontSize: fs, text: e.innerText.trim().slice(0, 50)});
            });
            return {small_text_count: small.length, samples: small.slice(0, 20)};
        }""", min_px)

    @mcp.tool()
    async def br_ui3_line_length_readability_audit() -> list[dict[str, Any]]:
        """Kiem tra do rong cot van ban <p> (canh bao neu qua dai > 900px)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('p')).slice(0, 20).map(p => ({
            width_px: Math.round(p.getBoundingClientRect().width), chars: p.innerText.trim().length, too_wide: p.getBoundingClientRect().width > 900
        }))""")

    @mcp.tool()
    async def br_ui3_empty_svg_or_zero_size_audit() -> dict[str, int]:
        """Dem so SVG hoac Canvas co kich thuoc 0x0 (render loi)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const svgs = Array.from(document.querySelectorAll('svg'));
            const zeroSvg = svgs.filter(s => { const r = s.getBoundingClientRect(); return r.width === 0 || r.height === 0; }).length;
            const canvases = document.querySelectorAll('canvas').length;
            return {total_svg: svgs.length, zero_size_svg: zeroSvg, canvas_count: canvases};
        }""")

    @mcp.tool()
    async def br_ui3_hover_style_diff(selector: str) -> dict[str, Any]:
        """So sanh mau sac/nen cua phan tu truoc va sau khi hover chuot."""
        page = await STATE.ensure_page()
        before = await page.evaluate("(s) => { const e = document.querySelector(s); if(!e) return null; const st = getComputedStyle(e); return {color: st.color, bg: st.backgroundColor}; }", selector)
        if not before:
            return {"error": "not_found"}
        await page.locator(selector).first.hover()
        after = await page.evaluate("(s) => { const e = document.querySelector(s); const st = getComputedStyle(e); return {color: st.color, bg: st.backgroundColor}; }", selector)
        return {"before": before, "after": after, "changed": before != after}

    @mcp.tool()
    async def br_ui3_focus_outline_check(selector: str) -> dict[str, Any]:
        """Focus vao phan tu va kiem tra xem co outline/box-shadow hien thi ro rang khong."""
        page = await STATE.ensure_page()
        await page.locator(selector).first.focus()
        return await page.evaluate("(s) => { const e = document.querySelector(s); const st = getComputedStyle(e); return {outline: st.outline, boxShadow: st.boxShadow}; }", selector)

    @mcp.tool()
    async def br_ui3_multi_breakpoint_overflow_check() -> list[dict[str, Any]]:
        """Tu dong kiem tra tran ngang (horizontal overflow) tren 4 kich thuoc man hinh (375, 768, 1024, 1440)."""
        page = await STATE.ensure_page()
        orig = page.viewport_size or {"width": 1280, "height": 800}
        res = []
        for w, h in [(375, 812), (768, 1024), (1024, 768), (1440, 900)]:
            await page.set_viewport_size({"width": w, "height": h})
            ov = await page.evaluate("() => document.documentElement.scrollWidth > window.innerWidth")
            res.append({"viewport": f"{w}x{h}", "horizontal_overflow": bool(ov)})
        await page.set_viewport_size(orig)
        return res

    @mcp.tool()
    async def br_ui3_dark_vs_light_bg_check() -> dict[str, Any]:
        """Chuyen qua lai dark/light media preference va kiem tra mau nen body co phan hoi khong."""
        page = await STATE.ensure_page()
        await page.emulate_media(color_scheme="light")
        light_bg = await page.evaluate("() => getComputedStyle(document.body).backgroundColor")
        await page.emulate_media(color_scheme="dark")
        dark_bg = await page.evaluate("() => getComputedStyle(document.body).backgroundColor")
        await page.emulate_media(color_scheme="light")
        return {"light_bg": light_bg, "dark_bg": dark_bg, "responds_to_prefers_dark": light_bg != dark_bg}

    @mcp.tool()
    async def br_ui3_print_media_audit() -> dict[str, Any]:
        """Gia lap @media print va kiem tra kich thuoc trang / so phan tu con hien thi."""
        page = await STATE.ensure_page()
        await page.emulate_media(media="print")
        info = await page.evaluate("() => ({bg: getComputedStyle(document.body).backgroundColor, color: getComputedStyle(document.body).color, height: document.body.scrollHeight})")
        await page.emulate_media(media="screen")
        return info

    @mcp.tool()
    async def br_ui3_above_the_fold_summary() -> dict[str, Any]:
        """Kiem tra cac thanh phan chinh (H1, CTA button, Hero img) co nam trong khung nhin dau tien (Above the Fold) khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const vh = window.innerHeight;
            const h1 = document.querySelector('h1');
            const h1In = h1 ? h1.getBoundingClientRect().top < vh : false;
            const visibleImgs = Array.from(document.querySelectorAll('img')).filter(i => { const r = i.getBoundingClientRect(); return r.top < vh && r.bottom > 0 && r.width > 0; }).length;
            return {viewport_height: vh, h1_above_fold: h1In, images_above_fold: visibleImgs};
        }""")

    @mcp.tool()
    async def br_ui3_check_inline_style_abuse() -> dict[str, int]:
        """Dem so phan tu su dung thuoc tinh style='...' inline trong DOM."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({total_elements: document.querySelectorAll('*').length, inline_style_count: document.querySelectorAll('[style]').length})")

    @mcp.tool()
    async def br_ui3_check_deprecated_html_tags() -> dict[str, int]:
        """Phat hien cac the HTML loi thoi (<center>, <font>, <marquee>, <blink>, <b>, <i>)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const tags = ['center','font','marquee','blink','frame','frameset'];
            const out = {};
            for (const t of tags) out[t] = document.querySelectorAll(t).length;
            return out;
        }""")

    @mcp.tool()
    async def br_ui3_check_semantic_html_ratio() -> dict[str, Any]:
        """Tinh ty le the ngu nghia (header, nav, main, article, section, footer) so voi <div>."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const divs = document.querySelectorAll('div').length;
            const sem = document.querySelectorAll('header,nav,main,article,section,aside,footer').length;
            return {div_count: divs, semantic_count: sem, semantic_ratio: Number((sem / Math.max(1, divs + sem)).toFixed(3))};
        }""")

    @mcp.tool()
    async def br_ui3_extract_all_button_styles() -> list[dict[str, str]]:
        """Trich xuat style (bg, color, radius, padding, fontSize) cua cac button de kiem tra tinh dong nhat."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('button')).slice(0, 15).map(b => {
            const s = getComputedStyle(b);
            return {text: (b.innerText || '').trim().slice(0, 30), bg: s.backgroundColor, color: s.color, radius: s.borderRadius, fontSize: s.fontSize};
        })""")

    @mcp.tool()
    async def br_ui3_extract_input_styles() -> list[dict[str, str]]:
        """Trich xuat style cua cac o input/select/textarea tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('input:not([type="hidden"]),select,textarea')).slice(0, 15).map(el => {
            const s = getComputedStyle(el);
            return {tag: el.tagName, type: el.type || '', height: s.height, radius: s.borderRadius, border: s.border};
        })""")

    @mcp.tool()
    async def br_ui3_link_underline_and_color_check() -> list[dict[str, str]]:
        """Kiem tra mau sac va text-decoration cua cac lien ket <a> trong noi dung."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('p a, main a')).slice(0, 15).map(a => {
            const s = getComputedStyle(a);
            return {text: a.innerText.trim().slice(0, 30), color: s.color, decoration: s.textDecorationLine};
        })""")

    @mcp.tool()
    async def br_ui3_image_aspect_distortion_check() -> list[dict[str, Any]]:
        """Phat hien anh bi meo ty le (ty le hien thi khac lech > 15% so voi anh goc)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const bad = [];
            for (const i of document.querySelectorAll('img')) {
                const r = i.getBoundingClientRect();
                if (i.naturalWidth > 0 && i.naturalHeight > 0 && r.width > 0 && r.height > 0) {
                    const nat = i.naturalWidth / i.naturalHeight;
                    const ren = r.width / r.height;
                    const diff = Math.abs(nat - ren) / nat;
                    if (diff > 0.15) bad.push({src: i.src.slice(0, 100), natural_ratio: Number(nat.toFixed(2)), rendered_ratio: Number(ren.toFixed(2))});
                }
            }
            return bad.slice(0, 20);
        }""")

    @mcp.tool()
    async def br_ui3_oversized_images_audit() -> list[dict[str, Any]]:
        """Phat hien anh tai ve lon hon 2x kich thuoc hien thi thuc te (gay cham trang)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const out = [];
            for (const i of document.querySelectorAll('img')) {
                const r = i.getBoundingClientRect();
                if (r.width > 0 && i.naturalWidth > r.width * 2.2) {
                    out.push({src: i.src.slice(0, 100), natural: `${i.naturalWidth}x${i.naturalHeight}`, rendered: `${Math.round(r.width)}x${Math.round(r.height)}`});
                }
            }
            return out.slice(0, 20);
        }""")

    @mcp.tool()
    async def br_ui3_check_custom_cursor_and_pointer() -> dict[str, int]:
        """Kiem tra so button/link co cursor: pointer."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const btns = Array.from(document.querySelectorAll('button, [role="button"]'));
            const ptr = btns.filter(b => getComputedStyle(b).cursor === 'pointer').length;
            return {total_buttons: btns.length, with_pointer_cursor: ptr};
        }""")

    @mcp.tool()
    async def br_ui3_check_scroll_behavior_smooth() -> dict[str, str]:
        """Kiem tra scroll-behavior cua html/body."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({html: getComputedStyle(document.documentElement).scrollBehavior, body: getComputedStyle(document.body).scrollBehavior})")

    @mcp.tool()
    async def br_ui3_detect_icon_libraries() -> dict[str, bool]:
        """Phat hien cac thu vien icon dang dung (Lucide, FontAwesome, Heroicons, Material Icons)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            lucide: !!document.querySelector('svg.lucide'),
            fontawesome: !!document.querySelector('i[class*="fa-"], link[href*="font-awesome"]'),
            material_icons: !!document.querySelector('.material-icons, .material-symbols-outlined'),
            bootstrap_icons: !!document.querySelector('i[class*="bi-"]')
        })""")

    @mcp.tool()
    async def br_ui3_detect_css_frameworks() -> dict[str, bool]:
        """Phat hien nhanh CSS framework (Tailwind, Bootstrap, Bulma, MUI, Chakra)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const html = document.documentElement.innerHTML.slice(0, 50000);
            return {
                tailwind_hint: /class="[^"]*(?:flex|grid|px-|py-|text-slate|bg-indigo)/.test(html),
                bootstrap_hint: /bootstrap/i.test(html),
                mui_hint: /Mui[A-Z]/.test(html),
                chakra_hint: /chakra-/i.test(html)
            };
        }""")

    @mcp.tool()
    async def br_ui3_check_tables_responsive_wrap() -> dict[str, int]:
        """Kiem tra cac bang <table> co duoc boc trong container overflow-x:auto khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const tbls = Array.from(document.querySelectorAll('table'));
            const wrapped = tbls.filter(t => ['auto','scroll'].includes(getComputedStyle(t.parentElement).overflowX)).length;
            return {total_tables: tbls.length, scrollable_wrapped: wrapped};
        }""")

    @mcp.tool()
    async def br_ui3_check_modals_aria_attributes() -> list[dict[str, Any]]:
        """Kiem tra cac phan tu role='dialog' co dung aria-modal va aria-label/labelledby khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => Array.from(document.querySelectorAll('[role="dialog"], dialog')).map(d => ({
            tag: d.tagName, aria_modal: d.getAttribute('aria-modal'), has_label: !!(d.getAttribute('aria-label') || d.getAttribute('aria-labelledby'))
        }))""")

    @mcp.tool()
    async def br_ui3_check_skip_to_content_link() -> dict[str, bool]:
        """Kiem tra trang co lien ket 'Skip to content' cho nguoi dung ban phim khong."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const firstLinks = Array.from(document.querySelectorAll('a')).slice(0, 5);
            return {has_skip_link: firstLinks.some(a => /skip|main content/i.test(a.innerText || ''))};
        }""")

    @mcp.tool()
    async def br_ui3_check_page_height_to_viewport_ratio() -> dict[str, Any]:
        """Do ty le chieu cao trang so voi chieu cao man hinh (so lan cuon)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => ({scrollHeight: document.body.scrollHeight, viewportHeight: window.innerHeight, screens: Number((document.body.scrollHeight / Math.max(1, window.innerHeight)).toFixed(2))})")

    @mcp.tool()
    async def br_ui3_list_aria_live_regions() -> list[dict[str, str]]:
        """Liet ke cac vung thong bao dong aria-live (toast/status/alert)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('[aria-live], [role=\"alert\"], [role=\"status\"]')).slice(0, 20).map(e => ({tag: e.tagName, role: e.getAttribute('role') || '', live: e.getAttribute('aria-live') || ''}))")

    @mcp.tool()
    async def br_ui3_check_autofocus_elements() -> int:
        """Dem so phan tu gan thuoc tinh autofocus tren trang."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => document.querySelectorAll('[autofocus]').length")

    @mcp.tool()
    async def br_ui3_check_video_autoplay_unmuted() -> int:
        """Phat hien video tu dong phat nhung khong tat tieng (vi pham UX)."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('video[autoplay]')).filter(v => !v.muted).length")

    @mcp.tool()
    async def br_ui3_extract_header_nav_links() -> list[dict[str, str]]:
        """Trich xuat cac muc menu chinh trong <header> / <nav>."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('header a, nav a')).slice(0, 30).map(a => ({text: a.innerText.trim(), href: a.href}))")

    @mcp.tool()
    async def br_ui3_extract_footer_links() -> list[dict[str, str]]:
        """Trich xuat cac lien ket trong khu vuc <footer>."""
        page = await STATE.ensure_page()
        return await page.evaluate("() => Array.from(document.querySelectorAll('footer a')).slice(0, 40).map(a => ({text: a.innerText.trim(), href: a.href}))")

    @mcp.tool()
    async def br_ui3_count_interactive_controls() -> dict[str, int]:
        """Thong ke tong so nut, link, input, select, textarea, checkbox/radio."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            links: document.querySelectorAll('a').length,
            buttons: document.querySelectorAll('button').length,
            inputs: document.querySelectorAll('input').length,
            selects: document.querySelectorAll('select').length,
            textareas: document.querySelectorAll('textarea').length
        })""")

    @mcp.tool()
    async def br_ui3_measure_element_spacing(selector_a: str, selector_b: str) -> dict[str, Any]:
        """Do khoang cach pixel (ngang va doc) giua 2 phan tu tren man hinh."""
        page = await STATE.ensure_page()
        return await page.evaluate("""([sa, sb]) => {
            const a = document.querySelector(sa)?.getBoundingClientRect();
            const b = document.querySelector(sb)?.getBoundingClientRect();
            if (!a || !b) return {error: 'element_not_found'};
            return {dx_px: Math.round(b.left - a.right), dy_px: Math.round(b.top - a.bottom)};
        }""", [selector_a, selector_b])

    @mcp.tool()
    async def br_ui3_inject_temporary_css(css_code: str) -> dict[str, str]:
        """Tiêm nhanh 1 doan CSS tam thoi vao trang dang mo de thu nghiem sua giao dien live."""
        page = await STATE.ensure_page()
        await page.add_style_tag(content=css_code)
        return {"status": "css_injected", "chars": str(len(css_code))}

    @mcp.tool()
    async def br_ui3_design_system_extract_summary() -> dict[str, Any]:
        """Trich xuat nhanh he thong thiet ke (Design System) cua trang web: font, mau, bo goc, khung luoi."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => {
            const body = getComputedStyle(document.body);
            const h1 = document.querySelector('h1') ? getComputedStyle(document.querySelector('h1')) : null;
            const btn = document.querySelector('button') ? getComputedStyle(document.querySelector('button')) : null;
            return {
                body_font: body.fontFamily, body_size: body.fontSize, body_bg: body.backgroundColor, body_color: body.color,
                h1_size: h1?.fontSize || null, h1_weight: h1?.fontWeight || null,
                button_bg: btn?.backgroundColor || null, button_radius: btn?.borderRadius || null
            };
        }""")

    @mcp.tool()
    async def br_ui3_ux_health_scorecard() -> dict[str, Any]:
        """Cham diem UX/UI tong hop cho trang web dang mo (viewport, overflow, broken imgs, small text, semantic)."""
        page = await STATE.ensure_page()
        return await page.evaluate("""() => ({
            url: location.href,
            has_viewport: !!document.querySelector('meta[name="viewport"]'),
            horizontal_overflow: document.documentElement.scrollWidth > window.innerWidth,
            broken_images: Array.from(document.querySelectorAll('img')).filter(i => i.complete && i.naturalWidth === 0).length,
            missing_alt: Array.from(document.querySelectorAll('img')).filter(i => !i.alt).length,
            h1_count: document.querySelectorAll('h1').length,
            has_main_landmark: !!document.querySelector('main, [role="main"]')
        })""")

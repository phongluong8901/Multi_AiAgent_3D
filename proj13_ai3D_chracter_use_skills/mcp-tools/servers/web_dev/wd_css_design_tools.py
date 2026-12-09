import colorsys
import math
import re
from typing import Any


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _rgb_to_hex(r: int, g: int, b: int) -> str:
    return f"#{max(0, min(255, r)):02x}{max(0, min(255, g)):02x}{max(0, min(255, b)):02x}"


def _luminance(rgb: tuple[int, int, int]) -> float:
    def ch(c: int) -> float:
        s = c / 255.0
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2])


def _contrast(c1: str, c2: str) -> float:
    l1, l2 = _luminance(_hex_to_rgb(c1)), _luminance(_hex_to_rgb(c2))
    hi, lo = max(l1, l2), min(l1, l2)
    return round((hi + 0.05) / (lo + 0.05), 2)


def register_wd_css_design_tools(mcp):
    @mcp.tool()
    def wd_css_wcag_contrast_audit(fg_hex: str, bg_hex: str) -> dict[str, Any]:
        """Kiem tra do tuong phan mau WCAG AA/AAA cho chu thuong va chu lon."""
        ratio = _contrast(fg_hex, bg_hex)
        return {"fg": fg_hex, "bg": bg_hex, "ratio": ratio, "aa_normal": ratio >= 4.5, "aa_large": ratio >= 3.0, "aaa_normal": ratio >= 7.0}

    @mcp.tool()
    def wd_css_tailwind_color_scale(base_hex: str) -> dict[str, str]:
        """Sinh thang mau 50..950 theo phong cach Tailwind tu 1 mau goc HEX."""
        r, g, b = _hex_to_rgb(base_hex)
        h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
        stops = {"50": 0.96, "100": 0.91, "200": 0.82, "300": 0.70, "400": 0.58, "500": 0.48, "600": 0.40, "700": 0.32, "800": 0.24, "900": 0.17, "950": 0.10}
        out = {}
        for k, lv in stops.items():
            rr, gg, bb = colorsys.hls_to_rgb(h, lv, s)
            out[k] = _rgb_to_hex(int(rr * 255), int(gg * 255), int(bb * 255))
        return out

    @mcp.tool()
    def wd_css_color_harmonies(base_hex: str) -> dict[str, list[str]]:
        """Tao bo phoi mau Complementary, Analogous, Triadic va Split-Complementary."""
        r, g, b = _hex_to_rgb(base_hex)
        h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
        def shift(deg: float) -> str:
            rr, gg, bb = colorsys.hls_to_rgb((h + deg / 360.0) % 1.0, l, s)
            return _rgb_to_hex(int(rr * 255), int(gg * 255), int(bb * 255))
        return {
            "complementary": [base_hex, shift(180)],
            "analogous": [shift(-30), base_hex, shift(30)],
            "triadic": [base_hex, shift(120), shift(240)],
            "split_complementary": [base_hex, shift(150), shift(210)],
        }

    @mcp.tool()
    def wd_css_best_text_color_on_bg(bg_hex: str) -> dict[str, Any]:
        """Chon mau chu toi uu (#0f172a hoac #ffffff) tren mot mau nen bat ky."""
        c_dark = _contrast("#0f172a", bg_hex)
        c_light = _contrast("#ffffff", bg_hex)
        best = "#0f172a" if c_dark >= c_light else "#ffffff"
        return {"bg": bg_hex, "recommended_text": best, "ratio": max(c_dark, c_light)}

    @mcp.tool()
    def wd_css_fluid_clamp(min_px: float, max_px: float, min_vw: float = 375, max_vw: float = 1280) -> dict[str, str]:
        """Tinh bieu thuc CSS clamp() cho typography/spacing co dan muot ma theo viewport."""
        slope = (max_px - min_px) / max(1.0, (max_vw - min_vw))
        intercept_rem = (min_px - slope * min_vw) / 16.0
        preferred = f"{round(intercept_rem, 4)}rem + {round(slope * 100, 4)}vw"
        return {"css": f"clamp({round(min_px/16, 4)}rem, {preferred}, {round(max_px/16, 4)}rem)"}

    @mcp.tool()
    def wd_css_modular_type_scale(base_px: float = 16.0, ratio: float = 1.25) -> dict[str, str]:
        """Tao thang kich thuoc chu (Modular Type Scale) tu xs den 4xl."""
        steps = {"xs": -2, "sm": -1, "base": 0, "lg": 1, "xl": 2, "2xl": 3, "3xl": 4, "4xl": 5}
        return {k: f"{round(base_px * (ratio ** p) / 16.0, 3)}rem ({round(base_px * (ratio ** p), 1)}px)" for k, p in steps.items()}

    @mcp.tool()
    def wd_css_px_to_rem_batch(px_values: list[float], root_px: float = 16.0) -> dict[str, str]:
        """Quy doi hang loat gia tri px sang rem."""
        return {f"{p}px": f"{round(p / root_px, 4)}rem" for p in px_values}

    @mcp.tool()
    def wd_css_spacing_scale_css(unit_px: int = 4) -> str:
        """Sinh bo CSS custom properties khoang cach (--space-1 .. --space-16)."""
        steps = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16]
        return ":root {\n" + "\n".join(f"  --space-{s}: {(s * unit_px) / 16.0}rem;" for s in steps) + "\n}"

    @mcp.tool()
    def wd_css_elevation_shadows_css() -> str:
        """Sinh thang do bong (elevation shadow sm/md/lg/xl) hien dai."""
        return ''':root {
  --shadow-sm: 0 1px 2px rgba(15,23,42,.06);
  --shadow-md: 0 4px 12px rgba(15,23,42,.08);
  --shadow-lg: 0 12px 28px rgba(15,23,42,.12);
  --shadow-xl: 0 24px 48px rgba(15,23,42,.16);
}'''

    @mcp.tool()
    def wd_css_modern_reset() -> str:
        """Sinh CSS Reset hien dai, gon nhe (box-sizing, img max-width, font inherit)."""
        return '''*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; line-height: 1.5; -webkit-font-smoothing: antialiased; }
img, picture, video, canvas, svg { display: block; max-width: 100%; }
input, button, textarea, select { font: inherit; }'''

    @mcp.tool()
    def wd_css_grid_auto_fit(min_col_px: int = 260, gap_px: int = 20) -> str:
        """Sinh CSS Grid responsive tu dong chia cot khong can media query."""
        return f".auto-grid {{ display: grid; grid-template-columns: repeat(auto-fit, minmax({min_col_px}px, 1fr)); gap: {gap_px}px; }}"

    @mcp.tool()
    def wd_css_holy_grail_layout() -> str:
        """Sinh CSS Grid Holy Grail Layout (Header, Sidebar, Main, Footer)."""
        return '''.app-shell { display: grid; min-height: 100vh; grid-template-rows: 60px 1fr auto; grid-template-columns: 240px 1fr; grid-template-areas: "hdr hdr" "nav main" "ftr ftr"; }
@media (max-width: 768px) { .app-shell { grid-template-columns: 1fr; grid-template-areas: "hdr" "main" "ftr"; } }'''

    @mcp.tool()
    def wd_css_glassmorphism_card(blur_px: int = 12) -> str:
        """Sinh class CSS hieu ung kinh mo (Glassmorphism) tinh te."""
        return f".glass-card {{ background: rgba(255,255,255,0.72); backdrop-filter: blur({blur_px}px); -webkit-backdrop-filter: blur({blur_px}px); border: 1px solid rgba(255,255,255,0.4); border-radius: 16px; }}"

    @mcp.tool()
    def wd_css_dark_mode_tokens() -> str:
        """Sinh bo bien CSS Light + Dark mode (data-theme='dark' va prefers-color-scheme)."""
        return ''':root { --bg: #ffffff; --surface: #f8fafc; --ink: #0f172a; --muted: #64748b; --border: #e2e8f0; }
[data-theme="dark"] { --bg: #0b1120; --surface: #111827; --ink: #f1f5f9; --muted: #94a3b8; --border: #1e293b; }'''

    @mcp.tool()
    def wd_css_keyframe_fade_up() -> str:
        """Sinh CSS animation fade-in-up muot ma kem ho tro prefers-reduced-motion."""
        return '''@keyframes fadeUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
.fade-up { animation: fadeUp 0.35s ease-out both; }
@media (prefers-reduced-motion: reduce) { .fade-up { animation: none; } }'''

    @mcp.tool()
    def wd_css_keyframe_shimmer() -> str:
        """Sinh CSS animation shimmer cho skeleton loading."""
        return '''@keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
.shimmer { background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%); background-size: 200% 100%; animation: shimmer 1.4s infinite; }'''

    @mcp.tool()
    def wd_css_linear_gradient(c1: str = "#4f46e5", c2: str = "#06b6d4", angle: int = 135) -> str:
        """Tao khai bao CSS linear-gradient."""
        return f"background: linear-gradient({angle}deg, {c1}, {c2});"

    @mcp.tool()
    def wd_css_mesh_gradient_bg(c1: str = "#6366f1", c2: str = "#0ea5e9", c3: str = "#14b8a6") -> str:
        """Tao nen CSS radial mesh gradient hien dai cho Hero/Auth page."""
        return f"background-color: #0f172a; background-image: radial-gradient(at 15% 20%, {c1}55 0px, transparent 50%), radial-gradient(at 85% 10%, {c2}44 0px, transparent 50%), radial-gradient(at 60% 85%, {c3}44 0px, transparent 50%);"

    @mcp.tool()
    def wd_css_custom_scrollbar() -> str:
        """Sinh CSS tuy chinh thanh cuon mong gon."""
        return '''::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 999px; }
::-webkit-scrollbar-thumb:hover { background: #94a3b8; }'''

    @mcp.tool()
    def wd_css_print_stylesheet() -> str:
        """Sinh @media print CSS de in trang web/bao cao sach se."""
        return '''@media print { nav, aside, footer, .no-print { display: none !important; } body { background: #fff; color: #000; font-size: 11pt; } a[href]::after { content: " (" attr(href) ")"; font-size: 9pt; } }'''

    @mcp.tool()
    def wd_css_focus_ring_accessible(color: str = "#4f46e5") -> str:
        """Sinh quy tac :focus-visible chuan Accessibility cho keyboard navigation."""
        return f":focus-visible {{ outline: 2px solid {color}; outline-offset: 2px; }}"

    @mcp.tool()
    def wd_css_truncate_multiline(lines: int = 2) -> str:
        """Sinh CSS cat dong van ban sau N dong (line-clamp)."""
        return f".clamp-{lines} {{ display: -webkit-box; -webkit-line-clamp: {max(1, lines)}; -webkit-box-orient: vertical; overflow: hidden; }}"

    @mcp.tool()
    def wd_css_aspect_ratio_calc(width: int, height: int) -> dict[str, Any]:
        """Tinh ty le khung hinh toi gian va CSS aspect-ratio tuong ung."""
        g = math.gcd(max(1, width), max(1, height))
        return {"ratio": f"{width // g}/{height // g}", "css": f"aspect-ratio: {width // g} / {height // g};", "decimal": round(width / max(1, height), 4)}

    @mcp.tool()
    def wd_css_breakpoints_map() -> dict[str, str]:
        """Tra ve bo media query breakpoints chuan Tailwind/Bootstrap."""
        return {"sm": "@media (min-width: 640px)", "md": "@media (min-width: 768px)", "lg": "@media (min-width: 1024px)", "xl": "@media (min-width: 1280px)", "2xl": "@media (min-width: 1536px)"}

    @mcp.tool()
    def wd_css_zindex_scale() -> str:
        """Sinh thang z-index co he thong tranh xung dot layer."""
        return ":root { --z-base: 0; --z-dropdown: 20; --z-sticky: 30; --z-overlay: 40; --z-modal: 50; --z-toast: 60; }"

    @mcp.tool()
    def wd_css_specificity_calculator(selector: str) -> dict[str, Any]:
        """Tinh do uu tien CSS Specificity (ID, Class/Attr/Pseudo-class, Element) cua mot selector."""
        ids = len(re.findall(r"#[A-Za-z0-9_-]+", selector))
        classes = len(re.findall(r"\.[A-Za-z0-9_-]+|\[[^\]]+\]|:(?!:)[A-Za-z-]+", selector))
        elems = len(re.findall(r"(?:^|[\s>+~])([A-Za-z][A-Za-z0-9-]*)", selector))
        return {"selector": selector, "specificity": [ids, classes, elems], "score": ids * 100 + classes * 10 + elems}

    @mcp.tool()
    def wd_css_google_fonts_import(family: str = "Inter", weights: str = "400;500;600;700") -> str:
        """Sinh the <link> nhung Google Fonts voi display=swap toi uu hieu nang."""
        fam = family.replace(" ", "+")
        return f'<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family={fam}:wght@{weights}&display=swap" rel="stylesheet">'

    @mcp.tool()
    def wd_css_svg_wave_divider(color: str = "#f8fafc", height: int = 80) -> str:
        """Sinh SVG song chia khu vuc (Wave Divider) cho Landing Page."""
        return f'<svg viewBox="0 0 1440 {height}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg"><path fill="{color}" d="M0,{height//2} C360,{height} 1080,0 1440,{height//2} L1440,{height} L0,{height} Z"/></svg>'

    @mcp.tool()
    def wd_css_svg_dot_pattern(dot_color: str = "#cbd5e1", gap: int = 20) -> str:
        """Sinh SVG nen cham bi (Dot Grid Pattern) cho khu vuc Hero/Canvas."""
        return f'<svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg"><defs><pattern id="dots" width="{gap}" height="{gap}" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.5" fill="{dot_color}"/></pattern></defs><rect width="100%" height="100%" fill="url(#dots)"/></svg>'

    @mcp.tool()
    def wd_css_svg_logo_monogram(letters: str = "AI", bg: str = "#4f46e5", fg: str = "#ffffff") -> str:
        """Sinh logo vuong bo goc SVG monogram sac net cho Web App."""
        txt = letters[:3].upper()
        return f'<svg width="64" height="64" viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="14" fill="{bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="{fg}" font-family="Inter,sans-serif" font-weight="700" font-size="24">{txt}</text></svg>'

    @mcp.tool()
    def wd_css_svg_status_badge(label: str, value: str, color: str = "#10b981") -> str:
        """Sinh SVG badge trang thai phong cach shields.io (VD: build | passing)."""
        w1, w2 = max(50, len(label) * 8 + 16), max(50, len(value) * 8 + 16)
        return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w1+w2}" height="24"><rect width="{w1}" height="24" rx="4" fill="#334155"/><rect x="{w1}" width="{w2}" height="24" rx="4" fill="{color}"/><text x="{w1//2}" y="16" fill="#fff" font-family="sans-serif" font-size="11" text-anchor="middle">{label}</text><text x="{w1+w2//2}" y="16" fill="#fff" font-family="sans-serif" font-size="11" text-anchor="middle">{value}</text></svg>'

    @mcp.tool()
    def wd_css_svg_avatar_initials(initials: str = "AD", bg: str = "#0ea5e9") -> str:
        """Sinh SVG avatar hinh tron kem chu cai dau."""
        return f'<svg width="48" height="48" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><circle cx="24" cy="24" r="24" fill="{bg}"/><text x="24" y="29" fill="#fff" font-family="sans-serif" font-weight="600" font-size="16" text-anchor="middle">{initials[:2].upper()}</text></svg>'

    @mcp.tool()
    def wd_css_svg_spinner(color: str = "#4f46e5", size: int = 24) -> str:
        """Sinh SVG loading spinner nhe nhang khong can thu vien."""
        return f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="10" stroke="{color}" stroke-opacity="0.25" stroke-width="3" fill="none"/><path d="M22 12a10 10 0 0 1-10 10" stroke="{color}" stroke-width="3" stroke-linecap="round" fill="none"><animateTransform attributeName="transform" type="rotate" from="0 12 12" to="360 12 12" dur="0.8s" repeatCount="indefinite"/></path></svg>'

    @mcp.tool()
    def wd_css_svg_donut_progress(percent: float = 75, color: str = "#4f46e5", size: int = 80) -> str:
        """Sinh SVG bieu do vong tron tien do (Donut Progress)."""
        p = max(0.0, min(100.0, percent))
        r = 32
        c = round(2 * math.pi * r, 2)
        off = round(c * (1 - p / 100.0), 2)
        return f'<svg width="{size}" height="{size}" viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg"><circle cx="40" cy="40" r="{r}" fill="none" stroke="#e2e8f0" stroke-width="8"/><circle cx="40" cy="40" r="{r}" fill="none" stroke="{color}" stroke-width="8" stroke-dasharray="{c}" stroke-dashoffset="{off}" transform="rotate(-90 40 40)"/><text x="40" y="45" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="700" fill="#0f172a">{int(p)}%</text></svg>'

    @mcp.tool()
    def wd_css_hex_to_rgba(hex_color: str, alpha: float = 0.5) -> str:
        """Chuyen ma mau HEX sang chuoi CSS rgba(r, g, b, a)."""
        r, g, b = _hex_to_rgb(hex_color)
        return f"rgba({r}, {g}, {b}, {max(0.0, min(1.0, alpha))})"

    @mcp.tool()
    def wd_css_rgb_to_hex_tool(r: int, g: int, b: int) -> str:
        """Chuyen bo gia tri R, G, B sang ma mau HEX."""
        return _rgb_to_hex(r, g, b)

    @mcp.tool()
    def wd_css_mix_two_colors(hex_a: str, hex_b: str, weight_a: float = 0.5) -> str:
        """Tron 2 mau HEX theo ty le weight_a (0..1)."""
        w = max(0.0, min(1.0, weight_a))
        ra, ga, ba = _hex_to_rgb(hex_a)
        rb, gb, bb = _hex_to_rgb(hex_b)
        return _rgb_to_hex(int(ra * w + rb * (1 - w)), int(ga * w + gb * (1 - w)), int(ba * w + bb * (1 - w)))

    @mcp.tool()
    def wd_css_darken_or_lighten(hex_color: str, delta_lightness: float = -0.1) -> str:
        """Lam sang (+delta) hoac lam toi (-delta) mot mau HEX."""
        r, g, b = _hex_to_rgb(hex_color)
        h, l, s = colorsys.rgb_to_hls(r / 255.0, g / 255.0, b / 255.0)
        l2 = max(0.0, min(1.0, l + delta_lightness))
        rr, gg, bb = colorsys.hls_to_rgb(h, l2, s)
        return _rgb_to_hex(int(rr * 255), int(gg * 255), int(bb * 255))

    @mcp.tool()
    def wd_css_font_pairing_presets() -> list[dict[str, str]]:
        """Goi y 5 cap font chu dep, hien dai cho Web App & Landing Page."""
        return [
            {"style": "SaaS Clean", "heading": "Plus Jakarta Sans", "body": "Inter", "mono": "JetBrains Mono"},
            {"style": "Editorial", "heading": "Newsreader", "body": "Source Sans 3", "mono": "IBM Plex Mono"},
            {"style": "Developer Docs", "heading": "Space Grotesk", "body": "Inter", "mono": "Fira Code"},
            {"style": "Fintech Trust", "heading": "Manrope", "body": "DM Sans", "mono": "Roboto Mono"},
            {"style": "Minimalist", "heading": "Geist", "body": "Geist", "mono": "Geist Mono"},
        ]

    @mcp.tool()
    def wd_css_color_palette_presets() -> list[dict[str, str]]:
        """Goi y 5 bo bang mau chuyen nghiep (SaaS, Dark Pro, Emerald, Slate, Amber)."""
        return [
            {"name": "Indigo SaaS", "primary": "#4f46e5", "bg": "#f8fafc", "surface": "#ffffff", "ink": "#0f172a"},
            {"name": "Obsidian Dark", "primary": "#38bdf8", "bg": "#0b1120", "surface": "#111827", "ink": "#f1f5f9"},
            {"name": "Emerald Fintech", "primary": "#059669", "bg": "#f0fdf4", "surface": "#ffffff", "ink": "#064e3b"},
            {"name": "Editorial Warm", "primary": "#b45309", "bg": "#fafaf9", "surface": "#ffffff", "ink": "#1c1917"},
            {"name": "Slate Enterprise", "primary": "#2563eb", "bg": "#f1f5f9", "surface": "#ffffff", "ink": "#0f172a"},
        ]

    @mcp.tool()
    def wd_css_container_query_snippet(name: str = "card", min_width_px: int = 420) -> str:
        """Sinh CSS Container Query (@container) cho component responsive doc lap."""
        return f".{name}-wrap {{ container-type: inline-size; container-name: {name}; }}\n@container {name} (min-width: {min_width_px}px) {{ .{name} {{ display: flex; gap: 1rem; }} }}"

    @mcp.tool()
    def wd_css_sticky_table_header() -> str:
        """Sinh CSS giu co dinh tieu de bang (sticky thead) khi cuon du lieu dai."""
        return ".table-wrap { max-height: 480px; overflow: auto; } .table-wrap thead th { position: sticky; top: 0; background: #f8fafc; z-index: 2; }"

    @mcp.tool()
    def wd_css_visually_hidden_sr_only() -> str:
        """Sinh class .sr-only an tren man hinh nhung van doc duoc boi Screen Reader."""
        return ".sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }"

    @mcp.tool()
    def wd_css_prose_typography_css() -> str:
        """Sinh CSS dinh dang bai viet/tai lieu (.prose) de doc chuan 65ch."""
        return ".prose { max-width: 65ch; line-height: 1.75; color: #1e293b; } .prose h1,.prose h2 { line-height: 1.25; margin-top: 1.8em; } .prose p { margin: 1em 0; }"

    @mcp.tool()
    def wd_css_lint_important_count(css_text: str) -> dict[str, Any]:
        """Dem so lan lam dung `!important` va so quy tac trong doan CSS."""
        imp = len(re.findall(r"!important", css_text, flags=re.I))
        rules = len(re.findall(r"\{[^{}]*\}", css_text))
        return {"rules": rules, "important_count": imp, "warning": imp > 5}

    @mcp.tool()
    def wd_css_extract_hex_colors(css_text: str) -> list[str]:
        """Trich xuat tat ca ma mau HEX duy nhat trong doan CSS/HTML."""
        return sorted(set(c.lower() for c in re.findall(r"#[0-9a-fA-F]{3,8}\b", css_text)))

    @mcp.tool()
    def wd_css_extract_custom_vars(css_text: str) -> list[str]:
        """Trich xuat danh sach ten bien CSS (--*) dinh nghia trong doan CSS."""
        return sorted(set(re.findall(r"--[a-zA-Z0-9_-]+", css_text)))

    @mcp.tool()
    def wd_css_border_radius_scale() -> str:
        """Sinh thang bo goc CSS (--radius-sm den --radius-full)."""
        return ":root { --radius-xs: 4px; --radius-sm: 6px; --radius-md: 10px; --radius-lg: 16px; --radius-xl: 24px; --radius-full: 9999px; }"

    @mcp.tool()
    def wd_css_flexbox_center_patterns() -> dict[str, str]:
        """Tra ve cac mau Flexbox/Grid can giua va chia khoang pho bien."""
        return {
            "center_both": "display: grid; place-items: center;",
            "space_between": "display: flex; align-items: center; justify-content: space-between; gap: 1rem;",
            "stack_vertical": "display: flex; flex-direction: column; gap: 1rem;",
            "wrap_row": "display: flex; flex-wrap: wrap; gap: 0.75rem;",
        }

    @mcp.tool()
    def wd_css_tailwind_v4_theme_block(primary: str = "#4f46e5") -> str:
        """Sinh khoi `@theme` chuan Tailwind CSS v4."""
        return f'''@import "tailwindcss";
@theme {{
  --color-brand: {primary};
  --font-sans: "Inter", system-ui, sans-serif;
  --radius-card: 0.875rem;
}}'''

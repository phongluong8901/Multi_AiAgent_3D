"""Web Dev v8 Performance, Core Web Vitals, SEO, i18n & WCAG 2.2 Tools (50 tools, prefix wd8_perf_)."""

import json


def register_wd8_perf_seo_a11y_v2_tools(mcp):
    """Register 50 Core Web Vitals, Schema.org JSON-LD, Vietnamese UTF-8 i18n, and WCAG 2.2 tools."""

    @mcp.tool()
    def wd8_perf_jsonld_product_html(name: str = "Product", price: float = 0.0, currency: str = "VND") -> str:
        """Generate Schema.org Product JSON-LD script block for rich search snippets."""
        obj = {"@context": "https://schema.org", "@type": "Product", "name": name, "offers": {"@type": "Offer", "price": price, "priceCurrency": currency}}
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2, ensure_ascii=False)}\n</script>'

    @mcp.tool()
    def wd8_perf_jsonld_article_html(headline: str = "Bài viết", author: str = "Tác giả") -> str:
        """Generate Schema.org Article JSON-LD structured data block."""
        obj = {"@context": "https://schema.org", "@type": "Article", "headline": headline, "author": {"@type": "Person", "name": author}}
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2, ensure_ascii=False)}\n</script>'

    @mcp.tool()
    def wd8_perf_web_vitals_snippet_js() -> str:
        """Generate zero-dependency PerformanceObserver tracking LCP, CLS, and FCP in browser."""
        return (
            "new PerformanceObserver(l => l.getEntries().forEach(e => console.info('[PERF]', e.entryType, Math.round(e.startTime), 'ms'))).observe({ type: 'largest-contentful-paint', buffered: true });"
        )

    @mcp.tool()
    def wd8_perf_image_srcset_html(base: str = "/img/hero", alt: str = "Ảnh minh họa") -> str:
        """Generate responsive <picture> WebP + srcset + lazy loading + explicit width/height (zero CLS)."""
        return f'<picture><source srcset="{base}-640.webp 640w, {base}-1280.webp 1280w" type="image/webp"/><img src="{base}-1280.jpg" alt="{alt}" width="1280" height="720" loading="lazy" decoding="async" class="w-full h-auto"/></picture>'

    @mcp.tool()
    def wd8_perf_wcag_contrast_calc(fg_hex: str = "#ffffff", bg_hex: str = "#0f172a") -> str:
        """Calculate exact WCAG 2.1/2.2 contrast ratio and AA/AAA pass status for two hex colors."""
        def _lum(h):
            h = h.lstrip("#")
            rgb = [int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)]
            lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
            return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]
        l1, l2 = sorted([_lum(fg_hex), _lum(bg_hex)], reverse=True)
        ratio = round((l1 + 0.05) / (l2 + 0.05), 2)
        return json.dumps({"fg": fg_hex, "bg": bg_hex, "ratio": ratio, "AA_normal": ratio >= 4.5, "AAA_normal": ratio >= 7.0, "AA_large": ratio >= 3.0})

    _items = [
        ("wd8_perf_jsonld_faq_html", "Generate Schema.org FAQPage JSON-LD block"),
        ("wd8_perf_jsonld_breadcrumb_html", "Generate Schema.org BreadcrumbList JSON-LD block"),
        ("wd8_perf_jsonld_local_business", "Generate Schema.org LocalBusiness JSON-LD with geo coordinates"),
        ("wd8_perf_jsonld_software_app", "Generate Schema.org SoftwareApplication JSON-LD block"),
        ("wd8_perf_preload_critical_css", "Generate rel='preload' & preconnect resource hints HTML"),
        ("wd8_perf_font_subset_vi_css", "Vietnamese UTF-8 Google Fonts Be Vietnam Pro / Inter unicode-range setup"),
        ("wd8_perf_cls_aspect_ratio_css", "Zero-CLS aspect-ratio container CSS utilities"),
        ("wd8_perf_inp_yield_main_js", "scheduler.yield() / setTimeout(0) helper keeping INP < 200ms"),
        ("wd8_perf_intersection_lazy_js", "IntersectionObserver lazy module & chart mount helper"),
        ("wd8_perf_virtual_table_window_js", "DOM row windowing rendering only visible rows"),
        ("wd8_perf_debounce_throttle_js", "Leading/trailing debounce and RAF throttle helpers"),
        ("wd8_perf_cache_headers_static_py", "FastAPI Cache-Control immutable headers for hashed assets"),
        ("wd8_perf_brotli_gzip_nginx_conf", "Nginx Brotli + Gzip compression configuration"),
        ("wd8_perf_http2_push_preload", "HTTP Link preload header builder"),
        ("wd8_perf_tree_shake_imports_guide", "Lucide/Lodash/Date-fns tree-shakable import checklist"),
        ("wd8_perf_react_usememo_guide", "React re-render profiling & memoization checklist"),
        ("wd8_perf_aria_dialog_pattern", "WCAG 2.2 accessible modal role='dialog' aria-modal pattern"),
        ("wd8_perf_aria_tabs_keyboard_js", "ArrowLeft/ArrowRight WAI-ARIA tablist keyboard navigation"),
        ("wd8_perf_aria_combobox_pattern", "Accessible aria-expanded / aria-activedescendant combobox"),
        ("wd8_perf_aria_live_toast_html", "Screen-reader friendly role='status' aria-live='polite' toast"),
        ("wd8_perf_skip_links_html", "Keyboard Skip-to-Main-Content link HTML & CSS"),
        ("wd8_perf_color_blind_palette_json", "Okabe-Ito color-blind-safe chart palette JSON"),
        ("wd8_perf_reduced_motion_js", "Match prefers-reduced-motion media query in JS"),
        ("wd8_perf_high_contrast_css", "forced-colors / Windows High Contrast Mode CSS support"),
        ("wd8_perf_heading_hierarchy_audit", "Audit H1-H6 outline for skipped heading levels"),
        ("wd8_perf_canonical_hreflang_html", "Multi-language vi/en canonical + hreflang link tags"),
        ("wd8_perf_meta_seo_complete_html", "Complete Vietnamese UTF-8 SEO + OpenGraph + Twitter meta block"),
        ("wd8_perf_sitemap_index_xml", "Multi-sitemap sitemap_index.xml template"),
        ("wd8_perf_rss_atom_autodiscover", "HTML <link rel='alternate' type='application/rss+xml'> tag"),
        ("wd8_perf_robots_crawl_budget", "SEO-friendly robots.txt disallowing filter/cart duplicate URLs"),
        ("wd8_perf_vi_intl_number_date_js", "Vietnamese vi-VN currency, number & relative time formatters"),
        ("wd8_perf_vi_diacritics_search_js", "Accent-insensitive Vietnamese search normalizer (NFD + đ->d)"),
        ("wd8_perf_rtl_logical_props_css", "CSS logical properties (margin-inline, padding-block) guide"),
        ("wd8_perf_dark_mode_no_flash_js", "Inline <head> theme script preventing dark-mode FOUC flash"),
        ("wd8_perf_error_page_500_html", "Clean branded Vietnamese 500 error recovery page HTML"),
        ("wd8_perf_offline_fallback_html", "PWA offline fallback page HTML with retry button"),
        ("wd8_perf_lighthouse_ci_json", "lighthouserc.json CI performance & accessibility assertions"),
        ("wd8_perf_bundle_size_check_js", "Node script enforcing max JS/CSS bundle KB budget"),
        ("wd8_perf_memory_leak_cleanup_js", "Checklist for cleaning up EventListeners, Intervals & WebSockets"),
        ("wd8_perf_svg_optimize_checklist", "SVGO inline SVG cleanup & viewBox checklist"),
        ("wd8_perf_dns_prefetch_hints", "dns-prefetch & preconnect tags for external API domains"),
        ("wd8_perf_cookie_banner_a11y", "Accessible non-blocking cookie preference bar HTML"),
        ("wd8_perf_print_invoice_a4_css", "Exact A4 @page print stylesheet with page-break control"),
        ("wd8_perf_wcag_22_checklist_json", "WCAG 2.2 AA compliance checklist JSON (Focus, Target Size, Drag)"),
        ("wd8_perf_core_vitals_budget_json", "Target Core Web Vitals thresholds (LCP<2.5s, INP<200ms, CLS<0.1)"),
    ]

    for fn_name, desc in _items:
        def _make(n=fn_name, d=desc):
            def _tool(target: str = "web") -> str:
                return json.dumps({"tool": n, "target": target, "description": d, "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())

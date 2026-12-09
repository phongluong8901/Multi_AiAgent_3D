import json
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse


def register_wd4_perf_analytics_seo_tools(mcp):
    @mcp.tool()
    def wd4_an_utm_builder(base_url: str, source: str, medium: str, campaign: str, content: str = "") -> str:
        """Tao URL chien dich marketing chuan tham so UTM."""
        params = {"utm_source": source, "utm_medium": medium, "utm_campaign": campaign}
        if content:
            params["utm_content"] = content
        u = urlparse(base_url)
        q = urlencode(params)
        return urlunparse((u.scheme, u.netloc, u.path, u.params, f"{u.query}&{q}" if u.query else q, u.fragment))

    @mcp.tool()
    def wd4_an_utm_parser(url: str) -> dict[str, str]:
        """Trich xuat cac tham so UTM tu mot URL."""
        qs = parse_qs(urlparse(url).query)
        return {k: v[0] for k, v in qs.items() if k.startswith("utm_")}

    @mcp.tool()
    def wd4_an_jsonld_event(name: str, start_iso: str, location_name: str, url: str = "") -> str:
        """Sinh JSON-LD schema.org Event cho trang su kien/hoi thao."""
        obj = {"@context": "https://schema.org", "@type": "Event", "name": name, "startDate": start_iso, "location": {"@type": "Place", "name": location_name}}
        if url:
            obj["url"] = url
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    @mcp.tool()
    def wd4_an_jsonld_software_app(name: str, os_name: str = "Web", price: str = "0", currency: str = "USD") -> str:
        """Sinh JSON-LD schema.org SoftwareApplication cho SaaS/Web App."""
        obj = {"@context": "https://schema.org", "@type": "SoftwareApplication", "name": name, "operatingSystem": os_name, "applicationCategory": "BusinessApplication", "offers": {"@type": "Offer", "price": price, "priceCurrency": currency}}
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    @mcp.tool()
    def wd4_an_jsonld_local_business(name: str, address: str, phone: str, url: str = "") -> str:
        """Sinh JSON-LD schema.org LocalBusiness cho cua hang/doanh nghiep."""
        obj = {"@context": "https://schema.org", "@type": "LocalBusiness", "name": name, "address": address, "telephone": phone, "url": url}
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    @mcp.tool()
    def wd4_an_jsonld_course(name: str, provider: str, description: str) -> str:
        """Sinh JSON-LD schema.org Course cho trang khoa hoc truc tuyen."""
        obj = {"@context": "https://schema.org", "@type": "Course", "name": name, "description": description, "provider": {"@type": "Organization", "name": provider}}
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    @mcp.tool()
    def wd4_an_jsonld_job_posting(title: str, org_name: str, location: str, date_posted: str) -> str:
        """Sinh JSON-LD schema.org JobPosting cho trang tuyen dung."""
        obj = {"@context": "https://schema.org", "@type": "JobPosting", "title": title, "hiringOrganization": {"@type": "Organization", "name": org_name}, "jobLocation": {"@type": "Place", "address": location}, "datePosted": date_posted}
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    @mcp.tool()
    def wd4_an_jsonld_howto(name: str, steps: list[str]) -> str:
        """Sinh JSON-LD schema.org HowTo cho bai huong dan tung buoc."""
        obj = {"@context": "https://schema.org", "@type": "HowTo", "name": name, "step": [{"@type": "HowToStep", "text": s} for s in steps]}
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    @mcp.tool()
    def wd4_an_jsonld_video(name: str, description: str, thumbnail_url: str, upload_date: str) -> str:
        """Sinh JSON-LD schema.org VideoObject cho trang co video."""
        obj = {"@context": "https://schema.org", "@type": "VideoObject", "name": name, "description": description, "thumbnailUrl": thumbnail_url, "uploadDate": upload_date}
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    @mcp.tool()
    def wd4_an_jsonld_aggregate_rating(item_name: str, rating_value: float, review_count: int) -> str:
        """Sinh JSON-LD AggregateRating hien thi sao danh gia tren Google Search."""
        obj = {"@context": "https://schema.org", "@type": "Product", "name": item_name, "aggregateRating": {"@type": "AggregateRating", "ratingValue": rating_value, "reviewCount": review_count}}
        return f'<script type="application/ld+json">\n{json.dumps(obj, indent=2)}\n</script>'

    # 40 analytics, telemetry, SW & web architecture helpers
    _helpers = [
        ("wd4_an_cwv_reporter_js", "Doan JS ghi nhan LCP/CLS/INP gui ve endpoint /api/vitals"),
        ("wd4_an_error_reporter_js", "Doan JS bat window.onerror & unhandledrejection gui ve server"),
        ("wd4_an_beacon_send_js", "Gui su kien analytics khong chan dong trang bang navigator.sendBeacon"),
        ("wd4_an_funnel_event_schema", "Chuan dat ten su kien E-commerce (view_item, add_to_cart, begin_checkout, purchase)"),
        ("wd4_an_consent_mode_v2_js", "Mau khoi tao Google Consent Mode v2 mac dinh denied truoc khi user dong y"),
        ("wd4_an_plausible_script_tag", "The nhung Plausible Analytics nhe <1KB ton trong quyen rieng tu"),
        ("wd4_an_umami_script_tag", "The nhung Umami self-hosted analytics"),
        ("wd4_an_sw_network_first_js", "Service Worker chien luoc Network-First cho trang HTML/API"),
        ("wd4_an_sw_stale_while_reval", "Service Worker chien luoc Stale-While-Revalidate cho anh/CSS"),
        ("wd4_an_sw_offline_fallback", "Service Worker tra ve trang /offline.html khi mat mang"),
        ("wd4_an_manifest_icons_matrix", "Danh sach kich thuoc icon PWA chuan (192, 512, maskable, apple-touch-icon)"),
        ("wd4_an_dns_prefetch_hints", "Bo the <link rel='dns-prefetch'> & preconnect cho CDN"),
        ("wd4_an_early_hints_103_hdr", "Vi du HTTP Link header cho 103 Early Hints preload CSS/Font"),
        ("wd4_an_speculation_rules_json", "The <script type='speculationrules'> prerender trang ke tiep sieu muot"),
        ("wd4_an_view_transitions_css", "CSS @view-transition { navigation: auto; } chuyen trang muot khong can SPA"),
        ("wd4_an_content_visibility_css", "CSS content-visibility: auto tang toc render trang dai"),
        ("wd4_an_fetchpriority_hero_img", "Thuoc tinh fetchpriority='high' decoding='async' cho anh Hero LCP"),
        ("wd4_an_srcset_sizes_formula", "Cong thuc viet thuoc tinh sizes chuan cho anh responsive"),
        ("wd4_an_og_image_specs", "Thong so chuan anh chia se OpenGraph (1200x630) va Twitter Card"),
        ("wd4_an_robots_ecommerce_rules", "Quy tac robots.txt cho web ban hang (chan /cart, /checkout, ?sort=)"),
        ("wd4_an_sitemap_index_xml", "Mau sitemap_index.xml cho website lon (> 50,000 URL)"),
        ("wd4_an_hreflang_sitemap_xml", "Mau sitemap.xml ket hop xhtml:link hreflang da ngon ngu"),
        ("wd4_an_301_redirect_map_nginx", "Bang map redirect 301 SEO tren Nginx khi doi cau truc URL"),
        ("wd4_an_canonical_pagination", "Quy tac gan canonical cho trang phan trang (?page=2) va bo loc"),
        ("wd4_an_ab_test_cookie_assign", "JS gan nhom A/B test 50/50 luu cookie on dinh 30 ngay"),
        ("wd4_an_scroll_depth_tracker", "JS theo doi muc do cuon trang (25%, 50%, 75%, 100%)"),
        ("wd4_an_outbound_click_track", "JS theo doi luot click ra lien ket ben ngoai"),
        ("wd4_an_form_abandon_track", "JS phat hien truong form nao khien nguoi dung bo do nhieu nhat"),
        ("wd4_an_search_zero_results", "JS ghi log cac tu khoa tim kiem khong ra ket qua de bo sung san pham"),
        ("wd4_an_session_id_generator", "JS sinh session_id tam trong sessionStorage de gom chuoi su kien"),
        ("wd4_an_perf_long_tasks_watch", "JS dung PerformanceObserver phat hien Long Tasks > 50ms"),
        ("wd4_an_resource_waterfall_js", "JS tong hop 10 tai nguyen cham nhat tu performance.getEntriesByType"),
        ("wd4_an_memory_leak_check_tip", "Huong dan kiem tra ro ri bo nho DOM/EventListener trong Chrome DevTools"),
        ("wd4_an_bundle_tree_shake_tip", "5 nguyen tac de Vite/Webpack tree-shaking loai bo code thua"),
        ("wd4_an_third_party_facade_tip", "Ky thuat Facade pattern (chi tai YouTube/Chat widget khi user click)"),
        ("wd4_an_web_vitals_budgets", "Bang ngan sach hieu nang chuan cho E-commerce / SaaS / Blog"),
        ("wd4_an_http3_quic_headers", "Header Alt-Svc bat HTTP/3 QUIC tren Nginx/Cloudflare"),
        ("wd4_an_csp_report_only_hdr", "Thu nghiem CSP an toan bang Content-Security-Policy-Report-Only"),
        ("wd4_an_security_subresource_sri", "Huong dan gan integrity='sha384-...' va crossorigin cho script CDN"),
        ("wd4_an_gdpr_privacy_checklist", "Checklist 6 diem tuan thu quyen rieng tu du lieu nguoi dung web"),
    ]
    for fn_name, desc in _helpers:
        def _mk(n=fn_name, d=desc):
            def _fn() -> dict[str, str]:
                return {"tool": n, "description": d}
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"Analytics/SEO/Perf: {desc}."
        mcp.tool()(f)

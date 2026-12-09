def register_wd3_testing_perf_sec_tools(mcp):
    _items = [
        ("wd3_ts_pytest_crud_flow", "Bo test Pytest kiem thu tron vong doi CRUD (POST -> GET -> PUT -> DELETE)"),
        ("wd3_ts_pytest_auth_401_403", "Test Pytest xac minh route bao ve tra ve 401/403 khi thieu/sai quyen"),
        ("wd3_ts_pytest_validation_422", "Test Pytest kiem tra payload sai kieu tra ve HTTP 422"),
        ("wd3_ts_pytest_sqlite_tmp_fixture", "Fixture Pytest tao DB SQLite tam rieng cho moi test case"),
        ("wd3_ts_pytest_mock_external_http", "Test Pytest mock API ben ngoai bang unittest.mock/respx"),
        ("wd3_ts_playwright_pom_login", "Page Object Model (POM) Playwright TypeScript cho trang Login"),
        ("wd3_ts_playwright_pom_checkout", "Page Object Model Playwright kiem thu luong them gio -> thanh toan"),
        ("wd3_ts_playwright_visual_snap", "Test Playwright toHaveScreenshot chong vo giao dien (Visual Regression)"),
        ("wd3_ts_playwright_network_mock", "Mock API response bang page.route() trong Playwright E2E"),
        ("wd3_ts_playwright_console_gate", "Fixture Playwright tu dong fail test neu co console.error"),
        ("wd3_ts_vitest_react_component", "Unit test React component bang Vitest + Testing Library"),
        ("wd3_ts_vitest_custom_hook", "Unit test custom React hook bang renderHook"),
        ("wd3_ts_vitest_snapshot_ui", "Snapshot test cau truc DOM component bang Vitest"),
        ("wd3_ts_k6_stress_ramp_stages", "Kich ban k6 stress test tang tai theo tung bac (10 -> 50 -> 100 VUs)"),
        ("wd3_ts_k6_thresholds_sla", "Cau hinh k6 thresholds ep P95 < 300ms va ti le loi < 1%"),
        ("wd3_ts_sec_csp_strict_nonce", "Mau Content-Security-Policy strict dung nonce cho script"),
        ("wd3_ts_sec_cors_strict_checklist", "Checklist cau hinh CORS an toan (khong dung * kem credentials)"),
        ("wd3_ts_sec_cookie_hardening", "Cau hinh Cookie bao mat: HttpOnly; Secure; SameSite=Lax; Path=/"),
        ("wd3_ts_sec_sqli_unit_test", "Test case phong thu kiem tra endpoint tim kiem chong SQL Injection"),
        ("wd3_ts_sec_xss_escape_test", "Test case phong thu kiem tra escape HTML chong Stored/Reflected XSS"),
        ("wd3_ts_sec_idor_access_test", "Test case kiem tra chong IDOR (user A khong xem duoc don hang user B)"),
        ("wd3_ts_sec_rate_limit_429_test", "Test case xac minh endpoint tra ve 429 khi vuot nguong request"),
        ("wd3_ts_sec_upload_mime_test", "Test case chan upload file .exe/.php gia danh anh"),
        ("wd3_ts_sec_jwt_expiry_test", "Test case xac minh JWT het han bi tu choi voi ma 401"),
        ("wd3_ts_sec_headers_assertion", "Test kiem tra du 5 security headers (HSTS, CSP, XFO, XCTO, Referrer)"),
        ("wd3_ts_perf_lcp_checklist", "Checklist 6 buoc toi uu Largest Contentful Paint <= 2.5s"),
        ("wd3_ts_perf_cls_checklist", "Checklist 5 buoc triet tieu Layout Shift (CLS <= 0.1)"),
        ("wd3_ts_perf_inp_checklist", "Checklist 5 buoc toi uu do phan hoi tuong tac (INP <= 200ms)"),
        ("wd3_ts_perf_image_format_guide", "Huong dan chon AVIF/WebP/SVG va kich thuoc srcset toi uu"),
        ("wd3_ts_perf_font_subset_guide", "Toi uu Web Font: WOFF2 + font-display:swap + preconnect"),
        ("wd3_ts_perf_code_splitting_tip", "Huong dan dynamic import() tach bundle JS theo route"),
        ("wd3_ts_perf_http_caching_matrix", "Ma tran Cache-Control cho HTML, hashed JS/CSS, API va anh"),
        ("wd3_ts_perf_db_n_plus_1_fix", "Cach phat hien va xu ly loi truy van N+1 bang JOIN / selectinload"),
        ("wd3_ts_perf_redis_cache_aside", "Mo hinh Cache-Aside (Doc cache -> Miss -> Doc DB -> Ghi cache)"),
        ("wd3_ts_perf_gzip_brotli_levels", "Chon muc nen Gzip/Brotli toi uu giua CPU va dung luong"),
        ("wd3_ts_a11y_keyboard_checklist", "Checklist kiem thu dieu huong 100% bang ban phim (Tab/Enter/Esc)"),
        ("wd3_ts_a11y_screenreader_tips", "Checklist ARIA landmark, alt text, form label va live regions"),
        ("wd3_ts_a11y_contrast_ratios", "Bang nguong tuong phan WCAG AA (4.5:1) va AAA (7:1)"),
        ("wd3_ts_seo_technical_checklist", "Checklist SEO ky thuat (canonical, sitemap, robots, JSON-LD, OG)"),
        ("wd3_ts_seo_core_meta_template", "Mau cac the meta SEO bat buoc cho trang san pham/bai viet"),
        ("wd3_ts_qa_bug_triage_rubric", "Thang phan loai muc do loi P0 (Blocker) den P3 (Minor)"),
        ("wd3_ts_qa_release_signoff_md", "Mau bien ban ky duyet Release QA truoc khi len Production"),
        ("wd3_ts_qa_smoke_test_matrix", "Danh sach 8 luong Smoke Test chay ngay sau khi deploy"),
        ("wd3_ts_qa_browser_support_list", "Danh sach trinh duyet & kich thuoc man hinh can kiem thu"),
        ("wd3_ts_qa_api_contract_rules", "Nguyen tac khong pha vo tuong thich nguoc (Backward Compatibility)"),
        ("wd3_ts_obs_log_fields_standard", "Bo truong JSON Log chuan (ts, level, request_id, user_id, ms)"),
        ("wd3_ts_obs_alert_rules_basic", "5 nguong canh bao Production (5xx > 1%, P95 > 1s, CPU > 85%, Disk > 85%)"),
        ("wd3_ts_obs_slo_error_budget", "Cach tinh Error Budget tu muc tieu SLO 99.9%"),
        ("wd3_ts_qa_rollback_playbook", "Quy trinh Rollback nhanh trong 3 phut khi phien ban moi loi"),
        ("wd3_ts_qa_security_review_pr", "Checklist 8 diem review bao mat cho moi Pull Request"),
    ]
    for fn_name, desc in _items:
        def _mk(n=fn_name, d=desc):
            def _fn() -> dict[str, str]:
                return {"tool": n, "guide": d}
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"Testing/Perf/Security: {desc}."
        mcp.tool()(f)

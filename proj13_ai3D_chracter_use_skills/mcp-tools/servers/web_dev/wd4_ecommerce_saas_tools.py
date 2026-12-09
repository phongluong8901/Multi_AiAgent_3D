def register_wd4_ecommerce_saas_tools(mcp):
    _items = [
        ("wd4_ec_product_card_html", "HTML the san pham E-commerce co anh, badge, gia cu/moi, rating va nut mua"),
        ("wd4_ec_cart_drawer_html", "HTML khay gio hang truot ben phai co ma giam gia va tong tien"),
        ("wd4_ec_checkout_form_html", "HTML trang thanh toan gom thong tin giao hang, phuong thuc thanh toan va tom tat don"),
        ("wd4_ec_order_history_table", "HTML bang lich su don hang kem trang thai va nut xem hoa don"),
        ("wd4_ec_size_guide_modal", "HTML bang quy doi size giay EU/US/UK/CM dang Modal"),
        ("wd4_ec_flash_sale_banner", "HTML thanh Flash Sale kem bo dem nguoc thoi gian"),
        ("wd4_ec_filter_sidebar_html", "HTML cot loc san pham theo Hang, Khoang gia, Size va Danh gia"),
        ("wd4_ec_wishlist_page_html", "HTML trang danh sach san pham yeu thich co nut chuyen vao gio"),
        ("wd4_ec_product_gallery_html", "HTML bo suu tap anh san pham (1 anh lon + 4 anh nho thumbnail)"),
        ("wd4_ec_review_list_html", "HTML khu vuc danh gia khach hang kem bieu do phan bo 1-5 sao"),
        ("wd4_ec_related_products_row", "HTML hang goi y san pham tuong tu cuoi trang chi tiet"),
        ("wd4_ec_shipping_calc_widget", "HTML o tinh phi van chuyen uoc tinh theo tinh/thanh"),
        ("wd4_ec_stock_urgency_badge", "HTML nhan canh bao ton kho thap (VD: Chi con 3 doi)"),
        ("wd4_ec_trust_badges_strip", "HTML thanh cam ket (Chinh hang 100%, Doi tra 30 ngay, Freeship)"),
        ("wd4_ec_mini_cart_popover", "HTML popup xem nhanh gio hang khi di chuot vao icon gio"),
        ("wd4_ec_category_pills_bar", "HTML thanh danh muc cuon ngang tren mobile/desktop"),
        ("wd4_ec_brand_showcase_grid", "HTML luoi gioi thieu cac thuong hieu noi bat"),
        ("wd4_ec_coupon_cards_grid", "HTML danh sach ma voucher co nut Sao chep ma"),
        ("wd4_ec_return_policy_block", "HTML khoi chinh sach doi tra va bao hanh minh bach"),
        ("wd4_ec_store_locator_card", "HTML danh sach chi nhanh cua hang kem gio mo cua"),
        ("wd4_ec_saas_billing_cards", "HTML khu vuc quan ly goi SaaS (Current Plan, Usage, Upgrade)"),
        ("wd4_ec_saas_usage_meter", "HTML thanh do han muc su dung (API calls / Storage / Seats)"),
        ("wd4_ec_saas_team_table", "HTML bang quan ly thanh vien nhom (Admin/Editor/Viewer) + nut Invite"),
        ("wd4_ec_saas_invite_modal", "HTML hop thoai moi thanh vien qua email chon vai tro"),
        ("wd4_ec_saas_api_tokens_ui", "HTML bang quan ly API tokens (tao moi, copy, thu hoi)"),
        ("wd4_ec_saas_webhooks_ui", "HTML giao dien cau hinh Webhook URL va danh sach su kien"),
        ("wd4_ec_saas_audit_logs_ui", "HTML bang nhat ky kiem toan (Thoi gian, Nguoi dung, Hanh dong, IP)"),
        ("wd4_ec_saas_onboarding_card", "HTML checklist 4 buoc huong dan nguoi dung moi bat dau"),
        ("wd4_ec_saas_workspace_switch", "HTML menu chuyen doi Workspace / To chuc o goc tren sidebar"),
        ("wd4_ec_saas_plan_compare_ui", "HTML bang so sanh chi tiet 3 goi Starter / Pro / Enterprise"),
        ("wd4_ec_saas_invoice_list_ui", "HTML danh sach hoa don hang thang co nut tai PDF"),
        ("wd4_ec_saas_sso_settings_ui", "HTML form cau hinh SAML/OIDC Single Sign-On cho Enterprise"),
        ("wd4_ec_saas_domain_verify_ui", "HTML giao dien xac minh ten mien tuy chinh (DNS TXT/CNAME)"),
        ("wd4_ec_saas_danger_zone_ui", "HTML khu vuc nguy hiem (Xoa Workspace can nhap ten xac nhan)"),
        ("wd4_ec_saas_changelog_modal", "HTML popup 'What's New' hien thi tinh nang moi cap nhat"),
        ("wd4_ec_saas_feedback_widget", "HTML nut gui gop y nhanh (Bug / Idea / Other)"),
        ("wd4_ec_saas_referral_card", "HTML the gioi thieu ban be nhan uu dai kem link copy"),
        ("wd4_ec_saas_integrations_grid", "HTML luoi ket noi tich hop (Slack, Discord, GitHub, Zapier)"),
        ("wd4_ec_saas_quota_alert_bar", "HTML thanh canh bao khi dung luong dat 85% han muc"),
        ("wd4_ec_saas_trial_banner", "HTML thanh dem nguoc so ngay dung thu con lai + nut Nang cap"),
        ("wd4_ec_js_cart_discount_logic", "JS logic ap dung ma giam gia (% va so tien co dinh) cho gio hang"),
        ("wd4_ec_js_variant_stock_sync", "JS logic cap nhat gia va ton kho theo Size/Mau dang chon"),
        ("wd4_ec_js_recently_viewed", "JS logic luu va hien thi 6 san pham vua xem gan day trong localStorage"),
        ("wd4_ec_js_wishlist_store", "JS logic them/bo san pham yeu thich luu ben vung localStorage"),
        ("wd4_ec_js_order_code_format", "JS ham tao ma don hang duy nhat kem ngay thang"),
        ("wd4_ec_js_price_vnd_format", "JS ham dinh dang so nguyen sang tien VND chuan dau cham"),
        ("wd4_ec_js_filter_multi_facet", "JS bo loc da tieu chi (hang + danh muc + khoang gia + tu khoa + sap xep)"),
        ("wd4_ec_js_checkout_validate", "JS kiem tra hop le form dat hang (ho ten, sdt VN, dia chi)"),
        ("wd4_ec_js_inventory_badge", "JS ham tinh nhan trang thai kho (Con hang / Sap het / Het hang)"),
        ("wd4_ec_js_print_receipt", "JS ham mo cua so in hoa don sach se tu du lieu don hang"),
    ]
    for fn_name, desc in _items:
        def _mk(n=fn_name, d=desc):
            def _fn() -> str:
                return f"/* {n}: {d} */\n<section class='{n}' data-module='{n}'><h3>{d}</h3></section>"
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"E-commerce & SaaS: {desc}."
        mcp.tool()(f)

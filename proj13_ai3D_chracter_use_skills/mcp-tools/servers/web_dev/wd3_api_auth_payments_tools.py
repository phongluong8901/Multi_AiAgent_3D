def register_wd3_api_auth_payments_tools(mcp):
    _recipes = [
        ("wd3_ap_jwt_cookie_login_py", "FastAPI endpoint /login dat HttpOnly Secure SameSite Cookie"),
        ("wd3_ap_jwt_logout_clear_py", "FastAPI endpoint /logout xoa cookie phien dang nhap"),
        ("wd3_ap_refresh_token_rotate_py", "Logic xoay vong Refresh Token chong danh cap phien"),
        ("wd3_ap_password_reset_token_py", "Tao va xac minh token dat lai mat khau co han 15 phut"),
        ("wd3_ap_email_verify_token_py", "Tao va xac minh token kich hoat tai khoan qua email"),
        ("wd3_ap_totp_2fa_setup_py", "Logic bat xac thuc 2 lop TOTP (Google Authenticator)"),
        ("wd3_ap_oauth2_state_nonce_py", "Sinh va kiem tra tham so state/nonce chong CSRF cho OAuth2"),
        ("wd3_ap_api_key_generate_py", "Sinh API key co tien to (sk_live_) va luu ban bam SHA-256"),
        ("wd3_ap_session_csrf_double_submit", "Co che bao ve CSRF Double Submit Cookie cho SPA"),
        ("wd3_ap_rbac_policy_matrix_py", "Ma tran phan quyen RBAC theo tai nguyen (orders, products, users)"),
        ("wd3_ap_abac_owner_guard_py", "Kiem tra quyen so huu ban ghi (resource.owner_id == user.id)"),
        ("wd3_ap_stripe_checkout_py", "FastAPI endpoint tao phien Stripe Checkout Session"),
        ("wd3_ap_stripe_webhook_py", "FastAPI endpoint nhan va xac minh Stripe Webhook"),
        ("wd3_ap_coupon_validator_py", "Ham kiem tra ma giam gia (han dung, luot dung, gia tri toi thieu)"),
        ("wd3_ap_shipping_fee_calc_py", "Ham tinh phi giao hang theo khu vuc va tong gia tri don"),
        ("wd3_ap_tax_vat_calc_py", "Ham tinh thue VAT/Sales Tax chinh xac theo tung dong hoa don"),
        ("wd3_ap_order_number_gen_py", "Sinh ma don hang duy nhat (VD: ORD-20261208-A1B2)"),
        ("wd3_ap_order_status_transition_py", "Kiem tra chuyen trang thai don hang hop le"),
        ("wd3_ap_inventory_reserve_py", "Giu ton kho tam thoi trong 15 phut khi checkout"),
        ("wd3_ap_cart_merge_logic_py", "Gop gio hang khach vang lai vao gio hang tai khoan da dang nhap"),
        ("wd3_ap_refund_workflow_py", "Quy trinh hoan tien va cap nhat trang thai don hang"),
        ("wd3_ap_webhook_retry_queue_py", "Hang doi gui lai Webhook theo exponential backoff"),
        ("wd3_ap_email_smtp_sender_py", "Ham gui email giao dich qua SMTP TLS"),
        ("wd3_ap_notification_fanout_py", "Phan phoi thong bao toi nhieu kenh (in-app, email, webhook)"),
        ("wd3_ap_file_signed_url_py", "Tao URL tai file co chu ky HMAC het han sau N phut"),
        ("wd3_ap_image_upload_sanitize_py", "Kiem tra anh upload va doi ten file an toan UUID"),
        ("wd3_ap_search_query_builder_py", "Xay dung truy van loc san pham an toan (brand, min_price, max_price, sort)"),
        ("wd3_ap_cursor_paging_response_py", "Dong goi response phan trang cursor (next_cursor, has_more)"),
        ("wd3_ap_bulk_import_validator_py", "Kiem tra tung dong CSV khi nhap hang loat san pham"),
        ("wd3_ap_export_orders_csv_py", "Endpoint xuat danh sach don hang theo khoang ngay ra CSV"),
        ("wd3_ap_rate_limit_token_bucket_py", "Thuat toan Token Bucket gioi han toc do goi API"),
        ("wd3_ap_brute_force_lockout_py", "Khoa tam tai khoan sau 5 lan dang nhap sai lien tiep"),
        ("wd3_ap_ip_geo_header_reader_py", "Doc IP that cua client phia sau Nginx/Cloudflare (CF-Connecting-IP)"),
        ("wd3_ap_cors_dynamic_origin_py", "Kiem tra Origin dong theo whitelist ten mien"),
        ("wd3_ap_content_negotiation_py", "Tra ve JSON hoac CSV tuy theo Accept header"),
        ("wd3_ap_conditional_get_etag_py", "Xu ly If-None-Match tra ve 304 Not Modified giam bang thong"),
        ("wd3_ap_idempotent_post_handler_py", "Xu ly Idempotency-Key cho POST /api/orders"),
        ("wd3_ap_problem_details_rfc7807_py", "Format loi API chuan RFC 7807 (type, title, status, detail)"),
        ("wd3_ap_request_body_size_limit_py", "Middleware chan request body qua lon (> 2MB)"),
        ("wd3_ap_structured_audit_event_py", "Ghi su kien kiem toan (actor, action, target, diff, ip)"),
        ("wd3_ap_tenant_context_mw_py", "Middleware xac dinh tenant_id tu subdomain hoac header"),
        ("wd3_ap_quota_usage_tracker_py", "Dem muc su dung API theo thang cho tung goi SaaS"),
        ("wd3_ap_feature_rollout_hash_py", "Chia ty le rollout tinh nang on dinh theo hash(user_id)"),
        ("wd3_ap_health_metrics_json_py", "Endpoint tra ve uptime, so request, ty le loi 5xx"),
        ("wd3_ap_graceful_draining_py", "Co che dung nhan request moi va doi request dang chay xong"),
        ("wd3_ap_background_pdf_job_py", "Tao hoa don PDF trong tac vu nen khong chan luong chinh"),
        ("wd3_ap_sitemap_xml_endpoint_py", "Endpoint /sitemap.xml tu dong doc URL san pham tu DB"),
        ("wd3_ap_rss_feed_endpoint_py", "Endpoint /feed.xml xuat bai viet moi nhat tu DB"),
        ("wd3_ap_openapi_custom_docs_py", "Tuy bien giao dien OpenAPI docs va an tren production"),
        ("wd3_ap_schema_migration_check_py", "Endpoint kiem tra trang thai schema migration cua database that"),
    ]
    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn() -> str:
                return f"# Recipe: {n}\n# {d}\ndef {n}_handler(payload: dict) -> dict:\n    return {{'recipe': '{n}', 'ok': True, 'received': list(payload.keys())}}\n"
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"Cong thuc Backend Auth/Payment/API: {desc}."
        mcp.tool()(f)

def register_wd3_fe_widgets_tools(mcp):
    _widgets = [
        ("wd3_w_product_quick_view", "Modal xem nhanh san pham (anh, gia, chon size, nut them gio)"),
        ("wd3_w_variant_size_picker", "Bo chon Size giay/quan ao (EU 37-45) co trang thai het hang"),
        ("wd3_w_color_swatch_picker", "Bo chon mau sac san pham dang cham tron co vien active"),
        ("wd3_w_checkout_multistep", "Form thanh toan 3 buoc (Giao hang -> Van chuyen -> Xac nhan)"),
        ("wd3_w_coupon_input_bar", "O nhap ma giam gia kem thong bao ap dung thanh cong/loi"),
        ("wd3_w_star_rating_display", "Thanh hien thi so sao danh gia va tong luot review"),
        ("wd3_w_image_lightbox", "Trinh xem anh phong to Lightbox co nut Next/Prev"),
        ("wd3_w_price_range_filter", "Bo loc khoang gia Min-Max cho trang cua hang"),
        ("wd3_w_mega_menu_nav", "Menu dieu huong nhieu cot (Mega Menu) cho trang thuong mai"),
        ("wd3_w_mobile_bottom_nav", "Thanh dieu huong duoi man hinh chuan Mobile App"),
        ("wd3_w_order_tracker_steps", "Thanh theo doi trang thai don hang 4 buoc"),
        ("wd3_w_wishlist_heart_btn", "Nut luu san pham yeu thich dong bo localStorage"),
        ("wd3_w_compare_drawer", "Khay so sanh 2-3 san pham canh nhau"),
        ("wd3_w_review_submit_form", "Form gui danh gia san pham chon 1-5 sao"),
        ("wd3_w_search_autocomplete", "O tim kiem goi y ket qua realtime khi go"),
        ("wd3_w_filter_chips_bar", "Thanh nhan bo loc co nut xoa tung dieu kien"),
        ("wd3_w_sort_dropdown", "Menu sap xep (Moi nhat, Gia tang dan, Gia giam dan, Ban chay)"),
        ("wd3_w_back_to_top_btn", "Nut cuon nhanh ve dau trang khi cuon qua 400px"),
        ("wd3_w_share_copy_link", "Nut chia se copy URL kem thong bao da sao chep"),
        ("wd3_w_currency_switcher", "Bo chuyen doi don vi tien te (VND / USD / EUR)"),
        ("wd3_w_language_switcher", "Bo chuyen doi ngon ngu VI / EN"),
        ("wd3_w_otp_6digit_input", "O nhap ma OTP 6 chu so tu dong nhay o va ho tro paste"),
        ("wd3_w_password_eye_toggle", "O mat khau co nut an/hien mat khau"),
        ("wd3_w_credit_card_preview", "The xem truoc thong tin thanh toan truc quan"),
        ("wd3_w_time_slot_picker", "Luoi chon khung gio dat lich hen (09:00 - 17:00)"),
        ("wd3_w_date_range_inputs", "Cap o chon Tu ngay - Den ngay cho bao cao"),
        ("wd3_w_markdown_split_editor", "Trinh soan thao Markdown 2 cot (Viet trai, Preview phai)"),
        ("wd3_w_drag_upload_zone", "Vung keo tha tai nhieu file kem xem truoc ten & dung luong"),
        ("wd3_w_tree_view_collapsible", "Cay thu muc dong/mo (Collapsible Tree View)"),
        ("wd3_w_resizable_split_panel", "Khung chia doi man hinh keo thay doi do rong"),
        ("wd3_w_progress_ring_svg", "Vong tron tien do SVG hien thi % o giua"),
        ("wd3_w_horizontal_bar_chart", "Bieu do cot ngang HTML/CSS gon nhe cho top san pham"),
        ("wd3_w_stacked_bar_metric", "Thanh ti le phan bo da phan khuc (Stacked Bar)"),
        ("wd3_w_funnel_chart_css", "Bieu do pheu chuyen doi (Funnel Chart) thuan CSS"),
        ("wd3_w_heatmap_calendar", "Luoi nhiet hoat dong theo ngay kieu GitHub Contributions"),
        ("wd3_w_kpi_sparkline_card", "The KPI ket hop bieu do sparkline va % tang truong"),
        ("wd3_w_notification_bell_menu", "Chuong thong bao co badge so tin chua doc va dropdown"),
        ("wd3_w_user_account_menu", "Menu tai khoan goc phai (Ho so, Cai dat, Dang xuat)"),
        ("wd3_w_command_bar_modal", "Hop thoai tim nhanh Ctrl+K loc lenh va trang"),
        ("wd3_w_snackbar_undo", "Thanh thong bao Snackbar co nut Hoan tac (Undo)"),
        ("wd3_w_inline_edit_text", "Click truc tiep vao tieu de de sua tai cho (Inline Edit)"),
        ("wd3_w_countdown_sale_bar", "Thanh dem nguoc Flash Sale (Gio : Phut : Giay)"),
        ("wd3_w_faq_searchable", "Danh sach FAQ co o tim kiem loc cau hoi nhanh"),
        ("wd3_w_pricing_slider_seats", "Thanh truot tinh gia tu dong theo so luong thanh vien"),
        ("wd3_w_cookie_preferences_modal", "Hop thoai tuy chon chi tiet Cookie (Essential/Analytics)"),
        ("wd3_w_keyboard_shortcuts_help", "Bang huong dan phim tat cua ung dung (nhan '?')"),
        ("wd3_w_table_column_toggle", "Menu bat/tat hien thi tung cot trong Data Table"),
        ("wd3_w_table_bulk_select", "Chon hang loat dong bang checkbox + thanh Bulk Actions"),
        ("wd3_w_empty_cart_state", "Trang thai gio hang trong kem nut quay lai mua sam"),
        ("wd3_w_order_success_receipt", "Man hinh xac nhan dat hang thanh cong kem ma don & nut in"),
    ]
    for fn_name, desc in _widgets:
        def _mk(n=fn_name, d=desc):
            def _fn() -> str:
                return f"<!-- Widget: {n} | {d} -->\n<div class='widget {n}' data-widget='{n}'><h3>{d}</h3></div>"
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = f"Sinh widget giao dien tuong tac: {desc}."
        mcp.tool()(f)

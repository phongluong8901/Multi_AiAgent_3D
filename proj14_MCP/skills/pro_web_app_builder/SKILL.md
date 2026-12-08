---
name: pro_web_app_builder
description: Quy trinh thong minh xay dung MOI loai Web App (tu ban hang, CRM, game, blog den SaaS) voi du lieu thuc, giao dien hien dai va kiem toan chat luong.
servers: web_dev, browser, research
---

## Quy trinh xay dung moi loai Web App

1. **Tu dong Crawl du lieu thuc (khong can nguoi dung dua URL)**:
   - Khi nguoi dung yeu cau "tu crawl data" ma KHONG dua URL cu the:
     - Voi san pham ban hang (giay, dien thoai, laptop, thoi trang...): goi `res_cr4_dummyjson_products_category` (VD: `mens-shoes`, `womens-shoes`, `smartphones`) hoac `res_cr4_dummyjson_products_search` / `res_cr4_fakestore_products` / `res_cr4_auto_search_and_crawl` de lay du lieu THAT (ten, gia, anh, rating).
     - Voi chu de tin tuc/blog/kien thuc: goi `res_cr4_auto_search_and_crawl` hoac `res_cr4_devto_crawl_by_keyword` / `res_cr4_hn_crawl_top_with_domains`.
     - Co the xuat thang ra JS/SQLite bang `res_dp4_export_to_js_const` hoac `res_dp4_export_to_sqlite`.
   - Neu nguoi dung muon Fullstack (co BE + DB): goi `search_mcp_tools("fullstack", server="web_dev")` (VD: `wd3_fs_scaffold_fullstack_store`, `wd3_fs_scaffold_fullstack_crud`).
2. **Xay dung & Tuy bien sau theo dung yeu cau**:
   - **Cach A (Co template phu hop)**: Goi tool scaffold tao khung, sau do BAT BUOC dung `web_edit_file_replace` hoac `web_create_or_overwrite_file` de thay toan bo du lieu mau bang du lieu dung nganh nghe nguoi dung yeu cau (VD: web ban giay -> danh sach giay that, size giay 38-44, gia VND/USD, bo loc hang Nike/Adidas/New Balance...).
   - **Cach B (App doc dao chua co template)**: Tu thiet ke va viet day du `index.html`, `styles.css`, `app.js` tu dau bang `web_create_or_overwrite_file` voi Design Tokens, Dark/Light mode, inline SVG icons (khong dung emoji) va tuong tac JS day du.
   - **Cach C (Yeu cau dung React / Realtime Monitor / Dashboard)**: Tao thu muc rieng (VD: `sys_monitor_react/`) gom `backend.py` (FastAPI tra du lieu that nhu `psutil` CPU/RAM/Threads/Processes) + `public/index.html` dung **React 18 + Babel + Tailwind CSS CDN** (khong can `npm build` truoc) de nguoi dung bam 1 nut **Chay & Mo** tren MCP Agent Hub la mo duoc ngay ung dung React voi du lieu thoi gian thuc!
3. **Kiem toan chat luong thuc te**:
   - Goi `wd_opt_static_lighthouse_scorecard` tren cac file `.html` da tao.
   - Goi `wd_css_wcag_contrast_audit` kiem tra do tuong phan mau chinh.
   - Neu co server `browser`, co the mo file bang `br_pro3_open_local_html_file` va kiem tra loi console/overflow bang `br_qa2_run_full_page_qa_audit`.
4. **Quy tac trung thuc & 1-Click Run**:
   - Luon tu dong tao bang SQLite (`CREATE TABLE IF NOT EXISTS`) va nap du lieu mau ngay khi `backend.py` khoi dong (khong bat nguoi dung phai chay `seed.py` thu cong).
   - Khong huong dan chay tren cong `8000` (vi `web.py` dang dung `8000`); huong dan cong `8001` hoac nhan nut **Chay & Mo Fullstack** ngay ben duoi khung chat.
   - Neu app can API key/secret, tao file `.env.example` va dung `dotenv.load_dotenv()` trong `backend.py` de nguoi dung dien truc tiep qua nut **Cau hinh .env**.
   - Luon tao Web App trong thu muc con rieng nam trong **`output_web_product/`** (VD: `output_web_product/weather_app/index.html`, `output_web_product/shoe_store/backend.py`), KHONG luu tran lan ra thu muc goc `proj14_MCP/`, va luon ghi ro duong dan file trong cau tra loi de UI hien nut mo nhanh.
   - Luon kiem tra ky cu phap JS/JSX trong file HTML (tranh loi go nham key object nhu `-artist:` lam chet ca khoi `<script>`). Voi app phat nhac, luon cung cap nguon audio mo chay duoc (hoac Web Audio API fallback) de bam Play la phat ra tieng ngay.
   - Chi bao cao cac file da duoc ghi thanh cong ra o dia va so lieu thuc te tu ket qua tool.

---
name: pro_web_app_builder
description: Quy trinh thong minh xay dung MOI loai Web App (tu ban hang, CRM, nghe nhac, xo so, giam sat he thong den SaaS) voi DU LIEU THAT 100% (tuyet doi KHONG dung mock data / du lieu gia), giao dien hien dai va kiem thu cu phap thuc te.
servers: web_dev, browser, research, data_analytics
---

## Quy trinh xay dung moi loai Web App (STRICT: ZERO MOCK DATA)

0. **QUY TAC BAT DI BAT DICH — CAM TUYET DOI MOCK DATA / DU LIEU GIA**:
   - **KHONG BAO GIO** tu bia hoac hardcode du lieu gia (khong bia gia san pham, khong bia ket qua xo so, khong bia danh sach bai hat/link mp3 gia, khong bia CPU/RAM/tien trinh gia, khong bia don hang/doanh thu gia).
   - Chi duoc dung **2 nguon du lieu hop le**:
     1. **Du lieu THAT** lay truc tiep tu API cong khai / RSS / crawl tool / `psutil` / SQLite / file nguoi dung cung cap.
     2. **De TRONG (Empty State)** khi chua co du lieu hoac API/crawl bi loi: hien thi ro thong bao trang thai rong/loi (VD: *"Chua co du lieu — hay bam Tai lai / Them moi hoac kiem tra ket noi API"*), kem nut **Tai lai** hoac form **Them du lieu thu cong** de nguoi dung de dang phat hien loi va debug ngay.
   - Khi khoi tao bang SQLite (`CREATE TABLE IF NOT EXISTS`): **CHI tao bang rong**, KHONG tu dong chen du lieu gia (chi chen du lieu that neu vua crawl thanh cong tu nguon mo trong cung phien).

1. **Lay du lieu THAT tu nguon mo / he thong**:
   - Ban hang / san pham: `res_cr4_dummyjson_products_category`, `res_cr4_dummyjson_products_search`, `res_cr4_fakestore_products`, `res_cr6_fetch_dummyjson_category`.
   - Nhac / Audio phat duoc that: `res_cr9_itunes_vn_music_previews` (hoac goi truc tiep `https://itunes.apple.com/search?country=VN&media=music` tu JS/BE de lay `previewUrl` that).
   - Xo so VN: `res_cr9_vn_lottery_rss(region="mb"|"mn"|"mt")`.
   - Thoi tiet: `res_cr9_vn_weather_cities` hoac Open-Meteo API (`https://api.open-meteo.com/v1/forecast`).
   - Tin tuc / Ty gia: `res_cr9_vnexpress_rss`, `res_cr9_usd_vnd_exchange_rate`, `res_cr6_fetch_coingecko_markets`.
   - Giam sat may tinh: FastAPI + `psutil` non-blocking (`asyncio.to_thread`, boc `try/except` cho `swap_memory()` tren Windows).
   - Neu nguon API/crawl tra loi loi hoac rong: **GIU NGUYEN MANG RONG `[]`**, hien thi thong bao loi that tren UI, tuyet doi khong chen mang fallback gia.

2. **Xay dung giao dien & Backend gon trong `output_web_product/`**:
   - Moi Web App tao moi phai luu trong thu muc con rieng nam trong **`output_web_product/<ten_app>/`** (VD: `output_web_product/shoe_store/backend.py`, `output_web_product/v_music/index.html`).
   - **Web Tinh (HTML/CSS/JS)**: Viet day du giao dien Tailwind CSS + inline SVG/Lucide (khong dung emoji), xu ly ro trang thai `loading`, `error`, va `empty`.
   - **Chuan ngon ngu UI**: Khi nguoi dung yeu cau bang tieng Viet, toan bo nhan, tieu de, nut bam, thong bao tren giao dien BAT BUOC viet **tieng Viet co dau chuan UTF-8 100%** (VD: `Hệ thống`, `Bắt đầu quét`, `Trạng thái`), KHONG viet tieng Viet khong dau hoac pha tron nua Viet nua Anh.
   - **Chuan Web App AI / Computer Vision (KHONG hardcode 1 model duy nhat)**:
     - Khi xay dung Web App AI/CV (Object Detection, Depth Estimation, Segmentation, Classification, OCR), KHONG duoc hardcode duy nhat 1 model cu ky voi nguong co dinh.
     - BAT BUOC trang bi: (1) **Bo chon nhieu mo hinh that** (VD: Detection co `FasterRCNN-ResNet50-FPN-v2` / `FCOS` / `RetinaNet-v2` / `SSDLite320-MobileNetV3` hoac `YOLOv8/v11`; Depth co `MiDaS_small` / `DPT_Hybrid` + bang mau Viridis/Plasma/Turbo that), (2) **Cac thanh dieu chinh tham so noi that 100% len backend** (Confidence threshold, IoU/NMS threshold, loc theo lop, bat/tat nhan & khung), (3) **Thong so hieu nang & Xuat ket qua that** (thoi gian suy luan `ms`, thiet bi `CPU`/`CUDA`, dem so luong theo lop, tai anh PNG & JSON), va (4) **Moi `<select>`/`<input type="range">` tren UI phai duoc doc va xu ly that**, khong duoc de dieu khien lam canh.
   - **React / Realtime / Fullstack**: Tao `output_web_product/<ten_app>/backend.py` (FastAPI + SQLite/WebSocket/API proxy) + `public/index.html` (React 18 + Babel + Tailwind CDN) de nguoi dung bam 1 nut **Chay & Mo** tren Hub la chay ngay.
   - Neu app can API key/secret, tao `.env.example` va dung `dotenv.load_dotenv()` trong `backend.py`; neu thieu key thi tra ve ma loi ro rang de nguoi dung dien qua nut **`.env`** tren UI (khong gia lap ket qua).

3. **Kiem thu bat buoc truoc khi tra loi**:
   - Goi `wd7_qa_verify_html_inline_js` (chay `node --check`) tren file `.html` vua tao de dam bao **0 loi cu phap JS** (nhu go nham key object `-artist:`).
   - Neu co `backend.py`, goi `wd7_qa_verify_python_backend` de kiem tra cu phap Python va canh bao loi Windows.
   - Khong huong dan chay cong `8000` (vi Hub dang dung `8000`); huong dan bam nut **Chay & Mo** tren UI hoac dung cong `8001`.
   - Chi bao cao cac file da ghi thanh cong ra o dia va trang thai du lieu thuc te (co du lieu that hay dang de trong).

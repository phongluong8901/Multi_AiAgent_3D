# Hướng Dẫn Build File `.exe` All-in-One (Chạy Trên Máy Trắng Không Cần Cài Gì)

Tài liệu này hướng dẫn cách build ứng dụng **Duck ai Manager** (`ai-desktop-mate`) thành **1 file cài đặt `.exe` duy nhất** có nhúng sẵn Python 3.11 Embeddable + toàn bộ thư viện lõi + kho `skills/`, để gửi sang bất kỳ máy Windows 10/11 64-bit nào (kể cả máy chưa cài Python/Node/Rust) vẫn cài và chạy được ngay.

---

## 1. Thành Phần Đóng Gói Sẵn Bên Trong `.exe`

- **Backend Rust thuần (`src-tauri/src/backend/`):** 9Router LLM + DPAPI Vault, BM25 Skill Router, Cognitive Memory, SkillEvolver Native, PC Control, P2P, OCR, Tarot.
- **Kho Skills (`skills/`):** toàn bộ 250+ skill Python (gồm `code_skills`, `automationPc_skills`, `automationWeb_skills`, `automationLinux_skills`, `search_skills`, `new_skills`, `auto_skills`).
- **Python 3.11.9 Embeddable (`python_embed/`):** nhúng sẵn trình thông dịch Python + các thư viện lõi (`requests`, `beautifulsoup4`, `openpyxl`, `matplotlib`, `numpy`, `pillow`, `psutil`, `pytest`). Rust tự ưu tiên dùng `python_embed/python.exe` đi kèm trước, nên máy người nhận **không cần cài Python**.

---

## 2. Các Bước Build Lại File `.exe` All-in-One (Trên Máy Dev)

### Bước 1: Chuẩn bị bộ Python Embeddable (chỉ cần chạy 1 lần)

```powershell
powershell -ExecutionPolicy Bypass -File ai-desktop-mate\scripts\prepare_embedded_python.ps1
```

Script này tự tải Python 3.11.9 Embeddable (64-bit) vào `ai-desktop-mate/src-tauri/resources/python_embed/`, cài `pip` và các thư viện lõi, sau đó dọn `__pycache__`.

### Bước 2: Build Frontend & Đóng Gói NSIS `.exe`


Đóng cửa sổ `Duck ai Manager` / dừng `npm run tauri dev` (nếu đang chạy) rồi chạy:
```powershell
cd ai-desktop-mate
npm install
npm run build
npm run tauri build -- --bundles nsis
```

### Kết quả xuất ra:

- **File cài đặt `.exe` All-in-One (gửi duy nhất file này cho máy khác):**
  `ai-desktop-mate/src-tauri/target/release/bundle/nsis/Duck ai Manager_1.0.0_x64-setup.exe`

---

## 3. Hướng Dẫn Trên Máy Người Nhận (Máy Trắng)

1. Chạy file `Duck ai Manager_1.0.0_x64-setup.exe` -> bấm Next để cài đặt.
2. Mở ứng dụng **Duck ai Manager**.
3. Mở **Studio 3D -> Cấu hình AI** và nhập API Key (Gemini / Groq / Cloudflare) của người dùng (lưu mã hóa an toàn bằng Windows DPAPI Vault trên máy đó).
4. Sử dụng ngay toàn bộ tính năng, 250+ skill Python và SkillEvolver mà **không cần cài Python hay môi trường phát triển nào khác**.

---

## 4. Đồng Bộ Kho Skills Lên MongoDB (Tùy Chọn)

Để chia sẻ thêm các skill mới lên kho MongoDB công khai cho mọi máy tải về chạy local:

```powershell
cd cloud-hub-backend
npm install
npm run build
node scripts/seed_skills_to_mongo.mjs
```

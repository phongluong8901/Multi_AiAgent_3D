# Hướng Dẫn Build File `.exe` All-in-One (Chạy Trên Máy Trắng Không Cần Cài Gì)

Tài liệu này hướng dẫn cách build ứng dụng **Duck ai Manager** (`ai-desktop-mate`) thành **1 file cài đặt `.exe` duy nhất** có nhúng sẵn Python 3.11 Embeddable + toàn bộ thư viện lõi + kho `skills/`, để gửi sang bất kỳ máy Windows 10/11 64-bit nào (kể cả máy chưa cài Python/Node/Rust) vẫn cài và chạy được ngay.

---

## 1. Thành Phần Đóng Gói Sẵn Bên Trong `.exe`

- **Backend Rust thuần (`src-tauri/src/backend/`):** 9Router LLM + DPAPI Vault, BM25 Skill Router, Cognitive Memory, SkillEvolver Native, PC Control, P2P, OCR, Tarot.
- **Kho Skills (`skills/`):** toàn bộ 250+ skill Python (gồm `code_skills`, `automationPc_skills`, `automationWeb_skills`, `automationLinux_skills`, `search_skills`, `new_skills`, `auto_skills`).
- **Python 3.11.9 Embeddable (`python_embed/`):** nhúng sẵn trình thông dịch Python + các thư viện lõi (`requests`, `beautifulsoup4`, `openpyxl`, `matplotlib`, `numpy`, `pillow`, `psutil`, `pytest`). Rust tự ưu tiên dùng `python_embed/python.exe` đi kèm trước, nên máy người nhận **không cần cài Python**.

---

## 2. Các Bước Build Lại File `.exe` All-in-One (Trên Máy Dev)

### SkyDuck và điều khiển MicroDuck trên Windows

- Trên Dock chính, bấm **SkyDuck** cạnh **Mô phỏng tên lửa** để mở trợ lý Windows. Nút trong nhóm **MicroDuck MuJoCo RL** cũng mở cùng một cửa sổ. Bấm nút hội thoại trên thanh lệnh hoặc đầu vịt đang hiện để bật hoặc ẩn hội thoại. Hai gợi ý tạo bản nháp để bạn xem và sửa trước khi gửi.
- Khi SkyDuck làm việc hoặc tìm kiếm, một đầu vịt hiện bên dưới thanh lệnh. [Cửa sổ SkyDuck](file:///D:/A_Self_Proj/learn_mlflow/proj16_skyDuck/rust/src/ui_overlay.rs) chỉ theo dõi vị trí chuột cho [mô hình MicroDuck rút gọn](file:///D:/A_Self_Proj/learn_mlflow/proj13_ai3D_chracter_use_skills/ai-desktop-mate/scripts/skyduck/head.json.gz) khi nhân vật đang hiện. Khi tạm dừng hoặc kết thúc tác vụ, vòng lặp vẽ cũng dừng. Khi hệ thống yêu cầu giảm chuyển động, đầu vịt giữ yên. Nếu thiếu WebGL, giao diện dùng các khung biểu cảm dựng sẵn.
- Trong phần cấu hình hiển thị nhân vật, **Gió và lực gió** điều khiển cả sáu dòng khí và lực gió lên nhân vật trên desktop. Khi bật, vịt nhận 25% lực do gió gây ra và bảng thời tiết vẫn hiển thị tốc độ gió gốc. Tắt công tắc này vẫn giữ cài đặt thời tiết và lực cản do vịt tự di chuyển trong không khí. Mô phỏng 3D độc lập giữ nguyên 100% lực gió.
- Sau khi chuẩn bị tài nguyên, chạy [bài kiểm thử giao diện](file:///D:/A_Self_Proj/learn_mlflow/proj13_ai3D_chracter_use_skills/ai-desktop-mate/scripts/test_skyduck_ui.py) bằng Python có Playwright và Chromium. Bài thử giả lập các lệnh tương tác, không thao tác trên desktop hay gọi Gemini.
- [Bước chuẩn bị SkyDuck](file:///D:/A_Self_Proj/learn_mlflow/proj13_ai3D_chracter_use_skills/ai-desktop-mate/scripts/prepare_skyduck.mjs) lấy bản release từ [dự án SkyDuck](file:///D:/A_Self_Proj/learn_mlflow/proj16_skyDuck/rust/), biên dịch nếu thiếu hoặc cũ và ghép các biểu cảm MicroDuck vào hai giao diện WebView2. Khi dùng bản có sẵn, đặt `SKYDUCK_RELEASE_DIR` trỏ tới thư mục chứa chương trình x64 và WebView2 Loader, cùng `SKYDUCK_UI_DIR` trỏ tới [thư mục mẫu giao diện](file:///D:/A_Self_Proj/learn_mlflow/proj16_skyDuck/rust/ui/) tương ứng.
- Khi khởi chạy, SkyDuck nhận một khóa và model Gemini từ **Cài đặt hệ thống** của MicroDuck qua môi trường của tiến trình con. Nếu chưa có khóa trực tiếp, MicroDuck tìm một kết nối Gemini khả dụng trong bộ định tuyến. Chế độ cục bộ không truyền khóa. Không đưa khóa vào bộ cài. Sau khi thay đổi cấu hình, thoát hẳn SkyDuck và mở lại từ Dock. Các chế độ Pro và Live có cấu hình model riêng.
- Trong **Mô Phỏng Tên Lửa**, chọn **Đi bộ ONNX** để chạy thử hai giây rồi đứng lại. Giữ các nút trên màn hình hoặc dùng W/S để tiến lùi, A/D để xoay, U để cất cánh. Thả phím để đứng. Mô phỏng lấy trọng số từ [velstand.onnx](file:///D:/A_Self_Proj/learn_mlflow/proj13_ai3D_chracter_use_skills/ai-desktop-mate/public/microduck_rl/models/velstand.onnx) khi biên dịch. Sau khi đổi mô hình cần build lại. Bộ điều khiển cập nhật 14 khớp ở 50 Hz, Rapier xử lý tiếp xúc và chuyển động. Máy chạy không cần cài riêng ONNX Runtime.
- **Bay chậm tự động** trên desktop dùng chong chóng hoặc bốn tên lửa. Bấm **Hạ cánh** để kết thúc sớm. Khi cạn pin, dù bung. Khi cạn nhiên liệu, cánh hãm rơi nếu pin còn đủ.

### Mô phỏng tên lửa trên Windows và Linux

Khi chạy [Tauri build](file:///D:/A_Self_Proj/learn_mlflow/proj13_ai3D_chracter_use_skills/ai-desktop-mate/src-tauri/tauri.conf.json), [bước chuẩn bị mô phỏng](file:///D:/A_Self_Proj/learn_mlflow/proj13_ai3D_chracter_use_skills/ai-desktop-mate/scripts/prepare_physics_core.mjs) biên dịch chương trình Bevy/Rapier cho hệ điều hành đang build, kiểm tra các tệp STL mà XML tham chiếu và đưa chương trình vào gói cùng cấu hình và mô hình MicroDuck.

- Windows x64 dùng bộ cài NSIS. Sao chép riêng tệp chạy chính sẽ thiếu chương trình mô phỏng và mô hình.
- Lần build Windows đầu tiên tải Microsoft.Direct3D.DXC 1.8.2505.32 từ NuGet. Trình build kiểm tra SHA-256 và giữ gói trong thư mục bộ nhớ đệm của Cargo. Hai DLL x64 và thông báo giấy phép được đặt cạnh chương trình mô phỏng. Máy chạy không cần tải gói NuGet.
- Sau khi build NSIS, chạy `node scripts/check_physics_nsis.mjs` trong thư mục ứng dụng để kiểm tra danh sách tệp của bộ cài. Lệnh `npm run build:nsis` đã bao gồm bước này.
- Để bổ sung riêng tính năng cho bản Windows cũ, giải nén [gói mô phỏng Windows x64](file:///D:/A_Self_Proj/learn_mlflow/proj13_ai3D_chracter_use_skills/ai-desktop-mate/src-tauri/target/release/bundle/physics/MicroDuck-Physics-Windows-x64.zip) cạnh tệp chạy chính. Giữ nguyên cấu trúc thư mục trong gói. Nếu dùng bộ cài mới, bỏ qua bước này.
- Ubuntu dùng `npm run build:ubuntu` trong thư mục ứng dụng. [Script build Ubuntu](file:///D:/A_Self_Proj/learn_mlflow/proj13_ai3D_chracter_use_skills/ai-desktop-mate/scripts/build_ubuntu.sh) liệt kê các thư viện cần có. Cài gói Debian bằng `apt install ./<tên-gói>.deb` để cài cả các phụ thuộc.
- [Bước kiểm tra gói Debian](file:///D:/A_Self_Proj/learn_mlflow/proj13_ai3D_chracter_use_skills/ai-desktop-mate/scripts/check_physics_deb.sh) kiểm tra quyền thực thi, các thư viện liên kết động và dữ liệu mô hình sau khi giải nén. Khi thử trên máy khác, mở **Mô Phỏng Tên Lửa** và kiểm tra MicroDuck xuất hiện đủ thân và chân.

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

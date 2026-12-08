# ---
Cách 1: Copy toàn bộ project (Khuyên dùng — dùng robocopy)
powershell
robocopy "d:\A_Self_Proj\learn_mlflow\proj12_ai_chracter_use_skills" "d:\A_Self_Proj\learn_mlflow\proj13_ai3D_chracter_use_skills" /E /XD node_modules target .venv dist .pytest_cache __pycache__ outputs .git

Ghi chú:

/E: Copy toàn bộ thư mục con (kể cả thư mục rỗng).
/XD ...: Loại trừ các thư mục build, cache và môi trường ảo (tránh copy hàng GB từ src-tauri\target, node_modules, .venv).
Nếu muốn copy luôn cả outputs, chỉ cần bỏ outputs khỏi danh sách /XD.
Nếu muốn kiểm tra thử trước khi copy thật (dry-run), thêm cờ /L vào cuối lệnh.

# ---
Bước tiếp theo sau khi copy

Cài lại dependencies trong project mới để môi trường sạch và không lỗi đường dẫn cũ:

powershell
# 1. Cài dependencies cho ai-desktop-mate
cd "d:\A_Self_Proj\learn_mlflow\proj13_ai3D_chracter_use_skills\ai-desktop-mate"
npm install
# 2. Cài dependencies cho cloud-hub-backend
cd "d:\A_Self_Proj\learn_mlflow\proj13_ai3D_chracter_use_skills\cloud-hub-backend"
npm install
# 3. Tạo lại Python .venv và cài packages
cd "d:\A_Self_Proj\learn_mlflow\proj13_ai3D_chracter_use_skills"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# ---
Hoặc nếu sau này sửa code và muốn build lại từ đầu:

powershell
cd d:\A_Self_Proj\learn_mlflow\proj13_ai3D_chracter_use_skills\ai-desktop-mate
npm run build
npm run tauri build -- --bundles nsis
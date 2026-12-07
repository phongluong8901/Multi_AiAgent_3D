File credentials.json được tải từ Google Cloud Console. Bạn làm theo các bước sau:

Bước 1: Tạo hoặc chọn Project
Truy cập https://console.cloud.google.com/
Ở góc trên bên trái, bấm chọn Project hiện có hoặc bấm New Project để tạo mới.
Bước 2: Bật 3 API cần dùng

Vào menu APIs & Services > Library (https://console.cloud.google.com/apis/library), tìm và bấm Enable cho cả 3 API:

Google Drive API
Google Sheets API
Gmail API
Bước 3: Cấu hình OAuth consent screen (Google Auth Platform)
Vào APIs & Services > OAuth consent screen (hoặc Google Auth Platform > Overview).
Chọn đối tượng là External (nếu dùng tài khoản @gmail.com cá nhân), điền App name và email liên hệ rồi lưu.
Vào mục Audience / Test users, bấm Add users và thêm chính địa chỉ Gmail của bạn (bắt buộc khi app ở trạng thái Testing, nếu không sẽ bị lỗi 403 access_denied lúc đăng nhập).
Bước 4: Tạo và tải credentials.json
Vào APIs & Services > Credentials (https://console.cloud.google.com/apis/credentials).
Bấm + Create Credentials > OAuth client ID.
Ở mục Application type, chọn Desktop app, đặt tên tùy ý rồi bấm Create.
Bấm Download JSON ở cửa sổ hiện ra (hoặc bấm biểu tượng tải xuống ở dòng client vừa tạo).
Đổi tên file tải về thành credentials.json và ghi đè vào: credentials.json

(File hợp lệ sẽ có nội dung JSON bắt đầu bằng {"installed": {"client_id": "...", ...}})

Bước 5: Chạy lại lệnh xác thực
powershell
.\.venv\Scripts\python.exe servers/google_workspace/server.py --auth

Trình duyệt sẽ mở trang đăng nhập Google, bạn chọn tài khoản vừa thêm ở Bước 3 và cấp quyền. Sau khi xong, file token.json sẽ tự động được tạo và bạn có thể chạy .\.venv\Scripts\python.exe main.py.
Thêm các biến sau vào .env (dùng chế độ nào thì điền phần đó, chưa cấu hình phần kia vẫn chạy bình thường):

Cho Telegram Bot API:

Nhắn /newbot với @BotFather trên Telegram để lấy token và điền:
env
TELEGRAM_BOT_TOKEN=...
TELEGRAM_DEFAULT_CHAT_ID=
(Mẹo: nhắn 1 tin bất kỳ cho bot của bạn, rồi hỏi AI "xem tin nhắn mới nhất của bot telegram" để lấy chat_id điền vào TELEGRAM_DEFAULT_CHAT_ID.)

Cho Telegram User Account (Telethon):

Đăng nhập https://my.telegram.org/apps -> tạo app để lấy api_id và api_hash, điền vào .env:
env
TELEGRAM_API_ID=...
TELEGRAM_API_HASH=...
Chạy đăng nhập 1 lần để tạo file servers/telegram/user.session:
powershell
.\.venv\Scripts\python.exe servers/telegram/server.py --auth

Chạy Agent:

powershell
.\.venv\Scripts\python.exe main.py
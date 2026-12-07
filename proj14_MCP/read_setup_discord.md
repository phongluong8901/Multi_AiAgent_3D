Cách nhanh nhất (Webhook — chỉ mất 30 giây, dùng để gửi thông báo/embed vào 1 kênh):

Mở Discord -> vào Edit Channel > Integrations > Webhooks > New Webhook > Copy Webhook URL.
Dán vào .env:
env
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...

Cách đầy đủ (Discord Bot — đọc/gửi/reply/xóa/tạo thread/gửi file/DM):

Vào https://discord.com/developers/applications -> New Application -> mục Bot:
Bấm Reset Token để copy token vào DISCORD_BOT_TOKEN.
Kéo xuống bật MESSAGE CONTENT INTENT (bắt buộc để đọc được nội dung tin nhắn).
Mục OAuth2 > URL Generator: tích bot, chọn quyền (View Channels, Send Messages, Read Message History, Manage Messages, Attach Files, Add Reactions, Create Public Threads), mở link tạo ra để mời Bot vào Server của bạn.
Điền vào .env:
env
DISCORD_BOT_TOKEN=...
DISCORD_DEFAULT_GUILD_ID=
DISCORD_DEFAULT_CHANNEL_ID=
(Sau khi chạy main.py, bạn có thể hỏi AI "liệt kê các server và kênh discord" để lấy ID điền vào mặc định nếu muốn.)
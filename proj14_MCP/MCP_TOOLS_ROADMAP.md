# MCP Tools Inventory & Upgrade Tracker

Tai lieu tong hop toan bo cac MCP Server, danh sach Tools hien co, va lo trinh nang cap cho du an `proj14_MCP`.

---

## 1. Tong quan he thong hien tai

| MCP Server | Trang thai | Giao thuc | So luong tools | Cau hinh |
|---|---|---|---|---|
| `google_workspace` | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 47 | `mcp_servers.json` |
| `telegram` | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 17 | `mcp_servers.json` |
| `discord` | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 15 | `mcp_servers.json` |
| `pc` (He thong / Desktop) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 14 | `mcp_servers.json` |
| `zalo` | Ke hoach | `stdio` | 0 | Chua tich hop |

---

## 2. Danh sach Tools hien co (`google_workspace` - 47 tools)

### 2.1. Gmail (`servers/google_workspace/gmail_tools.py` - 12 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `search_gmail` | `query="is:unread"`, `max_results=10` | Tim kiem email theo bo loc Gmail (`is:unread`, `from:...`, `subject:...`). |
| 2 | `get_gmail_stats` | *(khong)* | Thong ke tong so email, thread, so thu trong Inbox va so thu chua doc. |
| 3 | `get_gmail_message` | `message_id`, `max_chars=10000` | Doc noi dung chi tiet, headers va danh sach file dinh kem cua 1 email. |
| 4 | `get_gmail_thread` | `thread_id`, `max_chars_per_message=4000` | Doc toan bo chuoi hoi thoai (thread) nhieu email. |
| 5 | `create_gmail_draft` | `to`, `subject`, `body`, `cc=""`, `bcc=""` | Tao thu nhap (Draft) trong Gmail. |
| 6 | `send_gmail` | `to`, `subject`, `body`, `cc=""`, `bcc=""` | Gui email truc tiep. |
| 7 | `reply_gmail` | `message_id`, `body` | Tra loi (reply) dung chuoi hoi thoai cua email goc. |
| 8 | `list_gmail_labels` | *(khong)* | Liet ke tat ca nhan (labels) trong Gmail. |
| 9 | `modify_gmail_labels` | `message_id`, `add_labels`, `remove_labels` | Gan hoac go nhan (`UNREAD`, `STARRED`, `INBOX`, ...). |
| 10 | `mark_gmail_as_read` | `message_ids` | Danh dau da doc hang loat email cung luc. |
| 11 | `trash_gmail_message` | `message_id` | Chuyen email vao thung rac (Trash). |
| 12 | `list_gmail_drafts` | `max_results=10` | Liet ke danh sach cac thu nhap hien co. |

### 2.2. Google Sheets (`servers/google_workspace/sheets_tools.py` - 10 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `get_spreadsheet_info` | `spreadsheet_id` | Lay tieu de, URL va danh sach tat ca tab/sheet (`sheet_id`, so dong/cot). |
| 2 | `create_spreadsheet` | `title`, `sheet_names=None` | Tao file Google Sheet moi kem cac tab ban dau. |
| 3 | `read_sheet` | `spreadsheet_id`, `range_name="Sheet1!A1:E20"` | Doc du lieu theo vung o chi dinh. |
| 4 | `update_sheet_values` | `spreadsheet_id`, `range_name`, `values` | Ghi de / cap nhat nhieu o hoac nhieu dong. |
| 5 | `append_sheet_row` | `spreadsheet_id`, `range_name`, `values` | Them 1 dong moi vao cuoi bang. |
| 6 | `append_sheet_rows` | `spreadsheet_id`, `range_name`, `rows` | Them nhieu dong cung luc vao cuoi bang. |
| 7 | `clear_sheet_range` | `spreadsheet_id`, `range_name` | Xoa du lieu trong vung o (giu nguyen dinh dang). |
| 8 | `add_sheet_tab` | `spreadsheet_id`, `title` | Them tab/sheet moi vao file hien co. |
| 9 | `delete_sheet_tab` | `spreadsheet_id`, `sheet_id` | Xoa tab/sheet theo `sheet_id`. |
| 10 | `find_in_sheet` | `spreadsheet_id`, `sheet_name`, `keyword`, `max_matches=20` | Tim kiem tu khoa trong mot tab, tra ve vi tri dong/cot va gia tri khop. |

### 2.3. Google Drive (`servers/google_workspace/drive_tools.py` - 10 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `search_drive_files` | `query`, `max_results=10` | Tim kiem file hoac thu muc theo ten. |
| 2 | `list_drive_files` | `folder_id="root"`, `max_results=20` | Liet ke file va thu muc ben trong mot thu muc. |
| 3 | `get_drive_file_metadata` | `file_id` | Xem thong tin chi tiet (kich thuoc, chu so huu, ngay sua, link). |
| 4 | `read_drive_text_file` | `file_id`, `max_chars=15000` | Doc noi dung file van ban (txt/md/csv/json va export Google Docs/Sheets/Slides). |
| 5 | `create_drive_folder` | `name`, `parent_id=""` | Tao thu muc moi tren Google Drive. |
| 6 | `create_drive_text_file` | `name`, `content`, `mime_type="text/plain"`, `parent_id=""` | Tao file van ban moi truc tiep tren Drive. |
| 7 | `rename_drive_file` | `file_id`, `new_name` | Doi ten file hoac thu muc. |
| 8 | `move_drive_file` | `file_id`, `new_parent_id` | Di chuyen file hoac thu muc sang thu muc khac. |
| 9 | `trash_drive_file` | `file_id` | Chuyen file hoac thu muc vao thung rac. |
| 10 | `share_drive_file` | `file_id`, `email`, `role="reader"` | Chia se file/thu muc voi quyen `reader`, `commenter`, hoac `writer`. |

### 2.4. Google Calendar (`servers/google_workspace/calendar_tools.py` - 6 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `list_calendar_events` | `time_min=""`, `time_max=""`, `max_results=15`, `calendar_id="primary"` | Xem danh sach su kien sap toi hoac trong khoang thoi gian. |
| 2 | `get_today_schedule` | `calendar_id="primary"` | Xem nhanh toan bo lich hen ngay hom nay. |
| 3 | `create_calendar_event` | `summary`, `start_time`, `end_time`, `description=""`, `location=""`, `attendees=None` | Tao su kien / lich hen moi tren Google Calendar. |
| 4 | `update_calendar_event` | `event_id`, `summary=""`, `start_time=""`, `end_time=""`, `description=""`, `location=""` | Cap nhat thong tin lich hen theo `event_id`. |
| 5 | `delete_calendar_event` | `event_id`, `calendar_id="primary"` | Xoa lich hen theo `event_id`. |
| 6 | `check_calendar_freebusy` | `time_min`, `time_max`, `calendar_id="primary"` | Kiem tra cac khung gio ban de tim khung gio trong. |

### 2.5. Google Docs (`servers/google_workspace/docs_tools.py` - 4 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `create_google_doc` | `title`, `content=""` | Tao tai lieu Google Docs moi (tuy chon chen noi dung ban dau). |
| 2 | `read_google_doc` | `document_id`, `max_chars=15000` | Doc tieu de va toan bo noi dung van ban cua Google Docs. |
| 3 | `append_google_doc` | `document_id`, `text` | Ghi noi van ban vao cuoi tai lieu Google Docs. |
| 4 | `replace_google_doc_text` | `document_id`, `find_text`, `replace_text` | Tim va thay the van ban trong toan bo Google Docs. |

### 2.6. Google Tasks (`servers/google_workspace/tasks_tools.py` - 5 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `list_task_lists` | *(khong)* | Liet ke tat ca danh sach cong viec (Task Lists). |
| 2 | `list_tasks` | `tasklist_id="@default"`, `show_completed=False`, `max_results=20` | Xem danh sach cac dau viec trong mot Task List. |
| 3 | `create_task` | `title`, `notes=""`, `due=""`, `tasklist_id="@default"` | Tao cong viec moi trong Google Tasks. |
| 4 | `complete_task` | `task_id`, `tasklist_id="@default"` | Danh dau hoan thanh mot cong viec. |
| 5 | `delete_task` | `task_id`, `tasklist_id="@default"` | Xoa mot cong viec khoi Google Tasks. |

---

## 3. Danh sach Tools hien co (`telegram` - 17 tools)

### 3.1. Telegram Bot API (`servers/telegram/bot_tools.py` - 8 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `tg_bot_get_me` | *(khong)* | Kiem tra thong tin Bot hien tai (`id`, `username`, `first_name`). |
| 2 | `tg_bot_get_updates` | `limit=20`, `offset=0` | Lay tin nhan/su kien moi nhat gui toi Bot (xem `chat_id` va doc tin nhan). |
| 3 | `tg_bot_send_message` | `text`, `chat_id=""`, `parse_mode=""` | Gui tin nhan van ban qua Bot (ho tro `HTML`, `Markdown`, `MarkdownV2`). |
| 4 | `tg_bot_send_photo` | `photo`, `caption=""`, `chat_id=""` | Gui anh qua Bot (URL cong khai hoac duong dan file cuc bo). |
| 5 | `tg_bot_send_document` | `file_path`, `caption=""`, `chat_id=""` | Gui file/tai lieu tu may tinh qua Bot. |
| 6 | `tg_bot_get_chat` | `chat_id=""` | Lay thong tin chi tiet cua chat/nhom/kenh ma Bot tham gia. |
| 7 | `tg_bot_pin_message` | `chat_id`, `message_id`, `disable_notification=True` | Ghim tin nhan trong nhom/kenh. |
| 8 | `tg_bot_delete_message` | `chat_id`, `message_id` | Xoa tin nhan do Bot gui hoac trong nhom Bot co quyen admin. |

### 3.2. Telegram User Account / Telethon (`servers/telegram/user_tools.py` - 9 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `tg_user_get_me` | *(khong)* | Lay thong tin tai khoan Telegram ca nhan dang dang nhap. |
| 2 | `tg_user_list_dialogs` | `limit=20` | Liet ke cac cuoc tro chuyen gan nhat (ca nhan, nhom, kenh) va so tin chua doc. |
| 3 | `tg_user_get_messages` | `chat`, `limit=20` | Doc tin nhan gan nhat trong 1 cuoc tro chuyen (`chat_id`, `@username`, hoac `me`). |
| 4 | `tg_user_search_messages` | `query`, `chat=""`, `limit=20` | Tim kiem tin nhan theo tu khoa trong 1 chat hoac toan bo tai khoan. |
| 5 | `tg_user_send_message` | `chat`, `text` | Gui tin nhan tu tai khoan ca nhan. |
| 6 | `tg_user_reply_message` | `chat`, `message_id`, `text` | Tra loi (reply) mot tin nhan cu the. |
| 7 | `tg_user_forward_message` | `from_chat`, `message_id`, `to_chat` | Chuyen tiep tin nhan sang cuoc tro chuyen khac. |
| 8 | `tg_user_mark_as_read` | `chat` | Danh dau da doc toan bo tin nhan trong cuoc tro chuyen. |
| 9 | `tg_user_send_file` | `chat`, `file_path`, `caption=""` | Gui file hoac anh tu may tinh bang tai khoan ca nhan. |

---

## 4. Danh sach Tools hien co (`discord` - 15 tools)

### 4.1. Discord Bot API (`servers/discord/bot_tools.py` - 13 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `discord_get_me` | *(khong)* | Kiem tra thong tin Discord Bot hien tai (`id`, `username`). |
| 2 | `discord_list_guilds` | *(khong)* | Liet ke cac Server (Guild) ma Bot da tham gia. |
| 3 | `discord_list_channels` | `guild_id=""` | Liet ke cac kenh (text, voice, category, forum) trong Server. |
| 4 | `discord_get_messages` | `channel_id=""`, `limit=20` | Doc tin nhan gan nhat trong mot kenh Discord. |
| 5 | `discord_send_message` | `content`, `channel_id=""` | Gui tin nhan van ban vao kenh Discord. |
| 6 | `discord_reply_message` | `channel_id`, `message_id`, `content` | Tra loi (reply) mot tin nhan cu the trong kenh. |
| 7 | `discord_send_embed` | `title`, `description`, `channel_id=""`, `color=5814783` | Gui tin nhan dang the Embed vao kenh. |
| 8 | `discord_send_file` | `file_path`, `content=""`, `channel_id=""` | Gui file hoac anh tu may tinh vao kenh Discord. |
| 9 | `discord_add_reaction` | `channel_id`, `message_id`, `emoji` | Tha reaction vao tin nhan. |
| 10 | `discord_pin_message` | `channel_id`, `message_id` | Ghim tin nhan trong kenh. |
| 11 | `discord_delete_message` | `channel_id`, `message_id` | Xoa tin nhan trong kenh. |
| 12 | `discord_create_thread` | `channel_id`, `name`, `message_id=""` | Tao thread moi tu tin nhan co san hoac thread doc lap. |
| 13 | `discord_send_dm` | `user_id`, `content` | Gui tin nhan truc tiep (DM) tu Bot toi mot nguoi dung. |

### 4.2. Discord Webhook (`servers/discord/webhook_tools.py` - 2 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `discord_webhook_send` | `content`, `username=""`, `webhook_url=""` | Gui tin nhan nhanh qua Discord Webhook (khong can Bot Token). |
| 2 | `discord_webhook_send_embed` | `title`, `description`, `username=""`, `color=5814783`, `webhook_url=""` | Gui the Embed qua Discord Webhook. |

---

## 5. Danh sach Tools hien co (`pc` - 14 tools)

### 5.1. Filesystem & Tai lieu (`servers/pc/filesystem_tools.py` - 7 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `pc_list_directory` | `path="."`, `max_items=50` | Liet ke file va thu muc tai duong dan. |
| 2 | `pc_read_text_file` | `file_path`, `max_chars=15000` | Doc noi dung file van ban (txt, md, py, json, csv, log...). |
| 3 | `pc_write_text_file` | `file_path`, `content`, `append=False` | Tao moi, ghi de hoac ghi noi file van ban. |
| 4 | `pc_search_files` | `directory="."`, `pattern="*"`, `max_results=30` | Tim kiem file theo ten/wildcard (`*.pdf`, `*bao_cao*`). |
| 5 | `pc_get_file_info` | `file_path` | Xem thong tin chi tiet file/thu muc (kich thuoc, ngay tao/sua). |
| 6 | `pc_read_document` | `file_path`, `max_chars=15000` | Doc noi dung file PDF (`.pdf`), Word (`.docx`), Excel (`.xlsx`). |
| 7 | `pc_create_directory` | `path` | Tao thu muc moi tren may tinh. |

### 5.2. He thong Windows (`servers/pc/system_tools.py` - 7 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `pc_get_system_info` | *(khong)* | Xem thong tin OS, CPU (%), RAM va dung luong cac o dia. |
| 2 | `pc_list_top_processes` | `limit=15`, `sort_by="memory"` | Liet ke tien trinh ton nhieu RAM hoac CPU nhat. |
| 3 | `pc_run_powershell` | `command`, `timeout_seconds=20` | Chay lenh PowerShell va tra ve stdout/stderr/exit_code. |
| 4 | `pc_open_app_or_file` | `target` | Mo ung dung, file, thu muc hoac URL tren Windows. |
| 5 | `pc_get_clipboard` | *(khong)* | Doc noi dung dang co trong Clipboard Windows. |
| 6 | `pc_set_clipboard` | `text` | Ghi van ban vao Clipboard Windows. |
| 7 | `pc_take_screenshot` | `save_path=""` | Chup anh man hinh hien tai luu ra file PNG. |

---

## 6. Xac thuc & Cau hinh

### Google Workspace (`servers/google_workspace/auth.py`)

- `https://www.googleapis.com/auth/drive`
- `https://www.googleapis.com/auth/spreadsheets`
- `https://www.googleapis.com/auth/gmail.modify`
- `https://www.googleapis.com/auth/gmail.send`
- `https://www.googleapis.com/auth/calendar`
- `https://www.googleapis.com/auth/documents`
- `https://www.googleapis.com/auth/tasks`

> Luu y: Moi khi thay doi `SCOPES`, chay lai `.\.venv\Scripts\python.exe servers/google_workspace/server.py --auth` de cap nhat `token.json`.

### Telegram (`servers/telegram/config.py`)
- Bot API: dien `TELEGRAM_BOT_TOKEN` (va tuy chon `TELEGRAM_DEFAULT_CHAT_ID`) trong `.env`.
- User Account (Telethon): dien `TELEGRAM_API_ID`, `TELEGRAM_API_HASH` trong `.env`, sau do chay 1 lan:
  `.\.venv\Scripts\python.exe servers/telegram/server.py --auth`

### Discord (`servers/discord/config.py`)
- Bot API: tao Bot tai https://discord.com/developers/applications, bat **Message Content Intent**, moi Bot vao Server va dien `DISCORD_BOT_TOKEN` (tuy chon `DISCORD_DEFAULT_GUILD_ID`, `DISCORD_DEFAULT_CHANNEL_ID`) trong `.env`.
- Webhook: tao Webhook trong **Edit Channel > Integrations > Webhooks** va dien `DISCORD_WEBHOOK_URL` trong `.env`.

---

## 6. Lo trinh nang cap (Roadmap)

### Giai doan 1 - Google Workspace (Da hoan thanh)
- [x] Fix tuong thich `mcp 2.x` (`MCPServer`, `tool.input_schema`)
- [x] Xac thuc OAuth2 va kiem tra tu dong `has_scopes`
- [x] Mo rong 32 tools cho Gmail, Google Sheets, Google Drive

### Giai doan 2 - Kien truc Agent & Skills (Tiep theo)
- [ ] Tach lop `skills/` + `src/core/skill_loader.py` de dinh nghia workflow nhieu buoc
- [ ] Namespace ten tool trong `MCPManager` (tranh trung ten khi gan nhieu MCP server)
- [ ] Hoan thien interface chung trong `src/llm/base.py` (ho tro doi qua lai Gemini / OpenAI / Claude)
- [x] Bo sung Web UI (`web.py` + `web/index.html` tren Starlette/Uvicorn) de chat, xem danh sach MCP tools va theo doi tool call trace truc quan

### Giai doan 3 - Mo rong them MCP Servers
- [x] **Telegram MCP** (17 tools: 8 Bot API + 9 User Account/Telethon)
- [x] **Discord MCP** (15 tools: 13 Bot API + 2 Webhook)
- [x] **Google Calendar / Docs / Tasks** (+15 tools vao `google_workspace`)
- [x] **PC / System MCP** (14 tools: 7 Filesystem/Document + 7 Windows System)
- [ ] **Zalo MCP** (tich hop nhan tin)

---

## 7. Lich su cap nhat (Changelog)

| Ngay | Phien ban | Noi dung thay doi |
|---|---|---|
| 2026-12-07 | v0.1 | Khoi tao du an MCP voi 5 tools co ban (Drive: 1, Sheets: 2, Gmail: 2). |
| 2026-12-07 | v0.2 | Nang cap tuong thich `mcp 2.x`, sua cleanup `AsyncExitStack`, them `get_gmail_stats` (tong 6 tools). |
| 2026-12-07 | v0.3 | Mo rong len 32 tools Google Workspace (Gmail: 12, Sheets: 10, Drive: 10), cap nhat OAuth scopes va tao file theo doi `MCP_TOOLS_ROADMAP.md`. |
| 2026-12-07 | v0.4 | Them MCP server `telegram` voi 17 tools (8 Bot API + 9 Telethon User Account), tong he thong 49 tools tren 2 MCP server. |
| 2026-12-07 | v0.5 | Them MCP server `discord` voi 15 tools (13 Bot API + 2 Webhook), tong he thong 64 tools tren 3 MCP server. |
| 2026-12-07 | v0.6 | Mo rong Google Workspace (+15 tools: Calendar 6, Docs 4, Tasks 5) va them MCP server `pc` (14 tools: Filesystem/PDF/Word/Excel + System/PowerShell/Clipboard/Screenshot), tong he thong 93 tools tren 4 MCP server. |
| 2026-12-07 | v0.7 | Them giao dien Web UI (`web.py`, `web/index.html`) hien thi 4 MCP server, tim kiem 93 tools va theo doi chi tiet tool calls trong khung chat. |

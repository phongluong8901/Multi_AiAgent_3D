# MCP Tools Inventory & Upgrade Tracker

Tai lieu tong hop toan bo cac MCP Server, danh sach Tools hien co, va lo trinh nang cap cho du an `proj14_MCP`.

---

## 1. Tong quan he thong hien tai

| MCP Server | Trang thai | Giao thuc | So luong tools | Cau hinh |
|---|---|---|---|---|
| `google_workspace` | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 32 | `mcp_servers.json` |
| `telegram` | Ke hoach | `stdio` | 0 | Chua tich hop |
| `discord` | Ke hoach | `stdio` | 0 | Chua tich hop |
| `zalo` | Ke hoach | `stdio` | 0 | Chua tich hop |
| `pc` (He thong / Desktop) | Ke hoach | `stdio` | 0 | Chua tich hop |

---

## 2. Danh sach Tools hien co (`google_workspace` - 32 tools)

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

---

## 3. OAuth Scopes dang su dung (`servers/google_workspace/auth.py`)

- `https://www.googleapis.com/auth/drive`
- `https://www.googleapis.com/auth/spreadsheets`
- `https://www.googleapis.com/auth/gmail.modify`
- `https://www.googleapis.com/auth/gmail.send`

> Luu y: Moi khi thay doi `SCOPES`, chay lai `.\.venv\Scripts\python.exe servers/google_workspace/server.py --auth` de cap nhat `token.json`.

---

## 4. Lo trinh nang cap (Roadmap)

### Giai doan 1 - Google Workspace (Da hoan thanh)
- [x] Fix tuong thich `mcp 2.x` (`MCPServer`, `tool.input_schema`)
- [x] Xac thuc OAuth2 va kiem tra tu dong `has_scopes`
- [x] Mo rong 32 tools cho Gmail, Google Sheets, Google Drive

### Giai doan 2 - Kien truc Agent & Skills (Tiep theo)
- [ ] Tach lop `skills/` + `src/core/skill_loader.py` de dinh nghia workflow nhieu buoc
- [ ] Namespace ten tool trong `MCPManager` (tranh trung ten khi gan nhieu MCP server)
- [ ] Hoan thien interface chung trong `src/llm/base.py` (ho tro doi qua lai Gemini / OpenAI / Claude)
- [ ] Bo sung FastAPI (`api.py`) de goi agent qua HTTP/Web UI

### Giai doan 3 - Mo rong them MCP Servers
- [ ] **Google Calendar / Google Docs** (bo sung vao `google_workspace`)
- [ ] **Telegram MCP** (doc/gui tin nhan, thong bao)
- [ ] **Discord MCP** (doc/gui kenh, quan ly thong bao)
- [ ] **Zalo MCP** (tich hop nhan tin)
- [ ] **PC / System MCP** (doc/ghi file cuc bo, chay lenh terminal, tu dong hoa desktop)

---

## 5. Lich su cap nhat (Changelog)

| Ngay | Phien ban | Noi dung thay doi |
|---|---|---|
| 2026-12-07 | v0.1 | Khoi tao du an MCP voi 5 tools co ban (Drive: 1, Sheets: 2, Gmail: 2). |
| 2026-12-07 | v0.2 | Nang cap tuong thich `mcp 2.x`, sua cleanup `AsyncExitStack`, them `get_gmail_stats` (tong 6 tools). |
| 2026-12-07 | v0.3 | Mo rong len 32 tools Google Workspace (Gmail: 12, Sheets: 10, Drive: 10), cap nhat OAuth scopes va tao file theo doi `MCP_TOOLS_ROADMAP.md`. |

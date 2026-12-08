# MCP Tools Inventory & Upgrade Tracker

Tai lieu tong hop toan bo cac MCP Server, danh sach Tools hien co, va lo trinh nang cap cho du an `proj14_MCP`.

---

## 1. Tong quan he thong hien tai

| MCP Server | Trang thai | Giao thuc | So luong tools | Cau hinh |
|---|---|---|---|---|
| `google_workspace` | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 47 | `mcp_servers.json` |
| `telegram` | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 17 | `mcp_servers.json` |
| `discord` | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 15 | `mcp_servers.json` |
| `pc` (He thong / Desktop) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 1000 | `mcp_servers.json` |
| `web_dev` (Code Web & Dev) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 2200 | `mcp_servers.json` |
| `excel` (Excel chuyen sau) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 25 | `mcp_servers.json` |
| `data_analytics` (Phan tich du lieu) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 175 | `mcp_servers.json` |
| `security_net` (Mang & Bao mat phong thu) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 520 | `mcp_servers.json` |
| `qa_testing` (QA, Unit Test & STRIDE) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 25 | `mcp_servers.json` |
| `research` (Web Search, Tin tuc, Thoi tiet) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 950 | `mcp_servers.json` |
| `database` (PostgreSQL, MySQL, SQLite) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 25 | `mcp_servers.json` |
| `browser` (Playwright Chromium) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 525 | `mcp_servers.json` |
| `embedded` (PlatformIO, ESP32/S3/LVGL/WHO, STM32H743, Luckfox, Orange Pi 6, AIoT, Robotics, HA) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 700 | `mcp_servers.json` |
| `llm_vlm` (LLM, VLM, Computer Vision, OpenCV, Audio/STT, TTS/Speaker/Talk, Video/FFmpeg, Realtime WebRTC/RTSP, Multimodal RAG, GPU Serving) | Dang hoat dong | `stdio` (`mcp>=2.0.0`) | 500 | `mcp_servers.json` |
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

## 5. Danh sach Tools hien co (`pc` - 700 tools)

### 5.1. Filesystem & Tai lieu (`servers/pc/filesystem_tools.py` - 11 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `pc_list_directory` | `path="."`, `max_items=50` | Liet ke file va thu muc tai duong dan. |
| 2 | `pc_read_text_file` | `file_path`, `max_chars=15000` | Doc noi dung file van ban (txt, md, py, json, csv, log...). |
| 3 | `pc_write_text_file` | `file_path`, `content`, `append=False` | Tao moi, ghi de hoac ghi noi file van ban. |
| 4 | `pc_search_files` | `directory="."`, `pattern="*"`, `max_results=30` | Tim kiem file theo ten/wildcard (`*.pdf`, `*bao_cao*`). |
| 5 | `pc_get_file_info` | `file_path` | Xem thong tin chi tiet file/thu muc (kich thuoc, ngay tao/sua). |
| 6 | `pc_read_document` | `file_path`, `max_chars=15000` | Doc noi dung file PDF (`.pdf`), Word (`.docx`), Excel (`.xlsx`). |
| 7 | `pc_create_directory` | `path` | Tao thu muc moi tren may tinh. |
| 8 | `pc_move_or_rename` | `src_path`, `dst_path` | Doi ten hoac di chuyen file/thu muc. |
| 9 | `pc_copy_path` | `src_path`, `dst_path` | Sao chep file hoac thu muc. |
| 10 | `pc_delete_path` | `path` | Xoa file hoac thu muc rong (co bao ve o dia goc). |
| 11 | `pc_zip_extract_or_create` | `action`, `source_path`, `target_path` | Nen (`zip`) hoac giai nen (`unzip`) file `.zip`. |

### 5.2. He thong Windows (`servers/pc/system_tools.py` - 11 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `pc_get_system_info` | *(khong)* | Xem thong tin OS, CPU (%), RAM va dung luong cac o dia. |
| 2 | `pc_list_top_processes` | `limit=15`, `sort_by="memory"` | Liet ke tien trinh ton nhieu RAM hoac CPU nhat. |
| 3 | `pc_run_powershell` | `command`, `timeout_seconds=20` | Chay lenh PowerShell va tra ve stdout/stderr/exit_code. |
| 4 | `pc_open_app_or_file` | `target` | Mo ung dung, file, thu muc hoac URL tren Windows. |
| 5 | `pc_get_clipboard` | *(khong)* | Doc noi dung dang co trong Clipboard Windows. |
| 6 | `pc_set_clipboard` | `text` | Ghi van ban vao Clipboard Windows. |
| 7 | `pc_take_screenshot` | `save_path=""` | Chup anh man hinh hien tai luu ra file PNG. |
| 8 | `pc_kill_process` | `pid` | Dung tien trinh dang chay theo PID. |
| 9 | `pc_get_network_info` | *(khong)* | Xem IP noi bo (LAN/IPv4), hostname va luu luong mang. |
| 10 | `pc_get_battery_and_uptime` | *(khong)* | Xem pin (laptop) va thoi gian hoat dong (uptime). |
| 11 | `pc_show_windows_notification` | `title`, `message` | Hien thong bao popup tren Windows. |

### 5.3. Tien ich & Media (`servers/pc/utils_tools.py` - 8 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `pc_get_file_hash` | `file_path`, `algorithm="sha256"` | Tinh ma bam (`md5`, `sha1`, `sha256`) cua file. |
| 2 | `pc_find_large_files` | `directory="."`, `min_size_mb=50.0`, `max_results=20` | Quet tim cac file dung luong lon chiem o dia. |
| 3 | `pc_get_folder_size` | `path="."` | Tinh tong dung luong (MB/GB) va so file/thu muc con. |
| 4 | `pc_tail_file` | `file_path`, `lines=50` | Doc N dong cuoi cung cua file log lon. |
| 5 | `pc_get_env_vars` | `filter_name=""` | Xem bien moi truong Windows (tu an gia tri nhay cam). |
| 6 | `pc_list_installed_apps` | `filter_name=""`, `limit=40` | Liet ke phan mem da cai dat tren Windows. |
| 7 | `pc_resize_or_convert_image` | `input_path`, `output_path`, `max_width=0`, `max_height=0`, `quality=85` | Doi kich thuoc, nen hoac chuyen dinh dang anh (PNG/JPG/WEBP). |
| 8 | `pc_ping_host` | `host="8.8.8.8"`, `count=4` | Kiem tra ket noi mang va do tre (ping) toi domain/IP. |

### 5.4. Nang cao & Quan tri Windows (`servers/pc/advanced_tools.py` - 20 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `pc_find_duplicate_files` | `directory="."`, `max_groups=20` | Tim cac nhom file trung lap noi dung (kich thuoc + SHA-256). |
| 2 | `pc_list_recent_files` | `directory="."`, `hours=24`, `max_results=30` | Liet ke file moi tao/sua trong N gio gan nhat. |
| 3 | `pc_search_in_files` | `directory="."`, `text`, `file_glob="*"`, `max_matches=40` | Tim chuoi van ban ben trong noi dung file cuc bo. |
| 4 | `pc_head_file` | `file_path`, `lines=50` | Doc N dong dau tien cua file van ban. |
| 5 | `pc_file_stats` | `file_path` | Dem so dong, so tu, so ky tu va kich thuoc file. |
| 6 | `pc_list_drives` | *(khong)* | Liet ke tat ca o dia, he thong file (NTFS/FAT32) va dung luong trong. |
| 7 | `pc_get_windows_services` | `status_filter="running"`, `filter_name=""`, `limit=40` | Xem danh sach Windows Services. |
| 8 | `pc_list_startup_apps` | *(khong)* | Liet ke ung dung tu dong khoi dong cung Windows. |
| 9 | `pc_get_wifi_info` | *(khong)* | Xem thong tin mang Wi-Fi dang ket noi (SSID, tin hieu, toc do). |
| 10 | `pc_get_public_ip` | *(khong)* | Lay dia chi IP cong khai (Public IP). |
| 11 | `pc_get_active_connections` | `limit=30` | Xem cac ket noi TCP dang hoat dong (`ESTABLISHED`). |
| 12 | `pc_get_process_details` | `pid` | Xem chi tiet 1 tien trinh (exe, cmdline, RAM, threads). |
| 13 | `pc_get_gpu_and_hardware` | *(khong)* | Xem CPU model, GPU va motherboard tren Windows. |
| 14 | `pc_get_display_info` | *(khong)* | Xem do phan giai va so man hinh hien tai. |
| 15 | `pc_get_image_info` | `file_path` | Xem dinh dang, kich thuoc, he mau cua file anh. |
| 16 | `pc_crop_image` | `input_path`, `output_path`, `left`, `top`, `right`, `bottom` | Cat anh theo toa do pixel. |
| 17 | `pc_create_pdf_from_images` | `image_paths`, `output_pdf` | Gop nhieu file anh thanh 1 file PDF. |
| 18 | `pc_read_csv_preview` | `file_path`, `max_rows=20` | Doc nhanh cot, tong so dong va N dong dau file CSV. |
| 19 | `pc_list_scheduled_tasks` | `filter_name=""`, `limit=30` | Xem danh sach Windows Scheduled Tasks. |
| 20 | `pc_lock_screen` | *(khong)* | Khoa man hinh Windows ngay lap tuc. |

### 5.5. Quan tri Windows & Mang chuyen sau (`servers/pc/windows_ops_tools.py` - 25 tools)
`pc_list_usb_devices`, `pc_list_printers`, `pc_list_audio_devices`, `pc_get_windows_version`, `pc_get_bios_info`, `pc_get_ram_modules`, `pc_get_disk_health`, `pc_get_event_logs`, `pc_list_firewall_profiles`, `pc_get_power_plan`, `pc_list_users`, `pc_get_current_user`, `pc_get_timezone_and_time`, `pc_list_wifi_profiles`, `pc_flush_dns_cache`, `pc_get_arp_table`, `pc_get_routing_table`, `pc_traceroute_host`, `pc_get_open_windows`, `pc_find_process_by_name`, `pc_get_cpu_per_core`, `pc_get_swap_memory`, `pc_get_disk_io_stats`, `pc_list_recycle_bin`, `pc_check_path_exists`.

### 5.6. Xu ly File, Anh, PDF, Excel, Word hang loat (`servers/pc/file_media_tools.py` - 25 tools)
`pc_count_files_by_extension`, `pc_find_empty_dirs`, `pc_find_empty_files`, `pc_compare_directories`, `pc_bulk_rename_preview`, `pc_replace_text_in_file`, `pc_merge_text_files`, `pc_split_text_file`, `pc_sort_file_lines`, `pc_extract_emails_from_file`, `pc_extract_urls_from_file`, `pc_list_zip_contents`, `pc_create_tar_gz`, `pc_extract_tar_gz`, `pc_rotate_image`, `pc_grayscale_image`, `pc_flip_image`, `pc_merge_pdfs`, `pc_get_pdf_metadata`, `pc_split_pdf_pages`, `pc_list_excel_sheets`, `pc_excel_to_csv`, `pc_csv_to_excel`, `pc_create_word_doc`, `pc_get_temp_dir_size`.

### 5.7. Quan tri Windows & Chuan doan He thong mo rong (`servers/pc/ext_windows_admin_tools.py` - 50 tools)
50 tools quan tri Windows, phan cung, mang, registry/env, tien trinh, su kien he thong, disk/memory diagnostics va snapshot he thong (`pc_ext_*`).

### 5.8. Xu ly File, Tai lieu, Anh & Du lieu mo rong (`servers/pc/ext_files_media_tools.py` - 50 tools)
50 tools xu ly file nang cao, nén/giai nen, anh/PDF/Word/Excel/CSV/JSON, regex/diff/hash/audit thu muc (`pc_ext_*`).

### 5.9. Pro Windows System, Filesystem, Media/Docs & Automation (`servers/pc/pro_*.py` - 200 tools)
- `pro_win_sys_tools.py` (50 tools, `pc_sys2_*`): CPU/RAM/Disk/Net counters, PID/port/open files, WMI/CIM, Firewall/Defender/HotFix/Event Logs/WSL/Health scorecard.
- `pro_file_ops_tools.py` (50 tools, `pc_fs2_*`): walk/size/extension analytics, checksum manifests, gzip/zip/tar, line/regex/diff/INI/XML/JSONL/CSV/TSV, sync/organize preview.
- `pro_media_doc_tools.py` (50 tools, `pc_doc2_*`): Pillow image filters/watermark/palette/EXIF/concat/contact sheet, pypdf rotate/reverse/remove/encrypt/links, python-docx/openpyxl/Markdown/HTML/SVG.
- `pro_dev_automation_tools.py` (50 tools, `pc_auto2_*`): UUID/tokens/encoding/hashes/HMAC, time/date/cron/semver/JWT, SQLite schema/integrity, micro-benchmarks, localhost port scan & templates.

### 5.10. Ultra Windows Diagnostics, File/Text, Media/Office & Dev Productivity (`servers/pc/ultra_*.py` - 200 tools)
- `ultra_win_diag_tools.py` (50 tools, `pc_diag3_*`), `ultra_file_text_tools.py` (50 tools, `pc_txt3_*`), `ultra_media_office_tools.py` (50 tools, `pc_med3_*`), `ultra_dev_productivity_tools.py` (50 tools, `pc_dev3_*`).

---

## 6. Danh sach Tools hien co (`web_dev` - 1,200 tools)

### 6.1. Code, Git & NPM (`servers/web_dev/code_tools.py` - 6 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `web_grep_code` | `directory="."`, `pattern`, `file_glob="*"`, `max_matches=40` | Tim kiem chuoi/regex trong ma nguon (bo qua `node_modules`, `.next`, `dist`, `.git`). |
| 2 | `web_edit_file_replace` | `file_path`, `old_text`, `new_text`, `replace_all=False` | Sua chinh xac 1 doan code trong file khong can ghi lai ca file. |
| 3 | `web_get_project_tree` | `directory="."`, `max_depth=3`, `max_entries=120` | Xem cay thu muc du an web gon sach. |
| 4 | `web_inspect_package_json` | `project_dir="."` | Doc nhanh `package.json` (scripts, dependencies, devDependencies). |
| 5 | `web_run_npm_command` | `project_dir`, `args`, `timeout_seconds=60` | Chay lenh `npm` (`run build`, `run lint`, `test`, `install ...`). |
| 6 | `web_git_command` | `project_dir="."`, `args="status -s"` | Chay lenh `git` (`status`, `diff`, `log`, `branch`). |

### 6.2. HTTP, Port & Prototype (`servers/web_dev/http_tools.py` - 5 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `web_http_request` | `url`, `method="GET"`, `headers=None`, `json_body=None` | Test API endpoint (localhost/internet), tra ve status, latency (ms), body. |
| 2 | `web_fetch_webpage` | `url`, `max_chars=15000` | Trich xuat tieu de va van ban sach tu trang web/API docs. |
| 3 | `web_check_port` | `port`, `host="127.0.0.1"` | Kiem tra cong localhost (3000, 5173, 8000, 8500...) co dang mo khong. |
| 4 | `web_list_listening_ports` | `limit=30` | Liet ke cac cong TCP dang LISTEN kem PID va ten tien trinh. |
| 5 | `web_scaffold_static_site` | `target_dir`, `title="My Web App"` | Tao nhanh khung web tinh (`index.html`, `styles.css`, `app.js`). |

### 6.3. Debug, SEO, SSL, JSON & Code Metrics (`servers/web_dev/dev_utils_tools.py` - 14 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `web_read_file_lines` | `file_path`, `start_line=1`, `end_line=120` | Doc chinh xac mot khoang dong kem so dong cua file code. |
| 2 | `web_count_code_lines` | `directory="."` | Thong ke so file va so dong code (LOC) theo tung loai file. |
| 3 | `web_find_todos` | `directory="."`, `max_results=50` | Quet toan bo comment `TODO`, `FIXME`, `HACK`, `BUG`. |
| 4 | `web_validate_json_file` | `file_path` | Kiem tra cu phap file JSON (bao dong/cot loi neu sai). |
| 5 | `web_format_json_file` | `file_path`, `indent=2` | Format dep (prettify) file JSON. |
| 6 | `web_parse_env_keys` | `project_dir="."` | So sanh ten bien giua `.env` va `.env.example` (khong lo gia tri). |
| 7 | `web_check_seo_meta` | `url` | Phan tich SEO & Meta tags (`title`, `description`, `og`, `H1`, anh thieu `alt`). |
| 8 | `web_check_ssl_cert` | `hostname`, `port=443` | Kiem tra chung chi SSL/TLS (ngay het han, so ngay con lai). |
| 9 | `web_dns_lookup` | `hostname` | Tra cuu dia chi IPv4/IPv6 (DNS lookup) cua ten mien. |
| 10 | `web_encode_decode` | `action`, `text` | `base64_encode/decode`, `url_encode/decode`, `jwt_decode`. |
| 11 | `web_generate_uuid_and_secret` | `kind="uuid4"`, `length=32` | Sinh nhanh `uuid4`, `hex` token, `urlsafe` secret key. |
| 12 | `web_check_http_headers` | `url` | Kiem tra HTTP response headers & security headers (HSTS, CSP, CORS). |
| 13 | `web_run_python_script` | `project_dir="."`, `args="--version"`, `timeout_seconds=60` | Chay lenh Python trong du an (tu dung `.venv` neu co). |
| 14 | `web_check_broken_links` | `url`, `max_links=25` | Quet link `<a href>` tren trang web phat hien link chet (404/500). |

### 6.4. Chinh sua ma nguon, Data, Crypto, DevOps & SQLite (`servers/web_dev/extra_dev_tools.py` - 25 tools)

| # | Ten Tool | Tham so chinh | Mo ta |
|---|---|---|---|
| 1 | `web_create_or_overwrite_file` | `file_path`, `content` | Tao moi hoac ghi de file ma nguon web. |
| 2 | `web_insert_at_line` | `file_path`, `line_number`, `content` | Chen doan code vao dung so dong chi dinh. |
| 3 | `web_delete_file_lines` | `file_path`, `start_line`, `end_line` | Xoa chinh xac khoang dong trong file code. |
| 4 | `web_diff_two_files` | `file_a`, `file_b`, `max_lines=120` | So sanh unified diff giua 2 file. |
| 5 | `web_list_routes_and_endpoints` | `directory="."` | Quet cac dinh nghia route/endpoint API trong ma nguon. |
| 6 | `web_extract_imports` | `file_path` | Liet ke tat ca `import`/`require` trong file JS/TS/Python. |
| 7 | `web_check_html_structure` | `file_path` | Kiem tra nhanh cau truc file HTML cuc bo. |
| 8 | `web_extract_css_variables` | `directory="."` | Quet bien CSS (`--var`) va ma mau hex trong du an. |
| 9 | `web_minify_json_file` | `file_path` | Nen (minify) file JSON ve 1 dong. |
| 10 | `web_json_to_csv` | `json_path`, `csv_path` | Chuyen file JSON (mang object) sang CSV. |
| 11 | `web_csv_to_json` | `csv_path`, `json_path` | Chuyen file CSV sang JSON. |
| 12 | `web_regex_test` | `pattern`, `text`, `flags=""` | Test regex voi chuoi mau, tra ve match & groups. |
| 13 | `web_hash_text` | `text`, `algorithm="sha256"` | Tinh ma bam (`md5`, `sha1`, `sha256`, `sha512`) cho chuoi. |
| 14 | `web_hmac_sign` | `message`, `secret`, `algorithm="sha256"` | Tao chu ky HMAC test webhook. |
| 15 | `web_convert_timestamp` | `value` | Chuyen doi qua lai Unix timestamp va ISO 8601. |
| 16 | `web_parse_url` | `url` | Phan tach URL thanh scheme, host, port, path, query. |
| 17 | `web_fetch_robots_and_sitemap` | `base_url` | Doc `robots.txt` va kiem tra `sitemap.xml`. |
| 18 | `web_measure_endpoint_latency` | `url`, `runs=5` | Do do tre (min/avg/max ms) cua API/web qua N lan goi. |
| 19 | `web_download_file` | `url`, `save_path` | Tai file tu URL ve thu muc cuc bo. |
| 20 | `web_scaffold_fastapi_app` | `target_dir`, `app_name="My Web API"` | Tao nhanh khung backend API Python (Starlette/Uvicorn). |
| 21 | `web_generate_dockerfile` | `target_dir`, `stack="python"`, `port=8000` | Sinh nhanh `Dockerfile` & `.dockerignore` (`python`/`node`/`static`). |
| 22 | `web_generate_gitignore` | `target_dir`, `stack="web"` | Sinh nhanh `.gitignore` chuan cho `web` hoac `python`. |
| 23 | `web_check_runtime_versions` | *(khong)* | Kiem tra phien ban `node`, `npm`, `python`, `git`, `docker`. |
| 24 | `web_docker_status` | *(khong)* | Xem danh sach container va images Docker tren may. |
| 25 | `web_sqlite_query` | `db_path`, `sql`, `max_rows=50` | Chay truy van SQL doc (`SELECT`/`PRAGMA`) tren file SQLite. |

### 6.5. Frontend, UI, CSS, SVG, SEO & Accessibility (`servers/web_dev/frontend_tools.py` - 25 tools)
`web_minify_css`, `web_minify_html`, `web_extract_links_from_html`, `web_extract_headings_from_html`, `web_color_convert`, `web_check_color_contrast`, `web_generate_color_palette`, `web_generate_svg_placeholder`, `web_generate_favicon_svg`, `web_generate_manifest_json`, `web_generate_robots_txt`, `web_generate_sitemap_xml`, `web_markdown_to_html`, `web_list_ts_js_exports`, `web_find_unused_css_vars`, `web_check_package_scripts`, `web_list_outdated_npm_packages`, `web_generate_tailwind_theme_snippet`, `web_generate_nextjs_component`, `web_generate_html_table_from_csv`, `web_check_accessibility_html`, `web_slugify_text`, `web_count_bundle_assets`, `web_inspect_tsconfig`, `web_extract_inline_styles`.

### 6.6. Backend, OpenAPI, JWT, Git, SQLite & DevOps (`servers/web_dev/backend_devops_tools.py` - 25 tools)
`web_generate_openapi_stub`, `web_parse_openapi_spec`, `web_generate_curl_command`, `web_test_cors_preflight`, `web_benchmark_post_api`, `web_diff_json_files`, `web_merge_json_files`, `web_query_json_path`, `web_validate_env_file`, `web_generate_jwt_hs256`, `web_verify_jwt_hs256`, `web_generate_password_hash`, `web_sqlite_list_tables`, `web_sqlite_export_table_csv`, `web_git_recent_commits`, `web_git_file_history`, `web_git_changed_files`, `web_check_python_syntax_dir`, `web_list_python_packages`, `web_generate_docker_compose`, `web_generate_github_actions_ci`, `web_parse_crontab`, `web_ini_to_json`, `web_check_http_redirect_chain`, `web_generate_mock_users_json`.

### 6.7. Fullstack Web App Studio (`servers/web_dev/wd_*.py` - 300 tools)
- `wd_ui_components_tools.py` (50 tools, `wd_ui_*`): UI components React/Tailwind/HTML5 (Hero, Navbar, Sidebar, KPI, Table, Modal, Drawer, Tabs, Auth, Dashboard, Sparkline, Design Tokens).
- `wd_nextjs_react_tools.py` (50 tools, `wd_rx_*`): Next.js App Router, Server Actions, Middleware, Zustand, Hooks, Zod, TanStack Query, Route/Client-Server audits.
- `wd_backend_api_tools.py` (50 tools, `wd_api_*`): FastAPI, Pydantic v2, SQLAlchemy, Express, Prisma, Drizzle, GraphQL, tRPC, Go Gin/net/http, SSE/WS, RBAC, Circuit Breaker.
- `wd_css_design_tools.py` (50 tools, `wd_css_*`): WCAG contrast, Tailwind 50-950 scale, color harmonies, clamp(), modular type scale, Grid/Flex/Glassmorphism, SVG generators.
- `wd_perf_seo_a11y_tools.py` (50 tools, `wd_opt_*`): Meta/OG/JSON-LD, PWA manifest/SW, responsive `<picture>`, gzip/bundle budget, HTML/A11y/SEO static scorecard.
- `wd_devops_test_tools.py` (50 tools, `wd_ops_*`): Multi-stage Dockerfiles, Compose, Nginx, Caddy, Vercel/Netlify/Fly, GitHub Actions, Vitest, Playwright, Pytest, k6, PM2/systemd.

### 6.8. Web App Templates, Interactive JS, React/Next 15, Backend, Motion & Cloud (`servers/web_dev/wd2_*.py` - 300 tools)
- `wd2_app_templates_tools.py` (50 tools, `wd2_tpl_*`): 10 full-app scaffolds (E-commerce Shop, CRM Kanban, Admin CRUD, Portfolio, AI Chat, Docs, Auth, Expense Tracker, Booking, Blog) + 40 HTML UI blocks.
- `wd2_interactive_js_tools.py` (50 tools, `wd2_js_*`): 50 drop-in Vanilla JS/TS client logic modules (Store, Router, CRUD repo, SVG charts, Cart, CSV, WS/SSE, DnD, i18n).
- `wd2_react_next_patterns_tools.py` (50 tools, `wd2_rn_*`): React 19 / Next.js 15 patterns, Stripe/Resend/S3 routes, custom hooks & UI primitives.
- `wd2_backend_data_tools.py` (50 tools, `wd2_be_*`): SQLAlchemy/FastAPI/Express/Go/Hono/SQL/Redis/Celery/BullMQ/gRPC/GraphQL/Outbox patterns.
- `wd2_design_motion_tools.py` (50 tools, `wd2_ds_*`): Bento/Masonry/Split/Glass CSS layouts, micro-interactions, 20+ inline SVG icons & illustrations.
- `wd2_quality_deploy_tools.py` (50 tools, `wd2_qa_*`): Local web project audits (unused CSS, broken local links, meta coverage) + K8s/Helm/Terraform/Cloudflare/Render/CI configs.

### 6.9. Fullstack BE+FE Scaffolds, Widgets, Auth/Payments, DB/SQL, QA & Cloud (`servers/web_dev/wd3_*.py` - 300 tools)
- `wd3_fullstack_scaffolds_tools.py` (50 tools, `wd3_fs_*`): 5 Fullstack FastAPI+SQLite+FE scaffolds (Store, CRUD, Kanban, Blog, Booking) + 45 fullstack architecture blueprints.
- `wd3_fe_widgets_tools.py` (50 tools, `wd3_w_*`): 50 interactive FE widgets.
- `wd3_api_auth_payments_tools.py` (50 tools, `wd3_ap_*`): 50 Backend Auth/Payments/Orders/Rate-limit recipes.
- `wd3_db_sql_orm_tools.py` (50 tools, `wd3_db_*`): 50 SQL/ORM/Redis/Migration schemas & queries.
- `wd3_testing_perf_sec_tools.py` (50 tools, `wd3_ts_*`): 50 Testing, Perf, A11y & Security guides.
- `wd3_cloud_dx_tools.py` (50 tools, `wd3_dx_*`): 50 Cloud, Monorepo, Docker, K8s & DX configs.

---

## 7. Danh sach Tools hien co (`excel` - 25 tools)
File: `servers/excel/excel_tools.py`
`excel_create_workbook`, `excel_get_workbook_info`, `excel_add_sheet`, `excel_rename_sheet`, `excel_delete_sheet`, `excel_copy_sheet`, `excel_read_range`, `excel_read_sheet_as_records`, `excel_write_cell`, `excel_write_range`, `excel_append_rows`, `excel_insert_rows`, `excel_delete_rows`, `excel_insert_cols`, `excel_delete_cols`, `excel_find_and_replace`, `excel_search_cells`, `excel_set_formula`, `excel_style_header_row`, `excel_auto_fit_columns`, `excel_freeze_panes`, `excel_add_autofilter`, `excel_merge_or_unmerge_cells`, `excel_sort_sheet`, `excel_merge_workbooks`.

---

## 8. Danh sach Tools hien co (`data_analytics` - 25 tools)
File: `servers/data_analytics/analytics_tools.py` (ho tro `.csv`, `.xlsx`, `.json`)
`da_profile_dataset`, `da_describe_numeric`, `da_value_counts`, `da_missing_values_report`, `da_detect_duplicates`, `da_detect_outliers_iqr`, `da_detect_outliers_zscore`, `da_correlation_matrix`, `da_linear_regression`, `da_groupby_aggregate`, `da_pivot_table`, `da_filter_rows`, `da_sort_dataset`, `da_clean_missing_values`, `da_remove_duplicates`, `da_normalize_column`, `da_bin_numeric_column`, `da_moving_average`, `da_growth_rate_analysis`, `da_percentiles`, `da_ab_test_two_proportions`, `da_compare_two_groups_ttest`, `da_sample_dataset`, `da_generate_bar_chart_svg`, `da_export_markdown_report`.

---

## 9. Danh sach Tools hien co (`security_net` - 120 tools phong thu, Blue Team & kiem toan mang)
- `servers/security_net/security_tools.py` (20 tools): `sec_cidr_subnet_calc`, `sec_ip_classify`, `sec_reverse_dns`, `sec_check_email_auth_dns`, `sec_rdap_domain_info`, `sec_audit_tls_config`, `sec_audit_security_headers`, `sec_analyze_csp_header`, `sec_audit_cookies_security`, `sec_check_security_txt`, `sec_check_http_methods`, `sec_generate_sri_hash`, `sec_analyze_password_strength`, `sec_audit_jwt_security`, `sec_scan_local_secrets`, `sec_static_code_audit`, `sec_audit_env_permissions`, `sec_audit_requirements_pinning`, `sec_inspect_local_pem_cert`, `sec_local_windows_security_posture`.
- `servers/security_net/network_audit_tools.py` (25 tools): `sec_cidr_split_subnets`, `sec_cidr_overlap_check`, `sec_summarize_ip_range`, `sec_ip_to_binary_and_int`, `sec_mac_vendor_and_format`, `sec_dns_lookup_record`, `sec_check_dkim_dns`, `sec_check_caa_dns`, `sec_check_dnssec_hint`, `sec_check_hsts_header`, `sec_check_cors_policy`, `sec_check_x_powered_by_leak`, `sec_check_clickjacking_defense`, `sec_check_mixed_content_html`, `sec_check_sri_in_html`, `sec_check_tls_cert_san`, `sec_check_http_to_https_redirect`, `sec_check_cache_control_headers`, `sec_check_referrer_policy`, `sec_check_permissions_policy`, `sec_parse_http_raw_headers`, `sec_validate_ipv4_ipv6`, `sec_check_local_port_owner`, `sec_check_hosts_file`, `sec_compare_tls_endpoints`.
- `servers/security_net/crypto_appsec_tools.py` (25 tools): `sec_generate_strong_passphrase`, `sec_verify_file_checksum`, `sec_verify_hmac_signature`, `sec_constant_time_compare`, `sec_generate_csp_header`, `sec_generate_security_headers_nginx`, `sec_generate_security_headers_fastapi`, `sec_scan_sql_concat_patterns`, `sec_scan_hardcoded_ips`, `sec_scan_insecure_http_urls`, `sec_scan_weak_crypto_usage`, `sec_scan_debug_flags`, `sec_audit_dockerfile_security`, `sec_audit_package_json_security`, `sec_audit_cors_config_in_code`, `sec_sanitize_html_escape`, `sec_validate_safe_filename`, `sec_check_safe_redirect_url`, `sec_redact_pii_text`, `sec_check_json_depth_and_size`, `sec_audit_cookie_flags_in_code`, `sec_generate_security_txt`, `sec_check_xml_xxe_patterns`, `sec_check_yaml_safe_load`, `sec_owasp_top10_checklist`.
- `servers/security_net/forensics_siem_tools.py` (25 tools): `sec_parse_nginx_apache_logs`, `sec_detect_log_error_spikes`, `sec_extract_iocs_from_log`, `sec_defang_iocs`, `sec_refang_iocs`, `sec_analyze_auth_failures_log`, `sec_windows_failed_logons`, `sec_windows_defender_status`, `sec_windows_uac_status`, `sec_windows_smb_status`, `sec_windows_rdp_status`, `sec_windows_bitlocker_status`, `sec_windows_list_listening_public`, `sec_windows_check_authenticode`, `sec_check_file_magic_bytes`, `sec_calculate_file_entropy`, `sec_create_file_integrity_baseline`, `sec_verify_file_integrity_baseline`, `sec_generate_sigma_rule_template`, `sec_generate_firewall_rule_doc`, `sec_analyze_user_agents_log`, `sec_check_suspicious_extensions_dir`, `sec_check_double_extensions_dir`, `sec_summarize_security_audit_md`, `sec_cvss_v3_severity_helper`.
- `servers/security_net/blue_team_defense_tools.py` (25 tools): `sec_detect_sql_injection_in_log`, `sec_detect_xss_in_log`, `sec_detect_path_traversal_in_log`, `sec_detect_scanner_bots_in_log`, `sec_check_input_for_sqli_xss_patterns`, `sec_generate_waf_blocklist_ips`, `sec_generate_incident_response_playbook`, `sec_audit_sensitive_files_present`, `sec_check_hardcoded_jwt_secrets`, `sec_check_open_redirect_in_code`, `sec_check_ssrf_risk_in_code`, `sec_check_missing_rate_limit_routes`, `sec_generate_rate_limit_middleware_py`, `sec_generate_csrf_protection_guide`, `sec_check_tls_weak_ciphers_hint`, `sec_audit_nginx_config_file`, `sec_audit_docker_compose_security`, `sec_audit_github_actions_security`, `sec_check_subdomain_takeover_cname_hint`, `sec_generate_dns_spf_dmarc_records`, `sec_windows_check_auto_updates`, `sec_windows_check_listening_non_localhost`, `sec_generate_honeypot_canary_checklist`, `sec_calculate_risk_matrix`, `sec_blue_team_hardening_scorecard`.

---

## 10. Danh sach Tools hien co (`qa_testing` - 25 tools QA, Unit Test & STRIDE Threat Modeling)
File: `servers/qa_testing/qa_tools.py`
`qa_http_assert_status`, `qa_http_assert_json_schema`, `qa_http_assert_response_time`, `qa_http_assert_content_contains`, `qa_run_api_test_suite`, `qa_create_api_test_suite_template`, `qa_compare_api_responses`, `qa_test_pagination_api`, `qa_check_api_error_handling`, `qa_run_unittest_discover`, `qa_run_pytest`, `qa_generate_pytest_stub`, `qa_list_test_files`, `qa_check_docstrings_coverage`, `qa_check_long_functions`, `qa_validate_json_against_rules`, `qa_validate_csv_integrity`, `qa_generate_stride_threat_model`, `qa_generate_security_test_plan`, `qa_generate_pre_release_checklist`, `qa_check_rate_limit_headers`, `qa_test_input_validation_boundaries`, `qa_generate_bug_report_md`, `qa_analyze_test_log_summary`, `qa_diff_expected_vs_actual_json`.

---

## 11. Danh sach Tools hien co (`research`: 750, `database`: 25, `browser`: 475) & Lop Skills
- **`research` (750 tools - 21 modules)**: 12 modules x 25 tools + 9 modules x 50 tools (`ext_*`, `pro_*`, `ultra_*`, `crawl_extract_tools.py`, `crawl_data_pipeline_tools.py`, `crawl_pro_sources_tools.py`).
- **`database` (`servers/database/db_tools.py` - 25 tools)**: 9 PostgreSQL (`db_pg_*`), 9 MySQL (`db_mysql_*`), 7 SQLite & SQL utilities.
- **`browser` (475 tools - 12 modules)**: 5 modules x 25 tools + 7 modules x 50 tools (`ext_*`, `pro_*`, `ultra_ui_design_audit_tools.py`, `ultra_e2e_network_tools.py`, `ultra_pro_automation_tools.py`).
- **Lop Skills (`skills/` + `src/core/skill_loader.py`)**: 6 Skills san dung (`daily_briefing`, `windows_security_audit`, `excel_to_analytics_report`, `web_project_audit`, `research_and_summarize`, `pro_web_app_builder`) + 2 tool noi bo `list_skills`, `load_skill`.

---

## 12. Xac thuc & Cau hinh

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
- [x] Tach lop `skills/` + `src/core/skill_loader.py` de dinh nghia workflow nhieu buoc
- [ ] Namespace ten tool trong `MCPManager` (tranh trung ten khi gan nhieu MCP server)
- [ ] Hoan thien interface chung trong `src/llm/base.py` (ho tro doi qua lai Gemini / OpenAI / Claude)
- [x] Bo sung Web UI (`web.py` + `web/index.html` tren Starlette/Uvicorn) de chat, xem danh sach MCP tools va theo doi tool call trace truc quan

### Giai doan 3 - Mo rong them MCP Servers
- [x] **Telegram MCP** (17 tools: 8 Bot API + 9 User Account/Telethon)
- [x] **Discord MCP** (15 tools: 13 Bot API + 2 Webhook)
- [x] **Google Calendar / Docs / Tasks** (+15 tools vao `google_workspace`)
- [x] **PC / System MCP** (600 tools: Filesystem + System + Utils + Advanced + Windows Ops + File/Media + Extended + Pro + Ultra)
- [x] **Web Dev MCP** (1,000 tools: Code/Git/NPM + HTTP/Port + Debug/SEO/SSL + Extra Dev + Frontend/Backend + Fullstack Studio + App Templates + Fullstack BE+FE 1,000 tools)
- [x] **Excel MCP** (25 tools: tao/doc/ghi/cong thuc/dinh dang/loc/sap xep/gop workbook `.xlsx`)
- [x] **Data Analytics MCP** (25 tools: profile, thong ke mo ta, outliers IQR/Z-score, tuong quan, hoi quy, groupby, pivot, A/B test, t-test, bieu do SVG, bao cao Markdown)
- [x] **Security & Network Audit MCP** (120 tools phong thu: Network/DNS/TLS + Crypto/AppSec/OWASP SAST + Forensics/Log/SIEM + Blue Team Defense/WAF/IR)
- [x] **QA, Testing & STRIDE MCP** (25 tools: API contract/regression test suite, unittest/pytest, code quality, STRIDE threat model & Security QA checklists)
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
| 2026-12-07 | v0.8 | Them MCP server `web_dev` (11 tools code web/npm/git/API/port) va mo rong `pc` (+8 tools len 22 tools), tong he thong 112 tools tren 5 MCP server. |
| 2026-12-07 | v0.9 | Mo rong tiep `pc` (+8 tools len 30 tools) va `web_dev` (+14 tools len 25 tools) => rieng PC + Web Dev dat 55 tools, tong he thong 134 tools tren 5 MCP server. |
| 2026-12-07 | v1.0 | Mo rong `pc` len dung 50 tools (+20) va `web_dev` len dung 50 tools (+25) => rieng PC + Web Dev dat 100 tools, tong he thong 179 tools tren 5 MCP server. |
| 2026-12-07 | v1.1 | Mo rong `pc` len dung 100 tools (+50) va `web_dev` len dung 100 tools (+50) => rieng PC + Web Dev dat 200 tools, tong he thong 279 tools tren 5 MCP server. |
| 2026-12-07 | v1.2 | Them 2 MCP server moi: `excel` (25 tools) va `data_analytics` (25 tools), nang tong he thong len 329 tools tren 7 MCP server. |
| 2026-12-07 | v1.3 | Them MCP server `security_net` (20 tools kiem toan bao mat phong thu & mang), smart tool routing & thong ke token/luot, tong he thong 349 tools tren 8 MCP server. |
| 2026-12-07 | v1.4 | Mo rong `security_net` (+75 tools phong thu len 95 tools: Network Audit 25, Crypto/AppSec 25, Forensics/SIEM 25), tong he thong 424 tools tren 8 MCP server. |
| 2026-12-07 | v1.5 | Them MCP server `qa_testing` (25 tools QA, API Regression Test, Unit Test & STRIDE Threat Modeling), tong he thong 449 tools tren 9 MCP server. |
| 2026-12-07 | v1.6 | Bo sung 25 tools phong thu Blue Team / chong tan cong vao `security_net` (len 120 tools), tong he thong 474 tools tren 9 MCP server. |
| 2026-12-07 | v1.7 | Them 3 MCP server moi: `research` (25), `database` (25), `browser`/Playwright (25) va lop `skills/` + `skill_loader.py` (5 skills), tong he thong 549 MCP tools tren 12 MCP server. |
| 2026-12-07 | v1.8 | Mo rong `research` (+75 tools len 100 tools) va `browser` (+25 tools len 50 tools), nang tong he thong len 649 MCP tools tren 12 MCP server. |
| 2026-12-07 | v1.9 | Mo rong tiep `research` (+100 tools len 200 tools) va `browser` (+25 tools len 75 tools), nang tong he thong len 774 MCP tools tren 12 MCP server. |
| 2026-12-07 | v2.0 | Mo rong tiep `research` (+100 tools len 300 tools) va `browser` (+50 tools len 125 tools), nang tong he thong len 924 MCP tools tren 12 MCP server. |
| 2026-12-07 | v2.1 | Mo rong dong loat `research` (+100 tools len 400), `browser` (+100 tools len 225), va `pc` (+100 tools len 200), nang tong he thong len 1,224 MCP tools tren 12 MCP server. |
| 2026-12-07 | v2.2 | Mo rong tiep `pc` (+200 tools len 400), `research` (+100 tools len 500), va `browser` (+100 tools len 325) voi 0 trung lap ten tool, nang tong he thong len 1,624 MCP tools tren 12 MCP server. |
| 2026-12-08 | v2.3 | Mo rong `web_dev` (+300 tools len 400), `pc` (+200 tools len 600), va `browser` (+100 tools len 425) voi 0 trung lap ten tool, nang tong he thong len 2,224 MCP tools tren 12 MCP server. |
| 2026-12-08 | v2.4 | Mo rong `web_dev` (+300 tools len 700), `research` (+100 tools len 600), va `browser` (+50 tools len 475) + bo 10 Web App Templates & Mo nhanh tren UI, nang tong he thong len 2,674 MCP tools tren 12 MCP server + 6 Skills. |
| 2026-12-08 | v2.5 | Mo rong `web_dev` (+300 tools len 1,000) va `research` (+100 tools crawl/extract/pipeline len 700) + Dynamic Tool Discovery (`search_mcp_tools`) & Auto-crawl, nang tong he thong len 3,074 MCP tools tren 12 MCP server + 6 Skills. |
| 2026-12-08 | v2.6 | Mo rong `web_dev` (+200 tools len 1,200), `research` (+50 tools crawl len 750), va `pc` (+100 tools PowerShell & Automation len 700) + 1-Click Fullstack Launcher tren UI, nang tong he thong len 3,424 MCP tools tren 12 MCP server + 6 Skills. |
| 2026-12-08 | v2.7 | Mo rong `web_dev` (+300 tools Auth/Orders/Charts/CRUD/Integrations/Ops len 1,500), `pc` (+50 tools PowerShell/.env/Automation len 750), va `research` (+50 tools Deep Crawl/Extract len 800) + sua loi dat hang `shoe_fullstack` + trinh cau hinh `.env` / API Key tren Web UI, nang tong he thong len 3,824 MCP tools tren 12 MCP server + 6 Skills. |
| 2026-12-08 | v2.8 | Mo rong `web_dev` (+300 tools React/Next.js/TSX UI, Hooks, Scaffolds, Charts, Forms, Testing len 1,800), `research` (+100 tools Multi-Engine Search & Crawl Pipelines len 900), `pc` (+100 tools Windows/Dev Automation len 850), va `data_analytics` (+100 tools Stats/ML & BI/SQL/ETL len 125), nang tong he thong len 4,424 MCP tools tren 12 MCP server + 6 Skills. |
| 2026-12-08 | v2.9 | Them MCP Server thu 13 `embedded` (500 tools PlatformIO/Firmware/AIoT/Edge AI/Robotics/Home Assistant/AI TTS cho ESP32, ESP32-S3, LVGL, TFT tron cam ung, ESP32-CAM, ESP-WHO, STM32/STM32H743VIT6, Luckfox Pico Zero, Orange Pi/Orange Pi 6), nang tong he thong len 4,924 MCP tools tren 13 MCP server + 6 Skills. |
| 2026-12-08 | v3.0 | Mo rong `embedded` (+200 tools len 700: RTOS/FreeRTOS/Zephyr, ESP-IDF v5, Embedded Linux/Buildroot/Yocto/DTS, LVGL Pro, NPU/TOPS/RKNN/ONNX, Whisper/Piper/Kokoro TTS, Edge LLM/RKLLM & VLM), nang tong he thong vuot moc **5,124 MCP tools** tren 13 MCP server + 6 Skills. |
| 2026-12-08 | v3.1 | Them MCP Server thu 14 `llm_vlm` (500 tools chuyen sau LLM, VLM, Computer Vision/OpenCV, YOLO/SAM2/OCR/Tracking, Audio/VAD/STT, TTS/Speaker/Full-Duplex Talk, Video/FFmpeg, Realtime Stream/WebRTC/RTSP, Multimodal RAG & GPU Serving), nang tong he thong len **5,624 MCP tools** tren 14 MCP server + 6 Skills. |
| 2026-12-08 | v3.2 | Nang cap Smart Multi-Domain Tool Routing + JS Syntax Verifier + tu dong luu web vao `output_web_product/` va mo rong `web_dev` (+200 len 2,000), `research` (+50 len 950), `pc` (+50 len 900), `data_analytics` (+50 len 175), nang tong he thong len **5,974 MCP tools** tren 14 MCP server + 6 Skills. |
| 2026-12-08 | v3.3 | Mo rong `security_net` (+200 tools phong thu Blue Team / AppSec / SAST / Passive OWASP Header & TLS Audit / Hardening Patches / SIEM & STRIDE len 320), nang tong he thong vuot moc **6,174 MCP tools** tren 14 MCP server + 6 Skills. |
| 2026-12-08 | v3.4 | Mo rong `web_dev` (+200 len 2,200: Enterprise SaaS, PWA/OSM/OSRM Maps, Backend Queues, Core Web Vitals/WCAG 2.2), `security_net` (+200 phong thu len 520: CloudSec/IAM/K8s, PKI/Crypto, OWASP API Defense, DFIR/Threat Hunt), `pc` (+100 len 1,000), va `browser` (+50 E2E/A11y/Perf QA len 525), nang tong he thong len **6,724 MCP tools** tren 14 MCP server + 6 Skills. |

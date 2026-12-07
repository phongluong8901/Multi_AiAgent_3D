# --- MCP - Model Context Protocol

Nhóm chức năngVí dụ tiêu biểuDùng để làm gì?Hệ thống & PCFilesystem, Desktop Commander, Windows-MCPĐọc/ghi file, chạy lệnh terminal, điều khiển chuột/phím và app trên máy tính.Web & Trình duyệtPlaywright, Chrome DevTools, Fetch, Tavily/Brave SearchTự mở trình duyệt bấm nút, cào dữ liệu web, tìm kiếm thông tin thời gian thực.Database & Bộ nhớPostgreSQL, MySQL, SQLite, Qdrant, MemoryCho AI trực tiếp truy vấn SQL, lưu trữ trí nhớ dài hạn (Knowledge Graph / Vector DB).Dev & Hạ tầngGit, GitHub, Docker, Kubernetes, SentryQuản lý repo, tạo PR, kiểm tra log lỗi, bật/tắt container Docker.Công việc & Nhắn tinGoogle Workspace, Notion, Slack, Telegram, Discord, ZaloĐọc/gửi tin nhắn, quản lý email, cập nhật bảng tính, ghi chú tài liệu.

# ---
mcp-agent-hub/
├── .env                          # API Key & tên model
├── mcp_servers.json              # Khai báo các MCP server (plug-and-play)
├── requirements.txt
├── main.py                       # Chạy CLI (sau này thêm api.py với FastAPI)
├── src/
│   ├── core/
│   │   ├── mcp_manager.py        # Kết nối nhiều MCP server cùng lúc & gom tools
│   │   └── agent.py              # Vòng lặp điều phối LLM <-> MCP Tools
│   └── llm/
│       ├── base.py               # Interface chung cho mọi LLM
│       └── gemini.py             # Triển khai Gemini (google-genai SDK)
└── servers/
    └── google_workspace/         # Local MCP Server riêng cho Google
        ├── credentials.json      # File tải từ Google Cloud Console
        ├── auth.py               # Xử lý OAuth2 dùng chung
        ├── drive_tools.py        # Tools cho Drive
        ├── sheets_tools.py       # Tools cho Sheets
        ├── gmail_tools.py        # Tools cho Gmail
        └── server.py             # Gom tất cả tools thành 1 FastMCP server


- google
(gmail, driver, sheet)

- telegram

- discord

- zalo

- pc

# --- install run
# Tạo môi trường ảo
python -m venv .venv

# Kích hoạt (PowerShell)
.\.venv\Scripts\Activate.ps1

# Hoặc nếu dùng CMD:
# .venv\Scripts\activate.bat

- 
pip install -r requirements.txt
python servers/google_workspace/server.py --auth

- 
python main.py

- 
Chạy xác thực Google để tạo token.json:
powershell
.\.venv\Scripts\python.exe servers/google_workspace/server.py --auth
Chạy chương trình chính:
powershell
.\.venv\Scripts\python.exe main.py

- 
.\.venv\Scripts\python.exe web.py
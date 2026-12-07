import sys
from mcp.server.mcpserver import MCPServer
from auth import get_creds
from drive_tools import register_drive_tools
from sheets_tools import register_sheets_tools
from gmail_tools import register_gmail_tools
from calendar_tools import register_calendar_tools
from docs_tools import register_docs_tools
from tasks_tools import register_tasks_tools

mcp = MCPServer("google-workspace")
register_drive_tools(mcp)
register_sheets_tools(mcp)
register_gmail_tools(mcp)
register_calendar_tools(mcp)
register_docs_tools(mcp)
register_tasks_tools(mcp)

if __name__ == "__main__":
    if "--auth" in sys.argv:
        get_creds(force_reauth=True)
        print("Xac thuc thanh cong! Da luu token.json.")
    else:
        mcp.run(transport="stdio")
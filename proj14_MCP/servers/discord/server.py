from mcp.server.mcpserver import MCPServer
from bot_tools import register_bot_tools
from webhook_tools import register_webhook_tools

mcp = MCPServer("discord")
register_bot_tools(mcp)
register_webhook_tools(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")

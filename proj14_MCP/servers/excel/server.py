from mcp.server.mcpserver import MCPServer
from excel_tools import register_excel_tools

mcp = MCPServer("excel")
register_excel_tools(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")

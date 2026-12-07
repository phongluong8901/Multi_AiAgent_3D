from mcp.server.mcpserver import MCPServer
from filesystem_tools import register_filesystem_tools
from system_tools import register_system_tools

mcp = MCPServer("pc")
register_filesystem_tools(mcp)
register_system_tools(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")

from mcp.server.mcpserver import MCPServer
from analytics_tools import register_analytics_tools

mcp = MCPServer("data-analytics")
register_analytics_tools(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")

from mcp.server.mcpserver import MCPServer
from db_tools import register_database_tools

mcp = MCPServer("database")
register_database_tools(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")

from mcp.server.mcpserver import MCPServer
from qa_tools import register_qa_tools

mcp = MCPServer("qa-testing")
register_qa_tools(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")

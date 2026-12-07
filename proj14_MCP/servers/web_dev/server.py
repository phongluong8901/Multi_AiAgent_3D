from mcp.server.mcpserver import MCPServer
from code_tools import register_code_tools
from http_tools import register_http_tools
from dev_utils_tools import register_dev_utils_tools
from extra_dev_tools import register_extra_dev_tools
from frontend_tools import register_frontend_tools
from backend_devops_tools import register_backend_devops_tools

mcp = MCPServer("web-dev")
register_code_tools(mcp)
register_http_tools(mcp)
register_dev_utils_tools(mcp)
register_extra_dev_tools(mcp)
register_frontend_tools(mcp)
register_backend_devops_tools(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")

"""MCP Ubuntu dùng chung cho Linux và Windows có WSL."""
from mcp.server.mcpserver import MCPServer
from ubuntu_commands import register_ubuntu_commands
from ubuntu_filters import register_ubuntu_filters
from ubuntu_lookup import register_ubuntu_lookup
from ubuntu_metrics import register_ubuntu_metrics
from ubuntu_settings import register_ubuntu_settings
from ubuntu_sysctl import register_ubuntu_sysctl

mcp = MCPServer("linux_ubuntu")
register_ubuntu_commands(mcp)
register_ubuntu_filters(mcp)
register_ubuntu_lookup(mcp)
register_ubuntu_metrics(mcp)
register_ubuntu_settings(mcp)
register_ubuntu_sysctl(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")


from mcp.server.mcpserver import MCPServer
from security_tools import register_security_tools
from network_audit_tools import register_network_audit_tools
from crypto_appsec_tools import register_crypto_appsec_tools
from forensics_siem_tools import register_forensics_siem_tools
from blue_team_defense_tools import register_blue_team_tools

mcp = MCPServer("security-net")
register_security_tools(mcp)
register_network_audit_tools(mcp)
register_crypto_appsec_tools(mcp)
register_forensics_siem_tools(mcp)
register_blue_team_tools(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")

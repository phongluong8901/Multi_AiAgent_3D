from contextlib import asynccontextmanager

from mcp.server.mcpserver import MCPServer
from dom_contract_tools import register_dom_contract_tools
from browser_tools import STATE, register_browser_tools
from advanced_browser_tools import register_advanced_browser_tools
from pro_browser_tools import register_pro_browser_tools
from dom_audit_browser_tools import register_dom_audit_browser_tools
from automation_qa_browser_tools import register_automation_qa_browser_tools
from ext_dom_inspect_tools import register_ext_dom_inspect_tools
from ext_interact_qa_tools import register_ext_interact_qa_tools
from pro_dom_scrape_tools import register_pro_dom_scrape_tools
from pro_e2e_perf_tools import register_pro_e2e_perf_tools
from ultra_ui_design_audit_tools import register_ultra_ui_design_audit_tools
from ultra_e2e_network_tools import register_ultra_e2e_network_tools
from ultra_pro_automation_tools import register_ultra_pro_automation_tools
from browser_v5_qa_automation_tools import register_browser_v5_qa_automation_tools


@asynccontextmanager
async def browser_lifespan(_server):
    # Đóng Playwright trước khi vòng lặp asyncio của phiên MCP dừng.
    try:
        yield {}
    finally:
        await STATE.close()


mcp = MCPServer("browser", lifespan=browser_lifespan)
register_browser_tools(mcp)
register_advanced_browser_tools(mcp)
register_pro_browser_tools(mcp)
register_dom_audit_browser_tools(mcp)
register_automation_qa_browser_tools(mcp)
register_ext_dom_inspect_tools(mcp)
register_ext_interact_qa_tools(mcp)
register_pro_dom_scrape_tools(mcp)
register_pro_e2e_perf_tools(mcp)
register_ultra_ui_design_audit_tools(mcp)
register_ultra_e2e_network_tools(mcp)
register_ultra_pro_automation_tools(mcp)
register_browser_v5_qa_automation_tools(mcp)

register_dom_contract_tools(mcp)

if __name__ == "__main__":
    mcp.run(transport="stdio")

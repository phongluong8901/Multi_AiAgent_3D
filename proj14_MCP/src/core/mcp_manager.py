import json
from contextlib import AsyncExitStack
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


class MCPManager:
    def __init__(self, config_path: str = "mcp_servers.json"):
        self.config_path = config_path
        self.exit_stack = AsyncExitStack()
        self.sessions: dict[str, ClientSession] = {}
        self.tool_to_server: dict[str, str] = {}
        self.tools_schema: list[dict] = []

    async def connect_all(self):
        with open(self.config_path, "r", encoding="utf-8") as f:
            config = json.load(f)

        for name, cfg in config.get("servers", {}).items():
            if not cfg.get("enabled", True):
                continue
            params = StdioServerParameters(
                command=cfg["command"],
                args=cfg.get("args", []),
                env=cfg.get("env"),
            )
            read, write = await self.exit_stack.enter_async_context(stdio_client(params))
            session = await self.exit_stack.enter_async_context(ClientSession(read, write))
            await session.initialize()
            self.sessions[name] = session

            # Gom toan bo tools tu server nay
            response = await session.list_tools()
            for tool in response.tools:
                self.tool_to_server[tool.name] = name
                self.tools_schema.append({
                    "name": tool.name,
                    "description": tool.description or "",
                    "parameters": tool.input_schema,
                })

    async def call_tool(self, tool_name: str, arguments: dict) -> str:
        server_name = self.tool_to_server.get(tool_name)
        if not server_name:
            return f"Loi: Khong tim thay tool {tool_name}"
        result = await self.sessions[server_name].call_tool(tool_name, arguments)
        return "\n".join(c.text for c in result.content if hasattr(c, "text"))

    async def close(self):
        await self.exit_stack.aclose()
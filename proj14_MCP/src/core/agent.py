import asyncio
from typing import Any
from google.genai import types
from src.core.mcp_manager import MCPManager
from src.llm.gemini import GeminiProvider


class MCPAgent:
    def __init__(self, llm: GeminiProvider, mcp_manager: MCPManager):
        self.llm = llm
        self.mcp = mcp_manager
        self.history: list[types.Content] = []
        self.gemini_tools = self.llm.build_tools(self.mcp.tools_schema)

    def reset(self):
        self.history.clear()

    async def chat_with_trace(self, user_input: str, max_steps: int = 8) -> dict[str, Any]:
        self.history.append(types.Content(role="user", parts=[types.Part.from_text(text=user_input)]))
        tool_trace: list[dict[str, Any]] = []

        for _ in range(max_steps):
            response = await asyncio.to_thread(self.llm.generate, self.history, self.gemini_tools)
            if not response.candidates or not response.candidates[0].content:
                return {"reply": response.text or "", "tool_calls": tool_trace}
            model_content = response.candidates[0].content
            self.history.append(model_content)

            parts = model_content.parts or []
            function_calls = [p.function_call for p in parts if p.function_call]
            if not function_calls:
                return {"reply": response.text or "", "tool_calls": tool_trace}

            tool_parts = []
            for fc in function_calls:
                args = dict(fc.args or {})
                server_name = self.mcp.tool_to_server.get(fc.name, "unknown")
                print(f"  [Tool] Goi {fc.name}({args})")
                try:
                    result_text = await self.mcp.call_tool(fc.name, args)
                    status = "ok"
                except Exception as exc:
                    result_text = f"Loi khi goi tool {fc.name}: {exc}"
                    status = "error"

                tool_trace.append({
                    "server": server_name,
                    "name": fc.name,
                    "args": args,
                    "status": status,
                    "result": result_text[:4000],
                })
                tool_parts.append(
                    types.Part.from_function_response(
                        name=fc.name,
                        response={"result": result_text},
                    )
                )
            self.history.append(types.Content(role="user", parts=tool_parts))

        return {"reply": "Da dat gioi han so buoc goi tool.", "tool_calls": tool_trace}

    async def chat(self, user_input: str, max_steps: int = 8) -> str:
        result = await self.chat_with_trace(user_input, max_steps=max_steps)
        return result["reply"]

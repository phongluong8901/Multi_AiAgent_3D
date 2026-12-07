from google.genai import types
from src.core.mcp_manager import MCPManager
from src.llm.gemini import GeminiProvider


class MCPAgent:
    def __init__(self, llm: GeminiProvider, mcp_manager: MCPManager):
        self.llm = llm
        self.mcp = mcp_manager
        self.history: list[types.Content] = []
        self.gemini_tools = self.llm.build_tools(self.mcp.tools_schema)

    async def chat(self, user_input: str, max_steps: int = 8) -> str:
        self.history.append(types.Content(role="user", parts=[types.Part.from_text(text=user_input)]))

        for _ in range(max_steps):
            response = self.llm.generate(self.history, self.gemini_tools)
            if not response.candidates or not response.candidates[0].content:
                return response.text or ""
            model_content = response.candidates[0].content
            self.history.append(model_content)

            parts = model_content.parts or []
            function_calls = [p.function_call for p in parts if p.function_call]
            if not function_calls:
                return response.text or ""

            # Thuc thi cac tool ma Gemini yeu cau
            tool_parts = []
            for fc in function_calls:
                args = dict(fc.args or {})
                print(f"  [Tool] Goi {fc.name}({args})")
                result_text = await self.mcp.call_tool(fc.name, args)
                tool_parts.append(
                    types.Part.from_function_response(
                        name=fc.name,
                        response={"result": result_text},
                    )
                )
            self.history.append(types.Content(role="user", parts=tool_parts))

        return "Da dat gioi han so buoc goi tool."
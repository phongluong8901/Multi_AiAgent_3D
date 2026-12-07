import os
from google import genai
from google.genai import types


class GeminiProvider:
    def __init__(self):
        self.client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
        self.model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")

    def build_tools(self, mcp_tools: list[dict]) -> list[types.Tool]:
        declarations = [
            types.FunctionDeclaration(
                name=t["name"],
                description=t["description"],
                parameters_json_schema=t["parameters"],
            )
            for t in mcp_tools
        ]
        return [types.Tool(function_declarations=declarations)] if declarations else []

    def generate(self, contents: list, tools: list[types.Tool], extra_instruction: str = ""):
        base_inst = "Ban la tro ly AI dieu phoi cac cong cu qua MCP. Hay tra loi ngan gon, chinh xac, khong dung emoji."
        full_inst = f"{base_inst}\n\n{extra_instruction}" if extra_instruction else base_inst
        return self.client.models.generate_content(
            model=self.model,
            contents=contents,
            config=types.GenerateContentConfig(
                tools=tools,
                temperature=0.2,
                system_instruction=full_inst,
            ),
        )
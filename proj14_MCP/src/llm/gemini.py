import os
import time
from google import genai
from google.genai import types

FALLBACK_MODELS = [
    "gemini-2.5-flash",
    "gemini-3.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-3.5-flash-lite",
]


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

    def generate(self, contents: list, tools: list[types.Tool], extra_instruction: str = "", model_override: str | None = None):
        base_inst = (
            "Ban la tro ly AI thong minh dieu phoi hon 2,600 cong cu qua MCP. Tra loi ngan gon, chinh xac, khong dung emoji. "
            "QUY TAC 1 (DYNAMIC TOOL DISCOVERY): Moi luot chi nap mot nhom nho tool de tiet kiem token. "
            "Neu ban can bat ky cong cu nao chua thay trong danh sach (VD: crawl/scrape web, tao template ecommerce/kanban/crm, "
            "xuat Excel, kiem toan WCAG/Lighthouse, truy van DB...), HAY GOI NGAY `search_mcp_tools(query)` de tu tim va mo khoa tool do! "
            "QUY TAC 2 (XAY DUNG MOI LOAI APP): Ban co the tao BAT KY loai Web App nao bang cach dung `web_create_or_overwrite_file` "
            "tu viet day du HTML/CSS/JS co tuong tac thuc te, hoac dung template lam nen roi sua doi toan bo noi dung/du lieu/logic "
            "cho dung nganh nghe nguoi dung yeu cau (khong de nguyen du lieu mau). "
            "QUY TAC 3 (TRUNG THUC): Khong bao gio bao cao da tao file hoac da kiem tra neu chua goi tool thanh cong."
        )
        full_inst = f"{base_inst}\n\n{extra_instruction}" if extra_instruction else base_inst
        primary = (model_override or "").strip() or self.model
        candidates = list(dict.fromkeys([primary] + FALLBACK_MODELS))
        last_exc: Exception | None = None

        for idx, model_name in enumerate(candidates):
            for attempt in range(2):
                try:
                    return self.client.models.generate_content(
                        model=model_name,
                        contents=contents,
                        config=types.GenerateContentConfig(
                            tools=tools,
                            temperature=0.2,
                            system_instruction=full_inst,
                        ),
                    )
                except Exception as exc:
                    last_exc = exc
                    err_s = str(exc)
                    is_transient = any(code in err_s for code in ("503", "UNAVAILABLE", "500", "504", "DEADLINE_EXCEEDED"))
                    if not is_transient:
                        raise
                    if attempt == 0:
                        time.sleep(1.2)
                        continue
                    if idx + 1 < len(candidates):
                        print(f"[WARN] Model {model_name} tam qua tai (503), tu dong chuyen sang {candidates[idx + 1]}...")
                    break
        raise last_exc if last_exc else RuntimeError("Gemini generate failed")
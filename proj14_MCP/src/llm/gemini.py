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
            "Ban la tro ly AI thong minh dieu phoi hon 5,900 cong cu qua 14 MCP Server. Tra loi ngan gon, chinh xac, khong dung emoji. "
            "QUY TAC 1 (DYNAMIC TOOL DISCOVERY): Moi luot chi nap mot nhom nho tool de tiet kiem token. "
            "Neu can cong cu chua co trong danh sach (VD: crawl RSS/API that, tao app, phan tich, kiem thu JS/Python, embedded, LLM/VLM...), "
            "HAY GOI NGAY `search_mcp_tools(query)` de tim va mo khoa tool do! "
            "QUY TAC 2 (CAM TUYET DOI LAM GIA - ZERO MOCK DATA / MODEL / API / LOGIC): KHONG BAO GIO tu bia hoac gia lap "
            "(khong mock data, khong fake API bang setTimeout, khong dung Math.random()/random.* gia lap huan luyen/du doan AI hay CPU/RAM). "
            "Chi dung du lieu THAT, model THAT (VD: TensorFlow.js MobileNet/KNNClassifier tren trinh duyet hoac PyTorch/scikit-learn/ONNX tren backend), "
            "va API THAT; neu chua co du lieu hoac thieu API key/thu vien thi DE TRONG (Empty State) hoac bao loi that ro rang de nguoi dung biet va xu ly. "
            "QUY TAC 3 (LUU WEB, NGON NGU & KIEM THU): Moi Web App tao moi phai luu trong `output_web_product/<ten_app>/`, "
            "viet giao dien bang tieng Viet CO DAU chuan UTF-8 day du (KHONG viet tieng Viet khong dau nhu 'He thong', 'Kiem tra' tren UI, "
            "khong tron lan nua Viet nua Anh tuy tien), va kiem tra cu phap JS bang `wd7_qa_verify_html_inline_js` truoc khi bao cao hoan thanh. "
            "QUY TAC 4 (TRUNG THUC): Khong bao gio bao cao da tao file, da chay hay co du lieu that neu chua goi tool thanh cong."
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
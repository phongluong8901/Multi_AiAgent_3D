import asyncio
import re
import time
import unicodedata
from typing import Any
from google.genai import types
from src.core.mcp_manager import MCPManager
from src.core.skill_loader import SkillLoader
from src.llm.gemini import GeminiProvider

SERVER_KEYWORDS: dict[str, set[str]] = {
    "google_workspace": {
        "google", "gmail", "mail", "email", "thu", "hop thu", "draft", "inbox",
        "drive", "sheet", "sheets", "spreadsheet", "calendar", "lich", "hop",
        "docs", "doc", "tai lieu", "tasks", "task", "cong viec",
    },
    "telegram": {"telegram", "tg", "botfather", "telethon", "tin nhan telegram"},
    "discord": {"discord", "webhook", "guild", "kenh discord", "embed"},
    "excel": {
        "excel", "xlsx", "workbook", "sheet", "bang tinh", "cong thuc", "sum",
        "autofilter", "freeze", "cot", "dong", "header",
    },
    "data_analytics": {
        "phan tich", "thong ke", "du lieu", "data", "csv", "dataset", "outlier",
        "ngoai lai", "iqr", "zscore", "tuong quan", "correlation", "hoi quy",
        "regression", "groupby", "nhom", "pivot", "bieu do", "chart", "svg",
        "ab test", "ttest", "tang truong", "growth", "moving average", "bao cao",
        "doanh thu", "chi phi", "lam sach", "trung lap", "missing",
    },
    "pc": {
        "pc", "may tinh", "windows", "cpu", "ram", "o dia", "disk", "gpu",
        "process", "tien trinh", "pid", "kill", "powershell", "clipboard",
        "screenshot", "chup man hinh", "man hinh", "wifi", "ip", "ping",
        "file", "thu muc", "folder", "zip", "tar", "pdf", "word", "docx",
        "anh", "image", "resize", "crop", "hash", "thong bao", "uptime", "pin",
        "service", "startup", "recycle", "temp", "mo app", "khoa man hinh",
    },
    "web_dev": {
        "web", "code", "html", "css", "js", "ts", "tsx", "react", "next",
        "tailwind", "npm", "node", "package", "git", "commit", "diff", "grep",
        "api", "http", "url", "endpoint", "cors", "curl", "port", "cong",
        "seo", "meta", "ssl", "dns", "jwt", "hmac", "base64", "uuid", "regex",
        "json", "docker", "dockerfile", "sqlite", "sql", "openapi", "sitemap",
        "robots", "favicon", "manifest", "slug", "latency", "link chet",
        "scaffold", "prototype", "python", "pytest", "landing", "dashboard",
        "wcag", "contrast", "lighthouse", "scorecard", "design", "tokens",
        "giao dien", "tao web", "web app", "ung dung", "component",
        "ban hang", "cua hang", "shop", "store", "ecommerce", "san pham",
        "gio hang", "kanban", "crm", "portfolio", "blog",
    },
    "security_net": {
        "bao mat", "security", "network", "mang", "cidr", "subnet", "ip",
        "rdap", "whois", "spf", "dmarc", "tls", "ssl", "header", "owasp",
        "csp", "cookie", "httponly", "samesite", "sri", "password", "mat khau",
        "entropy", "jwt", "secret", "lo key", "sast", "audit", "kiem thu",
        "firewall", "defender", "pem", "cert", "security.txt",
    },
    "qa_testing": {
        "qa", "test", "kiem thu", "unittest", "pytest", "regression", "contract",
        "stride", "threat model", "mo hinh de doa", "checklist", "pre-release",
        "bug report", "docstring", "assert", "sla", "pagination", "rate limit",
    },
    "research": {
        "search", "tim kiem", "tra cuu", "duckduckgo", "wikipedia", "wiki",
        "arxiv", "bai bao", "hackernews", "tin tuc", "news", "rss", "vnexpress",
        "github", "pypi", "npm", "thoi tiet", "weather", "ty gia", "ngoai te",
        "crypto", "bitcoin", "quoc gia", "nghi le", "cve", "stackoverflow",
        "tu dien", "mui gio", "nghien cuu", "research",
    },
    "database": {
        "database", "db", "postgres", "postgresql", "pg", "mysql", "mariadb",
        "sql", "select", "explain", "bang", "table", "schema", "index", "sqlite",
        "backup", "truy van", "co so du lieu",
    },
    "browser": {
        "browser", "trinh duyet", "playwright", "chromium", "mo trang", "goto",
        "click", "bam nut", "dien form", "fill", "scroll", "chup trang web",
        "console log", "network request", "dom", "viewport", "xuat pdf web",
        "cao du lieu", "scrape", "crawl", "crawl data", "lay du lieu web",
    },
    "embedded": {
        "embedded", "nhung", "platformio", "pio", "firmware", "arduino", "espidf",
        "esp32", "esp32s3", "esp32-s3", "esp32cam", "esp32-cam", "esp-who", "esp32-who",
        "lvgl", "tft", "gc9a01", "cst816s", "st7789", "ili9341", "oled", "lcd", "cam ung",
        "luckfox", "pico zero", "rv1106", "rv1103", "rknn", "orange pi", "orangepi",
        "stm32", "stm32h743", "stm32h743vit6", "hal", "fdcan", "dma", "freertos",
        "led", "ws2812", "mic", "inmp441", "speaker", "loa", "max98357", "i2s",
        "motor", "dong co", "servo", "stepper", "bldc", "pid", "robot", "robotic",
        "mqtt", "ble", "lora", "sx1278", "sx1262", "esp-now", "uart", "spi", "i2c",
        "rs485", "modbus", "can", "ethernet", "lan", "w5500", "camera", "ov2640",
        "home assistant", "esphome", "iot", "aiot", "ai edge", "tts", "voice", "giong noi",
        "rtos", "zephyr", "linux", "buildroot", "yocto", "devicetree", "dts",
        "tops", "npu", "onnx", "rkllm", "whisper", "piper", "kokoro", "llm", "vlm",
    },
    "llm_vlm": {
        "llm", "vlm", "multimodal", "vision", "computer vision", "cv", "opencv", "cv2",
        "yolo", "yolov8", "yolov11", "sam2", "mediapipe", "ocr", "paddleocr", "tracking",
        "bytetrack", "face", "nhan dien", "phat hien", "audio", "am thanh", "speaker",
        "loa", "mic", "talk", "voice", "giong noi", "stt", "tts", "whisper", "piper",
        "kokoro", "edge-tts", "vad", "diarization", "video", "ffmpeg", "rtsp", "webrtc",
        "mjpeg", "stream", "realtime", "rag", "embedding", "faiss", "qdrant", "vllm",
        "sglang", "ollama", "qwen", "llava", "gpu", "vram", "quantize", "gguf",
    },
    "computer_vision": {
        "computer vision", "computervision", "thi giac may tinh", "cv", "cv2", "opencv",
        "yolo", "yolov8", "yolov11", "ultralytics", "rtdetr", "sam2", "groundingdino",
        "detection", "phat hien vat the", "segmentation", "phan doan", "pose", "keypoint",
        "obb", "classification", "phan loai anh", "train", "huan luyen", "test", "eval",
        "danh gia", "map", "iou", "giou", "nms", "bbox", "bounding box", "coco", "voc",
        "labelme", "albumentations", "augment", "tang cuong anh", "timm", "convnext",
        "efficientnet", "resnet", "vit", "gradcam", "confusion matrix", "pipeline",
        "letterbox", "clahe", "canny", "contour", "homography", "calibrate", "undistort",
        "optical flow", "mog2", "tracking", "bytetrack", "rtsp", "mjpeg", "deepstream",
        "triton", "tensorrt", "onnx", "openvino", "anpr", "bien so", "ppe", "pcb",
        "defect", "aruco", "stereo", "depth", "sahi", "fiftyone", "mlflow",
        "pytorch", "torch", "torchvision", "tensorflow", "tf", "tflite", "tfjs",
        "keras", "kerascv", "transform", "transforms", "kornia", "amp", "ddp",
    },
}


def _normalize_vi(text: str) -> str:
    s = text.replace("đ", "d").replace("Đ", "D")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
    return s.lower()


class MCPAgent:
    def __init__(self, llm: GeminiProvider, mcp_manager: MCPManager, skills_dir: str = "skills"):
        self.llm = llm
        self.mcp = mcp_manager
        self.skill_loader = SkillLoader(skills_dir)
        self.history: list[types.Content] = []
        self.gemini_tools = self.llm.build_tools(self.mcp.tools_schema)
        self._tool_by_name: dict[str, dict] = {t["name"]: t for t in self.mcp.tools_schema}
        self.unlocked_tool_names: set[str] = set()
        self._local_skill_tools: list[dict] = [
            {
                "name": "search_mcp_tools",
                "description": (
                    "Tim kiem va TU DONG MO KHOA (unlock) them cong cu tu kho 2,600+ MCP tools "
                    "khi chua thay tool phu hop trong danh sach hien tai (VD: query='ecommerce', 'crawl', 'excel', 'wcag', 'docker')."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "Tu khoa mo ta cong viec hoac ten tool can tim."},
                        "server": {"type": "string", "description": "Tuy chon ten MCP server de thu hep (VD: web_dev, browser, research, pc)."},
                        "limit": {"type": "integer", "description": "So tool toi da can mo khoa (mac dinh 8, toi da 15)."},
                    },
                    "required": ["query"],
                },
            },
            {
                "name": "list_skills",
                "description": "Liet ke tat ca Skills (quy trinh chuan) hien co trong thu muc skills/.",
                "parameters": {"type": "object", "properties": {}},
            },
            {
                "name": "load_skill",
                "description": "Doc huong dan quy trinh chi tiet cua mot Skill va tu dong mo khoa cac tool lien quan.",
                "parameters": {
                    "type": "object",
                    "properties": {"skill_name": {"type": "string", "description": "Ten skill can doc."}},
                    "required": ["skill_name"],
                },
            },
        ]
        self.session_usage: dict[str, int] = {
            "user_turns": 0,
            "llm_requests": 0,
            "tool_calls": 0,
            "input_tokens": 0,
            "output_tokens": 0,
            "total_tokens": 0,
        }

    def reset(self):
        self.history.clear()
        self.unlocked_tool_names.clear()
        for k in self.session_usage:
            self.session_usage[k] = 0

    def _search_and_unlock_tools(
        self,
        query: str,
        allowed_servers: set[str],
        server_filter: str = "",
        limit: int = 8,
    ) -> list[dict]:
        norm_q = _normalize_vi(query)
        q_tokens = [tok for tok in re.findall(r"[a-z0-9_]+", norm_q) if len(tok) >= 2]
        srv_f = server_filter.strip().lower()
        scored: list[tuple[float, dict]] = []
        for tool in self.mcp.tools_schema:
            srv = self.mcp.tool_to_server.get(tool["name"], "")
            if srv not in allowed_servers:
                continue
            if srv_f and srv.lower() != srv_f:
                continue
            name_norm = _normalize_vi(tool["name"].replace("_", " "))
            desc_norm = _normalize_vi(tool.get("description", ""))
            score = 0.0
            if norm_q and norm_q in name_norm:
                score += 10.0
            for tok in q_tokens:
                if tok in name_norm:
                    score += 4.5
                elif tok in desc_norm:
                    score += 1.8
                elif tok in srv.lower():
                    score += 1.5
            if score > 0:
                scored.append((score, tool))
        scored.sort(key=lambda x: x[0], reverse=True)
        k = max(1, min(int(limit or 8), 15))
        return [t for _, t in scored[:k]]

    def select_tools_schema(
        self,
        user_input: str,
        active_servers: list[str] | None = None,
        auto_route: bool = True,
        max_tools: int = 20,
    ) -> list[dict]:
        allowed = set(active_servers) if active_servers else set(self.mcp.sessions.keys())
        pool = [t for t in self.mcp.tools_schema if self.mcp.tool_to_server.get(t["name"]) in allowed]

        if not auto_route or len(pool) <= max_tools:
            return pool

        norm_q = _normalize_vi(user_input)
        q_tokens = set(re.findall(r"[a-z0-9_]+", norm_q))

        # 1. Score servers by keyword hits
        server_scores: dict[str, int] = {}
        for srv in allowed:
            kws = SERVER_KEYWORDS.get(srv, set())
            score = sum(2 if " " in kw else 1 for kw in kws if kw in norm_q)
            if srv.replace("_", " ") in norm_q or srv in norm_q:
                score += 5
            if score > 0:
                server_scores[srv] = score

        # 2. Score each tool individually by name + description + server score
        # Give balanced diversity across top matching servers so 1 huge server does not starve others
        top_servers = [s for s, _ in sorted(server_scores.items(), key=lambda kv: kv[1], reverse=True)[:3]]
        scored: list[tuple[float, str, dict]] = []
        for tool in pool:
            srv = self.mcp.tool_to_server.get(tool["name"], "")
            t_score = float(server_scores.get(srv, 0) * 3)
            name_norm = _normalize_vi(tool["name"].replace("_", " "))
            desc_norm = _normalize_vi(tool.get("description", ""))
            for tok in q_tokens:
                if len(tok) < 2:
                    continue
                if tok in name_norm:
                    t_score += 4.5
                elif tok in desc_norm:
                    t_score += 1.6
            # Slight boost for actionable execution/fetch/verify tools
            if any(k in name_norm for k in ("create", "edit", "fetch", "search", "crawl", "rss", "verify", "audit", "calc", "stat", "scaffold")):
                t_score += 1.2
            scored.append((t_score, srv, tool))

        # 3. Always keep tools already called in recent history so follow-up turns stay coherent
        recent_tool_names: set[str] = set()
        for msg in self.history[-6:]:
            for part in (msg.parts or []):
                if getattr(part, "function_call", None):
                    recent_tool_names.add(part.function_call.name)

        scored.sort(key=lambda x: x[0], reverse=True)
        selected: list[dict] = []
        seen: set[str] = set()

        for name in (recent_tool_names | self.unlocked_tool_names):
            t = self._tool_by_name.get(name)
            if t and self.mcp.tool_to_server.get(name) in allowed and name not in seen and len(selected) < max_tools:
                selected.append(t)
                seen.add(name)

        # Universal core tools so Agent can always build/edit/inspect/search without hardcoded domain rules
        for core_name in (
            "web_create_or_overwrite_file",
            "web_edit_file_replace",
            "web_read_file_lines",
            "wd7_qa_verify_html_inline_js",
            "pc_list_directory",
            "res_web_search_ddg",
            "br_pro3_open_local_html_file",
        ):
            ct = self._tool_by_name.get(core_name)
            if ct and self.mcp.tool_to_server.get(core_name) in allowed and core_name not in seen and len(selected) < max_tools:
                selected.append(ct)
                seen.add(core_name)

        # Reserve up to 3 top tools from each of the top 3 matching servers for cross-domain synergy
        for srv_pick in top_servers:
            added_for_srv = 0
            for score, srv, tool in scored:
                if len(selected) >= max_tools or added_for_srv >= 3:
                    break
                if srv == srv_pick and score > 0 and tool["name"] not in seen:
                    selected.append(tool)
                    seen.add(tool["name"])
                    added_for_srv += 1

        for score, _srv, tool in scored:
            if len(selected) >= max_tools:
                break
            if tool["name"] in seen:
                continue
            if score > 0 or len(selected) < min(15, max_tools):
                selected.append(tool)
                seen.add(tool["name"])

        return selected

    async def chat_with_trace(
        self,
        user_input: str,
        max_steps: int = 25,
        active_servers: list[str] | None = None,
        auto_route: bool = True,
        max_tools: int = 20,
        model_override: str | None = None,
    ) -> dict[str, Any]:
        allowed_servers = set(active_servers) if active_servers else set(self.mcp.sessions.keys())
        selected_schema = self.select_tools_schema(
            user_input=user_input,
            active_servers=active_servers,
            auto_route=auto_route,
            max_tools=max_tools,
        )
        selected_names: set[str] = {t["name"] for t in selected_schema}
        turn_tools = self.llm.build_tools(selected_schema + self._local_skill_tools)
        skill_prompt = self.skill_loader.build_system_prompt_block()

        self.history.append(types.Content(role="user", parts=[types.Part.from_text(text=user_input)]))
        tool_trace: list[dict[str, Any]] = []
        t0 = time.perf_counter()
        turn_usage: dict[str, Any] = {
            "llm_requests": 0,
            "tool_calls": 0,
            "input_tokens": 0,
            "output_tokens": 0,
            "total_tokens": 0,
            "duration_sec": 0.0,
        }
        self.session_usage["user_turns"] += 1

        def _record_usage(resp):
            turn_usage["llm_requests"] += 1
            self.session_usage["llm_requests"] += 1
            um = getattr(resp, "usage_metadata", None)
            if not um:
                return
            inp = int(getattr(um, "prompt_token_count", 0) or 0)
            out = int(getattr(um, "candidates_token_count", 0) or 0)
            tot = int(getattr(um, "total_token_count", 0) or (inp + out))
            turn_usage["input_tokens"] += inp
            turn_usage["output_tokens"] += out
            turn_usage["total_tokens"] += tot
            self.session_usage["input_tokens"] += inp
            self.session_usage["output_tokens"] += out
            self.session_usage["total_tokens"] += tot

        def _build_result(reply_text: str) -> dict[str, Any]:
            turn_usage["tool_calls"] = len(tool_trace)
            turn_usage["duration_sec"] = round(time.perf_counter() - t0, 2)
            self.session_usage["tool_calls"] += len(tool_trace)
            return {
                "reply": reply_text,
                "tool_calls": tool_trace,
                "tools_sent": len(selected_schema),
                "total_tools": len(self.mcp.tools_schema),
                "usage": turn_usage,
                "session_usage": dict(self.session_usage),
            }

        for _ in range(max_steps):
            response = await asyncio.to_thread(
                self.llm.generate, self.history, turn_tools, skill_prompt, model_override
            )
            _record_usage(response)
            if not response.candidates or not response.candidates[0].content:
                return _build_result(response.text or "")
            model_content = response.candidates[0].content
            self.history.append(model_content)

            parts = model_content.parts or []
            function_calls = [p.function_call for p in parts if p.function_call]
            if not function_calls:
                return _build_result(response.text or "")

            tool_parts = []
            tools_updated = False
            for fc in function_calls:
                args = dict(fc.args or {})
                if fc.name == "search_mcp_tools":
                    server_name = "router"
                    q = str(args.get("query", "")).strip()
                    srv_f = str(args.get("server", "") or "").strip()
                    lim = int(args.get("limit", 8) or 8)
                    found = self._search_and_unlock_tools(q, allowed_servers, srv_f, lim)
                    newly_added = []
                    for t in found:
                        if t["name"] not in selected_names:
                            selected_schema.append(t)
                            selected_names.add(t["name"])
                            self.unlocked_tool_names.add(t["name"])
                            newly_added.append(t["name"])
                            tools_updated = True
                    summary = [
                        {"name": t["name"], "server": self.mcp.tool_to_server.get(t["name"], ""), "desc": t.get("description", "")[:120]}
                        for t in found
                    ]
                    result_text = (
                        f"Tim thay {len(found)} tool (da tu dong mo khoa {len(newly_added)} tool moi vao phien): "
                        f"{summary}. Ban co the goi truc tiep cac tool nay ngay o luot tiep theo."
                    )
                    status = "ok"
                elif fc.name == "list_skills":
                    server_name = "skills"
                    result_text = str(self.skill_loader.list_summary())
                    status = "ok"
                elif fc.name == "load_skill":
                    server_name = "skills"
                    sname = str(args.get("skill_name", ""))
                    result_text = self.skill_loader.get_skill_content(sname)
                    # Auto-unlock tools referenced in backticks inside the loaded Skill
                    unlocked_from_skill = []
                    for tok in re.findall(r"`([a-zA-Z0-9_]+)`", result_text):
                        t = self._tool_by_name.get(tok)
                        if t and self.mcp.tool_to_server.get(tok) in allowed_servers and tok not in selected_names:
                            selected_schema.append(t)
                            selected_names.add(tok)
                            self.unlocked_tool_names.add(tok)
                            unlocked_from_skill.append(tok)
                            tools_updated = True
                    if unlocked_from_skill:
                        result_text += f"\n\n[INFO] Da tu dong mo khoa cac tool tu Skill: {unlocked_from_skill}"
                    status = "ok"
                else:
                    server_name = self.mcp.tool_to_server.get(fc.name, "unknown")
                    print(f"  [Tool] Goi {fc.name}({args})")
                    try:
                        result_text = await self.mcp.call_tool(fc.name, args)
                        status = "ok"
                    except Exception as exc:
                        result_text = f"Loi khi goi tool {fc.name}: {exc}"
                        status = "error"

                trimmed_result = result_text[:4000]
                tool_trace.append({
                    "server": server_name,
                    "name": fc.name,
                    "args": args,
                    "status": status,
                    "result": trimmed_result,
                })
                tool_parts.append(
                    types.Part.from_function_response(
                        name=fc.name,
                        response={"result": trimmed_result},
                    )
                )
            if tools_updated:
                turn_tools = self.llm.build_tools(selected_schema + self._local_skill_tools)
            self.history.append(types.Content(role="user", parts=tool_parts))

        return _build_result("Da dat gioi han so buoc goi tool.")

    async def chat(self, user_input: str, max_steps: int = 25) -> str:
        result = await self.chat_with_trace(user_input, max_steps=max_steps)
        return result["reply"]

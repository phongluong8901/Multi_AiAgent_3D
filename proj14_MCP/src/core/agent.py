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
        "scaffold", "prototype", "python", "pytest",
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
        "cao du lieu", "scrape",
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
        self._local_skill_tools: list[dict] = [
            {
                "name": "list_skills",
                "description": "Liet ke tat ca Skills (quy trinh chuan) hien co trong thu muc skills/.",
                "parameters": {"type": "object", "properties": {}},
            },
            {
                "name": "load_skill",
                "description": "Doc noi dung huong dan quy trinh chi tiet cua mot Skill theo ten (VD: 'daily_briefing', 'windows_security_audit').",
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
        for k in self.session_usage:
            self.session_usage[k] = 0

    def select_tools_schema(
        self,
        user_input: str,
        active_servers: list[str] | None = None,
        auto_route: bool = True,
        max_tools: int = 20,
    ) -> list[dict]:
        allowed = set(active_servers) if active_servers is not None else set(self.mcp.sessions.keys())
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
        scored: list[tuple[float, dict]] = []
        for tool in pool:
            srv = self.mcp.tool_to_server.get(tool["name"], "")
            t_score = float(server_scores.get(srv, 0) * 3)
            name_norm = _normalize_vi(tool["name"].replace("_", " "))
            desc_norm = _normalize_vi(tool.get("description", ""))
            for tok in q_tokens:
                if len(tok) < 2:
                    continue
                if tok in name_norm:
                    t_score += 4.0
                elif tok in desc_norm:
                    t_score += 1.5
            scored.append((t_score, tool))

        # 3. Always keep tools already called in recent history so follow-up turns stay coherent
        recent_tool_names: set[str] = set()
        for msg in self.history[-6:]:
            for part in (msg.parts or []):
                if getattr(part, "function_call", None):
                    recent_tool_names.add(part.function_call.name)

        scored.sort(key=lambda x: x[0], reverse=True)
        selected: list[dict] = []
        seen: set[str] = set()

        for name in recent_tool_names:
            t = self._tool_by_name.get(name)
            if t and self.mcp.tool_to_server.get(name) in allowed and name not in seen:
                selected.append(t)
                seen.add(name)

        for score, tool in scored:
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
    ) -> dict[str, Any]:
        selected_schema = self.select_tools_schema(
            user_input=user_input,
            active_servers=active_servers,
            auto_route=auto_route,
            max_tools=max_tools,
        )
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
            response = await asyncio.to_thread(self.llm.generate, self.history, turn_tools, skill_prompt)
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
            for fc in function_calls:
                args = dict(fc.args or {})
                if fc.name == "list_skills":
                    server_name = "skills"
                    result_text = str(self.skill_loader.list_summary())
                    status = "ok"
                elif fc.name == "load_skill":
                    server_name = "skills"
                    result_text = self.skill_loader.get_skill_content(str(args.get("skill_name", "")))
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
            self.history.append(types.Content(role="user", parts=tool_parts))

        return _build_result("Da dat gioi han so buoc goi tool.")

    async def chat(self, user_input: str, max_steps: int = 25) -> str:
        result = await self.chat_with_trace(user_input, max_steps=max_steps)
        return result["reply"]

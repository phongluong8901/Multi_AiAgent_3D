import math
import os
import re
from collections import Counter
from datetime import datetime
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse
import requests
from research_tools import UA

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
NOTES_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "..", "research_notes"))


def register_text_synthesis_tools(mcp):
    @mcp.tool()
    def res_extract_article_metadata(url: str) -> dict:
        """Trich xuat tieu de, tac gia, ngay dang, og:description va canonical tu URL bai viet."""
        r = requests.get(url, headers=UA, timeout=15)
        r.raise_for_status()
        html = r.text

        def find(pat: str) -> str:
            m = re.search(pat, html, re.I | re.S)
            return re.sub(r"\s+", " ", m.group(1)).strip() if m else ""

        return {
            "url": r.url,
            "title": find(r"<title[^>]*>(.*?)</title>"),
            "author": find(r'<meta[^>]+name=["\']author["\'][^>]+content=["\']([^"\']*)["\']'),
            "published": find(r'<meta[^>]+property=["\']article:published_time["\'][^>]+content=["\']([^"\']*)["\']'),
            "description": find(r'<meta[^>]+(?:name=["\']description["\']|property=["\']og:description["\'])[^>]+content=["\']([^"\']*)["\']'),
            "canonical": find(r'<link[^>]+rel=["\']canonical["\'][^>]+href=["\']([^"\']*)["\']'),
        }

    @mcp.tool()
    def res_extract_tables_from_url(url: str, max_tables: int = 3) -> list[list[list[str]]]:
        """Trich xuat bang <table> HTML tu mot trang web tinh thanh mang 2 chieu."""
        r = requests.get(url, headers=UA, timeout=15)
        r.raise_for_status()
        tables = []
        for tb in re.findall(r"<table\b[^>]*>([\s\S]*?)</table>", r.text, re.I)[: max(1, min(max_tables, 10))]:
            rows = []
            for tr in re.findall(r"<tr\b[^>]*>([\s\S]*?)</tr>", tb, re.I)[:40]:
                cells = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"<t[hd]\b[^>]*>([\s\S]*?)</t[hd]>", tr, re.I)]
                if cells:
                    rows.append(cells)
            if rows:
                tables.append(rows)
        return tables

    @mcp.tool()
    def res_extract_code_blocks_from_url(url: str, max_blocks: int = 10) -> list[str]:
        """Trich xuat cac khoi ma nguon <pre><code> tu mot trang tai lieu ky thuat."""
        r = requests.get(url, headers=UA, timeout=15)
        r.raise_for_status()
        blocks = []
        for b in re.findall(r"<pre\b[^>]*>([\s\S]*?)</pre>", r.text, re.I)[: max(1, min(max_blocks, 25))]:
            clean = re.sub(r"<[^>]+>", "", b).strip()
            if clean:
                blocks.append(clean[:1500])
        return blocks

    @mcp.tool()
    def res_compare_two_webpages(url_a: str, url_b: str) -> dict:
        """So sanh tieu de, so tu va do dai noi dung giua 2 trang web."""
        def stats(u: str) -> dict:
            r = requests.get(u, headers=UA, timeout=15)
            t = re.search(r"<title[^>]*>(.*?)</title>", r.text, re.I | re.S)
            txt = re.sub(r"<[^>]+>", " ", re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", r.text, flags=re.I | re.S))
            words = re.findall(r"\w+", txt)
            return {"url": r.url, "status": r.status_code, "title": t.group(1).strip() if t else "", "word_count": len(words)}

        return {"page_a": stats(url_a), "page_b": stats(url_b)}

    @mcp.tool()
    def res_keyword_frequency_text(text: str, top_n: int = 15) -> list[dict]:
        """Thong ke top tu khoa xuat hien nhieu nhat trong van ban (loai bo stop words pho bien)."""
        stop = {"the", "and", "for", "that", "with", "this", "from", "are", "was", "have", "not", "but", "you", "your", "cua", "cac", "cho", "voi", "trong", "mot", "nhung", "khi", "nay", "sau", "truoc"}
        words = [w.lower() for w in re.findall(r"[a-zA-Z0-9\u00C0-\u1EF9]{3,}", text) if w.lower() not in stop]
        return [{"word": w, "count": c} for w, c in Counter(words).most_common(max(1, min(top_n, 50)))]

    @mcp.tool()
    def res_estimate_reading_time(text: str, wpm: int = 200) -> dict:
        """Uoc tinh thoi gian doc (phut), so tu va so cau cua mot van ban."""
        words = re.findall(r"\S+", text)
        sentences = [s for s in re.split(r"[.!?]+", text) if s.strip()]
        mins = round(len(words) / max(50, wpm), 2)
        return {"word_count": len(words), "sentence_count": len(sentences), "reading_minutes": mins}

    @mcp.tool()
    def res_format_apa_citation(author: str, year: str, title: str, source: str = "", url: str = "") -> str:
        """Tao trich dan chuan hoc thuat APA tu tac gia, nam, tieu de, nguon va URL."""
        parts = [f"{author.strip()} ({year.strip()}).", f"{title.strip()}."]
        if source.strip():
            parts.append(f"*{source.strip()}*.")
        if url.strip():
            parts.append(url.strip())
        return " ".join(parts)

    @mcp.tool()
    def res_format_bibtex_citation(cite_key: str, author: str, title: str, year: str, url: str = "") -> str:
        """Tao trich dan BibTeX chuan cho bai bao khoa hoc."""
        lines = [
            f"@misc{{{cite_key},",
            f"  author = {{{author}}},",
            f"  title = {{{title}}},",
            f"  year = {{{year}}},",
        ]
        if url.strip():
            lines.append(f"  url = {{{url.strip()}}},")
        lines.append("}")
        return "\n".join(lines)

    @mcp.tool()
    def res_save_research_note_md(filename: str, title: str, content: str, tags: list[str] | None = None) -> str:
        """Luu ghi chu nghien cuu dang Markdown vao thu muc research_notes/."""
        os.makedirs(NOTES_DIR, exist_ok=True)
        safe = re.sub(r"[^a-zA-Z0-9_-]", "_", filename.replace(".md", "")) + ".md"
        dst = os.path.join(NOTES_DIR, safe)
        tag_line = ", ".join(tags or [])
        md = f"# {title}\n\n- **Date**: {datetime.now().strftime('%Y-%m-%d %H:%M')}\n- **Tags**: {tag_line}\n\n{content}\n"
        with open(dst, "w", encoding="utf-8") as f:
            f.write(md)
        return f"Da luu ghi chu nghien cuu tai: {dst}"

    @mcp.tool()
    def res_list_research_notes() -> list[str]:
        """Liet ke tat ca ghi chu nghien cuu da luu trong thu muc research_notes/."""
        if not os.path.isdir(NOTES_DIR):
            return []
        return sorted(f for f in os.listdir(NOTES_DIR) if f.endswith(".md"))

    @mcp.tool()
    def res_search_research_notes(keyword: str) -> list[dict]:
        """Tim kiem tu khoa trong toan bo ghi chu da luu o research_notes/."""
        if not os.path.isdir(NOTES_DIR):
            return []
        kw = keyword.lower()
        hits = []
        for name in sorted(os.listdir(NOTES_DIR)):
            if not name.endswith(".md"):
                continue
            full = os.path.join(NOTES_DIR, name)
            with open(full, "r", encoding="utf-8", errors="ignore") as f:
                for lineno, line in enumerate(f, start=1):
                    if kw in line.lower():
                        hits.append({"file": name, "line": lineno, "text": line.strip()[:180]})
        return hits[:50]

    @mcp.tool()
    def res_generate_comparison_matrix_md(
        title: str,
        columns: list[str],
        rows: list[list[str]],
        output_md: str = "",
    ) -> str:
        """Tao bang so sanh Markdown tu tieu de, danh sach cot va cac dong du lieu."""
        header = "| " + " | ".join(columns) + " |"
        sep = "| " + " | ".join(["---"] * len(columns)) + " |"
        body = "\n".join("| " + " | ".join(str(c) for c in r) + " |" for r in rows)
        md = f"# {title}\n\n{header}\n{sep}\n{body}\n"
        if output_md.strip():
            dst = os.path.abspath(os.path.expanduser(output_md))
            with open(dst, "w", encoding="utf-8") as f:
                f.write(md)
        return md

    @mcp.tool()
    def res_generate_pros_cons_md(topic: str, pros: list[str], cons: list[str], conclusion: str = "") -> str:
        """Tao bang phan tich Uu diem / Nhuoc diem / Ket luan chuan Markdown."""
        p_md = "\n".join(f"- {p}" for p in pros)
        c_md = "\n".join(f"- {c}" for c in cons)
        return f"# Phan tich: {topic}\n\n## Uu diem\n{p_md}\n\n## Nhuoc diem\n{c_md}\n\n## Ket luan\n{conclusion}\n"

    @mcp.tool()
    def res_generate_swot_analysis_md(
        subject: str,
        strengths: list[str],
        weaknesses: list[str],
        opportunities: list[str],
        threats: list[str],
    ) -> str:
        """Tao khung phan tich SWOT (Strengths, Weaknesses, Opportunities, Threats) dang Markdown."""
        fmt = lambda lst: "\n".join(f"- {x}" for x in lst)
        return (
            f"# SWOT Analysis: {subject}\n\n"
            f"## Strengths\n{fmt(strengths)}\n\n"
            f"## Weaknesses\n{fmt(weaknesses)}\n\n"
            f"## Opportunities\n{fmt(opportunities)}\n\n"
            f"## Threats\n{fmt(threats)}\n"
        )

    @mcp.tool()
    def res_extract_numbers_and_dates(text: str) -> dict:
        """Trich xuat cac so lieu (%, tien te, con so) va moc ngay thang tu mot doan van ban nghien cuu."""
        return {
            "percentages": re.findall(r"\b\d+(?:\.\d+)?%", text)[:50],
            "currencies": re.findall(r"(?:\$|USD|VND|EUR)\s?\d[\d,.]*|\d[\d,.]*\s?(?:USD|VND|EUR|trieu|ty)", text, re.I)[:50],
            "dates": re.findall(r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}/\d{1,2}/\d{2,4})\b", text)[:50],
        }

    @mcp.tool()
    def res_extract_quotes_from_text(text: str) -> list[str]:
        """Trich xuat cac cau trich dan nam trong dau ngoac kep tu van ban."""
        return [q.strip() for q in re.findall(r'"([^"]{10,400})"', text)][:40]

    @mcp.tool()
    def res_split_text_into_chunks(text: str, chunk_size: int = 1000, overlap: int = 150) -> list[str]:
        """Chia tai lieu dai thanh cac doan (chunks) co overlap theo so ky tu."""
        sz = max(100, chunk_size)
        ov = max(0, min(overlap, sz // 2))
        chunks = []
        start = 0
        while start < len(text) and len(chunks) < 50:
            chunks.append(text[start : start + sz])
            start += sz - ov
        return chunks

    @mcp.tool()
    def res_deduplicate_urls(urls: list[str]) -> list[str]:
        """Lam sach va loc trung danh sach URL (tu dong bo tham so tracking utm_*, fbclid, gclid)."""
        cleaned = []
        seen = set()
        drop_prefixes = ("utm_", "fbclid", "gclid", "mc_cid", "mc_eid")
        for u in urls:
            p = urlparse(u.strip())
            q = [(k, v) for k, v in parse_qsl(p.query) if not k.lower().startswith(drop_prefixes)]
            norm = urlunparse((p.scheme, p.netloc, p.path.rstrip("/"), p.params, urlencode(q), ""))
            if norm and norm not in seen:
                seen.add(norm)
                cleaned.append(norm)
        return cleaned

    @mcp.tool()
    def res_check_multiple_urls_alive(urls: list[str]) -> list[dict]:
        """Kiem tra nhanh trang thai song/chet (HTTP status) cua danh sach nhieu URL tham khao."""
        out = []
        for u in urls[:20]:
            try:
                r = requests.head(u, allow_redirects=True, timeout=8)
                out.append({"url": u, "status": r.status_code, "alive": r.status_code < 400})
            except Exception as exc:
                out.append({"url": u, "status": 0, "alive": False, "error": str(exc)[:100]})
        return out

    @mcp.tool()
    def res_convert_unit(value: float, from_unit: str, to_unit: str) -> dict:
        """Chuyen doi don vi pho bien: km/mi/m/ft, kg/lb, C/F/K, MB/GB/TB."""
        fu, tu = from_unit.strip().lower(), to_unit.strip().lower()
        if fu in {"c", "f", "k"} and tu in {"c", "f", "k"}:
            c = value if fu == "c" else ((value - 32) * 5 / 9 if fu == "f" else value - 273.15)
            res = c if tu == "c" else (c * 9 / 5 + 32 if tu == "f" else c + 273.15)
            return {"value": value, "from": from_unit, "to": to_unit, "result": round(res, 4)}
        groups = [
            {"m": 1.0, "km": 1000.0, "cm": 0.01, "mi": 1609.344, "ft": 0.3048},
            {"kg": 1.0, "g": 0.001, "lb": 0.45359237, "oz": 0.0283495},
            {"kb": 1.0, "mb": 1024.0, "gb": 1024.0**2, "tb": 1024.0**3},
        ]
        for g in groups:
            if fu in g and tu in g:
                return {"value": value, "from": from_unit, "to": to_unit, "result": round(value * g[fu] / g[tu], 4)}
        raise ValueError(f"Chua ho tro chuyen doi tu '{from_unit}' sang '{to_unit}'.")

    @mcp.tool()
    def res_calculate_compound_interest(principal: float, annual_rate_percent: float, years: int, compounds_per_year: int = 12) -> dict:
        """Tinh lai kep tai chinh (von goc, lai suat %/nam, so nam, so lan ghep lai/nam)."""
        r = annual_rate_percent / 100.0
        n = max(1, compounds_per_year)
        amount = principal * ((1 + r / n) ** (n * years))
        return {"principal": principal, "final_amount": round(amount, 2), "total_interest": round(amount - principal, 2)}

    @mcp.tool()
    def res_calculate_loan_emi(principal: float, annual_rate_percent: float, months: int) -> dict:
        """Tinh tien tra gop hang thang (EMI), tong lai va tong tien phai tra cho khoan vay."""
        m = max(1, months)
        r = (annual_rate_percent / 100.0) / 12.0
        emi = principal / m if r == 0 else principal * r * ((1 + r) ** m) / (((1 + r) ** m) - 1)
        total_payment = emi * m
        return {"monthly_emi": round(emi, 2), "total_payment": round(total_payment, 2), "total_interest": round(total_payment - principal, 2)}

    @mcp.tool()
    def res_calculate_percentage_diff(old_value: float, new_value: float) -> dict:
        """Tinh chenh lech tuyet doi va ty le tang/giam phan tram giua 2 gia tri."""
        diff = new_value - old_value
        pct = (diff / old_value) * 100.0 if old_value != 0 else None
        return {"old_value": old_value, "new_value": new_value, "diff": round(diff, 4), "percent_change": round(pct, 2) if pct is not None else None}

    @mcp.tool()
    def res_generate_glossary_md(terms: dict[str, str], title: str = "Glossary") -> str:
        """Tao bang thuat ngu (Glossary) sap xep A-Z dang Markdown tu dict {thuat_ngu: dinh_nghia}."""
        lines = [f"# {title}", "", "| Term | Definition |", "|---|---|"]
        for k in sorted(terms.keys(), key=str.lower):
            lines.append(f"| **{k}** | {terms[k]} |")
        return "\n".join(lines) + "\n"

    @mcp.tool()
    def res_export_research_brief_md(
        output_md: str,
        title: str,
        executive_summary: str,
        key_findings: list[str],
        sources: list[str],
    ) -> str:
        """Xuat ban tom tat nghien cuu hoan chinh (Summary, Key Findings, Sources) ra file Markdown."""
        dst = os.path.abspath(os.path.expanduser(output_md))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        md = (
            f"# {title}\n\n"
            f"## Executive Summary\n{executive_summary}\n\n"
            f"## Key Findings\n" + "\n".join(f"- {f}" for f in key_findings) + "\n\n"
            f"## Sources\n" + "\n".join(f"- {s}" for s in sources) + "\n"
        )
        with open(dst, "w", encoding="utf-8") as f:
            f.write(md)
        return f"Da xuat bao cao nghien cuu tai: {dst}"

import math
import os
import re
from collections import Counter
from datetime import date, timedelta

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
NOTES_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "..", "research_notes"))


def register_analysis_calculators_tools(mcp):
    @mcp.tool()
    def res_calc_roi_and_payback(investment: float, net_return: float, annual_profit: float = 0.0) -> dict:
        """Tinh ty suat loi nhuan ROI (%) va thoi gian hoan von (nam)."""
        if investment == 0:
            raise ValueError("investment phai khac 0.")
        roi = ((net_return - investment) / investment) * 100.0
        payback = (investment / annual_profit) if annual_profit > 0 else None
        return {"roi_percent": round(roi, 2), "net_profit": round(net_return - investment, 2), "payback_years": round(payback, 2) if payback else None}

    @mcp.tool()
    def res_calc_cagr(start_value: float, end_value: float, years: float) -> dict:
        """Tinh toc do tang truong kep hang nam (CAGR %)."""
        if start_value <= 0 or years <= 0:
            raise ValueError("start_value va years phai > 0.")
        cagr = ((end_value / start_value) ** (1.0 / years) - 1.0) * 100.0
        return {"start_value": start_value, "end_value": end_value, "years": years, "cagr_percent": round(cagr, 3)}

    @mcp.tool()
    def res_calc_npv(discount_rate_percent: float, cash_flows: list[float]) -> dict:
        """Tinh gia tri hien tai rong (NPV) tu lai suat chiet khau % va dong tien qua cac nam (nam 0, 1, 2...)."""
        r = discount_rate_percent / 100.0
        npv = sum(cf / ((1 + r) ** t) for t, cf in enumerate(cash_flows))
        return {"discount_rate_percent": discount_rate_percent, "periods": len(cash_flows), "npv": round(npv, 2)}

    @mcp.tool()
    def res_calc_breakeven(fixed_costs: float, price_per_unit: float, variable_cost_per_unit: float) -> dict:
        """Tinh diem hoa von (so luong san pham va doanh thu hoa von)."""
        margin = price_per_unit - variable_cost_per_unit
        if margin <= 0:
            raise ValueError("price_per_unit phai lon hon variable_cost_per_unit.")
        units = math.ceil(fixed_costs / margin)
        return {"breakeven_units": units, "breakeven_revenue": round(units * price_per_unit, 2), "contribution_margin": round(margin, 2)}

    @mcp.tool()
    def res_calc_margin_markup(cost: float, revenue: float) -> dict:
        """Tinh bien loi nhuan (Gross Margin %) va ty le cong them (Markup %)."""
        profit = revenue - cost
        margin = (profit / revenue) * 100.0 if revenue else 0.0
        markup = (profit / cost) * 100.0 if cost else 0.0
        return {"profit": round(profit, 2), "gross_margin_percent": round(margin, 2), "markup_percent": round(markup, 2)}

    @mcp.tool()
    def res_calc_saas_ltv_cac(arpu_monthly: float, gross_margin_percent: float, monthly_churn_percent: float, cac: float) -> dict:
        """Tinh chi so SaaS: LTV, ty le LTV/CAC va so thang hoan von CAC."""
        if monthly_churn_percent <= 0:
            raise ValueError("monthly_churn_percent phai > 0.")
        gm = gross_margin_percent / 100.0
        ltv = (arpu_monthly * gm) / (monthly_churn_percent / 100.0)
        ratio = ltv / cac if cac > 0 else None
        payback_months = cac / (arpu_monthly * gm) if (arpu_monthly * gm) > 0 else None
        return {"ltv": round(ltv, 2), "ltv_cac_ratio": round(ratio, 2) if ratio else None, "cac_payback_months": round(payback_months, 1) if payback_months else None}

    @mcp.tool()
    def res_calc_sample_size_survey(population: int = 100000, confidence_level: int = 95, margin_of_error_percent: float = 5.0) -> dict:
        """Tinh co mau khao sat toi thieu can thiet theo quy mo dan so, do tin cay (90/95/99%) va sai so %."""
        z_map = {90: 1.645, 95: 1.96, 99: 2.576}
        z = z_map.get(confidence_level, 1.96)
        e = margin_of_error_percent / 100.0
        n0 = (z ** 2 * 0.25) / (e ** 2)
        n = n0 / (1 + (n0 - 1) / max(1, population))
        return {"population": population, "confidence_level": confidence_level, "margin_of_error_percent": margin_of_error_percent, "recommended_sample_size": math.ceil(n)}

    @mcp.tool()
    def res_calc_bmi_and_bmr(weight_kg: float, height_cm: float, age: int = 25, gender: str = "male") -> dict:
        """Tinh chi so BMI va nhu cau calo co ban BMR (Mifflin-St Jeor)."""
        h_m = height_cm / 100.0
        bmi = weight_kg / (h_m ** 2)
        bmr = 10 * weight_kg + 6.25 * height_cm - 5 * age + (5 if gender.lower() == "male" else -161)
        return {"bmi": round(bmi, 2), "bmr_kcal_day": round(bmr, 0)}

    @mcp.tool()
    def res_calc_date_diff_workdays(start_date: str, end_date: str) -> dict:
        """Tinh so ngay lich va so ngay lam viec (T2-T6) giua 2 moc ngay YYYY-MM-DD."""
        d1 = date.fromisoformat(start_date.strip())
        d2 = date.fromisoformat(end_date.strip())
        if d1 > d2:
            d1, d2 = d2, d1
        total_days = (d2 - d1).days
        workdays = sum(1 for i in range(total_days + 1) if (d1 + timedelta(days=i)).weekday() < 5)
        return {"start_date": d1.isoformat(), "end_date": d2.isoformat(), "calendar_days": total_days, "workdays_mon_fri": workdays}

    @mcp.tool()
    def res_calc_aspect_ratio(width: int, height: int) -> dict:
        """Tinh ty le khung hinh toi gian (VD: 1920x1080 -> 16:9) va tong megapixel."""
        g = math.gcd(width, height) or 1
        return {"width": width, "height": height, "ratio": f"{width // g}:{height // g}", "megapixels": round((width * height) / 1_000_000, 2)}

    @mcp.tool()
    def res_text_readability_flesch(text: str) -> dict:
        """Danh gia do de doc (Flesch Reading Ease) cho doan van ban tieng Anh."""
        words = re.findall(r"[a-zA-Z]+", text)
        sents = max(1, len([s for s in re.split(r"[.!?]+", text) if s.strip()]))
        if not words:
            return {"word_count": 0, "flesch_score": 0.0}
        syllables = sum(max(1, len(re.findall(r"[aeiouy]+", w.lower()))) for w in words)
        score = 206.835 - 1.015 * (len(words) / sents) - 84.6 * (syllables / len(words))
        return {"word_count": len(words), "sentence_count": sents, "flesch_score": round(score, 2)}

    @mcp.tool()
    def res_text_sentiment_lexicon(text: str) -> dict:
        """Phan tich sac thai tich cuc/tieu cuc co ban (tu dien EN/VI) cua mot doan van ban."""
        pos = {"good", "great", "excellent", "fast", "best", "love", "happy", "success", "tot", "tuyet", "nhanh", "hieu qua", "thanh cong"}
        neg = {"bad", "slow", "error", "fail", "worst", "hate", "bug", "crash", "loi", "cham", "kem", "that bai", "nguy hiem"}
        low = text.lower()
        p_cnt = sum(1 for w in pos if w in low)
        n_cnt = sum(1 for w in neg if w in low)
        label = "positive" if p_cnt > n_cnt else ("negative" if n_cnt > p_cnt else "neutral")
        return {"sentiment": label, "positive_hits": p_cnt, "negative_hits": n_cnt}

    @mcp.tool()
    def res_text_extract_acronyms(text: str) -> list[str]:
        """Trich xuat tat ca tu viet tat in hoa (VD: MCP, API, OWASP, SLA) trong van ban."""
        return sorted(set(re.findall(r"\b[A-Z]{2,8}\b", text)))[:100]

    @mcp.tool()
    def res_text_extract_bullets(markdown_text: str) -> list[str]:
        """Trich xuat toan bo cac muc gach dau dong (- hoac *) tu van ban Markdown."""
        return [m.group(1).strip() for m in re.finditer(r"^\s*[-*]\s+(.*)$", markdown_text, re.M)][:100]

    @mcp.tool()
    def res_text_deduplicate_paragraphs(text: str) -> str:
        """Loai bo cac doan van bi trung lap trong mot tai lieu dai."""
        paras = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]
        return "\n\n".join(dict.fromkeys(paras))

    @mcp.tool()
    def res_text_similarity_jaccard(text_a: str, text_b: str) -> dict:
        """Tinh do tuong dong Jaccard (0..1) giua 2 doan van ban."""
        sa = set(re.findall(r"\w+", text_a.lower()))
        sb = set(re.findall(r"\w+", text_b.lower()))
        union = sa | sb
        inter = sa & sb
        score = len(inter) / len(union) if union else 1.0
        return {"jaccard_similarity": round(score, 4), "shared_words": len(inter), "union_words": len(union)}

    @mcp.tool()
    def res_text_ngram_frequency(text: str, n: int = 2, top_k: int = 15) -> list[dict]:
        """Thong ke top cum tu N-gram (bigram/trigram) xuat hien nhieu nhat trong van ban."""
        words = re.findall(r"[a-zA-Z0-9\u00C0-\u1EF9]+", text.lower())
        k = max(2, min(n, 4))
        grams = [" ".join(words[i : i + k]) for i in range(len(words) - k + 1)]
        return [{"ngram": g, "count": c} for g, c in Counter(grams).most_common(max(1, min(top_k, 40)))]

    @mcp.tool()
    def res_generate_literature_review_md(topic: str, papers: list[dict], output_md: str = "") -> str:
        """Tao khung tong quan tai lieu khoa hoc (Literature Review) chuan Markdown tu danh sach bai bao."""
        lines = [f"# Literature Review: {topic}", "", "| # | Title | Year | Key Note |", "|---|---|---|---|"]
        for i, p in enumerate(papers, start=1):
            lines.append(f"| {i} | {p.get('title', '')} | {p.get('year', '')} | {p.get('note', '')} |")
        md = "\n".join(lines) + "\n"
        if output_md.strip():
            with open(os.path.abspath(os.path.expanduser(output_md)), "w", encoding="utf-8") as f:
                f.write(md)
        return md

    @mcp.tool()
    def res_generate_prd_template_md(product_name: str, goal: str, features: list[str], output_md: str = "") -> str:
        """Sinh tai lieu Yeu cau San pham (PRD) chuan Markdown."""
        feats = "\n".join(f"- [ ] {ft}" for ft in features)
        md = f"# PRD: {product_name}\n\n## 1. Muc tieu\n{goal}\n\n## 2. Tinh nang chinh\n{feats}\n\n## 3. Tieu chi nghiem thu\n- Dat hieu nang & bao mat theo tieu chuan.\n"
        if output_md.strip():
            with open(os.path.abspath(os.path.expanduser(output_md)), "w", encoding="utf-8") as f:
                f.write(md)
        return md

    @mcp.tool()
    def res_generate_adr_template_md(title: str, context: str, decision: str, consequences: str, output_md: str = "") -> str:
        """Sinh Architecture Decision Record (ADR) chuan ky thuat dang Markdown."""
        md = f"# ADR: {title}\n\n## Status\nAccepted\n\n## Context\n{context}\n\n## Decision\n{decision}\n\n## Consequences\n{consequences}\n"
        if output_md.strip():
            with open(os.path.abspath(os.path.expanduser(output_md)), "w", encoding="utf-8") as f:
                f.write(md)
        return md

    @mcp.tool()
    def res_generate_okr_template_md(objective: str, key_results: list[str], quarter: str = "Q1") -> str:
        """Sinh khung muc tieu OKR (Objective & Key Results) dang Markdown."""
        krs = "\n".join(f"- KR{i}: {kr}" for i, kr in enumerate(key_results, start=1))
        return f"# OKR ({quarter})\n\n## Objective\n{objective}\n\n## Key Results\n{krs}\n"

    @mcp.tool()
    def res_generate_meeting_minutes_md(title: str, attendees: list[str], decisions: list[str], action_items: list[str]) -> str:
        """Tao bien ban cuoc hop (Meeting Minutes) chuan Markdown."""
        att = ", ".join(attendees)
        dec = "\n".join(f"- {d}" for d in decisions)
        act = "\n".join(f"- [ ] {a}" for a in action_items)
        return f"# Meeting Minutes: {title}\n\n- **Attendees**: {att}\n\n## Decisions\n{dec}\n\n## Action Items\n{act}\n"

    @mcp.tool()
    def res_generate_timeline_md(project_name: str, milestones: list[dict]) -> str:
        """Tao bang lo trinh / timeline du an Markdown tu danh sach milestones ({phase, date, deliverable})."""
        lines = [f"# Timeline: {project_name}", "", "| Phase | Date | Deliverable |", "|---|---|---|"]
        for m in milestones:
            lines.append(f"| {m.get('phase', '')} | {m.get('date', '')} | {m.get('deliverable', '')} |")
        return "\n".join(lines) + "\n"

    @mcp.tool()
    def res_generate_decision_matrix_md(options: list[str], criteria_weights: dict[str, float], scores: dict[str, dict[str, float]]) -> dict:
        """Tinh diem co trong so cho ma tran ra quyet dinh (Weighted Decision Matrix) va xep hang phuong an."""
        ranking = []
        for opt in options:
            opt_scores = scores.get(opt, {})
            total = sum(float(opt_scores.get(c, 0)) * float(w) for c, w in criteria_weights.items())
            ranking.append({"option": opt, "weighted_score": round(total, 3)})
        ranking.sort(key=lambda x: x["weighted_score"], reverse=True)
        return {"ranking": ranking, "best_option": ranking[0]["option"] if ranking else ""}

    @mcp.tool()
    def res_merge_research_notes_md(output_md: str) -> dict:
        """Gop tat ca cac file ghi chu trong research_notes/ thanh 1 tai lieu Markdown tong hop."""
        if not os.path.isdir(NOTES_DIR):
            return {"merged_count": 0, "output_md": ""}
        files = sorted(f for f in os.listdir(NOTES_DIR) if f.endswith(".md"))
        chunks = []
        for name in files:
            with open(os.path.join(NOTES_DIR, name), "r", encoding="utf-8", errors="ignore") as f:
                chunks.append(f.read().strip())
        dst = os.path.abspath(os.path.expanduser(output_md))
        with open(dst, "w", encoding="utf-8") as f:
            f.write("\n\n---\n\n".join(chunks) + "\n")
        return {"merged_count": len(files), "output_md": dst}

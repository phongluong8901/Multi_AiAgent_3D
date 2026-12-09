import math
import random
import re
import statistics
from collections import Counter
from typing import Any


def register_ultra_synth_quant_tools(mcp):
    @mcp.tool()
    def res_q3_spearman_rank_corr(x: list[float], y: list[float]) -> dict[str, Any]:
        """Tinh he so tuong quan thu hang Spearman rho giua 2 chuoi so."""
        n = min(len(x), len(y))
        if n < 2:
            return {"error": "need_at_least_2"}
        def ranks(arr):
            order = sorted(range(n), key=lambda i: arr[i])
            r = [0.0] * n
            for rank, idx in enumerate(order, 1):
                r[idx] = float(rank)
            return r
        rx, ry = ranks(x[:n]), ranks(y[:n])
        d2 = sum((a - b) ** 2 for a, b in zip(rx, ry))
        rho = 1 - (6 * d2) / (n * (n * n - 1))
        return {"n": n, "spearman_rho": round(rho, 6)}

    @mcp.tool()
    def res_q3_iqr_outlier_bounds(values: list[float]) -> dict[str, Any]:
        """Tinh Q1, Q3, IQR va liet ke cac gia tri ngoai lai (outliers)."""
        if len(values) < 4:
            return {"error": "need_at_least_4"}
        s = sorted(values)
        q1, q3 = statistics.quantiles(s, n=4)[0], statistics.quantiles(s, n=4)[2]
        iqr = q3 - q1
        lo, hi = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        return {"q1": q1, "q3": q3, "iqr": iqr, "lower": lo, "upper": hi, "outliers": [v for v in values if v < lo or v > hi]}

    @mcp.tool()
    def res_q3_chi_square_goodness(observed: list[float], expected: list[float]) -> dict[str, Any]:
        """Tinh thong ke Chi-square (X^2) kiem dinh do phu hop phan phoi."""
        n = min(len(observed), len(expected))
        chi2 = sum(((o - e) ** 2) / max(e, 1e-9) for o, e in zip(observed[:n], expected[:n]))
        return {"chi_square": round(chi2, 4), "df": max(0, n - 1)}

    @mcp.tool()
    def res_q3_one_way_anova_f(groups: list[list[float]]) -> dict[str, Any]:
        """Tinh chi so F-statistic cho phan tich phuong sai 1 nhan to (One-Way ANOVA)."""
        gs = [g for g in groups if g]
        if len(gs) < 2:
            return {"error": "need_at_least_2_groups"}
        all_v = [v for g in gs for v in g]
        grand = statistics.mean(all_v)
        ssb = sum(len(g) * (statistics.mean(g) - grand) ** 2 for g in gs)
        ssw = sum((v - statistics.mean(g)) ** 2 for g in gs for v in g)
        dfb, dfw = len(gs) - 1, len(all_v) - len(gs)
        f_stat = (ssb / max(1, dfb)) / max(ssw / max(1, dfw), 1e-9)
        return {"f_statistic": round(f_stat, 4), "df_between": dfb, "df_within": dfw}

    @mcp.tool()
    def res_q3_confidence_interval_mean(values: list[float], z: float = 1.96) -> dict[str, Any]:
        """Tinh khoang tin cay (95% voi z=1.96) cho gia tri trung binh."""
        if len(values) < 2:
            return {"error": "need_at_least_2"}
        m = statistics.mean(values)
        se = statistics.stdev(values) / math.sqrt(len(values))
        return {"mean": round(m, 4), "lower": round(m - z * se, 4), "upper": round(m + z * se, 4), "margin": round(z * se, 4)}

    @mcp.tool()
    def res_q3_monte_carlo_normal_sim(mean: float, stdev: float, trials: int = 2000) -> dict[str, float]:
        """Mo phong Monte Carlo phan phoi chuan tra ve P10, P50, P90."""
        n = max(100, min(trials, 20000))
        draws = sorted(random.gauss(mean, max(0.0, stdev)) for _ in range(n))
        return {"p10": round(draws[int(n * 0.1)], 4), "p50": round(draws[int(n * 0.5)], 4), "p90": round(draws[int(n * 0.9)], 4)}

    @mcp.tool()
    def res_q3_linear_interpolate(x0: float, y0: float, x1: float, y1: float, x: float) -> dict[str, float]:
        """Noi suy tuyen tinh gia tri y tai diem x."""
        y = y0 if x1 == x0 else y0 + (y1 - y0) * ((x - x0) / (x1 - x0))
        return {"x": x, "y": round(y, 6)}

    @mcp.tool()
    def res_q3_weighted_average(values: list[float], weights: list[float]) -> dict[str, float]:
        """Tinh trung binh co trong so (Weighted Average)."""
        n = min(len(values), len(weights))
        tw = sum(weights[:n]) or 1.0
        return {"weighted_avg": round(sum(v * w for v, w in zip(values[:n], weights[:n])) / tw, 6)}

    @mcp.tool()
    def res_q3_harmonic_and_geometric_mean(values: list[float]) -> dict[str, Any]:
        """Tinh trung binh dieu hoa (Harmonic) va trung binh nhan (Geometric)."""
        pos = [v for v in values if v > 0]
        if not pos:
            return {"error": "positive_values_required"}
        return {"harmonic_mean": round(statistics.harmonic_mean(pos), 6), "geometric_mean": round(statistics.geometric_mean(pos), 6)}

    @mcp.tool()
    def res_q3_matrix_transpose(matrix: list[list[float]]) -> list[list[float]]:
        """Chuyen vi ma tran 2 chieu."""
        return [list(row) for row in zip(*matrix)] if matrix else []

    @mcp.tool()
    def res_q3_matrix_multiply(a: list[list[float]], b: list[list[float]]) -> Any:
        """Nhan 2 ma tran so A x B."""
        if not a or not b or len(a[0]) != len(b):
            return {"error": "incompatible_dimensions"}
        return [[round(sum(a[i][k] * b[k][j] for k in range(len(b))), 6) for j in range(len(b[0]))] for i in range(len(a))]

    @mcp.tool()
    def res_q3_tam_sam_som_calc(total_customers: int, avg_annual_price: float, sam_pct: float = 25.0, som_pct: float = 5.0) -> dict[str, float]:
        """Tinh quy mo thi truong TAM / SAM / SOM cho bao cao kinh doanh."""
        tam = total_customers * avg_annual_price
        sam = tam * (sam_pct / 100.0)
        som = sam * (som_pct / 100.0)
        return {"tam": round(tam, 2), "sam": round(sam, 2), "som": round(som, 2)}

    @mcp.tool()
    def res_q3_funnel_conversion_rates(stage_counts: list[int]) -> list[dict[str, Any]]:
        """Tinh ty le chuyen doi qua tung buoc phễu (Funnel Conversion)."""
        if not stage_counts:
            return []
        top = max(1, stage_counts[0])
        out = []
        for i, c in enumerate(stage_counts):
            prev = stage_counts[i - 1] if i > 0 else c
            out.append({"stage": i + 1, "count": c, "step_conv_pct": round((c / max(1, prev)) * 100, 2), "overall_pct": round((c / top) * 100, 2)})
        return out

    @mcp.tool()
    def res_q3_cohort_retention_rate(initial_users: int, retained_by_period: list[int]) -> list[dict[str, Any]]:
        """Tinh ty le giu chan nguoi dung (%) qua cac ky (Cohort Retention)."""
        base = max(1, initial_users)
        return [{"period": i + 1, "retained": r, "retention_pct": round((r / base) * 100, 2)} for i, r in enumerate(retained_by_period)]

    @mcp.tool()
    def res_q3_nps_score_calc(promoters: int, passives: int, detractors: int) -> dict[str, Any]:
        """Tinh chi so hai long khach hang Net Promoter Score (NPS)."""
        tot = max(1, promoters + passives + detractors)
        nps = ((promoters - detractors) / tot) * 100
        return {"total_responses": tot, "nps": round(nps, 1)}

    @mcp.tool()
    def res_q3_burn_rate_runway(cash_balance: float, monthly_revenue: float, monthly_expenses: float) -> dict[str, Any]:
        """Tinh Net Burn Rate va so thang Runway cho startup."""
        net_burn = monthly_expenses - monthly_revenue
        runway = (cash_balance / net_burn) if net_burn > 0 else None
        return {"net_monthly_burn": round(net_burn, 2), "runway_months": round(runway, 1) if runway is not None else "Profitable"}

    @mcp.tool()
    def res_q3_gross_and_net_margin(revenue: float, cogs: float, opex: float) -> dict[str, float]:
        """Tinh bien loi nhuan gop (Gross Margin %) va bien loi nhuan rong (Net Margin %)."""
        rev = max(revenue, 1e-9)
        gp = revenue - cogs
        np = gp - opex
        return {"gross_profit": round(gp, 2), "gross_margin_pct": round((gp / rev) * 100, 2), "net_profit": round(np, 2), "net_margin_pct": round((np / rev) * 100, 2)}

    @mcp.tool()
    def res_q3_rule_of_40_saas(yoy_growth_pct: float, profit_margin_pct: float) -> dict[str, Any]:
        """Danh gia chi so Rule of 40 cho doanh nghiep SaaS."""
        score = round(yoy_growth_pct + profit_margin_pct, 2)
        return {"rule_of_40_score": score, "healthy": score >= 40}

    @mcp.tool()
    def res_q3_elasticity_of_demand(q1: float, q2: float, p1: float, p2: float) -> dict[str, Any]:
        """Tinh he so co gian cua cau theo gia (Price Elasticity of Demand)."""
        dq = (q2 - q1) / max((q1 + q2) / 2, 1e-9)
        dp = (p2 - p1) / max((p1 + p2) / 2, 1e-9)
        ped = dq / dp if dp else 0.0
        return {"elasticity": round(ped, 4), "type": "Elastic" if abs(ped) > 1 else "Inelastic"}

    @mcp.tool()
    def res_q3_sharpe_ratio_simple(returns_pct: list[float], risk_free_pct: float = 0.0) -> dict[str, Any]:
        """Tinh ty so Sharpe (Sharpe Ratio) tu chuoi ty suat sinh loi."""
        if len(returns_pct) < 2:
            return {"error": "need_at_least_2"}
        excess = [r - risk_free_pct for r in returns_pct]
        sd = statistics.stdev(excess) or 1e-9
        return {"mean_excess_pct": round(statistics.mean(excess), 4), "sharpe_ratio": round(statistics.mean(excess) / sd, 4)}

    @mcp.tool()
    def res_q3_max_drawdown(equity_curve: list[float]) -> dict[str, float]:
        """Tinh muc sut giam toi da (Max Drawdown %) cua chuoi gia tri dau tu."""
        if not equity_curve:
            return {"max_drawdown_pct": 0.0}
        peak, mdd = equity_curve[0], 0.0
        for v in equity_curve:
            peak = max(peak, v)
            if peak > 0:
                mdd = max(mdd, (peak - v) / peak)
        return {"max_drawdown_pct": round(mdd * 100, 3)}

    @mcp.tool()
    def res_q3_levenshtein_distance(s1: str, s2: str) -> dict[str, Any]:
        """Tinh khoang cach bien tap Levenshtein va % tuong dong giua 2 chuoi."""
        a, b = s1[:300], s2[:300]
        prev = list(range(len(b) + 1))
        for i, ca in enumerate(a, 1):
            cur = [i]
            for j, cb in enumerate(b, 1):
                cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
            prev = cur
        dist = prev[-1]
        sim = 1 - dist / max(1, len(a), len(b))
        return {"distance": dist, "similarity": round(sim, 4)}

    @mcp.tool()
    def res_q3_tfidf_top_keywords(documents: list[str], top_k: int = 12) -> list[dict[str, Any]]:
        """Trich xuat top tu khoa quan trong nhat theo TF-IDF tu danh sach tai lieu."""
        n = max(1, len(documents))
        tokenized = [re.findall(r"[a-zA-Z0-9]{3,}", d.lower()) for d in documents]
        df: Counter[str] = Counter()
        for toks in tokenized:
            df.update(set(toks))
        tf: Counter[str] = Counter(t for toks in tokenized for t in toks)
        scores = {w: (c / max(1, sum(tf.values()))) * math.log((n + 1) / (df[w] + 1)) for w, c in tf.items()}
        return [{"keyword": k, "tfidf": round(v, 5)} for k, v in sorted(scores.items(), key=lambda x: x[1], reverse=True)[:top_k]]

    @mcp.tool()
    def res_q3_cosine_text_similarity(text_a: str, text_b: str) -> dict[str, float]:
        """Tinh do tuong dong Cosine tren tan suat tu giua 2 van ban."""
        ca = Counter(re.findall(r"\w+", text_a.lower()))
        cb = Counter(re.findall(r"\w+", text_b.lower()))
        common = set(ca) & set(cb)
        dot = sum(ca[w] * cb[w] for w in common)
        na = math.sqrt(sum(v * v for v in ca.values()))
        nb = math.sqrt(sum(v * v for v in cb.values()))
        return {"cosine_similarity": round(dot / (na * nb), 4) if na and nb else 0.0}

    @mcp.tool()
    def res_q3_sentiment_lexicon_score(text: str) -> dict[str, Any]:
        """Cham diem sac thai cam xuc nhanh (positive/negative/neutral) dua tren tu vung tieng Anh."""
        pos = {"good", "great", "excellent", "fast", "clean", "love", "strong", "growth", "profit", "best", "reliable", "improved"}
        neg = {"bad", "slow", "broken", "error", "fail", "loss", "weak", "poor", "bug", "crash", "risk", "expensive"}
        words = re.findall(r"[a-zA-Z]+", text.lower())
        p = sum(1 for w in words if w in pos)
        n = sum(1 for w in words if w in neg)
        label = "positive" if p > n else ("negative" if n > p else "neutral")
        return {"label": label, "positive_hits": p, "negative_hits": n, "score": p - n}

    @mcp.tool()
    def res_q3_extract_statistics_sentences(text: str) -> list[str]:
        """Loc ra cac cau co chua so lieu phan tram (%), tien te hoac con so thong ke."""
        sents = re.split(r"(?<=[.!?])\s+", text.strip())
        return [s for s in sents if re.search(r"\d+%|\$\d+|\d+\.\d+|\b\d{3,}\b", s)][:20]

    @mcp.tool()
    def res_q3_citation_mla(author: str, title: str, source: str, year: int) -> str:
        """Tao chuoi trich dan tai lieu chuan MLA 9th."""
        return f'{author}. "{title}." {source}, {year}.'

    @mcp.tool()
    def res_q3_citation_chicago(author: str, title: str, source: str, year: int) -> str:
        """Tao chuoi trich dan tai lieu chuan Chicago."""
        return f'{author}. "{title}." {source} ({year}).'

    @mcp.tool()
    def res_q3_citation_harvard(author: str, year: int, title: str, source: str) -> str:
        """Tao chuoi trich dan tai lieu chuan Harvard."""
        return f"{author} ({year}) '{title}', {source}."

    @mcp.tool()
    def res_q3_citation_vancouver(author: str, title: str, journal: str, year: int) -> str:
        """Tao chuoi trich dan y sinh chuan Vancouver."""
        return f"{author}. {title}. {journal}. {year}."

    @mcp.tool()
    def res_q3_swot_markdown_builder(subject: str, strengths: list[str], weaknesses: list[str], opportunities: list[str], threats: list[str]) -> str:
        """Tao bang phan tich chien luoc SWOT Markdown."""
        fmt = lambda lst: "\n".join(f"- {x}" for x in lst) or "- N/A"
        return f"# SWOT Analysis: {subject}\n\n## Strengths\n{fmt(strengths)}\n\n## Weaknesses\n{fmt(weaknesses)}\n\n## Opportunities\n{fmt(opportunities)}\n\n## Threats\n{fmt(threats)}\n"

    @mcp.tool()
    def res_q3_pestel_framework_md(industry: str) -> str:
        """Tao khung phan tich vi mo PESTEL cho mot nganh/thi truong."""
        return f"# PESTEL Analysis: {industry}\n- **Political**: Regulations, tax, trade policy\n- **Economic**: Growth, inflation, FX rates\n- **Social**: Demographics, consumer habits\n- **Technological**: AI, automation, infrastructure\n- **Environmental**: Sustainability, energy\n- **Legal**: Data privacy, IP, compliance\n"

    @mcp.tool()
    def res_q3_porter_five_forces_md(industry: str) -> str:
        """Tao khung phan tich 5 ap luc canh tranh cua Michael Porter."""
        return f"# Porter's Five Forces: {industry}\n1. Competitive Rivalry\n2. Threat of New Entrants\n3. Bargaining Power of Suppliers\n4. Bargaining Power of Buyers\n5. Threat of Substitutes\n"

    @mcp.tool()
    def res_q3_pros_cons_table_md(topic: str, pros: list[str], cons: list[str]) -> str:
        """Tao bang so sanh Uu diem / Nhuoc diem Markdown."""
        n = max(len(pros), len(cons))
        rows = [f"### {topic}", "| Pros | Cons |", "| --- | --- |"]
        for i in range(n):
            rows.append(f"| {pros[i] if i < len(pros) else ''} | {cons[i] if i < len(cons) else ''} |")
        return "\n".join(rows)

    @mcp.tool()
    def res_q3_executive_summary_builder(title: str, findings: list[str], recommendations: list[str]) -> str:
        """Tao tom tat dieu hanh (Executive Summary) Markdown sach se."""
        f = "\n".join(f"- {x}" for x in findings)
        r = "\n".join(f"1. {x}" for x in recommendations)
        return f"# Executive Summary: {title}\n\n## Key Findings\n{f}\n\n## Recommendations\n{r}\n"

    @mcp.tool()
    def res_q3_fact_check_matrix_md(claims: list[dict[str, str]]) -> str:
        """Tao bang kiem chung thong tin (Claim | Status | Source) tu danh sach claims."""
        lines = ["| Claim | Verdict | Source |", "| --- | --- | --- |"]
        for c in claims:
            lines.append(f"| {c.get('claim','')} | {c.get('verdict','Unverified')} | {c.get('source','')} |")
        return "\n".join(lines)

    @mcp.tool()
    def res_q3_competitor_matrix_md(competitors: list[str], features: list[str]) -> str:
        """Tao khung bang so sanh doi thu canh tranh Markdown."""
        hdr = "| Feature | " + " | ".join(competitors) + " |"
        sep = "| --- | " + " | ".join(["---"] * len(competitors)) + " |"
        body = [f"| {ft} | " + " | ".join(["TBD"] * len(competitors)) + " |" for ft in features]
        return "\n".join([hdr, sep] + body)

    @mcp.tool()
    def res_q3_okr_template_md(objective: str, key_results: list[str]) -> str:
        """Tao khung muc tieu OKR Markdown (Objective + Key Results)."""
        krs = "\n".join(f"- [ ] KR{i}: {kr}" for i, kr in enumerate(key_results, 1))
        return f"## Objective: {objective}\n{krs}\n"

    @mcp.tool()
    def res_q3_smart_goal_checker(goal_text: str) -> dict[str, bool]:
        """Kiem tra nhanh muc tieu co dau hieu so lieu (Measurable) va moc thoi gian (Time-bound) khong."""
        has_num = bool(re.search(r"\d+", goal_text))
        has_time = bool(re.search(r"\b(day|week|month|quarter|year|q[1-4]|202\d|ngay|tuan|thang|nam)\b", goal_text, flags=re.I))
        return {"has_measurable_number": has_num, "has_timeframe": has_time, "length_ok": len(goal_text.split()) >= 5}

    @mcp.tool()
    def res_q3_unit_convert_area(value: float, from_unit: str = "m2") -> dict[str, float]:
        """Quy doi dien tich giua m2, km2, ha, sqft, acre."""
        to_m2 = {"m2": 1.0, "km2": 1e6, "ha": 10000.0, "sqft": 0.092903, "acre": 4046.856}
        m2 = value * to_m2.get(from_unit.lower(), 1.0)
        return {k: round(m2 / f, 6) for k, f in to_m2.items()}

    @mcp.tool()
    def res_q3_unit_convert_speed(value: float, from_unit: str = "kmh") -> dict[str, float]:
        """Quy doi toc do giua km/h, m/s, mph, knots."""
        to_ms = {"ms": 1.0, "kmh": 1 / 3.6, "mph": 0.44704, "knots": 0.514444}
        ms = value * to_ms.get(from_unit.lower(), 1.0)
        return {k: round(ms / f, 4) for k, f in to_ms.items()}

    @mcp.tool()
    def res_q3_unit_convert_energy(value: float, from_unit: str = "kwh") -> dict[str, float]:
        """Quy doi nang luong giua Joule (j), kJ, kcal, kWh, BTU."""
        to_j = {"j": 1.0, "kj": 1000.0, "kcal": 4184.0, "kwh": 3_600_000.0, "btu": 1055.06}
        j = value * to_j.get(from_unit.lower(), 1.0)
        return {k: round(j / f, 6) for k, f in to_j.items()}

    @mcp.tool()
    def res_q3_unit_convert_pressure(value: float, from_unit: str = "bar") -> dict[str, float]:
        """Quy doi ap suat giua Pa, kPa, bar, atm, psi."""
        to_pa = {"pa": 1.0, "kpa": 1000.0, "bar": 100000.0, "atm": 101325.0, "psi": 6894.757}
        pa = value * to_pa.get(from_unit.lower(), 1.0)
        return {k: round(pa / f, 6) for k, f in to_pa.items()}

    @mcp.tool()
    def res_q3_electricity_cost_calc(watts: float, hours_per_day: float, days: int = 30, price_per_kwh: float = 0.12) -> dict[str, float]:
        """Tinh dien nang tieu thu (kWh) va chi phi dien cho thiet bi/server."""
        kwh = (watts / 1000.0) * hours_per_day * days
        return {"kwh": round(kwh, 3), "estimated_cost": round(kwh * price_per_kwh, 2)}

    @mcp.tool()
    def res_q3_cloud_storage_cost_est(gb: float, price_per_gb_month: float = 0.023, egress_gb: float = 0.0, egress_price: float = 0.09) -> dict[str, float]:
        """Uoc tinh chi phi luu tru Cloud (S3/GCS/R2) hang thang va hang nam."""
        monthly = gb * price_per_gb_month + egress_gb * egress_price
        return {"monthly_usd": round(monthly, 2), "annual_usd": round(monthly * 12, 2)}

    @mcp.tool()
    def res_q3_llm_token_cost_est(input_tokens: int, output_tokens: int, in_per_1m_usd: float = 0.30, out_per_1m_usd: float = 2.50) -> dict[str, float]:
        """Tinh chi phi API LLM theo so luong input/output tokens."""
        c_in = (input_tokens / 1_000_000) * in_per_1m_usd
        c_out = (output_tokens / 1_000_000) * out_per_1m_usd
        return {"input_usd": round(c_in, 6), "output_usd": round(c_out, 6), "total_usd": round(c_in + c_out, 6)}

    @mcp.tool()
    def res_q3_sla_downtime_budget(sla_percent: float = 99.9) -> dict[str, float]:
        """Tinh thoi gian downtime cho phep (phut/thang va gio/nam) theo SLA (VD: 99.9, 99.99)."""
        down_frac = max(0.0, 1.0 - sla_percent / 100.0)
        return {"sla_percent": sla_percent, "downtime_mins_per_month": round(down_frac * 43800, 2), "downtime_hours_per_year": round(down_frac * 8760, 2)}

    @mcp.tool()
    def res_q3_fibonacci_sequence(n: int = 12) -> list[int]:
        """Sinh day N so Fibonacci dau tien."""
        k = max(1, min(n, 60))
        seq = [0, 1]
        while len(seq) < k:
            seq.append(seq[-1] + seq[-2])
        return seq[:k]

    @mcp.tool()
    def res_q3_gcd_lcm_list(numbers: list[int]) -> dict[str, int]:
        """Tinh uoc chung lon nhat (GCD) va boi chung nho nhat (LCM) cua mang so nguyen."""
        nums = [abs(int(x)) for x in numbers if int(x) != 0]
        if not nums:
            return {"gcd": 0, "lcm": 0}
        return {"gcd": math.gcd(*nums), "lcm": math.lcm(*nums)}

    @mcp.tool()
    def res_q3_research_source_credibility_rubric() -> list[dict[str, str]]:
        """Tra ve tieu chi danh gia do tin cay nguon tin CRAAP cho nghien cuu."""
        return [
            {"criterion": "Currency", "check": "Publication/update date and relevance to current state"},
            {"criterion": "Relevance", "check": "Direct alignment with research question and audience"},
            {"criterion": "Authority", "check": "Author/organization credentials and peer-review status"},
            {"criterion": "Accuracy", "check": "Evidence, citations, reproducibility, and corroboration"},
            {"criterion": "Purpose", "check": "Objective reporting vs commercial/ideological bias"},
        ]

import math
import statistics


def register_quant_strategy_tools(mcp):
    @mcp.tool()
    def res_calc_irr_approx(cash_flows: list[float]) -> dict:
        """Uoc tinh ty suat hoan von noi bo (IRR %) tu chuoi dong tien qua cac nam."""
        if len(cash_flows) < 2:
            raise ValueError("Can it nhat 2 ky dong tien.")
        lo, hi = -0.99, 5.0
        for _ in range(100):
            mid = (lo + hi) / 2
            npv = sum(cf / ((1 + mid) ** t) for t, cf in enumerate(cash_flows))
            if npv > 0:
                lo = mid
            else:
                hi = mid
        return {"irr_percent": round(((lo + hi) / 2) * 100.0, 3)}

    @mcp.tool()
    def res_calc_ebitda_margin(ebitda: float, revenue: float) -> dict:
        """Tinh bien loi nhuan EBITDA (%)."""
        if revenue == 0:
            raise ValueError("revenue phai khac 0.")
        return {"ebitda": ebitda, "revenue": revenue, "ebitda_margin_percent": round((ebitda / revenue) * 100.0, 2)}

    @mcp.tool()
    def res_calc_working_capital(current_assets: float, current_liabilities: float) -> dict:
        """Tinh von luu dong (Working Capital) va he so thanh toan hien hanh (Current Ratio)."""
        wc = current_assets - current_liabilities
        ratio = current_assets / current_liabilities if current_liabilities else None
        return {"working_capital": round(wc, 2), "current_ratio": round(ratio, 3) if ratio is not None else None}

    @mcp.tool()
    def res_calc_burn_rate_runway(cash_balance: float, monthly_revenue: float, monthly_expenses: float) -> dict:
        """Tinh toc do dot tien rong (Net Burn Rate) va so thang con lai (Runway) cho startup."""
        net_burn = monthly_expenses - monthly_revenue
        runway = (cash_balance / net_burn) if net_burn > 0 else None
        return {"net_burn_monthly": round(net_burn, 2), "profitable": net_burn <= 0, "runway_months": round(runway, 1) if runway else None}

    @mcp.tool()
    def res_calc_rule_of_40(revenue_growth_percent: float, profit_margin_percent: float) -> dict:
        """Tinh chi so Rule of 40 cho doanh nghiep SaaS (Tang truong doanh thu % + Bien loi nhuan %)."""
        score = revenue_growth_percent + profit_margin_percent
        return {"score": round(score, 2), "meets_rule_of_40": score >= 40.0}

    @mcp.tool()
    def res_calc_churn_retention_curve(monthly_churn_percent: float, months: int = 12) -> list[dict]:
        """Mo phong duong cong giu chan khach hang (Retention %) qua N thang theo ty le roi bo hang thang."""
        ret_rate = 1.0 - (monthly_churn_percent / 100.0)
        return [{"month": m, "retained_percent": round((ret_rate ** m) * 100.0, 2)} for m in range(1, max(1, min(months, 36)) + 1)]

    @mcp.tool()
    def res_calc_conversion_funnel(stages: list[dict]) -> list[dict]:
        """Phan tich pheu chuyen doi (Funnel): tinh ty le chuyen doi tung buoc va tong the tu [{name, count}]."""
        if not stages:
            return []
        first = float(stages[0].get("count", 0)) or 1.0
        out = []
        prev = first
        for idx, st in enumerate(stages):
            cnt = float(st.get("count", 0))
            step_pct = 100.0 if idx == 0 else (round(cnt * 100.0 / prev, 2) if prev else 0.0)
            overall_pct = round(cnt * 100.0 / first, 2)
            out.append({"stage": st.get("name", f"Stage {idx+1}"), "count": cnt, "step_conversion_pct": step_pct, "overall_pct": overall_pct})
            prev = cnt
        return out

    @mcp.tool()
    def res_calc_roas_and_cpa(ad_spend: float, revenue_from_ads: float, conversions: int) -> dict:
        """Tinh ROAS (Return on Ad Spend) va CPA (Cost Per Acquisition) cho chien dich marketing."""
        roas = (revenue_from_ads / ad_spend) if ad_spend > 0 else 0.0
        cpa = (ad_spend / conversions) if conversions > 0 else None
        return {"roas": round(roas, 3), "cpa": round(cpa, 2) if cpa is not None else None}

    @mcp.tool()
    def res_calc_ctr_cpc_cpm(impressions: int, clicks: int, spend: float) -> dict:
        """Tinh CTR (%), CPC va CPM cho chien dich quang cao."""
        ctr = (clicks * 100.0 / impressions) if impressions > 0 else 0.0
        cpc = (spend / clicks) if clicks > 0 else None
        cpm = (spend * 1000.0 / impressions) if impressions > 0 else None
        return {"ctr_percent": round(ctr, 3), "cpc": round(cpc, 3) if cpc is not None else None, "cpm": round(cpm, 3) if cpm is not None else None}

    @mcp.tool()
    def res_calc_eoq_inventory(annual_demand: float, ordering_cost: float, holding_cost_per_unit: float) -> dict:
        """Tinh luong dat hang kinh te toi uu (EOQ - Economic Order Quantity) cho quan tri ton kho."""
        if holding_cost_per_unit <= 0:
            raise ValueError("holding_cost_per_unit phai > 0.")
        eoq = math.sqrt((2 * annual_demand * ordering_cost) / holding_cost_per_unit)
        orders_per_year = annual_demand / eoq if eoq > 0 else 0.0
        return {"eoq_units": round(eoq, 1), "orders_per_year": round(orders_per_year, 2)}

    @mcp.tool()
    def res_calc_safety_stock(max_daily_sales: float, max_lead_days: float, avg_daily_sales: float, avg_lead_days: float) -> dict:
        """Tinh muc ton kho an toan (Safety Stock) va diem dat hang lai (Reorder Point)."""
        ss = (max_daily_sales * max_lead_days) - (avg_daily_sales * avg_lead_days)
        rop = (avg_daily_sales * avg_lead_days) + ss
        return {"safety_stock": round(max(0.0, ss), 1), "reorder_point": round(max(0.0, rop), 1)}

    @mcp.tool()
    def res_calc_weighted_average(values: list[float], weights: list[float]) -> dict:
        """Tinh trung binh cong co trong so (Weighted Average)."""
        if len(values) != len(weights) or not values:
            raise ValueError("values va weights phai co cung do dai va khong rong.")
        sw = sum(weights)
        if sw == 0:
            raise ValueError("Tong weights phai khac 0.")
        return {"weighted_average": round(sum(v * w for v, w in zip(values, weights)) / sw, 4)}

    @mcp.tool()
    def res_calc_geometric_mean(values: list[float]) -> dict:
        """Tinh trung binh nhan (Geometric Mean) cho danh sach so duong."""
        return {"geometric_mean": round(statistics.geometric_mean(values), 4)}

    @mcp.tool()
    def res_calc_harmonic_mean(values: list[float]) -> dict:
        """Tinh trung binh dieu hoa (Harmonic Mean) cho danh sach so duong (VD: toc do trung binh, F1-score)."""
        return {"harmonic_mean": round(statistics.harmonic_mean(values), 4)}

    @mcp.tool()
    def res_calc_standard_error(values: list[float]) -> dict:
        """Tinh sai so chuan cua trung binh (SEM - Standard Error of the Mean)."""
        if len(values) < 2:
            raise ValueError("Can it nhat 2 gia tri.")
        sd = statistics.stdev(values)
        return {"mean": round(statistics.mean(values), 4), "std": round(sd, 4), "sem": round(sd / math.sqrt(len(values)), 4)}

    @mcp.tool()
    def res_calc_confidence_interval(values: list[float], confidence_level: int = 95) -> dict:
        """Tinh khoang tin cay (Confidence Interval 90/95/99%) cho gia tri trung binh mau."""
        if len(values) < 2:
            raise ValueError("Can it nhat 2 gia tri.")
        z_map = {90: 1.645, 95: 1.96, 99: 2.576}
        z = z_map.get(confidence_level, 1.96)
        m = statistics.mean(values)
        sem = statistics.stdev(values) / math.sqrt(len(values))
        margin = z * sem
        return {"mean": round(m, 4), "lower": round(m - margin, 4), "upper": round(m + margin, 4), "margin_of_error": round(margin, 4)}

    @mcp.tool()
    def res_calc_pearson_two_lists(x: list[float], y: list[float]) -> dict:
        """Tinh he so tuong quan Pearson r giua 2 danh sach so truc tiep."""
        if len(x) != len(y) or len(x) < 2:
            raise ValueError("x va y phai co cung do dai >= 2.")
        mx, my = statistics.mean(x), statistics.mean(y)
        num = sum((a - mx) * (b - my) for a, b in zip(x, y))
        den = math.sqrt(sum((a - mx) ** 2 for a in x) * sum((b - my) ** 2 for b in y))
        r = num / den if den else 0.0
        return {"pearson_r": round(r, 4), "r_squared": round(r ** 2, 4)}

    @mcp.tool()
    def res_calc_linear_interpolation(x0: float, y0: float, x1: float, y1: float, x: float) -> dict:
        """Noi suy tuyen tinh gia tri y tai diem x giua (x0, y0) va (x1, y1)."""
        if x1 == x0:
            raise ValueError("x1 phai khac x0.")
        y = y0 + (x - x0) * (y1 - y0) / (x1 - x0)
        return {"x": x, "y": round(y, 6)}

    @mcp.tool()
    def res_calc_prime_factors(n: int) -> list[int]:
        """Phan tich mot so nguyen duong thanh thua so nguyen to."""
        num = abs(int(n))
        factors = []
        d = 2
        while d * d <= num:
            while num % d == 0:
                factors.append(d)
                num //= d
            d += 1
        if num > 1:
            factors.append(num)
        return factors

    @mcp.tool()
    def res_calc_combinations_permutations(n: int, k: int) -> dict:
        """Tinh to hop C(n, k) va chinh hop P(n, k)."""
        return {"n": n, "k": k, "combinations_C": math.comb(n, k), "permutations_P": math.perm(n, k)}

    @mcp.tool()
    def res_generate_pestle_md(subject: str) -> str:
        """Sinh khung phan tich moi truong vi mo PESTLE (Political, Economic, Social, Tech, Legal, Environmental)."""
        return (
            f"# PESTLE Analysis: {subject}\n\n"
            "- **Political**: Chinh sach, quy dinh nha nuoc.\n"
            "- **Economic**: Lai suat, ty gia, tang truong thi truong.\n"
            "- **Social**: Xu huong nguoi dung, nhan khau hoc.\n"
            "- **Technological**: AI, tu dong hoa, ha tang cloud.\n"
            "- **Legal**: Bao ve du lieu ca nhan, ban quyen, tuan thu.\n"
            "- **Environmental**: Tieu chuan xanh, nang luong ben vung.\n"
        )

    @mcp.tool()
    def res_generate_porters_five_forces_md(industry: str) -> str:
        """Sinh khung phan tich 5 ap luc canh tranh (Porter's Five Forces) cho mot nganh hang."""
        return (
            f"# Porter's Five Forces: {industry}\n\n"
            "1. **Competitive Rivalry**: Muc do canh tranh giua cac doi thu hien tai.\n"
            "2. **Threat of New Entrants**: Rao can gia nhap thi truong.\n"
            "3. **Bargaining Power of Suppliers**: Quyen thuong luong cua nha cung cap.\n"
            "4. **Bargaining Power of Buyers**: Quyen thuong luong cua khach hang.\n"
            "5. **Threat of Substitutes**: Nguy co san pham/cong nghe thay the.\n"
        )

    @mcp.tool()
    def res_generate_raci_matrix_md(tasks: list[str], roles: list[str]) -> str:
        """Sinh khung ma tran phan cong trach nhiem RACI (Responsible, Accountable, Consulted, Informed) dang Markdown."""
        header = "| Task | " + " | ".join(roles) + " |"
        sep = "|---|" + "|".join(["---"] * len(roles)) + "|"
        body = "\n".join(f"| {t} | " + " | ".join(["TBD"] * len(roles)) + " |" for t in tasks)
        return f"# RACI Matrix\n\n{header}\n{sep}\n{body}\n"

    @mcp.tool()
    def res_generate_risk_register_md(project_name: str, risks: list[dict]) -> str:
        """Tao bang dang ky rui ro (Risk Register) Markdown tu [{risk, likelihood, impact, mitigation}]."""
        lines = [f"# Risk Register: {project_name}", "", "| Risk | Likelihood | Impact | Mitigation |", "|---|---|---|---|"]
        for r in risks:
            lines.append(f"| {r.get('risk', '')} | {r.get('likelihood', '')} | {r.get('impact', '')} | {r.get('mitigation', '')} |")
        return "\n".join(lines) + "\n"

    @mcp.tool()
    def res_generate_executive_memo_md(title: str, background: str, recommendation: str, next_steps: list[str]) -> str:
        """Sinh ban ghi nho dieu hanh (Executive Memo) 1 trang chuan Markdown."""
        steps = "\n".join(f"1. {s}" for s in next_steps)
        return f"# Executive Memo: {title}\n\n## Background\n{background}\n\n## Recommendation\n{recommendation}\n\n## Next Steps\n{steps}\n"

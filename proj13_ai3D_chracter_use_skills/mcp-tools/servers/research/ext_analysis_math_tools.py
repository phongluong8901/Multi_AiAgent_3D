import math
import re
import statistics
from collections import Counter


def register_ext_analysis_math_tools(mcp):
    # 1-15: Financial & Business Calculators
    @mcp.tool()
    def res_calc_rule_of_72(annual_rate_percent: float) -> dict:
        """Tinh so nam nhan doi von theo quy tac 72."""
        if annual_rate_percent <= 0:
            raise ValueError("annual_rate_percent phai > 0.")
        return {"rate_percent": annual_rate_percent, "years_to_double_approx": round(72.0 / annual_rate_percent, 2), "exact_years": round(math.log(2) / math.log(1 + annual_rate_percent / 100.0), 2)}

    @mcp.tool()
    def res_calc_simple_interest(principal: float, annual_rate_percent: float, years: float) -> dict:
        """Tinh lai don (Simple Interest) va tong so tien cuoi ky."""
        interest = principal * (annual_rate_percent / 100.0) * years
        return {"principal": principal, "interest": round(interest, 2), "total": round(principal + interest, 2)}

    @mcp.tool()
    def res_calc_inflation_adjusted(amount: float, annual_inflation_percent: float, years: float) -> dict:
        """Tinh suc mua thuc te cua so tien sau N nam chiu lam phat."""
        real_val = amount / ((1 + annual_inflation_percent / 100.0) ** years)
        return {"nominal_amount": amount, "real_purchasing_power": round(real_val, 2), "value_lost": round(amount - real_val, 2)}

    @mcp.tool()
    def res_calc_vat_tax(amount: float, vat_percent: float = 10.0, inclusive: bool = False) -> dict:
        """Tinh thue VAT (truoc thue -> sau thue hoac tach VAT tu gia da bao gom thue)."""
        r = vat_percent / 100.0
        if inclusive:
            net = amount / (1 + r)
            tax = amount - net
            gross = amount
        else:
            net = amount
            tax = amount * r
            gross = amount + tax
        return {"net_amount": round(net, 2), "vat_amount": round(tax, 2), "gross_amount": round(gross, 2)}

    @mcp.tool()
    def res_calc_discount_price(original_price: float, discount_percent: float) -> dict:
        """Tinh gia sau giam gia va so tien tiet kiem duoc."""
        saved = original_price * (discount_percent / 100.0)
        return {"original": original_price, "discount_percent": discount_percent, "saved": round(saved, 2), "final_price": round(original_price - saved, 2)}

    @mcp.tool()
    def res_calc_hourly_to_annual_salary(hourly_rate: float, hours_per_week: float = 40.0, weeks_per_year: float = 52.0) -> dict:
        """Quy doi muc luong theo gio sang thu nhap thang va nam."""
        annual = hourly_rate * hours_per_week * weeks_per_year
        return {"hourly": hourly_rate, "weekly": round(hourly_rate * hours_per_week, 2), "monthly": round(annual / 12.0, 2), "annual": round(annual, 2)}

    @mcp.tool()
    def res_calc_arr_mrr(monthly_subscribers: int, price_per_month: float) -> dict:
        """Tinh doanh thu dinh ky hang thang (MRR) va hang nam (ARR) cho SaaS."""
        mrr = monthly_subscribers * price_per_month
        return {"mrr": round(mrr, 2), "arr": round(mrr * 12.0, 2)}

    @mcp.tool()
    def res_calc_nps_score(promoters: int, passives: int, detractors: int) -> dict:
        """Tinh chi so hai long khach hang NPS (Net Promoter Score, -100..+100)."""
        total = promoters + passives + detractors
        if total <= 0:
            raise ValueError("Tong so phan hoi phai > 0.")
        nps = ((promoters - detractors) / total) * 100.0
        return {"total_responses": total, "promoters_pct": round(promoters * 100 / total, 1), "detractors_pct": round(detractors * 100 / total, 1), "nps": round(nps, 1)}

    @mcp.tool()
    def res_calc_csat_score(satisfied_count: int, total_responses: int) -> dict:
        """Tinh chi so hai long khach hang CSAT (%)."""
        if total_responses <= 0:
            raise ValueError("total_responses phai > 0.")
        return {"csat_percent": round(satisfied_count * 100.0 / total_responses, 2)}

    @mcp.tool()
    def res_calc_dau_mau_stickiness(dau: int, mau: int) -> dict:
        """Tinh chi so gan ket nguoi dung DAU/MAU Stickiness (%)."""
        if mau <= 0:
            raise ValueError("mau phai > 0.")
        return {"dau": dau, "mau": mau, "stickiness_percent": round(dau * 100.0 / mau, 2)}

    @mcp.tool()
    def res_calc_viral_k_factor(invites_per_user: float, conversion_rate_percent: float) -> dict:
        """Tinh he so lan truyen tu nhien K-Factor cho tang truong san pham."""
        k = invites_per_user * (conversion_rate_percent / 100.0)
        return {"k_factor": round(k, 3), "viral_growth": k > 1.0}

    @mcp.tool()
    def res_calc_cloud_cost_estimate(vcpus: int, ram_gb: float, storage_gb: float, hours_per_month: float = 730.0) -> dict:
        """Uoc tinh chi phi ha tang Cloud co ban (USD/thang) theo vCPU, RAM va SSD."""
        cpu_cost = vcpus * 0.03 * hours_per_month
        ram_cost = ram_gb * 0.004 * hours_per_month
        disk_cost = storage_gb * 0.10
        return {"estimated_monthly_usd": round(cpu_cost + ram_cost + disk_cost, 2), "compute_usd": round(cpu_cost + ram_cost, 2), "storage_usd": round(disk_cost, 2)}

    @mcp.tool()
    def res_calc_llm_token_cost(input_tokens: int, output_tokens: int, input_price_per_1m: float = 0.10, output_price_per_1m: float = 0.40) -> dict:
        """Tinh chi phi goi LLM API (USD) theo so input/output tokens va don gia moi 1 trieu token."""
        in_c = (input_tokens / 1_000_000.0) * input_price_per_1m
        out_c = (output_tokens / 1_000_000.0) * output_price_per_1m
        return {"input_cost_usd": round(in_c, 6), "output_cost_usd": round(out_c, 6), "total_cost_usd": round(in_c + out_c, 6)}

    @mcp.tool()
    def res_calc_sla_downtime_budget(sla_percent: float = 99.9) -> dict:
        """Tinh ngan sach thoi gian gian doan toi da (downtime/thang, nam) theo muc SLA (99.9%, 99.95%, 99.99%)."""
        down_frac = max(0.0, 1.0 - sla_percent / 100.0)
        mins_year = 525600.0 * down_frac
        return {"sla_percent": sla_percent, "downtime_minutes_per_year": round(mins_year, 2), "downtime_minutes_per_month": round(mins_year / 12.0, 2), "downtime_seconds_per_day": round((86400.0 * down_frac), 2)}

    @mcp.tool()
    def res_calc_bandwidth_transfer_time(file_size_gb: float, speed_mbps: float) -> dict:
        """Tinh thoi gian truyen tai mot file dung luong GB theo bang thong Mbps."""
        if speed_mbps <= 0:
            raise ValueError("speed_mbps phai > 0.")
        seconds = (file_size_gb * 1024.0 * 8.0) / speed_mbps
        return {"file_size_gb": file_size_gb, "speed_mbps": speed_mbps, "seconds": round(seconds, 1), "minutes": round(seconds / 60.0, 2)}

    # 16-30: Math, Statistics & Science Utilities
    @mcp.tool()
    def res_math_variance_and_cv(values: list[float]) -> dict:
        """Tinh phuong sai (variance), do lech chuan va he so bien thien CV (%) cua danh sach so."""
        if len(values) < 2:
            raise ValueError("Can it nhat 2 gia tri.")
        m = statistics.mean(values)
        sd = statistics.stdev(values)
        return {"mean": round(m, 4), "variance": round(statistics.variance(values), 4), "std": round(sd, 4), "cv_percent": round((sd / m) * 100.0, 2) if m else None}

    @mcp.tool()
    def res_math_zscore_value(value: float, mean: float, std: float) -> dict:
        """Tinh Z-score va phan vi xap xi (CDF chuan) cho mot gia tri."""
        if std <= 0:
            raise ValueError("std phai > 0.")
        z = (value - mean) / std
        cdf = 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))
        return {"z_score": round(z, 4), "percentile": round(cdf * 100.0, 2)}

    @mcp.tool()
    def res_math_cosine_similarity(vec_a: list[float], vec_b: list[float]) -> dict:
        """Tinh do tuong dong Cosine (-1..1) giua 2 vector so (tien kiem thu embedding/ML)."""
        if len(vec_a) != len(vec_b) or not vec_a:
            raise ValueError("2 vector phai co cung chieu va khong rong.")
        dot = sum(a * b for a, b in zip(vec_a, vec_b))
        na = math.sqrt(sum(a * a for a in vec_a))
        nb = math.sqrt(sum(b * b for b in vec_b))
        return {"cosine_similarity": round(dot / (na * nb), 6) if na and nb else 0.0}

    @mcp.tool()
    def res_math_euclidean_distance(vec_a: list[float], vec_b: list[float]) -> dict:
        """Tinh khoang cach Euclid giua 2 vector so."""
        if len(vec_a) != len(vec_b) or not vec_a:
            raise ValueError("2 vector phai co cung chieu va khong rong.")
        dist = math.sqrt(sum((a - b) ** 2 for a, b in zip(vec_a, vec_b)))
        return {"euclidean_distance": round(dist, 6)}

    @mcp.tool()
    def res_math_softmax(logits: list[float]) -> list[float]:
        """Tinh ham Softmax chuyen danh sach logits sang phan phoi xac suat (tong = 1)."""
        if not logits:
            return []
        m = max(logits)
        exps = [math.exp(x - m) for x in logits]
        s = sum(exps)
        return [round(e / s, 6) for e in exps]

    @mcp.tool()
    def res_math_entropy_probs(probabilities: list[float]) -> dict:
        """Tinh Shannon Entropy (bits) cho mot phan phoi xac suat."""
        ent = -sum(p * math.log2(p) for p in probabilities if p > 0)
        return {"entropy_bits": round(ent, 6)}

    @mcp.tool()
    def res_math_confusion_matrix_metrics(tp: int, fp: int, fn: int, tn: int) -> dict:
        """Tinh Accuracy, Precision, Recall, F1-Score va Specificity tu ma tran nham lan (ML Evaluation)."""
        total = tp + fp + fn + tn
        acc = (tp + tn) / total if total else 0.0
        prec = tp / (tp + fp) if (tp + fp) else 0.0
        rec = tp / (tp + fn) if (tp + fn) else 0.0
        f1 = (2 * prec * rec) / (prec + rec) if (prec + rec) else 0.0
        spec = tn / (tn + fp) if (tn + fp) else 0.0
        return {"accuracy": round(acc, 4), "precision": round(prec, 4), "recall": round(rec, 4), "f1_score": round(f1, 4), "specificity": round(spec, 4)}

    @mcp.tool()
    def res_math_mae_rmse(actual: list[float], predicted: list[float]) -> dict:
        """Tinh MAE, MSE va RMSE cho mo hinh hoi quy (Regression Evaluation)."""
        if len(actual) != len(predicted) or not actual:
            raise ValueError("actual va predicted phai cung do dai va khong rong.")
        n = len(actual)
        mae = sum(abs(a - p) for a, p in zip(actual, predicted)) / n
        mse = sum((a - p) ** 2 for a, p in zip(actual, predicted)) / n
        return {"mae": round(mae, 6), "mse": round(mse, 6), "rmse": round(math.sqrt(mse), 6)}

    @mcp.tool()
    def res_math_gcd_lcm(a: int, b: int) -> dict:
        """Tinh Uoc chung lon nhat (GCD) va Boi chung nho nhat (LCM) cua 2 so nguyen."""
        return {"a": a, "b": b, "gcd": math.gcd(a, b), "lcm": math.lcm(a, b)}

    @mcp.tool()
    def res_math_quadratic_roots(a: float, b: float, c: float) -> dict:
        """Giai phuong trinh bac hai ax^2 + bx + c = 0."""
        if a == 0:
            raise ValueError("He so a phai khac 0.")
        delta = b * b - 4 * a * c
        if delta < 0:
            return {"delta": delta, "real_roots": False}
        s = math.sqrt(delta)
        return {"delta": delta, "real_roots": True, "x1": round((-b + s) / (2 * a), 6), "x2": round((-b - s) / (2 * a), 6)}

    @mcp.tool()
    def res_math_base_convert(number_str: str, from_base: int = 10, to_base: int = 16) -> dict:
        """Chuyen doi so nguyen giua cac he co so (2, 8, 10, 16)."""
        val = int(number_str.strip(), from_base)
        fmt = {2: bin(val), 8: oct(val), 10: str(val), 16: hex(val)}.get(to_base)
        if fmt is None:
            raise ValueError("to_base chi ho tro: 2, 8, 10, 16.")
        return {"input": number_str, "decimal": val, "result": fmt}

    @mcp.tool()
    def res_physics_ohms_law(voltage: float = 0.0, current: float = 0.0, resistance: float = 0.0) -> dict:
        """Tinh dinh luat Ohm (V = I * R) va cong suat P = V * I (nhap 2 trong 3 thong so)."""
        if voltage == 0 and current and resistance:
            voltage = current * resistance
        elif current == 0 and voltage and resistance:
            current = voltage / resistance
        elif resistance == 0 and voltage and current:
            resistance = voltage / current
        return {"voltage_V": round(voltage, 4), "current_A": round(current, 4), "resistance_Ohm": round(resistance, 4), "power_W": round(voltage * current, 4)}

    @mcp.tool()
    def res_convert_data_rate(value: float, from_unit: str = "Mbps", to_unit: str = "MBps") -> dict:
        """Chuyen doi toc do mang giua bps, Kbps, Mbps, Gbps, KBps, MBps, GBps."""
        to_bps = {"bps": 1, "kbps": 1e3, "mbps": 1e6, "gbps": 1e9, "kBps": 8e3, "mBps": 8e6, "gBps": 8e9}
        def norm(u: str) -> float:
            if u == "MBps":
                return 8e6
            if u == "KBps":
                return 8e3
            if u == "GBps":
                return 8e9
            return to_bps[u.lower()]
        res = value * norm(from_unit) / norm(to_unit)
        return {"value": value, "from": from_unit, "to": to_unit, "result": round(res, 6)}

    @mcp.tool()
    def res_convert_pressure(value: float, from_unit: str = "bar", to_unit: str = "psi") -> dict:
        """Chuyen doi don vi ap suat (pa, kpa, bar, atm, psi)."""
        to_pa = {"pa": 1.0, "kpa": 1000.0, "bar": 100000.0, "atm": 101325.0, "psi": 6894.757}
        fu, tu = from_unit.lower(), to_unit.lower()
        return {"result": round(value * to_pa[fu] / to_pa[tu], 4)}

    @mcp.tool()
    def res_convert_energy(value: float, from_unit: str = "kwh", to_unit: str = "joule") -> dict:
        """Chuyen doi don vi nang luong (joule, kj, kcal, wh, kwh)."""
        to_j = {"joule": 1.0, "kj": 1000.0, "kcal": 4184.0, "wh": 3600.0, "kwh": 3_600_000.0}
        fu, tu = from_unit.lower(), to_unit.lower()
        return {"result": round(value * to_j[fu] / to_j[tu], 4)}

    # 31-50: Text/NLP Research Helpers & Document Generators
    @mcp.tool()
    def res_text_sentence_split(text: str, limit: int = 40) -> list[str]:
        """Tach van ban thanh danh sach tung cau rieng biet."""
        return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()][:limit]

    @mcp.tool()
    def res_text_top_sentences_extractive(text: str, top_n: int = 5) -> list[str]:
        """Tom tat trich xuat ngoai tuyen: chon N cau chua nhieu tu khoa quan trong nhat."""
        sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if len(s.strip()) > 20]
        if len(sents) <= top_n:
            return sents
        freq = Counter(w.lower() for w in re.findall(r"[a-zA-Z0-9\u00C0-\u1EF9]{4,}", text))
        scored = sorted(enumerate(sents), key=lambda x: sum(freq[w.lower()] for w in re.findall(r"[a-zA-Z0-9\u00C0-\u1EF9]{4,}", x[1])), reverse=True)
        picked = sorted(scored[:top_n], key=lambda x: x[0])
        return [s for _, s in picked]

    @mcp.tool()
    def res_text_find_repeated_phrases(text: str, min_count: int = 3) -> list[dict]:
        """Phat hien cac cum 3 tu bi lap lai nhieu lan trong bai viet/bao cao."""
        words = re.findall(r"[a-zA-Z0-9\u00C0-\u1EF9]+", text.lower())
        trigrams = Counter(" ".join(words[i : i + 3]) for i in range(len(words) - 2))
        return [{"phrase": p, "count": c} for p, c in trigrams.most_common(30) if c >= min_count]

    @mcp.tool()
    def res_text_extract_hashtags_mentions(text: str) -> dict:
        """Trich xuat tat ca #hashtag va @mention tu noi dung mang xa hoi/bai viet."""
        return {
            "hashtags": sorted(set(re.findall(r"#[a-zA-Z0-9_\u00C0-\u1EF9]+", text)))[:50],
            "mentions": sorted(set(re.findall(r"@[a-zA-Z0-9_.-]+", text)))[:50],
        }

    @mcp.tool()
    def res_text_clean_whitespace(text: str) -> str:
        """Lam sach khoang trang thua, tab va dong trong lien tiep trong tai lieu."""
        cleaned = re.sub(r"[ \t]+", " ", text)
        cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
        return cleaned.strip()

    @mcp.tool()
    def res_text_markdown_strip(markdown_text: str) -> str:
        """Loai bo cu phap Markdown (#, **, `, link) de lay van ban thuan tuy."""
        s = re.sub(r"```[\s\S]*?```", "", markdown_text)
        s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
        s = re.sub(r"[#*_`>~]", "", s)
        return re.sub(r"\n{3,}", "\n\n", s).strip()

    @mcp.tool()
    def res_text_count_headings_md(markdown_text: str) -> dict:
        """Dem so luong tieu de theo tung cap H1..H6 trong mot tai lieu Markdown."""
        counts = Counter(f"H{len(m.group(1))}" for m in re.finditer(r"^(#{1,6})\s+", markdown_text, re.M))
        return dict(sorted(counts.items()))

    @mcp.tool()
    def res_text_extract_markdown_links(markdown_text: str) -> list[dict]:
        """Trich xuat toan bo lien ket [text](url) tu mot tai lieu Markdown."""
        return [{"text": m.group(1), "url": m.group(2)} for m in re.finditer(r"\[([^\]]+)\]\((https?://[^)]+)\)", markdown_text)][:100]

    @mcp.tool()
    def res_text_extract_markdown_tables(markdown_text: str) -> int:
        """Dem so bang (tables) co trong mot tai lieu Markdown."""
        return len(re.findall(r"^\s*\|(?:---|\s*[-:]+\s*\|)+\s*$", markdown_text, re.M))

    @mcp.tool()
    def res_generate_ieee_citation(authors: str, title: str, venue: str, year: str) -> str:
        """Tao trich dan chuan IEEE cho bai bao ky thuat."""
        return f'{authors}, "{title}," *{venue}*, {year}.'

    @mcp.tool()
    def res_generate_mla_citation(author: str, title: str, container: str, year: str, url: str = "") -> str:
        """Tao trich dan chuan MLA cho bai viet/sach."""
        base = f'{author}. "{title}." *{container}*, {year}.'
        return f"{base} {url}".strip()

    @mcp.tool()
    def res_generate_research_hypothesis_md(topic: str, independent_var: str, dependent_var: str, null_h0: str, alt_h1: str) -> str:
        """Sinh khung gia thuyet nghien cuu khoa hoc (H0, H1, bien doc lap/phu thuoc)."""
        return (
            f"# Research Hypothesis: {topic}\n\n"
            f"- **Independent Variable**: {independent_var}\n"
            f"- **Dependent Variable**: {dependent_var}\n"
            f"- **Null Hypothesis (H0)**: {null_h0}\n"
            f"- **Alternative Hypothesis (H1)**: {alt_h1}\n"
        )

    @mcp.tool()
    def res_generate_experiment_log_md(experiment_name: str, model: str, params: dict, metrics: dict) -> str:
        """Sinh mau ghi chep thu nghiem ML/Data Science (Experiment Log) chuan Markdown."""
        p_md = "\n".join(f"- `{k}`: {v}" for k, v in params.items())
        m_md = "\n".join(f"- **{k}**: {v}" for k, v in metrics.items())
        return f"# Experiment: {experiment_name}\n\n- **Model**: `{model}`\n\n## Parameters\n{p_md}\n\n## Metrics\n{m_md}\n"

    @mcp.tool()
    def res_generate_competitor_table_md(competitors: list[dict]) -> str:
        """Tao bang phan tich doi thu canh tranh Markdown tu [{name, pricing, strength, weakness}]."""
        lines = ["# Competitor Analysis", "", "| Competitor | Pricing | Strength | Weakness |", "|---|---|---|---|"]
        for c in competitors:
            lines.append(f"| {c.get('name', '')} | {c.get('pricing', '')} | {c.get('strength', '')} | {c.get('weakness', '')} |")
        return "\n".join(lines) + "\n"

    @mcp.tool()
    def res_generate_user_persona_md(name: str, role: str, goals: list[str], pain_points: list[str]) -> str:
        """Sinh ho so chan dung nguoi dung (User Persona) chuan Product Research."""
        g_md = "\n".join(f"- {g}" for g in goals)
        p_md = "\n".join(f"- {p}" for p in pain_points)
        return f"# User Persona: {name} ({role})\n\n## Goals\n{g_md}\n\n## Pain Points\n{p_md}\n"

    @mcp.tool()
    def res_generate_rfc_design_doc_md(title: str, problem: str, proposal: str, alternatives: list[str]) -> str:
        """Sinh tai lieu thiet ke ky thuat (Engineering RFC / Design Doc) dang Markdown."""
        alt_md = "\n".join(f"- {a}" for a in alternatives)
        return f"# RFC: {title}\n\n## Problem Statement\n{problem}\n\n## Proposed Solution\n{proposal}\n\n## Alternatives Considered\n{alt_md}\n"

    @mcp.tool()
    def res_generate_postmortem_md(incident_title: str, impact: str, root_cause: str, action_items: list[str]) -> str:
        """Sinh bao cao hau su co (Blameless Postmortem) chuan SRE dang Markdown."""
        act_md = "\n".join(f"- [ ] {a}" for a in action_items)
        return f"# Postmortem: {incident_title}\n\n## Impact\n{impact}\n\n## Root Cause\n{root_cause}\n\n## Action Items\n{act_md}\n"

    @mcp.tool()
    def res_generate_faq_md(topic: str, qa_pairs: list[dict]) -> str:
        """Tao trang Cau hoi thuong gap (FAQ) Markdown tu danh sach [{q, a}]."""
        blocks = [f"### {item.get('q', '')}\n{item.get('a', '')}" for item in qa_pairs]
        return f"# FAQ: {topic}\n\n" + "\n\n".join(blocks) + "\n"

    @mcp.tool()
    def res_generate_changelog_entry_md(version: str, date_str: str, added: list[str], fixed: list[str]) -> str:
        """Tao muc Changelog theo chuan Keep a Changelog."""
        a_md = "\n".join(f"- {x}" for x in added)
        f_md = "\n".join(f"- {x}" for x in fixed)
        return f"## [{version}] - {date_str}\n\n### Added\n{a_md}\n\n### Fixed\n{f_md}\n"

    @mcp.tool()
    def res_generate_study_plan_md(subject: str, weeks: int = 4, topics: list[str] | None = None) -> str:
        """Tao khung ke hoach tu hoc theo tuan dang Markdown."""
        t_list = topics or [f"Module {i}" for i in range(1, weeks + 1)]
        lines = [f"# Study Plan: {subject} ({weeks} weeks)", ""]
        for i in range(weeks):
            tp = t_list[i] if i < len(t_list) else f"Review & Practice {i + 1}"
            lines.append(f"- [ ] **Week {i + 1}**: {tp}")
        return "\n".join(lines) + "\n"

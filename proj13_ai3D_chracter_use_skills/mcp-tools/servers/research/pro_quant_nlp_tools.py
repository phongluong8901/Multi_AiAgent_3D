import math
import re
import statistics
from collections import Counter
from typing import Any


def register_pro_quant_nlp_tools(mcp):
    @mcp.tool()
    def res_q2_descriptive_stats(values: list[float]) -> dict[str, Any]:
        """Tinh bo chi so thong ke mo ta day du (mean, median, stdev, min, max, range)."""
        if not values:
            return {"error": "empty_values"}
        s = sorted(values)
        return {
            "count": len(s),
            "sum": round(sum(s), 6),
            "mean": round(statistics.mean(s), 6),
            "median": round(statistics.median(s), 6),
            "stdev": round(statistics.stdev(s), 6) if len(s) > 1 else 0.0,
            "min": s[0],
            "max": s[-1],
            "range": round(s[-1] - s[0], 6),
        }

    @mcp.tool()
    def res_q2_percentiles(values: list[float], qs: list[float] | None = None) -> dict[str, float]:
        """Tinh cac moc phan vi (mac dinh P10, P25, P50, P75, P90, P95, P99)."""
        if not values:
            return {}
        s = sorted(values)
        targets = qs or [10, 25, 50, 75, 90, 95, 99]
        out = {}
        for q in targets:
            idx = (len(s) - 1) * (q / 100.0)
            lo, hi = int(math.floor(idx)), int(math.ceil(idx))
            val = s[lo] + (s[hi] - s[lo]) * (idx - lo)
            out[f"p{q}"] = round(val, 6)
        return out

    @mcp.tool()
    def res_q2_zscore_normalize(values: list[float]) -> list[float]:
        """Chuan hoa Z-score cho mot mang so."""
        if len(values) < 2:
            return [0.0 for _ in values]
        m = statistics.mean(values)
        sd = statistics.stdev(values) or 1.0
        return [round((x - m) / sd, 6) for x in values]

    @mcp.tool()
    def res_q2_minmax_normalize(values: list[float]) -> list[float]:
        """Chuan hoa Min-Max ve khoang [0, 1]."""
        if not values:
            return []
        lo, hi = min(values), max(values)
        span = (hi - lo) or 1.0
        return [round((x - lo) / span, 6) for x in values]

    @mcp.tool()
    def res_q2_pearson_correlation(x: list[float], y: list[float]) -> dict[str, Any]:
        """Tinh he so tuong quan Pearson r va R^2 giua 2 chuoi so."""
        n = min(len(x), len(y))
        if n < 2:
            return {"error": "need_at_least_2_points"}
        xs, ys = x[:n], y[:n]
        mx, my = statistics.mean(xs), statistics.mean(ys)
        num = sum((a - mx) * (b - my) for a, b in zip(xs, ys))
        den = math.sqrt(sum((a - mx) ** 2 for a in xs) * sum((b - my) ** 2 for b in ys))
        r = num / den if den else 0.0
        return {"n": n, "r": round(r, 6), "r_squared": round(r * r, 6)}

    @mcp.tool()
    def res_q2_simple_linear_regression(x: list[float], y: list[float]) -> dict[str, Any]:
        """Hoi quy tuyen tinh don y = slope * x + intercept."""
        n = min(len(x), len(y))
        if n < 2:
            return {"error": "need_at_least_2_points"}
        xs, ys = x[:n], y[:n]
        mx, my = statistics.mean(xs), statistics.mean(ys)
        den = sum((a - mx) ** 2 for a in xs)
        slope = sum((a - mx) * (b - my) for a, b in zip(xs, ys)) / den if den else 0.0
        intercept = my - slope * mx
        return {"slope": round(slope, 6), "intercept": round(intercept, 6)}

    @mcp.tool()
    def res_q2_moving_average(values: list[float], window: int = 3) -> list[float]:
        """Tinh trung binh truot (Simple Moving Average) voi cua so window."""
        w = max(1, min(window, len(values))) if values else 1
        return [round(sum(values[i : i + w]) / w, 6) for i in range(max(0, len(values) - w + 1))]

    @mcp.tool()
    def res_q2_exponential_moving_average(values: list[float], alpha: float = 0.3) -> list[float]:
        """Tinh trung binh truot ham mu (EMA)."""
        if not values:
            return []
        ema = [values[0]]
        for v in values[1:]:
            ema.append(alpha * v + (1 - alpha) * ema[-1])
        return [round(x, 6) for x in ema]

    @mcp.tool()
    def res_q2_cagr_calc(start_value: float, end_value: float, years: float) -> dict[str, Any]:
        """Tinh ty le tang truong kep hang nam (CAGR %)."""
        if start_value <= 0 or end_value <= 0 or years <= 0:
            return {"error": "positive_inputs_required"}
        cagr = (end_value / start_value) ** (1.0 / years) - 1.0
        return {"cagr_percent": round(cagr * 100, 4), "total_growth_percent": round((end_value / start_value - 1) * 100, 4)}

    @mcp.tool()
    def res_q2_compound_interest(principal: float, annual_rate_pct: float, years: float, compounds_per_year: int = 12) -> dict[str, Any]:
        """Tinh lai kep theo goc, lai suat nam, so nam va chu ky ghep lai."""
        r = annual_rate_pct / 100.0
        n = max(1, compounds_per_year)
        amount = principal * ((1 + r / n) ** (n * years))
        return {"final_amount": round(amount, 2), "interest_earned": round(amount - principal, 2)}

    @mcp.tool()
    def res_q2_loan_monthly_payment(principal: float, annual_rate_pct: float, months: int) -> dict[str, Any]:
        """Tinh khoan tra gop hang thang (PMT), tong tien tra va tong lai."""
        m = max(1, months)
        r = (annual_rate_pct / 100.0) / 12.0
        pmt = principal / m if r == 0 else principal * (r * (1 + r) ** m) / ((1 + r) ** m - 1)
        total = pmt * m
        return {"monthly_payment": round(pmt, 2), "total_payment": round(total, 2), "total_interest": round(total - principal, 2)}

    @mcp.tool()
    def res_q2_npv_calc(discount_rate_pct: float, cashflows: list[float]) -> dict[str, Any]:
        """Tinh gia tri hien tai rong (NPV) tu chuoi dong tien (CF0, CF1, ...)."""
        r = discount_rate_pct / 100.0
        npv = sum(cf / ((1 + r) ** t) for t, cf in enumerate(cashflows))
        return {"discount_rate_pct": discount_rate_pct, "npv": round(npv, 4)}

    @mcp.tool()
    def res_q2_payback_period(initial_investment: float, annual_cashflow: float) -> dict[str, Any]:
        """Tinh thoi gian hoan von don gian (nam va thang)."""
        if annual_cashflow <= 0:
            return {"error": "annual_cashflow_must_be_positive"}
        yrs = initial_investment / annual_cashflow
        return {"payback_years": round(yrs, 2), "payback_months": round(yrs * 12, 1)}

    @mcp.tool()
    def res_q2_breakeven_units(fixed_costs: float, unit_price: float, unit_variable_cost: float) -> dict[str, Any]:
        """Tinh san luong va doanh thu hoa von (Break-even Analysis)."""
        margin = unit_price - unit_variable_cost
        if margin <= 0:
            return {"error": "unit_price_must_exceed_variable_cost"}
        units = fixed_costs / margin
        return {"contribution_margin": round(margin, 2), "breakeven_units": math.ceil(units), "breakeven_revenue": round(units * unit_price, 2)}

    @mcp.tool()
    def res_q2_roi_and_roas(revenue: float, cost: float) -> dict[str, Any]:
        """Tinh chi so ROI (%) va ROAS tu doanh thu va chi phi."""
        if cost <= 0:
            return {"error": "cost_must_be_positive"}
        return {"profit": round(revenue - cost, 2), "roi_percent": round(((revenue - cost) / cost) * 100, 2), "roas": round(revenue / cost, 4)}

    @mcp.tool()
    def res_q2_saas_ltv_cac(arpu_monthly: float, gross_margin_pct: float, monthly_churn_pct: float, cac: float) -> dict[str, Any]:
        """Tinh LTV, ty le LTV/CAC va so thang hoan von CAC cho mo hinh SaaS."""
        churn = max(monthly_churn_pct / 100.0, 1e-6)
        ltv = (arpu_monthly * (gross_margin_pct / 100.0)) / churn
        return {
            "ltv": round(ltv, 2),
            "ltv_cac_ratio": round(ltv / max(cac, 1e-6), 2),
            "cac_payback_months": round(cac / max(arpu_monthly * (gross_margin_pct / 100.0), 1e-6), 2),
        }

    @mcp.tool()
    def res_q2_sample_size_proportion(margin_of_error: float = 0.05, confidence_z: float = 1.96, p: float = 0.5) -> dict[str, Any]:
        """Tinh co mau khao sat toi thieu cho ty le (Cochran formula)."""
        e = max(margin_of_error, 1e-4)
        n = (confidence_z ** 2 * p * (1 - p)) / (e ** 2)
        return {"required_sample_size": math.ceil(n), "margin_of_error": e, "confidence_z": confidence_z}

    @mcp.tool()
    def res_q2_bayes_theorem(prior: float, sensitivity: float, false_positive_rate: float) -> dict[str, Any]:
        """Tinh xac suat hau nghiem P(A|B) theo dinh ly Bayes."""
        denom = sensitivity * prior + false_positive_rate * (1 - prior)
        post = (sensitivity * prior) / denom if denom else 0.0
        return {"posterior_probability": round(post, 6), "evidence_probability": round(denom, 6)}

    @mcp.tool()
    def res_q2_shannon_entropy(probabilities: list[float]) -> dict[str, Any]:
        """Tinh Shannon Entropy (bit) cho mot phan phoi xac suat."""
        s = sum(probabilities)
        if s <= 0:
            return {"error": "invalid_probabilities"}
        ps = [p / s for p in probabilities if p > 0]
        h = -sum(p * math.log2(p) for p in ps)
        return {"entropy_bits": round(h, 6), "max_entropy_bits": round(math.log2(len(ps)), 6) if ps else 0.0}

    @mcp.tool()
    def res_q2_kl_divergence(p: list[float], q: list[float]) -> dict[str, Any]:
        """Tinh do phan ky Kullback-Leibler D_KL(P || Q) theo bit."""
        if len(p) != len(q) or not p:
            return {"error": "length_mismatch"}
        sp, sq = sum(p), sum(q)
        kl = sum((pi / sp) * math.log2((pi / sp) / max(qi / sq, 1e-12)) for pi, qi in zip(p, q) if pi > 0)
        return {"kl_divergence_bits": round(kl, 6)}

    @mcp.tool()
    def res_q2_cosine_similarity_vectors(a: list[float], b: list[float]) -> dict[str, Any]:
        """Tinh do tuong dong Cosine giua 2 vector so."""
        n = min(len(a), len(b))
        dot = sum(x * y for x, y in zip(a[:n], b[:n]))
        na = math.sqrt(sum(x * x for x in a[:n]))
        nb = math.sqrt(sum(y * y for y in b[:n]))
        sim = dot / (na * nb) if na and nb else 0.0
        return {"cosine_similarity": round(sim, 6), "dot_product": round(dot, 6)}

    @mcp.tool()
    def res_q2_euclidean_and_manhattan(a: list[float], b: list[float]) -> dict[str, Any]:
        """Tinh khoang cach Euclidean (L2) va Manhattan (L1) giua 2 vector."""
        n = min(len(a), len(b))
        l2 = math.sqrt(sum((x - y) ** 2 for x, y in zip(a[:n], b[:n])))
        l1 = sum(abs(x - y) for x, y in zip(a[:n], b[:n]))
        return {"euclidean_l2": round(l2, 6), "manhattan_l1": round(l1, 6)}

    @mcp.tool()
    def res_q2_softmax_scores(logits: list[float]) -> list[float]:
        """Chuyen mang logits sang phan phoi xac suat Softmax."""
        if not logits:
            return []
        m = max(logits)
        exps = [math.exp(x - m) for x in logits]
        s = sum(exps)
        return [round(e / s, 6) for e in exps]

    @mcp.tool()
    def res_q2_confusion_matrix_metrics(tp: int, fp: int, fn: int, tn: int) -> dict[str, Any]:
        """Tinh Accuracy, Precision, Recall, Specificity va F1-score tu ma tran nham lan."""
        total = max(1, tp + fp + fn + tn)
        prec = tp / max(1, tp + fp)
        rec = tp / max(1, tp + fn)
        spec = tn / max(1, tn + fp)
        f1 = (2 * prec * rec) / max(1e-9, prec + rec)
        return {
            "accuracy": round((tp + tn) / total, 4),
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "specificity": round(spec, 4),
            "f1_score": round(f1, 4),
        }

    @mcp.tool()
    def res_q2_text_jaccard_similarity(text_a: str, text_b: str) -> dict[str, Any]:
        """Tinh do tuong dong tap tu (Jaccard Similarity) giua 2 doan van ban."""
        sa = set(re.findall(r"\w+", text_a.lower()))
        sb = set(re.findall(r"\w+", text_b.lower()))
        union = sa | sb
        inter = sa & sb
        return {"jaccard": round(len(inter) / max(1, len(union)), 4), "shared_words": len(inter), "union_words": len(union)}

    @mcp.tool()
    def res_q2_text_ngram_freq(text: str, n: int = 2, top_k: int = 15) -> list[dict[str, Any]]:
        """Thong ke top N-gram (bigram/trigram) pho bien nhat trong van ban."""
        tokens = re.findall(r"\w+", text.lower())
        n = max(1, min(n, 5))
        grams = [" ".join(tokens[i : i + n]) for i in range(max(0, len(tokens) - n + 1))]
        return [{"ngram": g, "count": c} for g, c in Counter(grams).most_common(max(1, min(top_k, 50)))]

    @mcp.tool()
    def res_q2_text_keyword_density(text: str, keyword: str) -> dict[str, Any]:
        """Tinh mat do tu khoa (%) trong van ban cho nghien cuu SEO/noi dung."""
        words = re.findall(r"\w+", text.lower())
        kw = keyword.lower().strip()
        hits = len(re.findall(r"\b" + re.escape(kw) + r"\b", text.lower())) if kw else 0
        return {"total_words": len(words), "keyword_hits": hits, "density_percent": round((hits / max(1, len(words))) * 100, 3)}

    @mcp.tool()
    def res_q2_text_readability_flesch(text: str) -> dict[str, Any]:
        """Uoc tinh chi so de doc Flesch Reading Ease cho van ban tieng Anh."""
        sentences = [s for s in re.split(r"[.!?]+", text) if s.strip()]
        words = re.findall(r"[A-Za-z]+", text)
        syllables = sum(max(1, len(re.findall(r"[aeiouyAEIOUY]+", w))) for w in words)
        n_s, n_w = max(1, len(sentences)), max(1, len(words))
        score = 206.835 - 1.015 * (n_w / n_s) - 84.6 * (syllables / n_w)
        return {"sentences": n_s, "words": n_w, "syllables_est": syllables, "flesch_reading_ease": round(score, 2)}

    @mcp.tool()
    def res_q2_text_reading_time(text: str, wpm: int = 220) -> dict[str, Any]:
        """Uoc tinh thoi gian doc van ban (phut va giay)."""
        words = len(text.split())
        mins = words / max(50, wpm)
        return {"words": words, "minutes": round(mins, 2), "seconds": int(mins * 60)}

    @mcp.tool()
    def res_q2_text_extractive_lead_summary(text: str, max_sentences: int = 3) -> str:
        """Tom tat nhanh bang cach chon N cau giau thong tin nhat theo tan suat tu."""
        sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", text.strip()) if s.strip()]
        if len(sents) <= max_sentences:
            return " ".join(sents)
        freq = Counter(re.findall(r"\w{4,}", text.lower()))
        scored = [(sum(freq[w] for w in re.findall(r"\w{4,}", s.lower())), i, s) for i, s in enumerate(sents)]
        top = sorted(sorted(scored, reverse=True)[:max_sentences], key=lambda x: x[1])
        return " ".join(x[2] for x in top)

    @mcp.tool()
    def res_q2_text_extract_dates_and_years(text: str) -> dict[str, list[str]]:
        """Trich xuat cac moc ngay (YYYY-MM-DD, DD/MM/YYYY) va nam (1900-2099) trong van ban."""
        iso = re.findall(r"\b\d{4}-\d{2}-\d{2}\b", text)
        dmy = re.findall(r"\b\d{1,2}/\d{1,2}/\d{2,4}\b", text)
        years = sorted(set(re.findall(r"\b(?:19|20)\d{2}\b", text)))
        return {"iso_dates": iso[:50], "slash_dates": dmy[:50], "years": years[:50]}

    @mcp.tool()
    def res_q2_text_extract_acronyms(text: str) -> list[str]:
        """Trich xuat danh sach cac tu viet tat in hoa (VD: API, LLM, GDP, WHO)."""
        return sorted(set(re.findall(r"\b[A-Z]{2,8}\b", text)))[:100]

    @mcp.tool()
    def res_q2_format_citation_apa(authors: str, year: int, title: str, source: str, url: str = "") -> str:
        """Tao chuoi trich dan tai lieu chuan APA 7th."""
        base = f"{authors} ({year}). {title}. {source}."
        return f"{base} {url}".strip()

    @mcp.tool()
    def res_q2_format_citation_ieee(authors: str, title: str, source: str, year: int) -> str:
        """Tao chuoi trich dan tai lieu chuan IEEE."""
        return f'{authors}, "{title}," {source}, {year}.'

    @mcp.tool()
    def res_q2_format_citation_bibtex(cite_key: str, authors: str, title: str, year: int, venue: str) -> str:
        """Tao khoi trich dan BibTeX (@article) cho bai bao khoa hoc."""
        return f"@article{{{cite_key},\n  author = {{{authors}}},\n  title = {{{title}}},\n  journal = {{{venue}}},\n  year = {{{year}}}\n}}"

    @mcp.tool()
    def res_q2_weighted_decision_matrix(criteria_weights: dict[str, float], options_scores: dict[str, dict[str, float]]) -> list[dict[str, Any]]:
        """Xep hang cac phuong an theo ma tran quyet dinh co trong so."""
        w_sum = sum(criteria_weights.values()) or 1.0
        ranked = []
        for opt, scores in options_scores.items():
            total = sum((criteria_weights.get(c, 0.0) / w_sum) * scores.get(c, 0.0) for c in criteria_weights)
            ranked.append({"option": opt, "weighted_score": round(total, 4)})
        ranked.sort(key=lambda x: x["weighted_score"], reverse=True)
        return ranked

    @mcp.tool()
    def res_q2_rice_prioritization_score(reach: float, impact: float, confidence_pct: float, effort_person_months: float) -> dict[str, Any]:
        """Tinh diem uu tien tinh nang theo khung RICE (Reach * Impact * Confidence / Effort)."""
        score = (reach * impact * (confidence_pct / 100.0)) / max(effort_person_months, 0.01)
        return {"rice_score": round(score, 2)}

    @mcp.tool()
    def res_q2_eisenhower_classify(urgent: bool, important: bool) -> dict[str, str]:
        """Phan loai cong viec theo ma tran Eisenhower."""
        if urgent and important:
            return {"quadrant": "Q1", "action": "Do First"}
        if not urgent and important:
            return {"quadrant": "Q2", "action": "Schedule"}
        if urgent and not important:
            return {"quadrant": "Q3", "action": "Delegate"}
        return {"quadrant": "Q4", "action": "Eliminate"}

    @mcp.tool()
    def res_q2_haversine_distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> dict[str, float]:
        """Tinh khoang cach duong chim bay (km va dam) giua 2 toa do GPS."""
        r = 6371.0
        p1, p2 = math.radians(lat1), math.radians(lat2)
        dp, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
        a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        km = 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))
        return {"km": round(km, 3), "miles": round(km * 0.621371, 3)}

    @mcp.tool()
    def res_q2_unit_convert_temperature(value: float, from_unit: str = "C") -> dict[str, float]:
        """Quy doi nhiet do giua Celsius (C), Fahrenheit (F) va Kelvin (K)."""
        u = from_unit.upper()
        c = value if u == "C" else ((value - 32) * 5 / 9 if u == "F" else value - 273.15)
        return {"celsius": round(c, 3), "fahrenheit": round(c * 9 / 5 + 32, 3), "kelvin": round(c + 273.15, 3)}

    @mcp.tool()
    def res_q2_unit_convert_length(value: float, from_unit: str = "m") -> dict[str, float]:
        """Quy doi do dai giua m, km, cm, inch, ft, mile."""
        to_m = {"m": 1.0, "km": 1000.0, "cm": 0.01, "mm": 0.001, "inch": 0.0254, "ft": 0.3048, "mile": 1609.344}
        meters = value * to_m.get(from_unit.lower(), 1.0)
        return {k: round(meters / factor, 6) for k, factor in to_m.items()}

    @mcp.tool()
    def res_q2_unit_convert_weight(value: float, from_unit: str = "kg") -> dict[str, float]:
        """Quy doi khoi luong giua kg, g, mg, lb, oz, ton."""
        to_kg = {"kg": 1.0, "g": 0.001, "mg": 1e-6, "lb": 0.45359237, "oz": 0.02834952, "ton": 1000.0}
        kg = value * to_kg.get(from_unit.lower(), 1.0)
        return {k: round(kg / factor, 6) for k, factor in to_kg.items()}

    @mcp.tool()
    def res_q2_unit_convert_data_rate(mbps: float) -> dict[str, float]:
        """Quy doi bang thong mang tu Mbps sang MB/s, Gbps, KB/s."""
        return {"mbps": mbps, "mb_per_sec": round(mbps / 8.0, 4), "gbps": round(mbps / 1000.0, 4), "kb_per_sec": round(mbps * 125.0, 2)}

    @mcp.tool()
    def res_q2_bmi_and_bmr(weight_kg: float, height_cm: float, age: int = 30, sex: str = "male") -> dict[str, Any]:
        """Tinh chi so BMI va muc trao doi chat co ban BMR (Mifflin-St Jeor)."""
        h_m = max(height_cm / 100.0, 0.5)
        bmi = weight_kg / (h_m * h_m)
        bmr = 10 * weight_kg + 6.25 * height_cm - 5 * age + (5 if sex.lower() == "male" else -161)
        return {"bmi": round(bmi, 2), "bmr_kcal_day": round(bmr, 1)}

    @mcp.tool()
    def res_q2_quadratic_solver(a: float, b: float, c: float) -> dict[str, Any]:
        """Giai phuong trinh bac hai ax^2 + bx + c = 0."""
        if a == 0:
            return {"roots": [-c / b] if b != 0 else []}
        d = b * b - 4 * a * c
        if d > 0:
            return {"discriminant": d, "roots": [round((-b + math.sqrt(d)) / (2 * a), 6), round((-b - math.sqrt(d)) / (2 * a), 6)]}
        if d == 0:
            return {"discriminant": 0, "roots": [round(-b / (2 * a), 6)]}
        real, imag = round(-b / (2 * a), 6), round(math.sqrt(-d) / (2 * a), 6)
        return {"discriminant": d, "complex_roots": [f"{real}+{imag}i", f"{real}-{imag}i"]}

    @mcp.tool()
    def res_q2_prime_factorization(n: int) -> list[int]:
        """Phan tich mot so nguyen duong thanh thua so nguyen to."""
        num = abs(int(n))
        if num < 2:
            return []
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
    def res_q2_combinatorics_nCr_nPr(n: int, r: int) -> dict[str, int]:
        """Tinh to hop C(n, r) va chinh hop P(n, r)."""
        if r < 0 or n < 0 or r > n:
            return {"error": -1}
        return {"nCr": math.comb(n, r), "nPr": math.perm(n, r)}

    @mcp.tool()
    def res_q2_gini_coefficient(values: list[float]) -> dict[str, float]:
        """Tinh he so bat binh dang Gini (0 = binh dang tuyet doi, 1 = bat binh dang toi da)."""
        xs = sorted(max(0.0, v) for v in values)
        n = len(xs)
        tot = sum(xs)
        if n == 0 or tot == 0:
            return {"gini": 0.0}
        cum = sum((i + 1) * x for i, x in enumerate(xs))
        gini = (2 * cum) / (n * tot) - (n + 1) / n
        return {"gini": round(gini, 6)}

    @mcp.tool()
    def res_q2_herfindahl_hhi_index(market_shares_pct: list[float]) -> dict[str, Any]:
        """Tinh chi so tap trung thi truong HHI (Herfindahl-Hirschman Index)."""
        hhi = sum(s * s for s in market_shares_pct)
        level = "Unconcentrated" if hhi < 1500 else ("Moderately Concentrated" if hhi <= 2500 else "Highly Concentrated")
        return {"hhi": round(hhi, 2), "concentration": level}

    @mcp.tool()
    def res_q2_research_brief_template(topic: str, objectives: list[str], questions: list[str]) -> str:
        """Tao khung de cuong nghien cuu Markdown chuan (Topic, Objectives, Key Questions, Methodology)."""
        obj_md = "\n".join(f"- {o}" for o in objectives)
        q_md = "\n".join(f"1. {q}" for q in questions)
        return f"# Research Brief: {topic}\n\n## Objectives\n{obj_md}\n\n## Key Research Questions\n{q_md}\n\n## Methodology & Sources\n- Primary sources / Official APIs\n- Quantitative analysis & verification\n- Synthesis & actionable recommendations\n"

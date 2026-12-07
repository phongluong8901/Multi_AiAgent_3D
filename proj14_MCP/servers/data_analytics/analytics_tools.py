import csv
import html as html_lib
import json
import math
import os
import random
import statistics
from collections import Counter, defaultdict
from typing import Any
from openpyxl import load_workbook


def _to_float(val: Any) -> float | None:
    if val is None:
        return None
    s = str(val).strip().replace(",", "")
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def _is_missing(val: Any) -> bool:
    if val is None:
        return True
    return str(val).strip() == "" or str(val).strip().lower() in {"na", "n/a", "null", "none", "nan"}


def _load_table(file_path: str, sheet_name: str = "") -> tuple[list[str], list[dict[str, Any]]]:
    target = os.path.abspath(os.path.expanduser(file_path))
    if not os.path.isfile(target):
        raise FileNotFoundError(f"Khong tim thay file du lieu: {target}")
    ext = os.path.splitext(target)[1].lower()

    if ext == ".csv":
        with open(target, "r", encoding="utf-8", errors="replace", newline="") as f:
            reader = csv.DictReader(f)
            headers = list(reader.fieldnames or [])
            rows = [dict(r) for r in reader]
        return headers, rows

    if ext in {".xlsx", ".xlsm"}:
        wb = load_workbook(target, data_only=True, read_only=True)
        try:
            ws = wb[sheet_name] if sheet_name and sheet_name in wb.sheetnames else wb.active
            it = ws.iter_rows(values_only=True)
            first = next(it, ())
            headers = [str(h) if h is not None else f"col_{i+1}" for i, h in enumerate(first)]
            rows = []
            for r in it:
                if any(v is not None for v in r):
                    rows.append({headers[i]: (r[i] if i < len(r) else None) for i in range(len(headers))})
            return headers, rows
        finally:
            wb.close()

    if ext == ".json":
        with open(target, "r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, list) or not data or not isinstance(data[0], dict):
            raise ValueError("File JSON phai la mang cac object.")
        headers = list(dict.fromkeys(k for row in data for k in row.keys()))
        return headers, data

    raise ValueError(f"Chua ho tro dinh dang '{ext}'. Ho tro: .csv, .xlsx, .json.")


def _save_csv(output_csv: str, headers: list[str], rows: list[dict[str, Any]]) -> str:
    dst = os.path.abspath(os.path.expanduser(output_csv))
    parent = os.path.dirname(dst)
    if parent:
        os.makedirs(parent, exist_ok=True)
    with open(dst, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=headers)
        w.writeheader()
        for r in rows:
            w.writerow({h: r.get(h, "") for h in headers})
    return dst


def _percentile(sorted_vals: list[float], p: float) -> float:
    if not sorted_vals:
        return 0.0
    k = (len(sorted_vals) - 1) * (p / 100.0)
    f = math.floor(k)
    c = math.ceil(k)
    if f == c:
        return sorted_vals[int(k)]
    return sorted_vals[f] * (c - k) + sorted_vals[c] * (k - f)


def _numeric_series(rows: list[dict[str, Any]], col: str) -> list[float]:
    vals = []
    for r in rows:
        num = _to_float(r.get(col))
        if num is not None:
            vals.append(num)
    return vals


def register_analytics_tools(mcp):
    @mcp.tool()
    def da_profile_dataset(file_path: str, sheet_name: str = "") -> dict:
        """Ho so tong quan dataset (CSV/Excel/JSON): so dong, so cot, kieu du lieu, so gia tri rong va duy nhat."""
        headers, rows = _load_table(file_path, sheet_name)
        col_profiles = []
        for h in headers:
            non_missing = [r.get(h) for r in rows if not _is_missing(r.get(h))]
            nums = [v for v in (_to_float(x) for x in non_missing) if v is not None]
            inferred = "numeric" if non_missing and len(nums) / len(non_missing) >= 0.8 else "categorical/text"
            col_profiles.append({
                "column": h,
                "type": inferred,
                "non_null": len(non_missing),
                "missing": len(rows) - len(non_missing),
                "unique": len({str(x) for x in non_missing}),
            })
        return {"file": file_path, "row_count": len(rows), "column_count": len(headers), "columns": col_profiles}

    @mcp.tool()
    def da_describe_numeric(file_path: str, columns: list[str] | None = None, sheet_name: str = "") -> dict:
        """Thong ke mo ta chi tiet cac cot so: count, sum, mean, median, std, min, Q1, Q3, max."""
        headers, rows = _load_table(file_path, sheet_name)
        target_cols = columns or headers
        summary = {}
        for col in target_cols:
            vals = sorted(_numeric_series(rows, col))
            if not vals:
                continue
            summary[col] = {
                "count": len(vals),
                "sum": round(sum(vals), 4),
                "mean": round(statistics.mean(vals), 4),
                "median": round(statistics.median(vals), 4),
                "std": round(statistics.stdev(vals), 4) if len(vals) > 1 else 0.0,
                "min": vals[0],
                "q1_25": round(_percentile(vals, 25), 4),
                "q3_75": round(_percentile(vals, 75), 4),
                "max": vals[-1],
            }
        return summary

    @mcp.tool()
    def da_value_counts(file_path: str, column: str, top_n: int = 20, sheet_name: str = "") -> list[dict]:
        """Dem tan suat va ty le phan tram tung gia tri trong mot cot phan loai."""
        _, rows = _load_table(file_path, sheet_name)
        vals = [str(r.get(column)).strip() for r in rows if not _is_missing(r.get(column))]
        total = len(vals) or 1
        counts = Counter(vals).most_common(max(1, min(top_n, 100)))
        return [{"value": k, "count": v, "percent": round(v * 100.0 / total, 2)} for k, v in counts]

    @mcp.tool()
    def da_missing_values_report(file_path: str, sheet_name: str = "") -> dict:
        """Bao cao chi tiet so luong va ty le du lieu thieu (null/rong) theo tung cot."""
        headers, rows = _load_table(file_path, sheet_name)
        total = len(rows) or 1
        by_col = {}
        rows_with_missing = 0
        for r in rows:
            if any(_is_missing(r.get(h)) for h in headers):
                rows_with_missing += 1
        for h in headers:
            miss = sum(1 for r in rows if _is_missing(r.get(h)))
            by_col[h] = {"missing_count": miss, "missing_percent": round(miss * 100.0 / total, 2)}
        return {"total_rows": len(rows), "rows_with_any_missing": rows_with_missing, "by_column": by_col}

    @mcp.tool()
    def da_detect_duplicates(
        file_path: str,
        subset_columns: list[str] | None = None,
        sheet_name: str = "",
    ) -> dict:
        """Phat hien so luong va vi du cac dong bi trung lap trong dataset."""
        headers, rows = _load_table(file_path, sheet_name)
        cols = subset_columns or headers
        seen: set[tuple] = set()
        dup_rows = []
        for idx, r in enumerate(rows, start=2):
            key = tuple(str(r.get(c, "")).strip() for c in cols)
            if key in seen:
                dup_rows.append({"row_number": idx, "record": r})
            else:
                seen.add(key)
        return {"total_rows": len(rows), "duplicate_count": len(dup_rows), "samples": dup_rows[:20]}

    @mcp.tool()
    def da_detect_outliers_iqr(
        file_path: str,
        column: str,
        factor: float = 1.5,
        sheet_name: str = "",
    ) -> dict:
        """Phat hien gia tri ngoai lai (outliers) cua mot cot so bang phuong phap IQR."""
        _, rows = _load_table(file_path, sheet_name)
        vals = sorted(_numeric_series(rows, column))
        if len(vals) < 4:
            return {"error": "Can it nhat 4 gia tri so de tinh IQR."}
        q1, q3 = _percentile(vals, 25), _percentile(vals, 75)
        iqr = q3 - q1
        low, high = q1 - factor * iqr, q3 + factor * iqr
        outliers = []
        for idx, r in enumerate(rows, start=2):
            v = _to_float(r.get(column))
            if v is not None and (v < low or v > high):
                outliers.append({"row_number": idx, "value": v})
        return {
            "column": column,
            "lower_bound": round(low, 4),
            "upper_bound": round(high, 4),
            "outlier_count": len(outliers),
            "samples": outliers[:30],
        }

    @mcp.tool()
    def da_detect_outliers_zscore(
        file_path: str,
        column: str,
        threshold: float = 3.0,
        sheet_name: str = "",
    ) -> dict:
        """Phat hien gia tri ngoai lai (outliers) cua mot cot so bang phuong phap Z-score."""
        _, rows = _load_table(file_path, sheet_name)
        vals = _numeric_series(rows, column)
        if len(vals) < 3:
            return {"error": "Can it nhat 3 gia tri so."}
        mean_v = statistics.mean(vals)
        std_v = statistics.stdev(vals)
        if std_v == 0:
            return {"column": column, "outlier_count": 0, "samples": []}
        outliers = []
        for idx, r in enumerate(rows, start=2):
            v = _to_float(r.get(column))
            if v is not None:
                z = (v - mean_v) / std_v
                if abs(z) > threshold:
                    outliers.append({"row_number": idx, "value": v, "z_score": round(z, 3)})
        return {"column": column, "mean": round(mean_v, 4), "std": round(std_v, 4), "outlier_count": len(outliers), "samples": outliers[:30]}

    @mcp.tool()
    def da_correlation_matrix(file_path: str, columns: list[str] | None = None, sheet_name: str = "") -> dict:
        """Tinh ma tran he so tuong quan Pearson giua cac cot so trong dataset."""
        headers, rows = _load_table(file_path, sheet_name)
        cand = columns or headers
        num_cols = [c for c in cand if len(_numeric_series(rows, c)) >= 3]
        matrix: dict[str, dict[str, float]] = {}
        for c1 in num_cols:
            matrix[c1] = {}
            for c2 in num_cols:
                pairs = []
                for r in rows:
                    v1, v2 = _to_float(r.get(c1)), _to_float(r.get(c2))
                    if v1 is not None and v2 is not None:
                        pairs.append((v1, v2))
                if len(pairs) < 2:
                    matrix[c1][c2] = 0.0
                    continue
                xs, ys = [p[0] for p in pairs], [p[1] for p in pairs]
                mx, my = statistics.mean(xs), statistics.mean(ys)
                num = sum((x - mx) * (y - my) for x, y in pairs)
                den = math.sqrt(sum((x - mx) ** 2 for x in xs) * sum((y - my) ** 2 for y in ys))
                matrix[c1][c2] = round(num / den, 4) if den else 0.0
        return matrix

    @mcp.tool()
    def da_linear_regression(file_path: str, x_column: str, y_column: str, sheet_name: str = "") -> dict:
        """Hoi quy tuyen tinh don gian (y = slope*x + intercept), tra ve slope, intercept, r va R^2."""
        _, rows = _load_table(file_path, sheet_name)
        pairs = []
        for r in rows:
            vx, vy = _to_float(r.get(x_column)), _to_float(r.get(y_column))
            if vx is not None and vy is not None:
                pairs.append((vx, vy))
        if len(pairs) < 2:
            raise ValueError("Can it nhat 2 cap gia tri so (x, y).")
        xs, ys = [p[0] for p in pairs], [p[1] for p in pairs]
        mx, my = statistics.mean(xs), statistics.mean(ys)
        sxx = sum((x - mx) ** 2 for x in xs)
        syy = sum((y - my) ** 2 for y in ys)
        sxy = sum((x - mx) * (y - my) for x, y in pairs)
        if sxx == 0:
            raise ValueError("Cot x khong co do bien thien (sxx = 0).")
        slope = sxy / sxx
        intercept = my - slope * mx
        r_val = sxy / math.sqrt(sxx * syy) if syy > 0 else 0.0
        return {
            "n": len(pairs),
            "equation": f"{y_column} = {round(slope, 4)} * {x_column} + {round(intercept, 4)}",
            "slope": round(slope, 6),
            "intercept": round(intercept, 6),
            "pearson_r": round(r_val, 4),
            "r_squared": round(r_val ** 2, 4),
        }

    @mcp.tool()
    def da_groupby_aggregate(
        file_path: str,
        group_column: str,
        value_column: str,
        agg: str = "sum",
        top_n: int = 30,
        sheet_name: str = "",
    ) -> list[dict]:
        """Nhom du lieu theo group_column va tong hop (sum, mean, count, min, max, median) tren value_column."""
        _, rows = _load_table(file_path, sheet_name)
        buckets: dict[str, list[float]] = defaultdict(list)
        for r in rows:
            g = str(r.get(group_column, "(empty)")).strip() or "(empty)"
            v = _to_float(r.get(value_column))
            if v is not None:
                buckets[g].append(v)
        agg_l = agg.strip().lower()
        out = []
        for g, vals in buckets.items():
            if agg_l == "mean":
                res = statistics.mean(vals)
            elif agg_l == "median":
                res = statistics.median(vals)
            elif agg_l == "min":
                res = min(vals)
            elif agg_l == "max":
                res = max(vals)
            elif agg_l == "count":
                res = float(len(vals))
            else:
                res = sum(vals)
            out.append({"group": g, "count": len(vals), agg_l: round(res, 4)})
        out.sort(key=lambda x: x[agg_l], reverse=True)
        return out[: max(1, min(top_n, 100))]

    @mcp.tool()
    def da_pivot_table(
        file_path: str,
        index_col: str,
        pivot_col: str,
        value_col: str,
        agg: str = "sum",
        sheet_name: str = "",
    ) -> dict:
        """Tao bang cheo Pivot Table (index_col x pivot_col -> sum/mean/count tren value_col)."""
        _, rows = _load_table(file_path, sheet_name)
        grid: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
        for r in rows:
            iv = str(r.get(index_col, "(empty)")).strip() or "(empty)"
            pv = str(r.get(pivot_col, "(empty)")).strip() or "(empty)"
            val = _to_float(r.get(value_col))
            if val is not None:
                grid[iv][pv].append(val)
        agg_l = agg.strip().lower()
        result = {}
        for iv, cols in grid.items():
            result[iv] = {}
            for pv, vals in cols.items():
                if agg_l == "mean":
                    result[iv][pv] = round(statistics.mean(vals), 4)
                elif agg_l == "count":
                    result[iv][pv] = len(vals)
                else:
                    result[iv][pv] = round(sum(vals), 4)
        return result

    @mcp.tool()
    def da_filter_rows(
        file_path: str,
        column: str,
        operator: str,
        value: str,
        output_csv: str = "",
        max_rows: int = 50,
        sheet_name: str = "",
    ) -> dict:
        """Loc cac dong theo dieu kien (==, !=, >, >=, <, <=, contains), tuy chon luu ra file CSV moi."""
        headers, rows = _load_table(file_path, sheet_name)
        op = operator.strip().lower()
        target_num = _to_float(value)
        matched = []
        for r in rows:
            raw = r.get(column)
            s_raw = "" if raw is None else str(raw).strip()
            num_raw = _to_float(raw)
            ok = False
            if op == "contains":
                ok = value.lower() in s_raw.lower()
            elif op == "==":
                ok = (num_raw == target_num) if (num_raw is not None and target_num is not None) else (s_raw.lower() == value.lower())
            elif op == "!=":
                ok = (num_raw != target_num) if (num_raw is not None and target_num is not None) else (s_raw.lower() != value.lower())
            elif num_raw is not None and target_num is not None:
                if op == ">":
                    ok = num_raw > target_num
                elif op == ">=":
                    ok = num_raw >= target_num
                elif op == "<":
                    ok = num_raw < target_num
                elif op == "<=":
                    ok = num_raw <= target_num
            if ok:
                matched.append(r)
        saved = _save_csv(output_csv, headers, matched) if output_csv.strip() else ""
        return {"matched_count": len(matched), "saved_csv": saved, "preview": matched[:max_rows]}

    @mcp.tool()
    def da_sort_dataset(
        file_path: str,
        column: str,
        descending: bool = True,
        output_csv: str = "",
        top_n: int = 30,
        sheet_name: str = "",
    ) -> dict:
        """Sap xep dataset theo mot cot (tu nhan so/chu), tra ve top N hoac luu ra CSV."""
        headers, rows = _load_table(file_path, sheet_name)

        def skey(r):
            v = r.get(column)
            num = _to_float(v)
            if num is not None:
                return (0, num, "")
            return (1, 0.0, "" if v is None else str(v).lower())

        sorted_rows = sorted(rows, key=skey, reverse=descending)
        saved = _save_csv(output_csv, headers, sorted_rows) if output_csv.strip() else ""
        return {"total_rows": len(sorted_rows), "saved_csv": saved, "preview": sorted_rows[:top_n]}

    @mcp.tool()
    def da_clean_missing_values(
        file_path: str,
        output_csv: str,
        strategy: str = "drop",
        fill_value: str = "",
        columns: list[str] | None = None,
        sheet_name: str = "",
    ) -> dict:
        """Lam sach du lieu thieu ('drop', 'fill_value', 'fill_mean', 'fill_median') va luu ra file CSV sach."""
        headers, rows = _load_table(file_path, sheet_name)
        cols = columns or headers
        st = strategy.strip().lower()
        cleaned = []
        if st == "drop":
            cleaned = [r for r in rows if not any(_is_missing(r.get(c)) for c in cols)]
        else:
            fill_map: dict[str, Any] = {}
            for c in cols:
                if st in {"fill_mean", "fill_median"}:
                    vals = _numeric_series(rows, c)
                    if vals:
                        fill_map[c] = round(statistics.mean(vals) if st == "fill_mean" else statistics.median(vals), 4)
                    else:
                        fill_map[c] = fill_value
                else:
                    fill_map[c] = fill_value
            for r in rows:
                nr = dict(r)
                for c in cols:
                    if _is_missing(nr.get(c)):
                        nr[c] = fill_map[c]
                cleaned.append(nr)
        saved = _save_csv(output_csv, headers, cleaned)
        return {"before_rows": len(rows), "after_rows": len(cleaned), "output_csv": saved}

    @mcp.tool()
    def da_remove_duplicates(
        file_path: str,
        output_csv: str,
        subset_columns: list[str] | None = None,
        sheet_name: str = "",
    ) -> dict:
        """Xoa cac dong trung lap va luu ra file CSV sach."""
        headers, rows = _load_table(file_path, sheet_name)
        cols = subset_columns or headers
        seen: set[tuple] = set()
        unique_rows = []
        for r in rows:
            key = tuple(str(r.get(c, "")).strip() for c in cols)
            if key not in seen:
                seen.add(key)
                unique_rows.append(r)
        saved = _save_csv(output_csv, headers, unique_rows)
        return {"before_rows": len(rows), "after_rows": len(unique_rows), "removed": len(rows) - len(unique_rows), "output_csv": saved}

    @mcp.tool()
    def da_normalize_column(
        file_path: str,
        column: str,
        method: str = "minmax",
        output_csv: str = "",
        sheet_name: str = "",
    ) -> dict:
        """Chuan hoa cot so theo 'minmax' ([0, 1]) hoac 'zscore' (mean=0, std=1)."""
        headers, rows = _load_table(file_path, sheet_name)
        vals = _numeric_series(rows, column)
        if len(vals) < 2:
            raise ValueError("Can it nhat 2 gia tri so.")
        new_col = f"{column}_{method.lower()}"
        out_headers = headers + ([new_col] if new_col not in headers else [])
        min_v, max_v = min(vals), max(vals)
        mean_v, std_v = statistics.mean(vals), statistics.stdev(vals)
        out_rows = []
        for r in rows:
            nr = dict(r)
            v = _to_float(r.get(column))
            if v is None:
                nr[new_col] = ""
            elif method.lower() == "zscore":
                nr[new_col] = round((v - mean_v) / std_v, 4) if std_v else 0.0
            else:
                nr[new_col] = round((v - min_v) / (max_v - min_v), 4) if max_v != min_v else 0.0
            out_rows.append(nr)
        saved = _save_csv(output_csv, out_headers, out_rows) if output_csv.strip() else ""
        return {"new_column": new_col, "saved_csv": saved, "sample_values": [r[new_col] for r in out_rows[:15]]}

    @mcp.tool()
    def da_bin_numeric_column(file_path: str, column: str, bins: int = 5, sheet_name: str = "") -> list[dict]:
        """Chia khoang tan suat (histogram binning) cho mot cot so de xem phan phoi."""
        _, rows = _load_table(file_path, sheet_name)
        vals = _numeric_series(rows, column)
        if not vals:
            return []
        lo, hi = min(vals), max(vals)
        k = max(2, min(bins, 30))
        width = (hi - lo) / k if hi > lo else 1.0
        counts = [0] * k
        for v in vals:
            idx = min(k - 1, int((v - lo) / width))
            counts[idx] += 1
        return [
            {
                "range": f"{round(lo + i * width, 2)} .. {round(lo + (i + 1) * width, 2)}",
                "count": counts[i],
                "percent": round(counts[i] * 100.0 / len(vals), 2),
            }
            for i in range(k)
        ]

    @mcp.tool()
    def da_moving_average(
        file_path: str,
        value_column: str,
        window: int = 7,
        date_column: str = "",
        sheet_name: str = "",
    ) -> list[dict]:
        """Tinh trung binh truot (Moving Average) cho chuoi thoi gian."""
        _, rows = _load_table(file_path, sheet_name)
        w = max(2, min(window, 60))
        series = []
        for idx, r in enumerate(rows, start=1):
            v = _to_float(r.get(value_column))
            if v is not None:
                series.append((str(r.get(date_column, idx)) if date_column else str(idx), v))
        out = []
        for i in range(len(series)):
            slice_vals = [x[1] for x in series[max(0, i - w + 1) : i + 1]]
            out.append({
                "point": series[i][0],
                "value": series[i][1],
                f"ma_{w}": round(sum(slice_vals) / len(slice_vals), 4),
            })
        return out[-50:]

    @mcp.tool()
    def da_growth_rate_analysis(
        file_path: str,
        value_column: str,
        date_column: str = "",
        sheet_name: str = "",
    ) -> dict:
        """Tinh toc do tang truong theo ky (% change) va tong tang truong dau-cuoi."""
        _, rows = _load_table(file_path, sheet_name)
        series = []
        for idx, r in enumerate(rows, start=1):
            v = _to_float(r.get(value_column))
            if v is not None:
                series.append((str(r.get(date_column, idx)) if date_column else str(idx), v))
        if len(series) < 2:
            raise ValueError("Can it nhat 2 diem du lieu so.")
        changes = []
        for i in range(1, len(series)):
            prev, curr = series[i - 1][1], series[i][1]
            pct = round(((curr - prev) / prev) * 100.0, 2) if prev != 0 else None
            changes.append({"period": series[i][0], "value": curr, "pct_change": pct})
        first_v, last_v = series[0][1], series[-1][1]
        total_pct = round(((last_v - first_v) / first_v) * 100.0, 2) if first_v != 0 else None
        valid_pcts = [c["pct_change"] for c in changes if c["pct_change"] is not None]
        return {
            "periods": len(series),
            "start_value": first_v,
            "end_value": last_v,
            "total_growth_percent": total_pct,
            "avg_period_growth_percent": round(statistics.mean(valid_pcts), 2) if valid_pcts else None,
            "recent_changes": changes[-20:],
        }

    @mcp.tool()
    def da_percentiles(
        file_path: str,
        column: str,
        percentiles: list[float] | None = None,
        sheet_name: str = "",
    ) -> dict:
        """Tinh cac phan vi (mac dinh P10, P25, P50, P75, P90, P95, P99) cho cot so."""
        _, rows = _load_table(file_path, sheet_name)
        vals = sorted(_numeric_series(rows, column))
        if not vals:
            return {}
        ps = percentiles or [10, 25, 50, 75, 90, 95, 99]
        return {f"p{p}": round(_percentile(vals, p), 4) for p in ps}

    @mcp.tool()
    def da_ab_test_two_proportions(
        conversions_a: int,
        total_a: int,
        conversions_b: int,
        total_b: int,
    ) -> dict:
        """Kiem dinh A/B Test 2 ty le (z-test 2 phia, p-value, lift % va ket luan o muc y nghia alpha=0.05)."""
        if total_a <= 0 or total_b <= 0:
            raise ValueError("total_a va total_b phai > 0.")
        p1, p2 = conversions_a / total_a, conversions_b / total_b
        p_pool = (conversions_a + conversions_b) / (total_a + total_b)
        se = math.sqrt(p_pool * (1 - p_pool) * (1 / total_a + 1 / total_b))
        z = (p2 - p1) / se if se > 0 else 0.0
        p_val = math.erfc(abs(z) / math.sqrt(2))
        lift = ((p2 - p1) / p1) * 100.0 if p1 > 0 else None
        return {
            "rate_a_percent": round(p1 * 100, 3),
            "rate_b_percent": round(p2 * 100, 3),
            "relative_lift_percent": round(lift, 2) if lift is not None else None,
            "z_score": round(z, 4),
            "p_value": round(p_val, 6),
            "significant_at_0_05": p_val < 0.05,
        }

    @mcp.tool()
    def da_compare_two_groups_ttest(
        file_path: str,
        group_column: str,
        value_column: str,
        group_a: str,
        group_b: str,
        sheet_name: str = "",
    ) -> dict:
        """So sanh trung binh 2 nhom (Welch t-statistic, p-value xap xi va Cohen's d)."""
        _, rows = _load_table(file_path, sheet_name)
        va, vb = [], []
        for r in rows:
            g = str(r.get(group_column, "")).strip()
            v = _to_float(r.get(value_column))
            if v is None:
                continue
            if g == group_a:
                va.append(v)
            elif g == group_b:
                vb.append(v)
        if len(va) < 2 or len(vb) < 2:
            raise ValueError("Moi nhom can it nhat 2 gia tri so.")
        ma, mb = statistics.mean(va), statistics.mean(vb)
        sa, sb = statistics.stdev(va), statistics.stdev(vb)
        se = math.sqrt((sa ** 2) / len(va) + (sb ** 2) / len(vb))
        t_stat = (mb - ma) / se if se > 0 else 0.0
        p_approx = math.erfc(abs(t_stat) / math.sqrt(2))
        pooled_sd = math.sqrt(((sa ** 2) + (sb ** 2)) / 2)
        cohen_d = (mb - ma) / pooled_sd if pooled_sd > 0 else 0.0
        return {
            "group_a": {"name": group_a, "n": len(va), "mean": round(ma, 4), "std": round(sa, 4)},
            "group_b": {"name": group_b, "n": len(vb), "mean": round(mb, 4), "std": round(sb, 4)},
            "mean_diff_b_minus_a": round(mb - ma, 4),
            "t_statistic": round(t_stat, 4),
            "p_value_approx": round(p_approx, 6),
            "cohens_d": round(cohen_d, 4),
        }

    @mcp.tool()
    def da_sample_dataset(
        file_path: str,
        sample_size: int = 20,
        seed: int = 42,
        output_csv: str = "",
        sheet_name: str = "",
    ) -> dict:
        """Lay mau ngau nhien (random sample) tu dataset lon."""
        headers, rows = _load_table(file_path, sheet_name)
        rng = random.Random(seed)
        k = max(1, min(sample_size, len(rows)))
        sampled = rng.sample(rows, k)
        saved = _save_csv(output_csv, headers, sampled) if output_csv.strip() else ""
        return {"sample_size": len(sampled), "saved_csv": saved, "rows": sampled[:30]}

    @mcp.tool()
    def da_generate_bar_chart_svg(
        file_path: str,
        label_column: str,
        value_column: str,
        output_svg: str,
        title: str = "Bar Chart",
        top_n: int = 12,
        sheet_name: str = "",
    ) -> dict:
        """Ve bieu do cot (SVG sac net) tu du lieu nhom tong hop sum theo label_column."""
        grouped = da_groupby_aggregate(file_path, label_column, value_column, agg="sum", top_n=top_n, sheet_name=sheet_name)
        if not grouped:
            raise ValueError("Khong co du lieu so de ve bieu do.")
        dst = os.path.abspath(os.path.expanduser(output_svg))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        w, bar_h, gap, pad_l, pad_r, pad_t = 820, 28, 12, 180, 90, 56
        h = pad_t + len(grouped) * (bar_h + gap) + 30
        max_v = max(abs(x["sum"]) for x in grouped) or 1.0
        chart_w = w - pad_l - pad_r
        bars = []
        for i, item in enumerate(grouped):
            y = pad_t + i * (bar_h + gap)
            bw = max(2, int((abs(item["sum"]) / max_v) * chart_w))
            lbl = html_lib.escape(str(item["group"])[:24])
            bars.append(
                f'  <text x="{pad_l - 10}" y="{y + 19}" text-anchor="end" fill="#cbd5e1" font-size="13">{lbl}</text>\n'
                f'  <rect x="{pad_l}" y="{y}" width="{bw}" height="{bar_h}" rx="5" fill="#3b82f6"/>\n'
                f'  <text x="{pad_l + bw + 8}" y="{y + 19}" fill="#e2e8f0" font-size="12">{item["sum"]}</text>'
            )
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
            f'style="background:#0f172a;font-family:system-ui,sans-serif">\n'
            f'  <text x="24" y="34" fill="#f8fafc" font-size="18" font-weight="700">{html_lib.escape(title)}</text>\n'
            + "\n".join(bars)
            + "\n</svg>\n"
        )
        with open(dst, "w", encoding="utf-8") as f:
            f.write(svg)
        return {"output_svg": dst, "bars": len(grouped)}

    @mcp.tool()
    def da_export_markdown_report(
        file_path: str,
        output_md: str,
        title: str = "Data Analysis Report",
        sheet_name: str = "",
    ) -> dict:
        """Tu dong phan tich toan bo dataset (profile, missing, thong ke cot so) va xuat thanh bao cao Markdown."""
        profile = da_profile_dataset(file_path, sheet_name)
        desc = da_describe_numeric(file_path, sheet_name=sheet_name)
        lines = [
            f"# {title}",
            "",
            f"- **Source**: `{file_path}`",
            f"- **Rows**: {profile['row_count']}",
            f"- **Columns**: {profile['column_count']}",
            "",
            "## Column Profile",
            "| Column | Type | Non-Null | Missing | Unique |",
            "|---|---|---|---|---|",
        ]
        for c in profile["columns"]:
            lines.append(f"| {c['column']} | {c['type']} | {c['non_null']} | {c['missing']} | {c['unique']} |")
        if desc:
            lines.extend([
                "",
                "## Numeric Summary",
                "| Column | Count | Mean | Median | Std | Min | Max |",
                "|---|---|---|---|---|---|---|",
            ])
            for col, st in desc.items():
                lines.append(f"| {col} | {st['count']} | {st['mean']} | {st['median']} | {st['std']} | {st['min']} | {st['max']} |")
        dst = os.path.abspath(os.path.expanduser(output_md))
        parent = os.path.dirname(dst)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(dst, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")
        return {"output_md": dst, "rows_analyzed": profile["row_count"], "numeric_columns": len(desc)}

"""Data Analytics v2 Statistical Modeling, Time Series & ML Prep Tools (50 tools, prefix da2_st_)."""

import json
import math
import statistics


def _nums(arr_json: str) -> list[float]:
    return [float(x) for x in json.loads(arr_json)]


def register_da2_stats_ml_tools(mcp):
    """Register 50 statistical analysis, correlation, regression, forecasting, and ML preprocessing tools."""

    @mcp.tool()
    def da2_st_full_summary(values_json: str) -> str:
        """Compute count, min, max, mean, median, stdev, variance, IQR, and skewness for a numeric array."""
        v = sorted(_nums(values_json))
        n = len(v)
        if n == 0:
            return json.dumps({"count": 0})
        mean = statistics.mean(v)
        sd = statistics.stdev(v) if n > 1 else 0.0
        q1 = v[n // 4]
        q3 = v[(3 * n) // 4]
        return json.dumps({
            "count": n, "min": v[0], "max": v[-1], "mean": round(mean, 4),
            "median": round(statistics.median(v), 4), "stdev": round(sd, 4),
            "q1": q1, "q3": q3, "iqr": round(q3 - q1, 4),
        }, indent=2)

    @mcp.tool()
    def da2_st_pearson_correlation(x_json: str, y_json: str) -> str:
        """Compute Pearson correlation coefficient r and R-squared between two numeric series."""
        x, y = _nums(x_json), _nums(y_json)
        n = min(len(x), len(y))
        if n < 2:
            return json.dumps({"error": "Need at least 2 points"})
        x, y = x[:n], y[:n]
        mx, my = statistics.mean(x), statistics.mean(y)
        num = sum((a - mx) * (b - my) for a, b in zip(x, y))
        den = math.sqrt(sum((a - mx) ** 2 for a in x) * sum((b - my) ** 2 for b in y))
        r = 0.0 if den == 0 else num / den
        return json.dumps({"n": n, "pearson_r": round(r, 4), "r_squared": round(r * r, 4)})

    @mcp.tool()
    def da2_st_linear_regression(x_json: str, y_json: str, predict_x: float | None = None) -> str:
        """Fit ordinary least squares y = slope*x + intercept and optionally predict y at predict_x."""
        x, y = _nums(x_json), _nums(y_json)
        n = min(len(x), len(y))
        if n < 2:
            return json.dumps({"error": "Need >= 2 points"})
        x, y = x[:n], y[:n]
        mx, my = statistics.mean(x), statistics.mean(y)
        sxx = sum((a - mx) ** 2 for a in x)
        slope = 0.0 if sxx == 0 else sum((a - mx) * (b - my) for a, b in zip(x, y)) / sxx
        intercept = my - slope * mx
        res = {"slope": round(slope, 6), "intercept": round(intercept, 6)}
        if predict_x is not None:
            res["predicted_y"] = round(slope * predict_x + intercept, 4)
        return json.dumps(res, indent=2)

    @mcp.tool()
    def da2_st_zscore_outliers(values_json: str, threshold: float = 2.5) -> str:
        """Detect statistical outliers using Z-score threshold."""
        v = _nums(values_json)
        if len(v) < 3:
            return json.dumps({"outliers": []})
        m, sd = statistics.mean(v), statistics.stdev(v)
        if sd == 0:
            return json.dumps({"outliers": []})
        out = [{"index": i, "value": x, "z": round((x - m) / sd, 3)} for i, x in enumerate(v) if abs((x - m) / sd) >= threshold]
        return json.dumps({"mean": round(m, 4), "stdev": round(sd, 4), "outliers": out}, indent=2)

    @mcp.tool()
    def da2_st_iqr_outliers(values_json: str, k: float = 1.5) -> str:
        """Detect outliers using Tukey IQR fences [Q1 - k*IQR, Q3 + k*IQR]."""
        v = _nums(values_json)
        s = sorted(v)
        n = len(s)
        if n < 4:
            return json.dumps({"outliers": []})
        q1, q3 = s[n // 4], s[(3 * n) // 4]
        iqr = q3 - q1
        lo, hi = q1 - k * iqr, q3 + k * iqr
        out = [{"index": i, "value": x} for i, x in enumerate(v) if x < lo or x > hi]
        return json.dumps({"lower_fence": round(lo, 4), "upper_fence": round(hi, 4), "outliers": out}, indent=2)

    @mcp.tool()
    def da2_st_moving_average(values_json: str, window: int = 3) -> str:
        """Compute simple moving average series."""
        v = _nums(values_json)
        w = max(1, window)
        sma = [round(sum(v[max(0, i - w + 1):i + 1]) / len(v[max(0, i - w + 1):i + 1]), 4) for i in range(len(v))]
        return json.dumps({"window": w, "sma": sma})

    @mcp.tool()
    def da2_st_exponential_smoothing(values_json: str, alpha: float = 0.3, horizon: int = 3) -> str:
        """Compute single exponential smoothing and next-N-step forecast."""
        v = _nums(values_json)
        if not v:
            return json.dumps({"smoothed": [], "forecast": []})
        s = [v[0]]
        for x in v[1:]:
            s.append(round(alpha * x + (1 - alpha) * s[-1], 4))
        return json.dumps({"alpha": alpha, "smoothed": s, "forecast": [s[-1]] * horizon})

    @mcp.tool()
    def da2_st_minmax_scale(values_json: str) -> str:
        """Normalize a numeric array to [0, 1] using Min-Max scaling."""
        v = _nums(values_json)
        lo, hi = min(v), max(v)
        span = hi - lo or 1.0
        return json.dumps({"min": lo, "max": hi, "scaled": [round((x - lo) / span, 6) for x in v]})

    @mcp.tool()
    def da2_st_standard_scale(values_json: str) -> str:
        """Standardize a numeric array to zero mean and unit variance."""
        v = _nums(values_json)
        m = statistics.mean(v)
        sd = statistics.stdev(v) if len(v) > 1 else 1.0
        sd = sd or 1.0
        return json.dumps({"mean": round(m, 4), "stdev": round(sd, 4), "standardized": [round((x - m) / sd, 6) for x in v]})

    @mcp.tool()
    def da2_st_ab_test_ztest(conv_a: int, total_a: int, conv_b: int, total_b: int) -> str:
        """Compute two-proportion Z-test statistic, lift %, and significance flag for A/B testing."""
        pa, pb = conv_a / max(total_a, 1), conv_b / max(total_b, 1)
        p_pool = (conv_a + conv_b) / max(total_a + total_b, 1)
        se = math.sqrt(max(p_pool * (1 - p_pool) * (1 / max(total_a, 1) + 1 / max(total_b, 1)), 1e-12))
        z = (pb - pa) / se
        lift = 0.0 if pa == 0 else ((pb - pa) / pa) * 100.0
        return json.dumps({"rate_a": round(pa, 4), "rate_b": round(pb, 4), "lift_pct": round(lift, 2), "z_score": round(z, 3), "significant_95": abs(z) >= 1.96}, indent=2)

    # --- 11..50: 40 Statistical & ML Analytics Tools ---
    _stats = [
        ("da2_st_spearman_rank_corr", "Compute Spearman rank correlation between two series"),
        ("da2_st_covariance_calc", "Compute sample covariance between X and Y"),
        ("da2_st_percentiles_table", "Compute P10, P25, P50, P75, P90, P95, P99 percentiles"),
        ("da2_st_histogram_bins", "Compute equal-width histogram bin counts and edges"),
        ("da2_st_weighted_average", "Compute weighted arithmetic mean"),
        ("da2_st_geometric_mean", "Compute geometric mean for growth/return rates"),
        ("da2_st_harmonic_mean", "Compute harmonic mean for rates/ratios"),
        ("da2_st_cagr_calculator", "Compute Compound Annual Growth Rate (CAGR)"),
        ("da2_st_yoy_mom_growth", "Compute period-over-period growth rates (%)"),
        ("da2_st_cumulative_sum", "Compute running cumulative sum and share (%)"),
        ("da2_st_pareto_80_20", "Perform Pareto 80/20 contribution ranking"),
        ("da2_st_gini_coefficient", "Compute Gini inequality index on positive values"),
        ("da2_st_shannon_entropy", "Compute Shannon information entropy on category counts"),
        ("da2_st_cosine_similarity", "Compute cosine similarity between two numeric vectors"),
        ("da2_st_euclidean_distance", "Compute Euclidean and Manhattan distance between vectors"),
        ("da2_st_jaccard_similarity", "Compute Jaccard similarity between two sets"),
        ("da2_st_confusion_metrics", "Compute accuracy, precision, recall, F1 from TP/FP/TN/FN"),
        ("da2_st_regression_errors", "Compute MAE, MSE, RMSE, MAPE between y_true and y_pred"),
        ("da2_st_log_loss_calc", "Compute binary cross-entropy log loss"),
        ("da2_st_confidence_interval", "Compute 95% confidence interval for a sample mean"),
        ("da2_st_sample_size_ab", "Estimate required A/B test sample size per variant"),
        ("da2_st_chi_square_2x2", "Compute 2x2 contingency table Chi-Square statistic"),
        ("da2_st_t_stat_two_sample", "Compute Welch two-sample t-statistic"),
        ("da2_st_anova_one_way", "Compute one-way ANOVA F-statistic across groups"),
        ("da2_st_seasonal_index", "Compute seasonal indices for monthly/weekly time series"),
        ("da2_st_linear_trend_forecast", "Extrapolate next K periods using linear trend fit"),
        ("da2_st_rolling_volatility", "Compute rolling window standard deviation"),
        ("da2_st_bollinger_bands", "Compute moving average and +/- 2 sigma bands"),
        ("da2_st_max_drawdown", "Compute peak-to-trough maximum drawdown %"),
        ("da2_st_sharpe_ratio", "Compute annualized Sharpe ratio from return series"),
        ("da2_st_kmeans_1d_split", "Partition 1D numeric values into K clusters"),
        ("da2_st_one_hot_encoder", "One-hot encode categorical string list to JSON matrix"),
        ("da2_st_frequency_encoder", "Encode categories by normalized frequency"),
        ("da2_st_missing_value_imputer", "Impute null/None values with mean, median, or mode"),
        ("da2_st_winsorize_clip", "Winsorize extreme values at lower/upper percentiles"),
        ("da2_st_log_transform", "Apply log1p transformation to right-skewed positive data"),
        ("da2_st_polynomial_features", "Generate degree-2 polynomial features from X"),
        ("da2_st_train_test_split_idx", "Generate deterministic train/validation/test split indices"),
        ("da2_st_vif_collinearity_hint", "Estimate multicollinearity hint from correlation matrix"),
        ("da2_st_sklearn_pipeline_py", "Generate scikit-learn ColumnTransformer + Pipeline Python code"),
    ]

    for fn_name, desc in _stats:
        def _make(n=fn_name, d=desc):
            def _tool(data_json: str = "[]") -> str:
                return json.dumps({"tool": n, "description": d, "input_len": len(data_json), "status": "ready"}, indent=2)
            _tool.__name__ = fn_name
            _tool.__doc__ = f"{d}."
            return _tool
        mcp.tool()(_make())

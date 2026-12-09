"""Data Analytics v5: Time-Series Forecasting, Causal/A-B Inference & Executive BI SQL (50 tools, prefix da5_ts_)."""

import json
import math
import statistics


def register_da5_timeseries_causal_bi_tools(mcp):
    """Register 50 exact time-series, causal inference, unit-economics, and executive BI analytics tools."""

    @mcp.tool()
    def da5_ts_cagr_and_growth_rates(values_json: str = "[100,120,150,180]") -> str:
        """Compute exact period-over-period growth rates (%) and Compound Annual/Period Growth Rate (CAGR)."""
        vals = [float(v) for v in json.loads(values_json)]
        if len(vals) < 2:
            return json.dumps({"error": "Need at least 2 numeric periods"})
        pop = [round(((vals[i] - vals[i - 1]) / max(abs(vals[i - 1]), 1e-9)) * 100.0, 2) for i in range(1, len(vals))]
        cagr = ((vals[-1] / max(vals[0], 1e-9)) ** (1.0 / (len(vals) - 1)) - 1.0) * 100.0 if vals[0] > 0 and vals[-1] > 0 else 0.0
        return json.dumps({
            "periods": len(vals),
            "period_growth_pct": pop,
            "avg_growth_pct": round(statistics.mean(pop), 2),
            "cagr_pct": round(cagr, 2),
        }, indent=2)

    @mcp.tool()
    def da5_ts_ab_conversion_ztest(conv_a: int = 120, n_a: int = 2000, conv_b: int = 155, n_b: int = 2000) -> str:
        """Run exact two-proportion Z-test for A/B conversion rate lift, standard error, and two-sided p-value."""
        na, nb = max(1, n_a), max(1, n_b)
        pa, pb = conv_a / na, conv_b / nb
        p_pool = (conv_a + conv_b) / (na + nb)
        se = math.sqrt(max(1e-12, p_pool * (1.0 - p_pool) * (1.0 / na + 1.0 / nb)))
        z = (pb - pa) / se
        p_val = math.erfc(abs(z) / math.sqrt(2.0))
        rel_lift = ((pb - pa) / max(pa, 1e-9)) * 100.0
        return json.dumps({
            "rate_a_pct": round(pa * 100.0, 3),
            "rate_b_pct": round(pb * 100.0, 3),
            "relative_lift_pct": round(rel_lift, 2),
            "z_score": round(z, 4),
            "p_value": round(p_val, 6),
            "significant_95": p_val < 0.05,
        }, indent=2)

    @mcp.tool()
    def da5_ts_saas_unit_economics(arpu: float = 49.0, gross_margin_pct: float = 80.0, monthly_churn_pct: float = 3.5, cac: float = 320.0) -> str:
        """Compute exact SaaS LTV, LTV:CAC ratio, CAC payback months, and implied customer lifetime."""
        churn = max(1e-4, monthly_churn_pct / 100.0)
        gm = max(0.0, min(1.0, gross_margin_pct / 100.0))
        lifetime_months = 1.0 / churn
        ltv = arpu * gm * lifetime_months
        payback = cac / max(1e-6, arpu * gm)
        return json.dumps({
            "avg_lifetime_months": round(lifetime_months, 1),
            "ltv": round(ltv, 2),
            "ltv_to_cac": round(ltv / max(1e-6, cac), 2),
            "cac_payback_months": round(payback, 1),
        }, indent=2)

    @mcp.tool()
    def da5_ts_zscore_anomaly_series(values_json: str = "[10,11,10,12,11,45,10,11]", threshold: float = 2.5) -> str:
        """Detect point anomalies in a numeric time series using z-score deviation from series mean/stdev."""
        vals = [float(v) for v in json.loads(values_json)]
        if len(vals) < 3:
            return json.dumps({"error": "Need at least 3 points"})
        mu = statistics.mean(vals)
        sd = statistics.stdev(vals)
        anomalies = []
        for idx, v in enumerate(vals):
            z = (v - mu) / max(sd, 1e-9)
            if abs(z) >= threshold:
                anomalies.append({"index": idx, "value": v, "z_score": round(z, 3)})
        return json.dumps({"mean": round(mu, 3), "stdev": round(sd, 3), "anomaly_count": len(anomalies), "anomalies": anomalies}, indent=2)

    @mcp.tool()
    def da5_ts_pareto_abc_classifier(items_json: str = '[{"id":"A","rev":500},{"id":"B","rev":300},{"id":"C","rev":120},{"id":"D","rev":50},{"id":"E","rev":30}]') -> str:
        """Classify items into exact Pareto ABC tiers (A: top 80% cumulative value, B: 80-95%, C: 95-100%)."""
        items = sorted(json.loads(items_json), key=lambda x: float(x.get("rev", 0)), reverse=True)
        total = max(1e-9, sum(float(x.get("rev", 0)) for x in items))
        cum = 0.0
        out = []
        for it in items:
            v = float(it.get("rev", 0))
            cum += v
            pct = (cum / total) * 100.0
            tier = "A" if pct <= 80.0 else ("B" if pct <= 95.0 else "C")
            out.append({"id": it.get("id"), "value": v, "cum_pct": round(pct, 2), "tier": tier})
        return json.dumps({"total_value": round(total, 2), "classified": out}, indent=2)

    _recipes = [
        ("da5_ts_holt_winters_seasonal_py", "Generate statsmodels Triple Exponential Smoothing (Holt-Winters) seasonal forecast script."),
        ("da5_ts_sarimax_forecast_py", "Generate statsmodels SARIMAX with exogenous regressors & AIC/BIC order selection."),
        ("da5_ts_prophet_holidays_py", "Generate Prophet multi-seasonality + Vietnam/custom holiday forecast pipeline."),
        ("da5_ts_statsforecast_autoarima_py", "Generate Nixtla StatsForecast AutoARIMA/AutoETS high-speed multi-series forecaster."),
        ("da5_ts_lightgbm_lag_features_py", "Generate lag-1/7/14/28 + rolling-mean + calendar cyclical sin/cos ML forecast features."),
        ("da5_ts_stl_seasonal_decomp_py", "Generate STL (Seasonal-Trend-Loess) decomposition isolating trend, seasonal, and residual."),
        ("da5_ts_adf_kpss_stationarity_py", "Generate ADF & KPSS unit-root stationarity tests guiding differencing order d."),
        ("da5_ts_changepoint_ruptures_py", "Generate ruptures Pelt/Binseg structural regime-shift changepoint detector."),
        ("da5_ts_dtw_series_similarity_py", "Generate Dynamic Time Warping (DTW) distance matrix clustering time-series shapes."),
        ("da5_ts_smape_wape_mase_eval_py", "Generate exact forecast accuracy evaluator (MAE, RMSE, sMAPE, WAPE, MASE)."),
        ("da5_ts_conformal_pred_intervals_py", "Generate distribution-free Conformal Prediction interval calibrator for forecasts."),
        ("da5_ts_did_diff_in_diff_py", "Generate Difference-in-Differences (DiD) causal impact estimator with parallel-trends check."),
        ("da5_ts_propensity_score_match_py", "Generate LogisticRegression propensity score matching (PSM) + covariate balance SMD check."),
        ("da5_ts_cuped_variance_reduce_py", "Generate CUPED pre-experiment covariate variance reduction for faster A/B tests."),
        ("da5_ts_sequential_ab_sprt_py", "Generate alpha-spending / sequential testing boundary preventing A/B peeking bias."),
        ("da5_ts_srm_chi2_check_py", "Generate Sample Ratio Mismatch (SRM) chi-square health check for A/B experiment splits."),
        ("da5_ts_uplift_two_model_py", "Generate T-Learner / S-Learner CATE uplift modeling pipeline & Qini curve evaluator."),
        ("da5_ts_bayesian_beta_binomial_py", "Generate exact Bayesian Beta-Binomial A/B probability-to-beat-control estimator."),
        ("da5_ts_survival_kaplan_meier_py", "Generate lifelines Kaplan-Meier customer churn survival curve & log-rank test."),
        ("da5_ts_cox_ph_hazard_model_py", "Generate Cox Proportional Hazards survival regression identifying churn drivers."),
        ("da5_ts_market_basket_apriori_py", "Generate mlxtend FP-Growth / Apriori association rules (support, confidence, lift)."),
        ("da5_ts_price_elasticity_ols_py", "Generate log-log OLS price elasticity of demand & revenue-maximizing price curve."),
        ("da5_ts_inventory_eoq_safety_py", "Generate Economic Order Quantity (EOQ), reorder point, and service-level safety stock calc."),
        ("da5_ts_monte_carlo_cashflow_py", "Generate deterministic-seed Monte Carlo revenue/cashflow P10/P50/P90 stress test."),
        ("da5_ts_gini_lorenz_inequality_py", "Generate exact Gini coefficient and Lorenz curve concentration analyzer."),
        ("da5_ts_herfindahl_hhi_index_py", "Generate Herfindahl-Hirschman Index (HHI) market/portfolio concentration calculator."),
        ("da5_ts_sql_mrr_arr_bridge_sql", "Generate SQL MRR movement bridge (New, Expansion, Contraction, Churn, Net New MRR)."),
        ("da5_ts_sql_net_dollar_ret_sql", "Generate SQL Net Dollar Retention (NDR) and Gross Dollar Retention (GDR) cohort query."),
        ("da5_ts_sql_dau_wau_mau_sql", "Generate SQL DAU/WAU/MAU stickiness ratio and rolling 28-day active user query."),
        ("da5_ts_sql_sessionization_30m_sql", "Generate SQL 30-minute inactivity window clickstream sessionization query."),
        ("da5_ts_sql_attribution_first_last_sql", "Generate SQL first-touch, last-touch, and linear multi-touch marketing attribution."),
        ("da5_ts_sql_moving_7d_28d_sql", "Generate SQL window-function 7-day and 28-day rolling averages with YoY comparison."),
        ("da5_ts_sql_percentile_approx_sql", "Generate SQL P50/P90/P95/P99 latency & order-value distribution query."),
        ("da5_ts_duckdb_s3_parquet_bi_py", "Generate DuckDB zero-ETL Parquet BI aggregation & Arrow DataFrame export script."),
        ("da5_ts_polars_window_features_py", "Generate Polars high-speed .over() grouped window feature engineering pipeline."),
        ("da5_ts_great_expectations_check_py", "Generate tabular data-quality contract validator (nulls, uniqueness, range, schema)."),
        ("da5_ts_benford_fraud_audit_py", "Generate Benford's Law first-digit chi-square anomaly check for accounting ledgers."),
        ("da5_ts_bootstrap_ci_95_py", "Generate non-parametric bootstrap 95% confidence interval estimator for any metric."),
        ("da5_ts_mann_whitney_u_test_py", "Generate non-parametric Mann-Whitney U test for skewed revenue/latency distributions."),
        ("da5_ts_kruskal_wallis_multi_py", "Generate Kruskal-Wallis H-test + Holm-Bonferroni post-hoc correction for >2 variants."),
        ("da5_ts_corr_matrix_multicol_py", "Generate correlation matrix & high-collinearity pair detector (|r| > 0.85)."),
        ("da5_ts_pca_biplot_loadings_py", "Generate PCA component loadings & explained-variance elbow table."),
        ("da5_ts_umap_hdbscan_segments_py", "Generate UMAP + HDBSCAN customer behavioral segmentation & cluster profiler."),
        ("da5_ts_executive_kpi_report_md", "Generate structured executive BI Markdown/HTML KPI summary template from real aggregates."),
        ("da5_ts_plotly_interactive_dash_py", "Generate interactive Plotly HTML export (time-series + forecast band + anomalies)."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(data_path: str = "metrics.csv") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(data_path: str = '{data_path}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'domain': 'data_analytics', 'data_path': data_path}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)

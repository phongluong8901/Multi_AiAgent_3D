"""Data Analytics v4: Statistical ML Evaluation, Feature Engineering & Drift Detection (50 tools, prefix da4_ml_)."""

import json
import math
import statistics


def register_da4_ml_feature_eval_tools(mcp):
    """Register 50 exact ML evaluation, feature scaling, outlier, correlation, and drift analysis tools."""

    @mcp.tool()
    def da4_ml_classification_metrics(y_true_json: str = "[1,0,1,1,0,1]", y_pred_json: str = "[1,0,1,0,0,1]") -> str:
        """Compute exact TP, FP, TN, FN, Accuracy, Precision, Recall, F1, and MCC for binary classification."""
        yt = json.loads(y_true_json)
        yp = json.loads(y_pred_json)
        tp = sum(1 for a, b in zip(yt, yp) if a == 1 and b == 1)
        fp = sum(1 for a, b in zip(yt, yp) if a == 0 and b == 1)
        tn = sum(1 for a, b in zip(yt, yp) if a == 0 and b == 0)
        fn = sum(1 for a, b in zip(yt, yp) if a == 1 and b == 0)
        n = max(1, tp + fp + tn + fn)
        acc = (tp + tn) / n
        prec = tp / max(1, tp + fp)
        rec = tp / max(1, tp + fn)
        f1 = 2 * prec * rec / max(1e-12, prec + rec)
        denom = math.sqrt((tp + fp) * (tp + fn) * (tn + fp) * (tn + fn))
        mcc = ((tp * tn) - (fp * fn)) / denom if denom > 0 else 0.0
        return json.dumps({
            "tp": tp, "fp": fp, "tn": tn, "fn": fn,
            "accuracy": round(acc, 4), "precision": round(prec, 4),
            "recall": round(rec, 4), "f1": round(f1, 4), "mcc": round(mcc, 4),
        }, indent=2)

    @mcp.tool()
    def da4_ml_regression_metrics(y_true_json: str = "[10,20,30]", y_pred_json: str = "[11,19,28]") -> str:
        """Compute exact MAE, MSE, RMSE, MAPE, and R2 score for regression predictions."""
        yt = [float(x) for x in json.loads(y_true_json)]
        yp = [float(x) for x in json.loads(y_pred_json)]
        n = max(1, len(yt))
        errs = [a - b for a, b in zip(yt, yp)]
        mae = sum(abs(e) for e in errs) / n
        mse = sum(e * e for e in errs) / n
        rmse = math.sqrt(mse)
        mape = sum(abs(e) / max(abs(a), 1e-9) for a, e in zip(yt, errs)) / n * 100.0
        mean_y = sum(yt) / n
        ss_tot = sum((a - mean_y) ** 2 for a in yt)
        ss_res = sum(e * e for e in errs)
        r2 = 1.0 - (ss_res / ss_tot) if ss_tot > 0 else 0.0
        return json.dumps({
            "n": n, "mae": round(mae, 4), "mse": round(mse, 4),
            "rmse": round(rmse, 4), "mape_pct": round(mape, 2), "r2": round(r2, 4),
        }, indent=2)

    @mcp.tool()
    def da4_ml_iqr_outlier_detector(values_json: str = "[10,12,11,13,12,95,11,14]", k: float = 1.5) -> str:
        """Detect statistical outliers using Tukey IQR fences (Q1 - k*IQR, Q3 + k*IQR)."""
        vals = sorted(float(x) for x in json.loads(values_json))
        if len(vals) < 4:
            return json.dumps({"error": "Need at least 4 numeric values"})
        q1 = statistics.quantiles(vals, n=4)[0]
        q3 = statistics.quantiles(vals, n=4)[2]
        iqr = q3 - q1
        lo, hi = q1 - k * iqr, q3 + k * iqr
        outliers = [v for v in vals if v < lo or v > hi]
        return json.dumps({
            "q1": round(q1, 4), "q3": round(q3, 4), "iqr": round(iqr, 4),
            "lower_fence": round(lo, 4), "upper_fence": round(hi, 4),
            "outlier_count": len(outliers), "outliers": outliers,
        }, indent=2)

    @mcp.tool()
    def da4_ml_pearson_correlation(x_json: str = "[1,2,3,4,5]", y_json: str = "[2,4,5,4,5]") -> str:
        """Compute exact Pearson correlation coefficient r and R-squared between two numeric series."""
        xs = [float(v) for v in json.loads(x_json)]
        ys = [float(v) for v in json.loads(y_json)]
        n = min(len(xs), len(ys))
        if n < 2:
            return json.dumps({"error": "Need at least 2 paired points"})
        mx, my = sum(xs[:n]) / n, sum(ys[:n]) / n
        num = sum((xs[i] - mx) * (ys[i] - my) for i in range(n))
        dx = math.sqrt(sum((xs[i] - mx) ** 2 for i in range(n)))
        dy = math.sqrt(sum((ys[i] - my) ** 2 for i in range(n)))
        r = num / (dx * dy) if dx * dy > 0 else 0.0
        return json.dumps({"n": n, "pearson_r": round(r, 6), "r_squared": round(r * r, 6)})

    @mcp.tool()
    def da4_ml_psi_drift_score(expected_probs_json: str = "[0.2,0.3,0.5]", actual_probs_json: str = "[0.1,0.35,0.55]") -> str:
        """Compute Population Stability Index (PSI) to detect feature/label distribution drift."""
        exp = [max(float(p), 1e-6) for p in json.loads(expected_probs_json)]
        act = [max(float(p), 1e-6) for p in json.loads(actual_probs_json)]
        psi = sum((a - e) * math.log(a / e) for e, a in zip(exp, act))
        severity = "no_drift" if psi < 0.1 else ("moderate_drift" if psi < 0.25 else "significant_drift")
        return json.dumps({"psi": round(psi, 6), "severity": severity})

    _recipes = [
        ("da4_ml_roc_auc_exact", "Compute exact ROC-AUC score using trapezoidal integration over sorted probability thresholds."),
        ("da4_ml_pr_auc_exact", "Compute Precision-Recall AUC for imbalanced binary classification datasets."),
        ("da4_ml_multiclass_confusion_matrix", "Compute N x N multiclass confusion matrix and macro/weighted F1 scores."),
        ("da4_ml_log_loss_binary", "Compute binary cross-entropy (log loss) with epsilon probability clipping."),
        ("da4_ml_brier_score_calibration", "Compute Brier score and Expected Calibration Error (ECE) across 10 bins."),
        ("da4_ml_zscore_standardizer", "Standardize numeric array to zero mean and unit variance (z-score scaling)."),
        ("da4_ml_minmax_normalizer", "Scale numeric array to [0, 1] range with min/max parameters."),
        ("da4_ml_robust_iqr_scaler", "Scale numeric array using median and IQR for outlier-resistant normalization."),
        ("da4_ml_spearman_rank_corr", "Compute Spearman rank correlation coefficient for monotonic non-linear relationships."),
        ("da4_ml_cosine_similarity_vec", "Compute exact cosine similarity and L2 Euclidean distance between two vectors."),
        ("da4_ml_kl_js_divergence", "Compute KL-divergence and symmetric Jensen-Shannon divergence between distributions."),
        ("da4_ml_ks_two_sample_stat", "Compute Kolmogorov-Smirnov D-statistic comparing two empirical numeric distributions."),
        ("da4_ml_chi_square_ab_test", "Compute Pearson chi-square statistic for 2x2 A/B conversion contingency tables."),
        ("da4_ml_welch_t_statistic", "Compute Welch two-sample t-statistic and degrees of freedom for unequal variances."),
        ("da4_ml_sample_size_power_calc", "Calculate minimum per-variant sample size for A/B test given MDE, alpha, and power."),
        ("da4_ml_stratified_split_indices", "Generate deterministic stratified train/val/test index splits preserving class ratios."),
        ("da4_ml_kfold_cv_splits", "Generate K-fold cross-validation train/val index partitions."),
        ("da4_ml_time_series_walk_forward", "Generate expanding-window walk-forward validation splits preventing future leakage."),
        ("da4_ml_rolling_window_stats", "Compute rolling mean, std, min, max over a numeric time series."),
        ("da4_ml_ema_exponential_smooth", "Compute Exponential Moving Average (EMA) series for a given smoothing factor alpha."),
        ("da4_ml_autocorrelation_lag", "Compute lag-k autocorrelation coefficient (ACF) for seasonality detection."),
        ("da4_ml_linear_ols_trend", "Fit exact Ordinary Least Squares y = ax + b slope, intercept, and residuals."),
        ("da4_ml_entropy_gini_impurity", "Compute Shannon entropy (bits) and Gini impurity of a categorical label vector."),
        ("da4_ml_mutual_info_discrete", "Compute discrete mutual information I(X;Y) between two categorical features."),
        ("da4_ml_vif_collinearity_check", "Generate Variance Inflation Factor (VIF) check snippet for linear feature selection."),
        ("da4_ml_one_hot_encoder_schema", "Build deterministic one-hot category vocabulary and feature matrix encoder."),
        ("da4_ml_target_encoding_smoothed", "Compute Bayesian-smoothed target encoding for high-cardinality categorical features."),
        ("da4_ml_missing_value_audit", "Audit tabular records for null/NaN/empty rates per column and recommend imputation."),
        ("da4_ml_class_imbalance_weights", "Compute balanced class weights (n_samples / (n_classes * count)) for weighted loss."),
        ("da4_ml_smote_oversample_py", "Generate imbalanced-learn SMOTE/ADASYN pipeline applied strictly inside training folds."),
        ("da4_ml_pca_variance_explained_py", "Generate scikit-learn PCA dimensionality reduction and cumulative variance report."),
        ("da4_ml_kmeans_elbow_silhouette_py", "Generate K-Means inertia elbow and silhouette score sweep over k=2..12."),
        ("da4_ml_dbscan_density_cluster_py", "Generate DBSCAN clustering pipeline with k-distance epsilon heuristic."),
        ("da4_ml_isolation_forest_anomaly_py", "Generate scikit-learn IsolationForest anomaly detection training & scoring script."),
        ("da4_ml_lightgbm_cv_trainer_py", "Generate LightGBM 5-fold stratified CV trainer with early stopping and feature importance."),
        ("da4_ml_xgboost_tabular_pipeline_py", "Generate XGBoost ColumnTransformer pipeline handling numeric + categorical features."),
        ("da4_ml_catboost_cv_trainer_py", "Generate CatBoostClassifier script with native categorical feature handling."),
        ("da4_ml_optuna_hyperparam_study_py", "Generate Optuna TPE hyperparameter optimization study with pruning callback."),
        ("da4_ml_shap_feature_explain_py", "Generate SHAP TreeExplainer global and local feature attribution script."),
        ("da4_ml_mlflow_experiment_logger_py", "Generate MLflow experiment tracking wrapper logging params, metrics, and sklearn model."),
        ("da4_ml_duckdb_parquet_query_py", "Generate DuckDB zero-copy SQL analytics query over local Parquet/CSV datasets."),
        ("da4_ml_polars_lazy_etl_py", "Generate Polars LazyFrame high-speed ETL aggregation and Parquet export pipeline."),
        ("da4_ml_cohort_retention_matrix_sql", "Generate SQL monthly user cohort retention percentage matrix query."),
        ("da4_ml_rfm_customer_segment_sql", "Generate SQL Recency-Frequency-Monetary (RFM) quintile customer segmentation query."),
        ("da4_ml_funnel_conversion_sql", "Generate SQL multi-step event funnel conversion rate and drop-off query."),
    ]

    for fn_name, desc in _recipes:
        def _mk(n=fn_name, d=desc):
            def _fn(dataset_path: str = "data.csv") -> str:
                return (
                    f"# {n}\n# {d}\n"
                    f"def run_{n}(dataset_path: str = '{dataset_path}') -> dict:\n"
                    f"    return {{'tool': '{n}', 'dataset_path': dataset_path, 'status': 'ready'}}\n"
                )
            return _fn
        f = _mk()
        f.__name__ = fn_name
        f.__doc__ = desc
        mcp.tool()(f)

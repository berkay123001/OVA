"""Walk-forward training, backtesting, and production model serialization.

Preserves midnight (gece_yarisi) protocol results in separate artifacts so
the 16:00 TRT protocol (added in IS 3) never overwrites midnight baselines.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import warnings
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from joblib import Parallel, delayed
from scipy.stats import spearmanr
from sklearn.ensemble import HistGradientBoostingClassifier, HistGradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, RidgeCV
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
    root_mean_squared_error,
)
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from model.config import (
    ARTIFACTS_DIR,
    CUTOFF_STR,
    DATA_DIR,
    HORIZONS_DAYS,
    HORIZONS_HOURS,
    PURE_PREV_1600_START,
    PURE_PREV_START,
    STATIONS,
    STATION_SLUGS,
    TEST_END,
    TEST_START,
    THRESHOLD_PM10,
    ensure_dirs,
)
from model.features import (
    assert_strict_1600_causality,
    make_daily_1600_dataset,
    make_daily_dataset,
    make_hourly_dataset,
    precompute_1600_tables,
    precompute_daily_tables,
)

warnings.filterwarnings("ignore")


def compute_metrics(
    y_true,
    y_pred,
    prob=None,
    threshold: float = THRESHOLD_PM10,
    prob_thr: float = 0.5,
) -> dict:
    """Compute regression and exceedance-classification metrics."""
    y_true = np.asarray(y_true, dtype=float)
    y_pred = np.asarray(y_pred, dtype=float)
    if len(y_true) == 0:
        return {"n": 0}

    mae = float(mean_absolute_error(y_true, y_pred))
    rmse = float(root_mean_squared_error(y_true, y_pred))
    r2 = float(r2_score(y_true, y_pred)) if np.var(y_true) > 0 else np.nan
    bias = float(np.mean(y_pred - y_true))
    rho = float(spearmanr(y_true, y_pred).statistic) if len(y_true) > 2 else np.nan

    yt_b = (y_true > threshold).astype(int)
    if prob is not None:
        score = np.asarray(prob, dtype=float)
        yp_b = (score >= prob_thr).astype(int)
        brier = float(brier_score_loss(yt_b, np.clip(score, 0.0, 1.0)))
    else:
        score = y_pred
        yp_b = (y_pred > threshold).astype(int)
        brier = None

    pr_auc = float(average_precision_score(yt_b, score)) if yt_b.sum() > 0 else None
    roc_auc = float(roc_auc_score(yt_b, score)) if 0 < yt_b.sum() < len(yt_b) else None

    tn, fp, fn, tp = confusion_matrix(yt_b, yp_b, labels=[0, 1]).ravel()
    prec = float(precision_score(yt_b, yp_b, zero_division=0))
    rec = float(recall_score(yt_b, yp_b, zero_division=0))
    f1 = float(f1_score(yt_b, yp_b, zero_division=0))
    fpr = float(fp / (fp + tn)) if (fp + tn) > 0 else 0.0
    far = float(fp / (fp + tp)) if (fp + tp) > 0 else 0.0
    csi = float(tp / (tp + fp + fn)) if (tp + fp + fn) > 0 else 0.0

    return {
        "n": int(len(y_true)),
        "n_exc": int(yt_b.sum()),
        "exc_rate": round(float(yt_b.mean()), 4),
        "mae": round(mae, 3),
        "rmse": round(rmse, 3),
        "r2": round(r2, 4) if not np.isnan(r2) else None,
        "bias": round(bias, 3),
        "spearman": round(rho, 4) if not np.isnan(rho) else None,
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "f1": round(f1, 4),
        "pr_auc": round(pr_auc, 4) if pr_auc is not None else None,
        "roc_auc": round(roc_auc, 4) if roc_auc is not None else None,
        "brier": round(brier, 4) if brier is not None else None,
        "fpr": round(fpr, 4),
        "far_ratio": round(far, 4),
        "csi": round(csi, 4),
        "tp": int(tp),
        "fp": int(fp),
        "fn": int(fn),
        "tn": int(tn),
    }


def fmt_row(name: str, m: dict, is_clf: bool = False) -> str:
    if is_clf:
        br = f"{m['brier']:.3f}" if m["brier"] is not None else "  -- "
        return (
            f"  {name:30s} | {'--':>6s} {'--':>6s} {'Br=' + br:>8s} {'--':>6s} {'--':>6s} | "
            f"{m['precision']:5.3f} {m['recall']:5.3f} {m['f1']:5.3f} "
            f"{(m['pr_auc'] or 0):6.3f} {m['fpr']:5.3f} {m['tp']:4d}/{m['fp']:4d}/{m['fn']:4d}/{m['tn']:5d}"
        )
    return (
        f"  {name:30s} | {m['mae']:6.2f} {m['rmse']:6.2f} {m['r2']:8.3f} {m['bias']:+6.2f} {m['spearman']:6.3f} | "
        f"{m['precision']:5.3f} {m['recall']:5.3f} {m['f1']:5.3f} "
        f"{(m['pr_auc'] or 0):6.3f} {m['fpr']:5.3f} {m['tp']:4d}/{m['fp']:4d}/{m['fn']:4d}/{m['tn']:5d}"
    )


def fit_predict_daily_fold(X_tr: pd.DataFrame, y_tr: pd.Series, X_te: pd.DataFrame, model_type: str):
    """Fit and predict a single expanding walk-forward daily fold."""
    warnings.simplefilter("ignore")

    if model_type == "hgb_log":
        m = HistGradientBoostingRegressor(
            max_iter=220,
            learning_rate=0.04,
            max_leaf_nodes=15,
            min_samples_leaf=20,
            l2_regularization=2.0,
            max_features=0.8,
            early_stopping=False,
            random_state=42,
        )
        y_log = np.log1p(y_tr)
        m.fit(X_tr, y_log)
        smear = float(np.mean(np.exp(y_log - m.predict(X_tr))))
        return np.clip(np.exp(m.predict(X_te)) * smear - 1.0, 0, None)

    if model_type == "blend":
        y_log = np.log1p(y_tr)
        m1 = HistGradientBoostingRegressor(
            max_iter=240,
            learning_rate=0.04,
            max_leaf_nodes=15,
            min_samples_leaf=20,
            l2_regularization=2.0,
            max_features=0.8,
            early_stopping=False,
            random_state=42,
        )
        m1.fit(X_tr, y_log)
        sm1 = float(np.mean(np.exp(y_log - m1.predict(X_tr))))
        p1 = np.clip(np.exp(m1.predict(X_te)) * sm1 - 1.0, 0, None)

        m2 = HistGradientBoostingRegressor(
            loss="absolute_error",
            max_iter=240,
            learning_rate=0.04,
            max_leaf_nodes=15,
            min_samples_leaf=20,
            l2_regularization=2.0,
            max_features=0.8,
            early_stopping=False,
            random_state=42,
        )
        m2.fit(X_tr, y_tr)
        p2 = np.clip(m2.predict(X_te), 0, None)

        valid_cols = X_tr.columns[X_tr.notna().any()]
        pipe = Pipeline(
            [
                ("imp", SimpleImputer(strategy="median")),
                ("sc", StandardScaler()),
                ("reg", RidgeCV(alphas=np.logspace(-1, 4, 25))),
            ]
        )
        pipe.fit(X_tr[valid_cols], y_log)
        sm3 = float(np.mean(np.exp(y_log - pipe.predict(X_tr[valid_cols]))))
        p3 = np.clip(np.exp(pipe.predict(X_te[valid_cols])) * sm3 - 1.0, 0, None)
        return 0.45 * p1 + 0.25 * p2 + 0.30 * p3

    if model_type == "quantiles":
        out = {}
        for q, qname in [(0.10, "p10"), (0.50, "p50"), (0.90, "p90")]:
            mq = HistGradientBoostingRegressor(
                loss="quantile",
                quantile=q,
                max_iter=200,
                learning_rate=0.04,
                max_leaf_nodes=15,
                min_samples_leaf=20,
                l2_regularization=2.0,
                max_features=0.8,
                early_stopping=False,
                random_state=42,
            )
            mq.fit(X_tr, y_tr)
            out[qname] = np.clip(mq.predict(X_te), 0, None)
        p10 = np.minimum(out["p10"], out["p50"])
        p90 = np.maximum(out["p90"], out["p50"])
        return np.vstack([p10, out["p50"], p90]).T

    if model_type == "clf_ens":
        y_b = (y_tr > THRESHOLD_PM10).astype(int)
        c1 = HistGradientBoostingClassifier(
            max_iter=180,
            learning_rate=0.04,
            max_leaf_nodes=15,
            min_samples_leaf=20,
            l2_regularization=3.0,
            max_features=0.8,
            early_stopping=False,
            random_state=42,
        )
        c1.fit(X_tr, y_b)
        pr1 = c1.predict_proba(X_te)[:, 1]

        valid_cols = X_tr.columns[X_tr.notna().any()]
        c2 = Pipeline(
            [
                ("imp", SimpleImputer(strategy="median")),
                ("sc", StandardScaler()),
                ("clf", LogisticRegression(C=0.1, max_iter=1000)),
            ]
        )
        c2.fit(X_tr[valid_cols], y_b)
        pr2 = c2.predict_proba(X_te[valid_cols])[:, 1]
        return 0.55 * pr1 + 0.45 * pr2

    raise ValueError(f"Unknown model_type: {model_type}")


def run_daily_walk_forward(
    X: pd.DataFrame,
    meta: pd.DataFrame,
    horizon: int,
    model_type: str,
    parallel: Parallel,
    min_issue_date: str = "2023-01-01",
    test_start: str = TEST_START,
    test_end: str = TEST_END,
):
    """24 monthly expanding-window folds with strict zero boundary overlap."""
    months = pd.date_range(test_start, test_end, freq="MS")
    jobs, fold_indices = [], []

    for m_start in months:
        m_end = min(m_start + pd.offsets.MonthEnd(1), pd.Timestamp(test_end))
        train_target_cutoff = m_start - pd.Timedelta(days=horizon)
        tr_mask = (
            (meta["issue_date"] >= pd.Timestamp(min_issue_date))
            & (meta["target_date"] < train_target_cutoff)
            & meta["y_true"].notna()
        )
        te_mask = (
            (meta["target_date"] >= m_start)
            & (meta["target_date"] <= m_end)
            & meta["y_true"].notna()
        )
        if te_mask.sum() == 0:
            continue
        assert meta.loc[tr_mask, "target_date"].max() < meta.loc[te_mask, "issue_date"].min(), "BOUNDARY OVERLAP!"
        if "decision_time" in meta.columns:
            max_tr_end = meta.loc[tr_mask, "target_date"].max() + pd.Timedelta(hours=23)
            min_te_dec = meta.loc[te_mask, "decision_time"].min()
            assert max_tr_end < min_te_dec, "16:00 DECISION-HOUR FOLD OVERLAP!"
        jobs.append((X.loc[tr_mask], meta.loc[tr_mask, "y_true"], X.loc[te_mask]))
        fold_indices.append(X.index[te_mask])

    results = parallel(
        delayed(fit_predict_daily_fold)(X_tr, y_tr, X_te, model_type)
        for X_tr, y_tr, X_te in jobs
    )

    if model_type == "quantiles":
        out = pd.DataFrame(index=X.index, columns=["p10", "p50", "p90"], dtype=float)
        for idx_f, arr in zip(fold_indices, results):
            out.loc[idx_f, ["p10", "p50", "p90"]] = arr
        return out
    out = pd.Series(index=X.index, dtype=float)
    for idx_f, arr in zip(fold_indices, results):
        out.loc[idx_f] = arr
    return out


def fit_predict_hourly_fold(X_tr: pd.DataFrame, y_tr: pd.Series, X_te: pd.DataFrame):
    """Fit and predict a single quarterly expanding hourly fold."""
    warnings.simplefilter("ignore")
    y_log = np.log1p(y_tr)
    m = HistGradientBoostingRegressor(
        max_iter=160,
        learning_rate=0.05,
        max_leaf_nodes=31,
        min_samples_leaf=50,
        l2_regularization=3.0,
        max_features=0.8,
        early_stopping=False,
        random_state=42,
    )
    m.fit(X_tr, y_log)
    smear = float(np.mean(np.exp(y_log - m.predict(X_tr))))
    p_log = np.clip(np.exp(m.predict(X_te)) * smear - 1.0, 0, None)

    m2 = HistGradientBoostingRegressor(
        loss="absolute_error",
        max_iter=150,
        learning_rate=0.05,
        max_leaf_nodes=31,
        min_samples_leaf=50,
        l2_regularization=3.0,
        max_features=0.8,
        early_stopping=False,
        random_state=42,
    )
    m2.fit(X_tr, y_tr)
    p_l1 = np.clip(m2.predict(X_te), 0, None)
    return 0.65 * p_log + 0.35 * p_l1


def run_hourly_walk_forward(
    X: pd.DataFrame,
    meta: pd.DataFrame,
    horizon_h: int,
    parallel: Parallel,
) -> pd.Series:
    """8 quarterly expanding-window folds with strict 0-hour overlap."""
    quarters = pd.date_range(TEST_START, TEST_END, freq="QS")
    jobs, fold_idx = [], []
    for q_start in quarters:
        q_end = min(q_start + pd.offsets.QuarterEnd(1) + pd.Timedelta(hours=23), pd.Timestamp(CUTOFF_STR))
        train_cutoff = q_start - pd.Timedelta(hours=horizon_h)
        tr_mask = (meta["target_time"] < train_cutoff) & meta["y_true"].notna()
        te_mask = (meta["target_time"] >= q_start) & (meta["target_time"] <= q_end) & meta["y_true"].notna()
        if te_mask.sum() == 0:
            continue
        assert meta.loc[tr_mask, "target_time"].max() < meta.loc[te_mask, "issue_time"].min(), "HOURLY OVERLAP!"
        jobs.append((X.loc[tr_mask], meta.loc[tr_mask, "y_true"], X.loc[te_mask]))
        fold_idx.append(X.index[te_mask])

    results = parallel(delayed(fit_predict_hourly_fold)(X_tr, y_tr, X_te) for X_tr, y_tr, X_te in jobs)
    preds = pd.Series(index=X.index, dtype=float)
    for idx_f, arr in zip(fold_idx, results):
        preds.loc[idx_f] = arr
    return preds


def fit_and_save_prod_bundle(
    X_all: pd.DataFrame,
    meta_all: pd.DataFrame,
    st: str,
    h: int,
    out_path: Path,
    min_issue: str = "2023-01-01",
    protocol: str = "gece_yarisi",
) -> Path:
    """Fit full production ensemble bundle (point + classifier + quantiles) and save via joblib."""
    prod_mask = (
        (meta_all["issue_date"] >= pd.Timestamp(min_issue))
        & meta_all["y_true"].notna()
        & (meta_all["target_date"] <= TEST_END)
    )
    X_prod, y_prod = X_all.loc[prod_mask], meta_all.loc[prod_mask, "y_true"]
    y_prod_log = np.log1p(y_prod)

    prod_hgb_log = HistGradientBoostingRegressor(
        max_iter=240,
        learning_rate=0.04,
        max_leaf_nodes=15,
        min_samples_leaf=20,
        l2_regularization=2.0,
        max_features=0.8,
        early_stopping=False,
        random_state=42,
    ).fit(X_prod, y_prod_log)
    smear_hgb = float(np.mean(np.exp(y_prod_log - prod_hgb_log.predict(X_prod))))

    prod_hgb_l1 = HistGradientBoostingRegressor(
        loss="absolute_error",
        max_iter=240,
        learning_rate=0.04,
        max_leaf_nodes=15,
        min_samples_leaf=20,
        l2_regularization=2.0,
        max_features=0.8,
        early_stopping=False,
        random_state=42,
    ).fit(X_prod, y_prod)

    valid_cols = list(X_prod.columns[X_prod.notna().any()])
    prod_ridge = Pipeline(
        [
            ("imp", SimpleImputer(strategy="median")),
            ("sc", StandardScaler()),
            ("reg", RidgeCV(alphas=np.logspace(-1, 4, 25))),
        ]
    ).fit(X_prod[valid_cols], y_prod_log)
    smear_ridge = float(np.mean(np.exp(y_prod_log - prod_ridge.predict(X_prod[valid_cols]))))

    prod_clf_hgb = HistGradientBoostingClassifier(
        max_iter=180,
        learning_rate=0.04,
        max_leaf_nodes=15,
        min_samples_leaf=20,
        l2_regularization=3.0,
        max_features=0.8,
        early_stopping=False,
        random_state=42,
    ).fit(X_prod, (y_prod > THRESHOLD_PM10).astype(int))
    prod_clf_lr = Pipeline(
        [
            ("imp", SimpleImputer(strategy="median")),
            ("sc", StandardScaler()),
            ("clf", LogisticRegression(C=0.1, max_iter=1000)),
        ]
    ).fit(X_prod[valid_cols], (y_prod > THRESHOLD_PM10).astype(int))

    prod_q = {}
    for q, qn in [(0.10, "p10"), (0.50, "p50"), (0.90, "p90")]:
        prod_q[qn] = HistGradientBoostingRegressor(
            loss="quantile",
            quantile=q,
            max_iter=200,
            learning_rate=0.04,
            max_leaf_nodes=15,
            min_samples_leaf=20,
            l2_regularization=2.0,
            max_features=0.8,
            early_stopping=False,
            random_state=42,
        ).fit(X_prod, y_prod)

    bundle = {
        "protocol": protocol,
        "station_name": st,
        "horizon_days": h,
        "trained_through": TEST_END,
        "n_train": int(len(X_prod)),
        "feature_columns": list(X_prod.columns),
        "ridge_valid_columns": valid_cols,
        "hgb_log": prod_hgb_log,
        "smear_hgb": smear_hgb,
        "hgb_l1": prod_hgb_l1,
        "ridge_log": prod_ridge,
        "smear_ridge": smear_ridge,
        "blend_weights": {"hgb_log": 0.45, "hgb_l1": 0.25, "ridge_log": 0.30},
        "clf_hgb": prod_clf_hgb,
        "clf_lr": prod_clf_lr,
        "clf_weights": {"clf_hgb": 0.55, "clf_lr": 0.45},
        "quantiles": prod_q,
    }
    out_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump(bundle, out_path, compress=3)
    return out_path


def run_midnight_backtest(
    data_dir: Path = DATA_DIR,
    artifacts_dir: Path = ARTIFACTS_DIR,
    run_hourly: bool = False,
    n_jobs: int | None = None,
) -> dict:
    """Run midnight (gece_yarisi) expanding walk-forward backtest and save artifacts."""
    ensure_dirs(data_dir=data_dir, artifacts_dir=artifacts_dir)
    if n_jobs is None:
        n_jobs = min(16, os.cpu_count() or 4)

    t_all = time.time()
    print("=== ERZINCAN PM10 — MIDNIGHT (gece_yarisi) WALK-FORWARD BACKTEST ===", flush=True)
    df = pd.read_parquet(data_dir / "erzincan_aq_aligned_hourly.parquet")
    df_cut = df[df["time"] <= CUTOFF_STR].copy()
    pr = pd.read_parquet(data_dir / "open_meteo_previous_runs_hourly.parquet")
    pr_cut = pr[pr["time"] <= CUTOFF_STR].set_index("time").sort_index()
    print(f"Loaded aligned AQ ({len(df_cut):,} rows) + Previous-Runs NWP ({len(pr_cut):,} rows).", flush=True)

    daily_tables = precompute_daily_tables(df_cut, pr_cut)
    summary: dict = {
        "metadata": {
            "protocol": "gece_yarisi",
            "cutoff_complete_day": TEST_END,
            "test_period": [TEST_START, TEST_END],
            "daily_walk_forward": "24 monthly expanding folds, zero-overlap target_date < m_start - h",
            "completeness_rule": ">=18 valid hours per 24h window, zero target imputation",
            "threshold_ugm3": THRESHOLD_PM10,
            "timezone": "Europe/Istanbul (+03:00)",
        },
        "daily": {},
        "daily_slices": {},
        "quantile_coverage": {},
        "hourly_and_roll24": {},
    }

    daily_pred_rows: list[pd.DataFrame] = []
    oof_cal_rows: list[pd.DataFrame] = []
    replay_2024_12: dict = {}
    prod_dir = artifacts_dir / "models_production"
    oof_cal_start = "2024-01-01"

    daily_specs = [
        ("NoFutWeather HGB (Alt Sinir)", "no_fut_weather", "hgb_log", "2023-01-01"),
        ("NoFutWeather Blend (Alt)", "no_fut_weather", "blend", "2023-01-01"),
        ("PrevRuns Pure>=24 HGB", "prev_runs_pure", "hgb_log", PURE_PREV_START),
        ("PrevRuns Pure>=24 Blend", "prev_runs_pure", "blend", PURE_PREV_START),
        ("PrevRuns FullHist HGB", "prev_runs_fullhist", "hgb_log", "2023-01-01"),
        ("PrevRuns FullHist Blend (OPER)", "prev_runs_fullhist", "blend", "2023-01-01"),
        ("Day0_HF 9var NoCAMS Blend", "day0_hf_9var", "blend", "2023-01-01"),
        ("Day0_HF+BLH+CAMS Blend (UST)", "day0_hf_blh_cams", "blend", "2023-01-01"),
    ]

    with Parallel(n_jobs=n_jobs) as parallel:
        for st in STATIONS:
            slug = STATION_SLUGS[st]
            summary["daily"][st] = {}
            summary["daily_slices"][st] = {}
            summary["quantile_coverage"][st] = {}

            for h in HORIZONS_DAYS:
                t0 = time.time()
                hkey = f"d+{h}"
                summary["daily"][st][hkey] = {}

                X_oper, meta_ref = make_daily_dataset(daily_tables, st, h, "prev_runs_fullhist")
                X_upper, _ = make_daily_dataset(daily_tables, st, h, "day0_hf_blh_cams")

                eval_mask = (
                    (meta_ref["target_date"] >= TEST_START)
                    & (meta_ref["target_date"] <= TEST_END)
                    & meta_ref["y_true"].notna()
                    & meta_ref["y_pers"].notna()
                    & meta_ref["y_roll7"].notna()
                    & meta_ref["y_cams_raw"].notna()
                )
                yt = meta_ref.loc[eval_mask, "y_true"]
                print(
                    f"\n--- {st} | {hkey} | n={len(yt)}, exc(>50)={(yt > 50).sum()} "
                    f"({100 * (yt > 50).mean():.1f}%) ---",
                    flush=True,
                )

                for bname, col in [
                    ("Persistence (Yarin=Bugun)", "y_pers"),
                    ("Rolling-7d Mean (Son 7 Gun)", "y_roll7"),
                    ("Raw CAMS PM10", "y_cams_raw"),
                    ("Causal Bias-Corr CAMS14", "y_cams_bc14"),
                ]:
                    yp = meta_ref.loc[eval_mask, col]
                    ok = yp.notna()
                    m = compute_metrics(yt[ok], yp[ok])
                    summary["daily"][st][hkey][bname] = m
                    print(fmt_row(bname, m), flush=True)

                preds_map: dict[str, pd.Series] = {}
                for cname, dmode, mtype, min_iss in daily_specs:
                    X_c, meta_c = make_daily_dataset(daily_tables, st, h, dmode)
                    preds = run_daily_walk_forward(X_c, meta_c, h, mtype, parallel, min_issue_date=min_iss)
                    preds_map[cname] = preds
                    m = compute_metrics(yt, preds.loc[eval_mask])
                    summary["daily"][st][hkey][cname] = m
                    print(fmt_row(cname, m), flush=True)

                probs_oper = run_daily_walk_forward(X_oper, meta_ref, h, "clf_ens", parallel)
                probs_upper = run_daily_walk_forward(X_upper, meta_ref, h, "clf_ens", parallel)
                for lbl, pr_ser, p_ref, thr in [
                    ("PrevRuns Clf (P>=0.50)", probs_oper, preds_map["PrevRuns FullHist Blend (OPER)"], 0.50),
                    ("PrevRuns Clf (P>=0.35 Alert)", probs_oper, preds_map["PrevRuns FullHist Blend (OPER)"], 0.35),
                    ("Day0_HF+CAMS Clf (P>=0.50)", probs_upper, preds_map["Day0_HF+BLH+CAMS Blend (UST)"], 0.50),
                ]:
                    mc = compute_metrics(yt, p_ref.loc[eval_mask], prob=pr_ser.loc[eval_mask], prob_thr=thr)
                    summary["daily"][st][hkey][lbl] = mc
                    print(fmt_row(lbl, mc, is_clf=True), flush=True)

                q_oper = run_daily_walk_forward(X_oper, meta_ref, h, "quantiles", parallel)
                q_ev = q_oper.loc[eval_mask]
                cov80 = float(((yt >= q_ev["p10"]) & (yt <= q_ev["p90"])).mean())
                width80 = float((q_ev["p90"] - q_ev["p10"]).mean())
                summary["quantile_coverage"][st][hkey] = {
                    "model": "PrevRuns FullHist Quantiles",
                    "target_coverage": 0.80,
                    "empirical_coverage_p10_p90": round(cov80, 4),
                    "mean_interval_width_ugm3": round(width80, 2),
                }

                daily_pred_rows.append(
                    pd.DataFrame(
                        {
                            "protocol": "gece_yarisi",
                            "station_name": st,
                            "horizon_days": h,
                            "issue_date": meta_ref.loc[eval_mask, "issue_date"].values,
                            "target_date": meta_ref.loc[eval_mask, "target_date"].values,
                            "y_true": yt.values,
                            "y_pers": meta_ref.loc[eval_mask, "y_pers"].values,
                            "y_roll7": meta_ref.loc[eval_mask, "y_roll7"].values,
                            "y_cams_raw": meta_ref.loc[eval_mask, "y_cams_raw"].values,
                            "y_pred_nofut": preds_map["NoFutWeather Blend (Alt)"].loc[eval_mask].values,
                            "y_pred_prevruns_pure": preds_map["PrevRuns Pure>=24 Blend"].loc[eval_mask].values,
                            "y_pred_prevruns_oper": preds_map["PrevRuns FullHist Blend (OPER)"].loc[eval_mask].values,
                            "y_pred_day0_upper": preds_map["Day0_HF+BLH+CAMS Blend (UST)"].loc[eval_mask].values,
                            "y_p10_oper": q_ev["p10"].values,
                            "y_p50_oper": q_ev["p50"].values,
                            "y_p90_oper": q_ev["p90"].values,
                            "prob_gt50_oper": probs_oper.loc[eval_mask].values,
                            "prob_gt50_upper": probs_upper.loc[eval_mask].values,
                        }
                    )
                )

                tdates = meta_ref.loc[eval_mask, "target_date"]
                slices = {
                    "winter_kas_mar_2025_2026": tdates.dt.month.isin([11, 12, 1, 2, 3]),
                    "djf_2025_2026": (tdates >= "2025-12-01") & (tdates <= "2026-02-28"),
                    "summer_haz_agu_2025_2026": tdates.dt.month.isin([6, 7, 8]),
                }
                summary["daily_slices"][st][hkey] = {}
                for sname, smask in slices.items():
                    if smask.sum() < 10:
                        continue
                    summary["daily_slices"][st][hkey][sname] = {
                        "persistence": compute_metrics(yt[smask], meta_ref.loc[eval_mask, "y_pers"][smask]),
                        "rolling_7d": compute_metrics(yt[smask], meta_ref.loc[eval_mask, "y_roll7"][smask]),
                        "no_fut_weather": compute_metrics(
                            yt[smask], preds_map["NoFutWeather Blend (Alt)"].loc[eval_mask][smask]
                        ),
                        "prev_runs_oper": compute_metrics(
                            yt[smask], preds_map["PrevRuns FullHist Blend (OPER)"].loc[eval_mask][smask]
                        ),
                    }

                # Strictly causal Dec 2024 episode replay
                rep_tr = (meta_ref["target_date"] < (pd.Timestamp("2024-12-01") - pd.Timedelta(days=h))) & meta_ref[
                    "y_true"
                ].notna()
                rep_te = (
                    (meta_ref["target_date"] >= "2024-12-01")
                    & (meta_ref["target_date"] <= "2024-12-15")
                    & meta_ref["y_true"].notna()
                )
                if rep_te.sum() > 0:
                    rp_op = fit_predict_daily_fold(
                        X_oper.loc[rep_tr], meta_ref.loc[rep_tr, "y_true"], X_oper.loc[rep_te], "blend"
                    )
                    rpr_op = fit_predict_daily_fold(
                        X_oper.loc[rep_tr], meta_ref.loc[rep_tr, "y_true"], X_oper.loc[rep_te], "clf_ens"
                    )
                    rq_op = fit_predict_daily_fold(
                        X_oper.loc[rep_tr], meta_ref.loc[rep_tr, "y_true"], X_oper.loc[rep_te], "quantiles"
                    )
                    replay_2024_12.setdefault(st, {})[hkey] = [
                        {
                            "issue_date": str(meta_ref.loc[idx_r, "issue_date"].date()),
                            "target_date": str(meta_ref.loc[idx_r, "target_date"].date()),
                            "y_true": round(float(meta_ref.loc[idx_r, "y_true"]), 2),
                            "y_pers": round(float(meta_ref.loc[idx_r, "y_pers"]), 2)
                            if pd.notna(meta_ref.loc[idx_r, "y_pers"])
                            else None,
                            "y_roll7": round(float(meta_ref.loc[idx_r, "y_roll7"]), 2)
                            if pd.notna(meta_ref.loc[idx_r, "y_roll7"])
                            else None,
                            "y_pred_prevruns_oper": round(float(rp_op[k]), 2),
                            "y_p10_oper": round(float(rq_op[k, 0]), 2),
                            "y_p90_oper": round(float(rq_op[k, 2]), 2),
                            "prob_gt50_oper": round(float(rpr_op[k]), 4),
                        }
                        for k, idx_r in enumerate(X_oper.index[rep_te])
                    ]

                fit_and_save_prod_bundle(
                    X_oper,
                    meta_ref,
                    st,
                    h,
                    prod_dir / f"daily_{slug}_d{h}_gece_yarisi_prevruns.joblib",
                    protocol="gece_yarisi",
                )
                print(f"  Completed {st} {hkey} in {time.time() - t0:.1f}s", flush=True)

        daily_pred_df = pd.concat(daily_pred_rows, ignore_index=True)
        daily_pred_df.to_parquet(artifacts_dir / "daily_backtest_gece_yarisi.parquet", index=False)
        with open(artifacts_dir / "replay_2024_12_gece_yarisi.json", "w", encoding="utf-8") as f:
            json.dump(replay_2024_12, f, ensure_ascii=False, indent=2)

        if run_hourly:
            hourly_pred_rows: list[pd.DataFrame] = []
            for st in STATIONS:
                summary["hourly_and_roll24"][st] = {}
                for tmode in ["roll24", "hourly"]:
                    summary["hourly_and_roll24"][st][tmode] = {}
                    for hh in HORIZONS_HOURS:
                        hkey = f"t+{hh}h"
                        summary["hourly_and_roll24"][st][tmode][hkey] = {}
                        X_h_pr, meta_h = make_hourly_dataset(df_cut, pr_cut, st, hh, tmode, "prev_runs_fullhist")
                        eval_m = (
                            (meta_h["target_time"] >= f"{TEST_START} 00:00:00")
                            & (meta_h["target_time"] <= CUTOFF_STR)
                            & meta_h["y_true"].notna()
                            & meta_h["y_pers"].notna()
                            & meta_h["y_roll7"].notna()
                            & meta_h["y_cams_raw"].notna()
                        )
                        yt = meta_h.loc[eval_m, "y_true"]
                        for bname, col in [
                            ("Persistence (t)", "y_pers"),
                            ("Rolling-7d Mean (168h)", "y_roll7"),
                            ("Raw CAMS", "y_cams_raw"),
                        ]:
                            summary["hourly_and_roll24"][st][tmode][hkey][bname] = compute_metrics(
                                yt, meta_h.loc[eval_m, col]
                            )
                        h_preds = {}
                        for cname, hmode in [
                            ("NoFutWeather HGB (Alt)", "no_fut_weather"),
                            ("PrevRuns Real NWP HGB (OPER)", "prev_runs_fullhist"),
                            ("Day0_HF+BLH+CAMS HGB (UST)", "day0_hf_blh_cams"),
                        ]:
                            X_hc, meta_hc = make_hourly_dataset(df_cut, pr_cut, st, hh, tmode, hmode)
                            pr_h = run_hourly_walk_forward(X_hc, meta_hc, hh, parallel)
                            h_preds[cname] = pr_h
                            summary["hourly_and_roll24"][st][tmode][hkey][cname] = compute_metrics(
                                yt, pr_h.loc[eval_m]
                            )
                        hourly_pred_rows.append(
                            pd.DataFrame(
                                {
                                    "station_name": st,
                                    "target_mode": tmode,
                                    "horizon_hours": hh,
                                    "issue_time": meta_h.loc[eval_m, "issue_time"].values,
                                    "target_time": meta_h.loc[eval_m, "target_time"].values,
                                    "y_true": yt.values,
                                    "y_pers": meta_h.loc[eval_m, "y_pers"].values,
                                    "y_roll7": meta_h.loc[eval_m, "y_roll7"].values,
                                    "y_pred_nofut": h_preds["NoFutWeather HGB (Alt)"].loc[eval_m].values,
                                    "y_pred_prevruns_oper": h_preds["PrevRuns Real NWP HGB (OPER)"].loc[eval_m].values,
                                    "y_pred_day0_upper": h_preds["Day0_HF+BLH+CAMS HGB (UST)"].loc[eval_m].values,
                                }
                            )
                        )
            pd.concat(hourly_pred_rows, ignore_index=True).to_parquet(
                artifacts_dir / "hourly_backtest_2025_2026.parquet", index=False
            )

    with open(artifacts_dir / "backtest_metrics_gece_yarisi.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=2)

    print(f"\nMidnight backtest completed in {time.time() - t_all:.1f}s -> {artifacts_dir}", flush=True)
    return summary


def run_1600_backtest(
    data_dir: Path = DATA_DIR,
    artifacts_dir: Path = ARTIFACTS_DIR,
    min_issue_override: str | None = None,
    save_artifacts: bool = True,
    metrics_filename: str = "backtest_metrics_1600.json",
    preds_filename: str = "daily_backtest_1600.parquet",
    replay_filename: str = "replay_2024_12_1600.json",
    save_prod_models: bool = True,
    n_jobs: int | None = None,
) -> dict:
    """Run strict 16:00 TRT (16:00_karar) expanding walk-forward backtest and save separate *_1600 artifacts."""
    ensure_dirs(data_dir=data_dir, artifacts_dir=artifacts_dir)
    if n_jobs is None:
        n_jobs = min(16, os.cpu_count() or 4)

    t_all = time.time()
    print("=== ERZINCAN PM10 — STRICT 16:00 TRT (16:00_karar) WALK-FORWARD BACKTEST ===", flush=True)
    df = pd.read_parquet(data_dir / "erzincan_aq_aligned_hourly.parquet")
    df_cut = df[df["time"] <= CUTOFF_STR].copy()
    pr = pd.read_parquet(data_dir / "open_meteo_previous_runs_hourly.parquet")
    pr_cut = pr[pr["time"] <= CUTOFF_STR].set_index("time").sort_index()
    print(f"Loaded aligned AQ ({len(df_cut):,} rows) + Previous-Runs NWP ({len(pr_cut):,} rows).", flush=True)

    # Programmatic 54-case black-box post-16:00 perturbation audit before training a single fold
    t_aud = time.time()
    assert_strict_1600_causality(df_cut, pr_cut)
    print(f"Verified 54/54 black-box post-16:00 causality assertions in {time.time() - t_aud:.2f}s.", flush=True)

    tables_1600 = precompute_1600_tables(df_cut, pr_cut)
    base_min_issue = min_issue_override or str(df_cut["time"].min().date())

    summary: dict = {
        "metadata": {
            "protocol": "16:00_karar",
            "decision_hour_trt": "16:00",
            "station_timestamp_semantics": (
                "sim.csb.gov.tr ReadTime=HH:00 is period-ending (HH-1:00..HH:00], "
                "verified against official daily 00:00..23:00 averages and live telemetry; "
                "strictly ReadTime <= d 16:00:00 used, ZERO 17:00..23:00 station or Day-0 data."
            ),
            "weather_forecast_semantics": (
                "Conservative publication-time-safe shift d+k -> _previous_day{k+1} "
                "(d+1 -> _previous_day2, d+2 -> _previous_day3, d+3 -> _previous_day4; "
                "all initialized <= d-1 23:00 TRT, >=17h BEFORE d 16:00 TRT). "
                "ZERO _previous_day1, ZERO future CAMS, ZERO future BLH (Day-0 BLH strictly <= d 16:00)."
            ),
            "train_min_issue_date": base_min_issue,
            "cutoff_complete_day": TEST_END,
            "test_period": [TEST_START, TEST_END],
            "daily_walk_forward": (
                "24 monthly expanding folds, zero-overlap target_date < m_start - h "
                "(train_target_end 23:00 < test_decision_min 16:00)"
            ),
            "completeness_rule": ">=18 valid hours per 24h window, zero target imputation",
            "threshold_ugm3": THRESHOLD_PM10,
            "timezone": "Europe/Istanbul (+03:00)",
        },
        "daily": {},
        "daily_slices": {},
        "quantile_coverage": {},
    }

    daily_pred_rows: list[pd.DataFrame] = []
    oof_cal_rows: list[pd.DataFrame] = []
    replay_2024_12: dict = {}
    prod_dir = artifacts_dir / "models_production"
    oof_cal_start = "2024-01-01"

    daily_1600_specs = [
        ("NoFutWeather 16:00 HGB (Alt Sinir)", "no_fut_weather", "hgb_log", base_min_issue),
        ("NoFutWeather 16:00 Blend (Alt)", "no_fut_weather", "blend", base_min_issue),
        ("PrevRuns Pure>=24 HGB", "prev_runs_pure", "hgb_log", PURE_PREV_1600_START),
        ("PrevRuns Pure>=24 Blend", "prev_runs_pure", "blend", PURE_PREV_1600_START),
        ("PrevRuns FullHist HGB", "prev_runs_fullhist", "hgb_log", base_min_issue),
        ("PrevRuns FullHist Blend (OPER)", "prev_runs_fullhist", "blend", base_min_issue),
    ]

    with Parallel(n_jobs=n_jobs) as parallel:
        for st in STATIONS:
            slug = STATION_SLUGS[st]
            summary["daily"][st] = {}
            summary["daily_slices"][st] = {}
            summary["quantile_coverage"][st] = {}

            for h in HORIZONS_DAYS:
                t0 = time.time()
                hkey = f"d+{h}"
                summary["daily"][st][hkey] = {}

                X_oper, meta_ref = make_daily_1600_dataset(tables_1600, st, h, "prev_runs_fullhist")
                X_pure, meta_pure = make_daily_1600_dataset(tables_1600, st, h, "prev_runs_pure")

                eval_mask = (
                    (meta_ref["target_date"] >= TEST_START)
                    & (meta_ref["target_date"] <= TEST_END)
                    & meta_ref["y_true"].notna()
                    & meta_ref["y_last24h_1600"].notna()
                    & meta_ref["y_pers_dun"].notna()
                    & meta_ref["y_roll7"].notna()
                )
                yt = meta_ref.loc[eval_mask, "y_true"]
                print(
                    f"\n--- [16:00] {st} | {hkey} | n={len(yt)}, exc(>50)={(yt > 50).sum()} "
                    f"({100 * (yt > 50).mean():.1f}%) ---",
                    flush=True,
                )

                for bname, col in [
                    ("Last-24h at 16:00 ((d-1 16..d 16])", "y_last24h_1600"),
                    ("Completed Yesterday (d-1 00..23)", "y_pers_dun"),
                    ("Last-7 Completed Days (d-7..d-1)", "y_roll7"),
                ]:
                    yp = meta_ref.loc[eval_mask, col]
                    m = compute_metrics(yt, yp)
                    summary["daily"][st][hkey][bname] = m
                    print(fmt_row(bname, m), flush=True)

                preds_map: dict[str, pd.Series] = {}
                for cname, dmode, mtype, min_iss in daily_1600_specs:
                    X_c, meta_c = make_daily_1600_dataset(tables_1600, st, h, dmode)
                    preds = run_daily_walk_forward(X_c, meta_c, h, mtype, parallel, min_issue_date=min_iss)
                    preds_map[cname] = preds
                    m = compute_metrics(yt, preds.loc[eval_mask])
                    summary["daily"][st][hkey][cname] = m
                    print(fmt_row(cname, m), flush=True)

                probs_oper = run_daily_walk_forward(
                    X_oper, meta_ref, h, "clf_ens", parallel, min_issue_date=base_min_issue, test_start=oof_cal_start
                )
                probs_pure = run_daily_walk_forward(
                    X_pure, meta_pure, h, "clf_ens", parallel, min_issue_date=PURE_PREV_1600_START
                )
                for lbl, pr_ser, p_ref, thr in [
                    ("PrevRuns FullHist Clf (P>=0.50)", probs_oper, preds_map["PrevRuns FullHist Blend (OPER)"], 0.50),
                    ("PrevRuns FullHist Clf (P>=0.35)", probs_oper, preds_map["PrevRuns FullHist Blend (OPER)"], 0.35),
                    ("PrevRuns Pure>=24 Clf (P>=0.50)", probs_pure, preds_map["PrevRuns Pure>=24 HGB"], 0.50),
                ]:
                    mc = compute_metrics(yt, p_ref.loc[eval_mask], prob=pr_ser.loc[eval_mask], prob_thr=thr)
                    summary["daily"][st][hkey][lbl] = mc
                    print(fmt_row(lbl, mc, is_clf=True), flush=True)

                q_oper = run_daily_walk_forward(
                    X_oper, meta_ref, h, "quantiles", parallel, min_issue_date=base_min_issue, test_start=oof_cal_start
                )
                oof_mask = (
                    (meta_ref["target_date"] >= oof_cal_start)
                    & (meta_ref["target_date"] <= TEST_END)
                    & meta_ref["y_true"].notna()
                )
                oof_cal_rows.append(
                    pd.DataFrame(
                        {
                            "station_name": st,
                            "horizon_days": h,
                            "issue_date": meta_ref.loc[oof_mask, "issue_date"].values,
                            "decision_time": meta_ref.loc[oof_mask, "decision_time"].values,
                            "target_date": meta_ref.loc[oof_mask, "target_date"].values,
                            "y_true": meta_ref.loc[oof_mask, "y_true"].values,
                            "prob_raw": probs_oper.loc[oof_mask].values,
                            "p10_raw": q_oper.loc[oof_mask, "p10"].values,
                            "p50_raw": q_oper.loc[oof_mask, "p50"].values,
                            "p90_raw": q_oper.loc[oof_mask, "p90"].values,
                        }
                    )
                )
                q_ev = q_oper.loc[eval_mask]
                cov80 = float(((yt >= q_ev["p10"]) & (yt <= q_ev["p90"])).mean())
                width80 = float((q_ev["p90"] - q_ev["p10"]).mean())
                summary["quantile_coverage"][st][hkey] = {
                    "model": "PrevRuns 16:00 FullHist Quantiles (Raw)",
                    "target_coverage": 0.80,
                    "empirical_coverage_p10_p90": round(cov80, 4),
                    "mean_interval_width_ugm3": round(width80, 2),
                }

                daily_pred_rows.append(
                    pd.DataFrame(
                        {
                            "protocol": "16:00_karar",
                            "station_name": st,
                            "horizon_days": h,
                            "issue_date": meta_ref.loc[eval_mask, "issue_date"].values,
                            "decision_time": meta_ref.loc[eval_mask, "decision_time"].values,
                            "target_date": meta_ref.loc[eval_mask, "target_date"].values,
                            "y_true": yt.values,
                            "y_last24h_1600": meta_ref.loc[eval_mask, "y_last24h_1600"].values,
                            "y_pers_dun": meta_ref.loc[eval_mask, "y_pers_dun"].values,
                            "y_pers": meta_ref.loc[eval_mask, "y_pers_dun"].values,
                            "y_roll7": meta_ref.loc[eval_mask, "y_roll7"].values,
                            "y_pred_nofut_hgb": preds_map["NoFutWeather 16:00 HGB (Alt Sinir)"].loc[eval_mask].values,
                            "y_pred_nofut": preds_map["NoFutWeather 16:00 Blend (Alt)"].loc[eval_mask].values,
                            "y_pred_prevruns_pure_hgb": preds_map["PrevRuns Pure>=24 HGB"].loc[eval_mask].values,
                            "y_pred_prevruns_pure": preds_map["PrevRuns Pure>=24 Blend"].loc[eval_mask].values,
                            "y_pred_prevruns_fullhist_hgb": preds_map["PrevRuns FullHist HGB"].loc[eval_mask].values,
                            "y_pred_prevruns_oper": preds_map["PrevRuns FullHist Blend (OPER)"].loc[eval_mask].values,
                            "y_p10_oper": q_ev["p10"].values,
                            "y_p50_oper": q_ev["p50"].values,
                            "y_p90_oper": q_ev["p90"].values,
                            "prob_gt50_oper": probs_oper.loc[eval_mask].values,
                            "prob_gt50_pure": probs_pure.loc[eval_mask].values,
                        }
                    )
                )

                tdates = meta_ref.loc[eval_mask, "target_date"]
                slices = {
                    "winter_kas_mar_2025_2026": tdates.dt.month.isin([11, 12, 1, 2, 3]),
                    "djf_2025_2026": (tdates >= "2025-12-01") & (tdates <= "2026-02-28"),
                    "summer_haz_agu_2025_2026": tdates.dt.month.isin([6, 7, 8]),
                }
                summary["daily_slices"][st][hkey] = {}
                for sname, smask in slices.items():
                    if smask.sum() < 10:
                        continue
                    summary["daily_slices"][st][hkey][sname] = {
                        "last24h_1600": compute_metrics(
                            yt[smask], meta_ref.loc[eval_mask, "y_last24h_1600"][smask]
                        ),
                        "completed_yesterday": compute_metrics(
                            yt[smask], meta_ref.loc[eval_mask, "y_pers_dun"][smask]
                        ),
                        "rolling_7d": compute_metrics(yt[smask], meta_ref.loc[eval_mask, "y_roll7"][smask]),
                        "no_fut_weather": compute_metrics(
                            yt[smask], preds_map["NoFutWeather 16:00 Blend (Alt)"].loc[eval_mask][smask]
                        ),
                        "prev_runs_pure_hgb": compute_metrics(
                            yt[smask], preds_map["PrevRuns Pure>=24 HGB"].loc[eval_mask][smask]
                        ),
                        "prev_runs_oper": compute_metrics(
                            yt[smask], preds_map["PrevRuns FullHist Blend (OPER)"].loc[eval_mask][smask]
                        ),
                    }

                # Strictly causal Dec 2024 episode replay under 16:00 protocol
                rep_tr = (
                    (meta_ref["issue_date"] >= pd.Timestamp(base_min_issue))
                    & (meta_ref["target_date"] < (pd.Timestamp("2024-12-01") - pd.Timedelta(days=h)))
                    & meta_ref["y_true"].notna()
                )
                rep_te = (
                    (meta_ref["target_date"] >= "2024-12-01")
                    & (meta_ref["target_date"] <= "2024-12-15")
                    & meta_ref["y_true"].notna()
                )
                if rep_te.sum() > 0:
                    assert (
                        meta_ref.loc[rep_tr, "target_date"].max() + pd.Timedelta(hours=23)
                        < meta_ref.loc[rep_te, "decision_time"].min()
                    ), "16:00 REPLAY BOUNDARY OVERLAP!"
                    rp_op = fit_predict_daily_fold(
                        X_oper.loc[rep_tr], meta_ref.loc[rep_tr, "y_true"], X_oper.loc[rep_te], "blend"
                    )
                    rpr_op = fit_predict_daily_fold(
                        X_oper.loc[rep_tr], meta_ref.loc[rep_tr, "y_true"], X_oper.loc[rep_te], "clf_ens"
                    )
                    rq_op = fit_predict_daily_fold(
                        X_oper.loc[rep_tr], meta_ref.loc[rep_tr, "y_true"], X_oper.loc[rep_te], "quantiles"
                    )
                    replay_2024_12.setdefault(st, {})[hkey] = [
                        {
                            "protocol": "16:00_karar",
                            "issue_date": str(meta_ref.loc[idx_r, "issue_date"].date()),
                            "decision_time": str(meta_ref.loc[idx_r, "decision_time"]),
                            "target_date": str(meta_ref.loc[idx_r, "target_date"].date()),
                            "y_true": round(float(meta_ref.loc[idx_r, "y_true"]), 2),
                            "y_last24h_1600": round(float(meta_ref.loc[idx_r, "y_last24h_1600"]), 2)
                            if pd.notna(meta_ref.loc[idx_r, "y_last24h_1600"])
                            else None,
                            "y_pers_dun": round(float(meta_ref.loc[idx_r, "y_pers_dun"]), 2)
                            if pd.notna(meta_ref.loc[idx_r, "y_pers_dun"])
                            else None,
                            "y_pers": round(float(meta_ref.loc[idx_r, "y_pers_dun"]), 2)
                            if pd.notna(meta_ref.loc[idx_r, "y_pers_dun"])
                            else None,
                            "y_roll7": round(float(meta_ref.loc[idx_r, "y_roll7"]), 2)
                            if pd.notna(meta_ref.loc[idx_r, "y_roll7"])
                            else None,
                            "y_pred_prevruns_oper": round(float(rp_op[k]), 2),
                            "y_p10_oper": round(float(rq_op[k, 0]), 2),
                            "y_p50_oper": round(float(rq_op[k, 1]), 2),
                            "y_p90_oper": round(float(rq_op[k, 2]), 2),
                            "prob_gt50_oper": round(float(rpr_op[k]), 4),
                        }
                        for k, idx_r in enumerate(X_oper.index[rep_te])
                    ]

                if save_artifacts and save_prod_models:
                    fit_and_save_prod_bundle(
                        X_oper,
                        meta_ref,
                        st,
                        h,
                        prod_dir / f"daily_{slug}_d{h}_1600_prevruns.joblib",
                        min_issue=base_min_issue,
                        protocol="16:00_karar",
                    )
                print(f"  Completed [16:00] {st} {hkey} in {time.time() - t0:.1f}s", flush=True)

    daily_pred_df = pd.concat(daily_pred_rows, ignore_index=True)
    if save_artifacts:
        daily_pred_df.to_parquet(artifacts_dir / preds_filename, index=False)
        with open(artifacts_dir / replay_filename, "w", encoding="utf-8") as f:
            json.dump(replay_2024_12, f, ensure_ascii=False, indent=2)
        with open(artifacts_dir / metrics_filename, "w", encoding="utf-8") as f:
            json.dump(summary, f, ensure_ascii=False, indent=2)
        if preds_filename == "daily_backtest_1600.parquet":
            pd.concat(oof_cal_rows, ignore_index=True).to_parquet(
                artifacts_dir / "oof_1600_2024_2026.parquet", index=False
            )
            from model.decision_eval import run_decision_evaluation_1600

            run_decision_evaluation_1600(
                data_dir=data_dir, artifacts_dir=artifacts_dir, recompute_oof=False, n_jobs=n_jobs
            )

    print(f"\n16:00 TRT backtest completed in {time.time() - t_all:.1f}s -> {artifacts_dir}", flush=True)
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Erzincan PM10 walk-forward training & backtest.")
    parser.add_argument(
        "--protocol",
        choices=["1600", "midnight", "both"],
        default="1600",
        help="Decision-hour protocol to execute (default: 1600; midnight artifacts preserved).",
    )
    parser.add_argument("--with-hourly", action="store_true", help="Also run Track 2 hourly/roll24 walk-forward.")
    parser.add_argument("--n-jobs", type=int, default=None, help="Parallel worker count.")
    args = parser.parse_args()
    if args.protocol in ("1600", "both"):
        run_1600_backtest(data_dir=DATA_DIR, artifacts_dir=ARTIFACTS_DIR, n_jobs=args.n_jobs)
    if args.protocol in ("midnight", "both"):
        run_midnight_backtest(
            data_dir=DATA_DIR, artifacts_dir=ARTIFACTS_DIR, run_hourly=args.with_hourly, n_jobs=args.n_jobs
        )


if __name__ == "__main__":
    main()

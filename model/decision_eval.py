"""Decision-oriented evaluation, strictly causal walk-forward probability calibration,
conformalized quantile regression (CQR), surprise-day equal-budget comparison,
and station / coarse-dust (PM10 - PM2.5) analysis for the 16:00 TRT protocol (IS 4).

Zero test-set leakage: every monthly fold m_start fits calibration and CQR
strictly on past out-of-fold predictions with target_date < m_start - horizon
(max_cal_target_end 23:00 < min_test_decision 16:00).
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")

import joblib
import numpy as np
import pandas as pd
from joblib import Parallel
from scipy.optimize import minimize
from scipy.special import expit, logit
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LogisticRegression

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from model.config import (
    ALARM_PROB_THRESHOLD,
    ARTIFACTS_DIR,
    CUTOFF_STR,
    DATA_DIR,
    HORIZONS_DAYS,
    MIN_VALID_HOURS,
    STATIONS,
    STATION_SLUGS,
    TARGET_COVERAGE,
    TEST_END,
    TEST_START,
    THRESHOLD_PM10,
    ensure_dirs,
)
from model.features import compute_daily_station_history, make_daily_1600_dataset, precompute_1600_tables

RELIABILITY_BINS: list[tuple[float, float, str]] = [
    (0.0, 0.2, "[0.0, 0.2)"),
    (0.2, 0.4, "[0.2, 0.4)"),
    (0.4, 0.6, "[0.4, 0.6)"),
    (0.6, 0.8, "[0.6, 0.8)"),
    (0.8, 1.000001, "[0.8, 1.0]"),
]


def fit_identity_centered_platt(p_raw: np.ndarray, y_bin: np.ndarray, reg: float = 10.0) -> tuple[float, float]:
    """Fit Platt scaling sigmoid(a * logit(p) + b) regularized toward identity (a=1, b=0)."""
    z = logit(np.clip(np.asarray(p_raw, dtype=float), 1e-4, 1.0 - 1e-4))
    y = np.asarray(y_bin, dtype=float)

    def obj(params: np.ndarray) -> float:
        a, b = float(params[0]), float(params[1])
        s = a * z + b
        bce = float(np.sum(np.maximum(s, 0.0) - s * y + np.log1p(np.exp(-np.abs(s)))))
        pen = 0.5 * reg * ((a - 1.0) ** 2 + b**2)
        return bce + pen

    res = minimize(obj, x0=np.array([1.0, 0.0]), method="BFGS")
    return float(res.x[0]), float(res.x[1])


def apply_platt(p_raw: np.ndarray, a: float, b: float) -> np.ndarray:
    """Apply fitted Platt parameters (a, b) to raw probabilities."""
    z = logit(np.clip(np.asarray(p_raw, dtype=float), 1e-4, 1.0 - 1e-4))
    return np.asarray(expit(a * z + b), dtype=float)


def fit_cqr_margin(
    y_true: np.ndarray,
    q_low: np.ndarray,
    q_high: np.ndarray,
    target_coverage: float = TARGET_COVERAGE,
) -> float:
    """Compute finite-sample Romano et al. (2019) CQR additive margin on past OOF residuals."""
    y = np.asarray(y_true, dtype=float)
    lo = np.asarray(q_low, dtype=float)
    hi = np.asarray(q_high, dtype=float)
    scores = np.maximum(lo - y, y - hi)
    n_cal = len(y)
    q_level = min(1.0, float(np.ceil((n_cal + 1) * target_coverage) / n_cal))
    return float(np.quantile(scores, q_level, method="higher"))


def compute_reliability_report(y_true: np.ndarray, prob: np.ndarray, threshold: float = THRESHOLD_PM10) -> dict:
    """Compute 5-bin reliability table, ECE, Brier score, and alarm confusion metrics at P>=0.50."""
    yt = np.asarray(y_true, dtype=float)
    yb = (yt > threshold).astype(int)
    pr = np.clip(np.asarray(prob, dtype=float), 0.0, 1.0)
    n = len(yb)

    bins_out = []
    ece = 0.0
    for lo, hi, label in RELIABILITY_BINS:
        m = (pr >= lo) & (pr < hi)
        cnt = int(m.sum())
        if cnt > 0:
            p_mean = float(pr[m].mean())
            o_rate = float(yb[m].mean())
            gap = p_mean - o_rate
            ece += (cnt / n) * abs(gap)
            bins_out.append(
                {
                    "bin": label,
                    "count": cnt,
                    "pred_mean_prob": round(p_mean, 4),
                    "observed_exceedance_rate": round(o_rate, 4),
                    "diff_pred_minus_obs": round(gap, 4),
                }
            )
        else:
            bins_out.append(
                {
                    "bin": label,
                    "count": 0,
                    "pred_mean_prob": None,
                    "observed_exceedance_rate": None,
                    "diff_pred_minus_obs": None,
                }
            )

    brier = float(np.mean((pr - yb) ** 2))
    yp = (pr >= ALARM_PROB_THRESHOLD).astype(int)
    tp = int(np.sum((yp == 1) & (yb == 1)))
    fp = int(np.sum((yp == 1) & (yb == 0)))
    fn = int(np.sum((yp == 0) & (yb == 1)))
    tn = int(np.sum((yp == 0) & (yb == 0)))
    prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0

    return {
        "n": int(n),
        "exceedance_count": int(yb.sum()),
        "ece": round(float(ece), 4),
        "brier": round(float(brier), 4),
        "alarms_at_050": int(yp.sum()),
        "precision_at_050": round(float(prec), 4),
        "recall_at_050": round(float(rec), 4),
        "f1_at_050": round(float(f1), 4),
        "tp": tp,
        "fp": fp,
        "fn": fn,
        "tn": tn,
        "bins": bins_out,
    }


def compute_interval_report(
    y_true: np.ndarray,
    lo: np.ndarray,
    hi: np.ndarray,
    target_coverage: float = TARGET_COVERAGE,
) -> dict:
    """Compute empirical interval coverage, below/above miss rates, and mean/median widths."""
    yt = np.asarray(y_true, dtype=float)
    lo_a = np.asarray(lo, dtype=float)
    hi_a = np.asarray(hi, dtype=float)
    inside = (yt >= lo_a) & (yt <= hi_a)
    below = yt < lo_a
    above = yt > hi_a
    widths = hi_a - lo_a
    return {
        "n": int(len(yt)),
        "kapsama_hedef": target_coverage,
        "kapsama_gercek": round(float(np.mean(inside)), 4),
        "below_lower_rate": round(float(np.mean(below)), 4),
        "above_upper_rate": round(float(np.mean(above)), 4),
        "mean_width_ugm3": round(float(np.mean(widths)), 2),
        "median_width_ugm3": round(float(np.median(widths)), 2),
    }


def ensure_oof_1600_cache(
    data_dir: Path = DATA_DIR,
    artifacts_dir: Path = ARTIFACTS_DIR,
    min_issue_date: str = "2023-01-01",
    oof_start: str = "2024-01-01",
    recompute: bool = False,
    n_jobs: int | None = None,
) -> pd.DataFrame:
    """Generate or load strictly causal 2024-2026 monthly expanding OOF probs & quantiles."""
    oof_path = artifacts_dir / "oof_1600_2024_2026.parquet"
    if oof_path.exists() and not recompute:
        return pd.read_parquet(oof_path)

    from model.train_backtest import run_daily_walk_forward

    if n_jobs is None:
        n_jobs = min(16, os.cpu_count() or 4)

    df = pd.read_parquet(data_dir / "erzincan_aq_aligned_hourly.parquet")
    df_cut = df[df["time"] <= CUTOFF_STR].copy()
    pr = pd.read_parquet(data_dir / "open_meteo_previous_runs_hourly.parquet")
    pr_cut = pr[pr["time"] <= CUTOFF_STR].set_index("time").sort_index()
    tables_1600 = precompute_1600_tables(df_cut, pr_cut)

    rows: list[pd.DataFrame] = []
    with Parallel(n_jobs=n_jobs) as parallel:
        for st in STATIONS:
            for h in HORIZONS_DAYS:
                X_op, meta = make_daily_1600_dataset(tables_1600, st, h, "prev_runs_fullhist")
                probs_oof = run_daily_walk_forward(
                    X_op, meta, h, "clf_ens", parallel, min_issue_date=min_issue_date, test_start=oof_start, test_end=TEST_END
                )
                quants_oof = run_daily_walk_forward(
                    X_op, meta, h, "quantiles", parallel, min_issue_date=min_issue_date, test_start=oof_start, test_end=TEST_END
                )
                mask = (meta["target_date"] >= oof_start) & (meta["target_date"] <= TEST_END) & meta["y_true"].notna()
                rows.append(
                    pd.DataFrame(
                        {
                            "station_name": st,
                            "horizon_days": h,
                            "issue_date": meta.loc[mask, "issue_date"].values,
                            "decision_time": meta.loc[mask, "decision_time"].values,
                            "target_date": meta.loc[mask, "target_date"].values,
                            "y_true": meta.loc[mask, "y_true"].values,
                            "prob_raw": probs_oof.loc[mask].values,
                            "p10_raw": quants_oof.loc[mask, "p10"].values,
                            "p50_raw": quants_oof.loc[mask, "p50"].values,
                            "p90_raw": quants_oof.loc[mask, "p90"].values,
                        }
                    )
                )

    oof_df = pd.concat(rows, ignore_index=True)
    oof_df.to_parquet(oof_path, index=False)
    return oof_df


def compute_surprise_day_slice(sub_df: pd.DataFrame, prob_col: str = "prob_gt50_cal") -> dict:
    """Compute Surprise Day & Equal-Alarm-Budget baseline catches on a station/year slice."""
    df = sub_df.sort_values("target_date").reset_index(drop=True)
    y_true = df["y_true"].values
    y_24 = df["y_last24h_1600"].values
    prob = df[prob_col].values

    asim = y_true > THRESHOLD_PM10
    clean_1600 = y_24 <= THRESHOLD_PM10
    surpriz = clean_1600 & asim
    alarm = prob >= ALARM_PROB_THRESHOLD

    K = int(alarm.sum())
    tp_all = int((alarm & asim).sum())
    fp_all = int((alarm & ~asim).sum())
    fn_all = int((~alarm & asim).sum())
    tn_all = int((~alarm & ~asim).sum())

    tp_surp = int((alarm & surpriz).sum())
    fn_surp = int((~alarm & surpriz).sum())
    fp_clean1600 = int((alarm & clean_1600 & ~asim).sum())
    tn_clean1600 = int((~alarm & clean_1600 & ~asim).sum())

    # Equal-Alarm-Budget top-K baseline catches (exact same alarm count K)
    equal_budget: dict[str, dict] = {}
    for bcol, bkey in [
        ("y_last24h_1600", "son24s_1600"),
        ("y_pers_dun", "dun"),
        ("y_roll7", "son7g"),
    ]:
        # Sort descending by baseline value, deterministic chronological tie-break
        ranked_asc = df.sort_values([bcol, "target_date"], ascending=[False, True])
        top_asc = ranked_asc.iloc[:K]
        caught_asc = int(((top_asc["y_last24h_1600"] <= THRESHOLD_PM10) & (top_asc["y_true"] > THRESHOLD_PM10)).sum())
        tp_b = int((top_asc["y_true"] > THRESHOLD_PM10).sum())

        # Check reverse tie-break at K-th boundary to document if any tie exists
        ranked_desc = df.sort_values([bcol, "target_date"], ascending=[False, False])
        top_desc = ranked_desc.iloc[:K]
        caught_desc = int(((top_desc["y_last24h_1600"] <= THRESHOLD_PM10) & (top_desc["y_true"] > THRESHOLD_PM10)).sum())

        kth_cutoff = round(float(top_asc[bcol].iloc[-1]), 2) if K > 0 else None
        equal_budget[bkey] = {
            "alarm_budget_K": K,
            "kth_threshold_ugm3": kth_cutoff,
            "surprise_caught": caught_asc,
            "surprise_recall": round(caught_asc / int(surpriz.sum()), 4) if surpriz.sum() > 0 else None,
            "overall_exceedance_tp": tp_b,
            "boundary_tie_sensitive": caught_asc != caught_desc,
        }

    return {
        "n_valid_days": int(len(df)),
        "n_exceedance_days": int(asim.sum()),
        "n_clean_at_1600_days": int(clean_1600.sum()),
        "n_surprise_days": int(surpriz.sum()),
        "model_total_alarms_K": K,
        "overall_confusion": {"tp": tp_all, "fp": fp_all, "fn": fn_all, "tn": tn_all},
        "surprise_day_confusion": {
            "tp_caught": tp_surp,
            "fn_missed": fn_surp,
            "fp_on_clean_1600_days": fp_clean1600,
            "tn_on_clean_1600_days": tn_clean1600,
            "surprise_recall": round(tp_surp / int(surpriz.sum()), 4) if surpriz.sum() > 0 else None,
        },
        "equal_alarm_budget_baselines": equal_budget,
    }


def compute_station_coarse_dust_analysis(sim_df: pd.DataFrame) -> dict:
    """Compute annual & half-year PM10, PM2.5, and (PM10 - PM2.5) medians for 2023-2026."""
    sim_cut = sim_df[pd.to_datetime(sim_df["time"]) <= pd.Timestamp(CUTOFF_STR)].copy()
    sim_cut["time"] = pd.to_datetime(sim_cut["time"])
    daily = compute_daily_station_history(sim_cut)
    daily["year"] = daily["date"].dt.year
    daily["half"] = np.where(daily["date"].dt.month <= 6, "H1", "H2")

    annual_rows = []
    for yr in sorted(daily["year"].unique()):
        for st in STATIONS:
            g = daily[(daily["year"] == yr) & (daily["station_name"] == st)]
            v_pm10 = g["pm10"].dropna()
            v_pm25 = g["pm25"].dropna()
            v_iri = g["iri_parcacik_pm10_eksi_pm25"].dropna()
            annual_rows.append(
                {
                    "year": int(yr),
                    "station_name": st,
                    "rol": "ana" if st == "Erzincan" else "ikincil",
                    "valid_days_pm10": int(len(v_pm10)),
                    "exceedance_days_gt50": int((v_pm10 > THRESHOLD_PM10).sum()),
                    "exceedance_pct": round(100.0 * float((v_pm10 > THRESHOLD_PM10).mean()), 2) if len(v_pm10) else None,
                    "pm10_median": round(float(v_pm10.median()), 2) if len(v_pm10) else None,
                    "pm10_mean": round(float(v_pm10.mean()), 2) if len(v_pm10) else None,
                    "pm25_median": round(float(v_pm25.median()), 2) if len(v_pm25) else None,
                    "coarse_pm10_minus_pm25_median": round(float(v_iri.median()), 2) if len(v_iri) else None,
                }
            )

    half_year_daily = []
    for yr in sorted(daily["year"].unique()):
        for hf in ["H1", "H2"]:
            erz = daily[(daily["year"] == yr) & (daily["half"] == hf) & (daily["station_name"] == "Erzincan")]
            trf = daily[(daily["year"] == yr) & (daily["half"] == hf) & (daily["station_name"] == "Erzincan - Trafik")]
            if erz["pm10"].notna().sum() == 0 and trf["pm10"].notna().sum() == 0:
                continue
            half_year_daily.append(
                {
                    "period": f"{int(yr)}-{hf}",
                    "erzincan_valid_days": int(erz["pm10"].notna().sum()),
                    "erzincan_pm10_median": round(float(erz["pm10"].dropna().median()), 2),
                    "erzincan_exceedance_days": int((erz["pm10"].dropna() > THRESHOLD_PM10).sum()),
                    "trafik_valid_days": int(trf["pm10"].notna().sum()),
                    "trafik_pm10_median": round(float(trf["pm10"].dropna().median()), 2),
                    "trafik_pm25_median": round(float(trf["pm25"].dropna().median()), 2),
                    "trafik_coarse_pm10_minus_pm25_median": round(
                        float(trf["iri_parcacik_pm10_eksi_pm25"].dropna().median()), 2
                    ),
                    "trafik_exceedance_days": int((trf["pm10"].dropna() > THRESHOLD_PM10).sum()),
                }
            )

    sim_cut["year"] = sim_cut["time"].dt.year
    sim_cut["half"] = np.where(sim_cut["time"].dt.month <= 6, "H1", "H2")
    half_year_hourly = []
    for yr in sorted(sim_cut["year"].unique()):
        for hf in ["H1", "H2"]:
            eh = sim_cut[(sim_cut["year"] == yr) & (sim_cut["half"] == hf) & (sim_cut["station_name"] == "Erzincan")]
            th = sim_cut[
                (sim_cut["year"] == yr) & (sim_cut["half"] == hf) & (sim_cut["station_name"] == "Erzincan - Trafik")
            ]
            th_pair = th[th["PM10"].notna() & th["PM25"].notna()]
            if eh["PM10"].notna().sum() == 0 and th["PM10"].notna().sum() == 0:
                continue
            half_year_hourly.append(
                {
                    "period": f"{int(yr)}-{hf}",
                    "erzincan_hourly_pm10_median": round(float(eh["PM10"].dropna().median()), 2),
                    "trafik_hourly_pm10_median": round(float(th["PM10"].dropna().median()), 2),
                    "trafik_hourly_pm25_median": round(float(th["PM25"].dropna().median()), 2),
                    "trafik_hourly_coarse_median": round(float((th_pair["PM10"] - th_pair["PM25"]).median()), 2),
                }
            )

    return {
        "completeness_rule": f">={MIN_VALID_HOURS}/24 valid hours per calendar day",
        "annual_summary": annual_rows,
        "half_year_daily_medians": half_year_daily,
        "half_year_hourly_medians": half_year_hourly,
    }


def run_decision_evaluation_1600(
    data_dir: Path = DATA_DIR,
    artifacts_dir: Path = ARTIFACTS_DIR,
    recompute_oof: bool = False,
    n_jobs: int | None = None,
) -> dict:
    """Apply strictly causal walk-forward calibration & CQR, update 16:00 artifacts, and output IS 4 report JSON."""
    t0 = time.time()
    ensure_dirs(data_dir=data_dir, artifacts_dir=artifacts_dir)
    preds_path = artifacts_dir / "daily_backtest_1600.parquet"
    metrics_path = artifacts_dir / "backtest_metrics_1600.json"
    replay_path = artifacts_dir / "replay_2024_12_1600.json"
    eval_out_path = artifacts_dir / "decision_eval_1600.json"

    if not preds_path.exists():
        raise FileNotFoundError(f"Missing {preds_path}; run IS 3 backtest first.")

    oof_df = ensure_oof_1600_cache(data_dir=data_dir, artifacts_dir=artifacts_dir, recompute=recompute_oof, n_jobs=n_jobs)
    oof_df["issue_date"] = pd.to_datetime(oof_df["issue_date"])
    oof_df["decision_time"] = pd.to_datetime(oof_df["decision_time"])
    oof_df["target_date"] = pd.to_datetime(oof_df["target_date"])

    df16 = pd.read_parquet(preds_path)
    df16["issue_date"] = pd.to_datetime(df16["issue_date"])
    df16["decision_time"] = pd.to_datetime(df16["decision_time"])
    df16["target_date"] = pd.to_datetime(df16["target_date"])

    df16["prob_gt50_cal"] = np.nan
    df16["y_p10_cqr"] = np.nan
    df16["y_p90_cqr"] = np.nan

    months = pd.date_range(TEST_START, TEST_END, freq="MS")
    calibration_report: dict = {}
    interval_report: dict = {}
    replay_data = json.loads(replay_path.read_text(encoding="utf-8")) if replay_path.exists() else {}

    for st in STATIONS:
        slug = STATION_SLUGS[st]
        calibration_report[st] = {}
        interval_report[st] = {}

        for h in HORIZONS_DAYS:
            hkey = f"d+{h}"
            sub_oof = oof_df[(oof_df["station_name"] == st) & (oof_df["horizon_days"] == h)].sort_values("issue_date")
            st_h_mask = (df16["station_name"] == st) & (df16["horizon_days"] == h)

            # Verify OOF test rows match saved daily_backtest_1600.parquet identically
            oof_idx = sub_oof.set_index("issue_date")
            te_sub = df16.loc[st_h_mask].set_index("issue_date")
            assert np.allclose(oof_idx.loc[te_sub.index, "prob_raw"].values, te_sub["prob_gt50_oper"].values), (
                f"OOF prob mismatch on {st} {hkey}!"
            )
            assert np.allclose(oof_idx.loc[te_sub.index, "p10_raw"].values, te_sub["y_p10_oper"].values), (
                f"OOF p10 mismatch on {st} {hkey}!"
            )

            # Diagnostic alternative calibrators (strictly causal < m_start - h)
            alt_platt_exp = pd.Series(index=df16.index[st_h_mask], dtype=float)
            alt_iso_365 = pd.Series(index=df16.index[st_h_mask], dtype=float)

            for m_start in months:
                m_end = min(m_start + pd.offsets.MonthEnd(1), pd.Timestamp(TEST_END))
                cal_cutoff = m_start - pd.Timedelta(days=h)

                cal_exp = sub_oof[sub_oof["target_date"] < cal_cutoff]
                cal_365 = sub_oof[
                    (sub_oof["target_date"] < cal_cutoff)
                    & (sub_oof["target_date"] >= cal_cutoff - pd.Timedelta(days=365))
                ]
                if len(cal_365) < 120:
                    cal_365 = cal_exp

                te_fold_mask = st_h_mask & (df16["target_date"] >= m_start) & (df16["target_date"] <= m_end)
                if te_fold_mask.sum() == 0:
                    continue

                # Strict zero-leakage timestamp assertion (max cal target 23:00 < min test decision 16:00)
                max_cal_target_end = cal_365["target_date"].max() + pd.Timedelta(hours=23)
                min_te_decision = df16.loc[te_fold_mask, "decision_time"].min()
                assert max_cal_target_end < min_te_decision, (
                    f"CALIBRATION/CQR LEAKAGE: {max_cal_target_end} >= {min_te_decision}!"
                )

                # 1. Identity-centered trailing-365d Platt scaling (selected operational calibrator)
                yc_bin_365 = (cal_365["y_true"].values > THRESHOLD_PM10).astype(int)
                a_365, b_365 = fit_identity_centered_platt(cal_365["prob_raw"].values, yc_bin_365, reg=10.0)
                p_te_raw = df16.loc[te_fold_mask, "prob_gt50_oper"].values
                df16.loc[te_fold_mask, "prob_gt50_cal"] = apply_platt(p_te_raw, a_365, b_365)

                # Diagnostics: standard expanding Platt & trailing-365d Isotonic
                yc_bin_exp = (cal_exp["y_true"].values > THRESHOLD_PM10).astype(int)
                lr_exp = LogisticRegression(C=1.0).fit(
                    logit(np.clip(cal_exp["prob_raw"].values, 1e-4, 1 - 1e-4)).reshape(-1, 1), yc_bin_exp
                )
                alt_platt_exp.loc[te_fold_mask] = lr_exp.predict_proba(
                    logit(np.clip(p_te_raw, 1e-4, 1 - 1e-4)).reshape(-1, 1)
                )[:, 1]
                iso_365 = IsotonicRegression(y_min=0.0, y_max=1.0, out_of_bounds="clip").fit(
                    np.clip(cal_365["prob_raw"].values, 1e-4, 1 - 1e-4), yc_bin_365
                )
                alt_iso_365.loc[te_fold_mask] = iso_365.predict(np.clip(p_te_raw, 1e-4, 1 - 1e-4))

                # 2. Trailing-365d Causal Split CQR (Romano et al. 2019, target coverage = 0.80)
                q_hat = fit_cqr_margin(
                    cal_365["y_true"].values,
                    cal_365["p10_raw"].values,
                    cal_365["p90_raw"].values,
                    target_coverage=TARGET_COVERAGE,
                )
                df16.loc[te_fold_mask, "y_p10_cqr"] = np.clip(df16.loc[te_fold_mask, "y_p10_oper"].values - q_hat, 0.0, None)
                df16.loc[te_fold_mask, "y_p90_cqr"] = np.clip(df16.loc[te_fold_mask, "y_p90_oper"].values + q_hat, 0.0, None)

            sub_done = df16.loc[st_h_mask].copy()
            assert sub_done[["prob_gt50_cal", "y_p10_cqr", "y_p90_cqr"]].isna().sum().sum() == 0

            yt = sub_done["y_true"].values
            rel_before = compute_reliability_report(yt, sub_done["prob_gt50_oper"].values)
            rel_after = compute_reliability_report(yt, sub_done["prob_gt50_cal"].values)
            rel_platt_exp = compute_reliability_report(yt, alt_platt_exp.values)
            rel_iso_365 = compute_reliability_report(yt, alt_iso_365.values)

            calibration_report[st][hkey] = {
                "method": "Walk-forward Identity-Centered Platt Scaling (trailing 365d OOF, target_date < m_start - h)",
                "before_raw": rel_before,
                "after_calibrated": rel_after,
                "alternatives_compared": {
                    "unregularized_expanding_platt": {"ece": rel_platt_exp["ece"], "brier": rel_platt_exp["brier"]},
                    "trailing_365d_isotonic": {"ece": rel_iso_365["ece"], "brier": rel_iso_365["brier"]},
                },
            }

            int_before = compute_interval_report(yt, sub_done["y_p10_oper"].values, sub_done["y_p90_oper"].values)
            int_after = compute_interval_report(yt, sub_done["y_p10_cqr"].values, sub_done["y_p90_cqr"].values)
            by_year_int = {}
            for yr in [2025, 2026]:
                ym = sub_done["target_date"].dt.year == yr
                by_year_int[str(yr)] = {
                    "before_raw": compute_interval_report(
                        sub_done.loc[ym, "y_true"].values,
                        sub_done.loc[ym, "y_p10_oper"].values,
                        sub_done.loc[ym, "y_p90_oper"].values,
                    ),
                    "after_cqr": compute_interval_report(
                        sub_done.loc[ym, "y_true"].values,
                        sub_done.loc[ym, "y_p10_cqr"].values,
                        sub_done.loc[ym, "y_p90_cqr"].values,
                    ),
                }
            interval_report[st][hkey] = {
                "method": "Walk-forward Conformalized Quantile Regression (CQR, trailing 365d OOF, target_date < m_start - h)",
                "kapsama_hedef": TARGET_COVERAGE,
                "kapsama_gercek_ham": int_before["kapsama_gercek"],
                "kapsama_gercek": int_after["kapsama_gercek"],
                "before_raw": int_before,
                "after_cqr": int_after,
                "by_year": by_year_int,
            }

            # Apply strictly pre-Dec-2024 causal calibration & CQR to Dec 2024 episode replay
            if st in replay_data and hkey in replay_data[st]:
                rep_cal = sub_oof[sub_oof["target_date"] < (pd.Timestamp("2024-12-01") - pd.Timedelta(days=h))]
                if len(rep_cal) >= 60:
                    a_rep, b_rep = fit_identity_centered_platt(
                        rep_cal["prob_raw"].values, (rep_cal["y_true"].values > THRESHOLD_PM10).astype(int), reg=10.0
                    )
                    q_rep = fit_cqr_margin(
                        rep_cal["y_true"].values, rep_cal["p10_raw"].values, rep_cal["p90_raw"].values, TARGET_COVERAGE
                    )
                    for rec in replay_data[st][hkey]:
                        p_c = float(apply_platt(np.array([rec["prob_gt50_oper"]]), a_rep, b_rep)[0])
                        rec["prob_gt50_cal"] = round(p_c, 4)
                        rec["y_p10_cqr"] = round(max(0.0, float(rec["y_p10_oper"]) - q_rep), 2)
                        rec["y_p90_cqr"] = round(max(0.0, float(rec["y_p90_oper"]) + q_rep), 2)

            # Update production bundle with full trailing-365d OOF calibration & CQR parameters
            prod_bundle_path = artifacts_dir / "models_production" / f"daily_{slug}_d{h}_1600_prevruns.joblib"
            if prod_bundle_path.exists():
                prod_cal = sub_oof[sub_oof["target_date"] >= (pd.Timestamp(TEST_END) - pd.Timedelta(days=365))]
                a_prod, b_prod = fit_identity_centered_platt(
                    prod_cal["prob_raw"].values, (prod_cal["y_true"].values > THRESHOLD_PM10).astype(int), reg=10.0
                )
                q_prod = fit_cqr_margin(
                    prod_cal["y_true"].values, prod_cal["p10_raw"].values, prod_cal["p90_raw"].values, TARGET_COVERAGE
                )
                bundle = joblib.load(prod_bundle_path)
                bundle["platt_calibrator"] = {"a": a_prod, "b": b_prod, "reg": 10.0, "window_days": 365}
                bundle["cqr_qhat"] = q_prod
                bundle["kapsama_hedef"] = TARGET_COVERAGE
                bundle["kapsama_gercek"] = int_after["kapsama_gercek"]
                bundle["kapsama_gercek_ham"] = int_before["kapsama_gercek"]
                joblib.dump(bundle, prod_bundle_path, compress=3)

    # Save enriched 16:00 backtest parquet and replay JSON
    df16.to_parquet(preds_path, index=False)
    if replay_data:
        with open(replay_path, "w", encoding="utf-8") as f:
            json.dump(replay_data, f, ensure_ascii=False, indent=2)

    # Update backtest_metrics_1600.json with calibrated & CQR summary
    if metrics_path.exists():
        m16 = json.loads(metrics_path.read_text(encoding="utf-8"))
        m16["probability_calibration"] = calibration_report
        for st in STATIONS:
            for h in HORIZONS_DAYS:
                hkey = f"d+{h}"
                m16["quantile_coverage"][st][hkey]["kapsama_hedef"] = TARGET_COVERAGE
                m16["quantile_coverage"][st][hkey]["kapsama_gercek_ham"] = interval_report[st][hkey]["kapsama_gercek_ham"]
                m16["quantile_coverage"][st][hkey]["kapsama_gercek_cqr"] = interval_report[st][hkey]["kapsama_gercek"]
                m16["quantile_coverage"][st][hkey]["mean_interval_width_cqr_ugm3"] = interval_report[st][hkey][
                    "after_cqr"
                ]["mean_width_ugm3"]
        with open(metrics_path, "w", encoding="utf-8") as f:
            json.dump(m16, f, ensure_ascii=False, indent=2)

    # Surprise-day analysis (d+1 primary, by station and year 2025 / 2026 / 2025-2026)
    d1_df = df16[df16["horizon_days"] == 1].copy()
    d1_df["year"] = d1_df["target_date"].dt.year
    surprise_report: dict = {}
    for st in STATIONS:
        st_d1 = d1_df[d1_df["station_name"] == st]
        surprise_report[st] = {
            "2025": compute_surprise_day_slice(st_d1[st_d1["year"] == 2025], prob_col="prob_gt50_cal"),
            "2026": compute_surprise_day_slice(st_d1[st_d1["year"] == 2026], prob_col="prob_gt50_cal"),
            "2025_2026_total": compute_surprise_day_slice(st_d1, prob_col="prob_gt50_cal"),
            "2025_2026_raw_prob_reference": compute_surprise_day_slice(st_d1, prob_col="prob_gt50_oper"),
        }

    # Candidate surprise days (1 caught + 1 missed on primary station Erzincan d+1) for IS 5 olaylar.json
    erz_d1 = d1_df[d1_df["station_name"] == "Erzincan"].copy()
    erz_d1["surpriz_gun"] = (erz_d1["y_last24h_1600"] <= THRESHOLD_PM10) & (erz_d1["y_true"] > THRESHOLD_PM10)
    erz_d1["alarm_verildi"] = erz_d1["prob_gt50_cal"] >= ALARM_PROB_THRESHOLD

    caught_rows = erz_d1[erz_d1["surpriz_gun"] & erz_d1["alarm_verildi"]].sort_values("y_true", ascending=False)
    missed_rows = erz_d1[erz_d1["surpriz_gun"] & (~erz_d1["alarm_verildi"])].sort_values("y_true", ascending=False)

    def _fmt_cand(r: pd.Series) -> dict:
        return {
            "station_name": str(r["station_name"]),
            "karar_tarihi": pd.Timestamp(r["issue_date"]).strftime("%Y-%m-%d"),
            "karar_zamani": f"{pd.Timestamp(r['issue_date']).strftime('%Y-%m-%d')}T16:00:00+03:00",
            "hedef_tarihi": pd.Timestamp(r["target_date"]).strftime("%Y-%m-%d"),
            "son24s_1600_pm10": round(float(r["y_last24h_1600"]), 2),
            "dun_pm10": round(float(r["y_pers_dun"]), 2),
            "son7g_pm10": round(float(r["y_roll7"]), 2),
            "tahmin_pm10": round(float(r["y_pred_prevruns_oper"]), 2),
            "alt_sinir_cqr": round(float(r["y_p10_cqr"]), 2),
            "ust_sinir_cqr": round(float(r["y_p90_cqr"]), 2),
            "asim_olasiligi_ham": round(float(r["prob_gt50_oper"]), 4),
            "asim_olasiligi_kalibreli": round(float(r["prob_gt50_cal"]), 4),
            "alarm_verildi": bool(r["alarm_verildi"]),
            "gercek_pm10": round(float(r["y_true"]), 2),
        }

    olaylar_candidates = {
        "yakalanan_surpriz_gun_primary": _fmt_cand(caught_rows.iloc[0]) if not caught_rows.empty else None,
        "yakalanan_surpriz_gun_top5": [_fmt_cand(r) for _, r in caught_rows.head(5).iterrows()],
        "kacirilan_surpriz_gun_primary": _fmt_cand(missed_rows.iloc[0]) if not missed_rows.empty else None,
        "kacirilan_surpriz_gun_top5": [_fmt_cand(r) for _, r in missed_rows.head(5).iterrows()],
    }

    sim_df = pd.read_parquet(data_dir / "sim_erzincan_hourly.parquet")
    station_dust = compute_station_coarse_dust_analysis(sim_df)

    full_report = {
        "protocol": "16:00_karar",
        "test_period": [TEST_START, TEST_END],
        "threshold_pm10_ugm3": THRESHOLD_PM10,
        "alarm_prob_threshold": ALARM_PROB_THRESHOLD,
        "target_interval_coverage": TARGET_COVERAGE,
        "surprise_day_analysis_d1": surprise_report,
        "probability_calibration": calibration_report,
        "prediction_interval_coverage": interval_report,
        "station_separation_and_coarse_dust": station_dust,
        "olaylar_surprise_day_candidates": olaylar_candidates,
    }
    with open(eval_out_path, "w", encoding="utf-8") as f:
        json.dump(full_report, f, ensure_ascii=False, indent=2)

    print(f"Completed IS 4 decision evaluation, calibration & CQR in {time.time() - t0:.2f}s -> {eval_out_path}", flush=True)
    return full_report


def main() -> None:
    parser = argparse.ArgumentParser(description="Run IS 4 causal calibration, CQR, and surprise-day evaluation.")
    parser.add_argument("--recompute-oof", action="store_true", help="Recompute 2024-2026 OOF cache from scratch.")
    parser.add_argument("--n-jobs", type=int, default=None, help="Parallel worker count if recomputing OOF.")
    args = parser.parse_args()
    run_decision_evaluation_1600(
        data_dir=DATA_DIR,
        artifacts_dir=ARTIFACTS_DIR,
        recompute_oof=args.recompute_oof,
        n_jobs=args.n_jobs,
    )


if __name__ == "__main__":
    main()

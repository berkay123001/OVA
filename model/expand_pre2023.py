"""Pre-2023 (2018-2022) training-data expansion experiment for 16:00 TRT protocol (IS 7).

Downloads 2018-01-01..2022-12-31 hourly station observations from sim.csb.gov.tr and
hourly meteorology from Open-Meteo Previous-Runs API, caches them in gitignored
model/data/, retrains the strict 16:00_karar models keeping the EXACT SAME
2025-01-01..2026-12-13 test window, and compares every metric honestly against
the 2023+ baseline without overwriting primary 2023+ production artifacts.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
from joblib import Parallel

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from model.config import (
    ARTIFACTS_DIR,
    CUTOFF_STR,
    DATA_DIR,
    HORIZONS_DAYS,
    MIN_VALID_HOURS,
    PURE_PREV_1600_START,
    STATION_ID_TO_NAME,
    STATIONS,
    TEST_END,
    TEST_START,
    THRESHOLD_PM10,
    ensure_dirs,
)
from model.decision_eval import (
    apply_platt,
    compute_interval_report,
    compute_reliability_report,
    compute_surprise_day_slice,
    fit_cqr_margin,
    fit_identity_centered_platt,
)
from model.download import (
    _fetch_prev_runs_chunk,
    build_date_chunks,
    download_sim_hourly,
)
from model.config import PREV_RUNS_BASE_VARS
from model.features import (
    compute_daily_station_history,
    make_daily_1600_dataset,
    precompute_1600_tables,
)
from model.train_backtest import compute_metrics, run_1600_backtest, run_daily_walk_forward

warnings.filterwarnings("ignore")

PRE2023_START = "2018-01-01"
PRE2023_END = "2022-12-31"


def download_or_load_pre2023_caches(
    data_dir: Path = DATA_DIR,
    skip_download: bool = False,
) -> Path:
    """Download 2018-2022 SIM & Open-Meteo tables (if not cached) and build 2018-2026 sandbox dir."""
    ensure_dirs(data_dir=data_dir)
    exp_data_dir = data_dir / "pre2023_2018_2026"
    exp_data_dir.mkdir(parents=True, exist_ok=True)

    sim_18_22_path = data_dir / "sim_erzincan_hourly_2018_2022.parquet"
    pr_18_22_path = data_dir / "open_meteo_previous_runs_hourly_2018_2022.parquet"

    if not sim_18_22_path.exists():
        if skip_download:
            raise FileNotFoundError(f"Missing {sim_18_22_path} with --skip-download")
        download_sim_hourly(
            start_date=PRE2023_START,
            end_date=PRE2023_END,
            data_dir=data_dir,
            save_filename=sim_18_22_path.name,
        )
    else:
        print(f"Reusing cached {sim_18_22_path.name}", flush=True)

    if not pr_18_22_path.exists():
        if skip_download:
            raise FileNotFoundError(f"Missing {pr_18_22_path} with --skip-download")
        print(f"\n=== Downloading Open-Meteo Previous Runs ({PRE2023_START} .. {PRE2023_END}) ===", flush=True)
        all_vars: list[str] = []
        for var in PREV_RUNS_BASE_VARS:
            all_vars.extend(
                [
                    var,
                    f"{var}_previous_day1",
                    f"{var}_previous_day2",
                    f"{var}_previous_day3",
                    f"{var}_previous_day4",
                ]
            )
        frames: list[pd.DataFrame] = []
        for c_start, c_end in build_date_chunks(PRE2023_START, PRE2023_END, months_per_chunk=6):
            sd, ed = c_start.isoformat(), c_end.isoformat()
            df_c, elapsed = _fetch_prev_runs_chunk(sd, ed, all_vars)
            d0_pct = 100.0 * df_c["wind_speed_10m"].notna().mean()
            print(f"  PrevRuns {sd} .. {ed}: {len(df_c):4d} rows ({elapsed:4.2f}s) | wind_d0={d0_pct:5.1f}%", flush=True)
            frames.append(df_c)
            time.sleep(0.2)
        pr_18_22 = pd.concat(frames, ignore_index=True)
        pr_18_22 = pr_18_22.drop_duplicates(subset=["time"]).sort_values("time").reset_index(drop=True)
        for col in all_vars:
            pr_18_22[col] = pd.to_numeric(pr_18_22[col], errors="coerce")
        pr_18_22.to_parquet(pr_18_22_path, index=False)
        print(f"Saved {pr_18_22_path.name}: {len(pr_18_22):,} rows", flush=True)
    else:
        print(f"Reusing cached {pr_18_22_path.name}", flush=True)

    # Concatenate 2018-2022 strictly before 2023-01-01 onto existing 2023-2026 tables
    # so 2023-01-01..2026-12-13 remains 100% bit-for-bit identical to the 2023+ baseline!
    sim_18_22 = pd.read_parquet(sim_18_22_path)
    sim_18_22["time"] = pd.to_datetime(sim_18_22["time"])
    sim_18_22 = sim_18_22[sim_18_22["time"] < "2023-01-01 00:00:00"].copy()

    aligned_23_26 = pd.read_parquet(data_dir / "erzincan_aq_aligned_hourly.parquet")
    aligned_23_26["time"] = pd.to_datetime(aligned_23_26["time"])
    aligned_23_26_cut = aligned_23_26[aligned_23_26["time"] <= CUTOFF_STR].copy()

    # Reindex 2018-2022 SIM onto complete hourly grid per station
    hours_18_22 = pd.date_range("2018-01-01 00:00:00", "2022-12-31 23:00:00", freq="h")
    st_frames = []
    for sid, sname in STATION_ID_TO_NAME.items():
        sub = sim_18_22[sim_18_22["station_id"] == sid].set_index("time").reindex(hours_18_22)
        sub.index.name = "time"
        sub = sub.reset_index()
        sub["station_id"] = sid
        sub["station_name"] = sname
        st_frames.append(sub)
    sim_grid_18_22 = pd.concat(st_frames, ignore_index=True)

    # Align columns with aligned_23_26_cut (extra era5/hf/cams cols are unused by 16:00 protocol)
    for col in aligned_23_26_cut.columns:
        if col not in sim_grid_18_22.columns:
            sim_grid_18_22[col] = np.nan
    sim_grid_18_22 = sim_grid_18_22[aligned_23_26_cut.columns]

    aligned_18_26 = (
        pd.concat([sim_grid_18_22, aligned_23_26_cut], ignore_index=True)
        .sort_values(["station_id", "time"])
        .reset_index(drop=True)
    )
    aligned_18_26.to_parquet(exp_data_dir / "erzincan_aq_aligned_hourly.parquet", index=False)

    # Also save pure SIM 2018-2026 for annual inventory inspection
    sim_23_26 = pd.read_parquet(data_dir / "sim_erzincan_hourly.parquet")
    sim_23_26["time"] = pd.to_datetime(sim_23_26["time"])
    sim_23_26_cut = sim_23_26[
        (sim_23_26["time"] >= "2023-01-01 00:00:00") & (sim_23_26["time"] <= CUTOFF_STR)
    ].copy()
    sim_18_26 = (
        pd.concat([sim_18_22, sim_23_26_cut], ignore_index=True)
        .drop_duplicates(subset=["station_id", "time"], keep="last")
        .sort_values(["station_id", "time"])
        .reset_index(drop=True)
    )
    sim_18_26.to_parquet(exp_data_dir / "sim_erzincan_hourly.parquet", index=False)

    pr_18_22_df = pd.read_parquet(pr_18_22_path)
    pr_18_22_df["time"] = pd.to_datetime(pr_18_22_df["time"])
    pr_18_22_df = pr_18_22_df[pr_18_22_df["time"] < "2023-01-01 00:00:00"].copy()

    pr_23_26_df = pd.read_parquet(data_dir / "open_meteo_previous_runs_hourly.parquet")
    pr_23_26_df["time"] = pd.to_datetime(pr_23_26_df["time"])
    pr_23_26_cut = pr_23_26_df[
        (pr_23_26_df["time"] >= "2023-01-01 00:00:00") & (pr_23_26_df["time"] <= CUTOFF_STR)
    ].copy()

    pr_18_26 = (
        pd.concat([pr_18_22_df[pr_23_26_cut.columns], pr_23_26_cut], ignore_index=True)
        .sort_values("time")
        .reset_index(drop=True)
    )
    pr_18_26.to_parquet(exp_data_dir / "open_meteo_previous_runs_hourly.parquet", index=False)
    print(
        f"Prepared 2018-2026 sandbox in {exp_data_dir}: "
        f"aligned={len(aligned_18_26):,} rows, prev_runs={len(pr_18_26):,} rows.",
        flush=True,
    )
    return exp_data_dir


def summarize_2018_2026_inventory(sim_18_26: pd.DataFrame) -> list[dict]:
    """Summarize annual valid days, exceedance counts, PM10, PM2.5, and (PM10 - PM2.5) medians for 2018-2026."""
    daily = compute_daily_station_history(sim_18_26)
    daily["year"] = daily["date"].dt.year
    rows = []
    for yr in sorted(daily["year"].unique()):
        for st in STATIONS:
            g = daily[(daily["year"] == yr) & (daily["station_name"] == st)]
            v10 = g["pm10"].dropna()
            v25 = g["pm25"].dropna()
            viri = g["iri_parcacik_pm10_eksi_pm25"].dropna()
            rows.append(
                {
                    "year": int(yr),
                    "station_name": st,
                    "valid_days_pm10": int(len(v10)),
                    "exceedance_days_gt50": int((v10 > THRESHOLD_PM10).sum()),
                    "exceedance_pct": round(100.0 * float((v10 > THRESHOLD_PM10).mean()), 2) if len(v10) else None,
                    "pm10_median": round(float(v10.median()), 2) if len(v10) else None,
                    "pm25_valid_days": int(len(v25)),
                    "pm25_median": round(float(v25.median()), 2) if len(v25) else None,
                    "coarse_pm10_minus_pm25_median": round(float(viri.median()), 2) if len(viri) else None,
                }
            )
    return rows


def run_pre2023_experiment(
    data_dir: Path = DATA_DIR,
    artifacts_dir: Path = ARTIFACTS_DIR,
    skip_download: bool = False,
    n_jobs: int | None = None,
) -> dict:
    """Execute full IS 7 pre-2023 training expansion experiment and save comparison artifacts."""
    t0 = time.time()
    if n_jobs is None:
        n_jobs = min(16, os.cpu_count() or 4)

    exp_data_dir = download_or_load_pre2023_caches(data_dir=data_dir, skip_download=skip_download)
    sim_18_26 = pd.read_parquet(exp_data_dir / "sim_erzincan_hourly.parquet")
    inventory_2018_2026 = summarize_2018_2026_inventory(sim_18_26)

    # Verify bit-for-bit test-window feature & target identity between 2018-2026 and 2023-2026
    df_23 = pd.read_parquet(data_dir / "erzincan_aq_aligned_hourly.parquet")
    df_23 = df_23[df_23["time"] <= CUTOFF_STR].copy()
    pr_23 = pd.read_parquet(data_dir / "open_meteo_previous_runs_hourly.parquet")
    pr_23 = pr_23[pr_23["time"] <= CUTOFF_STR].set_index("time").sort_index()

    df_18 = pd.read_parquet(exp_data_dir / "erzincan_aq_aligned_hourly.parquet")
    pr_18 = pd.read_parquet(exp_data_dir / "open_meteo_previous_runs_hourly.parquet").set_index("time").sort_index()

    t16_23 = precompute_1600_tables(df_23, pr_23)
    t16_18 = precompute_1600_tables(df_18, pr_18)

    for st in STATIONS:
        for h in HORIZONS_DAYS:
            X23, m23 = make_daily_1600_dataset(t16_23, st, h, "prev_runs_fullhist")
            X18, m18 = make_daily_1600_dataset(t16_18, st, h, "prev_runs_fullhist")
            ev23 = (
                (m23["target_date"] >= TEST_START)
                & (m23["target_date"] <= TEST_END)
                & m23["y_true"].notna()
                & m23["y_last24h_1600"].notna()
                & m23["y_pers_dun"].notna()
                & m23["y_roll7"].notna()
            )
            ev18 = (
                (m18["target_date"] >= TEST_START)
                & (m18["target_date"] <= TEST_END)
                & m18["y_true"].notna()
                & m18["y_last24h_1600"].notna()
                & m18["y_pers_dun"].notna()
                & m18["y_roll7"].notna()
            )
            assert ev23.index[ev23].equals(ev18.index[ev18]), f"Test date index mismatch for {st} d+{h}!"
            te_idx = ev23.index[ev23]
            assert X23.loc[te_idx].isna().equals(X18.loc[te_idx].isna()), f"Test X NaN mask mismatch for {st} d+{h}!"
            diff_x = float((X23.loc[te_idx].fillna(0.0) - X18.loc[te_idx].fillna(0.0)).abs().max().max())
            assert diff_x < 1e-10, f"Test X values changed ({diff_x}) for {st} d+{h}!"
            diff_y = float((m23.loc[te_idx, "y_true"] - m18.loc[te_idx, "y_true"]).abs().max())
            assert diff_y < 1e-12, f"Test y_true changed ({diff_y}) for {st} d+{h}!"
    print("Verified 100% bit-exact 2025-2026 test features, targets, and baselines (2018+ vs 2023+).", flush=True)

    # 1. Run full 16:00 walk-forward backtest trained from 2018-01-01 (without touching primary *_1600.* artifacts!)
    metrics_2018 = run_1600_backtest(
        data_dir=exp_data_dir,
        artifacts_dir=artifacts_dir,
        min_issue_override="2018-01-01",
        save_artifacts=True,
        metrics_filename="backtest_metrics_1600_train2018.json",
        preds_filename="daily_backtest_1600_train2018.parquet",
        replay_filename="replay_2024_12_1600_train2018.json",
        save_prod_models=False,
        n_jobs=n_jobs,
    )

    # 2. Also run start-year ablation on d+1 (2018+, 2020+, 2022+, 2023+ baseline, 2024-01-23+ pure)
    #    PLUS causal calibration/CQR & surprise-day comparison for 2018+ on d+1!
    ablation_d1: dict = {}
    cal_cqr_2018_d1: dict = {}
    months = pd.date_range(TEST_START, TEST_END, freq="MS")

    with Parallel(n_jobs=n_jobs) as parallel:
        for st in STATIONS:
            ablation_d1[st] = {}
            X18_d1, m18_d1 = make_daily_1600_dataset(t16_18, st, 1, "prev_runs_fullhist")
            ev_mask = (
                (m18_d1["target_date"] >= TEST_START)
                & (m18_d1["target_date"] <= TEST_END)
                & m18_d1["y_true"].notna()
                & m18_d1["y_last24h_1600"].notna()
                & m18_d1["y_pers_dun"].notna()
                & m18_d1["y_roll7"].notna()
            )
            yt = m18_d1.loc[ev_mask, "y_true"]

            for start_lbl, min_iss in [
                ("2018-01-01 (7+ yil egitim)", "2018-01-01"),
                ("2020-01-01 (5+ yil egitim)", "2020-01-01"),
                ("2022-01-01 (3+ yil egitim)", "2022-01-01"),
                ("2023-01-01 (2+ yil baz model)", "2023-01-01"),
            ]:
                pr_bl = run_daily_walk_forward(X18_d1, m18_d1, 1, "blend", parallel, min_issue_date=min_iss)
                pr_clf = run_daily_walk_forward(X18_d1, m18_d1, 1, "clf_ens", parallel, min_issue_date=min_iss)
                m_reg = compute_metrics(yt, pr_bl.loc[ev_mask])
                m_clf = compute_metrics(yt, pr_bl.loc[ev_mask], prob=pr_clf.loc[ev_mask], prob_thr=0.50)
                n_tr_first = int(
                    (
                        (m18_d1["issue_date"] >= pd.Timestamp(min_iss))
                        & (m18_d1["target_date"] < pd.Timestamp("2024-12-31"))
                        & m18_d1["y_true"].notna()
                    ).sum()
                )
                n_tr_last = int(
                    (
                        (m18_d1["issue_date"] >= pd.Timestamp(min_iss))
                        & (m18_d1["target_date"] < pd.Timestamp("2026-11-30"))
                        & m18_d1["y_true"].notna()
                    ).sum()
                )
                ablation_d1[st][start_lbl] = {
                    "min_issue_date": min_iss,
                    "train_days_fold1_to_fold24": [n_tr_first, n_tr_last],
                    "n_test": m_reg["n"],
                    "mae": m_reg["mae"],
                    "rmse": m_reg["rmse"],
                    "r2": m_reg["r2"],
                    "spearman": m_reg["spearman"],
                    "reg_f1": m_reg["f1"],
                    "clf_f1_050": m_clf["f1"],
                    "brier_raw": m_clf["brier"],
                    "pr_auc": m_clf["pr_auc"],
                }

            # Causal 2024-2026 OOF Platt + CQR + Surprise Days for 2018+ d+1
            probs_oof18 = run_daily_walk_forward(
                X18_d1, m18_d1, 1, "clf_ens", parallel, min_issue_date="2018-01-01", test_start="2024-01-01", test_end=TEST_END
            )
            quants_oof18 = run_daily_walk_forward(
                X18_d1, m18_d1, 1, "quantiles", parallel, min_issue_date="2018-01-01", test_start="2024-01-01", test_end=TEST_END
            )
            p_cal18 = pd.Series(index=X18_d1.index, dtype=float)
            lo_cqr18 = pd.Series(index=X18_d1.index, dtype=float)
            hi_cqr18 = pd.Series(index=X18_d1.index, dtype=float)
            for m_start in months:
                m_end = min(m_start + pd.offsets.MonthEnd(1), pd.Timestamp(TEST_END))
                cutoff = m_start - pd.Timedelta(days=1)
                cal_m = (
                    (m18_d1["target_date"] >= cutoff - pd.Timedelta(days=365))
                    & (m18_d1["target_date"] < cutoff)
                    & m18_d1["y_true"].notna()
                    & probs_oof18.notna()
                )
                te_m = ev_mask & (m18_d1["target_date"] >= m_start) & (m18_d1["target_date"] <= m_end)
                if te_m.sum() == 0:
                    continue
                assert m18_d1.loc[cal_m, "target_date"].max() + pd.Timedelta(hours=23) < m18_d1.loc[te_m, "decision_time"].min()
                a18, b18 = fit_identity_centered_platt(
                    probs_oof18.loc[cal_m].values, (m18_d1.loc[cal_m, "y_true"].values > THRESHOLD_PM10).astype(int), reg=10.0
                )
                p_cal18.loc[te_m] = apply_platt(probs_oof18.loc[te_m].values, a18, b18)
                qh18 = fit_cqr_margin(
                    m18_d1.loc[cal_m, "y_true"].values,
                    quants_oof18.loc[cal_m, "p10"].values,
                    quants_oof18.loc[cal_m, "p90"].values,
                )
                lo_cqr18.loc[te_m] = np.clip(quants_oof18.loc[te_m, "p10"].values - qh18, 0.0, None)
                hi_cqr18.loc[te_m] = np.clip(quants_oof18.loc[te_m, "p90"].values + qh18, 0.0, None)

            tmp_surp_df = pd.DataFrame(
                {
                    "target_date": m18_d1.loc[ev_mask, "target_date"].values,
                    "y_true": yt.values,
                    "y_last24h_1600": m18_d1.loc[ev_mask, "y_last24h_1600"].values,
                    "y_pers_dun": m18_d1.loc[ev_mask, "y_pers_dun"].values,
                    "y_roll7": m18_d1.loc[ev_mask, "y_roll7"].values,
                    "prob_gt50_cal": p_cal18.loc[ev_mask].values,
                }
            )
            cal_cqr_2018_d1[st] = {
                "reliability_before": compute_reliability_report(yt.values, probs_oof18.loc[ev_mask].values),
                "reliability_after": compute_reliability_report(yt.values, p_cal18.loc[ev_mask].values),
                "interval_before": compute_interval_report(
                    yt.values, quants_oof18.loc[ev_mask, "p10"].values, quants_oof18.loc[ev_mask, "p90"].values
                ),
                "interval_after_cqr": compute_interval_report(
                    yt.values, lo_cqr18.loc[ev_mask].values, hi_cqr18.loc[ev_mask].values
                ),
                "surprise_2025_2026": compute_surprise_day_slice(tmp_surp_df, prob_col="prob_gt50_cal"),
            }

    # Load baseline 2023+ metrics for direct side-by-side delta comparison
    base_metrics = json.loads((artifacts_dir / "backtest_metrics_1600.json").read_text(encoding="utf-8"))
    horizon_comparison: dict = {}
    for st in STATIONS:
        horizon_comparison[st] = {}
        for h in HORIZONS_DAYS:
            hkey = f"d+{h}"
            horizon_comparison[st][hkey] = {}
            for mname in [
                "NoFutWeather 16:00 HGB (Alt Sinir)",
                "NoFutWeather 16:00 Blend (Alt)",
                "PrevRuns FullHist HGB",
                "PrevRuns FullHist Blend (OPER)",
                "PrevRuns FullHist Clf (P>=0.50)",
            ]:
                b23 = base_metrics["daily"][st][hkey][mname]
                e18 = metrics_2018["daily"][st][hkey][mname]
                horizon_comparison[st][hkey][mname] = {
                    "n_test": e18["n"],
                    "train_2023_mae": b23["mae"],
                    "train_2018_mae": e18["mae"],
                    "delta_mae_2018_minus_2023": round(e18["mae"] - b23["mae"], 3),
                    "train_2023_rmse": b23["rmse"],
                    "train_2018_rmse": e18["rmse"],
                    "delta_rmse_2018_minus_2023": round(e18["rmse"] - b23["rmse"], 3),
                    "train_2023_f1": b23["f1"],
                    "train_2018_f1": e18["f1"],
                    "train_2023_brier": b23["brier"],
                    "train_2018_brier": e18["brier"],
                }

    report_out = {
        "experiment": "IS 7 — Pre-2023 (2018-2022) Training Data Expansion under Strict 16:00_karar Protocol",
        "test_period_identical": [TEST_START, TEST_END],
        "pre2023_added_range": [PRE2023_START, PRE2023_END],
        "weather_note_pre2023": (
            "In 2018-01-01..2024-01-22, Open-Meteo multi-variable previous_day2/3/4 archive is unavailable "
            "(except temperature_2m in 2023), so pre-2024-01-23 training rows use 9-var Day-0 NWP fallback "
            "(still zero BLH in future weather, zero CAMS), while 100% of 2025-2026 test rows use identical "
            "publication-time-safe real _previous_day{k+1}."
        ),
        "annual_station_inventory_2018_2026": inventory_2018_2026,
        "horizon_comparison_2018_vs_2023": horizon_comparison,
        "start_year_ablation_d1": ablation_d1,
        "calibration_cqr_surprise_train2018_d1": cal_cqr_2018_d1,
    }
    out_json = artifacts_dir / "pre2023_expansion_1600_comparison.json"
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(report_out, f, ensure_ascii=False, indent=2)

    print(f"\nCompleted IS 7 pre-2023 expansion experiment in {time.time() - t0:.1f}s -> {out_json}", flush=True)
    return report_out


def main() -> None:
    parser = argparse.ArgumentParser(description="Run IS 7 pre-2023 (2018-2022) training expansion experiment.")
    parser.add_argument("--skip-download", action="store_true", help="Reuse cached 2018-2022 parquets in model/data/.")
    parser.add_argument("--n-jobs", type=int, default=None, help="Parallel worker count.")
    args = parser.parse_args()
    run_pre2023_experiment(data_dir=DATA_DIR, artifacts_dir=ARTIFACTS_DIR, skip_download=args.skip_download, n_jobs=args.n_jobs)


if __name__ == "__main__":
    main()

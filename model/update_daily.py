"""Daily live updater for web/data/guncel.json and web/data/tahmin.json (IS 6).

Workflow:
  1. Fetches recent hourly station observations from sim.csb.gov.tr and live
     meteorological forecasts from Open-Meteo (keyless, free).
  2. Builds strictly causal 16:00 TRT features using the exact training feature
     pipeline (model/features.py: precompute_1600_tables + make_daily_1600_dataset).
  3. Runs the 6 production 16:00 model bundles (point blend + Platt-calibrated
     P(PM10 > 50) + CQR prediction intervals with empirical coverage metadata).
  4. Atomically writes web/data/guncel.json and web/data/tahmin.json with
     "veri_durumu": "canli" and "ornek_veri": false.
  5. On ANY network/API failure (or --simulate-offline), preserves existing valid
     guncel.json and tahmin.json completely intact, ensures "veri_durumu": "onbellek",
     and exits cleanly so the frontend stays usable offline.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import requests

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from model.config import (
    ALARM_PROB_THRESHOLD,
    ARTIFACTS_DIR,
    BASE_9_WEATHER_VARS,
    DATA_DIR,
    HORIZONS_DAYS,
    OPEN_METEO_LAT,
    OPEN_METEO_LON,
    PREV_RUNS_BASE_VARS,
    SCHEMA_VERSION,
    SIM_PARAMS,
    STATIONS,
    STATIONS_META,
    STATION_ID_TO_NAME,
    STATION_SLUGS,
    TARGET_COVERAGE,
    THRESHOLD_PM10,
    TIMEZONE,
    TZ_OFFSET,
    WEB_DATA_DIR,
)
from model.decision_eval import apply_platt
from model.download import SIM_DATA_URL, SIM_PAGE_URL, _create_sim_session
from model.export_web import build_guncel_payload
from model.features import make_daily_1600_dataset, precompute_1600_tables

TRT = timezone(timedelta(hours=3))
LIVE_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"


def _now_trt() -> datetime:
    return datetime.now(TRT).replace(microsecond=0)


def _reject_bad_json_constant(val: str) -> None:
    raise ValueError(f"Invalid JSON constant encountered: {val}")


def _clean_float(val, ndigits: int = 2) -> float | None:
    if val is None or pd.isna(val) or not np.isfinite(float(val)):
        return None
    return round(float(val), ndigits)


def _risk_level(prob: float) -> str:
    if prob >= ALARM_PROB_THRESHOLD:
        return "yuksek"
    if prob >= 0.30:
        return "orta"
    return "dusuk"


def _atomic_write_json(path: Path, payload: dict) -> None:
    """Validate strict JSON serialization and atomically replace target file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(payload, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    json.loads(raw, parse_constant=_reject_bad_json_constant)
    tmp_path = path.with_name(f".{path.name}.tmp.{os.getpid()}")
    try:
        tmp_path.write_text(raw, encoding="utf-8")
        os.replace(tmp_path, path)
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)


def fetch_recent_sim_hourly(
    start_date: str,
    end_date: str,
    timeout: int = 30,
) -> pd.DataFrame:
    """Fetch recent hourly measurements for both Erzincan stations from sim.csb.gov.tr."""
    session, token = _create_sim_session(timeout=timeout)
    d0 = pd.Timestamp(start_date).strftime("%d.%m.%Y 00:00")
    d1 = pd.Timestamp(end_date).strftime("%d.%m.%Y 23:59")
    payload = [
        ("__RequestVerificationToken", token),
        ("StationType", "1"),
        ("DataPeriods", "8"),
        ("StartDateTime", d0),
        ("EndDateTime", d1),
    ]
    for sid in STATION_ID_TO_NAME:
        payload.append(("StationIds", sid))
    for param in SIM_PARAMS:
        payload.append(("Parameters", param))

    resp = session.post(
        SIM_DATA_URL,
        data=payload,
        headers={
            "X-Requested-With": "XMLHttpRequest",
            "Referer": SIM_PAGE_URL,
        },
        timeout=timeout,
    )
    resp.raise_for_status()
    body = resp.json()
    if not body.get("Result"):
        raise RuntimeError(f"SIM live fetch failed: {body.get('FeedBack')}")
    rows = body["Object"].get("Data", [])
    if not rows:
        raise RuntimeError(f"SIM returned 0 rows for {start_date}..{end_date}")

    df = pd.DataFrame(rows).rename(columns={"ReadTime": "time", "Stationid": "station_id"})
    df["time"] = pd.to_datetime(df["time"])
    df["station_name"] = df["station_id"].map(STATION_ID_TO_NAME)
    df = (
        df.drop_duplicates(subset=["station_id", "time"])
        .sort_values(["station_id", "time"])
        .reset_index(drop=True)
    )
    for col in SIM_PARAMS:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")
    cols = ["time", "station_id", "station_name"] + [c for c in SIM_PARAMS if c in df.columns]
    return df[cols]


def fetch_live_open_meteo_forecast(
    past_days: int = 45,
    forecast_days: int = 5,
    timeout: int = 30,
) -> pd.DataFrame:
    """Fetch live Open-Meteo hourly weather (past_days + next forecast_days) in Europe/Istanbul."""
    params = {
        "latitude": OPEN_METEO_LAT,
        "longitude": OPEN_METEO_LON,
        "past_days": past_days,
        "forecast_days": forecast_days,
        "hourly": ",".join(PREV_RUNS_BASE_VARS),
        "timezone": TIMEZONE,
    }
    resp = requests.get(LIVE_FORECAST_URL, params=params, timeout=timeout)
    resp.raise_for_status()
    hourly = resp.json().get("hourly")
    if not hourly or "time" not in hourly:
        raise RuntimeError("Open-Meteo live forecast returned empty hourly block")
    df = pd.DataFrame(hourly)
    df["time"] = pd.to_datetime(df["time"])
    for col in PREV_RUNS_BASE_VARS:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    return df.drop_duplicates(subset=["time"]).sort_values("time").reset_index(drop=True)


def _merge_sim_with_cache(sim_recent: pd.DataFrame, data_dir: Path) -> pd.DataFrame:
    cache_path = data_dir / "sim_erzincan_hourly.parquet"
    if cache_path.exists():
        cached = pd.read_parquet(cache_path)
        cached["time"] = pd.to_datetime(cached["time"])
        merged = pd.concat([cached, sim_recent], ignore_index=True)
        merged = (
            merged.drop_duplicates(subset=["station_id", "time"], keep="last")
            .sort_values(["station_id", "time"])
            .reset_index(drop=True)
        )
        return merged
    return sim_recent


def _determine_latest_decision_date(sim_df: pd.DataFrame) -> pd.Timestamp:
    """Return latest calendar day d where BOTH stations have observations up to d 16:00 TRT."""
    per_station_max = []
    for st in STATIONS:
        sub = sim_df[(sim_df["station_name"] == st) & sim_df["PM10"].notna()]
        if sub.empty:
            raise RuntimeError(f"No valid PM10 measurements found for station '{st}'")
        per_station_max.append(pd.Timestamp(sub["time"].max()))
    common_max = min(per_station_max)
    cand_16 = common_max.floor("D") + pd.Timedelta(hours=16)
    if cand_16 > common_max:
        cand_16 -= pd.Timedelta(days=1)
    return cand_16.floor("D")


def _build_live_prevruns_frame(
    live_meteo: pd.DataFrame,
    decision_date: pd.Timestamp,
    data_dir: Path,
    lookback_days: int = 45,
) -> pd.DataFrame:
    """Assemble strictly causal 16:00 weather/NWP frame for [decision_date - lookback .. decision_date + 3d].

    - Base columns (<var>, boundary_layer_height) are masked to NaN strictly after decision_date 16:00:00
      so NO post-16:00 Day-0 weather or future BLH can ever enter features.
    - Future forecast columns (<var>_previous_day{1,2,3}) for target dates decision_date + {1,2,3}
      come strictly from the live Open-Meteo 9-var operational forecast (never CAMS, never future BLH).
    """
    dec_cutoff = decision_date + pd.Timedelta(hours=16)
    win_start = decision_date - pd.Timedelta(days=lookback_days)
    win_end = decision_date + pd.Timedelta(days=3, hours=23)
    full_idx = pd.date_range(win_start, win_end, freq="h")

    live_idx = live_meteo.set_index("time").reindex(full_idx)

    # Start from cached previous_runs if available for historical window, then overlay live forecast
    pr_cache_path = data_dir / "open_meteo_previous_runs_hourly.parquet"
    if pr_cache_path.exists():
        pr_hist = pd.read_parquet(pr_cache_path)
        pr_hist["time"] = pd.to_datetime(pr_hist["time"])
        pr_frame = pr_hist.set_index("time").reindex(full_idx)
    else:
        cols = []
        for var in PREV_RUNS_BASE_VARS:
            cols.extend(
                [
                    var,
                    f"{var}_previous_day1",
                    f"{var}_previous_day2",
                    f"{var}_previous_day3",
                    f"{var}_previous_day4",
                ]
            )
        pr_frame = pd.DataFrame(index=full_idx, columns=cols, dtype=float)

    # Ensure all previous_day{1..4} columns exist even if an older local cache only had day1..day3
    for var in PREV_RUNS_BASE_VARS:
        for k in (1, 2, 3, 4):
            col_k = f"{var}_previous_day{k}"
            if col_k not in pr_frame.columns:
                pr_frame[col_k] = np.nan

    # Update <= decision_date 16:00 base columns (including Day-0 BLH) with latest live analysis
    past_mask = pr_frame.index <= dec_cutoff
    for var in PREV_RUNS_BASE_VARS:
        if var in live_idx.columns:
            pr_frame.loc[past_mask, var] = live_idx.loc[past_mask, var].combine_first(pr_frame.loc[past_mask, var])

    # Explicitly mask ALL base columns & BLH strictly after decision_date 16:00:00 (zero future BLH / Day-0 leakage!)
    future_after_16 = pr_frame.index > dec_cutoff
    for var in PREV_RUNS_BASE_VARS:
        pr_frame.loc[future_after_16, var] = np.nan

    # Populate future target-day forecast columns from live Open-Meteo forecast (9 weather vars only)
    # 16:00_karar protocol maps step s in {1, 2, 3} -> _previous_day{s+1}
    for step in HORIZONS_DAYS:
        lead_k = step + 1
        tgt_day = decision_date + pd.Timedelta(days=step)
        tgt_mask = pr_frame.index.floor("D") == tgt_day
        for var in BASE_9_WEATHER_VARS:
            col = f"{var}_previous_day{lead_k}"
            pr_frame.loc[tgt_mask, col] = live_idx.loc[tgt_mask, var]
            # Fill historical lookback rows when local previous_runs cache is absent
            if not pr_cache_path.exists():
                hist_day_mask = pr_frame.index <= (decision_date + pd.Timedelta(hours=23))
                pr_frame.loc[hist_day_mask, col] = live_idx.loc[hist_day_mask, var]
        # Ensure BLH previous_day{lead_k} is always NaN (never used by model)
        pr_frame[f"boundary_layer_height_previous_day{lead_k}"] = np.nan

    pr_frame.index.name = "time"
    return pr_frame


def _predict_single_bundle(bundle: dict, X_row: pd.DataFrame) -> dict:
    """Run point blend, Platt-calibrated exceedance probability, and CQR interval on one decision row."""
    feat_cols = bundle["feature_columns"]
    missing_cols = [c for c in feat_cols if c not in X_row.columns]
    if missing_cols:
        raise ValueError(f"Missing required model features: {missing_cols[:5]}")
    Xf = X_row[feat_cols]

    # Point blend
    p_hgb_log = float(np.clip(np.exp(bundle["hgb_log"].predict(Xf)[0]) * bundle["smear_hgb"] - 1.0, 0.0, None))
    p_hgb_l1 = float(np.clip(bundle["hgb_l1"].predict(Xf)[0], 0.0, None))
    valid_cols = bundle["ridge_valid_columns"]
    p_ridge = float(
        np.clip(np.exp(bundle["ridge_log"].predict(Xf[valid_cols])[0]) * bundle["smear_ridge"] - 1.0, 0.0, None)
    )
    bw = bundle["blend_weights"]
    y_pred = bw["hgb_log"] * p_hgb_log + bw["hgb_l1"] * p_hgb_l1 + bw["ridge_log"] * p_ridge

    # Calibrated probability
    pr_hgb = float(bundle["clf_hgb"].predict_proba(Xf)[0, 1])
    pr_lr = float(bundle["clf_lr"].predict_proba(Xf[valid_cols])[0, 1])
    cw = bundle["clf_weights"]
    p_raw = float(np.clip(cw["clf_hgb"] * pr_hgb + cw["clf_lr"] * pr_lr, 0.0, 1.0))

    platt = bundle.get("platt_calibrator")
    if platt is not None:
        p_cal = float(apply_platt(np.array([p_raw]), platt["a"], platt["b"])[0])
        cal_state = "kalibreli"
    else:
        p_cal = p_raw
        cal_state = "ham"

    # CQR interval
    q_models = bundle["quantiles"]
    p10 = float(np.clip(q_models["p10"].predict(Xf)[0], 0.0, None))
    p50 = float(np.clip(q_models["p50"].predict(Xf)[0], 0.0, None))
    p90 = float(np.clip(q_models["p90"].predict(Xf)[0], 0.0, None))
    p10 = min(p10, p50)
    p90 = max(p90, p50)

    qhat = float(bundle.get("cqr_qhat", 0.0))
    alt_sinir = max(0.0, p10 - qhat)
    ust_sinir = max(alt_sinir, p90 + qhat)

    kapsama_hedef = float(bundle.get("kapsama_hedef", TARGET_COVERAGE))
    kapsama_gercek = float(bundle.get("kapsama_gercek", kapsama_hedef))

    for val_name, val in [
        ("tahmin_pm10", y_pred),
        ("alt_sinir", alt_sinir),
        ("ust_sinir", ust_sinir),
        ("asim_olasiligi", p_cal),
    ]:
        if not np.isfinite(val):
            raise ValueError(f"Non-finite prediction output for {val_name}: {val}")

    return {
        "tahmin_pm10": round(y_pred, 2),
        "alt_sinir": round(alt_sinir, 2),
        "ust_sinir": round(ust_sinir, 2),
        "kapsama_hedef": round(kapsama_hedef, 4),
        "kapsama_gercek": round(kapsama_gercek, 4),
        "asim_olasiligi": round(p_cal, 4),
        "kalibrasyon_durumu": cal_state,
        "alarm_verildi": bool(p_cal >= ALARM_PROB_THRESHOLD),
        "risk_seviyesi": _risk_level(p_cal),
    }


def build_live_tahmin_payload(
    sim_df: pd.DataFrame,
    live_meteo: pd.DataFrame,
    decision_date: pd.Timestamp,
    data_dir: Path,
    artifacts_dir: Path,
    veri_durumu: str = "canli",
    generated_at: str | None = None,
    lookback_days: int = 45,
) -> dict:
    """Build web/data/tahmin.json via live inference using production 16:00 .joblib bundles."""
    dec_cutoff = decision_date + pd.Timedelta(hours=16)
    win_start = decision_date - pd.Timedelta(days=lookback_days)

    # Strictly truncate station data to <= decision_date 16:00:00 (zero post-16:00 leakage)
    sim_slice = sim_df[(sim_df["time"] >= win_start) & (sim_df["time"] <= dec_cutoff)].copy()
    pr_live = _build_live_prevruns_frame(live_meteo, decision_date, data_dir=data_dir, lookback_days=lookback_days)
    tables_1600 = precompute_1600_tables(sim_slice, pr_live)

    prod_dir = artifacts_dir / "models_production"
    istasyonlar = []

    for st_meta in STATIONS_META:
        st_name = st_meta["istasyon_adi"]
        slug = STATION_SLUGS[st_name]
        ufuklar = []
        ref_kiyas = None

        for h in HORIZONS_DAYS:
            bundle_path = prod_dir / f"daily_{slug}_d{h}_1600_prevruns.joblib"
            if not bundle_path.exists():
                raise FileNotFoundError(f"Missing production 16:00 model bundle: {bundle_path}")
            bundle = joblib.load(bundle_path)
            X_st, meta_st = make_daily_1600_dataset(tables_1600, st_name, h, "prev_runs_fullhist")
            if decision_date not in X_st.index:
                raise RuntimeError(f"Decision date {decision_date.date()} missing from 16:00 feature table")

            if ref_kiyas is None:
                m_row = meta_st.loc[decision_date]
                ref_kiyas = {
                    "son24s_1600_pm10": _clean_float(m_row["y_last24h_1600"], 2),
                    "dun_pm10": _clean_float(m_row["y_pers_dun"], 2),
                    "son7g_pm10": _clean_float(m_row["y_roll7"], 2),
                }

            pred = _predict_single_bundle(bundle, X_st.loc[[decision_date]])
            target_date = (decision_date + pd.Timedelta(days=h)).strftime("%Y-%m-%d")
            ufuklar.append(
                {
                    "ufuk": f"d+{h}",
                    "ufuk_gun": h,
                    "oncelik": "birincil" if h == 1 else "ikincil",
                    "hedef_tarihi": target_date,
                    **pred,
                }
            )

        istasyonlar.append(
            {
                **st_meta,
                "referans_kiyas": ref_kiyas,
                "ufuklar": ufuklar,
            }
        )

    dec_str = decision_date.strftime("%Y-%m-%d")
    return {
        "sema_surumu": SCHEMA_VERSION,
        "ornek_veri": False,
        "zaman_dilimi": TIMEZONE,
        "uretilme_zamani": generated_at or _now_trt().isoformat(),
        "karar_tarihi": dec_str,
        "karar_saati": "16:00",
        "karar_zamani": f"{dec_str}T16:00:00{TZ_OFFSET}",
        "protokol": "16:00_karar",
        "veri_durumu": veri_durumu,
        "model_adi": "PrevRuns_FullHist_Blend_1600",
        "esik_pm10_ugm3": THRESHOLD_PM10,
        "alarm_esigi_olasilik": ALARM_PROB_THRESHOLD,
        "istasyonlar": istasyonlar,
    }


def _handle_offline_fallback(out_dir: Path, reason: Exception) -> dict:
    """Verify existing guncel.json and tahmin.json stay intact and mark veri_durumu='onbellek'."""
    guncel_path = out_dir / "guncel.json"
    tahmin_path = out_dir / "tahmin.json"
    if not guncel_path.exists() or not tahmin_path.exists():
        raise RuntimeError(
            f"Offline fallback failed: cached guncel.json/tahmin.json not found in {out_dir}. Root error: {reason}"
        ) from reason

    preserved = {}
    for label, path in [("guncel", guncel_path), ("tahmin", tahmin_path)]:
        obj = json.loads(path.read_text(encoding="utf-8"), parse_constant=_reject_bad_json_constant)
        if obj.get("veri_durumu") != "onbellek":
            obj["veri_durumu"] = "onbellek"
            _atomic_write_json(path, obj)
        preserved[label] = {
            "path": str(path),
            "veri_durumu": obj["veri_durumu"],
            "uretilme_zamani": obj.get("uretilme_zamani"),
            "ornek_veri": obj.get("ornek_veri"),
        }

    print(
        f"[OFFLINE FALLBACK] Live fetch failed ({reason}). Preserved existing guncel.json & tahmin.json "
        f"intact in {out_dir} with veri_durumu='onbellek'.",
        flush=True,
    )
    return {
        "status": "offline_fallback",
        "veri_durumu": "onbellek",
        "reason": str(reason),
        "files": preserved,
    }


def run_daily_update(
    out_dir: Path = WEB_DATA_DIR,
    data_dir: Path = DATA_DIR,
    artifacts_dir: Path = ARTIFACTS_DIR,
    lookback_days: int = 45,
    timeout: int = 30,
    simulate_offline: bool = False,
    update_local_cache: bool = True,
) -> dict:
    """Execute live daily update with guaranteed offline fallback preservation."""
    now = _now_trt()
    end_str = now.date().isoformat()
    start_str = (now.date() - timedelta(days=lookback_days)).isoformat()

    try:
        if simulate_offline:
            raise requests.ConnectionError("Simulated offline mode (--simulate-offline)")

        print(f"[LIVE UPDATE] Fetching SIM ({start_str}..{end_str}) & Open-Meteo live forecast...", flush=True)
        sim_recent = fetch_recent_sim_hourly(start_str, end_str, timeout=timeout)
        live_meteo = fetch_live_open_meteo_forecast(past_days=lookback_days, forecast_days=5, timeout=timeout)

        sim_full = _merge_sim_with_cache(sim_recent, data_dir=data_dir)
        decision_date = _determine_latest_decision_date(sim_full)

        gen_at = _now_trt().isoformat()
        guncel_payload = build_guncel_payload(
            sim_full, veri_durumu="canli", ornek_veri=False, generated_at=gen_at
        )
        tahmin_payload = build_live_tahmin_payload(
            sim_full,
            live_meteo,
            decision_date=decision_date,
            data_dir=data_dir,
            artifacts_dir=artifacts_dir,
            veri_durumu="canli",
            generated_at=gen_at,
            lookback_days=lookback_days,
        )

        # Atomically write both files only AFTER both payloads succeed & validate
        _atomic_write_json(out_dir / "guncel.json", guncel_payload)
        _atomic_write_json(out_dir / "tahmin.json", tahmin_payload)

        # Persist merged SIM cache locally (gitignored) when enabled
        if update_local_cache and data_dir.exists():
            sim_pq = data_dir / "sim_erzincan_hourly.parquet"
            tmp_pq = sim_pq.with_name(f".{sim_pq.name}.tmp.{os.getpid()}")
            try:
                sim_full.to_parquet(tmp_pq, index=False)
                os.replace(tmp_pq, sim_pq)
            finally:
                if tmp_pq.exists():
                    tmp_pq.unlink(missing_ok=True)

        print(
            f"[LIVE UPDATE OK] Updated guncel.json & tahmin.json in {out_dir} | "
            f"karar_tarihi={tahmin_payload['karar_tarihi']} 16:00 | veri_durumu='canli'",
            flush=True,
        )
        return {
            "status": "live_ok",
            "veri_durumu": "canli",
            "karar_tarihi": tahmin_payload["karar_tarihi"],
            "uretilme_zamani": gen_at,
        }
    except Exception as exc:
        return _handle_offline_fallback(out_dir=out_dir, reason=exc)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Daily live updater for web/data/guncel.json and web/data/tahmin.json with offline fallback."
    )
    parser.add_argument("--out-dir", type=Path, default=WEB_DATA_DIR, help="Output directory (default: web/data).")
    parser.add_argument("--data-dir", type=Path, default=DATA_DIR, help="Cached parquet directory (default: model/data).")
    parser.add_argument(
        "--artifacts-dir", type=Path, default=ARTIFACTS_DIR, help="Production artifacts directory (default: model/artifacts)."
    )
    parser.add_argument("--lookback-days", type=int, default=45, help="Days of recent history to fetch (default: 45).")
    parser.add_argument("--timeout", type=int, default=30, help="HTTP request timeout in seconds (default: 30).")
    parser.add_argument(
        "--simulate-offline",
        action="store_true",
        help="Simulate network failure to verify offline cache preservation.",
    )
    parser.add_argument(
        "--no-cache-write",
        action="store_true",
        help="Do not update local model/data/sim_erzincan_hourly.parquet cache.",
    )
    args = parser.parse_args()

    run_daily_update(
        out_dir=args.out_dir,
        data_dir=args.data_dir,
        artifacts_dir=args.artifacts_dir,
        lookback_days=args.lookback_days,
        timeout=args.timeout,
        simulate_offline=args.simulate_offline,
        update_local_cache=not args.no_cache_write,
    )


if __name__ == "__main__":
    main()

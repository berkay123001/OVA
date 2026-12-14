"""Feature engineering and daily/hourly aggregation for Erzincan PM10 models.

Enforces strict EU/TR >=18/24 valid hours completeness rule, zero target imputation,
and programmatic off-by-1 / zero-leakage assertions on Open-Meteo Previous-Runs NWP.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from model.config import (
    CUTOFF_STR,
    MIN_VALID_HOURS,
    STATIONS,
    TEST_END,
    TEST_START,
    THRESHOLD_PM10,
)


def build_daily_weather_from_prevruns(
    pr_df: pd.DataFrame,
    lead_day: int,
    include_day0_blh: bool = False,
) -> pd.DataFrame:
    """Aggregate hourly Open-Meteo previous-runs series for lead_day in {0, 1, 2, 3}.

    lead_day=0 -> '<var>' (Day-0 operational forecast)
    lead_day=k -> '<var>_previous_day{k}' (forecast initialized k days before target)
    Requires >=18 valid hours per calendar day (zero imputation).
    """
    suf = "" if lead_day == 0 else f"_previous_day{lead_day}"
    dates = pr_df.index.floor("D")
    hr = pr_df.index.hour
    is_night = (hr >= 20) | (hr <= 6)
    is_day = (hr >= 10) & (hr <= 16)

    t = pr_df[f"temperature_2m{suf}"]
    rh = pr_df[f"relative_humidity_2m{suf}"]
    dp = pr_df[f"dew_point_2m{suf}"]
    pr = pr_df[f"precipitation{suf}"]
    sp = pr_df[f"surface_pressure{suf}"]
    cl = pr_df[f"cloud_cover{suf}"]
    ws_ms = pr_df[f"wind_speed_10m{suf}"] / 3.6
    wd_rad = np.deg2rad(pr_df[f"wind_direction_10m{suf}"])
    u = -ws_ms * np.sin(wd_rad)
    v = -ws_ms * np.cos(wd_rad)
    rad = pr_df[f"shortwave_radiation{suf}"]

    tmp = pd.DataFrame(
        {
            "date": dates,
            "t": t,
            "rh": rh,
            "dew_dep": t - dp,
            "pr": pr,
            "sp": sp,
            "cl": cl,
            "ws_ms": ws_ms,
            "u": u,
            "v": v,
            "rad": rad,
            "calm": np.where(ws_ms.notna(), (ws_ms < 1.5).astype(float), np.nan),
            "rain_hr": np.where(pr.notna(), (pr > 0.1).astype(float), np.nan),
            "ws_night": ws_ms.where(is_night),
            "cl_night": cl.where(is_night),
            "t_night": t.where(is_night),
            "t_day": t.where(is_day),
        }
    )

    g = tmp.groupby("date")
    valid_9 = (
        (g["sp"].count() >= MIN_VALID_HOURS)
        & (g["ws_ms"].count() >= MIN_VALID_HOURS)
        & (g["t"].count() >= MIN_VALID_HOURS)
    )

    out = pd.DataFrame(index=g.size().index)
    out["temp_mean"] = g["t"].mean().where(valid_9)
    out["temp_min"] = g["t"].min().where(valid_9)
    out["temp_max"] = g["t"].max().where(valid_9)
    out["temp_range"] = (out["temp_max"] - out["temp_min"]).where(valid_9)
    out["temp_night_mean"] = g["t_night"].mean().where(valid_9)
    out["temp_day_mean"] = g["t_day"].mean().where(valid_9)
    out["hdd18"] = np.maximum(0.0, 18.0 - out["temp_mean"]).where(valid_9)
    out["rh_mean"] = g["rh"].mean().where(valid_9)
    out["rh_max"] = g["rh"].max().where(valid_9)
    out["dew_dep_mean"] = g["dew_dep"].mean().where(valid_9)
    out["pres_mean"] = g["sp"].mean().where(valid_9)
    out["pres_min"] = g["sp"].min().where(valid_9)
    out["pres_max"] = g["sp"].max().where(valid_9)
    out["wind_mean"] = g["ws_ms"].mean().where(valid_9)
    out["wind_min"] = g["ws_ms"].min().where(valid_9)
    out["wind_max"] = g["ws_ms"].max().where(valid_9)
    out["wind_night_mean"] = g["ws_night"].mean().where(valid_9)
    out["wind_calm_frac"] = g["calm"].mean().where(valid_9)
    out["inv_wind"] = (1.0 / (out["wind_mean"] + 0.5)).where(valid_9)
    out["wind_u"] = g["u"].mean().where(valid_9)
    out["wind_v"] = g["v"].mean().where(valid_9)
    out["precip_sum"] = g["pr"].sum().where(valid_9)
    out["precip_max"] = g["pr"].max().where(valid_9)
    out["precip_hrs"] = g["rain_hr"].sum().where(valid_9)
    out["precip_flag"] = np.where(valid_9, (out["precip_sum"] > 0.5).astype(float), np.nan)
    out["cloud_mean"] = g["cl"].mean().where(valid_9)
    out["cloud_night_mean"] = g["cl_night"].mean().where(valid_9)
    out["rad_mean"] = g["rad"].mean().where(valid_9)

    # BLH is ONLY available on lead_day == 0 (never on previous_day1/2/3)
    if include_day0_blh and lead_day == 0:
        blh = pr_df["boundary_layer_height"]
        vent = ws_ms * blh
        stag = 1.0 / (0.0015 + np.maximum(ws_ms, 0.5) * np.maximum(blh, 15.0) / 5000.0)
        btmp = pd.DataFrame(
            {
                "date": dates,
                "blh": blh,
                "blh_night": blh.where(is_night),
                "blh_day": blh.where(is_day),
                "blh_low100": np.where(blh.notna(), (blh < 100.0).astype(float), np.nan),
                "blh_low50": np.where(blh.notna(), (blh < 50.0).astype(float), np.nan),
                "vent": vent,
                "vent_night": vent.where(is_night),
                "stag": stag,
            }
        )
        bg = btmp.groupby("date")
        mask_blh = bg["blh"].count() >= MIN_VALID_HOURS
        out["blh_mean"] = bg["blh"].mean().where(mask_blh)
        out["blh_min"] = bg["blh"].min().where(mask_blh)
        out["blh_night_mean"] = bg["blh_night"].mean().where(mask_blh)
        out["blh_day_max"] = bg["blh_day"].max().where(mask_blh)
        out["blh_low100_frac"] = bg["blh_low100"].mean().where(mask_blh)
        out["blh_low50_frac"] = bg["blh_low50"].mean().where(mask_blh)
        out["vent_mean"] = bg["vent"].mean().where(mask_blh)
        out["vent_min"] = bg["vent"].min().where(mask_blh)
        out["vent_night_mean"] = bg["vent_night"].mean().where(mask_blh)
        out["log_vent_mean"] = np.log1p(out["vent_mean"])
        out["stag_mean"] = bg["stag"].mean().where(mask_blh)

    return out


def build_daily_cams(hourly_one_station: pd.DataFrame) -> pd.DataFrame:
    """Aggregate hourly CAMS air-quality columns to daily calendar summaries."""
    dates = hourly_one_station.index.floor("D")
    hr = hourly_one_station.index.hour
    is_night = (hr >= 20) | (hr <= 6)
    g = hourly_one_station.groupby(dates)
    out = pd.DataFrame(index=g.size().index)
    out["cams_pm10_mean"] = g["cams_pm10"].mean()
    out["cams_pm10_max"] = g["cams_pm10"].max()
    out["cams_pm10_night"] = hourly_one_station["cams_pm10"].where(is_night).groupby(dates).mean()
    out["cams_pm25_mean"] = g["cams_pm2_5"].mean()
    out["cams_no2_mean"] = g["cams_nitrogen_dioxide"].mean()
    out["cams_so2_mean"] = g["cams_sulphur_dioxide"].mean()
    out["cams_o3_mean"] = g["cams_ozone"].mean()
    return out


def build_daily_station_obs(hourly_st: pd.DataFrame, prefix: str = "st") -> pd.DataFrame:
    """Aggregate full calendar-day station observations (gece_yarisi protocol, >=18/24h)."""
    dates = hourly_st.index.floor("D")
    hr = hourly_st.index.hour
    g = hourly_st.groupby(dates)
    out = pd.DataFrame(index=g.size().index)

    pm_cnt = g["PM10"].count()
    out[f"{prefix}_pm10_valid_hrs"] = pm_cnt
    out[f"{prefix}_pm10_daily"] = g["PM10"].mean().where(pm_cnt >= MIN_VALID_HOURS)
    out[f"{prefix}_pm10_med"] = g["PM10"].median().where(pm_cnt >= MIN_VALID_HOURS)
    out[f"{prefix}_pm10_max"] = g["PM10"].max().where(pm_cnt >= MIN_VALID_HOURS)
    out[f"{prefix}_pm10_std"] = g["PM10"].std().where(pm_cnt >= MIN_VALID_HOURS)

    last6 = hourly_st["PM10"].where(hr >= 18).groupby(dates)
    out[f"{prefix}_pm10_last6h"] = last6.mean().where(last6.count() >= 4)
    last3 = hourly_st["PM10"].where(hr >= 21).groupby(dates)
    out[f"{prefix}_pm10_last3h"] = last3.mean().where(last3.count() >= 2)
    midday = hourly_st["PM10"].where((hr >= 11) & (hr <= 16)).groupby(dates)
    midday_mean = midday.mean().where(midday.count() >= 4)
    out[f"{prefix}_pm10_eve_mid_ratio"] = out[f"{prefix}_pm10_last6h"] / (midday_mean + 5.0)

    for col, short in [("NO2", "no2"), ("SO2", "so2"), ("PM25", "pm25"), ("O3", "o3"), ("CO", "co")]:
        if col in hourly_st.columns and hourly_st[col].notna().sum() > 1000:
            cnt = g[col].count()
            out[f"{prefix}_{short}_daily"] = g[col].mean().where(cnt >= MIN_VALID_HOURS)
            l6 = hourly_st[col].where(hr >= 18).groupby(dates)
            out[f"{prefix}_{short}_last6h"] = l6.mean().where(l6.count() >= 4)
    return out


def compute_daily_station_history(sim_df: pd.DataFrame) -> pd.DataFrame:
    """Compute daily station history table (2023..present) with >=18/24h rule and coarse dust diff."""
    df = sim_df.copy()
    df["time"] = pd.to_datetime(df["time"])
    df["date"] = df["time"].dt.floor("D")

    frames: list[pd.DataFrame] = []
    for st in STATIONS:
        sub = df[df["station_name"] == st].sort_values("time")
        if sub.empty:
            continue
        all_dates = pd.date_range(sub["date"].min(), sub["date"].max(), freq="D")
        g = sub.groupby("date")
        out = pd.DataFrame(index=all_dates)
        out.index.name = "date"
        pm10_cnt = g["PM10"].count().reindex(all_dates, fill_value=0).astype(int)
        out["station_name"] = st
        out["gecerli_saat"] = pm10_cnt
        out["pm10"] = g["PM10"].mean().reindex(all_dates).where(pm10_cnt >= MIN_VALID_HOURS)

        for src, dst in [("PM25", "pm25"), ("NO2", "no2"), ("SO2", "so2")]:
            if st == "Erzincan" and src == "PM25":
                out[dst] = np.nan
            elif src in sub.columns:
                cnt = g[src].count().reindex(all_dates, fill_value=0)
                out[dst] = g[src].mean().reindex(all_dates).where(cnt >= MIN_VALID_HOURS)
            else:
                out[dst] = np.nan

        out["asim_50"] = np.where(out["pm10"].notna(), out["pm10"] > THRESHOLD_PM10, np.nan)
        out["iri_parcacik_pm10_eksi_pm25"] = np.where(
            out["pm10"].notna() & out["pm25"].notna(),
            out["pm10"] - out["pm25"],
            np.nan,
        )
        frames.append(out.reset_index())

    return pd.concat(frames, ignore_index=True)


def precompute_daily_tables(df_cut: pd.DataFrame, pr_cut: pd.DataFrame) -> dict:
    """Precompute daily station, CAMS, Day-0 BLH, and Previous-Runs weather tables."""
    tables: dict = {}
    for st in STATIONS:
        h = df_cut[df_cut["station_name"] == st].set_index("time").sort_index()
        tables[st] = build_daily_station_obs(h, "st")
    h0 = df_cut[df_cut["station_name"] == STATIONS[0]].set_index("time").sort_index()
    tables["cams"] = build_daily_cams(h0)
    tables["w_d0_blh"] = build_daily_weather_from_prevruns(pr_cut, 0, include_day0_blh=True)
    tables["w_pr"] = {
        k: build_daily_weather_from_prevruns(pr_cut, k, include_day0_blh=False)
        for k in [0, 1, 2, 3]
    }
    return tables


def make_daily_dataset(
    tables: dict,
    station_name: str,
    horizon: int,
    mode: str,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Build daily feature matrix X and metadata/targets for midnight (gece_yarisi) protocol.

    Modes:
      - 'no_fut_weather': strictly <= d station obs + <= d Day-0 weather & BLH (LOWER BOUND)
      - 'prev_runs_pure': strictly <= d obs + REAL _previous_day{k} NWP ONLY (NO CAMS, NO future BLH)
      - 'prev_runs_fullhist': prev_runs_pure with 2023-01..2024-01-21 train-only Day-0 fallback
      - 'day0_hf_9var': Day-0 HF (same 9 vars as prev_runs) to isolate NWP lead-time gap
      - 'day0_hf_blh_cams': Day-0 HF + Day-0 BLH + Day-0 CAMS (UPPER BOUND)
    """
    other_name = [s for s in STATIONS if s != station_name][0]
    obs_own = tables[station_name].rename(columns=lambda c: c.replace("st_", "own_"))
    obs_oth = tables[other_name].rename(columns=lambda c: c.replace("st_", "oth_"))
    cams_d = tables["cams"]
    w_d0_blh = tables["w_d0_blh"]
    w_pr = tables["w_pr"]

    idx = obs_own.index
    X = pd.DataFrame(index=idx)

    # 1. Strictly <= d station observations
    pm = obs_own["own_pm10_daily"]
    X["pm10_d0"] = pm
    X["pm10_d0_med"] = obs_own["own_pm10_med"]
    X["pm10_d0_max"] = obs_own["own_pm10_max"]
    X["pm10_d0_std"] = obs_own["own_pm10_std"]
    X["pm10_last6h"] = obs_own["own_pm10_last6h"]
    X["pm10_last3h"] = obs_own["own_pm10_last3h"]
    X["pm10_eve_mid_ratio"] = obs_own["own_pm10_eve_mid_ratio"]

    for lag in [1, 2, 3, 7]:
        X[f"pm10_lag{lag}"] = pm.shift(lag)

    for win, mp in [(3, 2), (7, 4), (14, 7), (30, 14)]:
        X[f"pm10_roll{win}_mean"] = pm.rolling(win, min_periods=mp).mean()
        X[f"pm10_roll{win}_med"] = pm.rolling(win, min_periods=mp).median()
    X["pm10_roll7_std"] = pm.rolling(7, min_periods=4).std()
    X["pm10_roll14_p75"] = pm.rolling(14, min_periods=7).quantile(0.75)

    X["pm10_diff_1d"] = pm - pm.shift(1)
    X["pm10_diff_last6h_d0"] = X["pm10_last6h"] - pm
    X["pm10_rel_roll7"] = pm / (X["pm10_roll7_mean"] + 5.0)
    X["pm10_rel_roll30"] = pm / (X["pm10_roll30_mean"] + 5.0)
    X["pm10_roll7_minus_30"] = X["pm10_roll7_mean"] - X["pm10_roll30_mean"]
    X["pm10_exc_roll7_frac"] = (
        (pm > THRESHOLD_PM10).astype(float).where(pm.notna()).rolling(7, min_periods=4).mean()
    )
    X["pm10_exc_roll30_frac"] = (
        (pm > THRESHOLD_PM10).astype(float).where(pm.notna()).rolling(30, min_periods=14).mean()
    )

    for col in obs_own.columns:
        if col.startswith("own_") and not col.startswith("own_pm10"):
            X[col] = obs_own[col]
            if col.endswith("_daily"):
                X[f"{col}_roll7"] = obs_own[col].rolling(7, min_periods=4).mean()
    if "own_pm25_daily" in obs_own.columns:
        X["own_pm25_pm10_ratio"] = obs_own["own_pm25_daily"] / (pm + 5.0)

    opm = obs_oth["oth_pm10_daily"]
    X["oth_pm10_d0"] = opm
    X["oth_pm10_last6h"] = obs_oth["oth_pm10_last6h"]
    X["oth_pm10_roll7"] = opm.rolling(7, min_periods=4).mean()
    X["oth_pm10_roll14"] = opm.rolling(14, min_periods=7).mean()
    X["own_minus_oth_d0"] = pm - opm
    X["own_minus_oth_roll14"] = X["pm10_roll14_mean"] - X["oth_pm10_roll14"]
    if "oth_no2_daily" in obs_oth.columns:
        X["oth_no2_d0"] = obs_oth["oth_no2_daily"]
    if "oth_pm25_daily" in obs_oth.columns:
        X["oth_pm25_d0"] = obs_oth["oth_pm25_daily"]
        X["oth_pm25_last6h"] = obs_oth["oth_pm25_last6h"]

    # 2. Target-day calendar features
    target_dates = idx + pd.Timedelta(days=horizon)
    doy = target_dates.dayofyear
    dow = target_dates.dayofweek
    X["doy_sin"] = np.sin(2 * np.pi * doy / 365.25)
    X["doy_cos"] = np.cos(2 * np.pi * doy / 365.25)
    X["doy_sin2"] = np.sin(4 * np.pi * doy / 365.25)
    X["doy_cos2"] = np.cos(4 * np.pi * doy / 365.25)
    X["dow"] = dow
    X["is_weekend"] = (dow >= 5).astype(float)

    # 3. Weather features by mode
    if mode == "no_fut_weather":
        for c in w_d0_blh.columns:
            X[f"w_d0_{c}"] = w_d0_blh[c]
        X["w_d0_pres_chg1d"] = w_d0_blh["pres_mean"] - w_d0_blh["pres_mean"].shift(1)
        X["w_d0_precip_2d"] = w_d0_blh["precip_sum"] + w_d0_blh["precip_sum"].shift(1)

    elif mode in ("prev_runs_pure", "prev_runs_fullhist"):
        use_fallback = mode == "prev_runs_fullhist"

        def get_step_weather(step: int) -> pd.DataFrame:
            ws = w_pr[step].shift(-step)
            if use_fallback and step > 0:
                test_rows = (target_dates >= TEST_START) & (target_dates <= TEST_END)
                assert ws.loc[test_rows].isna().sum().sum() == 0, f"PrevRuns NaN in test for step={step}!"
                ws = ws.combine_first(w_pr[0].shift(-step))
            return ws

        w_tgt = get_step_weather(horizon)
        w_prev = get_step_weather(horizon - 1)
        w_d0 = w_pr[0]

        for c in w_tgt.columns:
            X[f"wt_{c}"] = w_tgt[c]
        for c in ["temp_mean", "pres_mean", "wind_mean", "precip_sum", "rh_mean"]:
            X[f"wd0_{c}"] = w_d0[c]
        X["wd0_blh_mean"] = w_d0_blh["blh_mean"]
        X["wd0_vent_mean"] = w_d0_blh["vent_mean"]

        X["wt_pres_chg_1d"] = w_tgt["pres_mean"] - w_prev["pres_mean"]
        X["wt_pres_chg_from_d0"] = w_tgt["pres_mean"] - w_d0["pres_mean"]
        X["wt_temp_chg_1d"] = w_tgt["temp_mean"] - w_prev["temp_mean"]
        X["wt_temp_chg_from_d0"] = w_tgt["temp_mean"] - w_d0["temp_mean"]
        X["wt_wind_chg_from_d0"] = w_tgt["wind_mean"] - w_d0["wind_mean"]
        X["wt_precip_prev1d"] = w_prev["precip_sum"]
        X["wt_precip_2d_sum"] = w_tgt["precip_sum"] + w_prev["precip_sum"]
        X["wt_wind_2d_mean"] = 0.5 * (w_tgt["wind_mean"] + w_prev["wind_mean"])
        X["wt_pres_2d_mean"] = 0.5 * (w_tgt["pres_mean"] + w_prev["pres_mean"])
        X["wt_path_precip_sum"] = sum(get_step_weather(s)["precip_sum"] for s in range(1, horizon + 1))
        X["wt_path_wind_mean"] = sum(get_step_weather(s)["wind_mean"] for s in range(1, horizon + 1)) / horizon

        # Programmatic off-by-1 and zero-leakage assertions
        chk_d = pd.Timestamp("2025-12-10")
        if chk_d in X.index:
            chk_tgt = chk_d + pd.Timedelta(days=horizon)
            assert np.isclose(X.loc[chk_d, "wt_temp_mean"], w_pr[horizon].loc[chk_tgt, "temp_mean"]), "OFF-BY-1 wt_temp_mean"
            assert np.isclose(X.loc[chk_d, "wt_pres_mean"], w_pr[horizon].loc[chk_tgt, "pres_mean"]), "OFF-BY-1 wt_pres_mean"
            chk_prev = chk_d + pd.Timedelta(days=horizon - 1)
            assert np.isclose(
                X.loc[chk_d, "wt_precip_prev1d"], w_pr[horizon - 1].loc[chk_prev, "precip_sum"]
            ), "OFF-BY-1 wt_precip_prev1d"
        assert not any(
            "cams" in c or c.startswith("wt_blh") or c.startswith("wt_vent") for c in X.columns
        ), "CAMS or future BLH leaked into prev_runs dataset!"

    elif mode == "day0_hf_9var":
        w_d = w_pr[0]
        w_tgt = w_d.shift(-horizon)
        w_prev = w_d.shift(-(horizon - 1))
        for c in w_tgt.columns:
            X[f"wt_{c}"] = w_tgt[c]
        for c in ["temp_mean", "pres_mean", "wind_mean", "precip_sum", "rh_mean"]:
            X[f"wd0_{c}"] = w_d[c]
        X["wd0_blh_mean"] = w_d0_blh["blh_mean"]
        X["wd0_vent_mean"] = w_d0_blh["vent_mean"]
        X["wt_pres_chg_1d"] = w_tgt["pres_mean"] - w_prev["pres_mean"]
        X["wt_pres_chg_from_d0"] = w_tgt["pres_mean"] - w_d["pres_mean"]
        X["wt_temp_chg_1d"] = w_tgt["temp_mean"] - w_prev["temp_mean"]
        X["wt_temp_chg_from_d0"] = w_tgt["temp_mean"] - w_d["temp_mean"]
        X["wt_wind_chg_from_d0"] = w_tgt["wind_mean"] - w_d["wind_mean"]
        X["wt_precip_prev1d"] = w_prev["precip_sum"]
        X["wt_precip_2d_sum"] = w_tgt["precip_sum"] + w_prev["precip_sum"]
        X["wt_wind_2d_mean"] = 0.5 * (w_tgt["wind_mean"] + w_prev["wind_mean"])
        X["wt_pres_2d_mean"] = 0.5 * (w_tgt["pres_mean"] + w_prev["pres_mean"])
        X["wt_path_precip_sum"] = sum(w_d["precip_sum"].shift(-s) for s in range(1, horizon + 1))
        X["wt_path_wind_mean"] = sum(w_d["wind_mean"].shift(-s) for s in range(1, horizon + 1)) / horizon

    elif mode == "day0_hf_blh_cams":
        w_d = w_d0_blh
        w_tgt = w_d.shift(-horizon)
        w_prev = w_d.shift(-(horizon - 1))
        for c in w_tgt.columns:
            X[f"wt_{c}"] = w_tgt[c]
        for c in ["temp_mean", "pres_mean", "wind_mean", "precip_sum", "rh_mean", "blh_mean", "vent_mean"]:
            X[f"wd0_{c}"] = w_d[c]
        X["wt_pres_chg_1d"] = w_tgt["pres_mean"] - w_prev["pres_mean"]
        X["wt_pres_chg_from_d0"] = w_tgt["pres_mean"] - w_d["pres_mean"]
        X["wt_temp_chg_1d"] = w_tgt["temp_mean"] - w_prev["temp_mean"]
        X["wt_temp_chg_from_d0"] = w_tgt["temp_mean"] - w_d["temp_mean"]
        X["wt_wind_chg_from_d0"] = w_tgt["wind_mean"] - w_d["wind_mean"]
        X["wt_precip_prev1d"] = w_prev["precip_sum"]
        X["wt_precip_2d_sum"] = w_tgt["precip_sum"] + w_prev["precip_sum"]
        X["wt_wind_2d_mean"] = 0.5 * (w_tgt["wind_mean"] + w_prev["wind_mean"])
        X["wt_pres_2d_mean"] = 0.5 * (w_tgt["pres_mean"] + w_prev["pres_mean"])
        X["wt_stag_2d_mean"] = 0.5 * (w_tgt["stag_mean"] + w_prev["stag_mean"])
        X["wt_vent_chg_from_d0"] = w_tgt["vent_mean"] - w_d["vent_mean"]
        X["wt_path_precip_sum"] = sum(w_d["precip_sum"].shift(-s) for s in range(1, horizon + 1))
        X["wt_path_wind_mean"] = sum(w_d["wind_mean"].shift(-s) for s in range(1, horizon + 1)) / horizon

        c_tgt = cams_d.shift(-horizon)
        c_prev = cams_d.shift(-(horizon - 1))
        for c in cams_d.columns:
            X[f"ct_{c}"] = c_tgt[c]
        X["ct_cams_pm10_d0"] = cams_d["cams_pm10_mean"]
        X["ct_cams_pm10_chg_from_d0"] = c_tgt["cams_pm10_mean"] - cams_d["cams_pm10_mean"]
        X["ct_cams_pm10_chg_1d"] = c_tgt["cams_pm10_mean"] - c_prev["cams_pm10_mean"]
        X["ct_cams_pm10_ratio_d0"] = c_tgt["cams_pm10_mean"] / (cams_d["cams_pm10_mean"] + 1.0)
        for win, mp in [(7, 4), (14, 7), (30, 14)]:
            pm_r = pm.rolling(win, min_periods=mp).mean()
            cm_r = cams_d["cams_pm10_mean"].where(pm.notna()).rolling(win, min_periods=mp).mean()
            ratio = (pm_r / (cm_r + 1.0)).clip(0.5, 12.0)
            X[f"causal_cams_ratio_{win}d"] = ratio
            X[f"cams_scaled_{win}d"] = c_tgt["cams_pm10_mean"] * ratio
    else:
        raise ValueError(f"Unknown feature mode: {mode}")

    meta = pd.DataFrame(index=idx)
    meta["issue_date"] = idx
    meta["target_date"] = target_dates
    meta["y_true"] = pm.shift(-horizon)
    meta["y_pers"] = pm
    meta["y_roll7"] = pm.rolling(7, min_periods=4).mean()
    meta["y_cams_raw"] = cams_d["cams_pm10_mean"].shift(-horizon)
    pm_r14 = pm.rolling(14, min_periods=7).mean()
    cm_r14 = cams_d["cams_pm10_mean"].where(pm.notna()).rolling(14, min_periods=7).mean()
    meta["y_cams_bc14"] = meta["y_cams_raw"] * (pm_r14 / (cm_r14 + 1.0)).clip(0.5, 12.0)
    return X, meta


def make_hourly_dataset(
    df_cut: pd.DataFrame,
    pr_cut: pd.DataFrame,
    station_name: str,
    horizon_h: int,
    target_mode: str,
    mode: str,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Build hourly / 24h-rolling feature matrix and metadata."""
    other_name = [s for s in STATIONS if s != station_name][0]
    h_own = df_cut[df_cut["station_name"] == station_name].set_index("time").sort_index()
    h_oth = df_cut[df_cut["station_name"] == other_name].set_index("time").sort_index()
    idx = h_own.index

    pm = h_own["PM10"]
    opm = h_oth["PM10"]
    roll24_pm = pm.rolling(24, min_periods=MIN_VALID_HOURS).mean()
    roll24_opm = opm.rolling(24, min_periods=MIN_VALID_HOURS).mean()
    roll7d_pm = pm.rolling(168, min_periods=100).mean()

    X = pd.DataFrame(index=idx)
    X["pm_t0"] = pm
    for lag in [1, 2, 3, 6, 12, 24, 48, 72, 168]:
        X[f"pm_lag{lag}"] = pm.shift(lag)
    X["pm_roll6"] = pm.rolling(6, min_periods=4).mean()
    X["pm_roll12"] = pm.rolling(12, min_periods=8).mean()
    X["pm_roll24"] = roll24_pm
    X["pm_roll24_max"] = pm.rolling(24, min_periods=MIN_VALID_HOURS).max()
    X["pm_roll24_std"] = pm.rolling(24, min_periods=MIN_VALID_HOURS).std()
    X["pm_roll72"] = pm.rolling(72, min_periods=48).mean()
    X["pm_roll168"] = roll7d_pm
    X["pm_roll336"] = pm.rolling(336, min_periods=200).mean()
    X["pm_roll720"] = pm.rolling(720, min_periods=400).mean()
    X["pm_same_hr_7d"] = pd.concat([pm.shift(24 * k) for k in range(7)], axis=1).mean(axis=1)
    X["pm_diff_24h"] = pm - pm.shift(24)
    X["pm_roll24_diff"] = roll24_pm - roll24_pm.shift(24)
    X["pm_rel_roll168"] = roll24_pm / (roll7d_pm + 5.0)

    for col in ["NO2", "SO2", "PM25", "O3"]:
        if col in h_own.columns and h_own[col].notna().sum() > 5000:
            X[f"own_{col}_t0"] = h_own[col]
            X[f"own_{col}_r24"] = h_own[col].rolling(24, min_periods=MIN_VALID_HOURS).mean()

    X["oth_pm_t0"] = opm
    X["oth_pm_r6"] = opm.rolling(6, min_periods=4).mean()
    X["oth_pm_r24"] = roll24_opm
    X["oth_pm_r168"] = opm.rolling(168, min_periods=100).mean()
    X["own_minus_oth_r24"] = roll24_pm - roll24_opm

    target_t = idx + pd.Timedelta(hours=horizon_h)
    hr = target_t.hour
    doy = target_t.dayofyear
    dow = target_t.dayofweek
    X["hr_sin"] = np.sin(2 * np.pi * hr / 24.0)
    X["hr_cos"] = np.cos(2 * np.pi * hr / 24.0)
    X["hr_sin2"] = np.sin(4 * np.pi * hr / 24.0)
    X["hr_cos2"] = np.cos(4 * np.pi * hr / 24.0)
    X["doy_sin"] = np.sin(2 * np.pi * doy / 365.25)
    X["doy_cos"] = np.cos(2 * np.pi * doy / 365.25)
    X["dow"] = dow
    X["is_weekend"] = (dow >= 5).astype(float)

    def _build_hourly_wblock(pr_src: pd.DataFrame, suf: str, with_blh: bool) -> pd.DataFrame:
        ws_ms = pr_src[f"wind_speed_10m{suf}"] / 3.6
        wd_rad = np.deg2rad(pr_src[f"wind_direction_10m{suf}"])
        temp = pr_src[f"temperature_2m{suf}"]
        rh = pr_src[f"relative_humidity_2m{suf}"]
        pres = pr_src[f"surface_pressure{suf}"]
        prec = pr_src[f"precipitation{suf}"]
        cloud = pr_src[f"cloud_cover{suf}"]
        rad = pr_src[f"shortwave_radiation{suf}"]
        u = -ws_ms * np.sin(wd_rad)
        v = -ws_ms * np.cos(wd_rad)
        wf = pd.DataFrame(
            {
                "temp": temp,
                "temp_r24": temp.rolling(24, min_periods=MIN_VALID_HOURS).mean(),
                "temp_r24_range": (
                    temp.rolling(24, min_periods=MIN_VALID_HOURS).max()
                    - temp.rolling(24, min_periods=MIN_VALID_HOURS).min()
                ),
                "rh": rh,
                "rh_r24": rh.rolling(24, min_periods=MIN_VALID_HOURS).mean(),
                "pres": pres,
                "pres_r24": pres.rolling(24, min_periods=MIN_VALID_HOURS).mean(),
                "pres_chg24": pres - pres.shift(24),
                "ws_ms": ws_ms,
                "ws_r6": ws_ms.rolling(6, min_periods=4).mean(),
                "ws_r24": ws_ms.rolling(24, min_periods=MIN_VALID_HOURS).mean(),
                "u_r24": u.rolling(24, min_periods=MIN_VALID_HOURS).mean(),
                "v_r24": v.rolling(24, min_periods=MIN_VALID_HOURS).mean(),
                "prec": prec,
                "prec_r24": prec.rolling(24, min_periods=MIN_VALID_HOURS).sum(),
                "prec_r48": prec.rolling(48, min_periods=36).sum(),
                "cloud": cloud,
                "cloud_r24": cloud.rolling(24, min_periods=MIN_VALID_HOURS).mean(),
                "rad": rad,
                "rad_r24": rad.rolling(24, min_periods=MIN_VALID_HOURS).mean(),
            },
            index=pr_src.index,
        )
        if with_blh and suf == "":
            blh = pr_src["boundary_layer_height"]
            vent = ws_ms * blh
            stag = 1.0 / (0.0015 + np.maximum(ws_ms, 0.5) * np.maximum(blh, 15.0) / 5000.0)
            wf["blh"] = blh
            wf["blh_r24"] = blh.rolling(24, min_periods=MIN_VALID_HOURS).mean()
            wf["blh_r24_min"] = blh.rolling(24, min_periods=MIN_VALID_HOURS).min()
            wf["vent"] = vent
            wf["vent_r24"] = vent.rolling(24, min_periods=MIN_VALID_HOURS).mean()
            wf["stag_r24"] = stag.rolling(24, min_periods=MIN_VALID_HOURS).mean()
        return wf

    w0 = _build_hourly_wblock(pr_cut, "", with_blh=False)
    if mode == "no_fut_weather":
        for c in w0.columns:
            X[f"w0_{c}"] = w0[c]
    elif mode == "prev_runs_fullhist":
        k_day = horizon_h // 24
        w_pr_k = _build_hourly_wblock(pr_cut, f"_previous_day{k_day}", with_blh=False)
        w_tgt = w_pr_k.shift(-horizon_h)
        test_rows = (target_t >= f"{TEST_START} 00:00:00") & (target_t <= CUTOFF_STR)
        assert w_tgt.loc[test_rows].isna().sum().sum() == 0, f"Hourly PrevRuns NaN in test for t+{horizon_h}h!"
        w_tgt = w_tgt.combine_first(w0.shift(-horizon_h))
        for c in w_tgt.columns:
            X[f"wt_{c}"] = w_tgt[c]
        X["w0_pres_r24"] = w0["pres_r24"]
        X["w0_ws_r24"] = w0["ws_r24"]
        X["wt_pres_chg_from_t0"] = w_tgt["pres_r24"] - w0["pres_r24"]
        chk_t = pd.Timestamp("2025-12-10 12:00:00")
        if chk_t in X.index:
            chk_tgt = chk_t + pd.Timedelta(hours=horizon_h)
            assert np.isclose(
                X.loc[chk_t, "wt_temp"], pr_cut.loc[chk_tgt, f"temperature_2m_previous_day{k_day}"]
            ), "HOURLY OFF-BY-1!"
    elif mode == "day0_hf_blh_cams":
        w_blh = _build_hourly_wblock(pr_cut, "", with_blh=True)
        w_tgt = w_blh.shift(-horizon_h)
        for c in w_tgt.columns:
            X[f"wt_{c}"] = w_tgt[c]
        X["w0_pres_r24"] = w_blh["pres_r24"]
        X["w0_ws_r24"] = w_blh["ws_r24"]
        X["wt_pres_chg_from_t0"] = w_tgt["pres_r24"] - w_blh["pres_r24"]

        cams_pm = h_own["cams_pm10"]
        cams_r24 = cams_pm.rolling(24, min_periods=MIN_VALID_HOURS).mean()
        X["ct_cams_pm10"] = cams_pm.shift(-horizon_h)
        X["ct_cams_r24"] = cams_r24.shift(-horizon_h)
        X["ct_cams_pm25_r24"] = h_own["cams_pm2_5"].rolling(24, min_periods=MIN_VALID_HOURS).mean().shift(-horizon_h)
        X["ct_cams_no2_r24"] = (
            h_own["cams_nitrogen_dioxide"].rolling(24, min_periods=MIN_VALID_HOURS).mean().shift(-horizon_h)
        )
        pm_r336 = pm.rolling(336, min_periods=200).mean()
        cm_r336 = cams_pm.where(pm.notna()).rolling(336, min_periods=200).mean()
        ratio336 = (pm_r336 / (cm_r336 + 1.0)).clip(0.5, 12.0)
        X["causal_cams_ratio_14d"] = ratio336
        X["cams_scaled_hr"] = X["ct_cams_pm10"] * ratio336
        X["cams_scaled_r24"] = X["ct_cams_r24"] * ratio336
    else:
        raise ValueError(f"Unknown hourly feature mode: {mode}")

    cams_pm = h_own["cams_pm10"]
    cams_r24 = cams_pm.rolling(24, min_periods=MIN_VALID_HOURS).mean()
    meta = pd.DataFrame(index=idx)
    meta["issue_time"] = idx
    meta["target_time"] = target_t
    if target_mode == "roll24":
        meta["y_true"] = roll24_pm.shift(-horizon_h)
        meta["y_pers"] = roll24_pm
        meta["y_roll7"] = roll7d_pm
        meta["y_cams_raw"] = cams_r24.shift(-horizon_h)
    else:
        meta["y_true"] = pm.shift(-horizon_h)
        meta["y_pers"] = pm
        meta["y_roll7"] = roll7d_pm
        meta["y_cams_raw"] = cams_pm.shift(-horizon_h)
    return X, meta

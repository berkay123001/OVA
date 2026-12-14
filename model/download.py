"""Data downloaders and hourly alignment builder for the Erzincan PM10 pipeline.

Sources (keyless, free):
  1. sim.csb.gov.tr (CSIDB Continuous Air Quality Monitoring Center)
  2. Open-Meteo Archive (ERA5), Historical Forecast, Previous Runs, and CAMS Air Quality
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import pandas as pd
import requests

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from model.config import (
    DATA_DIR,
    DEFAULT_END_DATE,
    DEFAULT_START_DATE,
    OPEN_METEO_LAT,
    OPEN_METEO_LON,
    PREV_RUNS_BASE_VARS,
    SIM_PARAMS,
    STATION_ID_TO_NAME,
    TIMEZONE,
    ensure_dirs,
)

SIM_PAGE_URL = "https://sim.csb.gov.tr/STN/STN_Report/StationDataDownloadNew"
SIM_DATA_URL = "https://sim.csb.gov.tr/STN/STN_Report/StationDataDownloadNewData"
ERA5_URL = "https://archive-api.open-meteo.com/v1/archive"
HIST_FORECAST_URL = "https://historical-forecast-api.open-meteo.com/v1/forecast"
PREV_RUNS_URL = "https://previous-runs-api.open-meteo.com/v1/forecast"
CAMS_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"

USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "Chrome/120.0.0.0 Safari/537.36"
)


def build_date_chunks(start_date: str, end_date: str, months_per_chunk: int) -> list[tuple[date, date]]:
    """Split [start_date, end_date] into contiguous calendar-month chunks."""
    start = date.fromisoformat(start_date)
    end = date.fromisoformat(end_date)
    if start > end:
        raise ValueError(f"start_date ({start_date}) > end_date ({end_date})")

    chunks: list[tuple[date, date]] = []
    cur = start
    while cur <= end:
        total_m = cur.month - 1 + months_per_chunk
        next_y = cur.year + total_m // 12
        next_m = total_m % 12 + 1
        chunk_end = date(next_y, next_m, 1) - timedelta(days=1)
        if chunk_end > end:
            chunk_end = end
        chunks.append((cur, chunk_end))
        cur = chunk_end + timedelta(days=1)
    return chunks


def _create_sim_session(timeout: int = 30) -> tuple[requests.Session, str]:
    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT})
    resp = session.get(SIM_PAGE_URL, timeout=timeout)
    resp.raise_for_status()
    match = re.search(r'name="__RequestVerificationToken"[^>]*value="([^"]+)"', resp.text)
    if not match:
        match = re.search(r'value="([^"]+)"[^>]*name="__RequestVerificationToken"', resp.text)
    if not match:
        raise RuntimeError("Could not extract __RequestVerificationToken from sim.csb.gov.tr")
    return session, match.group(1)


def download_sim_hourly(
    start_date: str = DEFAULT_START_DATE,
    end_date: str = DEFAULT_END_DATE,
    data_dir: Path = DATA_DIR,
    save_filename: str = "sim_erzincan_hourly.parquet",
) -> pd.DataFrame:
    """Download hourly station observations from sim.csb.gov.tr in 6-month chunks."""
    ensure_dirs(data_dir=data_dir)
    print(f"=== Downloading sim.csb.gov.tr ({start_date} .. {end_date}) ===", flush=True)
    session, token = _create_sim_session()

    all_rows: list[dict] = []
    stations_meta = None
    monitors_meta = None

    for c_start, c_end in build_date_chunks(start_date, end_date, months_per_chunk=6):
        start_str = f"{c_start.strftime('%d.%m.%Y')} 00:00"
        end_str = f"{c_end.strftime('%d.%m.%Y')} 23:59"
        t0 = time.time()
        payload = [
            ("__RequestVerificationToken", token),
            ("StationType", "1"),
            ("DataPeriods", "8"),
            ("StartDateTime", start_str),
            ("EndDateTime", end_str),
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
            timeout=90,
        )
        resp.raise_for_status()
        body = resp.json()
        if not body.get("Result"):
            raise RuntimeError(f"SIM chunk {start_str}..{end_str} failed: {body.get('FeedBack')}")
        obj = body["Object"]
        rows = obj.get("Data", [])
        if stations_meta is None and obj.get("Stations"):
            stations_meta = obj["Stations"]
        if monitors_meta is None and obj.get("Monitors"):
            monitors_meta = obj["Monitors"]
        all_rows.extend(rows)
        print(f"  SIM {start_str} .. {end_str}: {len(rows):5d} rows ({time.time() - t0:.2f}s)", flush=True)

    if stations_meta is not None or monitors_meta is not None:
        meta_path = data_dir / "stations_metadata.json"
        with open(meta_path, "w", encoding="utf-8") as f:
            json.dump({"stations": stations_meta, "monitors": monitors_meta}, f, ensure_ascii=False, indent=2)

    df = pd.DataFrame(all_rows)
    if df.empty:
        raise RuntimeError(f"No SIM rows returned for {start_date} .. {end_date}")

    df = df.rename(columns={"ReadTime": "time", "Stationid": "station_id"})
    df["time"] = pd.to_datetime(df["time"])
    df["station_name"] = df["station_id"].map(STATION_ID_TO_NAME)
    before = len(df)
    df = (
        df.drop_duplicates(subset=["station_id", "time"])
        .sort_values(["station_id", "time"])
        .reset_index(drop=True)
    )
    for col in SIM_PARAMS:
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce")

    cols = ["time", "station_id", "station_name"] + [c for c in SIM_PARAMS if c in df.columns]
    df = df[cols]
    out_pq = data_dir / save_filename
    df.to_parquet(out_pq, index=False)
    print(
        f"Saved SIM: {out_pq.name} | {before:,} -> {len(df):,} rows | "
        f"{df['time'].min()} .. {df['time'].max()}",
        flush=True,
    )
    return df


def download_open_meteo_archive(
    start_date: str = DEFAULT_START_DATE,
    end_date: str = DEFAULT_END_DATE,
    data_dir: Path = DATA_DIR,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Download Open-Meteo ERA5, Historical Forecast, and CAMS Air Quality hourly tables."""
    ensure_dirs(data_dir=data_dir)
    print(f"\n=== Downloading Open-Meteo ERA5 / HistForecast / CAMS ({start_date} .. {end_date}) ===", flush=True)

    # 1. ERA5 reanalysis (retry -5 days if latest dates have ERA5 archive lag)
    era_vars = (
        "temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,rain,snowfall,"
        "surface_pressure,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,shortwave_radiation"
    )
    era_params = {
        "latitude": OPEN_METEO_LAT,
        "longitude": OPEN_METEO_LON,
        "start_date": start_date,
        "end_date": end_date,
        "hourly": era_vars,
        "timezone": TIMEZONE,
    }
    t0 = time.time()
    r_era = requests.get(ERA5_URL, params=era_params, timeout=90)
    if r_era.status_code != 200:
        fallback_end = (date.fromisoformat(end_date) - timedelta(days=5)).isoformat()
        era_params["end_date"] = fallback_end
        r_era = requests.get(ERA5_URL, params=era_params, timeout=90)
    r_era.raise_for_status()
    era_df = pd.DataFrame(r_era.json()["hourly"])
    era_df["time"] = pd.to_datetime(era_df["time"])
    era_pq = data_dir / "open_meteo_era5_hourly_2023_2026.parquet"
    era_df.to_parquet(era_pq, index=False)
    print(f"Saved ERA5: {era_pq.name} | {len(era_df):,} rows ({time.time() - t0:.2f}s)", flush=True)

    # 2. Historical Forecast (operational Day-0 archive including BLH)
    hf_vars = (
        "temperature_2m,relative_humidity_2m,dew_point_2m,precipitation,surface_pressure,"
        "cloud_cover,wind_speed_10m,wind_direction_10m,boundary_layer_height,shortwave_radiation"
    )
    hf_params = {
        "latitude": OPEN_METEO_LAT,
        "longitude": OPEN_METEO_LON,
        "start_date": start_date,
        "end_date": end_date,
        "hourly": hf_vars,
        "timezone": TIMEZONE,
    }
    t0 = time.time()
    r_hf = requests.get(HIST_FORECAST_URL, params=hf_params, timeout=90)
    r_hf.raise_for_status()
    hf_df = pd.DataFrame(r_hf.json()["hourly"])
    hf_df["time"] = pd.to_datetime(hf_df["time"])
    hf_pq = data_dir / "open_meteo_hist_forecast_hourly.parquet"
    hf_df.to_parquet(hf_pq, index=False)
    print(f"Saved HistForecast: {hf_pq.name} | {len(hf_df):,} rows ({time.time() - t0:.2f}s)", flush=True)

    # 3. CAMS Air Quality (reference baseline & upper-bound comparison only)
    cams_vars = "pm10,pm2_5,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone,european_aqi"
    cams_params = {
        "latitude": OPEN_METEO_LAT,
        "longitude": OPEN_METEO_LON,
        "start_date": start_date,
        "end_date": end_date,
        "hourly": cams_vars,
        "timezone": TIMEZONE,
    }
    t0 = time.time()
    r_cams = requests.get(CAMS_URL, params=cams_params, timeout=90)
    if r_cams.status_code != 200 and start_date < "2024-01-01":
        cams_params["start_date"] = "2024-01-01"
        r_cams = requests.get(CAMS_URL, params=cams_params, timeout=90)
    r_cams.raise_for_status()
    cams_df = pd.DataFrame(r_cams.json()["hourly"])
    cams_df["time"] = pd.to_datetime(cams_df["time"])
    cams_pq = data_dir / "open_meteo_cams_hourly.parquet"
    cams_df.to_parquet(cams_pq, index=False)
    print(f"Saved CAMS: {cams_pq.name} | {len(cams_df):,} rows ({time.time() - t0:.2f}s)", flush=True)

    return era_df, hf_df, cams_df


def _fetch_prev_runs_chunk(sd: str, ed: str, all_vars: list[str], retries: int = 3) -> tuple[pd.DataFrame, float]:
    params = {
        "latitude": OPEN_METEO_LAT,
        "longitude": OPEN_METEO_LON,
        "start_date": sd,
        "end_date": ed,
        "hourly": ",".join(all_vars),
        "timezone": TIMEZONE,
    }
    for attempt in range(1, retries + 1):
        t0 = time.time()
        try:
            resp = requests.get(PREV_RUNS_URL, params=params, timeout=45)
            elapsed = time.time() - t0
            if resp.status_code == 200:
                df = pd.DataFrame(resp.json()["hourly"])
                df["time"] = pd.to_datetime(df["time"])
                return df, elapsed
            wait = 3 * attempt if resp.status_code == 429 else 2 * attempt
            print(f"  PrevRuns [{sd}..{ed}] HTTP {resp.status_code} (attempt {attempt}), retry in {wait}s", flush=True)
            time.sleep(wait)
        except Exception as exc:
            wait = 2 * attempt
            print(f"  PrevRuns [{sd}..{ed}] error (attempt {attempt}): {exc}", flush=True)
            time.sleep(wait)
    raise RuntimeError(f"Failed Previous-Runs chunk {sd}..{ed}")


def download_open_meteo_previous_runs(
    start_date: str = DEFAULT_START_DATE,
    end_date: str = DEFAULT_END_DATE,
    data_dir: Path = DATA_DIR,
) -> pd.DataFrame:
    """Download real Open-Meteo Previous-Runs NWP archive (day0, day1, day2, day3, day4)."""
    ensure_dirs(data_dir=data_dir)
    print(f"\n=== Downloading Open-Meteo Previous Runs ({start_date} .. {end_date}) ===", flush=True)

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
    for c_start, c_end in build_date_chunks(start_date, end_date, months_per_chunk=3):
        sd, ed = c_start.isoformat(), c_end.isoformat()
        df_c, elapsed = _fetch_prev_runs_chunk(sd, ed, all_vars)
        d1_pct = 100.0 * df_c["temperature_2m_previous_day1"].notna().mean()
        d4_pct = 100.0 * df_c["wind_speed_10m_previous_day4"].notna().mean()
        print(
            f"  PrevRuns {sd} .. {ed}: {len(df_c):4d} rows ({elapsed:4.2f}s) | "
            f"temp_d1={d1_pct:5.1f}%, wind_d4={d4_pct:5.1f}%",
            flush=True,
        )
        frames.append(df_c)
        time.sleep(0.25)

    df = pd.concat(frames, ignore_index=True)
    df = df.drop_duplicates(subset=["time"]).sort_values("time").reset_index(drop=True)
    for col in all_vars:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    out_pq = data_dir / "open_meteo_previous_runs_hourly.parquet"
    df.to_parquet(out_pq, index=False)
    print(
        f"Saved PrevRuns: {out_pq.name} | {len(df):,} rows, {len(df.columns)} cols | "
        f"{df['time'].min()} .. {df['time'].max()}",
        flush=True,
    )
    return df


def build_aligned_hourly_table(data_dir: Path = DATA_DIR) -> pd.DataFrame:
    """Build complete hourly master table without any target imputation."""
    sim = pd.read_parquet(data_dir / "sim_erzincan_hourly.parquet")
    era = pd.read_parquet(data_dir / "open_meteo_era5_hourly_2023_2026.parquet")
    hf = pd.read_parquet(data_dir / "open_meteo_hist_forecast_hourly.parquet")
    cams = pd.read_parquet(data_dir / "open_meteo_cams_hourly.parquet")

    grid_start = pd.Timestamp(sim["time"].min()).floor("D")
    grid_end = pd.Timestamp(sim["time"].max()).floor("D") + pd.Timedelta(hours=23)
    full_hours = pd.date_range(grid_start, grid_end, freq="h")

    era_p = era.rename(columns={c: f"era5_{c}" for c in era.columns if c != "time"})
    hf_p = hf.rename(columns={c: f"hf_{c}" for c in hf.columns if c != "time"})
    cams_p = cams.rename(columns={c: f"cams_{c}" for c in cams.columns if c != "time"})

    st_frames: list[pd.DataFrame] = []
    for sid, sname in STATION_ID_TO_NAME.items():
        sub = sim[sim["station_id"] == sid].set_index("time").reindex(full_hours)
        sub.index.name = "time"
        sub = sub.reset_index()
        sub["station_id"] = sid
        sub["station_name"] = sname
        st_frames.append(sub)
    sim_grid = pd.concat(st_frames, ignore_index=True)

    aligned = (
        sim_grid.merge(era_p, on="time", how="left")
        .merge(hf_p, on="time", how="left")
        .merge(cams_p, on="time", how="left")
    )
    out_pq = data_dir / "erzincan_aq_aligned_hourly.parquet"
    aligned.to_parquet(out_pq, index=False)
    print(
        f"Saved aligned master table: {out_pq.name} | {len(aligned):,} rows, {len(aligned.columns)} cols | "
        f"{grid_start} .. {grid_end}",
        flush=True,
    )
    return aligned


def download_all(
    start_date: str = DEFAULT_START_DATE,
    end_date: str = DEFAULT_END_DATE,
    data_dir: Path = DATA_DIR,
) -> Path:
    """Run all keyless downloads and build the aligned hourly master table."""
    ensure_dirs(data_dir=data_dir)
    with ThreadPoolExecutor(max_workers=2) as pool:
        f_sim = pool.submit(download_sim_hourly, start_date, end_date, data_dir)
        f_om = pool.submit(download_open_meteo_archive, start_date, end_date, data_dir)
        f_sim.result()
        f_om.result()
    download_open_meteo_previous_runs(start_date, end_date, data_dir)
    build_aligned_hourly_table(data_dir)
    return data_dir / "erzincan_aq_aligned_hourly.parquet"


def main() -> None:
    parser = argparse.ArgumentParser(description="Download Erzincan AQ & Open-Meteo datasets.")
    parser.add_argument("--start-date", default=DEFAULT_START_DATE)
    parser.add_argument("--end-date", default=DEFAULT_END_DATE)
    parser.add_argument("--align-only", action="store_true", help="Only rebuild aligned parquet from cached downloads.")
    args = parser.parse_args()

    if args.align_only:
        build_aligned_hourly_table(DATA_DIR)
    else:
        download_all(args.start_date, args.end_date, DATA_DIR)


if __name__ == "__main__":
    main()

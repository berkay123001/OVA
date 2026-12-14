"""Schema-compliant JSON exporter for web/data/ (SEMA.md v1.0.0).

Exports all 6 frontend JSON contracts:
  - guncel.json
  - tahmin.json
  - geritest.json
  - gecmis.json
  - olaylar.json
  - ozet.json (every number deterministically recomputed from geritest.json / gecmis.json)
"""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from model.config import (
    ALARM_PROB_THRESHOLD,
    ANNUAL_ALLOWED_EXCEEDANCES,
    ARTIFACTS_DIR,
    DATA_DIR,
    MIN_VALID_HOURS,
    SCHEMA_VERSION,
    STATIONS_META,
    STATION_META_BY_NAME,
    TARGET_COVERAGE,
    THRESHOLD_PM10,
    TIMEZONE,
    TZ_OFFSET,
    WEB_DATA_DIR,
)
from model.features import compute_daily_station_history

TRT = timezone(timedelta(hours=3))

ECE_BINS: list[tuple[float, float]] = [
    (0.0, 0.2),
    (0.2, 0.4),
    (0.4, 0.6),
    (0.6, 0.8),
    (0.8, 1.000001),
]


def _now_iso() -> str:
    return datetime.now(TRT).replace(microsecond=0).isoformat()


def _ts_iso(ts: pd.Timestamp) -> str:
    return pd.Timestamp(ts).strftime(f"%Y-%m-%dT%H:%M:%S{TZ_OFFSET}")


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


def _write_json(path: Path, payload: dict, compact: bool = False) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        if compact:
            json.dump(payload, f, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        else:
            json.dump(payload, f, ensure_ascii=False, indent=2, allow_nan=False)
        f.write("\n")
    return path


def build_guncel_payload(
    sim_df: pd.DataFrame,
    veri_durumu: str = "onbellek",
    ornek_veri: bool = False,
    generated_at: str | None = None,
) -> dict:
    """Build web/data/guncel.json payload from hourly SIM observations."""
    df = sim_df.copy()
    df["time"] = pd.to_datetime(df["time"])
    gen_at = generated_at or _now_iso()

    istasyonlar = []
    for st_meta in STATIONS_META:
        st_name = st_meta["istasyon_adi"]
        sub = df[df["station_name"] == st_name].sort_values("time")
        valid_pm = sub[sub["PM10"].notna()]
        last_row = valid_pm.iloc[-1] if not valid_pm.empty else sub.iloc[-1]
        olcum_t = pd.Timestamp(last_row["time"])

        # Latest available 16:00 TRT decision instant <= latest valid station observation
        cand_16 = olcum_t.floor("D") + pd.Timedelta(hours=16)
        if cand_16 > olcum_t:
            cand_16 -= pd.Timedelta(days=1)
        win_start = cand_16 - pd.Timedelta(hours=23)  # (d-1 16:00 .. d 16:00] = 24 hourly bars
        win_sub = sub[(sub["time"] >= win_start) & (sub["time"] <= cand_16)]
        valid_hrs = int(win_sub["PM10"].notna().sum())
        yeterli = valid_hrs >= MIN_VALID_HOURS
        pm10_24 = _clean_float(win_sub["PM10"].mean(), 2) if yeterli else None
        asim_24 = None if pm10_24 is None else bool(pm10_24 > THRESHOLD_PM10)

        olcumler = {
            "PM10": _clean_float(last_row.get("PM10"), 2),
            "PM25": None if st_name == "Erzincan" else _clean_float(last_row.get("PM25"), 2),
            "NO2": _clean_float(last_row.get("NO2"), 2),
            "SO2": _clean_float(last_row.get("SO2"), 2),
            "CO": None if st_name == "Erzincan" else _clean_float(last_row.get("CO"), 2),
            "O3": None if st_name == "Erzincan - Trafik" else _clean_float(last_row.get("O3"), 2),
        }

        istasyonlar.append(
            {
                **st_meta,
                "olcum_zamani": _ts_iso(olcum_t),
                "olcumler": olcumler,
                "son_24s_1600": {
                    "karar_zamani": _ts_iso(cand_16),
                    "pencere_baslangic": _ts_iso(win_start),
                    "pencere_bitis": _ts_iso(cand_16),
                    "pm10_ortalama": pm10_24,
                    "gecerli_saat": valid_hrs,
                    "yeterli_veri": yeterli,
                    "asim_50": asim_24,
                },
            }
        )

    return {
        "sema_surumu": SCHEMA_VERSION,
        "ornek_veri": ornek_veri,
        "zaman_dilimi": TIMEZONE,
        "uretilme_zamani": gen_at,
        "veri_durumu": veri_durumu,
        "kaynak": "sim.csb.gov.tr",
        "esik_pm10_ugm3": THRESHOLD_PM10,
        "istasyonlar": istasyonlar,
    }


def build_gecmis_payload(
    sim_df: pd.DataFrame,
    ornek_veri: bool = False,
    generated_at: str | None = None,
) -> dict:
    """Build web/data/gecmis.json payload (daily series from 2023 to present)."""
    daily = compute_daily_station_history(sim_df)
    gen_at = generated_at or _now_iso()

    gunler = []
    for _, row in daily.iterrows():
        st_name = row["station_name"]
        st_meta = STATION_META_BY_NAME[st_name]
        pm10 = _clean_float(row["pm10"], 3)
        pm25 = None if st_name == "Erzincan" else _clean_float(row["pm25"], 3)
        iri = None if (pm10 is None or pm25 is None) else round(pm10 - pm25, 3)
        gunler.append(
            {
                "istasyon_id": st_meta["istasyon_id"],
                "istasyon_adi": st_name,
                "rol": st_meta["rol"],
                "tarih": pd.Timestamp(row["date"]).strftime("%Y-%m-%d"),
                "pm10": pm10,
                "pm25": pm25,
                "no2": _clean_float(row["no2"], 3),
                "so2": _clean_float(row["so2"], 3),
                "gecerli_saat": int(row["gecerli_saat"]),
                "asim_50": None if pm10 is None else bool(pm10 > THRESHOLD_PM10),
                "iri_parcacik_pm10_eksi_pm25": iri,
            }
        )

    dates = [r["tarih"] for r in gunler]
    return {
        "sema_surumu": SCHEMA_VERSION,
        "ornek_veri": ornek_veri,
        "zaman_dilimi": TIMEZONE,
        "uretilme_zamani": gen_at,
        "kaynak": "sim.csb.gov.tr",
        "esik_pm10_ugm3": THRESHOLD_PM10,
        "min_gecerli_saat": MIN_VALID_HOURS,
        "tarih_araligi": {"baslangic": min(dates), "bitis": max(dates)},
        "istasyonlar": STATIONS_META,
        "gunler": gunler,
    }


def _df_to_geritest_rows(df: pd.DataFrame, default_protocol: str) -> list[dict]:
    """Convert backtest DataFrame rows to SEMA.md geritest rows with predicate-preserving precision."""
    rows: list[dict] = []
    for _, r in df.iterrows():
        prot = str(r["protocol"]) if "protocol" in r and pd.notna(r["protocol"]) else default_protocol
        st_name = str(r["station_name"])
        st_meta = STATION_META_BY_NAME[st_name]
        # 4 decimals for ug/m3 and 5 decimals for probs preserve 100% of boundary predicates (0 flips)
        gercek = _clean_float(r["y_true"], 4)
        tahmin_v = _clean_float(r["y_pred_prevruns_oper"], 4)
        hava_yok = _clean_float(r.get("y_pred_nofut"), 4)

        alt_ham = _clean_float(r.get("y_p10_oper"), 4)
        ust_ham = _clean_float(r.get("y_p90_oper"), 4)
        alt_cal = _clean_float(r.get("y_p10_cqr"), 4) if "y_p10_cqr" in r and pd.notna(r.get("y_p10_cqr")) else alt_ham
        ust_cal = _clean_float(r.get("y_p90_cqr"), 4) if "y_p90_cqr" in r and pd.notna(r.get("y_p90_cqr")) else ust_ham

        p_ham = _clean_float(r.get("prob_gt50_oper"), 5)
        p_cal = (
            _clean_float(r.get("prob_gt50_cal"), 5)
            if "prob_gt50_cal" in r and pd.notna(r.get("prob_gt50_cal"))
            else p_ham
        )

        k24 = _clean_float(r.get("y_last24h_1600"), 4) if prot == "16:00_karar" else None
        kdun = _clean_float(r.get("y_pers_dun", r.get("y_pers")), 4)
        k7 = _clean_float(r.get("y_roll7"), 4)
        surpriz = None if (k24 is None or gercek is None) else bool((k24 <= THRESHOLD_PM10) and (gercek > THRESHOLD_PM10))

        rows.append(
            {
                "protokol": prot,
                "istasyon_id": st_meta["istasyon_id"],
                "istasyon_adi": st_name,
                "rol": st_meta["rol"],
                "karar_tarihi": pd.Timestamp(r["issue_date"]).strftime("%Y-%m-%d"),
                "hedef_tarihi": pd.Timestamp(r["target_date"]).strftime("%Y-%m-%d"),
                "ufuk_gun": int(r["horizon_days"]),
                "gercek_pm10": gercek,
                "tahmin_pm10": tahmin_v,
                "tahmin_hava_yok": hava_yok,
                "alt_sinir": alt_cal,
                "ust_sinir": ust_cal,
                "alt_sinir_ham": alt_ham,
                "ust_sinir_ham": ust_ham,
                "asim_olasiligi": p_cal,
                "asim_olasiligi_ham": p_ham,
                "alarm_verildi": bool(p_cal is not None and p_cal >= ALARM_PROB_THRESHOLD),
                "kiyas_son24s_1600": k24,
                "kiyas_dun": kdun,
                "kiyas_son7g": k7,
                "surpriz_gun": surpriz,
            }
        )
    return rows


def build_geritest_payload(
    artifacts_dir: Path = ARTIFACTS_DIR,
    ornek_veri: bool = False,
    generated_at: str | None = None,
) -> dict:
    """Build web/data/geritest.json from available 16:00 and/or midnight backtest parquets."""
    rows: list[dict] = []
    protocols_found: list[str] = []

    p_1600 = artifacts_dir / "daily_backtest_1600.parquet"
    p_mid = artifacts_dir / "daily_backtest_gece_yarisi.parquet"

    if p_1600.exists():
        rows.extend(_df_to_geritest_rows(pd.read_parquet(p_1600), "16:00_karar"))
        protocols_found.append("16:00_karar")
    if p_mid.exists():
        rows.extend(_df_to_geritest_rows(pd.read_parquet(p_mid), "gece_yarisi"))
        protocols_found.append("gece_yarisi")
    if not rows:
        raise FileNotFoundError(f"No backtest parquet found in {artifacts_dir}")

    hedef_dates = [r["hedef_tarihi"] for r in rows]
    return {
        "sema_surumu": SCHEMA_VERSION,
        "ornek_veri": ornek_veri,
        "zaman_dilimi": TIMEZONE,
        "uretilme_zamani": generated_at or _now_iso(),
        "esik_pm10_ugm3": THRESHOLD_PM10,
        "alarm_esigi_olasilik": ALARM_PROB_THRESHOLD,
        "kapsama_hedef": TARGET_COVERAGE,
        "protokoller": protocols_found,
        "test_araligi": {"baslangic": min(hedef_dates), "bitis": max(hedef_dates)},
        "istasyonlar": STATIONS_META,
        "satirlar": rows,
    }


def build_tahmin_payload_from_backtest(
    geritest_payload: dict,
    veri_durumu: str = "onbellek",
    ornek_veri: bool = False,
    generated_at: str | None = None,
) -> dict:
    """Build web/data/tahmin.json from latest complete 3-horizon issue date in backtest rows."""
    rows = geritest_payload["satirlar"]
    preferred = "16:00_karar" if "16:00_karar" in geritest_payload["protokoller"] else geritest_payload["protokoller"][0]
    sub_prot = [r for r in rows if r["protokol"] == preferred]
    erz_dates = sorted({r["karar_tarihi"] for r in sub_prot if r["istasyon_adi"] == "Erzincan" and r["ufuk_gun"] == 3})
    latest_issue = erz_dates[-1] if erz_dates else max(r["karar_tarihi"] for r in sub_prot)

    istasyonlar = []
    for st_meta in STATIONS_META:
        st_name = st_meta["istasyon_adi"]
        st_rows = [r for r in sub_prot if r["istasyon_adi"] == st_name]
        iss_rows = {r["ufuk_gun"]: r for r in st_rows if r["karar_tarihi"] == latest_issue}
        ref_row = iss_rows.get(1) or next(iter(iss_rows.values()))

        ufuklar = []
        for h in [1, 2, 3]:
            r = iss_rows.get(h)
            if r is None:
                continue
            h_all = [x for x in st_rows if x["ufuk_gun"] == h and x["alt_sinir"] is not None]
            emp_cov = (
                round(float(np.mean([x["alt_sinir"] <= x["gercek_pm10"] <= x["ust_sinir"] for x in h_all])), 4)
                if h_all
                else TARGET_COVERAGE
            )
            prob = float(r["asim_olasiligi"])
            cal_state = (
                "kalibreli"
                if (r["asim_olasiligi_ham"] is not None and r["asim_olasiligi"] != r["asim_olasiligi_ham"])
                else "ham"
            )
            ufuklar.append(
                {
                    "ufuk": f"d+{h}",
                    "ufuk_gun": h,
                    "oncelik": "birincil" if h == 1 else "ikincil",
                    "hedef_tarihi": r["hedef_tarihi"],
                    "tahmin_pm10": round(float(r["tahmin_pm10"]), 2),
                    "alt_sinir": round(float(r["alt_sinir"]), 2),
                    "ust_sinir": round(float(r["ust_sinir"]), 2),
                    "kapsama_hedef": TARGET_COVERAGE,
                    "kapsama_gercek": emp_cov,
                    "asim_olasiligi": round(prob, 4),
                    "kalibrasyon_durumu": cal_state,
                    "alarm_verildi": bool(prob >= ALARM_PROB_THRESHOLD),
                    "risk_seviyesi": _risk_level(prob),
                }
            )

        istasyonlar.append(
            {
                **st_meta,
                "referans_kiyas": {
                    "son24s_1600_pm10": _clean_float(ref_row["kiyas_son24s_1600"], 2),
                    "dun_pm10": _clean_float(ref_row["kiyas_dun"], 2),
                    "son7g_pm10": _clean_float(ref_row["kiyas_son7g"], 2),
                },
                "ufuklar": ufuklar,
            }
        )

    return {
        "sema_surumu": SCHEMA_VERSION,
        "ornek_veri": ornek_veri,
        "zaman_dilimi": TIMEZONE,
        "uretilme_zamani": generated_at or _now_iso(),
        "karar_tarihi": latest_issue,
        "karar_saati": "16:00",
        "karar_zamani": f"{latest_issue}T16:00:00{TZ_OFFSET}",
        "protokol": preferred,
        "veri_durumu": veri_durumu,
        "model_adi": "PrevRuns_FullHist_Blend_1600" if preferred == "16:00_karar" else "PrevRuns_FullHist_Blend",
        "esik_pm10_ugm3": THRESHOLD_PM10,
        "alarm_esigi_olasilik": ALARM_PROB_THRESHOLD,
        "istasyonlar": istasyonlar,
    }


def _extract_hourly_episode(aligned_df: pd.DataFrame, start_ts: str, end_ts: str) -> list[dict]:
    sub = aligned_df[(aligned_df["time"] >= start_ts) & (aligned_df["time"] <= end_ts)].copy()
    sub = sub.sort_values(["time", "station_name"])
    series: list[dict] = []
    for ts, grp in sub.groupby("time"):
        st_dict = {}
        for _, row in grp.iterrows():
            sname = row["station_name"]
            st_dict[sname] = {
                "PM10": _clean_float(row.get("PM10"), 2),
                "PM25": None if sname == "Erzincan" else _clean_float(row.get("PM25"), 2),
                "NO2": _clean_float(row.get("NO2"), 2),
                "SO2": _clean_float(row.get("SO2"), 2),
            }
        r0 = grp.iloc[0]
        series.append(
            {
                "zaman": _ts_iso(pd.Timestamp(ts)),
                "istasyonlar": st_dict,
                "meteoroloji": {
                    "temperature_2m": _clean_float(r0.get("hf_temperature_2m", r0.get("era5_temperature_2m")), 2),
                    "wind_speed_10m": _clean_float(r0.get("hf_wind_speed_10m", r0.get("era5_wind_speed_10m")), 2),
                    "wind_direction_10m": _clean_float(
                        r0.get("hf_wind_direction_10m", r0.get("era5_wind_direction_10m")), 1
                    ),
                    "surface_pressure": _clean_float(
                        r0.get("hf_surface_pressure", r0.get("era5_surface_pressure")), 2
                    ),
                    "precipitation": _clean_float(r0.get("hf_precipitation", r0.get("era5_precipitation")), 2),
                    "boundary_layer_height": _clean_float(r0.get("hf_boundary_layer_height"), 1),
                },
            }
        )
    return series


def build_olaylar_payload(
    aligned_df: pd.DataFrame,
    pr_df: pd.DataFrame,
    geritest_payload: dict,
    artifacts_dir: Path = ARTIFACTS_DIR,
    ornek_veri: bool = False,
    generated_at: str | None = None,
) -> dict:
    """Build web/data/olaylar.json with 2-9 Dec 2024 episode + real caught & missed surprise days."""
    aligned = aligned_df.copy()
    aligned["time"] = pd.to_datetime(aligned["time"])
    pr = pr_df.copy()
    pr["time"] = pd.to_datetime(pr["time"])
    pr_idx = pr.set_index("time").sort_index()

    rows = geritest_payload["satirlar"]
    preferred = "16:00_karar" if "16:00_karar" in geritest_payload["protokoller"] else geritest_payload["protokoller"][0]
    erz_d1 = [r for r in rows if r["protokol"] == preferred and r["istasyon_adi"] == "Erzincan" and r["ufuk_gun"] == 1]
    erz_d1_by_target = {r["hedef_tarihi"]: r for r in erz_d1}

    def _make_karar_snapshot(karar_tarihi: str, hedef_tarihi: str, st_name: str, row_info: dict) -> dict:
        t16 = pd.Timestamp(f"{karar_tarihi} 16:00:00")
        st_16 = aligned[(aligned["station_name"] == st_name) & (aligned["time"] == t16)]
        pm10_16 = _clean_float(st_16["PM10"].iloc[0], 2) if not st_16.empty else None
        blh_16 = _clean_float(pr_idx.loc[t16, "boundary_layer_height"], 1) if t16 in pr_idx.index else None

        tgt_pr = pr[(pr["time"] >= f"{hedef_tarihi} 00:00:00") & (pr["time"] <= f"{hedef_tarihi} 23:00:00")]
        nwp_summary = {
            "temperature_2m_ort": _clean_float(tgt_pr["temperature_2m_previous_day2"].mean(), 2)
            if not tgt_pr.empty
            else None,
            "wind_speed_10m_ort": _clean_float(tgt_pr["wind_speed_10m_previous_day2"].mean(), 2)
            if not tgt_pr.empty
            else None,
            "surface_pressure_ort": _clean_float(tgt_pr["surface_pressure_previous_day2"].mean(), 2)
            if not tgt_pr.empty
            else None,
            "precipitation_toplam": _clean_float(tgt_pr["precipitation_previous_day2"].sum(), 2)
            if not tgt_pr.empty
            else None,
            "tahmin_kaynagi": "open_meteo_previous_runs_day2",
        }
        gercek = _clean_float(row_info.get("gercek_pm10"), 2)
        alarm = bool(row_info.get("alarm_verildi"))
        asim = None if gercek is None else bool(gercek > THRESHOLD_PM10)
        return {
            "karar_tarihi": karar_tarihi,
            "karar_zamani": f"{karar_tarihi}T16:00:00{TZ_OFFSET}",
            "hedef_tarihi": hedef_tarihi,
            "istasyon_adi": st_name,
            "modelin_gordugu": {
                "son24s_1600_pm10": _clean_float(row_info.get("kiyas_son24s_1600"), 2),
                "dun_pm10": _clean_float(row_info.get("kiyas_dun"), 2),
                "son7g_pm10": _clean_float(row_info.get("kiyas_son7g"), 2),
                "saat_1600_pm10": pm10_16,
                "karar_ani_blh_m": blh_16,
                "ertesi_gun_hava_tahmini": nwp_summary,
            },
            "model_cikti": {
                "tahmin_pm10": _clean_float(row_info.get("tahmin_pm10"), 2),
                "alt_sinir": _clean_float(row_info.get("alt_sinir"), 2),
                "ust_sinir": _clean_float(row_info.get("ust_sinir"), 2),
                "asim_olasiligi": _clean_float(row_info.get("asim_olasiligi"), 4),
                "alarm_verildi": alarm,
            },
            "gerceklesen": {
                "hedef_gun_pm10": gercek,
                "asim_50": asim,
                "surpriz_gun": row_info.get("surpriz_gun"),
                "yakalandi": None if asim is None else bool(alarm and asim),
            },
        }

    # Episode 1: 2-9 December 2024
    replay_path = (
        artifacts_dir / "replay_2024_12_1600.json"
        if (artifacts_dir / "replay_2024_12_1600.json").exists()
        else artifacts_dir / "replay_2024_12_gece_yarisi.json"
    )
    dec_snaps: list[dict] = []
    if replay_path.exists():
        rep = json.loads(replay_path.read_text(encoding="utf-8"))
        for rec in rep.get("Erzincan", {}).get("d+1", []):
            if "2024-12-02" <= rec["target_date"] <= "2024-12-09":
                k24 = rec.get("y_last24h_1600")
                ger = rec.get("y_true")
                prob = float(rec.get("prob_gt50_cal", rec.get("prob_gt50_oper", 0.0)))
                dec_snaps.append(
                    _make_karar_snapshot(
                        rec["issue_date"],
                        rec["target_date"],
                        "Erzincan",
                        {
                            "kiyas_son24s_1600": k24,
                            "kiyas_dun": rec.get("y_pers_dun", rec.get("y_pers")),
                            "kiyas_son7g": rec.get("y_roll7"),
                            "tahmin_pm10": rec.get("y_pred_prevruns_oper"),
                            "alt_sinir": rec.get("y_p10_cqr", rec.get("y_p10_oper")),
                            "ust_sinir": rec.get("y_p90_cqr", rec.get("y_p90_oper")),
                            "asim_olasiligi": prob,
                            "alarm_verildi": prob >= ALARM_PROB_THRESHOLD,
                            "gercek_pm10": ger,
                            "surpriz_gun": None if k24 is None else bool(k24 <= THRESHOLD_PM10 and ger > THRESHOLD_PM10),
                        },
                    )
                )

    olaylar_list = [
        {
            "olay_id": "2024_12_02_09_episodu",
            "olay_turu": "yuksek_kirlilik_episodu",
            "baslik": "2–9 Aralık 2024 Yüksek PM10 Epizodu",
            "ozet": (
                "Erzincan'da 2–9 Aralık 2024 arasında kaydedilen çok günlük yüksek PM10 epizodu; "
                "her gün 16:00 karar anı girdileri ve yalnızca 30 Kasım 2024 öncesi verilerle eğitilmiş "
                "nedensel 16:00 model tahminleriyle."
            ),
            "odak_istasyon": "Erzincan",
            "baslangic_tarihi": "2024-12-02",
            "bitis_tarihi": "2024-12-09",
            "karar_ani_1600": dec_snaps,
            "saatlik_seri": _extract_hourly_episode(aligned, "2024-12-01 00:00:00", "2024-12-09 23:00:00"),
        }
    ]

    # Episodes 2 & 3: Use audited decision_eval_1600.json primary candidates when available
    caught_row = None
    missed_row = None
    eval_path = artifacts_dir / "decision_eval_1600.json"
    if eval_path.exists():
        eval_obj = json.loads(eval_path.read_text(encoding="utf-8"))
        cands = eval_obj.get("olaylar_surprise_day_candidates", {})
        c_prim = cands.get("yakalanan_surpriz_gun_primary")
        m_prim = cands.get("kacirilan_surpriz_gun_primary")
        if c_prim and c_prim.get("hedef_tarihi") in erz_d1_by_target:
            caught_row = erz_d1_by_target[c_prim["hedef_tarihi"]]
        if m_prim and m_prim.get("hedef_tarihi") in erz_d1_by_target:
            missed_row = erz_d1_by_target[m_prim["hedef_tarihi"]]

    def _is_transition(r: dict) -> bool:
        if r["surpriz_gun"] is not None:
            return bool(r["surpriz_gun"])
        return bool(r["kiyas_dun"] is not None and r["kiyas_dun"] <= THRESHOLD_PM10 and r["gercek_pm10"] > THRESHOLD_PM10)

    if caught_row is None:
        caught_cands = [r for r in erz_d1 if _is_transition(r) and r["alarm_verildi"]]
        if caught_cands:
            caught_row = max(caught_cands, key=lambda r: r["gercek_pm10"])
    if missed_row is None:
        missed_cands = [r for r in erz_d1 if _is_transition(r) and not r["alarm_verildi"]]
        if missed_cands:
            missed_row = max(missed_cands, key=lambda r: r["gercek_pm10"])

    if caught_row is not None:
        kd = caught_row["karar_tarihi"]
        hd = caught_row["hedef_tarihi"]
        start_win = (pd.Timestamp(kd) - pd.Timedelta(days=1) + pd.Timedelta(hours=17)).strftime("%Y-%m-%d %H:%M:%S")
        olaylar_list.append(
            {
                "olay_id": "yakalanan_surpriz_gun",
                "olay_turu": "yakalanan_surpriz_gun",
                "baslik": f"Yakalanan Sürpriz Gün ({hd})",
                "ozet": (
                    f"{kd} saat 16:00'da son 24 saatlik PM10 ortalaması {caught_row['kiyas_son24s_1600']:.2f} µg/m³ "
                    f"(eşik altında) iken model {hd} için {caught_row['tahmin_pm10']:.2f} µg/m³ ve "
                    f"P(PM10>50)={caught_row['asim_olasiligi']:.4f} ile alarm verdi; "
                    f"gerçekleşen günlük ortalama {caught_row['gercek_pm10']:.2f} µg/m³ oldu."
                ),
                "odak_istasyon": "Erzincan",
                "baslangic_tarihi": kd,
                "bitis_tarihi": hd,
                "karar_ani_1600": [_make_karar_snapshot(kd, hd, "Erzincan", caught_row)],
                "saatlik_seri": _extract_hourly_episode(aligned, start_win, f"{hd} 23:00:00"),
            }
        )

    if missed_row is not None:
        kd = missed_row["karar_tarihi"]
        hd = missed_row["hedef_tarihi"]
        start_win = (pd.Timestamp(kd) - pd.Timedelta(days=1) + pd.Timedelta(hours=17)).strftime("%Y-%m-%d %H:%M:%S")
        olaylar_list.append(
            {
                "olay_id": "kacirilan_surpriz_gun",
                "olay_turu": "kacirilan_surpriz_gun",
                "baslik": f"Kaçırılan Sürpriz Gün ({hd})",
                "ozet": (
                    f"{kd} saat 16:00'da son 24 saatlik PM10 ortalaması {missed_row['kiyas_son24s_1600']:.2f} µg/m³ "
                    f"idi ve model {missed_row['tahmin_pm10']:.2f} µg/m³ (P={missed_row['asim_olasiligi']:.4f}) ile "
                    f"alarm eşiğinin altında kaldı; ancak {hd} günü {missed_row['gercek_pm10']:.2f} µg/m³ ile aşım gerçekleşti."
                ),
                "odak_istasyon": "Erzincan",
                "baslangic_tarihi": kd,
                "bitis_tarihi": hd,
                "karar_ani_1600": [_make_karar_snapshot(kd, hd, "Erzincan", missed_row)],
                "saatlik_seri": _extract_hourly_episode(aligned, start_win, f"{hd} 23:00:00"),
            }
        )

    return {
        "sema_surumu": SCHEMA_VERSION,
        "ornek_veri": ornek_veri,
        "zaman_dilimi": TIMEZONE,
        "uretilme_zamani": generated_at or _now_iso(),
        "protokol": preferred,
        "esik_pm10_ugm3": THRESHOLD_PM10,
        "meteoroloji_notu": (
            "boundary_layer_height (sınır tabakası yüksekliği) doğrudan istasyon ölçümü değil, "
            "Open-Meteo hava modeli çıktısıdır."
        ),
        "istasyonlar": STATIONS_META,
        "olaylar": olaylar_list,
    }


def _metric(val, birim: str, kaynak: str, yontem: str, not_str: str) -> dict:
    return {
        "deger": val,
        "birim": birim,
        "kaynak_dosya": kaynak,
        "hesap_yontemi": yontem,
        "not": not_str,
    }


def _compute_ece(y_bin: np.ndarray, probs: np.ndarray) -> float:
    n = len(y_bin)
    if n == 0:
        return 0.0
    pr = np.clip(probs, 0.0, 1.0)
    ece = 0.0
    for lo, hi in ECE_BINS:
        m = (pr >= lo) & (pr < hi)
        cnt = int(m.sum())
        if cnt > 0:
            ece += (cnt / n) * abs(float(pr[m].mean()) - float(y_bin[m].mean()))
    return float(ece)


def _compute_f1(y_bin: np.ndarray, pred_bin: np.ndarray) -> float:
    tp = int(np.sum((pred_bin == 1) & (y_bin == 1)))
    fp = int(np.sum((pred_bin == 1) & (y_bin == 0)))
    fn = int(np.sum((pred_bin == 0) & (y_bin == 1)))
    prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    return float(2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0


def _compute_gt_metrics_group(rows: list[dict], protokol: str, st_name: str, ufuk_gun: int, note: str) -> dict:
    sub = [
        r
        for r in rows
        if r["protokol"] == protokol and r["istasyon_adi"] == st_name and r["ufuk_gun"] == ufuk_gun
    ]
    if not sub:
        return {}
    flt = f"protokol='{protokol}', istasyon_adi='{st_name}', ufuk_gun={ufuk_gun}"
    y_true = np.array([r["gercek_pm10"] for r in sub], dtype=float)
    y_pred = np.array([r["tahmin_pm10"] for r in sub], dtype=float)
    y_dun = np.array([r["kiyas_dun"] for r in sub], dtype=float)
    y_7g = np.array([r["kiyas_son7g"] for r in sub], dtype=float)

    mae_m = float(np.mean(np.abs(y_pred - y_true)))
    rmse_m = float(np.sqrt(np.mean((y_pred - y_true) ** 2)))
    ss_res = float(np.sum((y_true - y_pred) ** 2))
    ss_tot = float(np.sum((y_true - np.mean(y_true)) ** 2))
    r2_m = float(1.0 - ss_res / ss_tot) if ss_tot > 0 else 0.0
    mae_dun = float(np.mean(np.abs(y_dun - y_true)))
    mae_7g = float(np.mean(np.abs(y_7g - y_true)))

    y_bin = (y_true > THRESHOLD_PM10).astype(int)
    p_cal = np.array([r["asim_olasiligi"] for r in sub], dtype=float)
    p_ham = np.array([r["asim_olasiligi_ham"] for r in sub], dtype=float)
    pred_bin = np.array([1 if r["alarm_verildi"] else 0 for r in sub], dtype=int)
    pred_bin_ham = (p_ham >= ALARM_PROB_THRESHOLD).astype(int)

    f1_cal = _compute_f1(y_bin, pred_bin)
    f1_ham = _compute_f1(y_bin, pred_bin_ham)
    ece_ham = _compute_ece(y_bin, p_ham)
    ece_cal = _compute_ece(y_bin, p_cal)

    cov_cal = float(np.mean([r["alt_sinir"] <= r["gercek_pm10"] <= r["ust_sinir"] for r in sub]))
    cov_ham = float(np.mean([r["alt_sinir_ham"] <= r["gercek_pm10"] <= r["ust_sinir_ham"] for r in sub]))
    width_cal = float(np.mean([r["ust_sinir"] - r["alt_sinir"] for r in sub]))
    width_ham = float(np.mean([r["ust_sinir_ham"] - r["alt_sinir_ham"] for r in sub]))

    out = {
        "gecerli_gun_sayisi": _metric(len(sub), "gün", "geritest.json", f"{flt} satır sayısı", note),
        "asim_gun_sayisi": _metric(int(y_bin.sum()), "gün", "geritest.json", f"{flt} satırlarında gercek_pm10 > 50 sayısı", note),
        "model_mae": _metric(round(mae_m, 3), "µg/m³", "geritest.json", f"{flt} satırlarında mean(|tahmin_pm10 - gercek_pm10|)", note),
        "model_rmse": _metric(round(rmse_m, 3), "µg/m³", "geritest.json", f"{flt} satırlarında sqrt(mean((tahmin_pm10 - gercek_pm10)^2))", note),
        "model_r2": _metric(round(r2_m, 4), "birimsiz", "geritest.json", f"{flt} satırlarında 1 - sum((gercek_pm10 - tahmin_pm10)^2) / sum((gercek_pm10 - mean(gercek_pm10))^2)", note),
        "kiyas_dun_mae": _metric(round(mae_dun, 3), "µg/m³", "geritest.json", f"{flt} satırlarında mean(|kiyas_dun - gercek_pm10|)", note),
        "kiyas_son7g_mae": _metric(round(mae_7g, 3), "µg/m³", "geritest.json", f"{flt} satırlarında mean(|kiyas_son7g - gercek_pm10|)", note),
        "mae_iyilesme_dun_yuzde": _metric(
            round(100.0 * (mae_dun - mae_m) / mae_dun, 2),
            "%",
            "geritest.json",
            f"{flt} satırlarında 100 * (mean(|kiyas_dun - gercek_pm10|) - mean(|tahmin_pm10 - gercek_pm10|)) / mean(|kiyas_dun - gercek_pm10|)",
            note,
        ),
        "mae_iyilesme_son7g_yuzde": _metric(
            round(100.0 * (mae_7g - mae_m) / mae_7g, 2),
            "%",
            "geritest.json",
            f"{flt} satırlarında 100 * (mean(|kiyas_son7g - gercek_pm10|) - mean(|tahmin_pm10 - gercek_pm10|)) / mean(|kiyas_son7g - gercek_pm10|)",
            note,
        ),
        "model_f1": _metric(round(f1_cal, 4), "oran", "geritest.json", f"{flt} satırlarında alarm_verildi vs (gercek_pm10 > 50) F1 skoru", note),
        "model_f1_ham": _metric(round(f1_ham, 4), "oran", "geritest.json", f"{flt} satırlarında (asim_olasiligi_ham >= 0.5) vs (gercek_pm10 > 50) F1 skoru", note),
        "model_brier_ham": _metric(round(float(np.mean((p_ham - y_bin) ** 2)), 4), "birimsiz", "geritest.json", f"{flt} satırlarında mean((asim_olasiligi_ham - I(gercek_pm10 > 50))^2)", note),
        "model_brier_kalibreli": _metric(round(float(np.mean((p_cal - y_bin) ** 2)), 4), "birimsiz", "geritest.json", f"{flt} satırlarında mean((asim_olasiligi - I(gercek_pm10 > 50))^2)", note),
        "model_ece_ham": _metric(round(ece_ham, 4), "oran", "geritest.json", f"{flt} satırlarında 5 eşit kutulu ([0,0.2)..[0.8,1.0]) asim_olasiligi_ham ECE", note),
        "model_ece_kalibreli": _metric(round(ece_cal, 4), "oran", "geritest.json", f"{flt} satırlarında 5 eşit kutulu ([0,0.2)..[0.8,1.0]) asim_olasiligi ECE", note),
        "aralik_kapsama_hedef": _metric(TARGET_COVERAGE, "oran", "geritest.json", "Üst düzey kapsama_hedef hedef aralığı", note),
        "aralik_kapsama_ham": _metric(round(cov_ham, 4), "oran", "geritest.json", f"{flt} satırlarında mean(alt_sinir_ham <= gercek_pm10 <= ust_sinir_ham)", note),
        "aralik_kapsama_kalibreli": _metric(round(cov_cal, 4), "oran", "geritest.json", f"{flt} satırlarında mean(alt_sinir <= gercek_pm10 <= ust_sinir)", note),
        "aralik_genisligi_ham": _metric(round(width_ham, 2), "µg/m³", "geritest.json", f"{flt} satırlarında mean(ust_sinir_ham - alt_sinir_ham)", note),
        "aralik_genisligi_kalibreli": _metric(round(width_cal, 2), "µg/m³", "geritest.json", f"{flt} satırlarında mean(ust_sinir - alt_sinir)", note),
    }

    hava_yok_rows = [r for r in sub if r["tahmin_hava_yok"] is not None]
    if hava_yok_rows:
        y_hy = np.array([r["tahmin_hava_yok"] for r in hava_yok_rows], dtype=float)
        yt_hy = np.array([r["gercek_pm10"] for r in hava_yok_rows], dtype=float)
        mae_hy = float(np.mean(np.abs(y_hy - yt_hy)))
        out["model_hava_yok_mae"] = _metric(
            round(mae_hy, 3), "µg/m³", "geritest.json", f"{flt} satırlarında mean(|tahmin_hava_yok - gercek_pm10|)", note
        )

    if protokol == "16:00_karar":
        valid_24 = [r for r in sub if r["kiyas_son24s_1600"] is not None]
        if valid_24:
            y24 = np.array([r["kiyas_son24s_1600"] for r in valid_24], dtype=float)
            yt24 = np.array([r["gercek_pm10"] for r in valid_24], dtype=float)
            yp24 = np.array([r["tahmin_pm10"] for r in valid_24], dtype=float)
            mae_24 = float(np.mean(np.abs(y24 - yt24)))
            mae_m24 = float(np.mean(np.abs(yp24 - yt24)))
            out["kiyas_son24s_1600_mae"] = _metric(
                round(mae_24, 3),
                "µg/m³",
                "geritest.json",
                f"{flt} (kiyas_son24s_1600 != null) satırlarında mean(|kiyas_son24s_1600 - gercek_pm10|)",
                note,
            )
            out["mae_iyilesme_son24s_1600_yuzde"] = _metric(
                round(100.0 * (mae_24 - mae_m24) / mae_24, 2),
                "%",
                "geritest.json",
                f"{flt} (kiyas_son24s_1600 != null) satırlarında 100 * (mean(|kiyas_son24s_1600 - gercek_pm10|) - mean(|tahmin_pm10 - gercek_pm10|)) / mean(|kiyas_son24s_1600 - gercek_pm10|)",
                note,
            )
            hy_24 = [r for r in valid_24 if r["tahmin_hava_yok"] is not None]
            if hy_24:
                mae_hy24 = float(np.mean([abs(r["tahmin_hava_yok"] - r["gercek_pm10"]) for r in hy_24]))
                out["mae_iyilesme_hava_yok_son24s_yuzde"] = _metric(
                    round(100.0 * (mae_24 - mae_hy24) / mae_24, 2),
                    "%",
                    "geritest.json",
                    f"{flt} satırlarında 100 * (mean(|kiyas_son24s_1600 - gercek_pm10|) - mean(|tahmin_hava_yok - gercek_pm10|)) / mean(|kiyas_son24s_1600 - gercek_pm10|)",
                    note,
                )
    return out


def _compute_surprise_group(rows: list[dict], st_name: str, year: int | None, note: str) -> dict:
    sub = [
        r
        for r in rows
        if r["protokol"] == "16:00_karar"
        and r["istasyon_adi"] == st_name
        and r["ufuk_gun"] == 1
        and (year is None or r["hedef_tarihi"].startswith(f"{year}-"))
    ]
    if not sub:
        return {}
    yr_flt = "" if year is None else f", hedef_tarihi.startswith('{year}-')"
    flt = f"protokol='16:00_karar', istasyon_adi='{st_name}', ufuk_gun=1{yr_flt}"
    surpriz_rows = [r for r in sub if r["surpriz_gun"] is True]
    n_surp = len(surpriz_rows)
    k_alarms = sum(1 for r in sub if r["alarm_verildi"])
    model_caught = sum(1 for r in surpriz_rows if r["alarm_verildi"])
    model_missed = n_surp - model_caught
    catch_rate = round(100.0 * model_caught / n_surp, 2) if n_surp > 0 else 0.0

    def _top_k_catches(field: str) -> int:
        valid = [r for r in sub if r[field] is not None]
        ordered = sorted(valid, key=lambda r: (r[field], r["hedef_tarihi"]), reverse=True)
        return sum(1 for r in ordered[:k_alarms] if r["surpriz_gun"] is True)

    return {
        "gecerli_gun_sayisi": _metric(len(sub), "gün", "geritest.json", f"{flt} satır sayısı", note),
        "surpriz_gun_sayisi": _metric(n_surp, "gün", "geritest.json", f"{flt} satırlarında surpriz_gun == true sayısı", note),
        "model_toplam_alarm": _metric(k_alarms, "adet", "geritest.json", f"{flt} satırlarında alarm_verildi == true sayısı (K)", note),
        "model_surpriz_yakalanan": _metric(model_caught, "gün", "geritest.json", f"{flt} satırlarında (surpriz_gun == true ve alarm_verildi == true) sayısı", note),
        "model_surpriz_kacirilan": _metric(model_missed, "gün", "geritest.json", f"{flt} satırlarında (surpriz_gun == true ve alarm_verildi == false) sayısı", note),
        "model_surpriz_yakalama_orani_yuzde": _metric(catch_rate, "%", "geritest.json", f"{flt} satırlarında 100 * model_surpriz_yakalanan / surpriz_gun_sayisi", note),
        "kiyas_son24s_esit_butce_yakalanan": _metric(
            _top_k_catches("kiyas_son24s_1600"),
            "gün",
            "geritest.json",
            f"{flt} satırlarında kiyas_son24s_1600 azalan sıralamada en yüksek K={k_alarms} gün içinde surpriz_gun == true sayısı",
            note,
        ),
        "kiyas_dun_esit_butce_yakalanan": _metric(
            _top_k_catches("kiyas_dun"),
            "gün",
            "geritest.json",
            f"{flt} satırlarında kiyas_dun azalan sıralamada en yüksek K={k_alarms} gün içinde surpriz_gun == true sayısı",
            note,
        ),
        "kiyas_son7g_esit_butce_yakalanan": _metric(
            _top_k_catches("kiyas_son7g"),
            "gün",
            "geritest.json",
            f"{flt} satırlarında kiyas_son7g azalan sıralamada en yüksek K={k_alarms} gün içinde surpriz_gun == true sayısı",
            note,
        ),
    }


def build_ozet_payload(
    geritest_payload: dict,
    gecmis_payload: dict,
    ornek_veri: bool = False,
    generated_at: str | None = None,
) -> dict:
    """Build web/data/ozet.json recomputing EVERY number strictly from geritest.json & gecmis.json."""
    note_erz = "Ana istasyon (Erzincan); geritest.json / gecmis.json üzerinden otomatik hesaplandı."
    note_trf = (
        "İkincil istasyon (Erzincan - Trafik, 2024+ yerel iri toz artışı nedeniyle ayrı raporlanır); "
        "geritest.json / gecmis.json üzerinden otomatik hesaplandı."
    )
    gunler = gecmis_payload["gunler"]
    gt_rows = geritest_payload["satirlar"]
    prots = geritest_payload["protokoller"]
    primary_prot = "16:00_karar" if "16:00_karar" in prots else prots[0]

    erz_g = [r for r in gunler if r["istasyon_adi"] == "Erzincan" and r["pm10"] is not None]
    trf_g = [r for r in gunler if r["istasyon_adi"] == "Erzincan - Trafik" and r["pm10"] is not None]
    trf_iri = [r["iri_parcacik_pm10_eksi_pm25"] for r in trf_g if r["iri_parcacik_pm10_eksi_pm25"] is not None]
    trf_p25 = [r["pm25"] for r in trf_g if r["pm25"] is not None]

    tarihsel: dict = {
        "erzincan_gecerli_gun": _metric(len(erz_g), "gün", "gecmis.json", "istasyon_adi='Erzincan' ve pm10 != null satır sayısı", note_erz),
        "erzincan_asim_gun": _metric(sum(1 for r in erz_g if r["asim_50"] is True), "gün", "gecmis.json", "istasyon_adi='Erzincan' ve asim_50 == true satır sayısı", note_erz),
        "trafik_gecerli_gun": _metric(len(trf_g), "gün", "gecmis.json", "istasyon_adi='Erzincan - Trafik' ve pm10 != null satır sayısı", note_trf),
        "trafik_asim_gun": _metric(sum(1 for r in trf_g if r["asim_50"] is True), "gün", "gecmis.json", "istasyon_adi='Erzincan - Trafik' ve asim_50 == true satır sayısı", note_trf),
    }
    for yr in [2023, 2024, 2025, 2026]:
        erz_y = [r for r in erz_g if r["tarih"].startswith(f"{yr}-")]
        trf_y = [r for r in trf_g if r["tarih"].startswith(f"{yr}-")]
        if erz_y:
            tarihsel[f"erzincan_{yr}_gecerli_gun"] = _metric(
                len(erz_y), "gün", "gecmis.json", f"istasyon_adi='Erzincan', tarih.startswith('{yr}-') ve pm10 != null satır sayısı", note_erz
            )
            tarihsel[f"erzincan_{yr}_asim_gun"] = _metric(
                sum(1 for r in erz_y if r["asim_50"] is True), "gün", "gecmis.json", f"istasyon_adi='Erzincan', tarih.startswith('{yr}-') ve asim_50 == true satır sayısı", note_erz
            )
            tarihsel[f"erzincan_{yr}_pm10_medyan"] = _metric(
                round(float(np.median([r["pm10"] for r in erz_y])), 2), "µg/m³", "gecmis.json", f"istasyon_adi='Erzincan', tarih.startswith('{yr}-') ve pm10 != null medyanı", note_erz
            )
        if trf_y:
            tarihsel[f"trafik_{yr}_gecerli_gun"] = _metric(
                len(trf_y), "gün", "gecmis.json", f"istasyon_adi='Erzincan - Trafik', tarih.startswith('{yr}-') ve pm10 != null satır sayısı", note_trf
            )
            tarihsel[f"trafik_{yr}_asim_gun"] = _metric(
                sum(1 for r in trf_y if r["asim_50"] is True), "gün", "gecmis.json", f"istasyon_adi='Erzincan - Trafik', tarih.startswith('{yr}-') ve asim_50 == true satır sayısı", note_trf
            )
            tarihsel[f"trafik_{yr}_pm10_medyan"] = _metric(
                round(float(np.median([r["pm10"] for r in trf_y])), 2), "µg/m³", "gecmis.json", f"istasyon_adi='Erzincan - Trafik', tarih.startswith('{yr}-') ve pm10 != null medyanı", note_trf
            )

    iri_toz: dict = {
        "trafik_iri_parcacik_medyan": _metric(round(float(np.median(trf_iri)), 2), "µg/m³", "gecmis.json", "istasyon_adi='Erzincan - Trafik' ve iri_parcacik_pm10_eksi_pm25 != null medyanı", note_trf),
        "trafik_pm25_medyan": _metric(round(float(np.median(trf_p25)), 2), "µg/m³", "gecmis.json", "istasyon_adi='Erzincan - Trafik' ve pm25 != null medyanı", note_trf),
    }
    for yr in [2023, 2024, 2025, 2026]:
        for half, m_start, m_end in [("y1", 1, 6), ("y2", 7, 12)]:
            lo_d = f"{yr}-{m_start:02d}-01"
            hi_d = f"{yr}-{m_end:02d}-31"
            erz_h = [r["pm10"] for r in erz_g if lo_d <= r["tarih"] <= hi_d]
            trf_h = [r for r in trf_g if lo_d <= r["tarih"] <= hi_d]
            trf_h_p25 = [r["pm25"] for r in trf_h if r["pm25"] is not None]
            trf_h_iri = [r["iri_parcacik_pm10_eksi_pm25"] for r in trf_h if r["iri_parcacik_pm10_eksi_pm25"] is not None]
            if erz_h:
                iri_toz[f"erzincan_{yr}_{half}_pm10_medyan"] = _metric(
                    round(float(np.median(erz_h)), 2), "µg/m³", "gecmis.json", f"istasyon_adi='Erzincan', {lo_d} <= tarih <= {hi_d} pm10 medyanı", note_erz
                )
            if trf_h:
                iri_toz[f"trafik_{yr}_{half}_pm10_medyan"] = _metric(
                    round(float(np.median([r["pm10"] for r in trf_h])), 2), "µg/m³", "gecmis.json", f"istasyon_adi='Erzincan - Trafik', {lo_d} <= tarih <= {hi_d} pm10 medyanı", note_trf
                )
            if trf_h_p25:
                iri_toz[f"trafik_{yr}_{half}_pm25_medyan"] = _metric(
                    round(float(np.median(trf_h_p25)), 2), "µg/m³", "gecmis.json", f"istasyon_adi='Erzincan - Trafik', {lo_d} <= tarih <= {hi_d} pm25 medyanı", note_trf
                )
            if trf_h_iri:
                iri_toz[f"trafik_{yr}_{half}_iri_parcacik_medyan"] = _metric(
                    round(float(np.median(trf_h_iri)), 2), "µg/m³", "gecmis.json", f"istasyon_adi='Erzincan - Trafik', {lo_d} <= tarih <= {hi_d} iri_parcacik_pm10_eksi_pm25 medyanı", note_trf
                )

    metrikler: dict = {
        "tarihsel_ozet": tarihsel,
        "iri_toz_ozeti": iri_toz,
    }

    if "16:00_karar" in prots:
        for h in [1, 2, 3]:
            metrikler[f"geritest_1600_d{h}_erzincan"] = _compute_gt_metrics_group(gt_rows, "16:00_karar", "Erzincan", h, note_erz)
            metrikler[f"geritest_1600_d{h}_trafik"] = _compute_gt_metrics_group(gt_rows, "16:00_karar", "Erzincan - Trafik", h, note_trf)
        metrikler["surpriz_gun_1600_d1_erzincan"] = _compute_surprise_group(gt_rows, "Erzincan", None, note_erz)
        metrikler["surpriz_gun_1600_d1_erzincan_2025"] = _compute_surprise_group(gt_rows, "Erzincan", 2025, note_erz)
        metrikler["surpriz_gun_1600_d1_erzincan_2026"] = _compute_surprise_group(gt_rows, "Erzincan", 2026, note_erz)
        metrikler["surpriz_gun_1600_d1_trafik"] = _compute_surprise_group(gt_rows, "Erzincan - Trafik", None, note_trf)
        metrikler["surpriz_gun_1600_d1_trafik_2025"] = _compute_surprise_group(gt_rows, "Erzincan - Trafik", 2025, note_trf)
        metrikler["surpriz_gun_1600_d1_trafik_2026"] = _compute_surprise_group(gt_rows, "Erzincan - Trafik", 2026, note_trf)

    if "gece_yarisi" in prots:
        metrikler["geritest_gece_yarisi_d1_erzincan"] = _compute_gt_metrics_group(gt_rows, "gece_yarisi", "Erzincan", 1, note_erz)
        metrikler["geritest_gece_yarisi_d1_trafik"] = _compute_gt_metrics_group(gt_rows, "gece_yarisi", "Erzincan - Trafik", 1, note_trf)

    return {
        "sema_surumu": SCHEMA_VERSION,
        "ornek_veri": ornek_veri,
        "zaman_dilimi": TIMEZONE,
        "uretilme_zamani": generated_at or _now_iso(),
        "protokol_birincil": primary_prot,
        "yonetmelik_referansi": {
            "gunluk_pm10_esik_ugm3": THRESHOLD_PM10,
            "yillik_en_cok_asim_gun": ANNUAL_ALLOWED_EXCEEDANCES,
            "kaynak": "Hava Kalitesi Değerlendirme ve Yönetimi Yönetmeliği",
        },
        "istasyonlar": STATIONS_META,
        "metrikler": metrikler,
    }


def export_all(
    data_dir: Path = DATA_DIR,
    artifacts_dir: Path = ARTIFACTS_DIR,
    out_dir: Path = WEB_DATA_DIR,
    veri_durumu: str = "onbellek",
    ornek_veri: bool = False,
) -> list[Path]:
    """Generate and write all 6 schema-compliant JSON files into out_dir."""
    gen_at = _now_iso()
    sim_df = pd.read_parquet(data_dir / "sim_erzincan_hourly.parquet")
    aligned_df = pd.read_parquet(data_dir / "erzincan_aq_aligned_hourly.parquet")
    pr_df = pd.read_parquet(data_dir / "open_meteo_previous_runs_hourly.parquet")

    guncel = build_guncel_payload(sim_df, veri_durumu=veri_durumu, ornek_veri=ornek_veri, generated_at=gen_at)
    gecmis = build_gecmis_payload(sim_df, ornek_veri=ornek_veri, generated_at=gen_at)
    geritest = build_geritest_payload(artifacts_dir=artifacts_dir, ornek_veri=ornek_veri, generated_at=gen_at)
    tahmin = build_tahmin_payload_from_backtest(
        geritest, veri_durumu=veri_durumu, ornek_veri=ornek_veri, generated_at=gen_at
    )
    olaylar = build_olaylar_payload(
        aligned_df, pr_df, geritest, artifacts_dir=artifacts_dir, ornek_veri=ornek_veri, generated_at=gen_at
    )
    ozet = build_ozet_payload(geritest, gecmis, ornek_veri=ornek_veri, generated_at=gen_at)

    written = [
        _write_json(out_dir / "guncel.json", guncel, compact=False),
        _write_json(out_dir / "tahmin.json", tahmin, compact=False),
        _write_json(out_dir / "geritest.json", geritest, compact=True),
        _write_json(out_dir / "gecmis.json", gecmis, compact=True),
        _write_json(out_dir / "olaylar.json", olaylar, compact=True),
        _write_json(out_dir / "ozet.json", ozet, compact=False),
    ]
    print(f"Exported 6 real JSON files to {out_dir}", flush=True)
    return written


def main() -> None:
    parser = argparse.ArgumentParser(description="Export schema-compliant web/data JSON files.")
    parser.add_argument("--out-dir", type=Path, default=WEB_DATA_DIR)
    parser.add_argument("--veri-durumu", choices=["canli", "onbellek"], default="onbellek")
    args = parser.parse_args()
    export_all(data_dir=DATA_DIR, artifacts_dir=ARTIFACTS_DIR, out_dir=args.out_dir, veri_durumu=args.veri_durumu)


if __name__ == "__main__":
    main()

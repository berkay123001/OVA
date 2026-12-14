"""Deney masası için üretim modelini (Erzincan, d+1, 16:00_karar) tarayıcıya aktarır.

Çıktı: web/data/deney_model.json
  - model: HGB ağaçları (nokta, L1, sınıflandırıcı, p10/p50/p90), Ridge ve lojistik regresyon katsayıları,
           harmanlama ağırlıkları, Platt kalibrasyonu, CQR payı. Tarayıcıdaki hesap update_daily._predict_single_bundle
           ile birebir aynıdır (scripts/deney_esitlik.mjs bunu sınar).
  - gunler: başlangıç günlerinin gerçek 123 girdisi, Python'daki tahmin (eşitlik sınaması için) ve gerçekleşen değer.

Çalıştırma (model/data ve model/artifacts olan repoda):
    python model/deney_disa_aktar.py --repo ~/elazig-akilli-sehir --cikti web/data/deney_model.json
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

ISTASYON = "Erzincan"
UFUK = 1
DEMET = "daily_erzincan_d1_1600_prevruns.joblib"

# Aralık 2024 olayından iki an + kendiliğinden seçilen günler (seçim kuralı aşağıda, elle tarih yazılmaz)
OLAY_GUNLERI = [
    ("2024-12-01", "1 Aralık 2024 · hava temiz görünürken", "Olay tekrarındaki sürpriz gün: ölçüm temiz, ertesi gün sınır aşıldı."),
    ("2024-12-06", "6 Aralık 2024 · olayın ortası", "Kirli hava altı gündür birikiyor."),
]


def _sayi(x: float, basamak: int = 10):
    if x is None or (isinstance(x, float) and not math.isfinite(x)):
        return None
    return float(f"{float(x):.{basamak}g}")


def agaclari_aktar(model) -> dict:
    agaclar = []
    for yineleme in model._predictors:
        assert len(yineleme) == 1, "Yalnızca tek çıktılı (ikili/regresyon) HGB desteklenir"
        d = yineleme[0].nodes
        assert not d["is_categorical"].any(), "Kategorik bölünme desteklenmez"
        yaprak = d["is_leaf"].astype(bool)
        agaclar.append({
            "f": [(-1 if y else int(f)) for f, y in zip(d["feature_idx"], yaprak)],
            # +inf eşik: "yalnızca eksik değerleri ayır" dalı; JSON sonsuz taşımaz, en büyük sonlu sayı aynı sonucu verir
            "t": [(0 if y else (1.7976931348623157e308 if t == np.inf else _sayi(t, 17))) for t, y in zip(d["num_threshold"], yaprak)],
            "m": [int(m) for m in d["missing_go_to_left"]],
            "l": [int(x) for x in d["left"]],
            "r": [int(x) for x in d["right"]],
            "v": [(_sayi(v, 12) if y else 0) for v, y in zip(d["value"], yaprak)],
        })
    return {"taban": _sayi(float(np.ravel(model._baseline_prediction)[0]), 17), "agaclar": agaclar}


def dogrusal_aktar(boru, sutunlar_tum: list[str], gecerli: list[str], adim: str) -> dict:
    imp, sc, son = boru.named_steps["imp"], boru.named_steps["sc"], boru.named_steps[adim]
    katsayi = np.ravel(son.coef_)
    return {
        "indeks": [sutunlar_tum.index(c) for c in gecerli],
        "medyan": [_sayi(v, 17) for v in imp.statistics_],
        "ort": [_sayi(v, 17) for v in sc.mean_],
        "olcek": [_sayi(v, 17) for v in sc.scale_],
        "katsayi": [_sayi(v, 17) for v in katsayi],
        "sabit": _sayi(float(np.ravel(son.intercept_)[0]), 17),
    }


def model_aktar(b: dict) -> dict:
    sutunlar = list(b["feature_columns"])
    gecerli = list(b["ridge_valid_columns"])
    return {
        "istasyon": b["station_name"],
        "ufuk_gun": b["horizon_days"],
        "protokol": b["protocol"],
        "egitim_sonu": b["trained_through"],
        "n_egitim": b["n_train"],
        "sutunlar": sutunlar,
        "hgb_log": agaclari_aktar(b["hgb_log"]), "smear_hgb": b["smear_hgb"],
        "hgb_l1": agaclari_aktar(b["hgb_l1"]),
        "ridge_log": dogrusal_aktar(b["ridge_log"], sutunlar, gecerli, "reg"), "smear_ridge": b["smear_ridge"],
        "harman": b["blend_weights"],
        "clf_hgb": agaclari_aktar(b["clf_hgb"]),
        "clf_lr": dogrusal_aktar(b["clf_lr"], sutunlar, gecerli, "clf"),
        "clf_agirlik": b["clf_weights"],
        "platt": {"a": b["platt_calibrator"]["a"], "b": b["platt_calibrator"]["b"]} if b.get("platt_calibrator") else None,
        "ceyrek": {q: agaclari_aktar(b["quantiles"][q]) for q in ("p10", "p50", "p90")},
        "cqr_qhat": b.get("cqr_qhat", 0.0),
    }


def ozellikleri_kur(repo: Path) -> tuple[pd.DataFrame, pd.DataFrame]:
    sys.path.insert(0, str(repo))
    from model.features import make_daily_1600_dataset, precompute_1600_tables  # noqa: E402

    veri = repo / "model" / "data"
    df = pd.read_parquet(veri / "erzincan_aq_aligned_hourly.parquet")
    pr = pd.read_parquet(veri / "open_meteo_previous_runs_hourly.parquet").set_index("time").sort_index()
    tablolar = precompute_1600_tables(df, pr)
    return make_daily_1600_dataset(tablolar, ISTASYON, UFUK, "prev_runs_fullhist")


def gunleri_sec(X: pd.DataFrame, meta: pd.DataFrame, b: dict) -> list[tuple[str, str, str]]:
    sut = b["feature_columns"]
    tam = X[sut].notna().sum(axis=1) >= len(sut) - 3   # birkaç yan sensör eksik olabilir
    tam &= X["pm10_24h_1600"].notna() & X["wt_wind_mean"].notna()
    secim = list(OLAY_GUNLERI)
    son = X.index[tam].max()
    secim.insert(0, (son.strftime("%Y-%m-%d"), f"{son.day} {AYLAR[son.month - 1]} {son.year} · en son karar günü",
                     "Verinin bittiği en son 16:00 anı; ertesi gün henüz ölçülmemiş olabilir."))
    # Son kışın (Kasım–Şubat) en rüzgârlı günü: aynı modelin temiz hava örneği
    kis = tam & X.index.month.isin([11, 12, 1, 2]) & (X.index >= son - pd.Timedelta(days=400))
    if kis.any():
        g = X.loc[kis, "wt_wind_mean"].idxmax()
        secim.append((g.strftime("%Y-%m-%d"), f"{g.day} {AYLAR[g.month - 1]} {g.year} · rüzgârlı kış günü",
                      "Son kışın ertesi günü en rüzgârlı tahmin edilen 16:00 anı."))
    return secim


# Kaydırıcı sınırları: hedef günün ±30 gün mevsim penceresinde (tüm yıllar) görülmüş değerlerin %2–%98 aralığı.
# Model bu aralığın dışını eğitimde görmediği için kullanıcı oraya sürükleyemez.
AYAR_SUTUNU = {"son24": ("pm10_24h_1600", 1.0), "kapak": ("wd0_1600_blh_mean", 1.0), "ruzgar": ("wt_wind_mean", 3.6),
               "yagis": ("wt_precip_sum", 1.0), "sicaklik": ("wt_temp_mean", 1.0)}


def mevsim_araligi(X: pd.DataFrame, t: pd.Timestamp) -> dict:
    hedef = (t + pd.Timedelta(days=UFUK)).dayofyear
    fark = np.abs(((X.index + pd.Timedelta(days=UFUK)).dayofyear - hedef + 182) % 365 - 182)
    pencere = X[fark <= 30]
    cikti = {}
    for ad, (sutun, carpan) in AYAR_SUTUNU.items():
        v = pencere[sutun].dropna() * carpan
        cikti[ad] = {"min": _sayi(v.quantile(0.02), 4), "max": _sayi(v.quantile(0.98), 4), "n": int(len(v))}
    return cikti


AYLAR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", type=Path, required=True)
    ap.add_argument("--cikti", type=Path, required=True)
    a = ap.parse_args()

    b = joblib.load(a.repo / "model" / "artifacts" / "models_production" / DEMET)
    sys.path.insert(0, str(a.repo))
    from model.update_daily import _predict_single_bundle  # noqa: E402

    X, meta = ozellikleri_kur(a.repo)
    gunler = []
    for tarih, ad, aciklama in gunleri_sec(X, meta, b):
        t = pd.Timestamp(tarih)
        satir = X.loc[[t], b["feature_columns"]]
        tah = _predict_single_bundle(b, satir)
        y = meta.loc[t, "y_true"]
        gunler.append({
            "tarih": tarih, "ad": ad, "aciklama": aciklama,
            "hedef_tarihi": (t + pd.Timedelta(days=UFUK)).strftime("%Y-%m-%d"),
            "x": [_sayi(v, 17) for v in satir.iloc[0].to_numpy(dtype=float)],
            "python": {k: tah[k] for k in ("tahmin_pm10", "alt_sinir", "ust_sinir", "asim_olasiligi", "alarm_verildi")},
            "gerceklesen_pm10": _sayi(y, 6),
            "aralik": mevsim_araligi(X, t),
            "egitimde_goruldu": bool(t + pd.Timedelta(days=UFUK) <= pd.Timestamp(b["trained_through"])),
        })

    from model.config import THRESHOLD_PM10, ALARM_PROB_THRESHOLD  # noqa: E402
    cikti = {
        "aciklama": "Üretim modeli (Erzincan, ertesi gün, 16:00 kararı). Tarayıcıda aynı hesapla çalışır.",
        "esik_pm10": THRESHOLD_PM10, "alarm_esigi": ALARM_PROB_THRESHOLD,
        "model": model_aktar(b), "gunler": gunler,
    }
    a.cikti.write_text(json.dumps(cikti, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{a.cikti}: {a.cikti.stat().st_size / 1e6:.2f} MB, {len(gunler)} gün", file=sys.stderr)


if __name__ == "__main__":
    main()

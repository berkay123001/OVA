"""Günlük PM10'u açıklanabilir etkenlere ayırır ("bugün neden kirli?").

Toplamsal (additive) model: her etken için ayrı bir eğri, günlük PM10 = ortalama + etken katkıları.
Katkılar ilişkiye dayanır; kaynak envanteri ya da nedensellik kanıtı değildir.

Çıktı: web/data/neden.json
Çalıştırma: python model/neden_analizi.py
"""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import RidgeCV
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.preprocessing import SplineTransformer

KOK = Path(__file__).resolve().parent.parent
VERI = KOK / "model" / "data"
CIKTI = KOK / "web" / "data" / "neden.json"

ISTASYON = "Erzincan"
ESIK = 50.0
YAGIS_ESIGI_MM = 1.0
KURU_GUN_TAVANI = 10
ISINMA_TABAN_SICAKLIGI = 15.0
TEST_BASLANGICI = "2026-01-01"
KIS_AYLARI = [11, 12, 1, 2, 3]

# etken -> (sütun, ekranda görünen ad, kimin elinde)
ETKENLER = {
    "kuruluk": ("kuru_gun", "Yağışsız geçen gün sayısı", "doğa (tahmin edilir)"),
    "durgunluk": ("karisim_m", "Havanın sıkışması (karışım yüksekliği)", "doğa (tahmin edilir)"),
    "ruzgar": ("ruzgar", "Rüzgâr", "doğa (tahmin edilir)"),
    "isinma": ("isinma_ihtiyaci", "Isınma ihtiyacı (soğuk)", "insan (ısınma)"),
    "hafta_ici": ("hafta_ici", "Hafta içi hareketliliği", "insan (trafik ve iş)"),
}


def gunluk_tablo() -> pd.DataFrame:
    """Saatlik ölçüm ve hava verisinden günlük etken tablosunu kurar."""
    olcum = pd.read_parquet(VERI / "erzincan_aq_aligned_hourly.parquet")
    olcum["time"] = pd.to_datetime(olcum["time"])
    olcum = olcum[olcum["station_name"] == ISTASYON]
    karisim = pd.read_parquet(VERI / "open_meteo_hist_forecast_hourly.parquet")[["time", "boundary_layer_height"]]
    karisim["time"] = pd.to_datetime(karisim["time"])
    saatlik = olcum.merge(karisim, on="time", how="left").set_index("time")

    gun = saatlik.resample("D").agg(
        pm10=("PM10", "mean"),
        gecerli_saat=("PM10", "count"),
        yagis=("era5_precipitation", "sum"),
        sicaklik=("era5_temperature_2m", "mean"),
        ruzgar=("era5_wind_speed_10m", "mean"),
        karisim_m=("boundary_layer_height", "mean"),
    )
    sayac, kuru = KURU_GUN_TAVANI, []
    for yagisli in gun["yagis"] > YAGIS_ESIGI_MM:
        sayac = 0 if yagisli else min(sayac + 1, KURU_GUN_TAVANI)
        kuru.append(sayac)
    return gun.assign(
        kuru_gun=kuru,
        isinma_ihtiyaci=(ISINMA_TABAN_SICAKLIGI - gun["sicaklik"]).clip(lower=0),
        hafta_ici=(gun.index.dayofweek < 5).astype(float),
    )


def tasarim_matrisi(tablo: pd.DataFrame, donusturuculer: dict | None = None):
    """Her etkeni ayrı bir eğriye (spline) açar; sütun dilimlerini döndürür."""
    parcalar, dilimler, yeni = [], {}, {}
    konum = 0
    for ad, (sutun, _, _) in ETKENLER.items():
        deger = tablo[[sutun]].to_numpy(dtype=float)
        if sutun == "hafta_ici":
            blok = deger
        else:
            donusturucu = (donusturuculer or {}).get(ad) or SplineTransformer(
                n_knots=5, degree=2, extrapolation="constant"
            ).fit(deger)
            yeni[ad] = donusturucu
            blok = donusturucu.transform(deger)
        parcalar.append(blok)
        dilimler[ad] = slice(konum, konum + blok.shape[1])
        konum += blok.shape[1]
    return np.hstack(parcalar), dilimler, (donusturuculer or yeni)


def katkilar(model: RidgeCV, X: np.ndarray, dilimler: dict, X_referans: np.ndarray) -> pd.DataFrame:
    """Her gün için etken katkısı: etkenin o günkü etkisi eksi ortalama etkisi (µg/m³)."""
    sonuc = {}
    for ad, dilim in dilimler.items():
        etki = X[:, dilim] @ model.coef_[dilim]
        sonuc[ad] = etki - (X_referans[:, dilim] @ model.coef_[dilim]).mean()
    return pd.DataFrame(sonuc)


def gun_kaydi(tarih, satir: pd.Series, katki: pd.Series, ortalama: float) -> dict:
    return {
        "tarih": str(pd.Timestamp(tarih).date()),
        "olculen_pm10": round(float(satir["pm10"]), 1),
        "model_aciklamasi": round(float(ortalama + katki.sum()), 1),
        "kosullar": {
            "kuru_gun": int(satir["kuru_gun"]),
            "karisim_m": round(float(satir["karisim_m"])),
            "ruzgar_kmsa": round(float(satir["ruzgar"]), 1),
            "sicaklik_c": round(float(satir["sicaklik"]), 1),
            "hafta_ici": bool(satir["hafta_ici"]),
        },
        "katkilar": {ad: round(float(v), 1) for ad, v in katki.items()},
    }


def main() -> None:
    tablo = gunluk_tablo()
    tablo = tablo[tablo["gecerli_saat"] >= 18].dropna()
    egitim, test = tablo[tablo.index < TEST_BASLANGICI], tablo[tablo.index >= TEST_BASLANGICI]

    X_egitim, dilimler, donusturuculer = tasarim_matrisi(egitim)
    model = RidgeCV(alphas=np.logspace(-2, 3, 20)).fit(X_egitim, egitim["pm10"])
    X_test, _, _ = tasarim_matrisi(test, donusturuculer)
    tahmin_test = model.predict(X_test)

    X_tum, _, _ = tasarim_matrisi(tablo, donusturuculer)
    katki = katkilar(model, X_tum, dilimler, X_egitim).set_index(tablo.index)
    ortalama = float(model.predict(X_egitim).mean())

    kis_asim = tablo[(tablo["pm10"] > ESIK) & tablo.index.month.isin(KIS_AYLARI)].index
    ort_katki = katki.loc[kis_asim].mean()
    arti = ort_katki.clip(lower=0)
    olay = tablo.loc["2024-12-01":"2024-12-09"].index

    cikti = {
        "sema_surumu": "1.0.0",
        "uretilme_zamani": datetime.now().astimezone().isoformat(timespec="seconds"),
        "istasyon": ISTASYON,
        "yontem": "Toplamsal eğri modeli (her etken için ayrı eğri, ridge). Katkılar istatistiksel "
        "ilişkidir; kaynak envanteri ya da nedensellik kanıtı değildir.",
        "basarim": {
            "egitim_gun": int(len(egitim)),
            "test_donemi": f"{TEST_BASLANGICI} sonrası",
            "test_gun": int(len(test)),
            "test_r2": round(float(r2_score(test["pm10"], tahmin_test)), 2),
            "test_mae": round(float(mean_absolute_error(test["pm10"], tahmin_test)), 1),
            "egitim_r2": round(float(model.score(X_egitim, egitim["pm10"])), 2),
        },
        "ortalama_gun_pm10": round(ortalama, 1),
        "etkenler": {ad: {"ad": gorunen, "kimin_elinde": kim} for ad, (_, gorunen, kim) in ETKENLER.items()},
        "kis_asim_gunleri": {
            "gun_sayisi": int(len(kis_asim)),
            "ortalama_pm10": round(float(tablo.loc[kis_asim, "pm10"].mean()), 1),
            "ortalama_katki": {ad: round(float(v), 1) for ad, v in ort_katki.items()},
            "arti_katki_payi_yuzde": {ad: round(float(100 * v / arti.sum())) for ad, v in arti.items()},
        },
        "aralik_2024": [gun_kaydi(t, tablo.loc[t], katki.loc[t], ortalama) for t in olay],
        "son_gunler": [gun_kaydi(t, tablo.loc[t], katki.loc[t], ortalama) for t in tablo.index[-7:]],
    }
    CIKTI.write_text(json.dumps(cikti, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: cikti[k] for k in ("basarim", "ortalama_gun_pm10", "kis_asim_gunleri")}, ensure_ascii=False, indent=1))
    for kayit in cikti["aralik_2024"] + cikti["son_gunler"][-3:]:
        print(kayit["tarih"], kayit["olculen_pm10"], "≈", kayit["model_aciklamasi"], kayit["katkilar"], kayit["kosullar"])


if __name__ == "__main__":
    main()

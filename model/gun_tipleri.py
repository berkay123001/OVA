"""Kış günlerini hava koşuluna göre üç tipe ayırır ve harita/senaryo için veri üretir.

Tipler yalnızca hava koşulundan belirlenir (kirlilik ölçümü kullanılmaz):
  yagisli       : o gün toplam yağış > 1 mm
  kuru_kapali   : en az 3 gündür yağış yok VE havanın karışım yüksekliği < 300 m
  ara           : diğer günler

Çıktı: web/data/gun_tipleri.json
  - tip tanımları ve iki ayrı dönemdeki sınır aşım oranları
  - bütün kış günleri (tip, PM10, karışım yüksekliği, kuru gün sayısı)
  - gerçek senaryo haftaları için saatlik seri (karışım yüksekliği, PM10, rüzgâr)
  - önümüzdeki günlerin tipi (Open-Meteo tahmininden)

Çalıştırma: python model/gun_tipleri.py
"""

from __future__ import annotations

import json
import urllib.request
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd

KOK = Path(__file__).resolve().parent.parent
VERI = KOK / "model" / "data"
CIKTI = KOK / "web" / "data" / "gun_tipleri.json"

ANA, TRAFIK = "Erzincan", "Erzincan - Trafik"
ENLEM, BOYLAM = 39.7433, 39.4953
ESIK = 50.0
KIS_AYLARI = [11, 12, 1, 2, 3]
YAGIS_ESIGI_MM = 1.0
KURU_GUN_ESIGI = 3
KARISIM_ESIGI_M = 300.0
KURU_GUN_TAVANI = 10
ILK_DONEM_SON_KIS = 2024
TAHMIN_ZAMAN_ASIMI_SN = 20

TIPLER = {
    "yagisli": {"ad": "Yağışlı gün", "tanim": "O gün toplam yağış 1 mm'nin üstünde."},
    "ara": {"ad": "Ara gün", "tanim": "Yağış yok; ya yağış yeni kesildi ya da hava yeterince karışıyor."},
    "kuru_kapali": {
        "ad": "Kuru ve kapalı gün",
        "tanim": "En az 3 gündür yağış yok ve hava ovada 300 metrenin altına sıkışmış.",
    },
}
SENARYOLAR = {
    "aralik_2024": {"ad": "Aralık 2024: kapak kapandı", "baslangic": "2024-11-29", "bitis": "2024-12-10"},
}


def tip_belirle(yagis_mm: float, kuru_gun: int, karisim_m: float) -> str:
    if yagis_mm > YAGIS_ESIGI_MM:
        return "yagisli"
    if kuru_gun >= KURU_GUN_ESIGI and karisim_m < KARISIM_ESIGI_M:
        return "kuru_kapali"
    return "ara"


def saatlik_tablo() -> pd.DataFrame:
    olcum = pd.read_parquet(VERI / "erzincan_aq_aligned_hourly.parquet")
    olcum["time"] = pd.to_datetime(olcum["time"])
    ana = olcum[olcum["station_name"] == ANA].set_index("time")
    trafik = olcum[olcum["station_name"] == TRAFIK].set_index("time")["PM10"].rename("pm10_trafik")
    karisim = pd.read_parquet(VERI / "open_meteo_hist_forecast_hourly.parquet")[["time", "boundary_layer_height"]]
    karisim["time"] = pd.to_datetime(karisim["time"])
    tablo = ana[["PM10", "era5_precipitation", "era5_temperature_2m", "era5_wind_speed_10m", "era5_wind_direction_10m"]]
    tablo = tablo.join(trafik).join(karisim.set_index("time"))
    return tablo.rename(
        columns={
            "PM10": "pm10",
            "era5_precipitation": "yagis",
            "era5_temperature_2m": "sicaklik",
            "era5_wind_speed_10m": "ruzgar",
            "era5_wind_direction_10m": "ruzgar_yonu",
            "boundary_layer_height": "karisim_m",
        }
    )


def gunluk_tablo(saatlik: pd.DataFrame) -> pd.DataFrame:
    gun = saatlik.resample("D").agg(
        pm10=("pm10", "mean"),
        gecerli_saat=("pm10", "count"),
        pm10_trafik=("pm10_trafik", "mean"),
        yagis=("yagis", "sum"),
        sicaklik=("sicaklik", "mean"),
        ruzgar=("ruzgar", "mean"),
        karisim_m=("karisim_m", "mean"),
    )
    gun["kuru_gun"] = kuru_gun_say(gun["yagis"])
    gun = gun.dropna(subset=["karisim_m", "yagis"])
    gun["tip"] = [tip_belirle(y, k, b) for y, k, b in zip(gun["yagis"], gun["kuru_gun"], gun["karisim_m"])]
    gun["kis_yili"] = np.where(gun.index.month >= 11, gun.index.year, gun.index.year - 1)
    return gun


def kuru_gun_say(yagis: pd.Series, baslangic: int = KURU_GUN_TAVANI) -> list[int]:
    sayac, sonuc = baslangic, []
    for deger in yagis:
        sayac = 0 if deger > YAGIS_ESIGI_MM else min(sayac + 1, KURU_GUN_TAVANI)
        sonuc.append(sayac)
    return sonuc


def donem_ozeti(gunler: pd.DataFrame) -> dict:
    ozet = {}
    for tip in TIPLER:
        alt = gunler[gunler["tip"] == tip]
        ozet[tip] = {
            "gun": int(len(alt)),
            "ortalama_pm10": round(float(alt["pm10"].mean()), 1) if len(alt) else None,
            "sinir_asim_yuzde": round(float(100 * (alt["pm10"] > ESIK).mean())) if len(alt) else None,
        }
    return ozet


def onumuzdeki_gunler(gecmis_kuru_gun: pd.Series) -> list[dict]:
    """Open-Meteo tahmininden gelecek günlerin tipi. Ağ hatasında boş liste döner."""
    adres = (
        "https://api.open-meteo.com/v1/forecast"
        f"?latitude={ENLEM}&longitude={BOYLAM}&hourly=precipitation,boundary_layer_height"
        "&forecast_days=4&timezone=Europe%2FIstanbul"
    )
    try:
        with urllib.request.urlopen(adres, timeout=TAHMIN_ZAMAN_ASIMI_SN) as cevap:
            saatlik = json.loads(cevap.read().decode("utf-8"))["hourly"]
    except (OSError, KeyError, ValueError):
        return []
    tablo = pd.DataFrame(
        {"yagis": saatlik["precipitation"], "karisim_m": saatlik["boundary_layer_height"]},
        index=pd.to_datetime(saatlik["time"]),
    )
    gun = tablo.resample("D").agg(yagis=("yagis", "sum"), karisim_m=("karisim_m", "mean")).dropna()
    onceki = gecmis_kuru_gun[gecmis_kuru_gun.index < gun.index[0]]
    gun["kuru_gun"] = kuru_gun_say(gun["yagis"], baslangic=int(onceki.iloc[-1]) if len(onceki) else KURU_GUN_TAVANI)
    return [
        {
            "tarih": str(tarih.date()),
            "tip": tip_belirle(satir["yagis"], int(satir["kuru_gun"]), satir["karisim_m"]),
            "yagis_mm": round(float(satir["yagis"]), 1),
            "karisim_m": round(float(satir["karisim_m"])),
            "kuru_gun": int(satir["kuru_gun"]),
        }
        for tarih, satir in gun.iterrows()
    ]


def temiz(deger, hane: int = 1):
    return None if pd.isna(deger) else round(float(deger), hane)


def main() -> None:
    saatlik = saatlik_tablo()
    gunler_tum = gunluk_tablo(saatlik)
    kis = gunler_tum[gunler_tum.index.month.isin(KIS_AYLARI) & (gunler_tum["gecerli_saat"] >= 18)]
    ilk, son = kis[kis["kis_yili"] <= ILK_DONEM_SON_KIS], kis[kis["kis_yili"] > ILK_DONEM_SON_KIS]

    senaryolar = {}
    for kod, bilgi in SENARYOLAR.items():
        dilim = saatlik.loc[bilgi["baslangic"] : bilgi["bitis"] + " 23:00"]
        gun_dilimi = gunler_tum.loc[bilgi["baslangic"] : bilgi["bitis"]]
        senaryolar[kod] = {
            **bilgi,
            "gunler": [
                {"tarih": str(t.date()), "tip": s["tip"], "pm10": temiz(s["pm10"]), "karisim_m": temiz(s["karisim_m"], 0),
                 "kuru_gun": int(s["kuru_gun"]), "yagis_mm": temiz(s["yagis"])}
                for t, s in gun_dilimi.iterrows()
            ],
            "saatlik": [
                {"zaman": t.isoformat(timespec="minutes"), "pm10": temiz(s["pm10"]), "pm10_trafik": temiz(s["pm10_trafik"]),
                 "karisim_m": temiz(s["karisim_m"], 0), "ruzgar_kmsa": temiz(s["ruzgar"]), "ruzgar_yonu": temiz(s["ruzgar_yonu"], 0)}
                for t, s in dilim.iterrows()
            ],
        }

    saat_profili = saatlik[saatlik.index.month.isin(KIS_AYLARI)].join(gunler_tum["tip"].reindex(saatlik.index.normalize()).set_axis(saatlik.index), how="left")
    profil = saat_profili.groupby(["tip", saat_profili.index.hour]).agg(pm10=("pm10", "mean"), karisim_m=("karisim_m", "mean"))

    cikti = {
        "sema_surumu": "1.0.0",
        "uretilme_zamani": datetime.now().astimezone().isoformat(timespec="seconds"),
        "istasyon": ANA,
        "esik_pm10_ugm3": ESIK,
        "aciklama": "Gün tipi yalnızca hava koşulundan belirlenir; kirlilik ölçümü kullanılmaz. Karışım yüksekliği "
        "ve yağış hava modelinden (Open-Meteo/ERA5) gelir, istasyonda ölçülmez.",
        "kurallar": {"yagis_esigi_mm": YAGIS_ESIGI_MM, "kuru_gun_esigi": KURU_GUN_ESIGI, "karisim_esigi_m": KARISIM_ESIGI_M},
        "tipler": TIPLER,
        "sinama": {
            "ilk_donem": {"kislar": "2022-23, 2023-24, 2024-25", "gun": int(len(ilk)), "tipler": donem_ozeti(ilk)},
            "son_donem": {"kislar": "2025-26, 2026-27 (kısmi)", "gun": int(len(son)), "tipler": donem_ozeti(son)},
            "tumu": {"gun": int(len(kis)), "tipler": donem_ozeti(kis)},
        },
        "tipe_gore_saatlik_ortalama": {
            tip: [{"saat": int(saat), "pm10": temiz(s["pm10"]), "karisim_m": temiz(s["karisim_m"], 0)}
                  for saat, s in profil.loc[tip].iterrows()]
            for tip in TIPLER
        },
        "ornek_gunler": {
            tip: [{"tarih": str(t.date()), "pm10": temiz(s["pm10"]), "karisim_m": temiz(s["karisim_m"], 0), "kuru_gun": int(s["kuru_gun"])}
                  for t, s in son[son["tip"] == tip].tail(5).iterrows()]
            for tip in TIPLER
        },
        "kis_gunleri": [
            {"tarih": str(t.date()), "tip": s["tip"], "pm10": temiz(s["pm10"]), "karisim_m": temiz(s["karisim_m"], 0),
             "kuru_gun": int(s["kuru_gun"]), "yagis_mm": temiz(s["yagis"])}
            for t, s in kis.iterrows()
        ],
        "senaryolar": senaryolar,
        "onumuzdeki_gunler": onumuzdeki_gunler(gunler_tum["kuru_gun"]),
    }
    CIKTI.write_text(json.dumps(cikti, ensure_ascii=False), encoding="utf-8")

    for ad, donem in cikti["sinama"].items():
        print(ad, donem["gun"], "gün", {tip: (v["gun"], v["ortalama_pm10"], f"%{v['sinir_asim_yuzde']}") for tip, v in donem["tipler"].items()})
    for gun in senaryolar["aralik_2024"]["gunler"]:
        print(gun)
    print("önümüzdeki günler:", cikti["onumuzdeki_gunler"])
    for tip in TIPLER:
        p = cikti["tipe_gore_saatlik_ortalama"][tip]
        print(tip, "saat 10/16/21 PM10:", p[10]["pm10"], p[16]["pm10"], p[21]["pm10"], "| karışım 05/14:", p[5]["karisim_m"], p[14]["karisim_m"])


if __name__ == "__main__":
    main()

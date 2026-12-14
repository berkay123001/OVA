"""Kirliliğin geldiği yönü ve o yöndeki olası kaynak bölgelerini çıkarır.

Yöntem: her saat için rüzgârın estiği yön ile istasyondaki PM10 eşleştirilir (16 dilim).
Sonra harita verisindeki sanayi yapı kümeleri ve konut yoğunluğu bu dilimlerle karşılaştırılır.

Bulunan şey YÖNdür; adres ya da tek bir tesis değildir (iki istasyon birbirine çok yakın,
rüzgâr verisi hava modelinden geliyor). Çıktılar "olası kaynak bölgesi" olarak etiketlenir.

Çıktı: web/data/kaynak_yonu.json, sunum/grafikler/7-kaynak-yonu.png
Çalıştırma: python model/kaynak_yonu.py
"""

from __future__ import annotations

import json
import math
from datetime import datetime
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from matplotlib.colors import LinearSegmentedColormap
from matplotlib.patches import Wedge
from scipy import ndimage

KOK = Path(__file__).resolve().parent.parent
OLCUM = KOK / "model" / "data" / "erzincan_aq_aligned_hourly.parquet"
BINALAR = KOK / "web" / "data" / "maket" / "binalar.json"
YOLLAR = KOK / "web" / "data" / "maket" / "yollar.json"
CIKTI_JSON = KOK / "web" / "data" / "kaynak_yonu.json"
CIKTI_PNG = KOK / "sunum" / "grafikler" / "7-kaynak-yonu.png"

ISTASYON = "Erzincan"
KIS_AYLARI = [11, 12, 1, 2, 3]
DILIM_SAYISI = 16
DILIM_ACISI = 360 / DILIM_SAYISI
YON_ADLARI = ["K", "KKD", "KD", "DKD", "D", "DGD", "GD", "GGD", "G", "GGB", "GB", "BGB", "B", "BKB", "KB", "KKB"]
EN_AZ_SAAT = 150
YARICAP_M = 6000
HUCRE_M = 500
SANAYI_TIPI = 2
SANAYI_HUCRE_ESIGI_M2 = 6000
KUME_EN_AZ_ALAN_M2 = 20000
KUME_EN_AZ_UZAKLIK_M = 1000  # istasyonun dibindeki küme yönle ayırt edilemez
HARITA_YARICAP_M = 5200


def dilim_no(aci_derece) -> np.ndarray:
    return (((np.asarray(aci_derece) + DILIM_ACISI / 2) % 360) // DILIM_ACISI).astype(int)


def ruzgar_gulu() -> pd.DataFrame:
    """Rüzgârın estiği yöne göre kış saatlerinin kirlilik özeti."""
    veri = pd.read_parquet(OLCUM)
    veri["time"] = pd.to_datetime(veri["time"])
    kis = veri[(veri["station_name"] == ISTASYON) & veri["time"].dt.month.isin(KIS_AYLARI)].copy()
    kis = kis.dropna(subset=["PM10", "era5_wind_direction_10m"])
    kis["dilim"] = dilim_no(kis["era5_wind_direction_10m"])
    ust_ceyrek = kis["PM10"].quantile(0.75)
    aksam = kis[kis["time"].dt.hour.between(19, 23)]
    tablo = kis.groupby("dilim").agg(
        saat=("PM10", "size"),
        pm10=("PM10", "mean"),
        no2=("NO2", "mean"),
        so2=("SO2", "mean"),
        ust_ceyrek_orani=("PM10", lambda s: 100 * (s > ust_ceyrek).mean()),
    )
    tablo["pm10_aksam"] = aksam.groupby("dilim")["PM10"].mean()
    tablo = tablo.reindex(range(DILIM_SAYISI))
    tablo.attrs.update(genel_ort=float(kis["PM10"].mean()), toplam_saat=int(len(kis)), ust_ceyrek=float(ust_ceyrek))
    return tablo


def bina_tablosu() -> pd.DataFrame:
    """Bina merkezleri, taban alanı, kat sayısı ve sanayi işareti (köken = ana istasyon)."""
    kayitlar = []
    for bina in json.loads(BINALAR.read_text(encoding="utf-8")):
        dogu, kuzey = np.array(bina["p"][0::2]), np.array(bina["p"][1::2])
        alan = abs(np.dot(dogu, np.roll(kuzey, -1)) - np.dot(kuzey, np.roll(dogu, -1))) / 2
        kayitlar.append((dogu.mean(), kuzey.mean(), alan, max(bina.get("k") or 1, 1), bina.get("t") == SANAYI_TIPI))
    tablo = pd.DataFrame(kayitlar, columns=["dogu", "kuzey", "alan", "kat", "sanayi"])
    tablo["uzaklik"] = np.hypot(tablo["dogu"], tablo["kuzey"])
    tablo["yon"] = np.degrees(np.arctan2(tablo["dogu"], tablo["kuzey"])) % 360
    return tablo[tablo["uzaklik"] <= YARICAP_M]


def sanayi_kumeleri(binalar: pd.DataFrame) -> list[dict]:
    """Sanayi yapılarını ızgarada toplayıp bitişik hücreleri kümeler."""
    sanayi = binalar[binalar["sanayi"]]
    kenar = np.arange(-YARICAP_M, YARICAP_M + HUCRE_M, HUCRE_M)
    izgara, _, _ = np.histogram2d(sanayi["dogu"], sanayi["kuzey"], bins=[kenar, kenar], weights=sanayi["alan"])
    etiket, adet = ndimage.label(izgara >= SANAYI_HUCRE_ESIGI_M2, structure=np.ones((3, 3)))
    hucre_x = np.digitize(sanayi["dogu"], kenar) - 1
    hucre_y = np.digitize(sanayi["kuzey"], kenar) - 1
    kume_no = etiket[np.clip(hucre_x, 0, etiket.shape[0] - 1), np.clip(hucre_y, 0, etiket.shape[1] - 1)]
    kumeler = []
    for no in range(1, adet + 1):
        uye = sanayi[kume_no == no]
        if uye["alan"].sum() < KUME_EN_AZ_ALAN_M2:
            continue
        dogu = float(np.average(uye["dogu"], weights=uye["alan"]))
        kuzey = float(np.average(uye["kuzey"], weights=uye["alan"]))
        if math.hypot(dogu, kuzey) < KUME_EN_AZ_UZAKLIK_M:
            continue
        kumeler.append(
            {
                "dogu_m": round(dogu),
                "kuzey_m": round(kuzey),
                "uzaklik_m": round(math.hypot(dogu, kuzey)),
                "yon_derece": round(math.degrees(math.atan2(dogu, kuzey)) % 360),
                "bina_sayisi": int(len(uye)),
                "taban_alani_ha": round(float(uye["alan"].sum()) / 1e4, 1),
                "yaricap_m": round(float(np.hypot(uye["dogu"] - dogu, uye["kuzey"] - kuzey).max()) + 150),
            }
        )
    kumeler.sort(key=lambda k: -k["taban_alani_ha"])
    for sira, kume in enumerate(kumeler):
        kume["kod"] = chr(ord("A") + sira)
    return kumeler


def ciz(gul: pd.DataFrame, binalar: pd.DataFrame, kumeler: list[dict]) -> None:
    murekkep, ikincil = "#191919", "#666666"
    renkler = LinearSegmentedColormap.from_list("mavi", ["#cce3fd", "#519ced", "#0e3d7e"])
    en_az, en_cok = gul["pm10"].min(), gul["pm10"].max()
    plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 12, "text.color": murekkep})
    fig, eksen = plt.subplots(figsize=(10.5, 9), dpi=160)

    for no, satir in gul.iterrows():
        if not np.isfinite(satir["pm10"]) or satir["saat"] < EN_AZ_SAAT:
            continue
        orta = 90 - no * DILIM_ACISI
        oran = (satir["pm10"] - en_az) / (en_cok - en_az)
        eksen.add_patch(
            Wedge((0, 0), HARITA_YARICAP_M, orta - DILIM_ACISI / 2, orta + DILIM_ACISI / 2,
                  facecolor=renkler(oran), edgecolor="white", linewidth=1.5, alpha=0.55, zorder=1)
        )
        aci = math.radians(no * DILIM_ACISI)
        eksen.text(math.sin(aci) * HARITA_YARICAP_M * 1.07, math.cos(aci) * HARITA_YARICAP_M * 1.07,
                   f"{YON_ADLARI[no]}\n{satir['pm10']:.0f}", ha="center", va="center", fontsize=10.5,
                   fontweight="bold" if oran > 0.75 else "normal", color=murekkep if oran > 0.75 else ikincil)

    konut, sanayi = binalar[~binalar["sanayi"]], binalar[binalar["sanayi"]]
    eksen.scatter(konut["dogu"], konut["kuzey"], s=0.5, color="#3a3a3a", alpha=0.5, linewidths=0, zorder=2)
    eksen.scatter(sanayi["dogu"], sanayi["kuzey"], s=5, color="#f47230", alpha=0.9, linewidths=0, zorder=3)
    for kume in kumeler:
        eksen.add_patch(plt.Circle((kume["dogu_m"], kume["kuzey_m"]), kume["yaricap_m"], fill=False,
                                   edgecolor="#f47230", linewidth=2, zorder=4))
        eksen.text(kume["dogu_m"], kume["kuzey_m"] + kume["yaricap_m"] + 110, kume["kod"], ha="center", va="bottom",
                   fontsize=13, fontweight="bold", color=murekkep, zorder=5,
                   bbox={"facecolor": "white", "edgecolor": "#f47230", "boxstyle": "round,pad=0.25"})
    eksen.plot(0, 0, marker="o", markersize=11, color="white", markeredgecolor=murekkep, markeredgewidth=2.5, zorder=6)
    eksen.text(160, -260, "ölçüm\nistasyonu", fontsize=9.5, color=murekkep, zorder=6,
               bbox={"facecolor": "white", "edgecolor": "none", "alpha": 0.8, "pad": 1.5})

    sinir = HARITA_YARICAP_M * 1.2
    eksen.set_xlim(-sinir, sinir)
    eksen.set_ylim(-sinir, sinir)
    eksen.set_aspect("equal")
    eksen.axis("off")
    fig.suptitle("Kirlilik Erzincan'a hangi yönden geliyor?", x=0.03, ha="left", fontsize=18, fontweight="bold")
    fig.text(0.03, 0.945, "Dilim rengi ve sayı: rüzgâr o yönden estiğinde istasyondaki ortalama PM10 (koyu = daha kirli).\n"
             "Turuncu: sanayi yapıları ve kümeleri (A, B) · gri: diğer binalar", fontsize=10.5, color=ikincil, va="top")
    fig.text(0.03, 0.02, f"Erzincan ana istasyon · kış saatleri (Kasım–Mart) 2023–2026, {gul.attrs['toplam_saat']:,} saat".replace(",", ".")
             + " · rüzgâr yönü: ERA5 hava modeli\nBinalar: Microsoft/OSM · analiz yön gösterir, tek bir tesisi ya da adresi kanıtlamaz",
             fontsize=9, color=ikincil)
    fig.subplots_adjust(left=0.02, right=0.98, top=0.9, bottom=0.06)
    CIKTI_PNG.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(CIKTI_PNG)
    plt.close(fig)


def main() -> None:
    gul = ruzgar_gulu()
    binalar = bina_tablosu()
    kumeler = sanayi_kumeleri(binalar)
    genel = gul.attrs["genel_ort"]

    binalar = binalar.assign(dilim=dilim_no(binalar["yon"]), kat_alani=binalar["alan"] * binalar["kat"])
    konut_payi = binalar[~binalar["sanayi"]].groupby("dilim")["kat_alani"].sum()
    konut_payi = (100 * konut_payi / konut_payi.sum()).reindex(range(DILIM_SAYISI)).fillna(0)
    sanayi_payi = binalar[binalar["sanayi"]].groupby("dilim")["alan"].sum()
    sanayi_payi = (100 * sanayi_payi / sanayi_payi.sum()).reindex(range(DILIM_SAYISI)).fillna(0)

    dilimler = []
    for no, satir in gul.iterrows():
        dilimler.append(
            {
                "yon": YON_ADLARI[no],
                "merkez_derece": no * DILIM_ACISI,
                "saat": int(satir["saat"]) if np.isfinite(satir["saat"]) else 0,
                "pm10": round(float(satir["pm10"]), 1),
                "pm10_aksam": round(float(satir["pm10_aksam"]), 1),
                "no2": round(float(satir["no2"]), 1),
                "so2": round(float(satir["so2"]), 1),
                "en_kirli_ceyrek_orani": round(float(satir["ust_ceyrek_orani"]), 1),
                "konut_kat_alani_payi": round(float(konut_payi[no]), 1),
                "sanayi_alani_payi": round(float(sanayi_payi[no]), 1),
            }
        )
    for kume in kumeler:
        satir = gul.loc[int(dilim_no(kume["yon_derece"]))]
        kume.update(
            yon=YON_ADLARI[int(dilim_no(kume["yon_derece"]))],
            o_yonden_esince_pm10=round(float(satir["pm10"]), 1),
            genel_ortalamaya_fark=round(float(satir["pm10"] - genel), 1),
            o_yonden_esince_no2=round(float(satir["no2"]), 1),
            o_yonden_esince_so2=round(float(satir["so2"]), 1),
        )

    gecerli = gul[gul["saat"] >= EN_AZ_SAAT]
    iliski = {
        "pm10_ile_konut_payi": round(float(np.corrcoef(gecerli["pm10"], konut_payi[gecerli.index])[0, 1]), 2),
        "pm10_ile_sanayi_payi": round(float(np.corrcoef(gecerli["pm10"], sanayi_payi[gecerli.index])[0, 1]), 2),
    }
    cikti = {
        "sema_surumu": "1.0.0",
        "uretilme_zamani": datetime.now().astimezone().isoformat(timespec="seconds"),
        "istasyon": ISTASYON,
        "yontem": "Rüzgâr yönüne göre koşullu ortalama (16 dilim). Rüzgâr yönü ERA5 hava modelinden; "
        "sanayi yapıları harita verisinden. Yön gösterir; tek bir tesisi ya da adresi kanıtlamaz.",
        "donem": "kış saatleri (Kasım–Mart), 2023–2026",
        "toplam_saat": gul.attrs["toplam_saat"],
        "genel_ortalama_pm10": round(genel, 1),
        "dilimler": dilimler,
        "dilim_iliskisi": iliski,
        "sanayi_kumeleri": kumeler,
    }
    CIKTI_JSON.write_text(json.dumps(cikti, ensure_ascii=False, indent=2), encoding="utf-8")
    ciz(gul, binalar, kumeler)

    print("genel ort", round(genel, 1), "| saat", gul.attrs["toplam_saat"], "| ilişki", iliski)
    print(pd.DataFrame(dilimler).drop(columns=["merkez_derece"]).to_string(index=False))
    print(pd.DataFrame(kumeler).to_string(index=False))


if __name__ == "__main__":
    main()

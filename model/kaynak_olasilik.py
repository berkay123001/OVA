"""Olası kaynak bölgesi haritası: rüzgâr yönü kanıtı x konut yoğunluğu.

Her 300 m'lik hücre için göreli olasılık:
    yön kanıtı (o yönden esince PM10 - en temiz yönün PM10'u)
  x hücredeki konut kat alanı (salım konutla orantılı varsayımı)
  / (uzaklık + 300 m)          (yakın kaynak daha çok etkiler varsayımı)

Bu bir çıkarım haritasıdır; ölçüm değildir. Varsayımlar çıktıda yazılıdır.

Çıktı: web/data/kaynak_olasilik.json, sunum/grafikler/8-kaynak-olasilik.png
Çalıştırma: python model/kaynak_olasilik.py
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

KOK = Path(__file__).resolve().parent.parent
OLCUM = KOK / "model" / "data" / "erzincan_aq_aligned_hourly.parquet"
BINALAR = KOK / "web" / "data" / "maket" / "binalar.json"
NOKTALAR = KOK / "web" / "data" / "noktalar.geojson"
META = KOK / "web" / "data" / "maket" / "meta.json"
CIKTI_JSON = KOK / "web" / "data" / "kaynak_olasilik.json"
CIKTI_PNG = KOK / "sunum" / "grafikler" / "8-kaynak-olasilik.png"

ISTASYON = "Erzincan"
KIS_AYLARI = [11, 12, 1, 2, 3]
ACI_ADIMI = 10
EN_AZ_SAAT = 120
HUCRE_M = 300
YARICAP_M = 5000
UZAKLIK_YUMUSATMA_M = 300
SANAYI_TIPI = 2
CEKIRDEK_PAYI = 0.5
EGITIM_SON_KIS = 2024


def yon_egrisi(veri: pd.DataFrame) -> pd.Series:
    """10 derecelik dilimlerde ortalama PM10 (komşu dilimlerle yumuşatılmış, dairesel)."""
    dilim = (veri["era5_wind_direction_10m"] // ACI_ADIMI * ACI_ADIMI % 360).astype(int)
    ozet = veri.groupby(dilim)["PM10"].agg(["size", "mean"]).reindex(range(0, 360, ACI_ADIMI))
    ort = ozet["mean"].where(ozet["size"] >= EN_AZ_SAAT).interpolate(limit_direction="both")
    uc = pd.concat([ort.iloc[-1:], ort, ort.iloc[:1]]).rolling(3, center=True).mean().iloc[1:-1]
    uc.index = ort.index
    return uc


def kis_saatleri() -> pd.DataFrame:
    veri = pd.read_parquet(OLCUM)
    veri["time"] = pd.to_datetime(veri["time"])
    kis = veri[(veri["station_name"] == ISTASYON) & veri["time"].dt.month.isin(KIS_AYLARI)]
    kis = kis.dropna(subset=["PM10", "era5_wind_direction_10m"]).copy()
    kis["kis_yili"] = np.where(kis["time"].dt.month >= 11, kis["time"].dt.year, kis["time"].dt.year - 1)
    return kis


def konut_izgarasi():
    """Hücre başına konut kat alanı (m²); köken ana istasyon."""
    dogu, kuzey, kat_alani = [], [], []
    for bina in json.loads(BINALAR.read_text(encoding="utf-8")):
        if bina.get("t") == SANAYI_TIPI:
            continue
        x, y = np.array(bina["p"][0::2]), np.array(bina["p"][1::2])
        alan = abs(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1))) / 2
        dogu.append(x.mean())
        kuzey.append(y.mean())
        kat_alani.append(alan * max(bina.get("k") or 1, 1))
    kenar = np.arange(-YARICAP_M, YARICAP_M + HUCRE_M, HUCRE_M)
    izgara, _, _ = np.histogram2d(dogu, kuzey, bins=[kenar, kenar], weights=kat_alani)
    merkez = (kenar[:-1] + kenar[1:]) / 2
    return izgara, merkez, kenar, np.array(dogu), np.array(kuzey)


def olasilik_haritasi(egri: pd.Series, konut: np.ndarray, merkez: np.ndarray) -> np.ndarray:
    X, Y = np.meshgrid(merkez, merkez, indexing="ij")
    uzaklik = np.hypot(X, Y)
    yon = (np.degrees(np.arctan2(X, Y)) % 360 // ACI_ADIMI * ACI_ADIMI).astype(int)
    kanit = (egri - egri.min()).reindex(range(0, 360, ACI_ADIMI)).to_numpy()[yon // ACI_ADIMI]
    agirlik = kanit * konut / (uzaklik + UZAKLIK_YUMUSATMA_M)
    agirlik[uzaklik > YARICAP_M] = 0
    return agirlik / agirlik.sum()


def cekirdek_maskesi(olasilik: np.ndarray) -> np.ndarray:
    """Toplam olasılığın yarısını taşıyan en küçük hücre kümesi."""
    sirali = np.sort(olasilik.ravel())[::-1]
    esik = sirali[np.searchsorted(np.cumsum(sirali), CEKIRDEK_PAYI)]
    return olasilik >= esik


def yakin_yerler(maske: np.ndarray, olasilik: np.ndarray, kenar: np.ndarray) -> list[dict]:
    """Çekirdek alanın içindeki adı bilinen yerler (yön tarifi için işaret noktaları)."""
    boylam0, enlem0 = json.loads(META.read_text(encoding="utf-8"))["koken"]
    m_enlem = 111_320.0
    m_boylam = m_enlem * math.cos(math.radians(enlem0))
    yerler = []
    for oge in json.loads(NOKTALAR.read_text(encoding="utf-8"))["features"]:
        if oge["geometry"]["type"] != "Point" or not oge["properties"].get("ad"):
            continue
        boylam, enlem = oge["geometry"]["coordinates"][:2]
        dogu, kuzey = (boylam - boylam0) * m_boylam, (enlem - enlem0) * m_enlem
        i, j = np.digitize(dogu, kenar) - 1, np.digitize(kuzey, kenar) - 1
        if 0 <= i < maske.shape[0] and 0 <= j < maske.shape[1] and maske[i, j]:
            yerler.append(
                {
                    "ad": oge["properties"]["ad"],
                    "tur": oge["properties"].get("alt_tur"),
                    "dogu_m": round(dogu),
                    "kuzey_m": round(kuzey),
                    "hucre_olasiligi_yuzde": round(float(100 * olasilik[i, j]), 2),
                }
            )
    return sorted(yerler, key=lambda y: -y["hucre_olasiligi_yuzde"])


def ciz(olasilik, maske, merkez, kenar, bina_dogu, bina_kuzey, yerler, ozet) -> None:
    murekkep, ikincil = "#191919", "#666666"
    renk = LinearSegmentedColormap.from_list("mavi", ["#ffffff", "#9dc8f7", "#2370cd", "#0e3d7e"])
    plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 12, "text.color": murekkep})
    fig, eksen = plt.subplots(figsize=(10.5, 9.2), dpi=160)
    eksen.pcolormesh(kenar, kenar, olasilik.T * 100, cmap=renk, shading="flat", zorder=1)
    eksen.scatter(bina_dogu, bina_kuzey, s=0.4, color="#3a3a3a", alpha=0.35, linewidths=0, zorder=2)
    eksen.contour(merkez, merkez, maske.T.astype(float), levels=[0.5], colors="#f47230", linewidths=2.2, zorder=3)
    etiketli = []
    for yer in yerler:
        if any(math.hypot(yer["dogu_m"] - e["dogu_m"], yer["kuzey_m"] - e["kuzey_m"]) < 650 for e in etiketli):
            continue
        etiketli.append(yer)
        if len(etiketli) == 3:
            break
    for yer in etiketli:
        eksen.plot(yer["dogu_m"], yer["kuzey_m"], marker="o", markersize=5, color="white",
                   markeredgecolor=murekkep, markeredgewidth=1.3, zorder=5)
        eksen.annotate(yer["ad"], (yer["dogu_m"], yer["kuzey_m"]), xytext=(8, 6), textcoords="offset points",
                       fontsize=8.5, zorder=6, bbox={"facecolor": "white", "edgecolor": "none", "alpha": 0.85, "pad": 1.2})
    eksen.plot(0, 0, marker="o", markersize=11, color="white", markeredgecolor=murekkep, markeredgewidth=2.5, zorder=6)
    eksen.annotate("ölçüm istasyonu", (0, 0), xytext=(10, -14), textcoords="offset points", fontsize=9.5, zorder=6,
                   bbox={"facecolor": "white", "edgecolor": "none", "alpha": 0.85, "pad": 1.2})
    for uzaklik in (1000, 2000, 3000, 4000):
        eksen.add_patch(plt.Circle((0, 0), uzaklik, fill=False, edgecolor="#c2c2c2", linewidth=0.7, zorder=2))
        eksen.text(0, -uzaklik - 60, f"{uzaklik // 1000} km", ha="center", va="top", fontsize=8, color=ikincil)
    eksen.set_xlim(-4600, 4600)
    eksen.set_ylim(-4600, 4600)
    eksen.set_aspect("equal")
    eksen.axis("off")
    fig.suptitle("Kirliliğin en olası kaynak bölgesi", x=0.03, ha="left", fontsize=18, fontweight="bold")
    fig.text(0.03, 0.945, f"Koyu mavi = daha yüksek olasılık. Turuncu çizgi: toplam olasılığın yarısını taşıyan alan "
             f"({str(ozet['cekirdek_alan_km2']).replace('.', ',')} km², yerleşik alanın %{ozet['cekirdek_alan_payi_yuzde']}'i).\n"
             f"Tepe yön {ozet['tepe_yon_derece']}° (kuzeybatı) · gri noktalar: binalar · üst = kuzey",
             fontsize=10.5, color=ikincil, va="top")
    fig.text(0.03, 0.02, "Çıkarım haritasıdır, ölçüm değildir. Yöntem: rüzgâr yönüne göre PM10 (kış saatleri, ERA5 yönü) "
             "x konut kat alanı ÷ uzaklık.\nVarsayım: salım konut yoğunluğuyla orantılı, yakın kaynak daha etkili. "
             "Adres ya da tek bir yapıyı göstermez.", fontsize=9, color=ikincil)
    fig.subplots_adjust(left=0.02, right=0.98, top=0.9, bottom=0.07)
    fig.savefig(CIKTI_PNG)
    plt.close(fig)


def main() -> None:
    kis = kis_saatleri()
    egri = yon_egrisi(kis)
    konut, merkez, kenar, bina_dogu, bina_kuzey = konut_izgarasi()
    olasilik = olasilik_haritasi(egri, konut, merkez)
    maske = cekirdek_maskesi(olasilik)
    yerler = yakin_yerler(maske, olasilik, kenar)

    # sınama: haritayı yalnızca ilk kışlarla kur, son kışlarla kurulanla karşılaştır
    erken = olasilik_haritasi(yon_egrisi(kis[kis["kis_yili"] <= EGITIM_SON_KIS]), konut, merkez)
    gec = olasilik_haritasi(yon_egrisi(kis[kis["kis_yili"] > EGITIM_SON_KIS]), konut, merkez)
    maske_erken, maske_gec = cekirdek_maskesi(erken), cekirdek_maskesi(gec)
    ortak = (maske_erken & maske_gec).sum() / (maske_erken | maske_gec).sum()

    X, Y = np.meshgrid(merkez, merkez, indexing="ij")
    yon = np.degrees(np.arctan2(X, Y)) % 360
    yerlesik = (konut > 0) & (np.hypot(X, Y) <= YARICAP_M)
    hucre_km2 = (HUCRE_M / 1000) ** 2
    ozet = {
        "tepe_yon_derece": int(egri.idxmax()),
        "tepe_pm10": round(float(egri.max()), 1),
        "en_temiz_yon_derece": int(egri.idxmin()),
        "en_temiz_pm10": round(float(egri.min()), 1),
        "cekirdek_alan_km2": round(float(maske.sum() * hucre_km2), 1),
        "yerlesik_alan_km2": round(float(yerlesik.sum() * hucre_km2), 1),
        "cekirdek_alan_payi_yuzde": round(float(100 * maske.sum() / yerlesik.sum())),
        "kuzeybati_ceyregi_olasilik_payi_yuzde": round(float(100 * olasilik[(yon >= 270) | (yon < 0)].sum())),
        "dar_dilim_300_340_olasilik_payi_yuzde": round(float(100 * olasilik[(yon >= 300) & (yon < 340)].sum())),
        "cekirdek_agirlik_merkezi": {
            "dogu_m": round(float((X * olasilik)[maske].sum() / olasilik[maske].sum())),
            "kuzey_m": round(float((Y * olasilik)[maske].sum() / olasilik[maske].sum())),
        },
        "iki_donem_cekirdek_ortusme_orani": round(float(ortak), 2),
    }
    hucreler = [
        {"dogu_m": round(float(X[i, j])), "kuzey_m": round(float(Y[i, j])), "olasilik_yuzde": round(float(100 * olasilik[i, j]), 3),
         "cekirdek": bool(maske[i, j])}
        for i, j in zip(*np.nonzero(olasilik > 0))
    ]
    cikti = {
        "sema_surumu": "1.0.0",
        "uretilme_zamani": datetime.now().astimezone().isoformat(timespec="seconds"),
        "istasyon": ISTASYON,
        "aciklama": "Çıkarım haritası; ölçüm değildir. Adres ya da tek bir yapıyı göstermez.",
        "varsayimlar": [
            "Salım, hücredeki konut kat alanıyla orantılıdır.",
            f"Etki uzaklıkla azalır: 1 / (uzaklık + {UZAKLIK_YUMUSATMA_M} m).",
            "Rüzgâr yönü ERA5 hava modelinden alınmıştır; ova içindeki yerel akışları tam yansıtmayabilir.",
        ],
        "hucre_m": HUCRE_M,
        "ozet": ozet,
        "yon_egrisi_pm10": {str(k): round(float(v), 1) for k, v in egri.items()},
        "cekirdekteki_adli_yerler": yerler[:12],
        "hucreler": hucreler,
    }
    # senaryolar: aynı yöntem, farklı koşullardaki saatlerle
    saat = kis["time"].dt.hour
    gun_ort = kis.groupby(kis["time"].dt.normalize())["PM10"].transform("mean")
    kosullar = {
        "aksam": ("Akşam 19–23", saat >= 19),
        "gece": ("Gece 00–06", saat <= 6),
        "sabah": ("Sabah 07–12", saat.between(7, 12)),
        "ogleden_sonra": ("Öğleden sonra 13–18", saat.between(13, 18)),
        "kirli_gunler": ("Sınırın aşıldığı günler", gun_ort > 50),
        "temiz_gunler": ("Sınırın altındaki günler", gun_ort <= 50),
    }
    bina_i = np.clip(np.digitize(bina_dogu, kenar) - 1, 0, maske.shape[0] - 1)
    bina_j = np.clip(np.digitize(bina_kuzey, kenar) - 1, 0, maske.shape[1] - 1)
    ozet["cekirdekteki_bina_sayisi"] = int(maske[bina_i, bina_j].sum())
    senaryolar = {}
    for kod, (ad, secim) in kosullar.items():
        alt = kis[secim.to_numpy()]
        alt_egri = yon_egrisi(alt)
        alt_olasilik = olasilik_haritasi(alt_egri, konut, merkez)
        alt_maske = cekirdek_maskesi(alt_olasilik)
        senaryolar[kod] = {
            "ad": ad,
            "saat_sayisi": int(len(alt)),
            "ortalama_pm10": round(float(alt["PM10"].mean()), 1),
            "tepe_yon_derece": int(alt_egri.idxmax()),
            "tepe_pm10": round(float(alt_egri.max()), 1),
            "en_temiz_pm10": round(float(alt_egri.min()), 1),
            "cekirdek_alan_km2": round(float(alt_maske.sum() * hucre_km2), 1),
            "genel_cekirdekle_ortusme": round(float((alt_maske & maske).sum() / (alt_maske | maske).sum()), 2),
            "cekirdek_agirlik_merkezi": {
                "dogu_m": round(float((X * alt_olasilik)[alt_maske].sum() / alt_olasilik[alt_maske].sum())),
                "kuzey_m": round(float((Y * alt_olasilik)[alt_maske].sum() / alt_olasilik[alt_maske].sum())),
            },
            "hucreler": [
                {"dogu_m": round(float(X[i, j])), "kuzey_m": round(float(Y[i, j])),
                 "olasilik_yuzde": round(float(100 * alt_olasilik[i, j]), 3), "cekirdek": bool(alt_maske[i, j])}
                for i, j in zip(*np.nonzero(alt_olasilik > 0.0005))
            ],
        }
    cikti["senaryolar"] = senaryolar
    cikti["ozet"] = ozet
    CIKTI_JSON.write_text(json.dumps(cikti, ensure_ascii=False), encoding="utf-8")
    for kod, sen in senaryolar.items():
        print(kod, {k: v for k, v in sen.items() if k != "hucreler"})
    ciz(olasilik, maske, merkez, kenar, bina_dogu, bina_kuzey, yerler, ozet)
    print(json.dumps(ozet, ensure_ascii=False, indent=1))
    for yer in yerler[:8]:
        print(yer)


if __name__ == "__main__":
    main()

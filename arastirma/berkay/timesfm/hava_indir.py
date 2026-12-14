"""Erzincan için günlük hava tablosu: gözlem (ERA5) + gerçek önceden-tahminler (Previous Runs, 1-3 gün önce yapılmış).

Çıktı: hava_erzincan.parquet -> sütunlar: <değişken>_gozlem, <değişken>_t1, _t2, _t3 (tN = hedef günden N gün önce yapılan tahmin)
"""
import sys

import pandas as pd
import requests

ENLEM, BOYLAM = 39.7433, 39.4953
DEG = ["temperature_2m", "wind_speed_10m", "precipitation", "boundary_layer_height", "relative_humidity_2m", "surface_pressure"]
TOPLA = {"precipitation": "sum"}


def cek(url, hourly, bas, son):
    r = requests.get(url, params={"latitude": ENLEM, "longitude": BOYLAM, "start_date": bas, "end_date": son,
                                  "hourly": ",".join(hourly), "timezone": "Europe/Istanbul"}, timeout=120)
    r.raise_for_status()
    h = pd.DataFrame(r.json()["hourly"])
    h["time"] = pd.to_datetime(h["time"])
    return h.set_index("time")


def gunluk(h, ek):
    parca = {}
    for d in DEG:
        kol = [c for c in h.columns if c == d or c.startswith(d + "_previous")]
        for c in kol:
            ad = d + ("_gozlem" if ek == "gozlem" else ("_t0" if c == d else "_t" + c[-1]))
            parca[ad] = h[c].resample("D").agg(TOPLA.get(d, "mean"))
            if d in ("temperature_2m", "wind_speed_10m", "boundary_layer_height"):
                parca[ad.replace(d, d + "_min")] = h[c].resample("D").min()
    return pd.DataFrame(parca)


goz = gunluk(cek("https://archive-api.open-meteo.com/v1/archive", DEG, "2019-01-01", "2026-12-13"), "gozlem")
onc_kol = [f"{d}_previous_day{k}" for d in DEG for k in (1, 2, 3)] + DEG
parcalar = []
for bas, son in [("2024-01-01", "2024-12-31"), ("2025-01-01", "2025-12-31"), ("2026-01-01", "2026-12-16")]:
    parcalar.append(cek("https://previous-runs-api.open-meteo.com/v1/forecast", onc_kol, bas, son))
onc = gunluk(pd.concat(parcalar), "tahmin")
tum = goz.join(onc, how="outer")
tum.to_parquet(sys.argv[1])
print(tum.shape, tum.index.min(), tum.index.max())
print(tum.notna().mean().round(2).to_string())

"""Erzincan: TimesFM 3.0'a hava tahmini vererek (eğitimsiz ya da ince ayarlı) d+1..d+3 PM10 tahmini.

Karar anı D gün sonu. Gelecek günlerin havası: hedef günden h gün önce yapılmış gerçek tahmin (_t{h}).
Kullanım: tahmin_hava.py <veri_dizini> <hava.parquet> <gemini.csv> [--agirlik YOL]
"""
import argparse

import numpy as np
import pandas as pd
import torch
from timesfm3 import ModelConfig, TimesFM3Evaluator

ap = argparse.ArgumentParser()
ap.add_argument("veri")
ap.add_argument("hava")
ap.add_argument("gemini")
ap.add_argument("--agirlik", default=None)
ap.add_argument("--baglam", type=int, default=512)
ap.add_argument("--cikti", default=None)
a = ap.parse_args()
H, C = 3, a.baglam
DEG = ["temperature_2m", "temperature_2m_min", "wind_speed_10m", "wind_speed_10m_min", "precipitation",
       "relative_humidity_2m", "surface_pressure"]

pm = pd.read_parquet(f"{a.veri}/pm10.parquet")
meta = pd.read_parquet(f"{a.veri}/istasyonlar.parquet").set_index("id")
hava = pd.read_parquet(a.hava).reindex(pm.index)
no2t, so2t = pd.read_parquet(f"{a.veri}/no2.parquet"), pd.read_parquet(f"{a.veri}/so2.parquet")
adlar = {c: meta.loc[c, "ad"] for c in pm.columns if meta.loc[c, "ad"] in ("Erzincan", "Erzincan - Trafik")}
gun = pm.index
i0, i1 = gun.get_loc(pd.Timestamp("2024-12-31")), gun.get_loc(pd.Timestamp("2026-12-12"))
goz = np.stack([hava[d + "_gozlem"].to_numpy(np.float32) for d in DEG])  # (değişken, gün)
tah = {k: np.stack([hava[f"{d}_t{k}"].to_numpy(np.float32) for d in DEG]) for k in (1, 2, 3)}

f = TimesFM3Evaluator(ModelConfig(checkpoint_path="google/timesfm-3.0-pytorch", per_core_batch_size=64, device="cuda"))
if a.agirlik:
    f.model.load_state_dict(torch.load(a.agirlik, map_location="cuda"))
    f.model.eval()

kayit, ctxs, pf_tahmin, pf_gozlem, po_list = [], [], [], [], []
for c, ad in adlar.items():
    x = pm[c].to_numpy(np.float32)
    diger = [k for k in adlar if k != c][0]
    ek = np.stack([no2t[c].to_numpy(np.float32), so2t[c].to_numpy(np.float32), pm[diger].to_numpy(np.float32)])
    for t in range(i0, i1 + 1):
        ctx = x[max(0, t + 1 - C): t + 1]
        y = x[t + 1: t + 1 + H]
        if len(y) < H or np.isnan(ctx[-1]) or np.isnan(ctx[-90:]).mean() > 0.4 or np.isnan(y).all():
            continue
        gecmis = goz[:, t + 1 - len(ctx): t + 1]
        gelecek = np.stack([tah[h][:, t + h] for h in (1, 2, 3)], axis=1)  # (değişken, 3)
        if np.isnan(gelecek).any():
            continue
        kayit.append((ad, gun[t], y))
        ctxs.append(ctx)
        po_list.append(ek[:, t + 1 - len(ctx): t + 1])
        pf_tahmin.append(np.concatenate([gecmis, gelecek], axis=1))
        pf_gozlem.append(goz[:, t + 1 - len(ctx): t + 1 + H])


def kos(pf, po=None, **kw):
    cik = list(f.predict_batch(ctxs, horizon=H, past_only_covariates=po, past_future_covariates=pf, return_quantiles=True,
                               use_symmetric_averaging=False, make_positive=True, **kw))
    return np.stack([o.quantiles for o in cik])  # (n, 3, 9)


sonuc = {"tfm_hava_tahmin": kos(pf_tahmin, po_list), "tfm_yalniz_hava": kos(pf_tahmin), "tfm_hava_gozlem_ust": kos(pf_gozlem, po_list)}
satir = []
for k, (ad, d, y) in enumerate(kayit):
    for h in range(H):
        if not np.isnan(y[h]):
            s = {"station_name": ad, "issue_date": d, "horizon_days": h + 1, "y": y[h]}
            for n, q in sonuc.items():
                s[n] = q[k, h, 4]
                if n == "tfm_hava_tahmin":
                    s.update({f"q{(i + 1) * 10}": q[k, h, i] for i in range(9)})
            satir.append(s)
df = pd.DataFrame(satir)
g = pd.read_csv(a.gemini, parse_dates=["issue_date"])
b = df.merge(g, on=["station_name", "issue_date", "horizon_days"], how="inner")
if a.cikti:
    b.to_parquet(a.cikti)
kolonlar = ["y_pers", "y_roll7", "y_pred_nofut", "y_pred_prevruns_oper", "y_pred_day0_upper"] + list(sonuc)
print("ayni satirlarda MAE (olcum y_true = Gemini dosyasindaki)")
for ad in ("Erzincan", "Erzincan - Trafik"):
    for h in (1, 2, 3):
        x = b[(b.station_name == ad) & (b.horizon_days == h)]
        print(f"{ad:<18} d+{h} n={len(x):>4} | " + " | ".join(f"{k.replace('y_pred_', '').replace('y_', '')} {float((x[k] - x.y_true).abs().mean()):5.2f}" for k in kolonlar))
print("y uyumu (benim y ile Gemini y_true farki ort.):", float((b.y - b.y_true).abs().mean()))

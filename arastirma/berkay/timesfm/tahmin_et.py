"""TimesFM 3.0 ile kayan pencereli günlük PM10 tahmini (d+1..d+3) ve ölçümler.

Kullanım: tahmin_et.py <veri_dizini> <cikti.parquet> [--agirlik YOL] [--baglam 512] [--adim 1] [--sadece erzincan]
Karar anı: D gününün sonu (D dahil veri var), hedefler D+1, D+2, D+3. Gemini CSV'siyle aynı kural.
"""
import argparse
import time

import numpy as np
import pandas as pd
import torch
from timesfm3 import ModelConfig, TimesFM3Evaluator

ap = argparse.ArgumentParser()
ap.add_argument("veri")
ap.add_argument("cikti")
ap.add_argument("--agirlik", default=None)
ap.add_argument("--baglam", type=int, default=512)
ap.add_argument("--adim", type=int, default=1)
ap.add_argument("--sadece", default=None)
ap.add_argument("--bas", default="2024-12-31")
ap.add_argument("--son", default="2026-12-12")
a = ap.parse_args()

H = 3
pm = pd.read_parquet(f"{a.veri}/pm10.parquet")
meta = pd.read_parquet(f"{a.veri}/istasyonlar.parquet").set_index("id")
if a.sadece:
    pm = pm[[c for c in pm.columns if a.sadece.lower() in meta.loc[c, "ad"].lower()]]
X = pm.to_numpy(dtype=np.float32)  # (gün, istasyon)
gun = pm.index
i0, i1 = gun.get_loc(pd.Timestamp(a.bas)), gun.get_loc(pd.Timestamp(a.son))

f = TimesFM3Evaluator(ModelConfig(checkpoint_path="google/timesfm-3.0-pytorch", per_core_batch_size=512, device="cuda"))
if a.agirlik:
    f.model.load_state_dict(torch.load(a.agirlik, map_location="cuda"))
    f.model.eval()

kayit, baglamlar = [], []
for j in range(X.shape[1]):
    for t in range(i0, i1 + 1, a.adim):
        ctx = X[max(0, t + 1 - a.baglam): t + 1, j]
        y = X[t + 1: t + 1 + H, j]
        if len(y) < 1 or np.isnan(ctx[-1]) or np.isnan(ctx[-90:]).mean() > 0.4 or np.isnan(y).all():
            continue
        y = np.pad(y, (0, H - len(y)), constant_values=np.nan)
        kayit.append((j, t, y, ctx[-1], np.nanmean(ctx[-7:])))
        baglamlar.append(ctx)
print("pencere", len(kayit), "istasyon", X.shape[1], flush=True)

t0 = time.time()
cik = list(f.predict_batch(baglamlar, horizon=H, return_quantiles=True, use_symmetric_averaging=False, make_positive=True))
print("tahmin sn", round(time.time() - t0, 1), flush=True)

satir = []
for (j, t, y, pers, r7), o in zip(kayit, cik):
    for h in range(H):
        if np.isnan(y[h]):
            continue
        q = o.quantiles[h]
        satir.append((pm.columns[j], gun[t], h + 1, gun[t + 1 + h], y[h], pers, r7, *q))
kol = ["ist", "karar", "h", "hedef", "y", "pers", "roll7"] + [f"q{k}" for k in range(10, 100, 10)]
df = pd.DataFrame(satir, columns=kol)
df["ad"] = df.ist.map(meta.ad)
df.to_parquet(a.cikti)


def ozet(d, ad):
    for h in (1, 2, 3):
        x = d[d.h == h]
        if len(x) == 0:
            continue
        mae = lambda c: float((x[c] - x.y).abs().mean())
        print(f"{ad:<18} d+{h} n={len(x):>7} | pers {mae('pers'):6.2f} | roll7 {mae('roll7'):6.2f} | TimesFM {mae('q50'):6.2f}"
              f" | iyilesme %{100 * (1 - mae('q50') / mae('pers')):5.1f}")


ozet(df, "TUM ISTASYONLAR")
for ad in ("Erzincan", "Erzincan - Trafik"):
    ozet(df[df.ad == ad], ad)

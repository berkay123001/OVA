"""TimesFM 3.0 ince ayar: Türkiye geneli günlük PM10, pinball kaybı.

Eğitim: hedef günleri <= 2024-06-30. Doğrulama: karar günü 2024-07-01..2024-12-28. Sınav (2025+) burada hiç kullanılmaz.
Ayrılan istasyonlar (Erzincan'ın ikisi + rastgele %10) eğitime hiç girmez.
"""
import argparse
import json
import time

import numpy as np
import pandas as pd
import torch
from timesfm3 import ModelConfig, TimesFM3Evaluator

ap = argparse.ArgumentParser()
ap.add_argument("veri")
ap.add_argument("cikti")
ap.add_argument("--adim", type=int, default=3000)
ap.add_argument("--lr", type=float, default=1e-5)
ap.add_argument("--grup", type=int, default=128)
ap.add_argument("--baglam", type=int, default=512)
ap.add_argument("--ufuk", type=int, default=7)
ap.add_argument("--dogrula", type=int, default=250)
ap.add_argument("--tohum", type=int, default=0)
a = ap.parse_args()
torch.manual_seed(a.tohum)
rng = np.random.default_rng(a.tohum)
torch.backends.cuda.matmul.allow_tf32 = True
torch.backends.cudnn.allow_tf32 = True

pm = pd.read_parquet(f"{a.veri}/pm10.parquet")
meta = pd.read_parquet(f"{a.veri}/istasyonlar.parquet").set_index("id")
ham = pm.to_numpy(dtype=np.float32).T  # (istasyon, gün)
gun = pm.index
S, T = ham.shape


def doldur(x):
    """Aradaki boşlukları doğrusal doldurur; baştaki boşluk NaN kalır (maskelenir)."""
    y = x.copy()
    ok = ~np.isnan(x)
    if ok.sum() < 2:
        return y
    ilk = int(np.argmax(ok))
    idx = np.arange(len(x))
    y[ilk:] = np.interp(idx[ilk:], idx[ok], x[ok])
    return y


dolu = np.stack([doldur(r) for r in ham])
adlar = [meta.loc[c, "ad"] for c in pm.columns]
erz = [i for i, n in enumerate(adlar) if n.startswith("Erzincan")]
diger = [i for i in range(S) if i not in erz]
ayrik = sorted(rng.choice(diger, size=max(1, len(diger) // 10), replace=False).tolist())
egitim_ist = [i for i in diger if i not in set(ayrik)]
json.dump({"ayrik": [pm.columns[i] for i in ayrik], "erzincan": [pm.columns[i] for i in erz]},
          open(f"{a.cikti}_ayrim.json", "w"))

H, C = a.ufuk, a.baglam
t_egitim_son = gun.get_loc(pd.Timestamp("2024-06-30"))
t_dog_bas, t_dog_son = gun.get_loc(pd.Timestamp("2024-07-01")), gun.get_loc(pd.Timestamp("2024-12-28"))


def gecerli(i, t):
    return (not np.isnan(ham[i, t])) and np.isnan(ham[i, max(0, t - 89): t + 1]).mean() <= 0.4


def pencere(ciftler):
    x = np.zeros((len(ciftler), 1, C), np.float32)
    m = np.ones((len(ciftler), 1, C), bool)
    y = np.full((len(ciftler), H), np.nan, np.float32)
    for k, (i, t) in enumerate(ciftler):
        parca = dolu[i, max(0, t + 1 - C): t + 1]
        x[k, 0, C - len(parca):] = np.nan_to_num(parca)
        m[k, 0, C - len(parca):] = np.isnan(parca)
        hedef = ham[i, t + 1: t + 1 + H]
        y[k, : len(hedef)] = hedef
    return torch.from_numpy(x).cuda(), torch.from_numpy(m).cuda(), torch.from_numpy(y).cuda()


egitim_havuz = [(i, t) for i in egitim_ist for t in range(120, t_egitim_son - H + 1) if gecerli(i, t)]
dog_havuz = [(i, t) for i in egitim_ist for t in range(t_dog_bas, t_dog_son + 1, 3) if gecerli(i, t)]
print(f"istasyon egitim {len(egitim_ist)} ayrik {len(ayrik)} | egitim penceresi {len(egitim_havuz)} dogrulama {len(dog_havuz)}", flush=True)

f = TimesFM3Evaluator(ModelConfig(checkpoint_path="google/timesfm-3.0-pytorch", per_core_batch_size=64, device="cuda"))
model = f.model
import timesfm3.torch.model as _M  # noqa: E402

_orj = _M.cpm_revin_refine_lib.cpm_iterative_revin_refine


def _sabit(*args, **kw):
    """Normalizasyon düzeltmesini türevsiz çalıştırır (karekökün sıfırdaki türevi NaN üretiyordu)."""
    with torch.no_grad():
        return _orj(*args, **kw)


_M.cpm_revin_refine_lib.cpm_iterative_revin_refine = _sabit
coz = type(model).decode.__wrapped__  # no_grad sarmalayıcısının altındaki asıl fonksiyon
Q = torch.tensor(model.quantiles, device="cuda")


def ileri(x, m):
    return coz(model, target=x, horizon=H, target_mask=m)[:, 0]  # (b, H, 9)


def kayip(x, m, y):
    cik = ileri(x, m)
    olcek = (x.abs().sum((1, 2)) / (~m).sum((1, 2)).clamp(min=1)).clamp(min=1.0)[:, None, None]
    ok = ~torch.isnan(y)
    fark = (torch.nan_to_num(y)[:, :, None] - cik) / olcek
    pin = torch.maximum(Q * fark, (Q - 1) * fark)
    return (pin * ok[:, :, None]).sum() / (ok.sum() * len(Q)).clamp(min=1)


@torch.no_grad()
def dogrula():
    hata, say = torch.zeros(3, device="cuda"), torch.zeros(3, device="cuda")
    for k in range(0, len(dog_havuz), 512):
        x, m, y = pencere(dog_havuz[k: k + 512])
        q50 = ileri(x, m)[:, :3, 4].clamp(min=0)
        ok = ~torch.isnan(y[:, :3])
        hata += ((q50 - torch.nan_to_num(y[:, :3])).abs() * ok).sum(0)
        say += ok.sum(0)
    return (hata / say).tolist()


opt = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=a.lr, weight_decay=0.01)
plan = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=a.adim, pct_start=0.05)
en_iyi = dogrula()
print("adim 0 dogrulama MAE d+1/2/3", [round(v, 3) for v in en_iyi], flush=True)
baslangic, t0, kay_top = sum(en_iyi), time.time(), 0.0
en_iyi = sum(en_iyi)
for adim in range(1, a.adim + 1):
    sec = rng.integers(0, len(egitim_havuz), a.grup)
    x, m, y = pencere([egitim_havuz[s] for s in sec])
    k = kayip(x, m, y)
    opt.zero_grad(set_to_none=True)
    if not torch.isfinite(k):
        raise SystemExit(f"adim {adim}: kayip sonlu degil")
    k.backward()
    torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
    opt.step()
    plan.step()
    kay_top += k.item()
    if adim % a.dogrula == 0:
        d = dogrula()
        isaret = ""
        if sum(d) < en_iyi:
            en_iyi = sum(d)
            torch.save(model.state_dict(), f"{a.cikti}.pt")
            isaret = " *kaydedildi"
        print(f"adim {adim} kayip {kay_top / a.dogrula:.4f} dogrulama MAE {[round(v, 3) for v in d]} sn {time.time() - t0:.0f}{isaret}", flush=True)
        kay_top = 0.0
print(f"bitti: baslangic toplam {baslangic:.3f} -> en iyi {en_iyi:.3f}")

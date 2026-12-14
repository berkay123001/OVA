"""TimesFM 3.0 ince ayar (hava değişkenleriyle): Türkiye geneli günlük PM10 + ERA5 günlük hava.

Hava verisi 2022-07-01..2024-12-31. Eğitim hedefleri <= 2024-06-30, doğrulama kararı 2024-07-01..2024-12-28.
Sınav dönemi (2025+) ve ayrılan istasyonlar (Erzincan + ia1 ile aynı %10) hiç kullanılmaz.
Eğitimde gelecek günlerin havası gözlemdir; tahmin hatasını taklit etmek için yarı yarıya gürültü eklenir.
"""
import argparse
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import timesfm3.torch.model as _M
from timesfm3 import ModelConfig, TimesFM3Evaluator

ap = argparse.ArgumentParser()
ap.add_argument("veri")
ap.add_argument("hava_dizin")
ap.add_argument("ayrim")
ap.add_argument("cikti")
ap.add_argument("--adim", type=int, default=3000)
ap.add_argument("--lr", type=float, default=1e-5)
ap.add_argument("--grup", type=int, default=128)
ap.add_argument("--dogrula", type=int, default=250)
ap.add_argument("--tohum", type=int, default=0)
a = ap.parse_args()
torch.manual_seed(a.tohum)
rng = np.random.default_rng(a.tohum)
torch.backends.cuda.matmul.allow_tf32 = True
torch.backends.cudnn.allow_tf32 = True

H = 3
DEG = ["temperature_2m_mean", "temperature_2m_min", "wind_speed_10m_mean", "wind_speed_10m_min", "precipitation_sum",
       "relative_humidity_2m_mean", "surface_pressure_mean"]
GURULTU = np.array([0.1, 0.15, 0.6, 0.6, 0.6, 0.4, 0.1], np.float32)  # değişken std'sine oranla
pm = pd.read_parquet(f"{a.veri}/pm10.parquet")
gun = pm.index
ayrim = json.load(open(a.ayrim))
disarida = set(ayrim["ayrik"])  # v2: Erzincan egitime dahil (yalniz 2024 sonuna kadar)
t_hava_bas = gun.get_loc(pd.Timestamp("2022-07-01"))
t_egitim_son = gun.get_loc(pd.Timestamp("2024-06-30"))
t_dog_bas, t_dog_son = gun.get_loc(pd.Timestamp("2024-07-01")), gun.get_loc(pd.Timestamp("2024-12-28"))


def doldur(x):
    y = x.copy()
    ok = ~np.isnan(x)
    if ok.sum() < 2:
        return y
    ilk = int(np.argmax(ok))
    idx = np.arange(len(x))
    y[ilk:] = np.interp(idx[ilk:], idx[ok], x[ok])
    return y


meta = pd.read_parquet(f"{a.veri}/istasyonlar.parquet").set_index("id")
no2t, so2t = pd.read_parquet(f"{a.veri}/no2.parquet"), pd.read_parquet(f"{a.veri}/so2.parquet")
adaylar = [c for c in pm.columns if c not in disarida]
en, bo = np.radians(meta.loc[adaylar, "enlem"].to_numpy()), np.radians(meta.loc[adaylar, "boylam"].to_numpy())


def komsu(c):
    """30 km icindeki en yakin PM10 istasyonu (yoksa None)."""
    i = adaylar.index(c)
    d = 6371 * 2 * np.arcsin(np.sqrt(np.sin((en - en[i]) / 2) ** 2 + np.cos(en) * np.cos(en[i]) * np.sin((bo - bo[i]) / 2) ** 2))
    d[i] = 1e9
    j = int(np.argmin(d))
    return adaylar[j] if d[j] < 30 else None


def seri(tablo, c):
    return doldur(tablo[c].to_numpy(np.float32)) if c is not None and c in tablo.columns else np.full(len(gun), np.nan, np.float32)


ham, dolu, hava, hstd, gecmis, erz_idx = [], [], [], [], [], []
for c in pm.columns:
    f = Path(a.hava_dizin) / f"{c}.json"
    if c in disarida or not f.exists():
        continue
    d = pd.DataFrame(json.loads(f.read_text()))
    d["time"] = pd.to_datetime(d["time"])
    w = d.set_index("time")[DEG].reindex(gun).interpolate(limit_area="inside").to_numpy(np.float32).T  # (7, T)
    x = pm[c].to_numpy(np.float32)
    ham.append(x)
    dolu.append(doldur(x))
    hava.append(w)
    hstd.append(np.nanstd(w, axis=1))
    gecmis.append(np.stack([seri(no2t, c), seri(so2t, c), seri(pm, komsu(c))]))
    if c in ayrim["erzincan"]:
        erz_idx.append(len(ham) - 1)
ham, dolu, hava, hstd, gecmis = np.stack(ham), np.stack(dolu), np.stack(hava), np.stack(hstd), np.stack(gecmis)
S = len(ham)


def gecerli(i, t):
    return (not np.isnan(ham[i, t])) and np.isnan(ham[i, max(0, t - 89): t + 1]).mean() <= 0.4 and not np.isnan(ham[i, t + 1: t + 1 + H]).all()


def pencere(ciftler, C, gurultu):
    n = len(ciftler)
    x = np.zeros((n, 1, C), np.float32)
    m = np.zeros((n, 1, C), bool)
    pf = np.zeros((n, len(DEG), C + H), np.float32)
    y = np.full((n, H), np.nan, np.float32)
    po = np.zeros((n, 3, C), np.float32)
    pom = np.zeros((n, 3, C), bool)
    for k, (i, t) in enumerate(ciftler):
        g = gecmis[i, :, t + 1 - C: t + 1]
        po[k], pom[k] = np.nan_to_num(g), np.isnan(g)
        parca = dolu[i, t + 1 - C: t + 1]
        x[k, 0] = np.nan_to_num(parca)
        m[k, 0] = np.isnan(parca)
        w = hava[i, :, t + 1 - C: t + 1 + H].copy()
        if gurultu and rng.random() < 0.5:
            w[:, C:] += rng.standard_normal((len(DEG), H)).astype(np.float32) * (GURULTU * hstd[i])[:, None]
            w[4, C:] = np.maximum(w[4, C:], 0)
        pf[k] = w
        y[k] = ham[i, t + 1: t + 1 + H]
    return [torch.from_numpy(v).cuda() for v in (x, m, pf, y, po, pom)]


BAGLAMLAR = [128, 192, 256]
havuz = {C: [(i, t) for i in range(S) for t in range(t_hava_bas + C - 1, t_egitim_son - H + 1) if gecerli(i, t)] for C in BAGLAMLAR}
erz_havuz = {C: [p for p in v if p[0] in erz_idx] for C, v in havuz.items()}
dog_havuz = [(i, t) for i in range(S) for t in range(t_dog_bas, t_dog_son + 1, 3) if gecerli(i, t)]
print("erzincan penceresi", {C: len(v) for C, v in erz_havuz.items()}, "komsulu istasyon", int((~np.isnan(gecmis[:, 2]).all(1)).sum()), flush=True)
print(f"istasyon {S} | egitim penceresi " + " ".join(f"C{C}:{len(v)}" for C, v in havuz.items()) + f" | dogrulama {len(dog_havuz)}", flush=True)

_orj = _M.cpm_revin_refine_lib.cpm_iterative_revin_refine


def _sabit(*args, **kw):
    with torch.no_grad():
        return _orj(*args, **kw)


_M.cpm_revin_refine_lib.cpm_iterative_revin_refine = _sabit
f = TimesFM3Evaluator(ModelConfig(checkpoint_path="google/timesfm-3.0-pytorch", per_core_batch_size=64, device="cuda"))
model = f.model
coz = type(model).decode.__wrapped__
Q = torch.tensor(model.quantiles, device="cuda")


def ileri(x, m, pf, po, pom):
    return coz(model, target=x, past_only_covariates=po, past_future_covariates=pf, target_mask=m, past_only_mask=pom)[:, 0]  # (b, H, 9)


def kayip(x, m, pf, y, po, pom):
    cik = ileri(x, m, pf, po, pom)
    olcek = (x.abs().sum((1, 2)) / (~m).sum((1, 2)).clamp(min=1)).clamp(min=1.0)[:, None, None]
    ok = ~torch.isnan(y)
    fark = (torch.nan_to_num(y)[:, :, None] - cik) / olcek
    pin = torch.maximum(Q * fark, (Q - 1) * fark)
    return (pin * ok[:, :, None]).sum() / (ok.sum() * len(Q)).clamp(min=1)


@torch.no_grad()
def dogrula():
    hata, say = torch.zeros(3, device="cuda"), torch.zeros(3, device="cuda")
    for k in range(0, len(dog_havuz), 64):
        x, m, pf, y, po, pom = pencere(dog_havuz[k: k + 64], 256, False)
        q50 = ileri(x, m, pf, po, pom)[:, :, 4].clamp(min=0)
        ok = ~torch.isnan(y)
        hata += ((q50 - torch.nan_to_num(y)).abs() * ok).sum(0)
        say += ok.sum(0)
    return (hata / say).tolist()


opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=0.01)
plan = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=a.adim, pct_start=0.05)
d0 = dogrula()
print("adim 0 dogrulama MAE d+1/2/3", [round(v, 3) for v in d0], flush=True)
en_iyi, t0, kay_top = sum(d0), time.time(), 0.0
for adim in range(1, a.adim + 1):
    C = BAGLAMLAR[rng.integers(len(BAGLAMLAR))]
    sec = rng.integers(0, len(havuz[C]), a.grup)
    secim = [havuz[C][s] for s in sec]
    if erz_havuz[C]:  # her grubun ~%15'i Erzincan
        for s in range(0, a.grup, 7):
            secim[s] = erz_havuz[C][rng.integers(len(erz_havuz[C]))]
    x, m, pf, y, po, pom = pencere(secim, C, True)
    k = kayip(x, m, pf, y, po, pom)
    if not torch.isfinite(k):
        raise SystemExit(f"adim {adim}: kayip sonlu degil")
    opt.zero_grad(set_to_none=True)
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
print(f"bitti: baslangic toplam {sum(d0):.3f} -> en iyi {en_iyi:.3f}")

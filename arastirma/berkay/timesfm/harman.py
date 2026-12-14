import sys, numpy as np, pandas as pd
b = pd.read_parquet(sys.argv[1])
tf = sys.argv[2] if len(sys.argv) > 2 else "tfm_hava_tahmin"
b["yil"] = pd.to_datetime(b.issue_date).dt.year.where(pd.to_datetime(b.issue_date) >= "2025-01-01", 2025)
for ad in ("Erzincan", "Erzincan - Trafik"):
    for h in (1, 2, 3):
        x = b[(b.station_name == ad) & (b.horizon_days == h)]
        e, t = x[x.yil == 2025], x[x.yil == 2026]
        ws = np.linspace(0, 1, 21)
        w = ws[np.argmin([((1 - w) * e.y_pred_prevruns_oper + w * e[tf] - e.y_true).abs().mean() for w in ws])]
        m = lambda d, s: float((s - d.y_true).abs().mean())
        print(f"{ad:<18} d+{h} | 2026 (n={len(t)}): GBM {m(t, t.y_pred_prevruns_oper):5.2f} | TimesFM {m(t, t[tf]):5.2f} | yari-yari {m(t, (t.y_pred_prevruns_oper + t[tf]) / 2):5.2f} | agirlik(2025'te secildi w={w:.2f}) {m(t, (1 - w) * t.y_pred_prevruns_oper + w * t[tf]):5.2f} || tum donem yari-yari {m(x, (x.y_pred_prevruns_oper + x[tf]) / 2):5.2f} GBM {m(x, x.y_pred_prevruns_oper):5.2f}")

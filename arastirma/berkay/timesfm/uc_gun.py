"""Üç günden birini seçme sınavı: iş D+1'e planlı; model D+1..D+3 arasında en düşük tahminli güne taşıyabilir."""
import sys, numpy as np, pandas as pd
g = pd.read_csv(sys.argv[1], parse_dates=["issue_date"])
for ad in ("Erzincan", "Erzincan - Trafik"):
    x = g[g.station_name == ad]
    y = x.pivot(index="issue_date", columns="horizon_days", values="y_true").dropna()
    for yil in (2025, 2026, None):
        yy = y if yil is None else y[(y.index + pd.Timedelta(days=1)).year == yil]
        asim = (yy > 50).to_numpy()
        n = len(yy)
        print(f"\n{ad} {yil or 'tum donem'}: {n} karar gunu | sabit takvim (D+1) asima denk gelen is: {asim[:,0].sum()} (%{100*asim[:,0].mean():.1f}) | en iyi mumkun: {asim.min(1).sum()} | rastgele gun: {asim.mean():.3f}")
        for ad_m, kol, pay in [("model (hava tahminli)", "y_pred_prevruns_oper", 0), ("model, 5 birim fark yoksa tasima", "y_pred_prevruns_oper", 5),
                               ("model, 10 birim fark yoksa tasima", "y_pred_prevruns_oper", 10), ("model (hava tahminsiz)", "y_pred_nofut", 0), ("CAMS ham", "y_cams_raw", 0)]:
            p = x.pivot(index="issue_date", columns="horizon_days", values=kol).reindex(yy.index).to_numpy()
            sec = np.where(p.min(1) < p[:, 0] - pay, p.argmin(1), 0)
            denk = asim[np.arange(n), sec]
            pm_sec, pm_sabit = yy.to_numpy()[np.arange(n), sec].mean(), yy.to_numpy()[:, 0].mean()
            print(f"  {ad_m:<34} asima denk gelen: {denk.sum():>3} (%{100*denk.mean():4.1f}) | tarih degisikligi: {(sec>0).sum():>3} (%{100*(sec>0).mean():4.1f}) | is gunu ort. PM10 {pm_sec:5.1f} (sabit {pm_sabit:5.1f})")

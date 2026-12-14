"""Üç günden en temizini seçme sınavı (16:00 kararı) -> web/data/uc_gun.json

Senaryo: toz çıkaran iş ertesi güne (d+1) planlı; model d+1..d+3 içinden en düşük PM10 tahminli güne taşıyabilir.
"Her karar gününde bir iş var" varsayımıyla yapılmış benzetimdir; gerçek belediye iş programı değildir.

Kullanım: python model/uc_gun_secim.py
"""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

KOK = Path(__file__).resolve().parents[1]
KAYNAK = KOK / "model" / "artifacts" / "daily_backtest_1600.parquet"
HEDEF = KOK / "web" / "data" / "uc_gun.json"
ESIK = 50.0
TEST_BAS = "2025-01-01"
KURALLAR = [("en_temiz_gun", 0.0), ("fark_10_ustu_tasi", 10.0)]


def istasyon_ozeti(g: pd.DataFrame, ad: str) -> dict:
    x = g[(g.station_name == ad) & (g.target_date >= TEST_BAS)]
    y = x.pivot(index="issue_date", columns="horizon_days", values="y_true").dropna()
    p = x.pivot(index="issue_date", columns="horizon_days", values="y_pred_prevruns_oper").reindex(y.index)
    gecerli = p.notna().all(axis=1)
    y, p = y[gecerli].to_numpy(), p[gecerli].to_numpy()
    n = len(y)
    asim = y > ESIK
    sonuc = {
        "karar_gunu": int(n),
        "sabit_takvim": {"kirli_gune_denk_gelen_is": int(asim[:, 0].sum()), "is_gunu_ort_pm10": round(float(y[:, 0].mean()), 1)},
        "ust_sinir_gelecegi_bilsek": int(asim.min(axis=1).sum()),
    }
    for kural, pay in KURALLAR:
        sec = np.where(p.min(axis=1) < p[:, 0] - pay, p.argmin(axis=1), 0)
        denk = asim[np.arange(n), sec]
        sonuc[kural] = {
            "kirli_gune_denk_gelen_is": int(denk.sum()),
            "tasinan_is": int((sec > 0).sum()),
            "is_gunu_ort_pm10": round(float(y[np.arange(n), sec].mean()), 1),
            "azalma_yuzde": round(100 * (1 - denk.sum() / asim[:, 0].sum()), 1),
        }
    return sonuc


def main() -> None:
    g = pd.read_parquet(KAYNAK)
    cikti = {
        "sema_surumu": "1.0.0",
        "ornek_veri": False,
        "uretilme_zamani": datetime.now(timezone(timedelta(hours=3))).isoformat(timespec="seconds"),
        "protokol": "16:00_karar",
        "kaynak_dosya": "model/artifacts/daily_backtest_1600.parquet",
        "donem": {"baslangic": TEST_BAS, "bitis": str(g.target_date.max().date())},
        "esik_pm10_ugm3": ESIK,
        "varsayim": "Her karar gününde ertesi güne planlı bir iş olduğu varsayılan benzetim; gerçek belediye iş programı değildir.",
        "istasyonlar": {ad: istasyon_ozeti(g, ad) for ad in ("Erzincan", "Erzincan - Trafik")},
    }
    HEDEF.write_text(json.dumps(cikti, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(cikti["istasyonlar"]["Erzincan"], ensure_ascii=False))


if __name__ == "__main__":
    main()

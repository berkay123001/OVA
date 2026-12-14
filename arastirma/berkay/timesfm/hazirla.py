"""sim.csb günlük JSON'larını geniş tabloya çevirir: tarih x istasyon (PM10, PM25, SO2, NO2)."""
import json
import re
import sys
from pathlib import Path

import pandas as pd

KAYNAK, HEDEF = Path(sys.argv[1]), Path(sys.argv[2])
HEDEF.mkdir(parents=True, exist_ok=True)
UST = {"PM10": 2000.0, "PM25": 1500.0, "SO2": 2000.0, "NO2": 1000.0}

satirlar = []
for f in sorted(KAYNAK.glob("*_[ab].json")):
    satirlar += json.loads(f.read_text()) or []
df = pd.DataFrame(satirlar)
df["tarih"] = pd.to_datetime(df["ReadTime"]).dt.normalize()
df = df.drop_duplicates(["tarih", "Stationid"])
gunler = pd.date_range("2019-01-01", "2026-12-13", freq="D")
for p, ust in UST.items():
    s = pd.to_numeric(df[p], errors="coerce")
    df[p] = s.where((s > 0) & (s < ust))
    genis = df.pivot(index="tarih", columns="Stationid", values=p).reindex(gunler)
    genis = genis.loc[:, genis.notna().sum() > 0]
    genis.to_parquet(HEDEF / f"{p.lower()}.parquet")
    print(p, genis.shape, "dolu oran", round(float(genis.notna().mean().mean()), 3))

ist = pd.DataFrame(json.loads((KAYNAK / "_istasyonlar.json").read_text()))
kon = ist["Location"].str.extract(r"POINT \(([-\d.]+) ([-\d.]+)\)").astype(float)
meta = pd.DataFrame({"id": ist["id"], "ad": ist["Name"], "il_id": ist["CityId"], "boylam": kon[0], "enlem": kon[1],
                     "alt_tip": ist["StationSubType"], "alan": ist["AreaType"], "kaynak": ist["SourceType"]})
meta.to_parquet(HEDEF / "istasyonlar.parquet")
print("istasyon", len(meta), "| Erzincan:", meta[meta.ad.str.contains("Erzincan")][["id", "ad"]].values.tolist())

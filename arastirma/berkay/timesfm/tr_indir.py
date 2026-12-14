"""sim.csb.gov.tr: Türkiye geneli günlük PM10/PM2.5/SO2/NO2 indirici (il il, iki dönem)."""
import json
import re
import sys
import time
from pathlib import Path

import requests

BASE = "https://sim.csb.gov.tr/STN/STN_Report"
OUT = Path(sys.argv[1])
DONEMLER = [("01.01.2019 00:00", "31.12.2022 23:59", "a"), ("01.01.2023 00:00", "13.12.2026 23:59", "b")]
PARAMS = ["PM10", "PM25", "SO2", "NO2"]


def oturum():
    s = requests.Session()
    html = s.get(f"{BASE}/StationDataDownloadNew", timeout=60).text
    tok = re.search(r'__RequestVerificationToken[^>]*value="([^"]+)"', html).group(1)
    return s, tok


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    s, tok = oturum()
    hdr = {"X-Requested-With": "XMLHttpRequest"}
    d = s.post(f"{BASE}/StationDataDownloadNewDefaults", data="", headers=hdr, timeout=90).json()["Object"]
    (OUT / "_istasyonlar.json").write_text(json.dumps(d["StationIds"], ensure_ascii=False))
    iller = d["CityId"][::-1] if len(sys.argv) > 2 else d["CityId"]
    for il in iller:
        ist = [x["id"] if "id" in x else x["Id"] for x in d["StationIds"] if x["CityId"] == il["Id"]]
        if not ist:
            continue
        for bas, son, ek in DONEMLER:
            hedef = OUT / f"{il['Name']}_{ek}.json"
            if hedef.exists():
                continue
            veri = [("__RequestVerificationToken", tok), ("StationType", "1"), ("CityId", il["Id"]),
                    ("DataPeriods", "16"), ("StartDateTime", bas), ("EndDateTime", son)]
            veri += [("StationIds", i) for i in ist] + [("Parameters", p) for p in PARAMS]
            for deneme in range(3):
                try:
                    r = s.post(f"{BASE}/StationDataDownloadNewData", data=veri, headers=hdr, timeout=180)
                    satir = r.json()["Object"]["Data"]
                    hedef.write_text(json.dumps(satir, ensure_ascii=False))
                    print(il["Name"], ek, len(ist), "ist", len(satir), "satir", flush=True)
                    break
                except Exception as e:  # ağ/oturum hatası: oturumu yenile, tekrar dene
                    print(il["Name"], ek, "HATA", repr(e)[:120], flush=True)
                    time.sleep(5)
                    s, tok = oturum()
                    veri[0] = ("__RequestVerificationToken", tok)
            time.sleep(1)


if __name__ == "__main__":
    main()

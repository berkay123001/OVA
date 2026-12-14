"""Open-Meteo ERA5 günlük hava: istasyon listesi için (id enlem boylam). Sınır aşılırsa bekler."""
import json, sys, time
from pathlib import Path
import requests

liste, cikti = Path(sys.argv[1]), Path(sys.argv[2])
cikti.mkdir(parents=True, exist_ok=True)
satirlar = [s.split() for s in liste.read_text().splitlines() if s.strip()]
if len(sys.argv) > 3:
    satirlar = satirlar[::-1]
DEG = "temperature_2m_mean,temperature_2m_min,wind_speed_10m_mean,wind_speed_10m_min,precipitation_sum,relative_humidity_2m_mean,surface_pressure_mean"
for k, (kimlik, enlem, boylam) in enumerate(satirlar):
    hedef = cikti / f"{kimlik}.json"
    if hedef.exists():
        continue
    while True:
        try:
            r = requests.get("https://archive-api.open-meteo.com/v1/archive", params={"latitude": enlem, "longitude": boylam,
                         "start_date": "2022-07-01", "end_date": "2024-12-31", "daily": DEG, "timezone": "Europe/Istanbul"}, timeout=120)
        except requests.RequestException as e:
            print(k, kimlik, "ag hatasi", repr(e)[:80], flush=True)
            time.sleep(20)
            continue
        if r.status_code == 200:
            hedef.write_text(json.dumps(r.json()["daily"]))
            print(k, kimlik, "tamam", time.strftime("%H:%M:%S"), flush=True)
            break
        print(k, kimlik, r.status_code, r.text[:150], time.strftime("%H:%M:%S"), flush=True)
        if "aily" in r.text and "limit" in r.text:
            sys.exit("gunluk sinir doldu")
        time.sleep(65 if "inutely" in r.text else 600)
    time.sleep(2)

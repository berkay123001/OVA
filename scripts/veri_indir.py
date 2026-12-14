"""Erzincan 3B simülasyonu için gerçek verileri indirir ve web/data/ altına yazar.

Çalıştırma (repo kökünden):  python scripts/veri_indir.py
Sadece bir parça için:        python scripts/veri_indir.py osm deprem hava

Kaynaklar
- OpenStreetMap (Overpass): binalar, yollar, nehir, hastane/okul/itfaiye/park vb.
  Not: overpass-api.de salondaki ağı yasaklamış, bu yüzden önce yedek sunucular denenir.
- USGS FDSN: 1900'den bugüne bölgedeki depremler (M>=3.5).
- GEM Global Active Faults: bölgedeki aktif faylar (Kuzey Anadolu Fayı dahil).
- Open-Meteo: saatlik PM2.5/PM10/NO2/SO2 (CAMS) ve inversiyon için meteoroloji.
"""

from __future__ import annotations

import json
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests

KOK = Path(__file__).resolve().parents[1]
CIKTI = KOK / "web" / "data"

SEHIR = {
    "ad": "Erzincan",
    "merkez": [39.4914, 39.7468],          # lon, lat
    "bbox": [39.70, 39.42, 39.785, 39.585],  # güney, batı, kuzey, doğu (Overpass sırası)
}
# Deprem ve fay verisi için daha geniş bölge (güney, batı, kuzey, doğu)
BOLGE = [38.6, 37.8, 40.8, 41.2]

OVERPASS = [
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
UA = {"User-Agent": "akilli-sehir-hackathon/1.0"}


def yaz(ad: str, veri) -> None:
    CIKTI.mkdir(parents=True, exist_ok=True)
    yol = CIKTI / ad
    yol.write_text(json.dumps(veri, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"  -> {yol.relative_to(KOK)}  ({yol.stat().st_size / 1024:.0f} KB)")


def tarih(ms: int) -> str:
    return (datetime(1970, 1, 1, tzinfo=timezone.utc) + timedelta(milliseconds=ms)).strftime('%Y-%m-%d')


def r5(x: float) -> float:
    return round(x, 5)


# ----------------------------------------------------------------- OSM
def overpass(sorgu: str) -> dict:
    son_hata = None
    for tur in range(3):  # sunucular yoğunsa birkaç kez dene
        for url in OVERPASS:
            try:
                cevap = requests.post(url, data={"data": sorgu}, headers=UA, timeout=240)
                if cevap.ok and cevap.text.lstrip().startswith("{"):
                    return cevap.json()
                son_hata = f"{url}: HTTP {cevap.status_code} {cevap.text[:120]!r}"
            except requests.RequestException as hata:
                son_hata = f"{url}: {hata}"
            print("  overpass denemesi başarısız:", son_hata[:160])
        time.sleep(15 * (tur + 1))
    raise RuntimeError(son_hata)


def halka(geom: list[dict]) -> list[list[float]]:
    noktalar = [[r5(p["lon"]), r5(p["lat"])] for p in geom]
    if noktalar and noktalar[0] != noktalar[-1]:
        noktalar.append(noktalar[0])
    return noktalar


def nokta_kategori(t: dict) -> str | None:
    a, l = t.get("amenity", ""), t.get("leisure", "")
    if a in ("hospital", "clinic"):
        return "saglik"
    if a in ("school", "kindergarten", "university", "college"):
        return "egitim"
    if a == "fire_station":
        return "itfaiye"
    if a == "police":
        return "polis"
    if t.get("emergency") == "assembly_point":
        return "toplanma"
    if l in ("park", "stadium", "sports_centre", "pitch"):
        return "acik_alan"
    if a == "bus_station":
        return "otogar"
    return None


def osm_indir(sadece_noktalar: bool = False) -> None:
    g, b, k, d = SEHIR["bbox"]
    bb = f"({g},{b},{k},{d})"

    if sadece_noktalar:
        return osm_noktalar(bb)
    print("OSM binalar...")
    veri = overpass(f'[out:json][timeout:180];(way["building"]{bb};relation["building"]{bb};);out geom tags;')
    binalar = []
    for e in veri["elements"]:
        t = e.get("tags", {})
        if e["type"] == "way" and len(e.get("geometry", [])) >= 4:
            poligon = [halka(e["geometry"])]
        elif e["type"] == "relation":
            dislar = [m for m in e.get("members", []) if m.get("role") == "outer" and m.get("geometry")]
            if not dislar:
                continue
            poligon = [halka(dislar[0]["geometry"])]
        else:
            continue
        ozellik = {"id": f'{e["type"][0]}{e["id"]}', "tur": t.get("building", "yes")}
        for anahtar, yeni in (("building:levels", "kat"), ("height", "yukseklik"), ("name", "ad"),
                              ("amenity", "amenity"), ("start_date", "yapim")):
            if anahtar in t:
                ozellik[yeni] = t[anahtar]
        binalar.append({"type": "Feature", "properties": ozellik,
                        "geometry": {"type": "Polygon", "coordinates": poligon}})
    print(f"  {len(binalar)} bina, kat bilgisi olan: {sum('kat' in f['properties'] for f in binalar)}")
    yaz("binalar.geojson", {"type": "FeatureCollection", "features": binalar})

    print("OSM yollar ve nehir...")
    siniflar = "motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|motorway_link|trunk_link|primary_link|secondary_link"
    veri = overpass(f'[out:json][timeout:180];(way["highway"~"^({siniflar})$"]{bb};way["waterway"~"^(river|stream|canal)$"]{bb};);out geom tags;')
    yollar, sular = [], []
    for e in veri["elements"]:
        t = e.get("tags", {})
        koor = [[r5(p["lon"]), r5(p["lat"])] for p in e.get("geometry", [])]
        if len(koor) < 2:
            continue
        ozellik = {"id": e["id"], "ad": t.get("name", "")}
        if "highway" in t:
            ozellik.update(sinif=t["highway"], tek_yon=t.get("oneway") == "yes", serit=t.get("lanes"))
            yollar.append({"type": "Feature", "properties": ozellik, "geometry": {"type": "LineString", "coordinates": koor}})
        else:
            ozellik["tur"] = t["waterway"]
            sular.append({"type": "Feature", "properties": ozellik, "geometry": {"type": "LineString", "coordinates": koor}})
    print(f"  {len(yollar)} yol parçası, {len(sular)} su yolu")
    yaz("yollar.geojson", {"type": "FeatureCollection", "features": yollar})
    yaz("sular.geojson", {"type": "FeatureCollection", "features": sular})

    osm_noktalar(bb)


def osm_noktalar(bb: str) -> None:
    print("OSM önemli noktalar...")
    secim = [
        ('nwr["amenity"~"^(hospital|clinic)$"]', "saglik"),
        ('nwr["amenity"~"^(school|kindergarten|university|college)$"]', "egitim"),
        ('nwr["amenity"="fire_station"]', "itfaiye"),
        ('nwr["amenity"="police"]', "polis"),
        ('nwr["emergency"="assembly_point"]', "toplanma"),
        ('nwr["leisure"~"^(park|stadium|sports_centre|pitch)$"]', "acik_alan"),
        ('nwr["amenity"="bus_station"]', "otogar"),
    ]
    sorgu = "".join(f"{filtre}{bb};" for filtre, _ in secim)
    veri = overpass(f"[out:json][timeout:180];({sorgu});out center tags;")
    noktalar = []
    for e in veri["elements"]:
        if e["type"] == "node":
            lon, lat = e["lon"], e["lat"]
        elif "center" in e:
            lon, lat = e["center"]["lon"], e["center"]["lat"]
        else:
            continue
        t = e.get("tags", {})
        kategori = nokta_kategori(t)
        if not kategori:
            continue
        noktalar.append({"type": "Feature",
                         "properties": {"kategori": kategori, "ad": t.get("name", ""),
                                        "alt_tur": t.get("amenity") or t.get("leisure") or t.get("emergency", "")},
                         "geometry": {"type": "Point", "coordinates": [r5(lon), r5(lat)]}})
    sayim = {}
    for f in noktalar:
        sayim[f["properties"]["kategori"]] = sayim.get(f["properties"]["kategori"], 0) + 1
    print("  ", sayim)
    yaz("noktalar.geojson", {"type": "FeatureCollection", "features": noktalar})


# ----------------------------------------------------------------- Deprem
TURLER = {"Dextral": "Sağ yanal doğrultu atımlı", "Sinistral": "Sol yanal doğrultu atımlı",
          "Reverse": "Ters", "Normal": "Normal", "Sinistral-Reverse": "Sol yanal-ters",
          "Dextral-Reverse": "Sağ yanal-ters", "Dextral-Normal": "Sağ yanal-normal",
          "Sinistral-Normal": "Sol yanal-normal"}


def deprem_indir() -> None:
    g, b, k, d = BOLGE
    print("USGS deprem kataloğu (M>=3.5, 1900-bugün)...")
    url = ("https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&orderby=time"
           f"&minlatitude={g}&maxlatitude={k}&minlongitude={b}&maxlongitude={d}"
           "&minmagnitude=3.5&starttime=1900-01-01")
    veri = requests.get(url, headers=UA, timeout=180).json()
    depremler = []
    for f in veri["features"]:
        p = f["properties"]
        lon, lat, derinlik = f["geometry"]["coordinates"]
        depremler.append({"type": "Feature",
                          "properties": {"mag": p["mag"], "zaman": p["time"], "yer": p["place"],
                                         "derinlik_km": derinlik, "usgs_id": f["id"]},
                          "geometry": {"type": "Point", "coordinates": [r5(lon), r5(lat)]}})
    buyukler = sorted(depremler, key=lambda f: -f["properties"]["mag"])[:5]
    print(f"  {len(depremler)} deprem. En büyükleri:")
    for f in buyukler:
        p = f["properties"]
        print(f"    M{p['mag']}  {tarih(p['zaman'])}  {p['yer']}")
    yaz("depremler.geojson", {"type": "FeatureCollection", "features": depremler})

    print("GEM aktif faylar...")
    url = "https://raw.githubusercontent.com/GEMScienceTools/gem-global-active-faults/master/geojson/gem_active_faults_harmonized.geojson"
    veri = requests.get(url, headers=UA, timeout=300).json()
    faylar = []
    for f in veri["features"]:
        geo = f["geometry"]
        if not geo:
            continue
        cizgiler = geo["coordinates"] if geo["type"] == "MultiLineString" else [geo["coordinates"]]
        icinde = any(g <= lat <= k and b <= lon <= d for c in cizgiler for lon, lat, *_ in c)
        if not icinde:
            continue
        p = f["properties"]
        # GEM'de ad yok; kayma hızı "(en olası, min, max)" metni olarak geliyor (mm/yıl)
        try:
            hiz = float(str(p.get("net_slip_rate") or "").strip("()").split(",")[0])
        except ValueError:
            hiz = None
        tur = TURLER.get(p.get("slip_type") or "", p.get("slip_type") or "")
        faylar.append({"type": "Feature",
                       "properties": {"id": p.get("catalog_id") or "", "tur": tur, "kayma_mm_yil": hiz,
                                      "kaf_olasi": tur == "Sağ yanal doğrultu atımlı" and (hiz or 0) >= 10},
                       "geometry": {"type": "MultiLineString",
                                    "coordinates": [[[r5(lon), r5(lat)] for lon, lat, *_ in c] for c in cizgiler]}})
    print(f"  {len(faylar)} fay parçası, KAF olası: {sum(f['properties']['kaf_olasi'] for f in faylar)}")
    yaz("faylar.geojson", {"type": "FeatureCollection", "features": faylar})


# ----------------------------------------------------------------- Hava
def hava_indir() -> None:
    lon, lat = SEHIR["merkez"]
    bugun = date.today()
    baslangic = date(2024, 11, 1)
    print("Open-Meteo hava kalitesi (CAMS, saatlik)...")
    kirleticiler = "pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone"
    aq = requests.get("https://air-quality-api.open-meteo.com/v1/air-quality", headers=UA, timeout=180, params={
        "latitude": lat, "longitude": lon, "hourly": kirleticiler, "timezone": "Europe/Istanbul",
        "start_date": baslangic.isoformat(), "end_date": (bugun + timedelta(days=3)).isoformat()}).json()

    print("Open-Meteo meteoroloji (inversiyon için)...")
    meteo_alanlar = "temperature_2m,temperature_850hPa,boundary_layer_height,wind_speed_10m,wind_direction_10m,relative_humidity_2m"
    gecmis = requests.get("https://historical-forecast-api.open-meteo.com/v1/forecast", headers=UA, timeout=300, params={
        "latitude": lat, "longitude": lon, "hourly": meteo_alanlar, "timezone": "Europe/Istanbul",
        "start_date": baslangic.isoformat(), "end_date": (bugun - timedelta(days=1)).isoformat()}).json()
    tahmin = requests.get("https://api.open-meteo.com/v1/forecast", headers=UA, timeout=120, params={
        "latitude": lat, "longitude": lon, "hourly": meteo_alanlar, "timezone": "Europe/Istanbul",
        "past_days": 1, "forecast_days": 4}).json()

    meteo = {k: list(v) for k, v in gecmis["hourly"].items()}
    gorulen = set(meteo["time"])
    for i, t in enumerate(tahmin["hourly"]["time"]):
        if t not in gorulen:
            for k in meteo:
                meteo[k].append(tahmin["hourly"][k][i])

    meteo_idx = {t: i for i, t in enumerate(meteo["time"])}
    saatler = []
    for i, t in enumerate(aq["hourly"]["time"]):
        j = meteo_idx.get(t)
        if j is None:
            continue
        satir = {"t": t}
        for k in kirleticiler.split(","):
            satir[k] = aq["hourly"][k][i]
        for k in meteo_alanlar.split(","):
            satir[k] = meteo[k][j]
        saatler.append(satir)

    ozet = hava_ozeti(saatler, bugun.isoformat())
    yaz("hava_saatlik.json", {"kaynak": "Open-Meteo (CAMS Europe + historical forecast)", "konum": [lon, lat],
                               "not": "Model verisi, ~11 km çözünürlük. Tüm şehir için tek değer.",
                               "saatler": saatler, "ozet": ozet})


def hava_ozeti(saatler: list[dict], bugun: str) -> dict:
    gunluk: dict[str, list[dict]] = {}
    for s in saatler:
        gunluk.setdefault(s["t"][:10], []).append(s)

    def ort(liste, alan):
        degerler = [x[alan] for x in liste if x[alan] is not None]
        return sum(degerler) / len(degerler) if degerler else None

    gunler = []
    for g, liste in gunluk.items():
        pm = ort(liste, "pm2_5")
        inv = sum(1 for x in liste if None not in (x["temperature_850hPa"], x["temperature_2m"])
                  and x["temperature_850hPa"] > x["temperature_2m"])
        gunler.append({"gun": g, "pm2_5": pm and round(pm, 1), "pm10": (v := ort(liste, "pm10")) and round(v, 1),
                       "inversiyon_saat": inv, "min_karisim_m": min((x["boundary_layer_height"] for x in liste
                                                                     if x["boundary_layer_height"] is not None), default=None),
                       "tahmin": g > bugun})
    gecmis = [g for g in gunler if not g["tahmin"] and g["pm2_5"] is not None]
    kis = [g for g in gecmis if g["gun"][5:7] in ("11", "12", "01", "02")]
    yaz_ = [g for g in gecmis if g["gun"][5:7] in ("06", "07", "08")]
    asim = [g for g in gecmis if g["pm2_5"] > 15]
    inv_gun = [g for g in kis if g["inversiyon_saat"] >= 6]
    inv_yok = [g for g in kis if g["inversiyon_saat"] == 0]

    def o(liste):
        return round(sum(g["pm2_5"] for g in liste) / len(liste), 1) if liste else None

    ozet = {
        "donem": [gecmis[0]["gun"], gecmis[-1]["gun"]] if gecmis else None,
        "gun_sayisi": len(gecmis),
        "who_gunluk_pm25_asim_gun": len(asim),
        "kis_ort_pm25": o(kis), "yaz_ort_pm25": o(yaz_),
        "kis_inversiyonlu_gun_ort_pm25": o(inv_gun), "kis_inversiyonsuz_gun_ort_pm25": o(inv_yok),
        "kis_inversiyonlu_gun_sayisi": len(inv_gun),
        "en_kirli_10_gun": sorted(gecmis, key=lambda g: -g["pm2_5"])[:10],
        "gunluk": gunler,
    }
    print("  Özet:", {k: v for k, v in ozet.items() if k not in ("gunluk", "en_kirli_10_gun")})
    print("  En kirli günler:", [(g["gun"], g["pm2_5"], g["inversiyon_saat"]) for g in ozet["en_kirli_10_gun"][:5]])
    return ozet


# ----------------------------------------------------------------- Arazi
def arazi_indir() -> None:
    """Erzincan ovası ve çevresindeki dağlar için yükseklik karoları (AWS Terrarium), çevrimdışı demo için."""
    import math
    g, b, k, d = 39.50, 39.10, 40.00, 39.95
    hedef = CIKTI / "arazi"
    adet = 0
    for z in range(4, 13):
        n = 2 ** z
        def karo(lat, lon):
            x = int((lon + 180) / 360 * n)
            y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
            return x, y
        x0, y0 = karo(k, b)
        x1, y1 = karo(g, d)
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                yol = hedef / str(z) / str(x) / f"{y}.png"
                if yol.exists():
                    continue
                yol.parent.mkdir(parents=True, exist_ok=True)
                for deneme in range(4):  # salon ağı bağlantıyı ara ara koparıyor
                    try:
                        r = requests.get(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
                                         headers=UA, timeout=60)
                        r.raise_for_status()
                        break
                    except requests.RequestException:
                        if deneme == 3:
                            raise
                        time.sleep(3)
                yol.write_bytes(r.content)
                adet += 1
    print(f"  {adet} yeni arazi karosu -> {hedef.relative_to(KOK)}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    parcalar = sys.argv[1:] or ["osm", "deprem", "hava", "arazi"]
    for parca in parcalar:
        {"osm": osm_indir, "noktalar": lambda: osm_indir(True), "deprem": deprem_indir, "hava": hava_indir, "arazi": arazi_indir}[parca]()

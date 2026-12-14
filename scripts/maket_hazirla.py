"""Gerçekçi 3B Erzincan maketi (web/maket.html) için bütün veriyi üretir. Uydu görüntüsü KULLANILMAZ.

Gerçek veri (ne gösteriliyorsa oradan gelir):
  Arazi         : AWS Terrarium yükseklik karoları (web/data/arazi), temizlenip sabit ızgaraya örneklenir
  Arazi örtüsü  : ESA WorldCover 2021 (web/data/zemin.png, 20 m) - tarla / yerleşim / bozkır / ağaçlık / su
  Bina tabanı   : Microsoft Global ML Building Footprints (web/data/binalar_ms.geojson)
  Yol, demiryolu, pist, su, park, mezarlık, sanayi, okul bahçesi : OpenStreetMap (data/raw/osm_maket.json)
Temsili (kurala göre üretilir, ekranda TEMSİLİ olarak belirtilir):
  kat sayısı, çatı biçimi ve rengi, cephe, tarla parselleri ve ekin rengi, kar sınırı, ağaçların yeri ve türü

Çalıştırma (repo kökünden):
  python scripts/maket_hazirla.py osm    # OSM verisini data/raw/osm_maket.json'a indirir (git dışı)
  python scripts/maket_hazirla.py isle   # web/data/maket altına dokular, ızgaralar ve JSON'lar
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np

KOK = Path(__file__).resolve().parents[1]
CIKTI = KOK / "web" / "data" / "maket"
OSM = KOK / "data" / "raw" / "osm_maket.json"

KOKEN = (39.4953, 39.7433)  # yerel koordinatların sıfırı: Erzincan (ana) istasyonu (lon, lat)
R = 6371008.8
K = math.pi / 180 * R
COS0 = math.cos(math.radians(KOKEN[1]))

# Katmanlar: (batı, güney, doğu, kuzey) derece; doku çözünürlüğü (m/piksel); yükseklik ızgarası adımı (m)
ALANLAR = {
    "genis":  {"lonlat": (39.11, 39.51, 39.94, 39.99), "doku": 25.0, "izgara": 100.0, "z": 11},
    "sehir":  {"lonlat": (39.42, 39.695, 39.59, 39.79), "doku": 4.0, "izgara": 20.0, "z": 12},
    "merkez": {"lonlat": (39.478, 39.731, 39.512, 39.757), "doku": 1.0, "izgara": 6.0, "z": 12},
}
SEED = 1992  # deterministik: her çalıştırmada aynı maket


# ------------------------------------------------------------------ koordinat ve gürültü
def yerel(lon, lat):
    return (np.asarray(lon) - KOKEN[0]) * K * COS0, (np.asarray(lat) - KOKEN[1]) * K


def geri(e, n):
    return KOKEN[0] + np.asarray(e) / (K * COS0), KOKEN[1] + np.asarray(n) / K


def kutu(ad):
    b, g, d, k = ALANLAR[ad]["lonlat"]
    e0, n0 = yerel(b, g)
    e1, n1 = yerel(d, k)
    return float(e0), float(n0), float(e1), float(n1)


def hash2(ix, iy, seed=0):
    """Tamsayı ızgara noktası -> [0,1). Dünya koordinatına bağlı: katmanlar arasında desen tutarlı kalır."""
    h = (np.asarray(ix, np.int64) * 374761393 + np.asarray(iy, np.int64) * 668265263 + (seed + SEED) * 1442695041)
    h = h & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFFFF) / float(0x1000000)


def vgurultu(E, N, L, seed=0):
    x, y = E / L, N / L
    ix, iy = np.floor(x), np.floor(y)
    fx, fy = x - ix, y - iy
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    ix, iy = ix.astype(np.int64), iy.astype(np.int64)
    a, b = hash2(ix, iy, seed), hash2(ix + 1, iy, seed)
    c, d = hash2(ix, iy + 1, seed), hash2(ix + 1, iy + 1, seed)
    return ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy).astype(np.float32)


def fbm(E, N, L, oktav=4, seed=0):
    t, w, top = 0, 1.0, 0
    for i in range(oktav):
        t = t + w * vgurultu(E, N, L / 2 ** i, seed + i * 17)
        top += w
        w *= 0.5
    return t / top


def renk(hex_):
    hex_ = hex_.lstrip("#")
    return np.array([int(hex_[i:i + 2], 16) for i in (0, 2, 4)], np.float32)


def karistir(taban, ust, oran):
    oran = np.clip(oran, 0, 1)[..., None]
    return taban * (1 - oran) + ust * oran


def smoothstep(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ yükseklik
class Kaynak:
    """Terrarium karolarından yükseklik (mercator piksel ızgarası). Eksik karo ve sıçramalar temizlenir."""

    def __init__(self, z, lonlat):
        from PIL import Image
        self.z = z
        b, g, d, k = lonlat
        x0, y0 = int(self.mx(b - 0.02) // 256), int(self.my(k + 0.02) // 256)
        x1, y1 = int(self.mx(d + 0.02) // 256), int(self.my(g - 0.02) // 256)
        self.x0, self.y0 = x0 * 256, y0 * 256
        h = np.full(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.nan, np.float32)
        eksik = 0
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                yol = KOK / "web" / "data" / "arazi" / str(z) / str(x) / f"{y}.png"
                if not yol.exists():
                    eksik += 1
                    continue
                p = np.asarray(Image.open(yol).convert("RGB")).astype(np.float32)
                h[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = \
                    p[..., 0] * 256 + p[..., 1] + p[..., 2] / 256 - 32768
        h[(h < -500) | (h > 6000)] = np.nan
        while np.isnan(h).any():  # boşlukları komşu ortalamasıyla doldur
            m = np.isnan(h)
            dolu = np.where(m, 0, h)
            say = (~m).astype(np.float32)
            top = sum(np.roll(np.roll(dolu, a, 0), b, 1) for a in (-1, 0, 1) for b in (-1, 0, 1))
            n = sum(np.roll(np.roll(say, a, 0), b, 1) for a in (-1, 0, 1) for b in (-1, 0, 1))
            h = np.where(m & (n > 0), top / np.maximum(n, 1), h)
        komsu = np.stack([np.roll(np.roll(h, a, 0), b, 1) for a in (-1, 0, 1) for b in (-1, 0, 1)])
        med = np.median(komsu, 0)
        sicrama = np.abs(h - med) > 25
        h[sicrama] = med[sicrama]
        self.h = h
        print(f"  yükseklik z{z}: {h.shape[1]}x{h.shape[0]} px, eksik karo {eksik}, düzeltilen sıçrama {int(sicrama.sum())}")

    def mx(self, lon):
        return (np.asarray(lon) + 180) / 360 * 256 * 2 ** self.z

    def my(self, lat):
        return (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * 256 * 2 ** self.z

    def ornek(self, lon, lat):
        fx = self.mx(lon) - self.x0 - 0.5
        fy = self.my(lat) - self.y0 - 0.5
        H, W = self.h.shape
        ix = np.clip(np.floor(fx).astype(int), 0, W - 2)
        iy = np.clip(np.floor(fy).astype(int), 0, H - 2)
        tx, ty = np.clip(fx - ix, 0, 1), np.clip(fy - iy, 0, 1)
        a, b = self.h[iy, ix], self.h[iy, ix + 1]
        c, d = self.h[iy + 1, ix], self.h[iy + 1, ix + 1]
        return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty


class Izgara:
    """Yerel metre ızgarasında yükseklik; JS tarafı aynı ızgarayı ve aynı çift doğrusal örneklemeyi kullanır."""

    def __init__(self, ad, kaynak):
        e0, n0, e1, n1 = kutu(ad)
        s = ALANLAR[ad]["izgara"]
        self.ad, self.e0, self.n0, self.s = ad, e0, n0, s
        self.nx, self.ny = int(round((e1 - e0) / s)) + 1, int(round((n1 - n0) / s)) + 1
        E, N = np.meshgrid(e0 + np.arange(self.nx) * s, n0 + np.arange(self.ny) * s)
        self.h = kaynak.ornek(*geri(E, N)).astype(np.float32)  # satır 0 = güney

    def ornek(self, E, N):
        fx, fy = (np.asarray(E) - self.e0) / self.s, (np.asarray(N) - self.n0) / self.s
        ix = np.clip(np.floor(fx).astype(int), 0, self.nx - 2)
        iy = np.clip(np.floor(fy).astype(int), 0, self.ny - 2)
        tx, ty = np.clip(fx - ix, 0, 1), np.clip(fy - iy, 0, 1)
        h = self.h
        return (h[iy, ix] * (1 - tx) + h[iy, ix + 1] * tx) * (1 - ty) + (h[iy + 1, ix] * (1 - tx) + h[iy + 1, ix + 1] * tx) * ty

    def yaz(self):
        (np.round(self.h * 4).clip(0, 65535).astype("<u2")).tofile(CIKTI / f"dem_{self.ad}.bin")
        return {"e0": self.e0, "n0": self.n0, "adim": self.s, "nx": self.nx, "ny": self.ny, "olcek": 0.25}


# ------------------------------------------------------------------ WorldCover
class Ortu:
    def __init__(self):
        from PIL import Image
        meta = json.loads((KOK / "web" / "data" / "zemin.json").read_text(encoding="utf-8"))
        self.koseler = meta["koseler"]
        p = np.asarray(Image.open(KOK / "web" / "data" / "zemin.png").convert("RGB")).astype(np.int32)
        palet = {10: (94, 150, 88), 20: (176, 178, 128), 30: (214, 204, 160), 40: (196, 214, 132),
                 50: (212, 203, 188), 60: (228, 210, 178), 70: (247, 249, 251), 80: (127, 184, 224),
                 90: (143, 199, 176), 95: (110, 170, 120), 100: (214, 214, 194)}
        kod = p[..., 0] * 65536 + p[..., 1] * 256 + p[..., 2]
        self.s = np.full(kod.shape, 60, np.uint8)
        for s, (r, g, b) in palet.items():
            self.s[kod == r * 65536 + g * 256 + b] = s
        self.b, self.k = self.koseler[0]
        self.d, self.g = self.koseler[2]

    def sinif(self, lon, lat):
        H, W = self.s.shape
        my = lambda la: np.log(np.tan(np.pi / 4 + np.radians(la) / 2))
        x = ((np.asarray(lon) - self.b) / (self.d - self.b) * W).astype(int)
        y = ((my(self.k) - my(np.asarray(lat))) / (my(self.k) - my(self.g)) * H).astype(int)
        return self.s[np.clip(y, 0, H - 1), np.clip(x, 0, W - 1)]


# ------------------------------------------------------------------ OSM
YOL_GENISLIK = {"motorway": 16, "trunk": 15, "primary": 14, "secondary": 11, "tertiary": 9, "unclassified": 6.5,
                "residential": 7, "living_street": 6, "service": 4.5, "pedestrian": 6, "motorway_link": 7,
                "trunk_link": 7, "primary_link": 7, "secondary_link": 6.5, "tertiary_link": 6, "track": 3.5,
                "path": 1.6, "footway": 1.8, "steps": 2, "cycleway": 2, "bridleway": 2}
SERIT_CIZGILI = {"motorway", "trunk", "primary", "secondary", "tertiary"}
KALDIRIMLI = {"primary", "secondary", "tertiary", "residential", "living_street", "trunk"}
SU_GENISLIK = {"river": 30, "canal": 7, "stream": 4, "ditch": 2.5, "drain": 2.5}

ALAN_TURU = [  # (etiket, değerler, kategori) - sıra önemli: sonraki öncekinin üstüne boyanır
    ("landuse", {"residential", "retail", "commercial", "construction", "farmyard"}, "yerlesim"),
    ("landuse", {"industrial", "railway"}, "sanayi"),
    ("landuse", {"brownfield", "landfill"}, "ocak"),
    ("landuse", {"quarry"}, "ocak"),
    ("landuse", {"forest"}, "orman"), ("natural", {"wood"}, "orman"), ("natural", {"scrub"}, "calilik"),
    ("landuse", {"orchard", "vineyard"}, "bahce_meyve"),
    ("landuse", {"grass", "meadow", "village_green", "recreation_ground"}, "cim"),
    ("leisure", {"park", "garden", "recreation_ground", "playground"}, "park"),
    ("landuse", {"cemetery"}, "mezarlik"), ("amenity", {"grave_yard"}, "mezarlik"),
    ("amenity", {"school", "university", "college", "hospital", "kindergarten"}, "avlu"),
    ("leisure", {"stadium", "sports_centre"}, "cim"),
    ("leisure", {"pitch"}, "saha"), ("leisure", {"track"}, "pist_kosu"),
    ("amenity", {"parking", "marketplace"}, "otopark"), ("aeroway", {"apron"}, "otopark"),
    ("natural", {"water", "wetland"}, "su"), ("landuse", {"reservoir", "basin"}, "su"),
]


def osm_indir():
    sys.path.insert(0, str(KOK / "scripts"))
    import veri_indir as v
    bb = "(39.66,39.38,39.82,39.66)"
    q = f'''[out:json][timeout:300];
(
 way["landuse"]{bb}; relation["landuse"]{bb};
 way["leisure"~"^(park|garden|pitch|playground|stadium|sports_centre|track|recreation_ground)$"]{bb};
 way["natural"~"^(wood|scrub|water|wetland|grassland|tree_row|bare_rock|scree)$"]{bb}; relation["natural"="water"]{bb};
 way["amenity"~"^(school|university|college|hospital|grave_yard|parking|kindergarten|marketplace)$"]{bb};
 way["aeroway"~"^(runway|taxiway|apron)$"]{bb};
 way["railway"~"^(rail|platform)$"]{bb};
 way["waterway"]{bb};
 way["highway"]{bb};
);
out geom tags;'''
    d = v.overpass(q)
    OSM.parent.mkdir(parents=True, exist_ok=True)
    OSM.write_text(json.dumps(d), encoding="utf-8")
    print(len(d["elements"]), "OSM öğesi")


class OsmVeri:
    def __init__(self):
        d = json.loads(OSM.read_text(encoding="utf-8"))
        self.alanlar, self.yollar, self.sular, self.raylar, self.pistler = [], [], [], [], []
        for e in d["elements"]:
            t = e.get("tags", {})
            halkalar = []
            if e["type"] == "way" and e.get("geometry"):
                halkalar = [e["geometry"]]
            elif e["type"] == "relation":
                halkalar = [m["geometry"] for m in e.get("members", []) if m.get("role") == "outer" and m.get("geometry")]
            for g in halkalar:
                lon = np.array([p["lon"] for p in g])
                lat = np.array([p["lat"] for p in g])
                E, N = yerel(lon, lat)
                cizgi = np.stack([E, N], 1)
                kapali = len(g) > 3 and g[0] == g[-1]
                kat = None
                for anahtar, degerler, kategori in ALAN_TURU:
                    if t.get(anahtar) in degerler:
                        kat = kategori
                if kat and kapali:
                    self.alanlar.append((kat, cizgi))
                if "highway" in t and t.get("area") != "yes":  # kapalı yollar (göbekler) de dahil
                    sinif = t["highway"]
                    if sinif in YOL_GENISLIK:
                        self.yollar.append((sinif, cizgi, e["id"]))
                if "waterway" in t and t["waterway"] in SU_GENISLIK:
                    self.sular.append((t["waterway"], cizgi, e["id"]))
                if t.get("railway") == "rail":
                    self.raylar.append(cizgi)
                if t.get("aeroway") in ("runway", "taxiway"):
                    try:
                        gen = float(t.get("width", "45" if t["aeroway"] == "runway" else "20"))
                    except ValueError:
                        gen = 45.0
                    self.pistler.append((t["aeroway"], gen, cizgi))
        print(f"  OSM: {len(self.alanlar)} alan, {len(self.yollar)} yol, {len(self.sular)} su, "
              f"{len(self.raylar)} ray, {len(self.pistler)} pist")


# ------------------------------------------------------------------ boyama
class Tuval:
    """Bir katmanın doku pikselleri: her pikselin dünya koordinatı bilinir."""

    def __init__(self, ad):
        self.ad = ad
        self.e0, self.n0, self.e1, self.n1 = kutu(ad)
        self.res = ALANLAR[ad]["doku"]
        self.W = int(round((self.e1 - self.e0) / self.res))
        self.H = int(round((self.n1 - self.n0) / self.res))
        self.E = (self.e0 + (np.arange(self.W, dtype=np.float32) + 0.5) * self.res)[None, :].repeat(self.H, 0)
        self.N = (self.n1 - (np.arange(self.H, dtype=np.float32) + 0.5) * self.res)[:, None].repeat(self.W, 1)

    def px(self, cizgi):
        return [((e - self.e0) / self.res, (self.n1 - n) / self.res) for e, n in cizgi]

    def maske(self, cizimler):
        """cizimler: [(tip, nokta dizisi, genişlik_m)], tip 'alan' ya da 'cizgi'."""
        from PIL import Image, ImageDraw
        m = Image.new("L", (self.W, self.H), 0)
        c = ImageDraw.Draw(m)
        for tip, cizgi, gen in cizimler:
            p = self.px(cizgi)
            if tip == "alan" and len(p) >= 3:
                c.polygon(p, fill=255)
            elif tip == "cizgi" and len(p) >= 2:
                w = max(1, int(round(gen / self.res)))
                c.line(p, fill=255, width=w, joint="curve")
                if w > 2:
                    r = w / 2
                    for x, y in (p[0], p[-1]):
                        c.ellipse((x - r, y - r, x + r, y + r), fill=255)
        return np.asarray(m) > 127

    def bulanik(self, maske, sigma_m):
        from PIL import Image, ImageFilter
        s = sigma_m / self.res
        if s < 0.4:
            return maske.astype(np.float32)
        return np.asarray(Image.fromarray((maske * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(s))).astype(np.float32) / 255


def kutu_bulanik(a, r, tekrar=3):
    """Ayrılabilir kutu bulanıklığı (üç kez ~ Gauss), kenarlar uzatılarak."""
    for _ in range(tekrar):
        for eksen in (0, 1):
            p = np.pad(a, [(r + 1, r)] * 1 + [(0, 0)] if eksen == 0 else [(0, 0), (r + 1, r)], mode="edge")
            c = np.cumsum(p, axis=eksen, dtype=np.float64)
            a = ((c[2 * r + 1:] - c[:-2 * r - 1]) if eksen == 0 else (c[:, 2 * r + 1:] - c[:, :-2 * r - 1])).astype(np.float32) / (2 * r + 1)
    return a


def parseller(E, N):
    """Ovadaki tarlalar: uzun şerit parseller (Erzincan ovasının tipik dokusu). Biçim ve ekin TEMSİLİ."""
    B = 2400.0
    bE = E + 500 * (fbm(E, N, 1800, 3, 1) - 0.5) * 2
    bN = N + 500 * (fbm(E, N, 1800, 3, 2) - 0.5) * 2
    bx, by = np.floor(bE / B), np.floor(bN / B)
    aci = 0.62 + 0.75 * (hash2(bx, by, 3) - 0.5)  # ova boyunca KB-GD eğilimli, bölgeden bölgeye sapar
    ca, sa = np.cos(aci), np.sin(aci)
    yE, yN = E - (bx + 0.5) * B, N - (by + 0.5) * B
    sap_u = 26 * (fbm(E, N, 220, 3, 5) - 0.5)
    sap_w = 14 * (fbm(E, N, 260, 3, 9) - 0.5)
    u = yE * ca + yN * sa + sap_u + hash2(bx, by, 4) * 997
    w = -yE * sa + yN * ca + sap_w + hash2(bx, by, 6) * 991
    sh = 62.0
    satir = np.floor(w / sh)
    L = 150 + 230 * hash2(satir, 7, 11)
    kay = hash2(satir, 3, 13) * 400
    sutun = np.floor((u + kay) / L)
    pid = hash2(satir, sutun, 21)
    kenar = np.minimum(np.minimum(w / sh - satir, satir + 1 - w / sh) * sh,
                       np.minimum((u + kay) / L - sutun, sutun + 1 - (u + kay) / L) * L)
    return pid, kenar, w


def zemin_boya(tv: Tuval, ortu: Ortu, dem, osm: OsmVeri, bina_cizim):
    from PIL import Image
    E, N, res = tv.E, tv.N, tv.res
    print(f"  doku {tv.ad}: {tv.W}x{tv.H} px ({res} m/piksel)")
    # arazi örtüsü sınıfı; 20 m piksel kenarları kırılsın diye koordinat hafifçe bükülür
    bE = E + 14 * (fbm(E, N, 90, 3, 31) - 0.5) * 2
    bN = N + 14 * (fbm(E, N, 90, 3, 37) - 0.5) * 2
    s0 = ortu.sinif(*geri(bE, bN))
    s = np.full(s0.shape, 30, np.uint8)
    for sinif_ in (60, 20, 40, 50, 90, 10, 80, 70):  # 20 m kare kırıkları yuvarlat (sıra: sonraki üstte)
        m = tv.bulanik(s0 == sinif_, max(14, res * 0.7)) > 0.5
        s[m] = sinif_
    h = dem(E, N)
    gy, gx = np.gradient(h, res)
    gy = -gy  # satırlar kuzeyden güneye
    egim = np.degrees(np.arctan(np.hypot(gx, gy)))
    kuzeye = np.clip(-gy / np.maximum(np.hypot(gx, gy), 1e-3), -1, 1)  # yamaç kuzeye bakıyorsa +1

    g1 = fbm(E, N, 60, 4, 41)
    g2 = fbm(E, N, 7, 3, 43)
    out = np.zeros((tv.H, tv.W, 3), np.float32)

    # bozkır / çayır (dağ eteği, yamaçlar)
    bozkir = karistir(renk("#a39881"), renk("#8b826d"), g1)
    out[:] = bozkir
    out = np.where((s == 60)[..., None], karistir(renk("#b0a690"), renk("#988f7b"), g1), out)
    # eğrilik: dere yatakları koyu ve yeşilimsi, sırtlar açık
    hb = kutu_bulanik(h.astype(np.float32), max(2, int(40 / res)))
    egri = np.clip((h - hb) / 12, -1, 1)
    dag = ~np.isin(s, (40, 50))
    out = np.where(dag[..., None], out * (1 + 0.10 * egri)[..., None], out)
    out = np.where((dag & (egri < -0.25))[..., None], karistir(out, renk("#6f6f55"), -egri * 0.5), out)
    if res <= 6:  # tek tek geven/çalı öbekleri
        cali = (fbm(E, N, 3.0, 2, 47) > 0.74) & dag & (egim < 30) & (egim > 3)  # ova düzlüğünde değil, yamaçta
        out = np.where(cali[..., None], out * 0.8, out)
    out = np.where((s == 20)[..., None], karistir(renk("#8e855d"), renk("#6f6a4a"), g2 * 0.6 + g1 * 0.4), out)
    out = np.where((s == 10)[..., None], karistir(renk("#5b6140"), renk("#474d33"), g2), out)
    out = np.where(np.isin(s, (80,))[..., None], karistir(renk("#7a845f"), renk("#5f6b55"), g2), out)  # mevsimlik su: sazlık
    out = np.where(np.isin(s, (90,))[..., None], karistir(renk("#7a845f"), renk("#5d6a52"), g2), out)

    # tarlalar (aralık: sürülmüş toprak, anız, kışlık buğday, nadas)
    pid, kenar, w = parseller(E, N)
    ekin = np.select(
        [pid < 0.33, pid < 0.52, pid < 0.76, pid < 0.88],
        [0, 1, 2, 3], 4)
    palet = np.stack([renk("#6f5a44"), renk("#a8957a"), renk("#6f7452"), renk("#8a7e69"), renk("#9a8566")])
    tarla = palet[ekin] * (0.93 + 0.14 * g1[..., None]) * (0.96 + 0.08 * g2[..., None])
    if res <= 1.5:  # saban izleri yalnız yakın dokuda (uzakta titreşir)
        iz = 1 + 0.07 * np.sin(w * (2 * np.pi / 2.6)) * np.isin(ekin, (0, 4))
        tarla = tarla * iz[..., None]
    sinir = kenar < max(1.2, res * 0.6)
    tarla = np.where(sinir[..., None], karistir(tarla, renk("#6d6a4c"), 0.55), tarla)
    out = np.where((s == 40)[..., None], tarla, out)

    # yerleşim: avlu, bahçe, toprak karışımı
    avlu = karistir(renk("#9d958a"), renk("#8b8377"), g1)
    toprak = smoothstep(fbm(E, N, 22, 3, 53), 0.5, 0.62)
    avlu = karistir(avlu, karistir(renk("#8a7a64"), renk("#7a6c58"), g2), toprak * 0.7)
    bahce = smoothstep(fbm(E, N, 16, 3, 51), 0.55, 0.7)
    avlu = karistir(avlu, karistir(renk("#6f7350"), renk("#7a6e55"), g2), bahce * 0.85)
    yerlesim = s == 50

    # OSM alanları
    cizimler = {}
    for kat, cizgi in osm.alanlar:
        cizimler.setdefault(kat, []).append(("alan", cizgi, 0))
    m_yer = tv.maske(cizimler.get("yerlesim", []))
    yerlesim = yerlesim | m_yer
    out = np.where(yerlesim[..., None], avlu, out)

    alan_renk = {
        "sanayi": karistir(renk("#a29e95"), renk("#8f8b83"), g2),
        "ocak": karistir(renk("#cbbd9f"), renk("#b3a588"), g1),
        "orman": karistir(renk("#545c3c"), renk("#434a30"), g2),
        "calilik": karistir(renk("#8a845e"), renk("#6d6a4c"), g2),
        "bahce_meyve": karistir(renk("#7d7a55"), renk("#6c6446"), g2),
        "cim": karistir(renk("#7f8a57"), renk("#6f7a4b"), g1 * 0.5 + g2 * 0.5),
        "park": karistir(renk("#7a8753"), renk("#66734a"), g1 * 0.5 + g2 * 0.5),
        "mezarlik": karistir(renk("#868a63"), renk("#b9b4a6"), (g2 > 0.62).astype(np.float32) * 0.8),
        "avlu": karistir(renk("#a89f90"), renk("#968d7e"), g1),
        "saha": renk("#5f8a4b") + 0 * g1[..., None],
        "pist_kosu": renk("#a4553f") + 0 * g1[..., None],
        "otopark": karistir(renk("#76736e"), renk("#6a6763"), g2),
        "su": renk("#4b6f87") + 0 * g1[..., None],
    }
    for kat, r in alan_renk.items():
        if kat in cizimler:
            m = tv.maske(cizimler[kat])
            out = np.where(m[..., None], r, out)

    # kaya ve kar (dağlar). Kar sınırı TEMSİLİ: aralık ortası ~1950 m, kuzey yamaçlarda daha aşağıda
    kaya = smoothstep(egim, 24, 40) * (~yerlesim)
    out = karistir(out, karistir(renk("#958b7d"), renk("#7e766b"), g2), kaya * 0.85)
    kar_siniri = 2050 + 200 * (fbm(E, N, 1500, 3, 61) - 0.5) * 2 - 150 * kuzeye
    ust = h - kar_siniri
    lek = fbm(E, N, 120, 4, 67) + ust / 700  # sınırın hemen üstü parçalı, yükseldikçe tam örtü
    kar = smoothstep(lek, 0.42, 0.62) * smoothstep(ust, -150, 0)
    kar = kar * (1 - 0.7 * smoothstep(egim, 30, 48))
    out = karistir(out, karistir(renk("#e9edf0"), renk("#cbd3db"), g2 * 0.6 + 0.4 * (1 - kuzeye) / 2), kar)

    # yollar, demiryolu, pist, su
    def ciz(liste, renk_, carpan=1.0, ek=0.0):
        nonlocal out
        m = tv.maske([("cizgi", c, max(gen * carpan + ek, 0.1)) for c, gen in liste])
        out = np.where(m[..., None], renk_, out)
        return m
    ciz([(c, 7.0) for c in osm.raylar], karistir(renk("#7c746a"), renk("#6a645b"), g2))
    ciz([(c, gen) for tur, gen, c in osm.pistler], karistir(renk("#9a9893"), renk("#8b8984"), g1))
    if res <= 6:
        ciz([(c, YOL_GENISLIK[s_]) for s_, c, _ in osm.yollar if s_ in ("track",)], karistir(renk("#a6957a"), renk("#958569"), g2))
        ciz([(c, YOL_GENISLIK[s_]) for s_, c, _ in osm.yollar if s_ in ("path", "footway", "steps", "cycleway", "bridleway")],
            renk("#b8ad98"))
        asfalt = [(c, YOL_GENISLIK[s_] + (4.5 if s_ in KALDIRIMLI else 0.6)) for s_, c, _ in osm.yollar
                  if s_ not in ("track", "path", "footway", "steps", "cycleway", "bridleway")]
        ciz(asfalt, karistir(renk("#615f5b"), renk("#56544f"), g2))
    else:  # uzak katman: yalnızca ana yollar ince çizgi
        ciz([(c, 22) for s_, c, _ in osm.yollar if s_ in ("motorway", "trunk", "primary", "secondary")], renk("#827e76"))
    ciz([(c, SU_GENISLIK[t] + (6 if t == "river" else 1)) for t, c, _ in osm.sular], karistir(renk("#6f7a5c"), renk("#5d6a4d"), g2))
    ciz([(c, SU_GENISLIK[t]) for t, c, _ in osm.sular], renk("#4b6f87"))

    # binaların dibine pişirilmiş gölge (ambient occlusion) - gerçek zamanlı gölgeye ek derinlik
    if bina_cizim is not None:
        b = tv.maske(bina_cizim)
        ao = tv.bulanik(b, 2.5 if res <= 1.5 else 5)
        out = out * (1 - 0.42 * ao * (~b))[..., None]
        out = np.where(b[..., None], renk("#6b6862"), out)

    # ince ve geniş ölçekli doku
    out = out * (0.95 + 0.1 * fbm(E, N, 3.5 if res <= 1.5 else 14, 2, 71))[..., None]
    out = out * (0.94 + 0.12 * fbm(E, N, 900, 3, 73))[..., None]
    Image.fromarray(out.clip(0, 255).astype(np.uint8)).save(CIKTI / f"zemin_{tv.ad}.jpg", quality=90)


# ------------------------------------------------------------------ binalar
def obb(p):
    en_iyi = None
    for i in range(len(p)):
        d = p[(i + 1) % len(p)] - p[i]
        L = math.hypot(*d)
        if L < 1e-6:
            continue
        u = d / L
        v = np.array([-u[1], u[0]])
        a, b = p @ u, p @ v
        alan = (a.max() - a.min()) * (b.max() - b.min())
        if en_iyi is None or alan < en_iyi[0]:
            c = u * (a.max() + a.min()) / 2 + v * (b.max() + b.min()) / 2
            ya, yb = (a.max() - a.min()) / 2, (b.max() - b.min()) / 2
            if yb > ya:
                u, ya, yb = v, yb, ya
            en_iyi = (alan, c, u, ya, yb)
    return en_iyi


def binalari_hazirla(osm: OsmVeri, isgal):
    e0, n0, e1, n1 = kutu("sehir")
    veri = json.loads((KOK / "web" / "data" / "binalar_ms.geojson").read_text(encoding="utf-8"))
    sanayi_m = isgal["sanayi"]
    ana_yol = isgal["ana_yol"]
    binalar, cizim = [], []
    for f in veri["features"]:
        halka = np.array(f["geometry"]["coordinates"][0][:-1])
        E, N = yerel(halka[:, 0], halka[:, 1])
        p = np.stack([E, N], 1)
        ce, cn = float(E.mean()), float(N.mean())
        if not (e0 < ce < e1 and n0 < cn < n1):
            continue
        alan = 0.5 * float(np.sum(np.roll(p[:, 0], 1) * p[:, 1] - p[:, 0] * np.roll(p[:, 1], 1)))  # işaretli alan
        if alan < 0:  # saat yönündeyse çevir: halka saat yönünün tersine (dış normal doğru yöne baksın)
            p, alan = p[::-1], -alan
        if alan < 12:
            continue
        cizim.append(("alan", p, 0))
        kat = int(f["properties"]["kat"])
        kutu_ = obb(p)
        dik = alan / max(kutu_[0], 1e-6)
        r = float(hash2(int(ce * 10), int(cn * 10), 81))
        sanayi = bool(isgal_ornek(sanayi_m, ce, cn)) or (alan > 1500 and dik > 0.7 and kat <= 2)
        cephe = 2 if sanayi else (1 if (kat >= 3 and isgal_ornek(ana_yol, ce, cn)) else 0)
        if sanayi:
            tip, kat = 2, (2 if alan > 400 else 1)  # sanayi: alçak, sığ eğimli metal çatı
        elif dik > 0.8 and 35 <= alan <= 950 and r < 0.9:
            tip = 1  # kırma (kiremit) çatı: Erzincan'da 1992 sonrası konutun baskın biçimi
        else:
            tip = 0  # düz çatı, korkuluklu
        b = {"p": [round(float(v), 1) for v in p.ravel()], "k": kat, "t": tip, "c": cephe,
             "r": int(hash2(int(ce), int(cn), 83) * 1000) % 997}
        if tip:
            _, c, u, ya, yb = kutu_
            b["o"] = [round(float(c[0]), 2), round(float(c[1]), 2), round(float(u[0]), 4), round(float(u[1]), 4),
                      round(float(ya), 2), round(float(yb), 2)]
        binalar.append(b)
    print(f"  {len(binalar)} bina: kırma {sum(b['t'] == 1 for b in binalar)}, sanayi {sum(b['t'] == 2 for b in binalar)}, "
          f"dükkânlı {sum(b['c'] == 1 for b in binalar)}")
    return binalar, cizim


# ------------------------------------------------------------------ ağaçlar
def isgal_ornek(m, e, n):
    """2 m'lik işgal ızgarasında (şehir kutusu) bir noktanın değeri."""
    arr, e0, n1, res = m
    x = np.clip(((np.asarray(e) - e0) / res).astype(int), 0, arr.shape[1] - 1)
    y = np.clip(((n1 - np.asarray(n)) / res).astype(int), 0, arr.shape[0] - 1)
    return arr[y, x]


def isgal_izgaralari(osm: OsmVeri, bina_cizim, ortu: Ortu):
    from PIL import Image, ImageDraw, ImageFilter
    e0, n0, e1, n1 = kutu("sehir")
    res = 2.0
    W, H = int((e1 - e0) / res), int((n1 - n0) / res)

    def tuval():
        im = Image.new("L", (W, H), 0)
        return im, ImageDraw.Draw(im)

    def px(c):
        return [((e - e0) / res, (n1 - n) / res) for e, n in c]

    def bitir(im):
        return (np.asarray(im) > 127, e0, n1, res)

    bina, cb = tuval()
    for _, p, _ in bina_cizim:
        cb.polygon(px(p), fill=255)
    bina = bina.filter(ImageFilter.MaxFilter(3))
    yol, cy = tuval()
    ana, ca = tuval()
    for s_, c, _ in osm.yollar:
        cy.line(px(c), fill=255, width=max(1, int((YOL_GENISLIK[s_] + 3) / res)))
        if s_ in ("primary", "secondary", "tertiary", "trunk"):
            ca.line(px(c), fill=255, width=int((YOL_GENISLIK[s_] + 36) / res))
    for t, c, _ in osm.sular:
        cy.line(px(c), fill=255, width=max(1, int((SU_GENISLIK[t] + 2) / res)))
    for c in osm.raylar:
        cy.line(px(c), fill=255, width=int(9 / res))
    hava, ch = tuval()
    for tur, gen, c in osm.pistler:
        cy.line(px(c), fill=255, width=int((gen + 10) / res))
        ch.line(px(c), fill=255, width=int((300 if tur == "runway" else 90) / res))  # pist emniyet şeridi
    kat = {}
    for k_, c in osm.alanlar:
        if k_ not in kat:
            kat[k_] = tuval()
        kat[k_][1].polygon(px(c), fill=255)
    sonuc = {"bina": bitir(bina), "yol": bitir(yol), "ana_yol": bitir(ana), "havaalani": bitir(hava)}
    for k_, (im, _) in kat.items():
        sonuc[k_] = bitir(im)
    bos = np.zeros((H, W), bool)
    for k_ in ("sanayi", "park", "mezarlik", "orman", "bahce_meyve", "cim", "avlu", "yerlesim", "saha", "otopark", "su"):
        sonuc.setdefault(k_, (bos, e0, n1, res))
    # WorldCover sınıfı aynı ızgarada
    E = e0 + (np.arange(W) + 0.5) * res
    Nn = n1 - (np.arange(H) + 0.5) * res
    EE, NN = np.meshgrid(E, Nn)
    sonuc["ortu"] = (ortu.sinif(*geri(EE, NN)), e0, n1, res)
    return sonuc


def agaclari_yerlestir(osm: OsmVeri, isgal):
    """Ağaç türleri: 0 yaprak döken (yuvarlak), 1 iğne yapraklı (konik), 2 kavak (ince uzun). Konum ve tür TEMSİLİ,
    ama yalnızca gerçek verinin izin verdiği yerlere: sokak kenarı, park, mezarlık, ağaçlık, bahçe, kanal boyu."""
    rng = np.random.default_rng(SEED)
    e0, n0, e1, n1 = kutu("sehir")
    dolu = isgal["bina"][0] | isgal["yol"][0] | isgal["havaalani"][0]  # pist çevresinde ağaç olmaz
    agaclar = []

    def bos(e, n):
        return ~isgal_ornek((dolu, e0, n1, 2.0), e, n)

    def ekle(e, n, tip, boy):
        for a, b, t, h in zip(e, n, tip, boy):
            agaclar.append([round(float(a), 1), round(float(b), 1), int(t), round(float(h), 1)])

    def izgaradan(maske, aralik, olasilik, tur_olas, boy_ar, kaydir=0.35):
        arr = maske[0]
        xs = np.arange(e0, e1, aralik)
        ys = np.arange(n0, n1, aralik)
        E, N = np.meshgrid(xs, ys)
        E = E + rng.uniform(-kaydir, kaydir, E.shape) * aralik
        N = N + rng.uniform(-kaydir, kaydir, N.shape) * aralik
        E, N = E.ravel(), N.ravel()
        sec = isgal_ornek((arr, e0, n1, 2.0), E, N) & bos(E, N) & (rng.random(E.size) < olasilik)
        E, N = E[sec], N[sec]
        tip = rng.choice(len(tur_olas), size=E.size, p=tur_olas)
        boy = rng.uniform(*boy_ar, size=E.size) * np.where(tip == 2, 1.9, np.where(tip == 1, 1.15, 1.0))
        ekle(E, N, tip, boy)
        return E.size

    say = {}
    say["park"] = izgaradan(isgal["park"], 8, 0.6, [0.75, 0.25, 0.0], (6, 10))
    say["cim"] = izgaradan(isgal["cim"], 14, 0.35, [0.8, 0.2, 0.0], (5, 9))
    say["mezarlik"] = izgaradan(isgal["mezarlik"], 7, 0.55, [0.3, 0.7, 0.0], (5, 9))
    say["orman"] = izgaradan(isgal["orman"], 6, 0.85, [0.5, 0.5, 0.0], (7, 12))
    say["meyve"] = izgaradan(isgal["bahce_meyve"], 6, 0.9, [1.0, 0.0, 0.0], (3.5, 5), kaydir=0.08)
    say["avlu"] = izgaradan(isgal["avlu"], 12, 0.3, [0.7, 0.3, 0.0], (6, 10))
    agaclik = (isgal["ortu"][0] == 10, e0, n1, 2.0)
    say["agaclik"] = izgaradan(agaclik, 7, 0.7, [0.6, 0.1, 0.3], (7, 11))
    yerlesim = (((isgal["ortu"][0] == 50) | isgal["yerlesim"][0]) & ~isgal["sanayi"][0], e0, n1, 2.0)
    say["bahce"] = izgaradan(yerlesim, 11, 0.2, [0.85, 0.1, 0.05], (5, 9))

    # sokak ağaçları ve kavak sıraları: çizgi boyunca
    def cizgi_boyu(c, aralik, ofset, iki_yan):
        out = []
        for i in range(len(c) - 1):
            a, b = c[i], c[i + 1]
            d = b - a
            L = float(np.hypot(*d))
            if L < 1:
                continue
            t = d / L
            nrm = np.array([-t[1], t[0]])
            for s in np.arange(aralik / 2, L, aralik):
                p = a + t * s
                out.append(p + nrm * ofset)
                if iki_yan:
                    out.append(p - nrm * ofset)
        return np.array(out) if out else np.zeros((0, 2))

    sokak = 0
    for s_, c, wid in osm.yollar:
        if s_ in ("residential", "tertiary", "secondary", "primary", "living_street", "trunk"):
            p = cizgi_boyu(c, 9.5, YOL_GENISLIK[s_] / 2 + 3.2, True)
            if not len(p):
                continue
            yer = isgal_ornek(yerlesim, p[:, 0], p[:, 1])
            blok = hash2(np.floor(p[:, 0] / 90), np.floor(p[:, 1] / 90), int(wid) % 997) < 0.62
            sec = yer & blok & bos(p[:, 0], p[:, 1])
            p = p[sec]
            ekle(p[:, 0], p[:, 1], np.zeros(len(p)), rng.uniform(6, 9.5, len(p)))
            sokak += len(p)
    say["sokak"] = sokak
    kavak = 0
    hatlar = [(c, wid, YOL_GENISLIK[s_] / 2 + 2.5) for s_, c, wid in osm.yollar if s_ in ("track", "unclassified")]
    hatlar += [(c, wid, SU_GENISLIK[t] / 2 + 2) for t, c, wid in osm.sular if t in ("canal", "ditch", "stream", "drain")]
    for c, wid, ofs in hatlar:
        yan = 1 if hash2(wid, 1, 91) < 0.5 else -1
        p = cizgi_boyu(c, 4.5, ofs * yan, False)
        if not len(p):
            continue
        blok = hash2(np.floor(p[:, 0] / 140), np.floor(p[:, 1] / 140), int(wid) % 991) < 0.5
        icinde = (p[:, 0] > e0) & (p[:, 0] < e1) & (p[:, 1] > n0) & (p[:, 1] < n1)
        sec = blok & icinde & bos(p[:, 0], p[:, 1]) & ~isgal_ornek(yerlesim, p[:, 0], p[:, 1])
        p = p[sec]
        ekle(p[:, 0], p[:, 1], np.full(len(p), 2), rng.uniform(15, 22, len(p)))
        kavak += len(p)
    say["kavak"] = kavak
    print("  ağaçlar:", say, "toplam", len(agaclar))
    return agaclar


# ------------------------------------------------------------------ ana akış
def isle():
    CIKTI.mkdir(parents=True, exist_ok=True)
    for eski in CIKTI.glob("uydu_*.jpg"):  # eski uydu tabanlı sürümün dosyaları
        eski.unlink()
    for eski in ("agaclar_sehir.json",):
        (CIKTI / eski).unlink(missing_ok=True)

    print("yükseklik")
    k11 = Kaynak(11, ALANLAR["genis"]["lonlat"])
    k12 = Kaynak(12, ALANLAR["sehir"]["lonlat"])
    izg = {"genis": Izgara("genis", k11), "sehir": Izgara("sehir", k12), "merkez": Izgara("merkez", k12)}

    def dem(E, N):  # en ince ızgara önce (JS tarafı ile aynı öncelik)
        h = izg["genis"].ornek(E, N)
        for ad in ("sehir", "merkez"):
            g = izg[ad]
            ic = (E >= g.e0) & (E <= g.e0 + (g.nx - 1) * g.s) & (N >= g.n0) & (N <= g.n0 + (g.ny - 1) * g.s)
            if ic.any():
                h = np.where(ic, g.ornek(E, N), h)
        return h

    print("OSM ve arazi örtüsü")
    osm = OsmVeri()
    ortu = Ortu()

    print("binalar")
    bos_isgal = None
    # önce bina çizimleri (işgal ızgarası binaya, binalar sanayi/ana yol ızgarasına ihtiyaç duyar)
    veri_cizim = []
    e0, n0, e1, n1 = kutu("sehir")
    for f in json.loads((KOK / "web" / "data" / "binalar_ms.geojson").read_text(encoding="utf-8"))["features"]:
        halka = np.array(f["geometry"]["coordinates"][0][:-1])
        E, N = yerel(halka[:, 0], halka[:, 1])
        if e0 < E.mean() < e1 and n0 < N.mean() < n1:
            veri_cizim.append(("alan", np.stack([E, N], 1), 0))
    isgal = isgal_izgaralari(osm, veri_cizim, ortu)
    binalar, bina_cizim = binalari_hazirla(osm, isgal)

    print("zemin dokuları")
    zemin_boya(Tuval("genis"), ortu, dem, osm, None)
    zemin_boya(Tuval("sehir"), ortu, dem, osm, bina_cizim)
    me0, mn0, me1, mn1 = kutu("merkez")
    merkez_cizim = [c for c in bina_cizim if me0 - 50 < c[1][:, 0].mean() < me1 + 50 and mn0 - 50 < c[1][:, 1].mean() < mn1 + 50]
    zemin_boya(Tuval("merkez"), ortu, dem, osm, merkez_cizim)

    print("ağaçlar")
    agaclar = agaclari_yerlestir(osm, isgal)

    print("çizgisel öğeler")
    def kirp(c, pay=200):
        return ((c[:, 0] > e0 - pay) & (c[:, 0] < e1 + pay) & (c[:, 1] > n0 - pay) & (c[:, 1] < n1 + pay)).any()

    def yogunlastir(c, adim=10.0):
        out = [c[0]]
        for i in range(len(c) - 1):
            a, b = c[i], c[i + 1]
            L = float(np.hypot(*(b - a)))
            for t in np.arange(adim, L, adim):
                out.append(a + (b - a) * t / L)
            out.append(b)
        return [round(float(v), 1) for p in out for v in p]

    yollar = []
    for s_, c, _ in osm.yollar:
        if s_ in ("track", "path", "footway", "steps", "cycleway", "bridleway") or not kirp(c):
            continue
        yollar.append({"g": YOL_GENISLIK[s_], "c": int(s_ in SERIT_CIZGILI),
                       "k": int(s_ in KALDIRIMLI and bool(isgal_ornek(
                           (((isgal["ortu"][0] == 50) | isgal["yerlesim"][0]), e0, n1, 2.0), *c[len(c) // 2]))),
                       "p": yogunlastir(c)})
    sular = [{"g": SU_GENISLIK[t], "p": yogunlastir(c, 15)} for t, c, _ in osm.sular if t in ("river", "canal")]
    raylar = [{"p": yogunlastir(c)} for c in osm.raylar if kirp(c)]
    pistler = [{"g": gen, "t": int(tur == "runway"), "p": yogunlastir(c, 20)} for tur, gen, c in osm.pistler]

    meta = {
        "koken": KOKEN,
        "alanlar": {ad: {"kutu": kutu(ad), **{k: v for k, v in a.items() if k != "z"}} for ad, a in ALANLAR.items()},
        "dem": {ad: g.yaz() for ad, g in izg.items()},
        "kaynak": {
            "arazi": "AWS Terrarium", "ortu": "ESA WorldCover 2021 (CC BY 4.0)",
            "bina": "Microsoft Global ML Building Footprints (ODbL)", "osm": "© OpenStreetMap katkıcıları (ODbL)",
            "temsili": "kat sayısı, çatı, cephe, tarla parselleri, kar sınırı, ağaç yeri ve türü",
        },
    }
    (CIKTI / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    for ad, v in (("binalar", binalar), ("agaclar", agaclar), ("yollar", yollar), ("sular", sular), ("raylar", raylar), ("pistler", pistler)):
        (CIKTI / f"{ad}.json").write_text(json.dumps(v, separators=(",", ":")), encoding="utf-8")
    print("bitti:", {p.name: f"{p.stat().st_size / 1e6:.1f} MB" for p in sorted(CIKTI.iterdir())})


if __name__ == "__main__":
    komut = sys.argv[1] if len(sys.argv) > 1 else "isle"
    if komut == "osm":
        osm_indir()
    else:
        isle()

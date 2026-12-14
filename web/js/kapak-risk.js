/* OVA · Göreli risk katmanı – şehir tahminini şehrin içine dağıtır. ÖLÇÜM DEĞİLDİR; ekranda böyle yazılır.
 *
 * Girdiler (hepsi gerçek veri):
 *   - arazi yüksekliği (maket DEM) ve kapak yüksekliği: kapağın altında kalan çukur hücrelerde kirli hava birikir
 *   - bina taban alanı (OSM, maket/binalar.json): ısınma yoğunluğunun vekili; sanayi binaları ayrı sayılır
 *   - yol sınıfı ve uzunluğu (OSM, yollar.geojson): trafik yoğunluğunun vekili
 * Varsayım (ekranda yazar): kaynak ağırlıkları AGIRLIK, birikme eğrisi birikme().
 * Bölge değeri = istasyon değeri × (hücre riski / istasyon hücresinin riski). İstasyonun bulunduğu hücre ölçümle aynı kalır.
 */
import * as THREE from 'three';
import { ORTAK } from './kapak-pus.js';

export const HUCRE_M = 250;
export const AGIRLIK = { isinma: 0.55, trafik: 0.3, sanayi: 0.15 };
const YOL_AGIRLIK = { trunk: 3, trunk_link: 2, primary: 3, primary_link: 2, secondary: 2, secondary_link: 1.5, tertiary: 1.2, unclassified: 0.6, residential: 0.4, living_street: 0.2, service: 0.2 };
const ORAN_TAVAN = 2;     // doku kodlaması: bölge / istasyon oranı 0–2
const K = Math.PI / 180 * 6371008.8;

function alan(p) {
  let a = 0;
  for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; }
  return Math.abs(a) / 2;
}
function yuzdelik(dizi, q) { const s = dizi.filter((v) => v > 0).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 1; }
function bulanik(a, W, H) {   // 3×3 ortalama: kaynak tek hücrede kalmaz, mahalle ölçeğine yayılır
  const c = new Float32Array(a.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let t = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < W && yy < H) { t += a[yy * W + xx] * (dx || dy ? 0.5 : 1); n += dx || dy ? 0.5 : 1; }
    }
    c[y * W + x] = t / n;
  }
  return c;
}

/* Izgara: hücre başına zemin, ısınma alanı, sanayi alanı, trafik ağırlığı, en ağır yolun adı */
function izgaraKur({ binalar, yollar, koken, yuk, saglik = [] }) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const b of binalar) { x0 = Math.min(x0, b.p[0]); x1 = Math.max(x1, b.p[0]); y0 = Math.min(y0, b.p[1]); y1 = Math.max(y1, b.p[1]); }
  x0 -= HUCRE_M; y0 -= HUCRE_M;
  const W = Math.ceil((x1 - x0) / HUCRE_M) + 2, H = Math.ceil((y1 - y0) / HUCRE_M) + 2;
  const hucre = (x, y) => { const i = Math.floor((x - x0) / HUCRE_M), j = Math.floor((y - y0) / HUCRE_M); return i >= 0 && j >= 0 && i < W && j < H ? j * W + i : -1; };
  const isinma = new Float32Array(W * H), sanayi = new Float32Array(W * H), trafik = new Float32Array(W * H), bina = new Uint16Array(W * H);
  for (const b of binalar) {
    const h = hucre(b.p[0], b.p[1]); if (h < 0) continue;
    const a = alan(b.p);
    if (b.t === 2) sanayi[h] += a; else isinma[h] += a;
    bina[h]++;
  }
  const k0 = Math.cos(koken[1] * Math.PI / 180);
  const yolAdi = new Array(W * H).fill(null), yolEn = new Float32Array(W * H);
  for (const f of yollar.features) {
    const w = YOL_AGIRLIK[f.properties.sinif] ?? 0.3, c = f.geometry.coordinates;
    for (let i = 1; i < c.length; i++) {
      const ax = (c[i - 1][0] - koken[0]) * K * k0, ay = (c[i - 1][1] - koken[1]) * K;
      const bx = (c[i][0] - koken[0]) * K * k0, by = (c[i][1] - koken[1]) * K;
      const h = hucre((ax + bx) / 2, (ay + by) / 2); if (h < 0) continue;
      const katki = Math.hypot(bx - ax, by - ay) * w;
      trafik[h] += katki;
      if (f.properties.ad && w >= 1 && katki > yolEn[h]) { yolEn[h] = katki; yolAdi[h] = f.properties.ad; }
    }
  }
  const zemin = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) zemin[j * W + i] = yuk(x0 + (i + 0.5) * HUCRE_M, y0 + (j + 0.5) * HUCRE_M);
  // sağlık kurumu yakınlığı (OSM): 300 m içinde 1, 900 m'de 0 – "hastane çevresi trafiği" senaryosu yalnız buraya etki eder
  const saglikY = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = x0 + (i + 0.5) * HUCRE_M, y = y0 + (j + 0.5) * HUCRE_M;
    const d = saglik.reduce((m, s) => Math.min(m, Math.hypot(s.dogu - x, s.kuzey - y)), Infinity);
    saglikY[j * W + i] = 1 - Math.min(1, Math.max(0, (d - 300) / 600));
  }
  const isinmaB = bulanik(isinma, W, H), sanayiB = bulanik(sanayi, W, H), trafikB = bulanik(trafik, W, H);
  const nI = yuzdelik(isinmaB, 0.95), nS = yuzdelik(sanayiB, 0.95), nT = yuzdelik(trafikB, 0.95);
  return {
    W, H, x0, y0, zemin, bina, yolAdi, hucre, saglikY,
    isinma: isinmaB.map((v) => Math.min(1.5, v / nI)), sanayi: sanayiB.map((v) => Math.min(1.5, v / nS)), trafik: trafikB.map((v) => Math.min(1.5, v / nT)),
    maske: bulanik(Float32Array.from(bina, (v) => (v >= 3 ? 1 : 0)), W, H),
  };
}

/* Birikme: kapağın altında derin kalan hücre 1'e, kapağın üstündeki hücre (havası karışabilir) 0,3'e yaklaşır */
const birikme = (derin, kapakH) => { const t = Math.min(1, Math.max(0, (derin / Math.max(kapakH, 10) + 0.3) / 0.9)); return 0.3 + 0.7 * t * t * (3 - 2 * t); };

const NOTR = { isinma: 1, trafik: 1, sanayi: 1, saglik: 1 };

export function riskKatmani({ binalar, yollar, koken, maket, zemin0, istasyonlar, saglik = [] }) {
  const G = izgaraKur({ binalar, yollar, koken, yuk: maket.yuk, saglik });
  const veri = new Uint8Array(G.W * G.H * 4);
  const doku = new THREE.DataTexture(veri, G.W, G.H, THREE.RGBAFormat);
  doku.magFilter = THREE.LinearFilter; doku.minFilter = THREE.LinearFilter; doku.needsUpdate = true;
  const kutu = new THREE.Vector4(G.x0, G.y0, G.W * HUCRE_M, G.H * HUCRE_M);
  const istHucre = Object.fromEntries(istasyonlar.map((s) => [s.rol, G.hucre(s.dogu, s.kuzey)]));
  let son = null, deger = new Float32Array(G.W * G.H);

  const risk = (h, kapakH, sen) => {
    const e = AGIRLIK.isinma * G.isinma[h] * sen.isinma + AGIRLIK.trafik * G.trafik[h] * sen.trafik * (1 + ((sen.saglik ?? 1) - 1) * G.saglikY[h]) + AGIRLIK.sanayi * G.sanayi[h] * sen.sanayi;
    return (0.15 + e) * birikme(zemin0 + kapakH - G.zemin[h], kapakH);
  };

  /* kapakH (m), pm (istasyon, µg/m³), senaryo çarpanları {isinma, trafik, sanayi} (1 = değişiklik yok) */
  function guncelle(kapakH, pm, senGirdi = NOTR) {
    const sen = { ...NOTR, ...senGirdi };
    const anahtar = `${Math.round(kapakH)}|${Math.round(pm)}|${sen.isinma.toFixed(2)}|${sen.trafik.toFixed(2)}|${sen.sanayi.toFixed(2)}|${sen.saglik.toFixed(2)}`;
    if (anahtar === son) return;
    son = anahtar;
    const taban = risk(istHucre.ana, kapakH, NOTR);   // istasyon ölçümü senaryosuz bugünün değeri
    deger = new Float32Array(G.W * G.H);
    for (let h = 0; h < deger.length; h++) {
      deger[h] = pm * risk(h, kapakH, sen) / taban;
      veri[h * 4] = Math.min(255, deger[h] / Math.max(pm, 1) / ORAN_TAVAN * 255);
      veri[h * 4 + 3] = Math.min(255, G.maske[h] * 255);
    }
    doku.needsUpdate = true;
    // renk göreli (bölge ÷ istasyon); koyuluk şehrin genel düzeyine bağlı: temiz günde harita kırmızıya boyanmaz
    ORTAK.ovaRiskAcik.value = 0.25 + 0.75 * Math.min(1, Math.max(0, (pm - 20) / 60));
  }

  /* En yüksek değerli, birbirinden en az 1,2 km uzak, adı bilinen bölgeler */
  function enRiskliler(n = 4) {
    const aday = [];
    for (let h = 0; h < deger.length; h++) if (G.bina[h] >= 8 && G.yolAdi[h]) aday.push(h);
    aday.sort((a, b) => deger[b] - deger[a]);
    const secilen = [];
    for (const h of aday) {
      const x = h % G.W, y = Math.floor(h / G.W);
      if (secilen.every((s) => Math.hypot(s.x - x, s.y - y) * HUCRE_M >= 1200)) secilen.push({ h, x, y });
      if (secilen.length === n) break;
    }
    return secilen.map(({ h, x, y }) => ({
      ad: G.yolAdi[h], deger: deger[h],
      dogu: G.x0 + (x + 0.5) * HUCRE_M, kuzey: G.y0 + (y + 0.5) * HUCRE_M, zemin: G.zemin[h],
      pay: { isinma: G.isinma[h], trafik: G.trafik[h], sanayi: G.sanayi[h] },
    }));
  }
  const noktaDegeri = (dogu, kuzey) => { const h = G.hucre(dogu, kuzey); return h < 0 ? null : deger[h]; };
  /* Doğrulama noktası: katmanın trafik/ana oranı (ölçülen oranla kıyaslanır) */
  const istasyonOrani = (kapakH) => risk(istHucre.ikincil, kapakH, NOTR) / risk(istHucre.ana, kapakH, NOTR);

  return { doku, kutu, guncelle, enRiskliler, noktaDegeri, istasyonOrani, hucreSayisi: G.W * G.H };
}

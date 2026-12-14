/* OVA – gerçekçi 3B Erzincan maketi (Three.js). Uydu görüntüsü kullanılmaz: her yüzey veriden ve kuraldan üretilir.
 * Veri: scripts/maket_hazirla.py çıktıları (web/data/maket).
 * Koordinatlar: köken = Erzincan (ana) istasyonu; x = doğu (m), y = rakım (m), z = -kuzey (m).
 */
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const AYAR = {
  katYuksekligi: 3.1,
  zeminKat: 3.6,                       // dükkânlı binalarda zemin kat
  catiEgimi: THREE.MathUtils.degToRad(26),
  sacak: 0.5,
  // 14 Aralık, ~13:00 Erzincan'da güneş: yükseklik ~27°, azimut ~195° (gerçek açı; gölgeler buna göre)
  gunesAzimut: 195, gunesYukseklik: 27,
  // Aralıkta ova üstünde inversiyon pusu: ufuk sıcak gri-mavi
  pus: '#c9d0d4', zirve: '#5f88b8', ufuk: '#cdd3d6',
  // TEMSİLİ renkler
  siva: ['#e6ddcc', '#dccbb0', '#ece4d4', '#d4bea0', '#cfc8bc', '#e3c7ae', '#d2c4a4', '#c6cac3', '#e3d3a8', '#cdb59b',
         '#dcd2c2', '#c7b598', '#e0b9a0', '#d6c0b8', '#b9b0a3', '#e8dcc6'],
  // kiremit (yeni / soluk / kirli) ve Doğu Anadolu'da yaygın boyalı trapez sac
  kiremit: ['#93503a', '#9e5a41', '#874835', '#a3654c', '#7d4b3c', '#986853', '#80564a', '#8f5c48', '#a07058', '#76483c'],
  sac: ['#6e7a6c', '#7d8285', '#6a4a42', '#5f6b70', '#8a8c86'],
  beton: ['#a19e97', '#b4b0a8', '#929089', '#aaa69c', '#9c9a95', '#bdb9b0'],
  metal: ['#9aa3a8', '#a9adad', '#8d989e', '#b1b4b0'],
  // Beyaz maket (varsayılan stil): tek kâğıt/alçı ailesi; doygun renk yalnızca veri katmanına kalır
  kil: {
    // zemin orta ton, yollar açık şerit, binalar en açık: maket gibi kat kat okunur
    kagit: '#d0c9b9', alci: '#f2f0eb', cati: '#f7f5f1', tas: '#e7e3da', anaYol: '#efece6', kaldirim: '#e0dbd1',
    ray: '#a9a293', su: '#9fb2b8',
    // ağaçlar yeşil kalır (zemin nötr olduğu için tek doğal renk vurgusu)
    agac: ['#7f9a5e', '#88a265', '#76925a', '#8fa66c'], igne: ['#4f6e45', '#58784c', '#4a6641'],
    // binalar tek renk değil: aynı açık aileden ton ton, çatılar duvardan ayrışır (okunurluk için)
    paletler: {
      // komşu binalar birbirinden ayrılsın diye açıklık ve sıcaklıkta belirgin fark: beyaz, krem, aşı, toprak, adaçayı, gri-mavi
      siva: ['#f5f3ee', '#efe6d3', '#e8d4b0', '#e7c6b2', '#d6dccb', '#d4dce1', '#e2dbd0', '#f1e2c6', '#dccfbd', '#ece9e3'],
      kiremit: ['#cf9f86', '#c58f75', '#d6ad94', '#bf8a72', '#d2a38a', '#c99883'],
      sac: ['#b8c3bd', '#c3c6c2', '#bcb0a6'],
      beton: ['#d8d5ce', '#cdcac3', '#e0ddd6', '#d3d0c8'],
      metal: ['#c1c8cc', '#b7bec3', '#cbcfcf'],
    },
    kontur: '#a69d8b', ufuk: '#e7e6e2', zirve: '#dde2e6',
    // Sahne temaları: açık (gündüz kâğıt maket) / koyu (aynı maketin kömür hâli). Bina ve ağaç tonu çarpanla koyulaşır,
    // böylece iki temada da aynı binalar aynı sırayla ayrışır.
    temalar: {
      acik: { kagit: '#d0c9b9', tas: '#e7e3da', anaYol: '#efece6', kaldirim: '#e0dbd1', ray: '#a9a293', su: '#9fb2b8',
              kontur: '#a69d8b', ufuk: '#e7e6e2', zirve: '#dde2e6', bina: 1, agac: 1,
              gunes: 2.7, hemi: 0.7, hemiUst: '#eef0f2', hemiAlt: '#a99f8c', cevre: 0.55, sisYakin: 14000, sisUzak: 70000,
              gokKirli: ['#8e9aa6', '#d6cbb8'], pusKirli: '#cdc4b4' },
      koyu: { kagit: '#2f2a24', tas: '#7d7466', anaYol: '#a39983', kaldirim: '#4b443b', ray: '#8a8070', su: '#34505a',
              kontur: '#544c41', ufuk: '#1f2023', zirve: '#121418', bina: 0.55, agac: 0.85, yolIsima: 0.22,
              gunes: 2.2, hemi: 0.4, hemiUst: '#a3abb5', hemiAlt: '#2c251f', cevre: 0.15, sisYakin: 9000, sisUzak: 55000,
              gokKirli: ['#26241f', '#3a332a'], pusKirli: '#2f2a24' },
    },
  },
};

const json = (yol) => fetch(yol).then(r => { if (!r.ok) throw new Error(yol); return r.json(); });
const ikili = (yol) => fetch(yol).then(r => { if (!r.ok) throw new Error(yol); return r.arrayBuffer(); });
const ozet = (a, b = 0) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sec = (liste, r) => liste[Math.floor(r * liste.length) % liste.length];

/* ---------- Yükseklik: üç sabit ızgara (Python'da temizlenmiş), en ince olan önce ---------- */
async function yukseklikYukle(meta) {
  const k = {};
  for (const ad of ['genis', 'sehir', 'merkez']) {
    const m = meta.dem[ad], u = new Uint16Array(await ikili(`data/maket/dem_${ad}.bin`)), h = new Float32Array(u.length);
    for (let i = 0; i < u.length; i++) h[i] = u[i] * m.olcek;
    k[ad] = { ...m, h, e1: m.e0 + (m.nx - 1) * m.adim, n1: m.n0 + (m.ny - 1) * m.adim };
  }
  const ornek = (g, e, n) => {
    const fx = (e - g.e0) / g.adim, fy = (n - g.n0) / g.adim;
    const ix = Math.max(0, Math.min(g.nx - 2, Math.floor(fx))), iy = Math.max(0, Math.min(g.ny - 2, Math.floor(fy)));
    const tx = Math.min(1, Math.max(0, fx - ix)), ty = Math.min(1, Math.max(0, fy - iy)), i = iy * g.nx + ix, h = g.h;
    return (h[i] * (1 - tx) + h[i + 1] * tx) * (1 - ty) + (h[i + g.nx] * (1 - tx) + h[i + g.nx + 1] * tx) * ty;
  };
  const ic = (g, e, n) => e >= g.e0 && e <= g.e1 && n >= g.n0 && n <= g.n1;
  return (e, n) => ic(k.merkez, e, n) ? ornek(k.merkez, e, n) : ic(k.sehir, e, n) ? ornek(k.sehir, e, n) : ornek(k.genis, e, n);
}

/* ---------- Arazi katmanı: dıştaki katman, içteki katmanın altında delinir (bir hücre bindirme) ---------- */
function araziMesh(kutu, adim, yuk, doku, ic, cukur, kil = false) {
  const [e0, n0, e1, n1] = kutu;
  const nx = Math.round((e1 - e0) / adim) + 1, ny = Math.round((n1 - n0) / adim) + 1;
  const poz = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2);
  const icinde = (e, n, pay) => ic && e > ic[0] + pay && e < ic[2] - pay && n > ic[1] + pay && n < ic[3] - pay;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const e = e0 + (e1 - e0) * i / (nx - 1), n = n0 + (n1 - n0) * j / (ny - 1), k = j * nx + i;
    poz[k * 3] = e; poz[k * 3 + 1] = yuk(e, n) - (icinde(e, n, -adim) ? cukur : 0); poz[k * 3 + 2] = -n;
    uv[k * 2] = i / (nx - 1); uv[k * 2 + 1] = j / (ny - 1);
  }
  const idx = [];
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const ea = e0 + (e1 - e0) * i / (nx - 1), na = n0 + (n1 - n0) * j / (ny - 1);
    if (icinde(ea, na, adim) && icinde(ea + adim, na + adim, adim)) continue;   // içteki katmanın altı: çizme
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(poz, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (kil) {
    const mal = new THREE.MeshStandardMaterial({ color: renkL(AYAR.kil.kagit), roughness: 1, metalness: 0 });
    mal.userData.kontur = { value: renkL(AYAR.kil.kontur) };  // tema değişince güncellenir
    mal.onBeforeCompile = (sh) => {
      sh.uniforms.kontur = mal.userData.kontur;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDunya3;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvDunya3 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 kontur;\nvarying vec3 vDunya3;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          // Pafta gibi eşyükselti: 25 m'de ince, 100 m'de belirgin çizgi (ekran uzayında sabit kalınlık)
          float h25 = vDunya3.y / 25.0, h100 = vDunya3.y / 100.0;
          float c25 = 1.0 - smoothstep(0.0, 1.0, abs(fract(h25 - 0.5) - 0.5) / max(fwidth(h25), 1e-4));
          float c100 = 1.0 - smoothstep(0.0, 1.4, abs(fract(h100 - 0.5) - 0.5) / max(fwidth(h100), 1e-4));
          float uz = smoothstep(60.0, 260.0, length(vViewPosition));          // çok yakında çizgi yok
          float sik = 1.0 - smoothstep(0.12, 0.3, fwidth(h25));               // çizgiler sıklaşınca söner
          float sik100 = 1.0 - smoothstep(0.2, 0.45, fwidth(h100));
          diffuseColor.rgb = mix(diffuseColor.rgb, kontur, max(c25 * 0.35 * sik, c100 * 0.55 * sik100) * uz);`);
    };
    const m = new THREE.Mesh(g, mal);
    m.receiveShadow = true;
    return m;
  }
  const mal = new THREE.MeshStandardMaterial({ map: doku, roughness: 1, metalness: 0 });
  mal.onBeforeCompile = (sh) => {
    sh.uniforms.ayrinti = { value: AYRINTI };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDunya;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvDunya = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D ayrinti;\nvarying vec2 vDunya;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float ay = texture2D(ayrinti, vDunya / 2.7).r * 0.55 + texture2D(ayrinti, vDunya / 17.0).g * 0.45;
        float yak = smoothstep(900.0, 120.0, length(vViewPosition));
        diffuseColor.rgb *= mix(1.0, 0.8 + 0.4 * ay, yak);`);
  };
  const m = new THREE.Mesh(g, mal);
  m.receiveShadow = true;
  return m;
}
let AYRINTI = null;  // yakın plan toprak/çakıl dokusu (araziMesh'ten önce kurulur)
function ayrintiDokusu(renderer) {
  const d = doku(tuval(256, 256, (c, W, H) => {
    const img = c.createImageData(W, H);
    for (let i = 0; i < W * H; i++) { const v = 128 + (Math.random() - 0.5) * 120, u = 128 + (Math.random() - 0.5) * 60; img.data[i * 4] = v; img.data[i * 4 + 1] = u; img.data[i * 4 + 2] = 128; img.data[i * 4 + 3] = 255; }
    c.putImageData(img, 0, 0);
    c.filter = 'blur(1.2px)'; c.drawImage(c.canvas, 0, 0);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? 40 : 230},${Math.random() < 0.5 ? 40 : 220},120,0.25)`; c.beginPath(); c.arc(Math.random() * W, Math.random() * H, 1 + Math.random() * 4, 0, 7); c.fill(); }
  }), renderer, false);
  d.minFilter = THREE.LinearMipmapLinearFilter;
  return d;
}

/* ---------- Tuval dokuları (hepsi burada çizilir; TEMSİLİ) ---------- */
function tuval(w, h, ciz) {
  const t = document.createElement('canvas'); t.width = w; t.height = h;
  ciz(t.getContext('2d'), w, h);
  return t;
}
function doku(t, renderer, renkli = true) {
  const d = new THREE.CanvasTexture(t);
  d.wrapS = d.wrapT = THREE.RepeatWrapping;
  if (renkli) d.colorSpace = THREE.SRGBColorSpace;
  d.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return d;
}
function benek(c, w, h, adet, renkler, boy = [1, 3]) {
  for (let i = 0; i < adet; i++) {
    c.fillStyle = renkler[(Math.random() * renkler.length) | 0];
    const s = boy[0] + Math.random() * (boy[1] - boy[0]);
    c.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

// Konut cephesi: 4 bölme x 2 kat. Beyaz PVC doğrama, panjur kutusu, perde, denizlik ve kir izleri.
function konutCephesi(balkonlu) {
  return tuval(512, 512, (c, W, H) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    benek(c, W, H, 2500, ['rgba(0,0,0,0.035)', 'rgba(255,255,255,0.5)'], [1, 3]);
    for (let kat = 0; kat < 2; kat++) {
      const y0 = kat * 256;
      c.fillStyle = 'rgba(0,0,0,0.07)'; c.fillRect(0, y0 + 244, W, 12);           // döşeme silmesi
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(0, y0 + 242, W, 3);
      for (let b = 0; b < 4; b++) {
        const x0 = b * 128, balkon = balkonlu && (b % 2 === 1);
        const pw = balkon ? 92 : 62, ph = balkon ? 170 : 112, px = x0 + (128 - pw) / 2, py = y0 + (balkon ? 52 : 72);
        // kir izi (denizlik altından)
        const kir = c.createLinearGradient(0, py + ph, 0, py + ph + 70);
        kir.addColorStop(0, 'rgba(70,60,50,0.10)'); kir.addColorStop(1, 'rgba(70,60,50,0)');
        c.fillStyle = kir; c.fillRect(px + 4, py + ph, pw - 8, 70);
        if (balkon) {  // girintili balkon: gölgeli niş
          c.fillStyle = 'rgba(40,36,32,0.30)'; c.fillRect(x0 + 6, y0 + 40, 116, 196);
          c.fillStyle = 'rgba(40,36,32,0.25)'; c.fillRect(x0 + 6, y0 + 40, 116, 14);
        }
        c.fillStyle = '#5d5953'; c.fillRect(px - 2, py - 16, pw + 4, 14);            // panjur kutusu
        c.fillStyle = '#f4f2ee'; c.fillRect(px - 4, py - 4, pw + 8, ph + 8);         // doğrama
        const cam = c.createLinearGradient(0, py, 0, py + ph);
        const r = Math.random();
        cam.addColorStop(0, r < 0.5 ? '#7d8d98' : '#6c7882'); cam.addColorStop(0.45, '#46525b'); cam.addColorStop(1, '#262d33');
        c.fillStyle = cam; c.fillRect(px, py, pw, ph);
        if (Math.random() < 0.45) { c.fillStyle = `rgba(${215 + Math.random() * 30 | 0},${205 + Math.random() * 30 | 0},${185 + Math.random() * 30 | 0},0.85)`; c.fillRect(px + 2, py + 2, pw - 4, ph * (0.3 + Math.random() * 0.4)); }
        if (Math.random() < 0.3) { c.fillStyle = '#8b8680'; c.fillRect(px, py, pw, ph * (0.2 + Math.random() * 0.6)); for (let s = py; s < py + ph * 0.8; s += 5) { c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(px, s, pw, 1); } }
        c.fillStyle = '#f4f2ee'; c.fillRect(px + pw / 2 - 2, py, 4, ph);            // kayıt
        if (balkon) {  // balkon döşemesi ve korkuluk
          c.fillStyle = '#d7d2c8'; c.fillRect(x0 + 2, y0 + 228, 124, 12);
          c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x0 + 2, y0 + 240, 124, 5);
          c.fillStyle = '#3e3f40'; c.fillRect(x0 + 4, y0 + 172, 120, 4);
          for (let s = x0 + 6; s < x0 + 124; s += 7) c.fillRect(s, y0 + 172, 2, 56);
        } else {
          c.fillStyle = '#d9d4ca'; c.fillRect(px - 8, py + ph + 4, pw + 16, 6);       // denizlik
        }
      }
    }
  });
}

// Dükkân zemin katı: 4 bölme. Vitrin, tabela bandı (yazısız), kepenk kutusu.
function dukkanCephesi() {
  return tuval(512, 256, (c, W, H) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    const tabela = ['#7b2e2a', '#24384f', '#2f4a3a', '#5a4a3a', '#8a6a2a', '#3d3d3d', '#6a2f45', '#c9c1b0'];
    for (let b = 0; b < 4; b++) {
      const x0 = b * 128;
      c.fillStyle = tabela[(Math.random() * tabela.length) | 0]; c.fillRect(x0 + 2, 18, 124, 40);
      c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillRect(x0 + 18, 32, 40 + Math.random() * 50, 10);
      c.fillStyle = '#4b4a48'; c.fillRect(x0 + 8, 62, 112, 12);                     // kepenk kutusu
      const cam = c.createLinearGradient(0, 74, 0, 236);
      cam.addColorStop(0, '#6f7f8a'); cam.addColorStop(0.3, '#3a444b'); cam.addColorStop(1, '#1d2226');
      c.fillStyle = cam; c.fillRect(x0 + 10, 76, 108, 160);
      c.fillStyle = 'rgba(230,220,190,0.25)'; c.fillRect(x0 + 16, 150, 96, 60);    // içerideki raflar
      c.fillStyle = '#2b2b2b'; c.fillRect(x0 + 10, 76, 3, 160); c.fillRect(x0 + 115, 76, 3, 160); c.fillRect(x0 + 62, 76, 3, 160);
      if (Math.random() < 0.25) { c.fillStyle = '#8d8a85'; c.fillRect(x0 + 10, 76, 108, 160); for (let s = 76; s < 236; s += 4) { c.fillStyle = 'rgba(0,0,0,0.15)'; c.fillRect(x0 + 10, s, 108, 1); } }
      c.fillStyle = '#9a9590'; c.fillRect(x0, 236, 128, 20);                        // süpürgelik
    }
  });
}

// Sanayi yapısı: dikey oluklu sac, üstte bant pencere, beton subasman
function sanayiCephesi() {
  return tuval(512, 512, (c, W, H) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 8) { c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(x, 0, 3, H); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(x + 4, 0, 1, H); }
    c.fillStyle = '#3f4a52'; c.fillRect(0, 70, W, 46);
    for (let x = 0; x < W; x += 64) { c.fillStyle = '#e8e8e6'; c.fillRect(x, 70, 4, 46); }
    c.fillStyle = 'rgba(80,80,80,0.55)'; c.fillRect(0, 430, W, 82);
    c.fillStyle = '#6a6c6c'; c.fillRect(170, 250, 170, 180);                          // sürgülü kapı
    for (let y = 250; y < 430; y += 10) { c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(170, y, 170, 2); }
  });
}

function kiremitDokusu() {
  return tuval(256, 256, (c, W, H) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 32) {
      const kay = (y / 32) % 2 ? 16 : 0;
      for (let x = -32; x < W; x += 32) {
        const t = 0.85 + Math.random() * 0.25;
        c.fillStyle = `rgb(${255 * t | 0},${255 * t * 0.97 | 0},${255 * t * 0.95 | 0})`;
        c.fillRect(x + kay, y, 31, 28);
      }
      c.fillStyle = 'rgba(0,0,0,0.38)'; c.fillRect(0, y + 26, W, 6);
    }
    benek(c, W, H, 400, ['rgba(60,70,40,0.25)', 'rgba(0,0,0,0.15)'], [2, 6]);   // yosun, kir
  });
}
function betonDokusu() {
  return tuval(256, 256, (c, W, H) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    benek(c, W, H, 5000, ['rgba(0,0,0,0.06)', 'rgba(255,255,255,0.4)', 'rgba(60,50,40,0.05)'], [1, 4]);
    for (let i = 0; i < 14; i++) { c.fillStyle = 'rgba(30,30,30,0.10)'; c.beginPath(); c.ellipse(Math.random() * W, Math.random() * H, 8 + Math.random() * 30, 6 + Math.random() * 20, Math.random() * 3, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = 2; c.strokeRect(1, 1, W - 2, H - 2);
  });
}
function metalCatiDokusu() {
  return tuval(64, 64, (c, W, H) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 8) { c.fillStyle = 'rgba(0,0,0,0.16)'; c.fillRect(x, 0, 2, H); c.fillStyle = 'rgba(255,255,255,0.7)'; c.fillRect(x + 3, 0, 1, H); }
  });
}

// Yol dokusu (u = enine 0..1, v = boyuna): asfalt, istenirse kesik orta çizgi ve kenar çizgileri
function yolDokusu(cizgili) {
  return tuval(128, 256, (c, W, H) => {
    c.fillStyle = '#504e4b'; c.fillRect(0, 0, W, H);
    benek(c, W, H, 3000, ['rgba(0,0,0,0.10)', 'rgba(255,255,255,0.35)'], [1, 2]);
    for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(0,0,0,0.06)'; c.fillRect(Math.random() * W, Math.random() * H, 10 + Math.random() * 40, 8 + Math.random() * 30); }
    c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(W * 0.18, 0, W * 0.12, H); c.fillRect(W * 0.70, 0, W * 0.12, H); // tekerlek izleri
    if (cizgili) {
      c.fillStyle = 'rgba(232,230,222,0.9)'; c.fillRect(W / 2 - 1.5, 0, 3, H * 0.45);
      c.fillStyle = 'rgba(232,230,222,0.65)'; c.fillRect(3, 0, 2, H); c.fillRect(W - 5, 0, 2, H);
    }
  });
}
function kaldirimDokusu() {
  return tuval(64, 64, (c, W, H) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) { const t = 0.88 + Math.random() * 0.12; c.fillStyle = `rgb(${255 * t | 0},${255 * t | 0},${255 * t * 0.98 | 0})`; c.fillRect(x + 1, y + 1, 14, 14); }
    c.fillStyle = '#bbb'; c.fillRect(0, 0, 6, H);   // bordür (yol tarafı)
  });
}
function rayDokusu() {
  return tuval(64, 64, (c, W, H) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
    benek(c, W, H, 900, ['rgba(0,0,0,0.25)', 'rgba(255,255,255,0.6)', 'rgba(90,70,50,0.25)'], [1, 2]);
    for (let y = 2; y < H; y += 16) { c.fillStyle = '#5a5048'; c.fillRect(10, y, 44, 6); }  // traversler
    c.fillStyle = '#3b3a38'; c.fillRect(19, 0, 3, H); c.fillRect(42, 0, 3, H);           // raylar
  });
}
function pistDokusu(anaPist) {
  return tuval(256, 512, (c, W, H) => {
    c.fillStyle = anaPist ? '#5c5b58' : '#62615d'; c.fillRect(0, 0, W, H);
    benek(c, W, H, 4000, ['rgba(0,0,0,0.08)', 'rgba(255,255,255,0.3)'], [1, 3]);
    if (anaPist) {
      c.fillStyle = 'rgba(250,250,248,0.95)'; c.fillRect(W / 2 - 3, 0, 6, H * 0.6); c.fillRect(4, 0, 4, H); c.fillRect(W - 8, 0, 4, H);
    } else {
      c.fillStyle = 'rgba(214,180,60,0.95)'; c.fillRect(W / 2 - 3, 0, 6, H);
    }
  });
}
// Kışın yaprağını dökmüş ağaç tacı: ince dallar arasında boşluk (alphaTest ile delinir)
function dalDokusu(sik = 3600, yayilma = 2.2) {
  return tuval(256, 256, (c, W, H) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#fff'; c.lineCap = 'round';
    for (let i = 0; i < sik; i++) {
      const x = Math.random() * W, y = Math.random() * H, a = -Math.PI / 2 + (Math.random() - 0.5) * yayilma, L = 4 + Math.random() * 7;
      c.lineWidth = 0.8 + Math.random() * 0.9;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke();
    }
    c.fillStyle = '#fff'; c.fillRect(0, 0, 12, 12);   // gövde için dolu köşe
  });
}
function suDokusu() {  // normal haritası: hafif dalgacık
  return tuval(256, 256, (c, W, H) => {
    const img = c.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const nx = Math.sin((x + 3 * Math.sin(y * 0.11)) * 0.19) * 0.35 + Math.sin((x * 0.7 + y) * 0.07) * 0.25;
      const ny = Math.cos((y + 4 * Math.sin(x * 0.09)) * 0.17) * 0.35 + Math.sin((y * 0.8 - x) * 0.06) * 0.25;
      const i = (y * W + x) * 4;
      img.data[i] = 128 + nx * 60; img.data[i + 1] = 128 + ny * 60; img.data[i + 2] = 255; img.data[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  });
}

/* ---------- Geometri biriktirici ---------- */
class Yigin {
  constructor(uvVar = true) { this.p = []; this.n = []; this.c = []; this.uv = uvVar ? [] : null; }
  // üçgen: a,b,c = [x,y,z]; normal yönü 'disa' (yatay dış vektör) ya da yukarı olacak şekilde düzeltilir
  ucgen(a, b, c, rgb, uvler, disa) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    const ters = disa ? (nx * disa[0] + ny * disa[1] + nz * disa[2] < 0) : ny < 0;
    if (ters) { [b, c] = [c, b]; if (uvler) uvler = [uvler[0], uvler[2], uvler[1]]; nx = -nx; ny = -ny; nz = -nz; }
    for (const p of [a, b, c]) { this.p.push(p[0], p[1], p[2]); this.n.push(nx, ny, nz); this.c.push(rgb.r, rgb.g, rgb.b); }
    if (this.uv) for (const u of (uvler || [[0, 0], [0, 0], [0, 0]])) this.uv.push(u[0], u[1]);
  }
  dortgen(a, b, c, d, rgb, uvler, disa) {  // a-b-c-d sırayla
    this.ucgen(a, b, c, rgb, uvler && [uvler[0], uvler[1], uvler[2]], disa);
    this.ucgen(a, c, d, rgb, uvler && [uvler[0], uvler[2], uvler[3]], disa);
  }
  // eksene hizalı olmayan kutu: merkez, yarı boyutlar, yatay yön (ux,uz), renk
  kutu(cx, cy, cz, ha, hb, hy, ux, uz, rgb, egim = 0) {
    const vx = -uz, vz = ux;
    const k = [];
    for (const [s, t, y] of [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]) {
      let yy = y * hy + t * hb * Math.sin(egim), tt = t * hb * Math.cos(egim);
      k.push([cx + ux * s * ha + vx * tt, cy + yy, cz + uz * s * ha + vz * tt]);
    }
    const yuz = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    for (const f of yuz) {
      const m = f.map(i => k[i]), o = [0, 1, 2].map(j => (m[0][j] + m[2][j]) / 2 - cx * (j === 0) - cy * (j === 1) - cz * (j === 2));
      this.dortgen(m[0], m[1], m[2], m[3], rgb, null, o);
    }
  }
  geometri() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}
const renkL = (hex) => new THREE.Color(hex);  // Color() sRGB hex'i doğrusala çevirir

/* ---------- Binalar ---------- */
function binalariKur(binalar, yuk) {
  const Y = {
    konutA: new Yigin(), konutB: new Yigin(), dukkan: new Yigin(), sanayi: new Yigin(),
    kiremit: new Yigin(), beton: new Yigin(), metal: new Yigin(), duz: new Yigin(false),
  };
  const P = (e, y, n) => [e, y, -n];
  const KAT = AYAR.katYuksekligi, BOLME = 3.2;

  function duvar(hedef, halka, alt, ust, rgb, bolme, katBoy, tekrarU, tekrarV, vBas, tohum) {
    for (let i = 0; i < halka.length; i++) {
      const [ae, an] = halka[i], [be, bn] = halka[(i + 1) % halka.length];
      const L = Math.hypot(be - ae, bn - an);
      if (L < 0.4) continue;
      const kay = Math.floor(ozet(tohum, i) * 4) / 4;
      const u1 = kay + Math.max(1, Math.round(L / bolme)) / tekrarU;
      const v0 = vBas, v1 = vBas + (ust - alt) / katBoy / tekrarV;
      const disa = [bn - an, 0, be - ae];
      hedef.dortgen(P(ae, alt, an), P(be, alt, bn), P(be, ust, bn), P(ae, ust, an), rgb,
        [[kay, v0], [u1, v0], [u1, v1], [kay, v1]], disa);
    }
  }

  function gunesIsitici(cx, cy, cz, ux, uz) {  // Türkiye çatılarının tipik güneş enerjili su ısıtıcısı (TEMSİLİ)
    const yon = Math.atan2(ux, uz);  // panel güneye (+z) bakar
    Y.duz.kutu(cx, cy + 0.55, cz, 0.95, 0.65, 0.04, 1, 0, renkL('#2c3a4c'), THREE.MathUtils.degToRad(-38));
    Y.duz.kutu(cx, cy + 1.05, cz - 0.55, 1.0, 0.22, 0.22, 1, 0, renkL('#e6e6e2'));
    Y.duz.kutu(cx, cy + 0.25, cz + 0.1, 0.9, 0.5, 0.25, 1, 0, renkL('#8f9294'));
    return yon;
  }

  for (const b of binalar) {
    let halka = [];
    for (let i = 0; i < b.p.length; i += 2) halka.push([b.p[i], b.p[i + 1]]);
    // Duvar ve korkuluk yüzlerinin dışa bakması için halka saat yönünün tersine olmalı; veri ne gelirse gelsin düzelt
    let iki = 0;
    for (let i = 0; i < halka.length; i++) { const [a1, b1] = halka[i], [a2, b2] = halka[(i + 1) % halka.length]; iki += a1 * b2 - a2 * b1; }
    if (iki < 0) halka.reverse();
    const o = b.o;
    if (b.t) {  // kırma ve sanayi çatısında duvarlar da aynı dikdörtgenden: çatı duvara birebir otursun
      const [ce, cn, ux, un, a, bb] = o, vx = -un, vn = ux;
      halka = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [ce + ux * a * s + vx * bb * t, cn + un * a * s + vn * bb * t]);
    }
    let gmin = Infinity, ce = 0, cn = 0;
    for (const [e, n] of halka) { gmin = Math.min(gmin, yuk(e, n)); ce += e; cn += n; }
    ce /= halka.length; cn /= halka.length;
    const taban = gmin - 1.2;                      // duvar zemine gömülür: eğimde boşluk kalmasın
    const r = b.r / 997, r2 = ozet(b.r, 7), r3 = ozet(b.r, 13);
    const siva = renkL(sec(AYAR.siva, r));
    let ust;

    if (b.t === 2) {  // sanayi: alçak, oluklu sac, sığ beşik çatı
      ust = gmin + 6.5 + r2 * 2.5;
      duvar(Y.sanayi, halka, taban, ust, renkL(sec(['#e3e4e2', '#d7dcdf', '#e8e2d6', '#cfd5d8'], r)), 6, 8, 4, 1, 0, b.r);
    } else if (b.c === 1 && b.k >= 2) {  // zemin katı dükkân
      const zk = gmin + AYAR.zeminKat;
      ust = zk + (b.k - 1) * KAT + 0.5;
      duvar(Y.dukkan, halka, taban, zk, siva, BOLME * 1.25, AYAR.zeminKat, 4, 1, -1.2 / AYAR.zeminKat, b.r);
      duvar(r2 < 0.5 ? Y.konutA : Y.konutB, halka, zk, ust, siva, BOLME, KAT, 4, 2, 0, b.r + 1);
    } else {
      ust = gmin + b.k * KAT + 0.5;
      duvar(r2 < 0.55 ? Y.konutA : Y.konutB, halka, taban, ust, siva, BOLME, KAT, 4, 2, -1.2 / KAT / 2, b.r);
    }

    if (b.t === 1) {  // kırma çatı (kiremit)
      const [oe, on, ux, un, a0, b0] = o, vx = -un, vn = ux;
      const a = a0 + AYAR.sacak, bb = b0 + AYAR.sacak, rr = Math.max(0, a - bb), tan = Math.tan(AYAR.catiEgimi);
      const sacCati = ozet(b.r, 41) < 0.16, tepe = ust + bb * tan, rgb = renkL(sec(sacCati ? AYAR.sac : AYAR.kiremit, r3));
      const CK = sacCati ? Y.metal : Y.kiremit;
      const E = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => P(oe + ux * a * s + vx * bb * t, ust, on + un * a * s + vn * bb * t));
      const R0 = P(oe - ux * rr, tepe, on - un * rr), R1 = P(oe + ux * rr, tepe, on + un * rr);
      const T = 2.8, egimBoy = 1 / Math.sin(AYAR.catiEgimi) / T;
      const yuzUV = (pts, dx, dz) => pts.map(p => [(p[0] * dx + p[2] * dz) / T, (p[1] - ust) * egimBoy]);
      // uzun yüzler (eğim yönü ±v), kalkan uçları (±u)
      CK.dortgen(E[0], E[1], R1, R0, rgb, yuzUV([E[0], E[1], R1, R0], ux, -un));
      CK.dortgen(E[2], E[3], R0, R1, rgb, yuzUV([E[2], E[3], R0, R1], ux, -un));
      CK.ucgen(E[1], E[2], R1, rgb, yuzUV([E[1], E[2], R1], vx, -vn));
      CK.ucgen(E[3], E[0], R0, rgb, yuzUV([E[3], E[0], R0], vx, -vn));
      const alt = E.map(p => [p[0], ust - 0.22, p[2]]);  // saçak kalınlığı
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4, disa = [(E[i][0] + E[j][0]) / 2 - oe, 0, (E[i][2] + E[j][2]) / 2 + on];
        Y.duz.dortgen(alt[i], alt[j], E[j], E[i], siva, null, disa);
      }
      if (r2 > 0.62 && a0 > 3 && b0 > 3) {  // güneye bakan yüzde ısıtıcı
        const sY = -vn > 0 ? 1 : -1;  // v vektörünün kuzey bileşeni negatifse +v güney
        const d = b0 * 0.45, pe = oe + vx * d * sY, pn = on + vn * d * sY;
        gunesIsitici(pe, ust + (bb - d) * tan + 0.1, -pn, ux, -un);
      }
    } else if (b.t === 2) {  // sanayi: sığ beşik çatı, metal
      const [oe, on, ux, un, a0, b0] = o, vx = -un, vn = ux;
      const a = a0 + 0.3, bb = b0 + 0.3, tepe = ust + bb * Math.tan(THREE.MathUtils.degToRad(7));
      const rgb = renkL(sec(AYAR.metal, r3));
      const E = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => P(oe + ux * a * s + vx * bb * t, ust, on + un * a * s + vn * bb * t));
      const S0 = P(oe - ux * a, tepe, on - un * a), S1 = P(oe + ux * a, tepe, on + un * a);
      const uv = (pts) => pts.map(p => [(p[0] * ux - p[2] * un) / 6, 0]);
      const uv2 = (pts) => pts.map(p => [(p[0] * vx - p[2] * vn) / 1.2, (p[0] * ux - p[2] * un) / 6]);
      Y.metal.dortgen(E[0], E[1], S1, S0, rgb, uv2([E[0], E[1], S1, S0]));
      Y.metal.dortgen(E[2], E[3], S0, S1, rgb, uv2([E[2], E[3], S0, S1]));
      const sv = renkL('#cfd2d0');
      const H0 = P(oe - ux * a0 + vx * b0, ust, on - un * a0 + vn * b0), H1 = P(oe - ux * a0 - vx * b0, ust, on - un * a0 - vn * b0);
      Y.duz.ucgen(H0, H1, P(oe - ux * a0, tepe, on - un * a0), sv, null, [-ux, 0, un]);
      const H2 = P(oe + ux * a0 + vx * b0, ust, on + un * a0 + vn * b0), H3 = P(oe + ux * a0 - vx * b0, ust, on + un * a0 - vn * b0);
      Y.duz.ucgen(H2, H3, P(oe + ux * a0, tepe, on + un * a0), sv, null, [ux, 0, -un]);
      void uv;
    } else {  // düz çatı: korkuluk (parapet), su yalıtımı, merdiven kulesi, ısıtıcı
      const rgb = renkL(sec(AYAR.beton, r3)), korkuluk = siva.clone().multiplyScalar(0.94);
      const ic = halka.map(([e, n]) => { const d = Math.hypot(e - ce, n - cn) || 1, k = Math.min(0.3, d * 0.2) / d; return [e + (ce - e) * k, n + (cn - n) * k]; });
      const kontur = ic.map(([e, n]) => new THREE.Vector2(e, n));
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(kontur, [])) {
        const pts = [i, j, k].map(q => P(ic[q][0], ust + 0.05, ic[q][1]));
        Y.beton.ucgen(pts[0], pts[1], pts[2], rgb, pts.map(p => [p[0] / 9, p[2] / 9]));
      }
      const pk = ust + 0.75;
      for (let i = 0; i < halka.length; i++) {
        const j = (i + 1) % halka.length, [ae, an] = halka[i], [be, bn] = halka[j];
        if (Math.hypot(be - ae, bn - an) < 0.4) continue;
        const disa = [bn - an, 0, be - ae];
        Y.duz.dortgen(P(ae, ust, an), P(be, ust, bn), P(be, pk, bn), P(ae, pk, an), korkuluk, null, disa);
        Y.duz.dortgen(P(ic[i][0], pk, ic[i][1]), P(ic[j][0], pk, ic[j][1]), P(ic[j][0], ust, ic[j][1]), P(ic[i][0], ust, ic[i][1]), korkuluk.clone().multiplyScalar(0.85), null, [-disa[0], 0, -disa[2]]);
        Y.duz.dortgen(P(ae, pk, an), P(be, pk, bn), P(ic[j][0], pk, ic[j][1]), P(ic[i][0], pk, ic[i][1]), korkuluk, null, [0, 1, 0]);
      }
      // yalnızca yeterince geniş çatılarda ekipman; ekipmanın çatı içinde kaldığını konturla denetle
      const icerde = (e, n) => { let s = false; for (let i = 0, j = ic.length - 1; i < ic.length; j = i++) { const [xi, yi] = ic[i], [xj, yj] = ic[j]; if ((yi > n) !== (yj > n) && e < (xj - xi) * (n - yi) / (yj - yi) + xi) s = !s; } return s; };
      if (b.k >= 3 && o === undefined) {
        const de = (r2 - 0.5) * 3, dn = (r3 - 0.5) * 3;
        if (icerde(ce + de + 1.6, cn + dn + 1.6) && icerde(ce + de - 1.6, cn + dn - 1.6) && icerde(ce + de + 1.6, cn + dn - 1.6) && icerde(ce + de - 1.6, cn + dn + 1.6))
          Y.duz.kutu(ce + de, ust + 1.3, -(cn + dn), 1.4, 1.4, 1.3, 1, 0, siva.clone().multiplyScalar(0.92));
      }
      if (r < 0.6) {
        for (let s = 0; s < (r < 0.25 ? 2 : 1); s++) {
          const pe = ce + (ozet(b.r, 20 + s) - 0.5) * 6, pn = cn + (ozet(b.r, 30 + s) - 0.5) * 6;
          if (icerde(pe - 1.3, pn - 1) && icerde(pe + 1.3, pn + 1) && icerde(pe - 1.3, pn + 1) && icerde(pe + 1.3, pn - 1)) gunesIsitici(pe, ust, -pn, 1, 0);
        }
      }
    }
  }
  return Y;
}

/* ---------- Şerit geometrisi: yol, kaldırım, su, ray, pist ---------- */
function seritler(liste, yuk, { genislik, ic = 0, kaldir = 0.1, boyTekrar = 10, duzSu = false, renk }) {
  const p = [], n = [], uv = [], idx = [], c = [];
  for (const s of liste) {
    const pts = [];
    for (let i = 0; i < s.p.length; i += 2) pts.push([s.p[i], s.p[i + 1]]);
    if (pts.length < 2) continue;
    const w = typeof genislik === 'function' ? genislik(s) : genislik, w0 = typeof ic === 'function' ? ic(s) : ic;
    // su yüzeyi yatay olsun: çizgi boyunca yumuşatılmış, en alçak komşuya göre
    let hs = null;
    if (duzSu) {
      const h = pts.map(([e, nn]) => yuk(e, nn));
      hs = h.map((_, i) => { let m = Infinity; for (let k = Math.max(0, i - 6); k <= Math.min(h.length - 1, i + 6); k++) m = Math.min(m, h[k]); return m; });
    }
    let boy = 0;
    const baslangic = p.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], tn = b[1] - a[1], L = Math.hypot(tx, tn) || 1; tx /= L; tn /= L;
      let ol = 1;
      if (i > 0 && i < pts.length - 1) {  // köşede gönye: şerit daralmasın
        const d1 = [pts[i][0] - a[0], pts[i][1] - a[1]], L1 = Math.hypot(...d1) || 1;
        ol = 1 / Math.max(0.5, (-d1[1] / L1) * (-tn) + (d1[0] / L1) * tx);
      }
      if (i > 0) boy += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const sx = -tn, sn = tx;  // sol normal
      for (const [k, d] of [[0, w / 2], [1, w0 ? w0 / 2 : -w / 2]]) {
        const dd = (w0 && k === 1) ? w0 / 2 : d;
        const e = pts[i][0] + sx * dd * ol, nn = pts[i][1] + sn * dd * ol;
        const y = (hs ? hs[i] : yuk(e, nn)) + kaldir;
        p.push(e, y, -nn); n.push(0, 1, 0); uv.push(k, boy / boyTekrar);
        if (renk) c.push(renk.r, renk.g, renk.b);
      }
    }
    const adet = pts.length;
    for (let i = 0; i < adet - 1; i++) {
      const L0 = baslangic + i * 2, R0 = L0 + 1, L1 = L0 + 2, R1 = L0 + 3;
      idx.push(L0, R0, L1, R0, R1, L1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (renk) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
// kaldırım: yolun iki yanında, iki ayrı şerit (sağ şeridin yönü ters çevrilir ki bordür yol tarafında kalsın)
function kaldirimlar(yollar, yuk) {
  const sol = [], sag = [];
  for (const y of yollar) {
    if (!y.k) continue;
    const p = y.p, ters = [];
    for (let i = p.length - 2; i >= 0; i -= 2) ters.push(p[i], p[i + 1]);
    sol.push({ ...y }); sag.push({ ...y, p: ters });
  }
  const ayar = { genislik: (s) => s.g + 4.4, ic: (s) => s.g + 0.1, kaldir: 0.28, boyTekrar: 2.2 };
  return [seritler(sol, yuk, ayar), seritler(sag, yuk, ayar)];
}

/* ---------- Ağaçlar: kış görünümü (yaprak döken ağaçlar çıplak, iğne yapraklılar yeşil). Konum ve tür TEMSİLİ ---------- */
function agacGeometrileri() {
  const birlestir = (parcalar) => {
    const p = [], n = [], uv = [], c = [], idx = [];
    for (const { g, renk } of parcalar) {
      const geo = g.index ? g : g;
      const b = p.length / 3, pz = geo.attributes.position, nz = geo.attributes.normal, u = geo.attributes.uv;
      for (let i = 0; i < pz.count; i++) {
        p.push(pz.getX(i), pz.getY(i), pz.getZ(i)); n.push(nz.getX(i), nz.getY(i), nz.getZ(i));
        uv.push(u ? u.getX(i) : 0.01, u ? u.getY(i) : 0.99); c.push(renk.r, renk.g, renk.b);
      }
      if (geo.index) for (const i of geo.index.array) idx.push(b + i); else for (let i = 0; i < pz.count; i++) idx.push(b + i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(idx);
    return g;
  };
  const govde = (h, r0, r1, seg) => { const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, true); g.translate(0, h / 2, 0); g.deleteAttribute('uv'); return g; };
  const tac = (detay, sx, sy, cy) => {
    const g = new THREE.IcosahedronGeometry(1, detay), pz = g.attributes.position;
    for (let i = 0; i < pz.count; i++) {
      const x = pz.getX(i), y = pz.getY(i), z = pz.getZ(i), s = 1 + 0.13 * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 - y);
      pz.setXYZ(i, x * s * sx, y * s * sy + cy, z * s * sx);
    }
    g.computeVertexNormals();
    // küresel UV: dal dokusu her yönden aynı yoğunlukta
    const uv = g.attributes.uv;
    for (let i = 0; i < pz.count; i++) uv.setXY(i, (Math.atan2(pz.getZ(i), pz.getX(i)) / Math.PI + 1) * 3, ((pz.getY(i) - cy) / sy * 0.5 + 0.5) * 3);
    return g;
  };
  const sekizyuz = (sx, sy, cy) => { const g = new THREE.OctahedronGeometry(1, 0); g.scale(sx, sy, sx); g.translate(0, cy, 0); return g; };
  const koni = (seg, r, y0, y1) => { const g = new THREE.ConeGeometry(r, y1 - y0, seg, 1, true); g.translate(0, (y0 + y1) / 2, 0); g.deleteAttribute('uv'); return g; };
  const kahve = renkL('#4a3d33'), beyaz = new THREE.Color(1, 1, 1);
  // gövdeden açılan ana dallar (çıplak ağacın iskeleti)
  const dallar = () => {
    const g = [];
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2 + 0.4, d = new THREE.CylinderGeometry(0.008, 0.018, 0.36, 4, 1, true);
      d.deleteAttribute('uv'); d.translate(0, 0.18, 0); d.rotateZ(0.6); d.rotateY(a); d.translate(0, 0.5, 0);
      g.push({ g: d, renk: kahve });
    }
    return g;
  };
  return {
    yaprakDoken: [
      birlestir([{ g: govde(0.62, 0.035, 0.022, 5), renk: kahve }, ...dallar(), { g: tac(1, 0.36, 0.38, 0.64), renk: beyaz }]),
      birlestir([{ g: sekizyuz(0.36, 0.4, 0.62), renk: beyaz }]),
    ],
    ignе: [
      birlestir([{ g: govde(0.2, 0.03, 0.025, 5), renk: kahve }, { g: koni(8, 0.3, 0.12, 0.72), renk: beyaz }, { g: koni(8, 0.22, 0.42, 1.0), renk: beyaz }]),
      birlestir([{ g: koni(5, 0.3, 0.1, 1.0), renk: beyaz }]),
    ],
    kavak: [
      birlestir([{ g: govde(0.3, 0.02, 0.012, 4), renk: kahve }, { g: tac(1, 0.085, 0.46, 0.56), renk: beyaz }]),
      birlestir([{ g: sekizyuz(0.085, 0.46, 0.56), renk: beyaz }]),
    ],
  };
}

function agaclariKur(agaclar, yuk, dal, dalSik, { parca = 1500, hafif = 0, kil = false } = {}) {
  const G = agacGeometrileri();
  // Beyaz makette taç dolu ve tek tonludur (dal dokusu yok)
  const dalMalzeme = kil ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
    : new THREE.MeshStandardMaterial({ vertexColors: true, alphaMap: dal, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  const kavakMalzeme = kil ? dalMalzeme
    : new THREE.MeshStandardMaterial({ vertexColors: true, alphaMap: dalSik, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  const derinlik = (d) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: d, alphaTest: 0.5, side: THREE.DoubleSide });
  const derinlikler = hafif === 0 && !kil ? new Map([[dalMalzeme, derinlik(dal)], [kavakMalzeme, derinlik(dalSik)]]) : null;
  const ignеMalzeme = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const turler = [
    { geo: G.yaprakDoken, mal: dalMalzeme, renk: kil ? AYAR.kil.agac : ['#6b6155', '#74685a', '#655c52', '#7a6c5a', '#67625b'] },  // çıplak dallar: gri-kahve
    { geo: G.ignе, mal: ignеMalzeme, renk: kil ? AYAR.kil.igne : ['#33422e', '#2d3b2a', '#3a4733', '#334031'] },
    { geo: G.kavak, mal: kavakMalzeme, renk: kil ? AYAR.kil.agac : ['#5a5346', '#534d42', '#5f584b'] },
  ];
  const oran = (hafif === 2 ? 0.25 : hafif === 1 ? 0.5 : 1) * (kil ? 0.6 : 1);  // makette daha seyrek: sahne sakin kalsın
  const kova = new Map();
  let adet = 0;
  for (const a of agaclar) {
    // Seyreltme ayrı bir tohumla: aynı tohum kullanılırsa kalan ağaçlar boy/yön/renkte tek tipe kayar
    if (oran < 1 && ozet(Math.round(a[0] * 10) ^ 0x5bd1e995, Math.round(a[1] * 10) * 31 + 17) >= oran) continue;
    adet++;
    const k = `${Math.floor(a[0] / parca)},${Math.floor(a[1] / parca)},${a[2]}`;
    if (!kova.has(k)) kova.set(k, []);
    kova.get(k).push(a);
  }
  const grup = new THREE.Group(), parcalar = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  const golgeAl = hafif < 2;
  for (const [anahtar, liste] of kova) {
    const tur = turler[+anahtar.split(',')[2]];
    const yakin = hafif < 2 ? new THREE.InstancedMesh(tur.geo[0], tur.mal, liste.length) : null;
    const uzak = new THREE.InstancedMesh(tur.geo[1], tur.mal, liste.length);
    let se = 0, sn = 0;
    liste.forEach(([e, n, , boy], i) => {
      const r = ozet(Math.round(e * 10), Math.round(n * 10));
      p.set(e, yuk(e, n) - 0.15, -n);
      const gen = boy * (0.85 + 0.3 * r);
      s.set(gen, boy, gen * (0.9 + 0.2 * ozet(i, 3)));
      q.setFromAxisAngle(up, r * 6.283);
      m.compose(p, q, s);
      if (yakin) yakin.setMatrixAt(i, m);
      uzak.setMatrixAt(i, m);
      c.set(sec(tur.renk, ozet(i, 11))).multiplyScalar(0.92 + 0.16 * r);
      if (yakin) yakin.setColorAt(i, c);
      uzak.setColorAt(i, c);
      se += e; sn += n;
    });
    for (const im of yakin ? [yakin, uzak] : [uzak]) { im.computeBoundingSphere(); im.receiveShadow = golgeAl; grup.add(im); }
    if (yakin) {
      yakin.castShadow = hafif === 0;
      if (derinlikler && derinlikler.has(tur.mal)) yakin.customDepthMaterial = derinlikler.get(tur.mal);
    }
    parcalar.push({ yakin, uzak, x: se / liste.length, z: -sn / liste.length });
  }
  return { grup, parcalar, adet };
}

/* ---------- Gökyüzü: yükseklikle koyulaşan mavi, ufukta pus, güneş halesi ---------- */
function gokKubbe(gunesYon, zirveR = AYAR.zirve, ufukR = AYAR.ufuk, hale = 1) {
  const mal = new THREE.ShaderMaterial({
    uniforms: { zirve: { value: renkL(zirveR) }, ufuk: { value: renkL(ufukR) }, gunes: { value: gunesYon }, hale: { value: hale } },
    vertexShader: `varying vec3 vY; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vY = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `uniform vec3 zirve; uniform vec3 ufuk; uniform vec3 gunes; uniform float hale; varying vec3 vY;
      void main(){ vec3 d = normalize(vY); float h = max(d.y, 0.0);
        vec3 r = mix(ufuk, zirve, pow(h, 0.38));
        float g = max(dot(d, gunes), 0.0);
        r += hale * vec3(1.0, 0.93, 0.8) * (pow(g, 900.0) * 6.0 + pow(g, 40.0) * 0.12 + pow(g, 6.0) * 0.05);
        gl_FragColor = vec4(r, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const k = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), mal);
  k.frustumCulled = false; k.renderOrder = -1;
  return k;
}

async function baslat() {
  const params = new URLSearchParams(location.search);
  const hafifParam = Number(params.get('hafif'));
  const hafif = hafifParam === 2 ? 2 : hafifParam === 1 ? 1 : 0;
  const golgeAcik = hafif < 2;
  // Görsel stil: varsayılan beyaz maket; ?stil=gercekci eski dokulu görünüm
  const kil = params.get('stil') !== 'gercekci';
  const K = AYAR.kil;

  const meta = await json('data/maket/meta.json');
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: hafif === 0,
    logarithmicDepthBuffer: false,
  });
  renderer.setPixelRatio(hafif > 0 ? 1 : Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = kil ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = golgeAcik;
  if (golgeAcik) renderer.shadowMap.type = hafif === 1 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  document.getElementById('sahne').appendChild(renderer.domElement);

  const yukle = (ad) => new THREE.TextureLoader().loadAsync(`data/maket/zemin_${ad}.jpg`).then(d => { d.colorSpace = THREE.SRGBColorSpace; d.anisotropy = renderer.capabilities.getMaxAnisotropy(); return d; });
  const [yuk, binalar, agaclar, yollar, sular, raylar, pistler, dG, dS, dM] = await Promise.all([
    yukseklikYukle(meta), json('data/maket/binalar.json'), json('data/maket/agaclar.json'), json('data/maket/yollar.json'),
    json('data/maket/sular.json'), json('data/maket/raylar.json'), json('data/maket/pistler.json'),
    ...(kil ? [null, null, null] : [yukle('genis'), yukle('sehir'), yukle('merkez')]),
  ]);

  const sahne = new THREE.Scene();
  sahne.fog = kil ? new THREE.Fog(K.ufuk, 14000, 70000) : new THREE.Fog(AYAR.pus, 5000, 48000);

  // Işık: gerçek güneş açısı
  const az = THREE.MathUtils.degToRad(AYAR.gunesAzimut), el = THREE.MathUtils.degToRad(AYAR.gunesYukseklik);
  const yon = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  const gokYap = () => kil ? gokKubbe(yon, K.zirve, K.ufuk, 0) : gokKubbe(yon);
  const gok = gokYap();
  sahne.add(gok);
  {  // gökyüzünden çevre ışığı (su ve çatılarda yansıma için)
    const pm = new THREE.PMREMGenerator(renderer), gs = new THREE.Scene(); gs.add(gokYap());
    sahne.environment = pm.fromScene(gs, 0, 1, 5000).texture; sahne.environmentIntensity = 0.55; pm.dispose();
  }

  // Üç katman zemin
  AYRINTI = ayrintiDokusu(renderer);
  const A = meta.alanlar;
  const genis = araziMesh(A.genis.kutu, 120, yuk, dG, A.sehir.kutu, 6, kil);
  const sehir = araziMesh(A.sehir.kutu, 30, yuk, dS, A.merkez.kutu, 1.5, kil);
  const merkez = araziMesh(A.merkez.kutu, 10, yuk, dM, null, 0, kil);
  if (!golgeAcik) genis.receiveShadow = sehir.receiveShadow = merkez.receiveShadow = false;
  sahne.add(genis, sehir, merkez);

  // Yollar, kaldırımlar, su, ray, pist
  const ofset = (m, f) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f * 2 });
  const boyanan = [];  // [malzeme, tema anahtarı]: tema değişince yeniden boyanır
  const duzMal = (anahtar, f) => { const m = ofset(new THREE.MeshStandardMaterial({ color: renkL(K[anahtar]), roughness: 1 }), f); boyanan.push([m, anahtar]); return m; };
  const yolMal = (cizgili) => kil ? duzMal(cizgili ? 'anaYol' : 'tas', -2)
    : ofset(new THREE.MeshStandardMaterial({ map: doku(yolDokusu(cizgili), renderer), roughness: 0.9 }), -2);
  const ana = yollar.filter(y => y.c), tali = yollar.filter(y => !y.c);
  const kat = new THREE.Group();
  const ekle = (g, mal, golge = true) => { const m = new THREE.Mesh(g, mal); m.receiveShadow = golgeAcik && golge; kat.add(m); return m; };
  ekle(seritler(tali, yuk, { genislik: (s) => s.g, kaldir: 0.3, boyTekrar: 14 }), yolMal(false));
  ekle(seritler(ana, yuk, { genislik: (s) => s.g, kaldir: 0.34, boyTekrar: 12 }), yolMal(true));
  const kMal = kil ? duzMal('kaldirim', -1.5) : ofset(new THREE.MeshStandardMaterial({ map: doku(kaldirimDokusu(), renderer), color: renkL('#b3afa6'), roughness: 0.95 }), -1.5);
  for (const g of kaldirimlar(yollar, yuk)) ekle(g, kMal);
  const suMal = kil ? duzMal('su', -1) : ofset(new THREE.MeshStandardMaterial({ color: renkL('#4a6574'), roughness: 0.08, metalness: 0.1, normalMap: doku(suDokusu(), renderer, false), normalScale: new THREE.Vector2(0.35, 0.35) }), -1);
  ekle(seritler(sular, yuk, { genislik: (s) => s.g, kaldir: 0.2, boyTekrar: 30, duzSu: true }), suMal);
  ekle(seritler(raylar, yuk, { genislik: 4.2, kaldir: 0.4, boyTekrar: 2.4 }), kil ? duzMal('ray', -2) : ofset(new THREE.MeshStandardMaterial({ map: doku(rayDokusu(), renderer), color: renkL('#8a8075'), roughness: 1 }), -2));
  ekle(seritler(pistler.filter(p => p.t), yuk, { genislik: (s) => s.g, kaldir: 0.25, boyTekrar: 60 }), kil ? duzMal('anaYol', -2) : ofset(new THREE.MeshStandardMaterial({ map: doku(pistDokusu(true), renderer), roughness: 0.9 }), -2));
  ekle(seritler(pistler.filter(p => !p.t), yuk, { genislik: 18, kaldir: 0.22, boyTekrar: 30 }), kil ? duzMal('tas', -2) : ofset(new THREE.MeshStandardMaterial({ map: doku(pistDokusu(false), renderer), roughness: 0.9 }), -2));
  sahne.add(kat);

  // Binalar
  if (kil) Object.assign(AYAR, K.paletler);  // makette bina paleti: açık, uyumlu tonlar
  const Y = binalariKur(binalar, yuk);
  const cephe = kil ? {} : {
    konutA: doku(konutCephesi(false), renderer), konutB: doku(konutCephesi(true), renderer),
    dukkan: doku(dukkanCephesi(), renderer), sanayi: doku(sanayiCephesi(), renderer),
    kiremit: doku(kiremitDokusu(), renderer), beton: doku(betonDokusu(), renderer), metal: doku(metalCatiDokusu(), renderer),
  };
  const yapilar = new THREE.Group();
  for (const [ad, y] of Object.entries(Y)) {
    if (!y.p.length) continue;
    const mal = kil ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })
      : new THREE.MeshStandardMaterial({ vertexColors: true, map: cephe[ad] || null, roughness: ad === 'metal' ? 0.5 : 0.9, metalness: ad === 'metal' ? 0.3 : 0 });
    const m = new THREE.Mesh(y.geometri(), mal);
    m.castShadow = m.receiveShadow = golgeAcik;
    yapilar.add(m);
  }
  sahne.add(yapilar);

  // Ağaçlar
  const { grup: agacGrup, parcalar, adet: agacAdet } = agaclariKur(agaclar, yuk, doku(dalDokusu(), renderer, false), doku(dalDokusu(5200, 0.6), renderer, false), { hafif, kil });
  sahne.add(agacGrup);

  const zemin0 = yuk(0, 0);
  const gunes = new THREE.DirectionalLight(kil ? '#fff8ee' : '#fff0da', kil ? 2.7 : 3.3);
  if (golgeAcik) {
    const golgeBoy = hafif === 1 ? 1024 : 4096;
    gunes.shadow.mapSize.set(golgeBoy, golgeBoy); gunes.shadow.bias = -0.0003; gunes.shadow.normalBias = 0.5;
    Object.assign(gunes.shadow.camera, { near: 100, far: 14000 });
    gunes.castShadow = true;
  } else {
    gunes.position.copy(yon).multiplyScalar(6000);
  }
  const yarimKure = kil ? new THREE.HemisphereLight('#eef0f2', '#a99f8c', 0.7) : new THREE.HemisphereLight('#c9d8e6', '#7d705e', 0.55);
  sahne.add(gunes, gunes.target, yarimKure);

  /* Sahne teması (yalnızca maket stilinde): <html data-tema> değişince canlı uygulanır.
     temel: gök/pus için temiz ve kirli tonlar; uygulama katmanı kirlilik pusunu bunun üstüne karıştırır. */
  const temel = {
    gok: { zirve: gok.material.uniforms.zirve.value.clone(), ufuk: gok.material.uniforms.ufuk.value.clone() },
    pus: { renk: sahne.fog.color.clone(), yakin: sahne.fog.near, uzak: sahne.fog.far },
    gokKirli: { zirve: new THREE.Color('#8e9aa6'), ufuk: new THREE.Color('#d6cbb8') }, pusKirli: new THREE.Color('#cdc4b4'),
  };
  const binaMalzemeleri = yapilar.children.map(m => m.material);
  const agacMalzemeleri = new Set(); agacGrup.traverse(o => { if (o.material) agacMalzemeleri.add(o.material); });
  let tema = 'acik';
  function temaUygula(ad) {
    if (!kil || !AYAR.kil.temalar[ad]) return tema;
    const P = AYAR.kil.temalar[ad]; tema = ad;
    // koyu temada yollar hafifçe kendi ışığını verir: güneşe dönük olmayan yamaçta da çizgi kaybolmaz
    for (const [m, k] of boyanan) { m.color.set(P[k]); m.emissive.set(P[k]).multiplyScalar(k === 'su' ? 0 : (P.yolIsima || 0)); }
    for (const z of [genis, sehir, merkez]) { z.material.color.set(P.kagit); z.material.userData.kontur.value.set(P.kontur); }
    for (const m of binaMalzemeleri) m.color.setScalar(P.bina);
    for (const m of agacMalzemeleri) m.color.setScalar(P.agac);
    temel.gok.zirve.set(P.zirve); temel.gok.ufuk.set(P.ufuk);
    gok.material.uniforms.zirve.value.copy(temel.gok.zirve); gok.material.uniforms.ufuk.value.copy(temel.gok.ufuk);
    temel.pus.renk.set(P.ufuk); temel.pus.yakin = P.sisYakin; temel.pus.uzak = P.sisUzak;
    sahne.fog.color.copy(temel.pus.renk); sahne.fog.near = P.sisYakin; sahne.fog.far = P.sisUzak;
    temel.gokKirli.zirve.set(P.gokKirli[0]); temel.gokKirli.ufuk.set(P.gokKirli[1]); temel.pusKirli.set(P.pusKirli);
    gunes.intensity = P.gunes; yarimKure.intensity = P.hemi; yarimKure.color.set(P.hemiUst); yarimKure.groundColor.set(P.hemiAlt);
    sahne.environmentIntensity = P.cevre;
    return tema;
  }
  const ilkTema = document.documentElement.dataset.tema || params.get('tema');
  if (ilkTema === 'koyu') temaUygula('koyu');
  new MutationObserver(() => temaUygula(document.documentElement.dataset.tema === 'koyu' ? 'koyu' : 'acik'))
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

  const kamera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 3, 120000);
  kamera.position.set(-3600, zemin0 + 1500, 5600);  // açılış: güneybatıdan bütün şehir, arkada Keşiş dağları
  const kontrol = new MapControls(kamera, renderer.domElement);
  kontrol.target.set(400, zemin0, -900);
  kontrol.maxPolarAngle = THREE.MathUtils.degToRad(82); kontrol.minDistance = 25; kontrol.maxDistance = 16000;
  kontrol.enableDamping = true; kontrol.dampingFactor = 0.08; kontrol.screenSpacePanning = false; kontrol.zoomToCursor = true;
  kontrol.update();

  // Kamera görünümleri ve yumuşak geçiş (1/2/3 tuşları veya window.maket.git)
  const gorunumler = {
    genel:   { poz: new THREE.Vector3(-3600, zemin0 + 1500, 5600), hedef: new THREE.Vector3(400, zemin0, -900) },
    merkez:  { poz: new THREE.Vector3(-700, yuk(80, 180) + 480, 920), hedef: new THREE.Vector3(80, yuk(80, 180), -180) },
    mahalle: { poz: new THREE.Vector3(-140, yuk(120, 200) + 125, 160), hedef: new THREE.Vector3(120, yuk(120, 200), -200) },
  };
  let gecis = null;
  function git(ad, sureMs = 1500) {
    const g = gorunumler[ad];
    if (!g) return false;
    gecis = {
      bas: performance.now(),
      sure: Math.max(100, sureMs),
      p0: kamera.position.clone(), p1: g.poz,
      t0: kontrol.target.clone(), t1: g.hedef,
    };
    return true;
  }
  kontrol.addEventListener('start', () => { gecis = null; });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    if (e.key === '1') git('genel');
    else if (e.key === '2') git('merkez');
    else if (e.key === '3') git('mahalle');
  });

  let birlestir = null, ao = null;
  if (params.get('ao') === '1') {  // köşe kararması: pahalı, yalnızca sabit görüntü için
    birlestir = new EffectComposer(renderer);
    birlestir.addPass(new RenderPass(sahne, kamera));
    ao = new GTAOPass(sahne, kamera, innerWidth, innerHeight);
    ao.updateGtaoMaterial({ radius: 6, distanceExponent: 1.5, thickness: 4, scale: 1.1, samples: 16 });
    ao.blendIntensity = 0.8;
    birlestir.addPass(ao); birlestir.addPass(new OutputPass());
  }
  addEventListener('resize', () => {
    kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); birlestir?.setSize(innerWidth, innerHeight);
  });

  // Gölge kameranın baktığı yeri izler (yakında dar ve keskin, uzakta geniş); titreşmesin diye texel'e oturtulur.
  const gk = gunes.shadow.camera;
  let sonYaricap = 0;
  function golgeyiTasi() {
    if (!golgeAcik) return;
    const uz = kamera.position.distanceTo(kontrol.target);
    const yr = THREE.MathUtils.clamp(Math.round(uz * 1.0 / 100) * 100, 400, 7000);
    if (yr !== sonYaricap) { Object.assign(gk, { left: -yr, right: yr, top: yr, bottom: -yr }); gk.updateProjectionMatrix(); sonYaricap = yr; }
    const tx = (2 * yr) / gunes.shadow.mapSize.x, h = kontrol.target.clone();
    h.x = Math.round(h.x / tx) * tx; h.z = Math.round(h.z / tx) * tx;
    gunes.target.position.copy(h); gunes.position.copy(yon).multiplyScalar(6000).add(h);
  }
  // Kamera sınırları: şehir kutusunun dışına kaçmasın, yerin altına girmesin
  const [se0, sn0, se1, sn1] = A.sehir.kutu;
  function sinirla() {
    const t = kontrol.target, dx = THREE.MathUtils.clamp(t.x, se0 - 1500, se1 + 1500) - t.x, dz = THREE.MathUtils.clamp(t.z, -sn1 - 1500, -sn0 + 1500) - t.z;
    if (dx || dz) { t.x += dx; t.z += dz; kamera.position.x += dx; kamera.position.z += dz; }
    const hy = yuk(t.x, -t.z), fark = hy - t.y; t.y += fark * 0.2; kamera.position.y += fark * 0.2;
    const zy = yuk(kamera.position.x, -kamera.position.z) + 8;
    if (kamera.position.y < zy) kamera.position.y = zy;
  }
  // Ağaç ayrıntı düzeyi: yakında ayrıntılı, uzakta sade, çok uzakta gizli
  function agaclariSec() {
    const kx = kamera.position.x, kz = kamera.position.z, yuks = kamera.position.y - zemin0;
    const yakinSinir = hafif === 2 ? 0 : hafif === 1 ? 500 : 1300 + yuks * 0.3;
    const uzakSinir = hafif === 2 ? Math.max(4000, yuks * 2 + 1800) : hafif === 1 ? Math.max(5500, yuks * 2.5 + 2400) : Math.max(7000, yuks * 3 + 3000);
    for (const p of parcalar) {
      const d = Math.hypot(p.x - kx, p.z - kz);
      if (p.yakin) p.yakin.visible = d < yakinSinir;
      p.uzak.visible = d >= yakinSinir && d < uzakSinir;
    }
  }

  const sureler = [];
  let once = performance.now();
  renderer.setAnimationLoop(() => {
    const t = performance.now(); sureler.push(t - once); once = t; if (sureler.length > 60) sureler.shift();
    if (gecis) {
      const u = Math.min(1, (t - gecis.bas) / gecis.sure);
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      kamera.position.lerpVectors(gecis.p0, gecis.p1, e);
      kontrol.target.lerpVectors(gecis.t0, gecis.t1, e);
      const zy = yuk(kamera.position.x, -kamera.position.z) + 8;
      if (kamera.position.y < zy) kamera.position.y = zy;
      if (u >= 1) gecis = null;
      kontrol.update();
    } else {
      kontrol.update(); sinirla();
    }
    gok.position.copy(kamera.position);
    golgeyiTasi(); agaclariSec();
    if (birlestir) birlestir.render(); else renderer.render(sahne, kamera);
  });
  document.getElementById('yukleniyor')?.remove();
  window.maket = {
    sahne, kamera, kontrol, renderer, ao, yuk, hafif, git, stil: kil ? 'maket' : 'gercekci', temel, tema: (ad) => ad ? temaUygula(ad) : tema,
    fps: () => sureler.length ? Math.round(1000 / (sureler.reduce((a, b) => a + b, 0) / sureler.length)) : 0,
    bilgi: () => ({ bina: binalar.length, agac: agacAdet, ucgen: renderer.info.render.triangles, cagri: renderer.info.render.calls }),
  };
  document.body.dataset.hazir = '1';
}

baslat().catch(h => {
  const y = document.getElementById('yukleniyor');
  if (y) y.textContent = 'HATA: ' + h.message;
  console.error(h);
});

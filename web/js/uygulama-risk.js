/* OVA uygulaması – ana haritada göreli risk boyaması, en riskli bölge çipleri ve yol akışı.
 * GERÇEK: şehir tahmini (tahmin.json / geri test), saatlik kapak yüksekliği (hava_saatlik.json, Open-Meteo),
 *         arazi, bina ve yol verisi (OSM). VARSAYIM: kaynak ağırlıkları (kapak-risk.js). Bölge değerleri ölçüm değildir.
 * Yol akışı TEMSİLÎDİR (araç sayımı yok).
 */
import * as THREE from 'three';
import { riskKatmani } from './kapak-risk.js';
import { ORTAK } from './kapak-pus.js';
import { json, sayi } from './uygulama-veri.js';

const K = Math.PI / 180 * 6371008.8;
const BOLGE_SAYISI = 3;
const TOZ_ADET = 10, TOZ_YARICAP_M = 380;   // bölge başına hafif toz bulutu
const OKUL_ETIKET = 3, SINIR = 50, SIS_BOY_M = 600, SIS_YUKSEKLIK_M = 35;
const CIP_YUKSEKLIK_M = 6;
const kac = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Risk dokusunu arazinin üstüne seren ince örtü: binalar dahil şehri hafifçe boyar */
function ortu(R, yuk) {
  const { x: x0, y: y0, z: w, w: h } = R.kutu;
  const g = new THREE.PlaneGeometry(w, h, Math.ceil(w / 125), Math.ceil(h / 125));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const dogu = x0 + w / 2 + p.getX(i), kuzey = y0 + h / 2 + p.getY(i);
    p.setXYZ(i, dogu, yuk(dogu, kuzey) + 2, -kuzey);
  }
  g.computeBoundingSphere();
  const U = { doku: { value: R.doku }, acik: ORTAK.ovaRiskAcik, gorunur: { value: 1 } };
  const mal = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D doku; uniform float acik; uniform float gorunur; varying vec2 vUv;
      void main(){ vec4 r = texture2D(doku, vUv); float oran = r.r * 2.0;   // bölge ÷ istasyon
        vec3 pal = oran <= 0.75 ? vec3(0.243, 0.486, 0.420)
          : oran <= 1.05 ? mix(vec3(0.243, 0.486, 0.420), vec3(0.788, 0.541, 0.141), (oran - 0.75) / 0.3)
          : mix(vec3(0.788, 0.541, 0.141), vec3(0.784, 0.271, 0.180), min(1.0, (oran - 1.05) / 0.4));
        float a = r.a * acik * gorunur * (0.16 + 0.38 * smoothstep(0.85, 1.5, oran));
        if (a < 0.005) discard;
        gl_FragColor = vec4(pal, a); }`,
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(g, mal);
  m.renderOrder = 7;
  return { m, U };
}

/* Yumuşak sis bulutu dokusu (bir kez çizilir) */
function sisDokusu() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(0.45, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export async function riskHaritasiKur({ maket, meta, hassas, istasyonlar, kok, sahne3b }) {
  const [binalar, yollar, hava, mahalleJ] = await Promise.all([json('data/maket/binalar.json'), json('data/yollar.geojson'), json('data/hava_saatlik.json'), json('data/mahalleler.json')]);
  const koken = meta.koken, k0 = Math.cos(koken[1] * Math.PI / 180);
  const ist = istasyonlar.map((s) => ({ rol: s.rol, dogu: (s.boylam - koken[0]) * K * k0, kuzey: (s.enlem - koken[1]) * K }));
  const saglik = hassas.filter((y) => y.tur === 'hastane');
  const R = riskKatmani({ binalar, yollar, koken, maket, zemin0: maket.yuk(0, 0), istasyonlar: ist, saglik });
  const O = ortu(R, maket.yuk);
  maket.sahne.add(O.m);
  const blh = new Map(hava.saatler.map((x) => [x.t, x.boundary_layer_height]));

  /* Okul bölgelerinde sis (ÖRNEK): göreli değeri sınırı aşan okulun üstünde bulut; en kirli üçüne etiket */
  const okullar = hassas.filter((y) => y.tur === 'okul' || y.tur === 'anaokulu');
  const sisDoku = sisDokusu();
  const sisler = okullar.map((o) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sisDoku, color: '#a8977f', transparent: true, opacity: 0, depthWrite: false, fog: false }));
    sp.position.copy(sahne3b.yerel(o.dogu, o.kuzey)); sp.position.y += SIS_YUKSEKLIK_M;
    sp.scale.set(SIS_BOY_M, SIS_BOY_M * 0.55, 1); sp.renderOrder = 9; sp.visible = false;
    maket.sahne.add(sp);
    return { o, sp };
  });
  const okulCipleri = Array.from({ length: OKUL_ETIKET }, () => {
    const el = document.createElement('div');
    el.className = 'cip bolge-cip okul-cip asim';
    kok.appendChild(el);
    return { el, nokta: null };
  });
  function sisGuncelle(goster) {
    const degerli = sisler.map((x) => ({ ...x, deger: goster ? R.noktaDegeri(x.o.dogu, x.o.kuzey) ?? 0 : 0 }));
    for (const x of degerli) {
      const asim = Math.max(0, (x.deger - SINIR) / SINIR);
      x.sp.visible = asim > 0;
      x.sp.material.opacity = Math.min(0.45, 0.22 + asim * 0.3);
    }
    const kirli = degerli.filter((x) => x.deger > SINIR).sort((a, b) => b.deger - a.deger);
    okulCipleri.forEach((c, i) => {
      const x = kirli[i];
      c.el.hidden = !x; c.nokta = x ? sahne3b.yerel(x.o.dogu, x.o.kuzey) : null;
      if (!x) return;
      c.el.innerHTML = `<span class="sira">O</span>${kac(x.o.ad)} · kirli <b>~${sayi(x.deger)}</b><small>ÖRNEK</small>`;
      c.el.title = `Okul bölgesi (ÖRNEK): göreli risk ${sayi(x.deger)} µg/m³, sınır ${SINIR}. Okulda ölçüm yok; değer şehir tahmininin arazi + bina + yol verisine göre dağıtılmasıdır.`;
    });
  }

  /* Kirli bölgelerde çok hafif, yavaş kıpırdayan toz (TEMSİLÎ): yalnız sınırı aşan bölgelerde */
  let tohum = 3;
  const rnd = () => { tohum = (tohum * 16807) % 2147483647; return tohum / 2147483647; };
  const tozlar = Array.from({ length: BOLGE_SAYISI * TOZ_ADET }, () => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sisDoku, color: '#b9a17c', transparent: true, opacity: 0, depthWrite: false, fog: false }));
    const boy = 160 + rnd() * 220;
    sp.scale.set(boy, boy * 0.6, 1); sp.visible = false; sp.renderOrder = 9;
    maket.sahne.add(sp);
    return { sp, aci: rnd() * Math.PI * 2, uzak: Math.sqrt(rnd()) * TOZ_YARICAP_M, faz: rnd() * 6.28, hiz: 0.04 + rnd() * 0.05, merkez: null, guc: 0 };
  });
  function tozGuncelle(liste) {
    tozlar.forEach((t, i) => {
      const b = liste[Math.floor(i / TOZ_ADET)];
      const asim = b ? Math.max(0, (b.deger - SINIR) / SINIR) : 0;
      t.guc = asim > 0 ? Math.min(0.18, 0.07 + asim * 0.15) : 0;
      t.sp.visible = t.guc > 0;
      t.merkez = b ? sahne3b.yerel(b.dogu, b.kuzey) : null;
    });
  }
  function tozKare(t) {
    for (const z of tozlar) {
      if (!z.sp.visible || !z.merkez) continue;
      const a = z.aci + t * z.hiz;
      z.sp.position.set(z.merkez.x + Math.cos(a) * z.uzak, z.merkez.y + 18 + Math.sin(t * 0.3 + z.faz) * 8, z.merkez.z + Math.sin(a) * z.uzak);
      z.sp.material.opacity = z.guc * (0.7 + 0.3 * Math.sin(t * 0.5 + z.faz));
    }
  }

  const cipler = Array.from({ length: BOLGE_SAYISI }, () => {
    const el = document.createElement('div');
    el.className = 'cip bolge-cip';
    kok.appendChild(el);
    return { el, nokta: null };
  });
  let durum = { risk: true, kapakH: null };

  /* tarih (YYYY-MM-DD), saat (0–23), pm: şehir değeri (tahmin ya da ölçüm) */
  function guncelle(tarih, saat, pm) {
    const kapakH = blh.get(`${tarih}T${String(saat).padStart(2, '0')}:00`);
    durum = { ...durum, kapakH: kapakH ?? null };
    const goster = durum.risk && kapakH != null;
    O.U.gorunur.value = goster ? 1 : 0;
    if (!goster) { cipler.forEach((c) => { c.nokta = null; c.el.hidden = true; }); sisGuncelle(false); tozGuncelle([]); return; }
    R.guncelle(kapakH, pm);
    sisGuncelle(true);
    // bölgeler mahalle adıyla (OSM mahalle merkezleri): merkez noktadaki göreli değer, en yüksek üçü
    const enRiskli = mahalleJ.yerler.map((m) => ({ ...m, deger: R.noktaDegeri(m.dogu, m.kuzey) ?? 0 })).sort((a, b) => b.deger - a.deger).slice(0, BOLGE_SAYISI);
    tozGuncelle(enRiskli);
    enRiskli.forEach((b, i) => {
      const c = cipler[i];
      c.nokta = sahne3b.yerel(b.dogu, b.kuzey);
      c.el.hidden = false;
      c.el.classList.toggle('asim', b.deger > 50);
      c.el.innerHTML = `<span class="sira">${i + 1}</span>${kac(b.ad)} Mah. <b>~${sayi(b.deger)}</b><small>GÖRELİ</small>`;
      c.el.title = `Göreli risk: şehir değeri (${sayi(pm)} µg/m³) bu saatin kapak yüksekliğine (${sayi(kapakH)} m) ve bina + yol yoğunluğuna göre dağıtıldı. Ölçüm değildir.`;
    });
  }

  function katman({ risk = durum.risk }) {
    durum = { ...durum, risk };
    if (!risk) { O.U.gorunur.value = 0; cipler.forEach((c) => { c.el.hidden = true; }); sisGuncelle(false); tozGuncelle([]); }
  }

  /* Çipler noktanın altına; istasyon ve iş çipleriyle çakışırsa aşağı kayar, ekran kenarından taşmaz */
  const kesisir = (a, b) => a.x < b.right && b.left < a.x + a.w && a.y < b.bottom && b.top < a.y + a.h;
  function kare(t) {
    tozKare(t);
    const dolu = [...kok.querySelectorAll('.cip.istasyon, .cip:not(.bolge-cip):not(.hassas)')].filter((e) => e.style.visibility !== 'hidden').map((e) => e.getBoundingClientRect());
    for (const c of [...okulCipleri, ...cipler]) {
      if (!c.nokta || c.el.hidden) continue;
      const k = sahne3b.ekranKoord(c.nokta, CIP_YUKSEKLIK_M);
      c.el.style.visibility = k.gorunur ? 'visible' : 'hidden';
      if (!k.gorunur) continue;
      const w = c.el.offsetWidth, h = c.el.offsetHeight;
      const r = { x: Math.min(innerWidth - w - 8, Math.max(8, k.x - w / 2)), y: k.y + 6, w, h };
      for (let i = 0; i < 4 && dolu.some((d) => kesisir(r, d)); i++) r.y += h + 4;
      dolu.push({ left: r.x, right: r.x + w, top: r.y, bottom: r.y + h });
      c.el.style.transform = `translate(${Math.round(r.x)}px,${Math.round(r.y)}px)`;
    }
  }

  return { guncelle, katman, kare, R };
}

/* OVA uygulaması – 3B katman. maket.js'e dokunmaz; window.maket sahnesine nesne ekler.
 * İş = gerçek yol parçası üstünde parlayan şerit (+ seçilince etki alanı). İstasyon = zeminde yumuşak ölçüm bölgesi.
 * Toz bulutu TEMSİLİDİR: işin yaratacağı tozun gösterimidir, ölçüm değildir. Şehir geneli kirlilik yalnızca gök tonuyla hissettirilir.
 */
import * as THREE from 'three';
import { noktaCizgiMesafesi, ETKI_YARICAPI_M } from './uygulama-veri.js';

// Veri skalası: css/pafta.css ile aynı (açık maket üstünde okunur, doygun renk yalnızca veride)
export const RENK = { uygun: '#3e7c6b', tasi: '#c98a24', ertele: '#c8452e', soluk: '#7a827f', dusuk: '#3e7c6b', orta: '#c98a24', yuksek: '#c8452e' };
const SERIT_YUKSEKLIK_M = 2.5;
const SERIT_MIN_GENISLIK_M = 14;
const SERIT_GENISLIK_ORANI = 0.011;     // kamera uzaklığına göre şerit kalınlığı (uzakta da okunur)
const SERIT_MAX_GENISLIK_M = 90;
const SECILI_GENISLEME = 0.35;          // seçili işin şeridi bu oranda kalınlaşır
const GENISLIK_TOLERANSI = 0.04;        // genişlik bu orandan az değişirse geometri yenilenmez
const TOZ_PARCACIK = 70;                 // iş başına parçacık (toplam ≤ 6 × 70)
const TOZ_BOYUT_M = 120;
const TOZ_TAVAN_M = 110;
const TOZ_YANAL_M = 55;
const ISTASYON_BOLGE_M = 210;
const UCUS_MS = 1100;
const ACILIS_HEDEF = { dogu: 250, kuzey: 750 };
const ACILIS_UZAKLIK_M = 5600;
const UCUS_UZAKLIK_M = 1500;
const UCUS_MIN_EGIM = THREE.MathUtils.degToRad(32);
const NOKTA_UCUS_MIN_M = 400;   // tek nokta olsa da çok yaklaşma
const NOKTA_UCUS_PAY = 1.1;     // kümenin kenarları ekran kenarına yapışmasın
const GECIS_HIZI = 5;                    // uniform yumuşatma (1/sn) ≈ 300 ms
const GOK_KIRLI = { zirve: new THREE.Color('#8e9aa6'), ufuk: new THREE.Color('#d6cbb8') };
const PUS_KIRLI = { renk: new THREE.Color('#cdc4b4'), yakin: 3200, uzak: 30000 };

const yumusat = (m, hedef, dt) => m + (hedef - m) * (1 - Math.exp(-GECIS_HIZI * dt));

/* Şerit enine alfa profili: yumuşak hale + parlak çekirdek (u = 0..1 enine) */
let SERIT_DOKUSU = null;
function seritDokusu() {
  if (SERIT_DOKUSU) return SERIT_DOKUSU;
  const c = document.createElement('canvas'); c.width = 128; c.height = 4;
  const g = c.getContext('2d'), img = g.createImageData(128, 4);
  for (let x = 0; x < 128; x++) {
    const k = 1 - Math.abs((x + 0.5) / 64 - 1);
    const cekirdek = THREE.MathUtils.smoothstep(k, 0.30, 0.62), hale = k * k;
    const a = Math.round(255 * (0.28 * hale + 0.72 * cekirdek));
    for (let y = 0; y < 4; y++) { const o = (y * 128 + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = a; img.data[o + 3] = 255; }
  }
  g.putImageData(img, 0, 0);
  SERIT_DOKUSU = new THREE.CanvasTexture(c);
  return SERIT_DOKUSU;
}
function seritMalzemesi() {
  return new THREE.MeshBasicMaterial({ color: RENK.uygun, alphaMap: seritDokusu(), transparent: true, opacity: 0, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
}

/* Koyu sahnede halkalar ve dolgu sönük kalmasın: tüm bölge malzemeleri bu ortak değerleri paylaşır */
const KOYU_GUC = { value: 0 };
function bolgeMalzemesi(yaricap) {
  return new THREE.ShaderMaterial({
    uniforms: { A: { value: new THREE.Vector2() }, B: { value: new THREE.Vector2() }, yaricap: { value: yaricap },
      renk: { value: new THREE.Color(RENK.soluk) }, opaklik: { value: 0 }, dolgu: { value: 0.14 }, zaman: { value: 0 }, koyu: KOYU_GUC },
    vertexShader: `varying vec2 vXZ; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vXZ = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec2 A; uniform vec2 B; uniform float yaricap; uniform vec3 renk; uniform float opaklik; uniform float dolgu; uniform float zaman; uniform float koyu;
      varying vec2 vXZ;
      void main(){ vec2 ab = B - A; float t = clamp(dot(vXZ - A, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
        float d = length(vXZ - (A + ab * t)) / yaricap;
        float ic = (1.0 - smoothstep(0.0, 1.0, d)) * dolgu;
        float tarama = step(0.55, fract((vXZ.x + vXZ.y) / 14.0)) * step(d, 1.0);   // şantiye taraması: alan çizgi değil yüzey olarak okunsun
        ic = ic * 0.7 + tarama * dolgu * 1.6;
        float halka = exp(-pow((d - 1.0) / mix(0.035, 0.045, koyu), 2.0)) * mix(0.55, 0.95, koyu);
        float nabiz = exp(-pow((d - fract(zaman * 0.25)) / 0.05, 2.0)) * 0.12 * step(d, 1.0);
        vec3 r = mix(renk, renk * 1.35 + 0.06, koyu);
        gl_FragColor = vec4(r, (ic * (1.0 + koyu) + halka + nabiz) * opaklik); }`,
    transparent: true, depthTest: false, depthWrite: false,
  });
}

function tozMalzemesi() {
  return new THREE.ShaderMaterial({
    uniforms: { zaman: { value: 0 }, yogunluk: { value: 0 }, olcek: { value: 800 }, renk: { value: new THREE.Color('#b9a17c') } },
    vertexShader: `attribute float tohum; uniform float zaman; uniform float olcek; varying float vSolma;
      void main(){ float f = fract(tohum * 7.31 + zaman * (0.035 + 0.03 * fract(tohum * 3.1)));
        vec3 p = position; p.y += f * ${TOZ_TAVAN_M.toFixed(1)}; p.x += sin(zaman * 0.3 + tohum * 20.0) * 12.0 * f;
        vSolma = smoothstep(0.0, 0.15, f) * (1.0 - smoothstep(0.55, 1.0, f));
        vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
        gl_PointSize = min(220.0, ${TOZ_BOYUT_M.toFixed(1)} * (0.6 + 0.8 * f) * olcek / -mv.z);
        gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float yogunluk; uniform vec3 renk; varying float vSolma;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, r)); a *= a;
        gl_FragColor = vec4(renk, a * 0.5 * vSolma * yogunluk); }`,
    transparent: true, depthWrite: false,
  });
}

function seritGeometrisi(p, yuk) {
  const poz = [], yan = [], dik = [], boy = [], idx = [], uv = [];
  let L = 0;
  const n = p.length / 2;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 2, b = Math.min(n - 1, i + 1) * 2;
    let tx = p[b] - p[a], tn = p[b + 1] - p[a + 1];
    const l = Math.hypot(tx, tn) || 1; tx /= l; tn /= l;
    if (i > 0) L += Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]);
    const y = yuk(p[i * 2], p[i * 2 + 1]) + SERIT_YUKSEKLIK_M;
    for (const s of [-1, 1]) { poz.push(p[i * 2], y, -p[i * 2 + 1]); yan.push(s); dik.push(-tn, -tx); boy.push(L); uv.push((s + 1) / 2, L / 46); }
    if (i < n - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  g.setAttribute('yan', new THREE.Float32BufferAttribute(yan, 1));
  g.setAttribute('dik', new THREE.Float32BufferAttribute(dik, 2));
  g.setAttribute('boy', new THREE.Float32BufferAttribute(boy, 1));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.userData.merkez = Float32Array.from(poz);
  return g;
}

/* Kenar noktalarını verilen genişliğe göre CPU'da yerleştir */
function seritGenislet(g, genislik) {
  const pz = g.attributes.position, m = g.userData.merkez, yn = g.attributes.yan, dk = g.attributes.dik;
  for (let i = 0; i < pz.count; i++) {
    const o = yn.getX(i) * genislik * 0.5;
    pz.setXYZ(i, m[i * 3] + dk.getX(i) * o, m[i * 3 + 1], m[i * 3 + 2] + dk.getY(i) * o);
  }
  pz.needsUpdate = true;
  g.userData.genislik = genislik;
}

function bolgeMesh(merkezX, merkezZ, yariGenislik, yukseklik, mal) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(yariGenislik * 2, yariGenislik * 2), mal);
  m.rotation.x = -Math.PI / 2;
  m.position.set(merkezX, yukseklik, merkezZ);
  m.frustumCulled = false;
  return m;
}

function tozBulutu(p, yuk) {
  const poz = [], tohum = [];
  let rnd = 1;
  const r = () => { rnd = (rnd * 16807) % 2147483647; return rnd / 2147483647; };
  const n = p.length / 2;
  for (let i = 0; i < TOZ_PARCACIK; i++) {
    const k = Math.floor(r() * (n - 1)) * 2, t = r();
    const x = p[k] + (p[k + 2] - p[k]) * t + (r() - 0.5) * 2 * TOZ_YANAL_M;
    const nn = p[k + 1] + (p[k + 3] - p[k + 1]) * t + (r() - 0.5) * 2 * TOZ_YANAL_M;
    poz.push(x, yuk(x, nn) + 4, -nn); tohum.push(r());
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3));
  g.setAttribute('tohum', new THREE.Float32BufferAttribute(tohum, 1));
  const pts = new THREE.Points(g, tozMalzemesi());
  pts.frustumCulled = false;
  return pts;
}

export function sahneKur(maket, meta) {
  const { sahne, kamera, kontrol, renderer, yuk } = maket;
  const zemin0 = yuk(0, 0);
  const isNesneleri = new Map();
  const istasyonNesneleri = [];
  const atmosfer = { simdi: 0, hedef: 0 };

  /* Gök kubbesi (maket.js içindeki ShaderMaterial) ve sis: yalnızca ton değişir */
  let gok = null;
  sahne.traverse((o) => { if (!gok && o.material?.uniforms?.zirve && o.material.uniforms.ufuk) gok = o.material.uniforms; });
  // maket.js açık/koyu sahne temasını değiştirince temiz ve kirli tonlar maket.temel'den canlı okunur
  const T = window.maket?.temel;
  const gokTemiz = T ? T.gok : gok ? { zirve: gok.zirve.value.clone(), ufuk: gok.ufuk.value.clone() } : null;
  const pusTemiz = T ? T.pus : { renk: sahne.fog.color.clone(), yakin: sahne.fog.near, uzak: sahne.fog.far };
  const gokKirli = T ? T.gokKirli : GOK_KIRLI;
  const pusKirliRenk = T ? T.pusKirli : PUS_KIRLI.renk;

  function isEkle(is) {
    const seritMal = seritMalzemesi();
    const serit = new THREE.Mesh(seritGeometrisi(is.p, yuk), seritMal);
    seritGenislet(serit.geometry, SERIT_MIN_GENISLIK_M);
    serit.renderOrder = 12; serit.frustumCulled = false;
    const A = new THREE.Vector2(is.p[0], -is.p[1]), B = new THREE.Vector2(is.p.at(-2), -is.p.at(-1));
    const bolgeMal = bolgeMalzemesi(ETKI_YARICAPI_M);
    bolgeMal.uniforms.A.value.copy(A); bolgeMal.uniforms.B.value.copy(B);
    const yari = A.distanceTo(B) / 2 + ETKI_YARICAPI_M * 1.15;
    const bolge = bolgeMesh((A.x + B.x) / 2, (A.y + B.y) / 2, yari, yuk(is.orta.dogu, is.orta.kuzey) + 1.5, bolgeMal);
    bolge.renderOrder = 10;
    const toz = tozBulutu(is.p, yuk);
    toz.renderOrder = 14;
    sahne.add(bolge, serit, toz);
    isNesneleri.set(is.no, {
      is, seritMal, serit, bolgeMal, toz,
      hedef: { renk: new THREE.Color(RENK.uygun), opaklik: 1, bolge: 0, toz: 0, secili: 0 },
      merkez: new THREE.Vector3(is.orta.dogu, yuk(is.orta.dogu, is.orta.kuzey), -is.orta.kuzey),
    });
  }

  function istasyonEkle(ist) {
    const k = meta.koken, K = Math.PI / 180 * 6371008.8;
    const dogu = (ist.boylam - k[0]) * K * Math.cos(THREE.MathUtils.degToRad(k[1])), kuzey = (ist.enlem - k[1]) * K;
    const mal = bolgeMalzemesi(ISTASYON_BOLGE_M);
    mal.uniforms.A.value.set(dogu, -kuzey); mal.uniforms.B.value.set(dogu, -kuzey);
    mal.uniforms.dolgu.value = 0.22;
    // istasyon halkası çizilmez: iki ölçüm noktası "bölge" gibi okunuyordu; şehrin içi göreli risk katmanında (uygulama-risk.js)
    const kayit = { ist, mal, dogu, kuzey, hedefRenk: new THREE.Color(RENK.soluk), merkez: new THREE.Vector3(dogu, yuk(dogu, kuzey), -kuzey) };
    istasyonNesneleri.push(kayit);
    return kayit;
  }

  /* Durum aktarımı: ana modül her değişiklikte çağırır */
  function isGorunumu(no, { renk, opaklik, secili, toz }) {
    const n = isNesneleri.get(no);
    if (!n) return;
    n.hedef.renk.set(renk); n.hedef.opaklik = opaklik; n.hedef.secili = secili ? 1 : 0;
    n.hedef.bolge = secili ? 1 : 0; n.hedef.toz = toz;
  }
  function istasyonRengi(kayit, renk) { kayit.hedefRenk.set(renk); }
  function atmosferAyarla(oran) { atmosfer.hedef = THREE.MathUtils.clamp(oran, 0, 1); }

  /* Kamera uçuşu (ease-in-out) */
  let ucus = null;
  kontrol.addEventListener('start', () => { ucus = null; });
  function ucusBaslat(hedef, konum) {
    ucus = { bas: performance.now(), h0: kontrol.target.clone(), k0: kamera.position.clone(), h1: hedef.clone(), k1: konum.clone() };
  }
  function iseUc(no) {
    const n = isNesneleri.get(no);
    if (!n) return;
    const yon = kamera.position.clone().sub(kontrol.target);
    const yatay = Math.hypot(yon.x, yon.z) || 1;
    const egim = Math.max(UCUS_MIN_EGIM, Math.atan2(yon.y, yatay));
    const d = new THREE.Vector3(yon.x / yatay * Math.cos(egim), Math.sin(egim), yon.z / yatay * Math.cos(egim)).multiplyScalar(UCUS_UZAKLIK_M);
    ucusBaslat(n.merkez, n.merkez.clone().add(d));
  }
  /* Açılış: şehir merkezine daha yakın, aynı bakış yönü */
  {
    const yon = kamera.position.clone().sub(kontrol.target).normalize();
    kontrol.target.set(ACILIS_HEDEF.dogu, yuk(ACILIS_HEDEF.dogu, ACILIS_HEDEF.kuzey), -ACILIS_HEDEF.kuzey);
    kamera.position.copy(kontrol.target).addScaledVector(yon, ACILIS_UZAKLIK_M);
    kamera.lookAt(kontrol.target);
  }
  const baslangic = { hedef: kontrol.target.clone(), konum: kamera.position.clone() };

  /* Paneller haritanın solunu ve altını kaplar: görüş merkezini boş alana kaydır */
  let kayma = { x: 0, y: 0 };
  function gorusKaydir(x, y) {
    kayma = { x, y };
    kamera.setViewOffset(innerWidth, innerHeight, -x, y, innerWidth, innerHeight);
  }
  addEventListener('resize', () => gorusKaydir(kayma.x, kayma.y));
  const genelBakis = () => ucusBaslat(baslangic.hedef, baslangic.konum);
  /* Nokta kümesini (ör. bir kurumun okulları) panelin kaplamadığı alana sığdır; bakış yönü korunur */
  function noktalaraUc(noktalar) {
    if (!noktalar?.length) return;
    const kure = new THREE.Box3().setFromPoints(noktalar).getBoundingSphere(new THREE.Sphere());
    const yaricap = Math.max(NOKTA_UCUS_MIN_M, kure.radius);
    const tanD = Math.tan(THREE.MathUtils.degToRad(kamera.fov) / 2);
    const serbest = Math.min(tanD * kamera.aspect * Math.max(0.2, 1 - 2 * kayma.x / innerWidth), tanD * Math.max(0.2, 1 - 2 * kayma.y / innerHeight));
    const uzaklik = Math.min(kontrol.maxDistance, yaricap * NOKTA_UCUS_PAY / serbest);
    const yon = kamera.position.clone().sub(kontrol.target);
    const yatay = Math.hypot(yon.x, yon.z) || 1;
    const egim = Math.max(UCUS_MIN_EGIM, Math.atan2(yon.y, yatay));
    const d = new THREE.Vector3(yon.x / yatay * Math.cos(egim), Math.sin(egim), yon.z / yatay * Math.cos(egim)).multiplyScalar(uzaklik);
    ucusBaslat(kure.center, kure.center.clone().add(d));
  }

  /* Ekran izdüşümü (HTML çipler için) */
  const v = new THREE.Vector3();
  function ekranKoord(nokta, yukseklik = 0) {
    v.copy(nokta); v.y += yukseklik; v.project(kamera);
    return { gorunur: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05, x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }
  const yerel = (dogu, kuzey) => new THREE.Vector3(dogu, yuk(dogu, kuzey), -kuzey);

  /* Tıklama ile iş seçme: zemin düzlemiyle kesişim, şeride uzaklık */
  const isin = new THREE.Raycaster(), fare = new THREE.Vector2(), duzlem = new THREE.Plane(new THREE.Vector3(0, 1, 0), -zemin0), kesisim = new THREE.Vector3();
  function tiklananIs(x, y) {
    fare.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    isin.setFromCamera(fare, kamera);
    if (!isin.ray.intersectPlane(duzlem, kesisim)) return null;
    const esik = Math.max(60, kamera.position.distanceTo(kesisim) * 0.02);
    let enIyi = null;
    for (const [no, n] of isNesneleri) {
      const d = noktaCizgiMesafesi(kesisim.x, -kesisim.z, n.is.p);
      if (d < esik && (!enIyi || d < enIyi.d)) enIyi = { no, d };
    }
    return enIyi?.no ?? null;
  }

  /* Her kare: uçuş, yumuşak geçişler, atmosfer */
  let anlik = true;   // ilk karede geçişsiz başla
  function kare(dtGercek, t) {
    const dt = anlik ? 60 : dtGercek;
    anlik = false;
    if (ucus) {
      const s = Math.min(1, (performance.now() - ucus.bas) / UCUS_MS);
      const e = s < 0.5 ? 4 * s * s * s : 1 - Math.pow(-2 * s + 2, 3) / 2;
      kontrol.target.lerpVectors(ucus.h0, ucus.h1, e);
      kamera.position.lerpVectors(ucus.k0, ucus.k1, e);
      kamera.lookAt(kontrol.target); kamera.updateMatrixWorld();
      if (s >= 1) ucus = null;
    }
    const uzaklik = kamera.position.distanceTo(kontrol.target);
    const genislik = THREE.MathUtils.clamp(uzaklik * SERIT_GENISLIK_ORANI, SERIT_MIN_GENISLIK_M, SERIT_MAX_GENISLIK_M);
    const olcek = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2)));
    for (const n of isNesneleri.values()) {
      const sm = n.seritMal, bu = n.bolgeMal.uniforms, tu = n.toz.material.uniforms;
      sm.color.lerp(n.hedef.renk, 1 - Math.exp(-GECIS_HIZI * dt)); bu.renk.value.copy(sm.color);
      n.secili = yumusat(n.secili ?? 0, n.hedef.secili, dt);
      sm.opacity = yumusat(sm.opacity, n.hedef.opaklik, dt);
      const w = genislik * (1 + SECILI_GENISLEME * n.secili);
      if (Math.abs(w - n.serit.geometry.userData.genislik) > w * GENISLIK_TOLERANSI) seritGenislet(n.serit.geometry, w);
      bu.zaman.value = t;
      bu.opaklik.value = yumusat(bu.opaklik.value, n.hedef.bolge, dt);
      tu.yogunluk.value = yumusat(tu.yogunluk.value, n.hedef.toz, dt * 0.7);
      tu.zaman.value = t; tu.olcek.value = olcek;
      n.toz.visible = tu.yogunluk.value > 0.01;
    }
    for (const s of istasyonNesneleri) {
      s.mal.uniforms.renk.value.lerp(s.hedefRenk, 1 - Math.exp(-GECIS_HIZI * dt));
      s.mal.uniforms.opaklik.value = yumusat(s.mal.uniforms.opaklik.value, 1, dt);
      s.mal.uniforms.zaman.value = t;
    }
    KOYU_GUC.value = document.documentElement.dataset.tema === 'koyu' ? 1 : 0;
    atmosfer.simdi = yumusat(atmosfer.simdi, atmosfer.hedef, dt * 0.6);
    const a = atmosfer.simdi;
    /* maket.js'in özgün göğü ve sisi üstüne yalnızca şehir geneli kirlilik tonu */
    if (gok) {
      gok.zirve.value.copy(gokTemiz.zirve).lerp(gokKirli.zirve, a * 0.55);
      gok.ufuk.value.copy(gokTemiz.ufuk).lerp(gokKirli.ufuk, a * 0.7);
    }
    sahne.fog.color.copy(pusTemiz.renk).lerp(pusKirliRenk, a * 0.7);
    sahne.fog.near = THREE.MathUtils.lerp(pusTemiz.yakin, Math.min(pusTemiz.yakin, PUS_KIRLI.yakin), a);
    sahne.fog.far = THREE.MathUtils.lerp(pusTemiz.uzak, Math.min(pusTemiz.uzak, PUS_KIRLI.uzak), a);
  }

  return { gorusKaydir, isEkle, istasyonEkle, isGorunumu, istasyonRengi, atmosferAyarla, iseUc, noktalaraUc, genelBakis, ekranKoord, yerel, tiklananIs, kare, isNesneleri, ucusta: () => Boolean(ucus) };
}

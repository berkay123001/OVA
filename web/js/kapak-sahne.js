/* OVA · Kapak sayfası – 3B sahne: kapak, kapak altı boyaması, pus, kamera uçuşu.
 * Salih'in maket görünümü ve teması olduğu gibi kullanılır (window.maket); ışık, gök, sis değiştirilmez.
 * Noktasal işaretler (istasyon, sağlık kurumları) HTML çipleri olarak kapak-notlar.js'te çizilir.
 */
import * as THREE from 'three';
import { ORTAK, sahneyiYamala, kapakYuzeyi } from './kapak-pus.js';

/* Veri skalası: pafta.css ile aynı (uygun → taşı → kirli) */
const VERI = { temiz: new THREE.Color('#3e7c6b'), sinir: new THREE.Color('#c98a24'), asim: new THREE.Color('#c8452e') };
const PUS = { acik: new THREE.Color('#b9a68a'), koyu: new THREE.Color('#5a4c3e') };
const yumusat = (m, h, dt, hiz = 4) => m + (h - m) * (1 - Math.exp(-hiz * dt));

export function pmRengi(pm) {
  if (pm == null) return VERI.temiz.clone();
  if (pm <= 35) return VERI.temiz.clone();
  if (pm <= 60) return VERI.temiz.clone().lerp(VERI.sinir, (pm - 35) / 25);
  return VERI.sinir.clone().lerp(VERI.asim, Math.min(1, (pm - 60) / 60));
}

export function sahneKur(maket, { istasyonlar, hassas }) {
  const { sahne, kamera, kontrol, yuk } = maket;
  const zemin0 = yuk(0, 0);
  sahneyiYamala(sahne);
  const kapak = kapakYuzeyi(60000);
  sahne.add(kapak);

  const pinler = hassas.map((h, i) => {
    const z = yuk(h.dogu, h.kuzey);
    return { ...h, i, zemin: z, tepe: new THREE.Vector3(h.dogu, z + 4, -h.kuzey) };
  });
  const ist = istasyonlar.map((s) => ({ ...s, nokta: new THREE.Vector3(s.dogu, yuk(s.dogu, s.kuzey) + 6, -s.kuzey) }));

  /* Kamera uçuşu: yumuşak, kullanıcı tutunca iptal; isteğe bağlı çok yavaş yörünge */
  let ucus = null, suzulme = null;
  kontrol.addEventListener('start', () => { ucus = null; suzulme = null; });
  const zeminli = (v) => new THREE.Vector3(v[0], zemin0 + v[1], v[2]);
  function uc(hedefPoz, hedefBak, sure = 2600, suz = 0) {
    ucus = { bas: performance.now(), sure, p0: kamera.position.clone(), p1: zeminli(hedefPoz), t0: kontrol.target.clone(), t1: zeminli(hedefBak) };
    suzulme = suz ? { hiz: suz } : null;
  }
  function anindaKonumla(hedefPoz, hedefBak) {
    kamera.position.copy(zeminli(hedefPoz)); kontrol.target.copy(zeminli(hedefBak)); kontrol.update(); ucus = null;
  }

  const durum = { kapakH: 60, kapakHedef: 60, pm: 30, pmHedef: 30, alarm: false, vurgu: 0, vurguHedef: 0.6 };
  const ekran = new THREE.Vector3();
  function ekranKonumu(v) {
    ekran.copy(v).project(kamera);
    if (ekran.z > 1) return null;
    return { x: (ekran.x + 1) / 2 * innerWidth, y: (1 - ekran.y) / 2 * innerHeight };
  }
  /* Geçiş: kapak altı boyaması söner ve yeniden yumuşakça açılır (bölüm değişince, alarm gelince) */
  function gecis() { durum.vurgu = 0; }

  let once = performance.now();
  function kare() {
    const t = performance.now(), dt = Math.min(0.25, (t - once) / 1000); once = t;
    durum.kapakH = yumusat(durum.kapakH, durum.kapakHedef, dt, 3);
    durum.pm = yumusat(durum.pm, durum.pmHedef, dt, 3);
    durum.vurguHedef = durum.alarm ? 1 : 0.45;
    durum.vurgu = yumusat(durum.vurgu, durum.vurguHedef, dt, 1.6);

    const kapakY = zemin0 + durum.kapakH;
    kapak.position.y = kapakY;
    kapak.material.uniforms.zaman.value = t / 1000;
    kapak.material.uniforms.opak.value = durum.vurgu;
    ORTAK.ovaKapakY.value = kapakY;
    ORTAK.ovaRenk.value.copy(pmRengi(durum.pm));
    ORTAK.ovaVurgu.value = durum.vurgu;
    ORTAK.ovaPusYog.value = THREE.MathUtils.clamp((durum.pm - 30) / 200, 0, 0.6);
    ORTAK.ovaPusRenk.value.copy(maket.tema?.() === 'koyu' ? PUS.koyu : PUS.acik);

    if (ucus) {
      const u = Math.min(1, (t - ucus.bas) / ucus.sure), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      kamera.position.lerpVectors(ucus.p0, ucus.p1, e);
      kontrol.target.lerpVectors(ucus.t0, ucus.t1, e);
      if (u >= 1) ucus = null;
    } else if (suzulme) {
      const a = suzulme.hiz * dt, h = kontrol.target, p = kamera.position;
      const dx = p.x - h.x, dz = p.z - h.z, c = Math.cos(a), s = Math.sin(a);
      p.x = h.x + dx * c - dz * s; p.z = h.z + dx * s + dz * c;
    }
    requestAnimationFrame(kare);
  }
  requestAnimationFrame(kare);

  return {
    zemin0, pinler, ist, durum, uc, anindaKonumla, ekranKonumu, gecis,
    ayarla({ kapakH, pm, istPm, ani = false }) {
      if (kapakH != null) { durum.kapakHedef = kapakH; if (ani) durum.kapakH = kapakH; }
      if (pm != null) { durum.pmHedef = pm; if (ani) durum.pm = pm; }
      if (istPm) ist.forEach((s) => { s.pm = istPm[s.rol]; });
    },
  };
}

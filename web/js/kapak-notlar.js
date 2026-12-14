/* OVA · Kapak sayfası – açıklama katmanı.
 * 1) Bölüm notları: haritadaki bir noktaya çizgiyle bağlı, canlı değerli açıklama kutuları.
 * 2) İsim etiketleri: hastane ve anaokulları adıyla; kapağın kaç metre altında/üstünde olduğu yazar.
 * Bütün sayılar sahne durumundan (veriden) okunur.
 */
import * as THREE from 'three';
import { el, sayi } from './kapak-ui.js';

const SVGNS = 'http://www.w3.org/2000/svg';

export const kisaAd = (ad) => ad
  .replace(/Binali Y\S+ Üniversitesi\s*/i, '')
  .replace(/Eğitim [Vv]e Araştırma Hastanesi/, 'EAH')
  .replace(/Eğitim [Vv]e Araştırma Merkezi/, 'Araştırma Mrk.')
  .replace('Aile Sağlığı Merkezi', 'ASM')
  .replace('Polikinlikler', '· Poliklinik').replace('Acil Bölümü', '· Acil').replace('Yerleşkesi', '')
  .replace('Erzincan Özel ', '').trim();

export function notKatmani(S, maket) {
  const kok = el('etiketler');
  const cizim = document.createElementNS(SVGNS, 'svg');
  cizim.id = 'not-cizgi';
  kok.appendChild(cizim);
  let aktif = [];

  /* Görünen en yüksek dağ noktası (kameranın baktığı yöne göre), birkaç karede bir */
  const adaylar = [];
  for (let e = -24000; e <= 24000; e += 1000) for (let n = -24000; n <= 24000; n += 1000) {
    const h = maket.yuk(e, n);
    if (h - S.zemin0 > 600) adaylar.push({ v: new THREE.Vector3(e, h, -n), h, e, n });
  }
  let dag = null, sayac = 0;
  function dagSec() {
    let en = null;
    for (const a of adaylar) {
      const k = S.ekranKonumu(a.v);
      if (!k || k.x < innerWidth * 0.28 || k.x > innerWidth * 0.72 || k.y < 90 || k.y > innerHeight * 0.55) continue;
      if (!en || a.h > en.h) en = a;
    }
    dag = en;
  }
  const yonAdi = (e, n) => { const a = (Math.atan2(e, n) * 180 / Math.PI + 360) % 360; return ['Kuzey', 'Kuzeydoğu', 'Doğu', 'Güneydoğu', 'Güney', 'Güneybatı', 'Batı', 'Kuzeybatı'][Math.round(a / 45) % 8]; };

  /* Kapağın zemine değdiği yer: şehirden dağa giden çizgi üstünde zeminin kapağı geçtiği ilk nokta */
  function suCizgisi() {
    if (!dag) return null;
    const kapakY = S.zemin0 + S.durum.kapakH;
    for (let t = 0.02; t <= 1; t += 0.01) {
      const e = dag.e * t, n = dag.n * t, h = maket.yuk(e, n);
      if (h > kapakY) return new THREE.Vector3(e, kapakY, -n);
    }
    return null;
  }

  const noktalar = {
    istasyon: (rol = 'ana') => S.ist.find((s) => s.rol === rol)?.nokta,
    dag: () => dag?.v,
    dagMetin: () => dag ? { baslik: `${yonAdi(dag.e, dag.n)}daki dağlar · ${sayi(dag.h)} m`, fark: dag.h - S.zemin0 - S.durum.kapakH } : null,
    suCizgisi,
    pin: (bul) => S.pinler.find(bul),
  };

  function kur(liste) {
    temizle();
    aktif = liste.map((n, j) => {
      const d = document.createElement('div');
      d.className = 'not ' + (n.sinif || '');
      d.style.animationDelay = `${0.25 + j * 0.45}s`;
      d.innerHTML = `<b class="not-baslik"></b><span class="not-metin"></span>`;
      kok.appendChild(d);
      const c = document.createElementNS(SVGNS, 'line'); c.setAttribute('class', 'not-hat'); c.style.animationDelay = d.style.animationDelay;
      const o = document.createElementNS(SVGNS, 'circle'); o.setAttribute('r', 4); o.setAttribute('class', 'not-uc'); o.style.animationDelay = d.style.animationDelay;
      cizim.append(c, o);
      return { ...n, d, c, o, bas: d.querySelector('.not-baslik'), met: d.querySelector('.not-metin'), son: '' };
    });
  }
  function temizle() { for (const a of aktif) { a.d.remove(); a.c.remove(); a.o.remove(); } aktif = []; }

  function guncelle() {
    if (sayac++ % 15 === 0) dagSec();
    const solS = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--panel-gen')) + 30;
    const dolu = [];   // bu karede yerleşen not kutuları: üst üste binmesin
    const cakisir = (r) => dolu.some((d) => !(r.x + r.w + 8 < d.x || r.x > d.x + d.w + 8 || r.y + r.h + 8 < d.y || r.y > d.y + d.h + 8));
    for (const a of aktif) {
      const nokta = a.nokta();
      const k = nokta && S.ekranKonumu(nokta);
      const metin = a.metin();
      const gorunur = !!(k && metin && k.x > solS - 30 && k.x < innerWidth - solS + 30 && k.y > 60 && k.y < innerHeight - 140);
      a.d.style.visibility = a.c.style.visibility = a.o.style.visibility = gorunur ? 'visible' : 'hidden';
      if (!gorunur) continue;
      const anahtar = metin.baslik + '|' + metin.metin;
      if (anahtar !== a.son) { a.bas.textContent = metin.baslik; a.met.textContent = metin.metin; a.son = anahtar; }
      const w = a.d.offsetWidth, h = a.d.offsetHeight;
      const yerles = (dx, dy) => ({ x: Math.max(solS, Math.min(innerWidth - solS - w, k.x + dx - (dx < 0 ? w : 0))), y: Math.max(190, Math.min(innerHeight - 190 - h, k.y + dy - (dy < 0 ? h : 0))), w, h });
      let r = [[a.dx, a.dy], [-a.dx, a.dy], [a.dx, -a.dy], [-a.dx, -a.dy]].map(([dx, dy]) => yerles(dx, dy)).find((c) => !cakisir(c));
      if (!r) { r = yerles(a.dx, a.dy); while (cakisir(r) && r.y < innerHeight - 190 - h) r.y += 12; }
      dolu.push(r);
      a.kutu = { left: r.x, right: r.x + r.w, top: r.y, bottom: r.y + r.h };
      const { x, y } = r;
      a.d.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      const bx = Math.max(x, Math.min(x + w, k.x)), by = k.y < y ? y : k.y > y + h ? y + h : y + h / 2;
      a.c.setAttribute('x1', k.x); a.c.setAttribute('y1', k.y); a.c.setAttribute('x2', bx); a.c.setAttribute('y2', by);
      a.o.setAttribute('cx', k.x); a.o.setAttribute('cy', k.y);
    }
  }

  /* --- İsim etiketleri (hastane ve anaokulları; okullar yalnızca nokta + üzerine gelince ipucu) --- */
  const isimler = S.pinler.filter((p) => p.tur !== 'okul').map((p) => {
    const d = document.createElement('div'); d.className = 'isim';
    d.innerHTML = `<i class="isim-nokta"></i><span class="isim-yazi"><b>${kisaAd(p.ad)}</b><small></small></span>`;
    kok.appendChild(d);
    return { p, d, alt: d.querySelector('small'), oncelik: /Acil|EAH/.test(p.ad) ? 0 : 1 };
  }).sort((a, b) => a.oncelik - b.oncelik);

  function isimleriGuncelle(alarm, dolular = []) {
    const yerlesen = [...dolular, ...aktif.filter((a) => a.d.style.visibility === 'visible' && a.kutu).map((a) => a.kutu)];
    const kapakY = S.zemin0 + S.durum.kapakH;
    const notluNoktalar = new Set(aktif.map((a) => a.nokta()));   // notu olan yerin ayrıca isim etiketi olmasın
    const sagSinir = (document.getElementById('kararlar')?.getBoundingClientRect().left ?? innerWidth) - 8;
    for (const it of isimler) {
      const k = !notluNoktalar.has(it.p.tepe) && S.ekranKonumu(it.p.tepe);
      if (!k) { it.d.style.opacity = 0; continue; }
      const fark = kapakY - it.p.zemin;
      it.alt.textContent = fark > 0 ? `kapağın ${sayi(fark)} m altında` : `kapağın ${sayi(-fark)} m üstünde`;
      it.d.classList.toggle('alti', fark > 0);
      it.d.classList.toggle('alarm', alarm && fark > 0);
      const disarida = k.x < 320 || k.x > innerWidth - 320 || k.y < 70 || k.y > innerHeight - 150;
      if (disarida) { it.d.style.opacity = 0; continue; }
      const w = it.d.offsetWidth || 140, h = it.d.offsetHeight || 30;
      const x = k.x - 6, y = k.y - h / 2;
      const kutu = { left: x, right: x + w, top: y, bottom: y + h };
      const cakisir = kutu.right > sagSinir || yerlesen.some((r) => !(kutu.right < r.left - 4 || kutu.left > r.right + 4 || kutu.bottom < r.top - 4 || kutu.top > r.bottom + 4));
      it.d.classList.toggle('sadece-nokta', cakisir);   // her karede kaldır-ekle yapma: solma geçişi bozulur
      if (!cakisir) yerlesen.push(kutu);
      it.d.style.opacity = 1;
      it.d.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }

  return { kur, temizle, guncelle, isimleriGuncelle, noktalar };
}

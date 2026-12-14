/* OVA · Kapak sayfası – Aralık 2024 olay tekrarı (sunum modu).
 * Veri: gun_tipleri.json (senaryolar.aralik_2024: saatlik ve günlük), olaylar.json (16:00 kararları),
 *       hassas_yerler.json (OSM okul/hastane), guncel.json (istasyon konumları), maket/yollar.json.
 * Ekrandaki her sayı bu dosyalardan okunur veya hesaplanır.
 */
import { sahneKur } from './kapak-sahne.js';
import { notKatmani } from './kapak-notlar.js';
import { deneyKur } from './kapak-deney.js';
import { riskKatmani } from './kapak-risk.js';
import { ORTAK } from './kapak-pus.js';
import * as THREE from 'three';
import { el, sayi, kisaGun, uzunGun, solPanel, kararPaneli, zamanCizelgesi, etiket, uyariGoster } from './kapak-ui.js';

const SAAT_SN = 0.32;          // 1× hızda bir saatlik verinin ekranda kalma süresi (sn)
const BOLUM_BEKLE_MS = 2200;   // bölüm başında altyazı okunsun diye duraklama
const KARAR_BEKLE_MS = 7000;   // sürpriz gün kararında kart açık kalma süresi (sunum modunda)
const HIZLAR = [1, 2, 4];
const K = Math.PI / 180 * 6371008.8;   // hassas_yerler.json → donusum ile aynı

const json = (yol) => fetch(yol).then((r) => { if (!r.ok) throw new Error(`${yol} okunamadı (${r.status})`); return r.json(); });

function maketHazir() {
  return new Promise((coz, red) => {
    const bas = performance.now();
    const t = setInterval(() => {
      if (document.body.dataset.hazir === '1' && window.maket) { clearInterval(t); coz(window.maket); }
      else if (performance.now() - bas > 120000) { clearInterval(t); red(new Error('3B maket 2 dakikada yüklenemedi')); }
    }, 100);
  });
}

/* Eksik saatlik PM10 değerlerini komşu saatlerden doğrusal doldur (yalnızca çizim ve renk için; panelde "—" kalır) */
function dolgulu(dizi, alan) {
  return dizi.map((s, i) => {
    if (s[alan] != null) return s[alan];
    let a = i - 1, b = i + 1;
    while (a >= 0 && dizi[a][alan] == null) a--;
    while (b < dizi.length && dizi[b][alan] == null) b++;
    const va = a >= 0 ? dizi[a][alan] : null, vb = b < dizi.length ? dizi[b][alan] : null;
    if (va == null) return vb; if (vb == null) return va;
    return va + (vb - va) * (i - a) / (b - a);
  });
}

async function baslat() {
  const [gt, olaylar, hassasJ, guncel, binalar, yollar, maket] = await Promise.all([
    json('data/gun_tipleri.json'), json('data/olaylar.json'), json('data/hassas_yerler.json'),
    json('data/guncel.json'), json('data/maket/binalar.json'), json('data/yollar.geojson'), maketHazir(),
  ]);

  /* ---------- Veri ---------- */
  const sen = gt.senaryolar.aralik_2024;
  const saatler = sen.saatlik;
  const n = saatler.length;
  const pmDolu = dolgulu(saatler, 'pm10'), trDolu = dolgulu(saatler, 'pm10_trafik');
  const indeksHarita = new Map(saatler.map((s, i) => [s.zaman.slice(0, 16), i]));
  const indeks = (z) => indeksHarita.get(z) ?? (z < saatler[0].zaman ? -1 : n);
  const gunHarita = new Map(sen.gunler.map((g) => [g.tarih, g]));
  const kararlar = olaylar.olaylar[0].karar_ani_1600.filter((k) => indeksHarita.has(k.karar_zamani.slice(0, 16)));
  const esik = gt.esik_pm10_ugm3;
  const tipKanit = (tip) => { const s = gt.sinama.tumu.tipler[tip]; return s ? `bu tip ${sayi(s.gun)} kış gününün %${sayi(s.sinir_asim_yuzde)}'inde sınır aşıldı` : ''; };

  const k0 = (Math.PI / 180) * 39.7433;
  const istasyonlar = guncel.istasyonlar.map((s) => ({
    ad: s.istasyon_adi, rol: s.rol,
    dogu: (s.boylam - hassasJ.koken[0]) * K * Math.cos(k0), kuzey: (s.enlem - hassasJ.koken[1]) * K,
  }));

  /* ---------- Sahne ---------- */
  const S = sahneKur(maket, { istasyonlar, hassas: hassasJ.yerler });

  /* Göreli risk katmanı: şehir değerini arazi + bina + yol verisine göre dağıtır (ölçüm değil) */
  const saglik = hassasJ.yerler.filter((y) => y.tur === 'hastane');
  const R = riskKatmani({ binalar, yollar, koken: hassasJ.koken, maket, zemin0: S.zemin0, istasyonlar, saglik });
  ORTAK.ovaRisk.value = R.doku; ORTAK.ovaRiskKutu.value.copy(R.kutu); ORTAK.ovaRiskAcik.value = 1;
  // doğrulama noktası: katmanın trafik/merkez oranı ile olay haftasında ölçülen oran
  const ortalama = (a) => a.reduce((t, v) => t + v, 0) / a.length;
  const ikisiDolu = gt.senaryolar.aralik_2024.saatlik.filter((x) => x.pm10 != null && x.pm10_trafik != null);
  const olcuOran = ortalama(ikisiDolu.map((x) => x.pm10_trafik)) / ortalama(ikisiDolu.map((x) => x.pm10));
  const katmanOran = R.istasyonOrani(ortalama(ikisiDolu.map((x) => x.karisim_m)));
  el('lj-dogrulama').textContent = `Sınama: trafik istasyonunda katman merkezin ${sayi(katmanOran, 2)} katını öngörüyor, olay haftasında ölçülen ${sayi(olcuOran, 2)} kat.`;
  // bina taban yükseklikleri (sıralı): "kapağın altında kalan bina oranı" ikili aramayla bulunur
  const binaZemin = Float32Array.from(binalar, (b) => maket.yuk(b.p[0], b.p[1])).sort();
  const binaOrani = (y) => { let a = 0, b = binaZemin.length; while (a < b) { const m = (a + b) >> 1; if (binaZemin[m] < y) a = m + 1; else b = m; } return a / binaZemin.length; };
  let dagFarki = 0;
  for (let e = -20000; e <= 20000; e += 400) for (let k = -20000; k <= 20000; k += 400) dagFarki = Math.max(dagFarki, maket.yuk(e, k) - S.zemin0);

  /* ---------- Bölümler (zaman noktaları veriden) ---------- */
  const ilkKarar = kararlar[0];
  const surpriz = kararlar.find((k) => k.gerceklesen.surpriz_gun) ?? ilkKarar;
  let tepeI = 0; saatler.forEach((s, i) => { if ((s.pm10 ?? -1) > (saatler[tepeI].pm10 ?? -1)) tepeI = i; });
  const hedefIlk = surpriz.hedef_tarihi;
  const kapakBas = indeks(hedefIlk + 'T08:00');
  const KAMERA = {
    genel: { poz: [-5600, 2500, 7600], bak: [300, 0, -700], suz: 0.018 },
    karar: { poz: [-1500, 620, 1650], bak: [0, 0, 0], suz: 0.01 },
    alcak: { poz: [700, 230, -2900], bak: [-200, 40, 3200], suz: 0 },
    zirve: { poz: [-1100, 330, 1050], bak: [120, 0, -250], suz: 0.012 },
    son:   { poz: [-7600, 3600, 9800], bak: [300, 0, -900], suz: 0.015 },
    deney: { poz: [-2300, 700, 2300], bak: [250, 120, -200], suz: 0 },
  };
  const N = notKatmani(S, maket);
  const Nk = N.noktalar;
  const anaPm = () => saatler[Math.floor(oyn.i)].pm10;
  const trPm = () => saatler[Math.floor(oyn.i)].pm10_trafik;
  const kapakSimdi = () => S.durum.kapakHedef;
  const acil = (p) => /Acil/.test(p.ad);
  const NOT = {
    istasyon: { nokta: () => Nk.istasyon('ana'), dx: -70, dy: -120, metin: () => ({ baslik: `Ölçüm istasyonu · ${sayi(anaPm())} µg/m³`, metin: anaPm() > esik ? `Sınırın ${sayi(anaPm() / esik, 1)} katı. Şehir için tek ölçüm noktası.` : 'Sınır 50. Şu an hava temiz görünüyor.' }) },
    kapak: { nokta: () => Nk.suCizgisi(), dx: 40, dy: -110, sinif: 'mavi', metin: () => ({ baslik: `Hava kapağı · ${sayi(kapakSimdi())} m`, metin: 'Kapak bu çizgide zemine değiyor. Altındaki hava yukarı karışamıyor, kirlilik orada birikiyor.' }) },
    dag: { nokta: () => Nk.dag(), dx: 60, dy: -20, sinif: 'soluk', metin: () => { const d = Nk.dagMetin(); return d && { baslik: d.baslik, metin: `Kapağın ${sayi(d.fark)} m üstünde. Ova, dağlarla çevrili bir çanak.` }; } },
    karar: { nokta: () => Nk.istasyon('ana'), dx: -70, dy: -120, metin: () => ({ baslik: `Son 24 saat · ${sayi(surpriz.modelin_gordugu.son24s_1600_pm10)} µg/m³`, metin: 'Ölçüme bakan biri "yarın da temiz" der.' }) },
    bildirim: { nokta: () => Nk.pin(acil)?.tepe, dx: 60, dy: 40, sinif: 'kirmizi', metin: () => ({ baslik: 'Alarm: okul ve hastaneler', metin: `${sayi(S.pinler.filter((p) => p.zemin < S.zemin0 + kapakSimdi()).length)} okul ve hastane kapağın altında. Bildirim bir gün önce gider (temsilî).` }) },
    hastane: { nokta: () => Nk.pin(acil)?.tepe, dx: 60, dy: 30, sinif: 'kirmizi', metin: () => { const p = Nk.pin(acil); const f = S.zemin0 + kapakSimdi() - p.zemin; return { baslik: 'Mengücek Gazi EAH · Acil', metin: f > 0 ? `Kapağın ${sayi(f)} m altında. Alarm ${uzunGun(surpriz.karar_tarihi)} 16:00'da verildi.` : 'Şu an kapağın üstünde.' }; } },
    trafik: { nokta: () => Nk.istasyon('ikincil'), dx: 70, dy: -100, sinif: 'soluk', metin: () => ({ baslik: `Trafik istasyonu · ${sayi(trPm())} µg/m³`, metin: 'Yerel iri toz etkisi var; ana istasyondan ayrı okunur.' }) },
  };
  const bolumler = [
    { ad: 'Sessiz başlangıç', i: 0, kamera: 'genel', notlar: ['istasyon', 'kapak', 'dag'],
      baslik: () => 'Hava temiz görünüyor.',
      alt: () => { const g = gunHarita.get(saatler[0].zaman.slice(0, 10)); return `${uzunGun(g.tarih)} · ${sayi(g.kuru_gun)} gündür yağış yok · günlük PM10 ${sayi(g.pm10)} µg/m³, sınırın altında`; } },
    { ad: '16:00 kararı', i: indeks(surpriz.karar_zamani.slice(0, 16)), kamera: 'karar', notlar: ['karar', 'bildirim'],
      baslik: () => 'Saat 16:00. OVA karar veriyor.',
      alt: () => `Son 24 saatin ortalaması ${sayi(surpriz.modelin_gordugu.son24s_1600_pm10)} µg/m³. Ölçüme bakan "yarın da temiz" der.` },
    { ad: 'Kapak kapanıyor', i: kapakBas, kamera: 'alcak', notlar: ['kapak', 'dag'],
      baslik: () => `Hava ${sayi(gunHarita.get(hedefIlk).karisim_m)} metreye sıkıştı.`,
      alt: () => `${uzunGun(hedefIlk)}, günlük ortalama. Kirli hava kapağın altında kalıyor, yukarı karışamıyor.` },
    { ad: 'Zirve', i: tepeI, kamera: 'zirve', notlar: ['istasyon', 'hastane', 'trafik'],
      baslik: () => `${sayi(saatler[tepeI].pm10)} µg/m³`,
      alt: () => `${uzunGun(saatler[tepeI].zaman)} · ${saatler[tepeI].zaman.slice(11, 16)} · sınırın ${sayi(saatler[tepeI].pm10 / esik, 1)} katı · kapak ${sayi(saatler[tepeI].karisim_m)} m` },
    { ad: 'Sonuç', i: n - 1, kamera: 'son', notlar: [], baslik: () => '', alt: () => '' },
  ].sort((a, b) => a.i - b.i);

  /* ---------- Arayüz ---------- */
  const solGuncelle = solPanel({ esik, dagFarki: Math.round(dagFarki) });
  const kararGuncelle = kararPaneli({ kararlar });
  const oyn = { i: 0, oynuyor: false, hiz: 1, bekle: 0, bolum: -1, alarm: false, bitti: false };
  const cizelgeGuncelle = zamanCizelgesi({ saatler: saatler.map((s, i) => ({ ...s, pm10: pmDolu[i] })), kararlar, bolumler, esik, indeks }, {
    surukle: (i) => { oyn.i = i; oyn.bekle = 0; kartKapat(); ozetKapat(); oyn.bitti = false; bolumuEsle(false); },
  });

  // bölüm düğmeleri
  const bolumKutu = el('bolumler');
  bolumler.forEach((b, j) => {
    const d = document.createElement('button'); d.type = 'button'; d.textContent = b.ad; d.dataset.j = j;
    d.addEventListener('click', () => bolumeGit(j));
    bolumKutu.appendChild(d);
  });

  const etIst = S.ist.map((s) => ({ s, e: etiket('ist ' + s.rol, s.rol === 'ana' ? 'sol' : 'sag') }));
  /* İstasyon çipleri: anaV/trV gösterilecek değerler; gizle(rol) true ise o çip saklanır (notu varsa) */
  function istasyonCiz(anaV, trV, gizle = () => false) {
    for (const { s: st, e } of etIst) {
      e.yerlestir(gizle(st.rol) ? null : S.ekranKonumu(st.nokta));
      const v = st.rol === 'ana' ? anaV : trV;
      e.d.innerHTML = `<i style="background:${v > esik ? 'var(--asim)' : v > 35 ? 'var(--sinir)' : 'var(--temiz)'}"></i>${st.rol === 'ana' ? 'Merkez' : 'Trafik'} <b>${sayi(v)}</b>${st.rol === 'ana' ? '' : '<small title="Bu istasyonda 2024\'ten beri yerel iri toz artışı var; ana istasyondan ayrı okunmalı.">!</small>'}`;
    }
  }
  function isimleriCiz(alarm, ekKutular = []) {
    const cipKutulari = etIst.filter(({ e }) => e.d.style.opacity !== '0').map(({ e }) => e.d.getBoundingClientRect());
    N.isimleriGuncelle(alarm, [...cipKutulari, ...ekKutular]);
  }
  const bolgeEt = [0, 1, 2, 3].map(() => etiket('bolge'));
  const bolgeNokta = new THREE.Vector3();
  const kesisir = (a, b) => !(a.right < b.left - 6 || a.left > b.right + 6 || a.bottom < b.top - 6 || a.top > b.bottom + 6);
  function bolgeCiz() {
    const liste = R.enRiskliler(bolgeEt.length);
    const gorunur = (x) => getComputedStyle(x).display !== 'none' && !x.hidden;
    const dolu = [...etIst.filter(({ e }) => e.d.style.opacity !== '0').map(({ e }) => e.d.getBoundingClientRect()),
      ...[...document.querySelectorAll('.not, #cetvel-tutamac, .panel, #lejant, #alarm-serit, #altyazi.acik, #cizelge, #ust')].filter(gorunur).map((x) => x.getBoundingClientRect())];
    bolgeEt.forEach((e, i) => {
      const b = liste[i];
      if (!b) { e.yerlestir(null); return; }
      bolgeNokta.set(b.dogu, b.zemin + 12, -b.kuzey);
      e.d.innerHTML = `<i style="background:${b.deger > esik ? 'var(--asim)' : b.deger > 35 ? 'var(--sinir)' : 'var(--temiz)'}"></i><span><span><b>${b.ad}</b> çevresi</span><small>tahmini ${sayi(b.deger)} µg/m³ · göreli</small></span>`;
      const k = S.ekranKonumu(bolgeNokta);
      e.yerlestir(k);
      if (!k) return;
      for (let deneme = 0; deneme < 4; deneme++) {   // çip, istasyon/cetvel/notlarla çakışırsa aşağı kayar; yer yoksa gizlenir
        const r = e.d.getBoundingClientRect();
        const ekranda = r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
        if (ekranda && !dolu.some((d) => kesisir(r, d))) { dolu.push(r); return; }
        e.yerlestir({ x: k.x, y: k.y + (deneme + 1) * (r.height + 8) });
      }
      e.d.style.opacity = 0;
    });
    return bolgeEt.filter((e) => e.d.style.opacity !== '0').map((e) => e.d.getBoundingClientRect());
  }
  const D = deneyKur({ S, N, R, saglik, istasyonCiz, tuval: maket.renderer.domElement });
  const ipucu = el('ipucu');

  /* ---------- Altyazı, karar kartı, özet ---------- */
  function altyazi(b) {
    const a = el('altyazi');
    if (!b.baslik()) { a.classList.remove('acik'); return; }
    a.querySelector('h2').textContent = b.baslik();
    a.querySelector('p').textContent = b.alt();
    a.classList.remove('acik'); void a.offsetWidth; a.classList.add('acik');

  }

  function kartAc(k) {
    const p = k.model_cikti.asim_olasiligi, g = gunHarita.get(k.karar_tarihi);
    const kart = el('karar-kart');
    kart.innerHTML = `
      <div class="kk-ust"><span class="nokta canli"></span>${uzunGun(k.karar_tarihi)} · 16:00 · OVA kararı<button type="button" class="kk-kapat" aria-label="Kartı kapat">×</button></div>
      <div class="kk-govde">
        <div class="kk-sol">
          <small>Modelin gördüğü</small>
          <div class="kk-satir"><span>Son 24 saat</span><b>${sayi(k.modelin_gordugu.son24s_1600_pm10)} <i>µg/m³</i></b></div>
          <div class="kk-satir"><span>Yağışsız</span><b>${sayi(g?.kuru_gun)} <i>gün</i></b></div>
          <div class="kk-satir"><span>Gün tipi</span><b>${gt.tipler[g?.tip]?.ad ?? '—'}</b></div>
          <div class="kk-temiz">Ölçüme göre hava temiz görünüyor.</div>
        </div>
        <div class="kk-sag">
          <small>${kisaGun(k.hedef_tarihi)} için sınır aşım ihtimali</small>
          <div class="kk-halka" style="--p:${p}"><b>%${sayi(p * 100)}</b></div>
          <div class="kk-karar ${k.model_cikti.alarm_verildi ? 'alarm' : ''}">${k.model_cikti.alarm_verildi ? 'ALARM' : 'Normal'}</div>
          <small class="kk-aralik">tahmin aralığı ${sayi(k.model_cikti.alt_sinir)}–${sayi(k.model_cikti.ust_sinir)} µg/m³</small>
        </div>
      </div>
      <div class="kk-alt" id="kk-sonuc">Gerçekleşen: ertesi gün sonunda görünecek</div>
      ${k === surpriz ? '<button type="button" class="kk-deney" id="kk-deney">Bu kararı kendin dene: koşulları değiştir →</button>' : ''}`;
    kart.hidden = false; kart.classList.add('acik'); kart.dataset.hedef = k.hedef_tarihi; kart.dataset.k = kararlar.indexOf(k);
    kart.querySelector('.kk-kapat').addEventListener('click', () => { kartKapat(); oyn.bekle = 0; });
    el('kk-deney')?.addEventListener('click', () => deneyeGec(k.karar_tarihi));
  }
  function kartKapat() { const k = el('karar-kart'); k.classList.remove('acik'); k.hidden = true; }
  function kartSonucu(i) {
    const kart = el('karar-kart');
    if (kart.hidden) return;
    const k = kararlar[+kart.dataset.k];
    if (i < indeks(k.hedef_tarihi + 'T23:00')) return;
    const dogru = k.model_cikti.alarm_verildi === k.gerceklesen.asim_50;
    const s = el('kk-sonuc');
    s.className = 'kk-alt ' + (dogru ? 'dogru' : 'yanlis');
    s.textContent = `Gerçekleşen: ${sayi(k.gerceklesen.hedef_gun_pm10)} µg/m³ · ${dogru ? 'doğru alarm ✓' : 'yanlış ✗'}`;
  }

  function ozetAc() {
    const alarm = kararlar.filter((k) => k.model_cikti.alarm_verildi);
    const dogru = alarm.filter((k) => k.gerceklesen.asim_50);
    const kacan = kararlar.filter((k) => !k.model_cikti.alarm_verildi && k.gerceklesen.asim_50);
    const surprizler = kararlar.filter((k) => k.gerceklesen.surpriz_gun);
    const yakalanan = surprizler.filter((k) => k.gerceklesen.yakalandi);
    const tepeGun = sen.gunler.reduce((a, g) => ((g.pm10 ?? -1) > (a.pm10 ?? -1) ? g : a));
    const hedefGunler = sen.gunler.filter((g) => kararlar.some((k) => k.hedef_tarihi === g.tarih));
    const kapakMin = Math.min(...hedefGunler.map((g) => g.karisim_m)), kapakMax = Math.max(...hedefGunler.map((g) => g.karisim_m));
    const altta = S.pinler.filter((p) => p.zemin < S.zemin0 + kapakMax).length;
    el('ozet-icerik').innerHTML = `
      <small class="ozet-ust">${uzunGun(sen.gunler[0].tarih)} – ${uzunGun(sen.gunler.at(-1).tarih)} · Erzincan</small>
      <h2>Hava temiz görünürken<br>OVA bir gün önceden bildi.</h2>
      <div class="ozet-izgara">
        <div class="vurgu"><b>${sayi(yakalanan.length)}/${sayi(surprizler.length)}</b><span>sürpriz gün önceden yakalandı</span><small>son 24 saat ${sayi(surpriz.modelin_gordugu.son24s_1600_pm10)} iken aşım ihtimali %${sayi(surpriz.model_cikti.asim_olasiligi * 100)}</small></div>
        <div><b>${sayi(dogru.length)}/${sayi(alarm.length)}</b><span>alarm doğru çıktı</span><small>kaçırılan aşım günü: ${sayi(kacan.length)}</small></div>
        <div><b>${sayi(tepeGun.pm10)}</b><span>µg/m³ en kötü gün</span><small>${uzunGun(tepeGun.tarih)} · sınırın ${sayi(tepeGun.pm10 / esik, 1)} katı</small></div>
        <div><b>${sayi(kapakMin)}–${sayi(kapakMax)} m</b><span>alarm haftası boyunca kapak</span><small>kapak en yüksek günde (${sayi(kapakMax)} m) bile okul ve hastanelerin ${sayi(altta)}/${sayi(S.pinler.length)} kadarı altında</small></div>
      </div>
      <p class="ozet-not">Dürüst not: Hava zaten kirliyken verilen alarmları "dün gibi olacak" diyen basit bir kural da verirdi. Değer katan, hava temiz görünürken verilen alarmdır.</p>
      <div class="ozet-dugmeler"><button type="button" id="ozet-deney">Şimdi sen dene: deney masası</button><button type="button" id="ozet-bastan" class="ikincil">Baştan oynat</button><button type="button" id="ozet-kapat" class="ikincil">Haritayı gez</button></div>`;
    el('ozet').hidden = false;
    el('ozet-bastan').addEventListener('click', () => { ozetKapat(); bolumeGit(0); oynat(true); });
    el('ozet-kapat').addEventListener('click', ozetKapat);
    el('ozet-deney').addEventListener('click', () => deneyeGec(surpriz.karar_tarihi));
  }
  function ozetKapat() { el('ozet').hidden = true; }

  /* ---------- Oynatma ---------- */
  function bolumIndeksi(i) { let j = 0; bolumler.forEach((b, k) => { if (i >= b.i) j = k; }); return j; }
  function bolumuEsle(kameraUcsun = true) {
    const j = bolumIndeksi(oyn.i);
    if (j === oyn.bolum) return;
    oyn.bolum = j;
    N.kur(bolumler[j].notlar.map((k) => NOT[k]));
    altyazi(bolumler[j]);
    [...bolumKutu.children].forEach((d, k) => d.classList.toggle('secili', k === j));
    if (kameraUcsun) { const c = KAMERA[bolumler[j].kamera]; S.uc(c.poz, c.bak, 3200, c.suz); S.gecis(); }
  }
  function bolumeGit(j) {
    const b = bolumler[j];
    oyn.i = b.i; oyn.bitti = false; kartKapat(); ozetKapat();
    oyn.bolum = -1; bolumuEsle(true);
    altyazi(b);
    oyn.bekle = BOLUM_BEKLE_MS;
    if (b.ad === 'Sonuç') { oyn.bitti = true; ozetAc(); }
  }
  function oynat(acik) {
    oyn.oynuyor = acik;
    el('oynat').classList.toggle('oynuyor', acik);
    el('oynat').setAttribute('aria-label', acik ? 'Duraklat' : 'Oynat');
    if (acik && oyn.i >= n - 1) bolumeGit(0);
  }
  el('oynat').addEventListener('click', () => oynat(!oyn.oynuyor));
  el('hiz').addEventListener('click', () => {
    oyn.hiz = HIZLAR[(HIZLAR.indexOf(oyn.hiz) + 1) % HIZLAR.length];
    el('hiz').textContent = `${oyn.hiz}×`;
  });
  addEventListener('keydown', (e) => {
    if (e.target?.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (D.acik()) { if (e.key === 'Escape') { el('pin-kart').hidden = true; el('kunye').hidden = true; } return; }
    if (e.code === 'Space') { e.preventDefault(); if (!el('giris').hidden) girisKapat(); else oynat(!oyn.oynuyor); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); bolumeGit(Math.min(bolumler.length - 1, bolumIndeksi(oyn.i) + 1)); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); bolumeGit(Math.max(0, bolumIndeksi(oyn.i) - (oyn.i - bolumler[bolumIndeksi(oyn.i)].i > 3 ? 0 : 1))); }
    else if (e.key === 'Escape') { kartKapat(); el('kunye').hidden = true; }
  });

  /* Bu karede geçilen bölüm başı ve 16:00 kararları. Aynı saate düşenlerin hepsi işlenir; ilk olayda zaman durur. */
  function olaylariKontrolEt(onceki, simdi) {
    let dur = null;
    const b = bolumler.find((x) => x.i > onceki && x.i <= simdi);
    const k = kararlar.find((x) => { const ki = indeks(x.karar_zamani.slice(0, 16)); return ki > onceki && ki <= simdi; });
    const bi = b ? b.i : Infinity, ki = k ? indeks(k.karar_zamani.slice(0, 16)) : Infinity;
    if (bi === Infinity && ki === Infinity) return;
    dur = Math.min(bi, ki);
    oyn.i = dur;
    if (b && bi === dur) {
      oyn.bolum = -1; bolumuEsle(true); altyazi(b); oyn.bekle = BOLUM_BEKLE_MS;
      if (b.ad === 'Sonuç') { oyn.bitti = true; oynat(false); ozetAc(); }
    }
    if (k && ki === dur) {
      if (k === surpriz) { kartAc(k); oyn.bekle = Math.max(oyn.bekle, KARAR_BEKLE_MS); }
      else { const li = el('karar-liste').children[kararlar.indexOf(k)]; li.classList.add('parla'); setTimeout(() => li.classList.remove('parla'), 1600); oyn.bekle = Math.max(oyn.bekle, 700); }
    }
  }

  /* ---------- Her kare: zamanı ilerlet, sahneyi ve paneli güncelle ---------- */
  let once = performance.now();
  function kare() {
    const t = performance.now(), dt = Math.min(0.25, (t - once) / 1000); once = t;   // yavaş makinede de akış sürsün
    if (D.acik()) { D.kare(); N.guncelle(); isimleriCiz(S.durum.alarm, bolgeCiz()); requestAnimationFrame(kare); return; }
    if (oyn.oynuyor && !oyn.bitti) {
      if (oyn.bekle > 0) oyn.bekle -= dt * 1000;
      else {
        const onceki = oyn.i;
        oyn.i = Math.min(n - 1, oyn.i + dt / SAAT_SN * oyn.hiz);
        olaylariKontrolEt(onceki, oyn.i);
      }
    }
    ciz();
    requestAnimationFrame(kare);
  }

  function ciz() {
    const i = oyn.i, a = Math.floor(i), b = Math.min(n - 1, a + 1), f = i - a;
    const s = saatler[a], g = gunHarita.get(s.zaman.slice(0, 10));
    const pm = pmDolu[a] + (pmDolu[b] - pmDolu[a]) * f;
    const kapakH = s.karisim_m + (saatler[b].karisim_m - s.karisim_m) * f;
    const saat = +s.zaman.slice(11, 13) + f;
    S.ayarla({ kapakH, pm, istPm: { ana: pm, ikincil: trDolu[a] } });
    R.guncelle(kapakH, pm);

    // alarm durumu: son verilen karar alarm ise ve hedef günü bitmediyse
    const aktif = kararlar.filter((k) => i >= indeks(k.karar_zamani.slice(0, 16)) && i <= indeks(k.hedef_tarihi + 'T23:00')).at(-1);
    const alarm = !!aktif?.model_cikti.alarm_verildi;
    if (alarm !== oyn.alarm) {
      oyn.alarm = alarm; S.durum.alarm = alarm; S.gecis();
      el('alarm-serit').hidden = !alarm;
    }
    const kapakY = S.zemin0 + kapakH;
    const hassasAlt = S.pinler.filter((p) => p.zemin < kapakY).length;
    if (alarm) el('alarm-serit').querySelector('b').textContent = `${sayi(hassasAlt)} okul ve hastane kapağın altında`;

    el('saat').textContent = `${uzunGun(s.zaman)} · ${s.zaman.slice(11, 13)}:00`;
    solGuncelle({ ...s, kuru_gun: g?.kuru_gun, tipAdi: gt.tipler[g?.tip]?.ad, tipKanit: tipKanit(g?.tip), binaOran: binaOrani(kapakY), hassasAlt, hassasTop: S.pinler.length });
    kararGuncelle(i, indeks);
    cizelgeGuncelle(i, pm);
    kartSonucu(i);

    const notluIst = bolumler[Math.max(0, oyn.bolum)]?.notlar ?? [];
    istasyonCiz(s.pm10, s.pm10_trafik, (rol) => (rol === 'ana' ? notluIst.some((x) => x === 'istasyon' || x === 'karar') : notluIst.includes('trafik')));
    N.guncelle();
    isimleriCiz(oyn.alarm, bolgeCiz());
  }

  /* ---------- İğne ipucu ---------- */
  addEventListener('pointermove', (e) => {
    if (e.target !== maket.renderer.domElement || !el('pin-kart').hidden) { ipucu.hidden = true; return; }
    let en = null, enD = 16;
    for (const p of S.pinler) {
      const k = S.ekranKonumu(p.tepe);
      if (!k) continue;
      const d = Math.hypot(k.x - e.clientX, k.y - e.clientY);
      if (d < enD) { enD = d; en = p; }
    }
    if (!en) { ipucu.hidden = true; return; }
    const fark = S.zemin0 + S.durum.kapakH - en.zemin;
    ipucu.innerHTML = `<b>${en.ad}</b><small>${en.tur === 'hastane' ? 'Sağlık' : en.tur === 'anaokulu' ? 'Anaokulu' : 'Okul'} · OSM</small><span class="${fark > 0 ? 'asim' : 'temiz'}">${fark > 0 ? `kapağın ${sayi(fark)} m altında` : `kapağın ${sayi(-fark)} m üstünde`}</span>`;
    ipucu.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
    ipucu.hidden = false;
  });

  /* ---------- Mod: olay tekrarı ↔ deney masası ---------- */
  async function deneyeGec(tarih) {
    oynat(false); kartKapat(); ozetKapat(); el('giris').hidden = true; el('alarm-serit').hidden = true;
    el('altyazi').classList.remove('acik');
    try { await D.ac(tarih); } catch (h) { uyariGoster('Deney masası açılamadı: ' + h.message); return; }
    oyn.alarm = null;
    const c = KAMERA.deney; S.uc(c.poz, c.bak, 2600, c.suz);
    modDugmeleri();
  }
  function tekrareGec() {
    D.kapat(); oyn.alarm = null;
    bolumeGit(Math.max(0, bolumIndeksi(oyn.i)));
    modDugmeleri();
  }
  function modDugmeleri() { el('mod-sec').querySelectorAll('button').forEach((b) => b.classList.toggle('secili', (b.dataset.mod === 'deney') === D.acik())); }
  el('mod-sec').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mod === 'deney' && !D.acik()) deneyeGec(surpriz.karar_tarihi);
    else if (b.dataset.mod === 'tekrar' && D.acik()) tekrareGec();
  });

  /* ---------- Künye ---------- */
  el('kunye-ac').addEventListener('click', () => { el('kunye').hidden = !el('kunye').hidden; });
  el('kunye-kapat').addEventListener('click', () => { el('kunye').hidden = true; });

  /* ---------- Giriş ekranı ve URL parametreleri ---------- */
  function girisKapat() { el('giris').hidden = true; bolumeGit(0); oynat(true); }
  el('giris-basla').addEventListener('click', girisKapat);
  el('giris-deney').addEventListener('click', () => { const c = KAMERA.deney; S.anindaKonumla(KAMERA.genel.poz, KAMERA.genel.bak); deneyeGec(null); S.uc(c.poz, c.bak, 2600); });
  el('giris-sayi').textContent = `${uzunGun(sen.gunler[0].tarih)} – ${uzunGun(sen.gunler.at(-1).tarih)}`;

  const q = new URLSearchParams(location.search);
  const tParam = q.get('t');
  if (tParam && indeksHarita.has(tParam.slice(0, 16))) {   // ör. ?t=2024-12-01T16:00 : o ana git, duraklat
    el('giris').hidden = true;
    oyn.i = indeks(tParam.slice(0, 16));
    const j = bolumIndeksi(oyn.i), c = KAMERA[bolumler[j].kamera];
    S.anindaKonumla(c.poz, c.bak); oyn.bolum = j; N.kur(bolumler[j].notlar.map((x) => NOT[x])); altyazi(bolumler[j]);
    [...bolumKutu.children].forEach((d, k) => d.classList.toggle('secili', k === j));
    const k = kararlar.find((x) => x.karar_zamani.slice(0, 16) === tParam.slice(0, 16));
    if (k) kartAc(k);
    if (q.get('ozet') === '1') ozetAc();
    S.ayarla({ kapakH: saatler[oyn.i].karisim_m, pm: pmDolu[oyn.i], ani: true });
  } else if (q.get('mod') === 'deney') {
    const c = KAMERA.deney; S.anindaKonumla(c.poz, c.bak);
    S.ayarla({ kapakH: saatler[0].karisim_m, pm: pmDolu[0], ani: true });
    await deneyeGec(q.get('gun'));
  } else if (q.get('oynat') === '1') {
    el('giris').hidden = true;
    const c = KAMERA.genel; S.anindaKonumla(c.poz, c.bak);
    S.ayarla({ kapakH: saatler[0].karisim_m, pm: pmDolu[0], ani: true });
    bolumeGit(0); oynat(true);
  } else {
    const c = KAMERA.genel; S.anindaKonumla(c.poz, c.bak); S.uc(c.poz, c.bak, 10, c.suz);
    S.ayarla({ kapakH: saatler[0].karisim_m, pm: pmDolu[0], ani: true });
  }
  el('yukleniyor')?.remove();
  document.body.dataset.kapakHazir = '1';
  requestAnimationFrame(kare);
}

baslat().catch((h) => uyariGoster('Sayfa başlatılamadı: ' + h.message));

/* OVA – maket üstü karar katmanı + Aralık 2024 Zaman Makinesi.
 * maket.js'e dokunmaz; window.maket üzerinden sahneye eklenir.
 * GERÇEK: tahmin.json (model çıktısı), guncel.json (istasyon ölçümü), uc_gun.json (geri test), olaylar.json (Aralık 2024 epizodu), istasyon konumları.
 * ÖRNEK: iş listesi (yerleri gerçek ana yol noktaları, işin kendisi temsilî).
 * Pus tüm şehir için tek değerdir (ana istasyon tahmini / saatlik ölçümü); mahalle ayrımı yoktur.
 */
import * as THREE from 'three';

const RENK = { dusuk: '#4f8a5b', orta: '#c9962c', uyari: '#c96a2b', yuksek: '#b5472f', notr: '#6d777a' };
const RISK_ADI = { dusuk: 'düşük', orta: 'orta', yuksek: 'yüksek' };
const IS_TURLERI = ['Asfalt kazıma', 'Altyapı kazısı', 'Yol süpürme', 'Moloz taşıma', 'Kaldırım yenileme'];
const PUS_TEMIZ = { renk: new THREE.Color('#c9d0d4'), yakin: 5000, uzak: 48000 };
const PUS_KIRLI = { renk: new THREE.Color('#b3a48c'), yakin: 250, uzak: 7500 };
const TASIMA_ESIGI = 0.10;   // aşım olasılığı farkı bundan küçükse taşıma önerilmez
const ZM_SAAT_MS = 250;      // Zaman Makinesi: 1 saat ≈ 0,25 sn
const ZM_KARAR_DURAK_MS = 2000;  // 16:00 karar anlarında 2 sn otomatik duraklama

const json = (yol) => fetch(yol).then(r => { if (!r.ok) throw new Error(yol + ' okunamadı'); return r.json(); });
const el = (id) => document.getElementById(id);
const yuzde = (p) => '%' + Math.round(p * 100);
const riskRengi = (u) => RENK[u.risk_seviyesi] || RENK.orta;
const gunAdi = (tarih) => new Date(tarih + 'T12:00:00').toLocaleDateString('tr-TR', { weekday: 'long' });
const kisaTarih = (tarih) => new Date(tarih + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
const kisaAy = (tarih) => new Date(tarih + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
const tamTarihSaat = (iso) => new Date(iso.slice(0, 10) + 'T12:00:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + iso.slice(11, 16);
const kirlilikOrani = (pm10) => THREE.MathUtils.clamp((pm10 - 20) / 80, 0, 1);  // 20 -> temiz, 100 -> en yoğun pus

function duzeyBilgi(olasilik) {
  if (olasilik == null) return { kod: 'bekle', ad: 'Beklemede', renk: RENK.notr };
  if (olasilik < 0.2) return { kod: 'normal', ad: 'Normal', renk: RENK.dusuk };
  if (olasilik < 0.4) return { kod: 'dikkat', ad: 'Dikkat', renk: RENK.orta };
  if (olasilik < 0.8) return { kod: 'uyari', ad: 'Uyarı', renk: RENK.uyari };
  return { kod: 'alarm', ad: 'Alarm', renk: RENK.yuksek };
}

function saatlikPmRengi(pm10, esik) {
  if (pm10 == null) return RENK.notr;
  if (pm10 < esik * 0.7) return RENK.dusuk;
  if (pm10 <= esik) return RENK.orta;
  return RENK.yuksek;
}

const maketHazir = () => new Promise((coz) => {
  const t = setInterval(() => { if (document.body.dataset.hazir === '1' && window.maket) { clearInterval(t); coz(window.maket); } }, 100);
});

/* ---------- Sahne nesneleri ---------- */
function pusDokusu() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const d = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.6, 'rgba(255,255,255,0.75)'); d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d; g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 90; i++) {  // düzensiz boşluklar: düz bir disk gibi durmasın
    const x = Math.random() * 256, y = Math.random() * 256, r = 8 + Math.random() * 26;
    const b = g.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, 'rgba(0,0,0,0.22)'); b.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = b; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  return new THREE.CanvasTexture(c);
}

function pusKatmanlari(sahne, zemin) {
  const doku = pusDokusu();
  return [90, 170, 260].map((yukseklik, i) => {
    const mal = new THREE.MeshBasicMaterial({ map: doku, color: '#a8977c', transparent: true, opacity: 0, depthWrite: false, fog: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(15000 - i * 2000, 15000 - i * 2000), mal);
    m.rotation.x = -Math.PI / 2; m.position.set(400, zemin + yukseklik, -600); m.renderOrder = 5 + i;
    sahne.add(m);
    return m;
  });
}

function isikSutunu(sahne, x, y, z) {
  const grup = new THREE.Group();
  const mal = new THREE.MeshBasicMaterial({ color: RENK.orta, transparent: true, opacity: 0.55, depthWrite: false, fog: false });
  const sutun = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 420, 20, 1, true), mal);
  sutun.position.y = 210;
  const taban = new THREE.Mesh(new THREE.RingGeometry(18, 30, 40), mal.clone());
  taban.rotation.x = -Math.PI / 2; taban.position.y = 2;
  grup.add(sutun, taban); grup.position.set(x, y, z); sahne.add(grup);
  return { grup, renk: (r) => { sutun.material.color.set(r); taban.material.color.set(r); } };
}

function isIsareti(sahne, x, y, z) {
  const grup = new THREE.Group();
  const mal = () => new THREE.MeshBasicMaterial({ color: RENK.orta, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide });
  const halka = new THREE.Mesh(new THREE.RingGeometry(26, 34, 40), mal());
  const nabiz = new THREE.Mesh(new THREE.RingGeometry(30, 34, 40), mal());
  halka.rotation.x = nabiz.rotation.x = -Math.PI / 2;
  const igne = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 110, 8), mal());
  igne.position.y = 55;
  const bas = new THREE.Mesh(new THREE.SphereGeometry(13, 16, 12), mal());
  bas.position.y = 118;
  const hedef = new THREE.Mesh(new THREE.SphereGeometry(60, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));  // tıklama alanı
  hedef.position.y = 60;
  grup.add(halka, nabiz, igne, bas, hedef); grup.position.set(x, y + 3, z); grup.renderOrder = 20; sahne.add(grup);
  return { grup, nabiz, hedef, renk: (r) => [halka, nabiz, igne, bas].forEach(m => m.material.color.set(r)) };
}

/* ---------- Örnek işler: gerçek ana yol noktalarına, belirlenimli seçim ---------- */
function ornekIsler(yollar, adet) {
  const adaylar = [];
  yollar.forEach((y, i) => {
    if (!y.c || y.p.length < 8) return;
    const k = Math.floor(y.p.length / 4) * 2;
    const dogu = y.p[k], kuzey = y.p[k + 1];
    if (Math.hypot(dogu - 300, kuzey - 500) < 2400) adaylar.push({ dogu, kuzey, sira: (i * 2654435761) % 1000 });
  });
  adaylar.sort((a, b) => a.sira - b.sira);
  const secilen = [];
  for (const a of adaylar) {
    if (secilen.every(s => Math.hypot(s.dogu - a.dogu, s.kuzey - a.kuzey) > 700)) secilen.push(a);
    if (secilen.length === adet) break;
  }
  return secilen.map((s, i) => ({ no: i + 1, ad: IS_TURLERI[i % IS_TURLERI.length], dogu: s.dogu, kuzey: s.kuzey, gun: i % 3 }));
}

/* ---------- Karar mantığı ---------- */
function oneri(ufuklar, planliGun) {
  let enIyi = 0;
  ufuklar.forEach((u, i) => { if (u.asim_olasiligi < ufuklar[enIyi].asim_olasiligi) enIyi = i; });
  const kazanc = ufuklar[planliGun].asim_olasiligi - ufuklar[enIyi].asim_olasiligi;
  return { enIyi, tasi: enIyi !== planliGun && kazanc >= TASIMA_ESIGI };
}

async function baslat() {
  const maket = await maketHazir();
  const { sahne, kamera, kontrol, renderer, yuk } = maket;
  const baslangicKamera = { hedef: kontrol.target.clone(), konum: kamera.position.clone() };
  const [tahmin, guncel, ucGun, olaylar, yollar, meta] = await Promise.all([
    json('data/tahmin.json'),
    json('data/guncel.json'),
    json('data/uc_gun.json'),
    json('data/olaylar.json'),
    json('data/maket/yollar.json'),
    json('data/maket/meta.json'),
  ]);
  const ana = tahmin.istasyonlar.find(i => i.rol === 'ana');
  const ufuklar = ana.ufuklar.slice(0, 3);
  const durum = { gun: 0, seciliIs: null, pus: 0, pusHedef: 0 };

  /* Aralık 2024 epizod verisi (yalnızca olaylar.json'dan) */
  const epizod = olaylar.olaylar[0];
  const esikPm10 = Math.round(olaylar.esik_pm10_ugm3);
  const saatler = epizod.saatlik_seri;
  const kararlar = epizod.karar_ani_1600;
  const kararZamanaGore = new Map(kararlar.map(k => [k.karar_zamani, k]));
  const kararHedefeGore = new Map(kararlar.map(k => [k.hedef_tarihi, k]));
  const zm = {
    aktif: false,
    oynuyor: false,
    kararDuraklatma: false,
    ozetAcik: false,
    indeks: 0,
    zamanlayici: null,
    nesil: 0,
    sonGecerliPus: 0,
  };

  /* Pus */
  const zemin0 = yuk(0, 0);
  const katmanlar = pusKatmanlari(sahne, zemin0);

  /* İstasyon ışıkları (gerçek konum; köken = ana istasyon) */
  const [kokenBoylam, kokenEnlem] = meta.koken;
  const konum = (enlem, boylam) => {
    const dogu = (boylam - kokenBoylam) * 111320 * Math.cos(THREE.MathUtils.degToRad(kokenEnlem)), kuzey = (enlem - kokenEnlem) * 110950;
    return new THREE.Vector3(dogu, yuk(dogu, kuzey), -kuzey);
  };
  const istasyonlar = tahmin.istasyonlar.filter(i => i.rol === 'ana' || i.rol === 'ikincil').map((ist) => {
    const p = konum(ist.enlem, ist.boylam);
    const etiket = document.createElement('div'); etiket.className = 'etiket'; el('etiketler').appendChild(etiket);
    const olcum = guncel.istasyonlar.find(g => g.istasyon_id === ist.istasyon_id);
    return { ist, p, isik: isikSutunu(sahne, p.x, p.y, p.z), etiket, olcum: olcum?.olcumler?.PM10 ?? null, olcumZamani: olcum?.olcum_zamani ?? null };
  });

  /* Örnek işler */
  const isler = ornekIsler(yollar, 5).map((is) => {
    const y = yuk(is.dogu, is.kuzey);
    const etiket = document.createElement('button');
    etiket.type = 'button';
    etiket.className = 'etiket is';
    etiket.textContent = is.no;
    etiket.title = `${is.no} · ${is.ad}`;
    etiket.setAttribute('aria-label', `${is.no} · ${is.ad}`);
    el('etiketler').appendChild(etiket);
    const kayit = { ...is, p: new THREE.Vector3(is.dogu, y, -is.kuzey), isaret: isIsareti(sahne, is.dogu, y, -is.kuzey), etiket };
    etiket.addEventListener('click', (e) => { e.stopPropagation(); if (!zm.aktif) isSec(kayit); });
    return kayit;
  });

  /* ---------- Canlı 3 Gün Arayüzü ---------- */
  function gunKartlari() {
    el('gunler').innerHTML = '';
    ufuklar.forEach((u, i) => {
      const k = document.createElement('button');
      k.className = 'gun' + (i === durum.gun ? ' secili' : '');
      k.style.setProperty('--risk', riskRengi(u));
      k.innerHTML = `<span class="gunad">${gunAdi(u.hedef_tarihi)}</span><span class="tarih">${kisaTarih(u.hedef_tarihi)}</span>
        <span class="pm">${Math.round(u.tahmin_pm10)}<small> µg/m³</small></span>
        <span class="aralik">${Math.round(u.alt_sinir)}–${Math.round(u.ust_sinir)}</span>
        <span class="olasilik">sınırı aşma ${yuzde(u.asim_olasiligi)}</span>
        <span class="risk">${RISK_ADI[u.risk_seviyesi] || u.risk_seviyesi} risk</span>`;
      k.onclick = () => gunSec(i);
      el('gunler').appendChild(k);
    });
  }

  function gunSec(i) {
    durum.gun = i;
    durum.pusHedef = kirlilikOrani(ufuklar[i].tahmin_pm10);
    gunKartlari();
    for (const s of istasyonlar) {
      const u = s.ist.ufuklar[i];
      s.isik.renk(riskRengi(u));
      s.etiket.innerHTML = `<b>${s.ist.istasyon_adi}</b>${s.ist.rol === 'ana' ? ' · ana' : ''}<br>${gunAdi(u.hedef_tarihi)} tahmini ${Math.round(u.tahmin_pm10)}` +
        (s.olcum != null ? `<br><span class="soluk">son ölçüm ${Math.round(s.olcum)}</span>` : '');
    }
  }

  function isListesi() {
    el('isler').innerHTML = '';
    for (const is of isler) {
      const u = ufuklar[is.gun], o = oneri(ufuklar, is.gun);
      is.isaret.renk(riskRengi(u));
      is.etiket.style.background = riskRengi(u);
      const s = document.createElement('button');
      s.className = 'is-satir' + (durum.seciliIs === is ? ' secili' : '');
      s.innerHTML = `<span class="no" style="background:${riskRengi(u)}">${is.no}</span><span class="isad">${is.ad}</span>
        <span class="isgun">${gunAdi(u.hedef_tarihi)}</span><span class="isuyari">${o.tasi ? 'taşı' : 'uygun'}</span>`;
      s.onclick = () => isSec(is);
      el('isler').appendChild(s);
    }
  }

  function isSec(is) {
    if (zm.aktif) return;
    durum.seciliIs = is;
    isListesi();
    const o = oneri(ufuklar, is.gun), planli = ufuklar[is.gun], iyi = ufuklar[o.enIyi];
    el('kart').hidden = false;
    el('kart-baslik').textContent = `${is.no} · ${is.ad}`;
    el('kart-gunler').innerHTML = ufuklar.map((u, i) => `
      <div class="satir${i === is.gun ? ' planli' : ''}${i === o.enIyi ? ' eniyi' : ''}">
        <span>${gunAdi(u.hedef_tarihi)}${i === is.gun ? ' <em>planlı</em>' : ''}</span>
        <span class="cubuk"><i style="width:${Math.round(u.asim_olasiligi * 100)}%;background:${riskRengi(u)}"></i></span>
        <span class="sayi">${yuzde(u.asim_olasiligi)}</span>
      </div>`).join('');
    el('kart-oneri').textContent = o.tasi
      ? `${gunAdi(iyi.hedef_tarihi)} gününe taşı: sınırı aşma olasılığı ${yuzde(planli.asim_olasiligi)} yerine ${yuzde(iyi.asim_olasiligi)}.`
      : 'Planlı gün uygun; taşımak belirgin bir kazanç sağlamıyor.';
    el('tasi').hidden = !o.tasi;
    el('tasi').onclick = () => { is.gun = o.enIyi; isSec(is); };
    el('koru').onclick = () => { el('kart').hidden = true; durum.seciliIs = null; isListesi(); };
    ucus(is.p);
  }

  /* Kamera: seçilen işe veya başlangıç açısına yumuşak geçiş */
  let ucusDurumu = null;
  function ucusKonum(hedef, yeniKonum) {
    ucusDurumu = { bas: performance.now(), h0: kontrol.target.clone(), k0: kamera.position.clone(), h1: hedef.clone(), k1: yeniKonum.clone() };
  }
  function ucus(hedef) {
    const yon = kamera.position.clone().sub(kontrol.target).setLength(1500);
    ucusKonum(hedef, hedef.clone().add(yon));
  }
  kontrol.addEventListener('start', () => { ucusDurumu = null; });

  /* Tıklama: sürükleme değilse ve canlı moddaysa iş işaretlerine bak */
  const isin = new THREE.Raycaster(), fare = new THREE.Vector2();
  let basildi = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { basildi = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (zm.aktif || !basildi || Math.hypot(e.clientX - basildi[0], e.clientY - basildi[1]) > 5) return;
    fare.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    isin.setFromCamera(fare, kamera);
    const vurulan = isin.intersectObjects(isler.map(i => i.isaret.hedef))[0];
    if (vurulan) isSec(isler.find(i => i.isaret.hedef === vurulan.object));
  });

  /* ---------- Zaman Makinesi (Aralık 2024 Epizodu) ---------- */
  function zmCetvelKur() {
    const cubuk = el('zm-cubuk');
    cubuk.min = '0';
    cubuk.max = String(saatler.length - 1);
    cubuk.value = '0';
    const cetvel = el('zm-cetvel');
    cetvel.innerHTML = '';
    const son = Math.max(1, saatler.length - 1);
    const gorulenGunler = new Set();
    saatler.forEach((s, idx) => {
      const tarih = s.zaman.slice(0, 10);
      const oran = (idx / son) * 100;
      if (!gorulenGunler.has(tarih)) {
        gorulenGunler.add(tarih);
        const etiket = document.createElement('span');
        etiket.className = 'zm-gun-etiket';
        etiket.textContent = kisaAy(tarih);
        etiket.style.left = `${Math.min(96, Math.max(3, oran))}%`;
        cetvel.appendChild(etiket);
      }
      if (kararZamanaGore.has(s.zaman)) {
        const iz = document.createElement('span');
        iz.className = 'zm-karar-iz';
        iz.style.left = `${oran}%`;
        iz.title = `${kisaTarih(tarih)} ${s.zaman.slice(11, 16)} karar anı`;
        cetvel.appendChild(iz);
      }
    });
  }

  function zmZamanlayiciTemizle() {
    if (zm.zamanlayici !== null) {
      clearTimeout(zm.zamanlayici);
      zm.zamanlayici = null;
    }
    zm.kararDuraklatma = false;
    zm.nesil += 1;
  }

  function zmOynatButonGuncelle() {
    el('zm-oynat').textContent = zm.oynuyor ? 'Duraklat' : 'Devam';
  }

  function sonGecerliErzincanPm10(basIndeks) {
    for (let j = Math.min(basIndeks, saatler.length - 1); j >= 0; j--) {
      const v = saatler[j].istasyonlar[ana.istasyon_adi]?.PM10;
      if (v != null) return v;
    }
    return null;
  }

  function zmOzetKapat() {
    zm.ozetAcik = false;
    el('zm-ozet-kaplama').hidden = true;
    el('zm-ozet').innerHTML = '';  // Anti-spoiler: kapalıyken DOM'da gelecek veri kalmaz
    if (zm.aktif) {
      el('zm-panel').hidden = false;
      el('zm-karar').hidden = false;
      el('zm-bar').hidden = false;
    }
  }

  function zmOzetAc() {
    if (!zm.aktif) return;
    zmZamanlayiciTemizle();
    zm.oynuyor = false;
    zm.ozetAcik = true;
    zmOynatButonGuncelle();
    el('zm-panel').hidden = true;
    el('zm-karar').hidden = true;
    el('zm-bar').hidden = true;

    const asilan = kararlar.filter(k => k.gerceklesen.asim_50).length;
    const toplam = kararlar.length;
    const ilkUyari = kararlar.find(k => k.model_cikti.asim_olasiligi >= 0.4) || null;
    const ilkUyariDuzey = ilkUyari ? duzeyBilgi(ilkUyari.model_cikti.asim_olasiligi) : null;
    const enYuksekTahmin = Math.max(...kararlar.map(k => k.model_cikti.tahmin_pm10));
    const enYuksekGercek = Math.max(...kararlar.map(k => k.gerceklesen.hedef_gun_pm10));
    const dusukTahminGun = kararlar.filter(k => k.model_cikti.tahmin_pm10 < k.gerceklesen.hedef_gun_pm10).length;

    const satirlar = kararlar.map((k) => {
      const m = k.model_cikti, g = k.gerceklesen, d = duzeyBilgi(m.asim_olasiligi);
      return `<tr>
        <td>${kisaTarih(k.hedef_tarihi)}</td>
        <td><span class="mini-rozet" style="background:${d.renk}">${d.ad}</span>${yuzde(m.asim_olasiligi)}</td>
        <td class="num">${Math.round(m.tahmin_pm10)} <span class="soluk">(${Math.round(m.alt_sinir)}–${Math.round(m.ust_sinir)})</span></td>
        <td class="num"><b>${Math.round(g.hedef_gun_pm10)}</b> µg/m³</td>
      </tr>`;
    }).join('');

    el('zm-ozet').innerHTML = `
      <div class="zm-ozet-baslik">
        <h2>${epizod.baslik} — Epizod Özeti</h2>
        <span>${saatler.length} saat · ${toplam} adet 16:00 kararı</span>
      </div>
      <div class="zm-kpi-grid">
        <div class="zm-kpi">
          <span class="zm-etiket">Kaç gün aşıldı</span>
          <b>${asilan} / ${toplam} gün &gt; ${esikPm10} µg/m³</b>
          <small>Hedef günlerin tamamı ${kisaTarih(epizod.baslangic_tarihi)}–${kisaTarih(epizod.bitis_tarihi)} aralığında</small>
        </div>
        <div class="zm-kpi">
          <span class="zm-etiket">İlk uyarı ne zaman verildi</span>
          <b>${ilkUyari ? tamTarihSaat(ilkUyari.karar_zamani) : 'Uyarı yok'}</b>
          <small>${ilkUyari ? `${ilkUyariDuzey.ad} · ${yuzde(ilkUyari.model_cikti.asim_olasiligi)} aşım (${kisaTarih(ilkUyari.hedef_tarihi)} için)` : 'Eşik aşılmadı'}</small>
        </div>
      </div>
      <table class="zm-tablo">
        <thead>
          <tr>
            <th>Hedef gün</th>
            <th>16:00 Düzey · Aşım</th>
            <th class="num">Tahmin (aralık)</th>
            <th class="num">Gerçekleşen</th>
          </tr>
        </thead>
        <tbody>${satirlar}</tbody>
      </table>
      <p class="zm-ozet-not">
        Olasılık uyarısı erken geldi${ilkUyari ? ` (${kisaTarih(ilkUyari.karar_tarihi)} ${ilkUyari.karar_zamani.slice(11, 16)}, ${yuzde(ilkUyari.model_cikti.asim_olasiligi)})` : ''}; ancak pik şiddeti ${dusukTahminGun}/${toplam} günde düşük tahmin edildi
        (en yüksek tahmin ${Math.round(enYuksekTahmin)} µg/m³, en yüksek gerçekleşen ${Math.round(enYuksekGercek)} µg/m³).
      </p>
      <div class="zm-ozet-butonlar">
        <button id="zm-tekrar" type="button" class="ana">Tekrar oynat</button>
        <button id="zm-ozet-kapat" type="button">Kapat</button>
        <button id="zm-ozet-don" type="button">Canlı 3 güne dön</button>
      </div>`;

    el('zm-ozet-kaplama').hidden = false;
    el('zm-tekrar').onclick = () => {
      zmOzetKapat();
      zm.oynuyor = true;
      zmOynatButonGuncelle();
      zmSaatUygula(0, { oynatmaAdimi: true });
    };
    el('zm-ozet-kapat').onclick = () => zmOzetKapat();
    el('zm-ozet-don').onclick = () => zmKapat();
  }

  function zmSonrakiAdimPlanla(beklemeMs, kararDurak = false) {
    zmZamanlayiciTemizle();
    if (!zm.aktif || !zm.oynuyor) return;
    zm.kararDuraklatma = kararDurak;
    const nesil = zm.nesil;
    zm.zamanlayici = setTimeout(() => {
      if (!zm.aktif || !zm.oynuyor || zm.nesil !== nesil) return;
      zm.zamanlayici = null;
      zm.kararDuraklatma = false;
      if (zm.indeks >= saatler.length - 1) {
        zmOzetAc();
        return;
      }
      zmSaatUygula(zm.indeks + 1, { oynatmaAdimi: true });
    }, beklemeMs);
  }

  function zmSaatUygula(indeks, { oynatmaAdimi = false } = {}) {
    if (!zm.aktif) return;
    const idx = Math.max(0, Math.min(saatler.length - 1, indeks));
    if (idx < saatler.length - 1 && zm.ozetAcik) zmOzetKapat();
    zm.indeks = idx;
    el('zm-cubuk').value = String(idx);
    el('zm-sayac').textContent = `Saat ${idx + 1} / ${saatler.length}`;
    el('zm-ozet-ac').hidden = idx < saatler.length - 1;

    const saat = saatler[idx];
    const mevcutTarih = saat.zaman.slice(0, 10);
    el('zm-zaman').textContent = tamTarihSaat(saat.zaman);

    /* Ana istasyon saatlik PM10 ve pus hedefi (null kenar durumu dürüstçe işlenir) */
    const anaPm10 = saat.istasyonlar[ana.istasyon_adi]?.PM10 ?? null;
    const pmEl = el('zm-pm10');
    if (anaPm10 != null) {
      pmEl.classList.remove('yok');
      pmEl.innerHTML = `${Math.round(anaPm10)}<small>µg/m³</small>`;
      el('zm-olcum-not').textContent = 'Pus yoğunluğu ana istasyon saatlik PM10 değerinden gelir.';
      zm.sonGecerliPus = kirlilikOrani(anaPm10);
      durum.pusHedef = zm.sonGecerliPus;
    } else {
      pmEl.classList.add('yok');
      pmEl.textContent = 'Ölçüm yok';
      el('zm-olcum-not').textContent = 'Bu saatte ana istasyonda ölçüm yok; pus son geçerli değerde sabit tutulur.';
      const onceki = sonGecerliErzincanPm10(idx - 1);
      if (onceki != null) zm.sonGecerliPus = kirlilikOrani(onceki);
      durum.pusHedef = zm.sonGecerliPus;
    }

    /* Her iki istasyonun 3B ışık sütunu ve etiketi (null -> "ölçüm yok") */
    for (const s of istasyonlar) {
      const deger = saat.istasyonlar[s.ist.istasyon_adi]?.PM10 ?? null;
      s.isik.renk(saatlikPmRengi(deger, esikPm10));
      s.etiket.innerHTML = `<b>${s.ist.istasyon_adi}</b>${s.ist.rol === 'ana' ? ' · ana' : ''}<br>` +
        (deger != null ? `saatlik PM10 ${Math.round(deger)} µg/m³` : '<span class="soluk">ölçüm yok</span>');
    }

    /* 16:00 karar anı ve düzey göstergesi */
    let sonKarar = null;
    for (const k of kararlar) {
      if (k.karar_zamani <= saat.zaman) sonKarar = k;
    }
    const anlikKarar = kararZamanaGore.get(saat.zaman) || null;
    const kararKutu = el('zm-karar');
    const rozetEl = el('zm-duzey-rozet');
    const durumEl = el('zm-karar-durum');

    if (!sonKarar) {
      const d = duzeyBilgi(null);
      rozetEl.textContent = d.ad;
      rozetEl.style.background = d.renk;
      el('zm-duzey-not').textContent = 'İlk 16:00 kararı bekleniyor';
      kararKutu.style.setProperty('--karar-renk', d.renk);
      kararKutu.classList.remove('karar-ani');
      el('zm-karar-saati').textContent = 'Bekleniyor';
      el('zm-karar-baslik').textContent = 'İlk 16:00 kararı bekleniyor';
      el('zm-karar-detay').textContent = `${kisaTarih(kararlar[0].karar_tarihi)} ${kararlar[0].karar_zamani.slice(11, 16)} geldiğinde ertesi gün için aşım olasılığı açıklanır.`;
      durumEl.hidden = true;
      durumEl.textContent = '';
    } else {
      const m = sonKarar.model_cikti;
      const d = duzeyBilgi(m.asim_olasiligi);
      const yarinMi = mevcutTarih < sonKarar.hedef_tarihi;
      rozetEl.textContent = d.ad;
      rozetEl.style.background = d.renk;
      el('zm-duzey-not').textContent = anlikKarar
        ? `${sonKarar.karar_zamani.slice(11, 16)} karar anı`
        : `${kisaTarih(sonKarar.karar_tarihi)} ${sonKarar.karar_zamani.slice(11, 16)} kararı`;
      kararKutu.style.setProperty('--karar-renk', d.renk);
      kararKutu.classList.toggle('karar-ani', Boolean(anlikKarar));
      el('zm-karar-saati').textContent = `${kisaTarih(sonKarar.karar_tarihi)} ${sonKarar.karar_zamani.slice(11, 16)}`;
      el('zm-karar-baslik').textContent = yarinMi
        ? `Model: yarın ${yuzde(m.asim_olasiligi)} aşım`
        : `Model: ${kisaTarih(sonKarar.hedef_tarihi)} için ${yuzde(m.asim_olasiligi)} aşım`;
      el('zm-karar-detay').textContent =
        `Düzey: ${d.ad} · ${kisaTarih(sonKarar.hedef_tarihi)} tahmini ${Math.round(m.tahmin_pm10)} µg/m³ (aralık ${Math.round(m.alt_sinir)}–${Math.round(m.ust_sinir)})`;
      if (anlikKarar && oynatmaAdimi && zm.oynuyor) {
        durumEl.hidden = false;
        durumEl.textContent = '16:00 karar anı · 2 sn duraklama';
      } else if (anlikKarar) {
        durumEl.hidden = false;
        durumEl.textContent = '16:00 karar anı';
      } else {
        durumEl.hidden = true;
        durumEl.textContent = '';
      }
    }

    /* KESİN SIZINTI/SPOILER YASAĞI: Gerçekleşen günlük ortalama YALNIZCA hedef_tarihi gelince açılır */
    const gercekEl = el('zm-gercek');
    const bugunKarar = kararHedefeGore.get(mevcutTarih) || null;
    if (bugunKarar && mevcutTarih >= bugunKarar.hedef_tarihi) {
      const m = bugunKarar.model_cikti, g = bugunKarar.gerceklesen;
      gercekEl.hidden = false;
      gercekEl.innerHTML = `
        <span class="zm-etiket">${kisaTarih(bugunKarar.hedef_tarihi)} gerçekleşen günlük ortalama</span>
        <div class="zm-gercek-grid">
          <div class="zm-gercek-hucre">
            <span class="soluk">${kisaTarih(bugunKarar.karar_tarihi)} ${bugunKarar.karar_zamani.slice(11, 16)} tahmini</span>
            <b>${Math.round(m.tahmin_pm10)} µg/m³</b>
            <span class="soluk">${yuzde(m.asim_olasiligi)} aşım</span>
          </div>
          <div class="zm-gercek-hucre">
            <span class="soluk">Gerçekleşen (${g.asim_50 ? '>' + esikPm10 + ' aşım' : 'eşik altı'})</span>
            <b>${Math.round(g.hedef_gun_pm10)} µg/m³</b>
            <span class="soluk">${kisaTarih(bugunKarar.hedef_tarihi)}</span>
          </div>
        </div>`;
    } else {
      gercekEl.hidden = true;
      gercekEl.innerHTML = '';
    }

    /* Oynatma adımı zamanlaması */
    if (oynatmaAdimi && zm.oynuyor) {
      if (idx >= saatler.length - 1) {
        zmSonrakiAdimPlanla(ZM_SAAT_MS);
      } else if (anlikKarar) {
        zmSonrakiAdimPlanla(ZM_KARAR_DURAK_MS, true);
      } else {
        zmSonrakiAdimPlanla(ZM_SAAT_MS);
      }
    }
  }

  function zmAc() {
    if (zm.aktif) return;
    zmZamanlayiciTemizle();
    zm.aktif = true;
    zm.oynuyor = true;
    zm.ozetAcik = false;
    zm.sonGecerliPus = 0;
    durum.seciliIs = null;

    el('panel').hidden = true;
    el('kart').hidden = true;
    el('kanit').hidden = true;
    el('zm-ac').hidden = true;
    el('zm-kapat').hidden = false;
    el('zm-panel').hidden = false;
    el('zm-karar').hidden = false;
    el('zm-bar').hidden = false;
    el('zm-ozet-kaplama').hidden = true;
    el('zm-ozet').innerHTML = '';
    el('zm-donem').textContent = `${kisaTarih(epizod.baslangic_tarihi)} – ${kisaTarih(epizod.bitis_tarihi)} ${epizod.bitis_tarihi.slice(0, 4)}`;

    for (const is of isler) {
      is.isaret.grup.visible = false;
      is.etiket.style.display = 'none';
    }
    if (kontrol.target.distanceTo(baslangicKamera.hedef) > 10 || kamera.position.distanceTo(baslangicKamera.konum) > 10) {
      ucusKonum(baslangicKamera.hedef, baslangicKamera.konum);
    }

    zmOynatButonGuncelle();
    zmSaatUygula(0, { oynatmaAdimi: true });
  }

  function zmKapat() {
    zmZamanlayiciTemizle();
    zm.aktif = false;
    zm.oynuyor = false;
    zmOzetKapat();

    el('zm-panel').hidden = true;
    el('zm-karar').hidden = true;
    el('zm-bar').hidden = true;
    el('zm-gercek').hidden = true;
    el('zm-gercek').innerHTML = '';
    el('zm-kapat').hidden = true;
    el('zm-ac').hidden = false;
    el('panel').hidden = false;
    el('kanit').hidden = false;

    for (const is of isler) is.isaret.grup.visible = true;
    gunSec(durum.gun);
    isListesi();
  }

  el('zm-ac').onclick = () => zmAc();
  el('zm-kapat').onclick = () => zmKapat();
  el('zm-ozet-ac').onclick = () => zmOzetAc();
  el('zm-oynat').onclick = () => {
    if (!zm.aktif) return;
    if (zm.oynuyor) {
      zm.oynuyor = false;
      zmZamanlayiciTemizle();
      zmOynatButonGuncelle();
      const durumEl = el('zm-karar-durum');
      if (!durumEl.hidden) durumEl.textContent = '16:00 karar anı';
    } else {
      zm.oynuyor = true;
      zmOynatButonGuncelle();
      if (zm.indeks >= saatler.length - 1) {
        zmOzetKapat();
        zmSaatUygula(0, { oynatmaAdimi: true });
      } else {
        zmSonrakiAdimPlanla(ZM_SAAT_MS);
      }
    }
  };
  el('zm-cubuk').addEventListener('input', (e) => {
    if (!zm.aktif) return;
    const hedefIdx = Number(e.target.value);
    zmZamanlayiciTemizle();
    zmSaatUygula(hedefIdx, { oynatmaAdimi: false });
    if (zm.oynuyor) {
      zmSonrakiAdimPlanla(ZM_SAAT_MS);
    }
  });
  zmCetvelKur();

  /* Kanıt bandı (geri test) */
  const k = ucGun.istasyonlar['Erzincan'];
  el('kanit').innerHTML = `Geri test ${ucGun.donem.baslangic.slice(0, 4)}–${ucGun.donem.bitis.slice(0, 4)} · kirli güne denk gelen iş
    <b>${k.sabit_takvim.kirli_gune_denk_gelen_is} → ${k.en_temiz_gun.kirli_gune_denk_gelen_is}</b> (−%${Math.round(k.en_temiz_gun.azalma_yuzde)})
    <span class="soluk">· ${k.karar_gunu} karar günü, benzetim</span>`;
  el('karar-zamani').textContent = `Karar: ${new Date(tahmin.karar_zamani).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`;

  gunSec(0); isListesi();
  el('panel').hidden = false;
  el('kanit').hidden = false;
  el('mod-bar').hidden = false;

  /* ---------- Canlandırma ---------- */
  const v = new THREE.Vector3(), renk = new THREE.Color();
  function ekranKoord(p, yukseklik) {
    v.copy(p); v.y += yukseklik; v.project(kamera);
    const gorunur = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    return { gorunur, x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }
  function etiketKonumla(div, x, y, gorunur) {
    div.style.display = gorunur ? '' : 'none';
    if (gorunur) div.style.transform = `translate(-50%,-100%) translate(${Math.round(x)}px,${Math.round(y)}px)`;
  }
  function istasyonEtiketleriniYerlestir(isKonumlari) {
    const konumlar = istasyonlar.map((s) => ({ s, ...ekranKoord(s.p, 440) }));
    if (!zm.aktif && isKonumlari.length) {
      for (const k of konumlar) {
        if (!k.gorunur) continue;
        const w = k.s.etiket.offsetWidth || 156, h = k.s.etiket.offsetHeight || 52;
        for (const j of isKonumlari) {
          const xCakisir = Math.abs(k.x - j.x) < w / 2 + 18;
          const yCakisir = (k.y > j.y - 30) && (k.y - h < j.y + 4);
          if (xCakisir && yCakisir) {
            k.y = Math.min(k.y, j.y - 34);
          }
        }
      }
    }
    if (konumlar.length === 2 && konumlar[0].gorunur && konumlar[1].gorunur) {
      const [a, b] = konumlar;
      const aw = a.s.etiket.offsetWidth || 156, ah = a.s.etiket.offsetHeight || 52;
      const bw = b.s.etiket.offsetWidth || 170, bh = b.s.etiket.offsetHeight || 52;
      const xCakisir = Math.abs(a.x - b.x) < (aw + bw) / 2 + 10;
      const yCakisir = Math.abs(a.y - b.y) < Math.max(ah, bh) + 8;
      if (xCakisir && yCakisir) {
        b.y = Math.min(a.y, b.y) - ah - 10;
      }
    }
    for (const k of konumlar) etiketKonumla(k.s.etiket, k.x, k.y, k.gorunur && !zm.ozetAcik);
  }

  let once = performance.now();
  function kare(simdi) {
    const dt = Math.max(0, (simdi - once) / 1000); once = simdi;

    /* Kamera uçuşunu projeksiyondan ÖNCE uygula ki rozetler 1 kare geride kalmasın */
    if (ucusDurumu) {
      const t = Math.min(1, Math.max(0, (simdi - ucusDurumu.bas) / 1100));
      const e = 1 - Math.pow(1 - t, 3);
      kontrol.target.lerpVectors(ucusDurumu.h0, ucusDurumu.h1, e);
      kamera.position.lerpVectors(ucusDurumu.k0, ucusDurumu.k1, e);
      kamera.lookAt(kontrol.target);
      kamera.updateMatrixWorld();
      if (t >= 1) ucusDurumu = null;
    }

    durum.pus += (durum.pusHedef - durum.pus) * (1 - Math.exp(-Math.min(dt, 1.5) * 2.4));
    const p = durum.pus;
    sahne.fog.color.copy(renk.copy(PUS_TEMIZ.renk).lerp(PUS_KIRLI.renk, p));
    sahne.fog.near = THREE.MathUtils.lerp(PUS_TEMIZ.yakin, PUS_KIRLI.yakin, p);
    sahne.fog.far = THREE.MathUtils.lerp(PUS_TEMIZ.uzak, PUS_KIRLI.uzak, p);
    katmanlar.forEach((m, i) => { m.material.opacity = p * (0.34 - i * 0.07); m.rotation.z = simdi * 0.000006 * (i % 2 ? -1 : 1); });

    const isKonumlari = [];
    if (!zm.aktif) {
      const faz = (simdi / 1600) % 1;
      for (const is of isler) {
        is.isaret.nabiz.scale.setScalar(1 + faz * 1.6);
        is.isaret.nabiz.material.opacity = 0.9 * (1 - faz);
        const k = ekranKoord(is.p, 150);
        etiketKonumla(is.etiket, k.x, k.y, k.gorunur);
        if (k.gorunur) isKonumlari.push(k);
      }
    } else {
      for (const is of isler) is.etiket.style.display = 'none';
    }
    istasyonEtiketleriniYerlestir(isKonumlari);
    requestAnimationFrame(kare);
  }
  requestAnimationFrame(kare);

  window.ovaKatman = {
    gunSec,
    isSec: (no) => isSec(isler.find(i => i.no === no)),
    durum,
    isler,
    istasyonlar,
    katmanlar,
    ucusAktif: () => Boolean(ucusDurumu),
    duzeyBilgi,
    zm: {
      durum: zm,
      ac: zmAc,
      kapat: zmKapat,
      ozetAc: zmOzetAc,
      saatSec: (idx) => zmSaatUygula(idx, { oynatmaAdimi: false }),
      saatSayisi: saatler.length,
      kararlar,
      saatMs: ZM_SAAT_MS,
      kararDurakMs: ZM_KARAR_DURAK_MS,
    },
  };
  document.body.dataset.katman = '1';
}

baslat().catch((h) => { const u = el('uyari'); u.hidden = false; u.textContent = 'Karar katmanı yüklenemedi: ' + h.message; });

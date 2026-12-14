/* OVA uygulaması – 3B sahneye izdüşümlü HTML çipler: işler (tek kelimelik durum), iki istasyon, okul/hastane (varsayılan kapalı). */
import { sayi, yuzde } from './uygulama-veri.js';
import { kac, durumRengi, riskRengi } from './uygulama-panel.js';

const IS_CIP_YUKSEKLIK_M = 28;
const ISTASYON_CIP_YUKSEKLIK_M = 20;
const ISTASYON_ARALIK_PX = 12;
const CIP_PAY_PX = 6;
const CAKISMA_DENEME = 3;
const BAG_EN_COK_PX = 26;        // daha uzun bağlantı çizgisi direk gibi durur: çizilmez
const HASSAS_IK = { okul: 'O', anaokulu: 'A', hastane: 'H' };
const ODAK_AD_EN_COK = 10;      // "Haritada göster": bundan az yer varsa adları da yazılır
const ODAK_SOL_PX = 12, HASSAS_SOL_PX = 9;
const ODAK_UST_PAY_PX = 10;   // ikon merkezi noktanın üstüne gelsin

export function ciplerKur(kok, sahne3b, { isTiklandi }) {
  const isCipleri = new Map(), istasyonCipleri = [], hassasCipleri = [];
  /* Eylem paketi "Haritada göster": hangi kurumun yerleri vurgulanıyor (kapat düğmesi ana modülde dinlenir) */
  const odakEl = document.createElement('div');
  odakEl.className = 'cip-odak'; odakEl.hidden = true;
  kok.appendChild(odakEl);

  function isCipi(is) {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'cip';
    el.addEventListener('click', (e) => { e.stopPropagation(); isTiklandi(is.no); });
    kok.appendChild(el);
    isCipleri.set(is.no, { el, is, nokta: sahne3b.yerel(is.orta.dogu, is.orta.kuzey), metin: '' });
  }

  function istasyonCipi(kayit) {
    const el = document.createElement('div');
    el.className = 'cip istasyon';
    kok.appendChild(el);
    istasyonCipleri.push({ el, kayit, nokta: kayit.merkez, sol: kayit.ist.rol === 'ana' });
  }

  function hassasCipi(yer) {
    const el = document.createElement('div');
    el.className = 'cip hassas gizli';
    el.title = `${yer.ad} (${yer.tur}, OSM)`;
    kok.appendChild(el);
    hassasCipleri.push({ el, yer, nokta: sahne3b.yerel(yer.dogu, yer.kuzey), metin: '' });
  }

  /* Durum değiştiğinde içerik ve sınıflar */
  function guncelle(v, d) {
    for (const o of [...isCipleri.values(), ...istasyonCipleri]) o.w = null;
    v.isler.forEach((is, i) => {
      const c = isCipleri.get(is.no), de = v.degerler[i];
      const bugun = is.gun === d.gun;
      const html = `<span class="no">${is.no}</span>${kac(bugun ? de.cip : v.gunler[is.gun].kisa)}`;
      if (html !== c.metin) { c.el.innerHTML = html; c.metin = html; }
      c.el.style.setProperty('--r', durumRengi(de.durum));
      c.el.classList.toggle('baska-gun', !bugun);
      c.el.classList.toggle('secili', d.seciliIs === is.no || d.vurguIs === is.no);
      c.el.classList.toggle('aktif', bugun && d.saat >= is.saat && d.saat < is.saat + is.sure);
      c.el.title = `${is.tur} · ${is.cadde} · ${v.gunler[is.gun].ad} ${String(is.saat).padStart(2, '0')}:00 (örnek iş)`;
      c.el.setAttribute('aria-label', `${is.no}. ${is.tur}, ${is.cadde}: ${de.kisa}`);
    });
    for (const s of istasyonCipleri) {
      const ana = s.kayit.ist.rol === 'ana';
      const u = ana ? v.gunler[d.gun] : s.kayit.ist.ufuklar[d.gun];
      const g = { kirli: Boolean(u.alarm_verildi), risk_seviyesi: u.risk_seviyesi };
      s.el.innerHTML = `<span class="nokta" style="--r:${riskRengi(g)}"></span>${kac(s.kayit.ist.istasyon_adi)} ${sayi(u.tahmin_pm10)}<small>µg/m³</small>`;
      s.el.title = `${s.kayit.ist.rol === 'ana' ? 'Ana' : 'İkincil'} istasyon · ${v.gunler[d.gun].ad} ${ana && v.deneme ? 'deneme değeri (elle girildi)' : 'tahmini'} ${sayi(u.tahmin_pm10)} µg/m³, aşım ihtimali ${yuzde(u.asim_olasiligi)}. ${s.kayit.ist.uyari || ''}`;
    }
    const secili = v.isler.find((is) => is.no === d.seciliIs);
    const odak = d.hassasOdak;
    const odakSay = odak ? hassasCipleri.filter((h) => odak.turler.includes(h.yer.tur)).length : 0;
    odakEl.hidden = !odak;
    if (odak) odakEl.style.top = `${Math.round((document.getElementById('harita-ust')?.getBoundingClientRect().bottom ?? 0) + ODAK_UST_PAY_PX)}px`;   // üst bar iki satıra inebilir
    if (odak) odakEl.innerHTML = `<b>${kac(odak.ad)}</b><span>${kac(odak.kim)} · ${odakSay} ${odak.turler.join(' ve ')} · konumlar OSM</span><span class="etiket-ornek" title="Kurum eylemi ve eşik örnektir; yerlerin konumu OpenStreetMap'ten">örnek</span><button type="button" data-odak-kapat aria-label="Vurguyu kapat" title="Vurguyu kapat">×</button>`;
    for (const h of hassasCipleri) {
      const yakin = secili?.yakinlar.find((y) => y.ad === h.yer.ad && y.dogu === h.yer.dogu);
      const odakta = Boolean(odak) && odak.turler.includes(h.yer.tur);
      const goster = d.katmanHassas || Boolean(yakin) || odakta;
      h.el.classList.toggle('gizli', !goster);
      h.el.classList.toggle('odak', odakta);
      h.el.classList.toggle('soluk', Boolean(odak) && !odakta && !yakin);
      const ad = yakin ? `${kac(h.yer.ad)} · ${sayi(yakin.mesafe)} m` : odakta && odakSay <= ODAK_AD_EN_COK ? `<span class="ad">${kac(h.yer.ad)}</span>` : '';
      const html = `<span class="ik">${HASSAS_IK[h.yer.tur] || '•'}</span>${ad}`;
      if (html !== h.metin) { h.el.innerHTML = html; h.metin = html; }
    }
  }

  function yerlestir(el, nokta, yukseklik, donustur) {
    const k = sahne3b.ekranKoord(nokta, yukseklik);
    el.style.visibility = k.gorunur ? 'visible' : 'hidden';
    if (k.gorunur) el.style.transform = donustur(Math.round(k.x), Math.round(k.y));
    return k;
  }
  const boyut = (o) => { if (o.w == null) { o.w = o.el.offsetWidth; o.h = o.el.offsetHeight; } return o; };
  const kesisir = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

  /* Her kare: konumlar. Önce istasyonlar; iş çipleri çakışırsa yukarı kaydırılır. */
  function kare() {
    const dolu = [];
    for (const s of istasyonCipleri) {
      const { w, h } = boyut(s);
      const k = yerlestir(s.el, s.nokta, ISTASYON_CIP_YUKSEKLIK_M, s.sol
        ? (x, y) => `translate(${x - w - ISTASYON_ARALIK_PX}px,${y - h / 2}px)`
        : (x, y) => `translate(${x + ISTASYON_ARALIK_PX}px,${y - h / 2}px)`);
      if (k.gorunur) dolu.push({ x: s.sol ? k.x - w - ISTASYON_ARALIK_PX : k.x + ISTASYON_ARALIK_PX, y: k.y - h / 2, w, h });
    }
    const sirali = [...isCipleri.values()].sort((a, b) => Number(b.el.classList.contains('secili')) - Number(a.el.classList.contains('secili')));
    for (const c of sirali) {
      const k = sahne3b.ekranKoord(c.nokta, IS_CIP_YUKSEKLIK_M);
      c.el.style.visibility = k.gorunur ? 'visible' : 'hidden';
      if (!k.gorunur) continue;
      const { w, h } = boyut(c);
      const r = { x: k.x - w / 2, y: k.y - h - CIP_PAY_PX, w, h };
      for (let deneme = 0; deneme < CAKISMA_DENEME && dolu.some((o) => kesisir(r, o)); deneme++) r.y -= h + CIP_PAY_PX;
      dolu.push(r);
      c.el.style.transform = `translate(${Math.round(r.x)}px,${Math.round(r.y)}px)`;
      const bag = Math.round(k.y - r.y - h);
      c.el.style.setProperty('--bag', `${bag <= BAG_EN_COK_PX ? Math.max(0, bag) : 0}px`);
    }
    for (const h of hassasCipleri) {
      if (h.el.classList.contains('gizli')) continue;
      const sol = h.el.classList.contains('odak') ? ODAK_SOL_PX : HASSAS_SOL_PX;
      yerlestir(h.el, h.nokta, 0, (x, y) => `translate(${x}px,${y}px) translate(-${sol}px,-50%)`);
    }
  }

  /* Kameranın sığdıracağı noktalar: verilen türlerdeki yerler */
  const hassasNoktalari = (turler) => hassasCipleri.filter((h) => turler.includes(h.yer.tur)).map((h) => h.nokta);

  return { isCipi, istasyonCipi, hassasCipi, guncelle, kare, hassasNoktalari };
}

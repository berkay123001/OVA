/* OVA · Deney masası – kullanıcı değerleri değiştirir, üretim modeli tarayıcıda yeniden hesaplar, harita cevap verir.
 * GERÇEK: model (data/deney_model.json, update_daily ile aynı hesap), başlangıç günlerinin girdileri ve gerçekleşen değerler,
 *         okul/hastane konumları (OSM). ÖRNEK: kurum eşikleri ve eylem metinleri (uygulama-eylem.js, Salih) – ekranda öyle yazılır.
 */
import { tahminEt, girdiKur, girdiOkuyucu, AYARLAR } from './deney-model.js';
import { KURUMLAR } from './uygulama-eylem.js';
import { el, sayi, uzunGun } from './kapak-ui.js';
import { AGIRLIK } from './kapak-risk.js';

const KURUM_TURU = { okul: 'okul', anaokulu: 'okul', hastane: 'vatandas' };   // haritadaki noktanın hangi kurum önerisini aldığı
const SVGNS = 'http://www.w3.org/2000/svg';
const CETVEL_IZLER = [10, 30, 100, 300, 1000];
const kac = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const puan = (p) => Math.round(p * 100);
/* Bölge senaryoları (TEMSİLÎ): kaynak vekillerini yüzde olarak değiştirir; şehir modeli bu kaynakları girdi olarak görmez */
const SENARYOLAR = [
  { id: 'trafik', ad: 'Trafik', min: -50, max: 50, ornek: 'merkezde araç kısıtlaması: −30' },
  { id: 'isinma', ad: 'Isınma (katı yakıt)', min: -50, max: 50, ornek: 'doğalgaza geçiş: −20' },
  { id: 'sanayi', ad: 'Sanayi ve şantiye', min: -100, max: 50, ornek: 'toz işlerini durdurmak: −100' },
  { id: 'saglik', ad: 'Hastane çevresi trafiği', min: -50, max: 100, ornek: 'acil ve poliklinik saatinde yığılma: +60' },
];
const KAYNAK_ADI = { isinma: 'ısınma', trafik: 'trafik', sanayi: 'sanayi' };

const SIFIR = { trafik: 0, isinma: 0, sanayi: 0, saglik: 0 };

export function deneyKur({ S, N, R, saglik = [], istasyonCiz, tuval }) {
  let sen = { ...SIFIR };
  const carpan = () => ({ trafik: 1 + sen.trafik / 100, isinma: 1 + sen.isinma / 100, sanayi: 1 + sen.sanayi / 100, saglik: 1 + sen.saglik / 100 });
  let veri = null, okuyucu = null, gun = null, gercek = null, ayar = null, sonuc = null, acik = false, alarm = null, kapaktaSurukle = false;
  const sol = el('deney-ayar'), sag = el('deney-cevap');
  const hastaneHam = saglik.find((x) => /hastane/i.test(x.ad)) ?? saglik[0];
  const hastane = hastaneHam && { ...hastaneHam, kisa: hastaneHam.ad.replace(/ Eğitim Ve Araştırma Hastanesi.*$/i, ' Hastanesi') };

  /* ---------- Sınırlar: mevsim aralığı (veriden), gerçek değer her zaman içeride ---------- */
  function sinir(a) {
    const r = gun.aralik[a.id], g = gercek[a.id];
    const min = Math.max(a.min, Math.min(r.min, g)), max = Math.min(a.max, Math.max(r.max, g));
    return { min, max };
  }
  const konum = (a, v) => { const { min, max } = sinir(a); return a.log ? (Math.log(v) - Math.log(min)) / (Math.log(max) - Math.log(min)) : (v - min) / (max - min); };
  const degerden = (a, t) => { const { min, max } = sinir(a); return a.log ? Math.exp(Math.log(min) + t * (Math.log(max) - Math.log(min))) : min + t * (max - min); };
  const yuvarla = (a, v) => Math.round(v / a.adim) * a.adim;
  const ondalik = (a) => (a.adim < 1 ? 1 : 0);

  /* ---------- Sol panel ---------- */
  function solCiz() {
    sol.innerHTML = `
      <div class="kart-ust"><span class="nokta canli"></span>Deney masası <small>gerçek model · tarayıcıda</small></div>
      <p class="d-giris">Değerleri değiştir; OVA'nın modeli her değişiklikte yeniden hesaplar. Harita, okul ve hastaneler, öneriler hemen değişir.</p>
      <div class="d-baslik">Başlangıç günü <small>gerçek 16:00 anı</small></div>
      <div class="d-gunler">${veri.gunler.map((g) => `<button type="button" data-gun="${g.tarih}" class="${g === gun ? 'secili' : ''}" title="${kac(g.aciklama)}"><b>${kac(g.ad.split(' · ')[0])}</b><small>${kac(g.ad.split(' · ')[1] ?? '')}</small></button>`).join('')}</div>
      <div class="d-baslik">Koşullar <button type="button" class="metin-dugme" id="d-sifirla">hepsini gerçeğe döndür</button></div>
      ${AYARLAR.map((a) => `
        <div class="ayar" data-ayar="${a.id}">
          <div class="ayar-ust"><span title="${kac(a.aciklama)}">${kac(a.ad)}</span><input type="number" step="${a.adim}" aria-label="${kac(a.ad)}"><small>${kac(a.birim)}</small><button type="button" class="ayar-geri" title="Gerçek değere döndür" aria-label="Gerçek değere döndür">↺</button></div>
          <div class="ayar-ray"><input type="range" min="0" max="1000" step="1" aria-label="${kac(a.ad)} kaydırıcı"><i class="ayar-gercek" title="gerçek değer"></i></div>
          <small class="ayar-alt"></small>
        </div>`).join('')}
      <div class="d-baslik">Bölge senaryoları <span class="rozet-ornek" title="Kaynak payları ve ağırlıklar varsayımdır; bölge değerleri ölçüm değildir.">TEMSİLÎ</span></div>
      ${SENARYOLAR.map((x) => `
        <div class="ayar senaryo" data-sen="${x.id}">
          <div class="ayar-ust"><span title="örnek: ${kac(x.ornek)}">${kac(x.ad)}</span><output>%0</output></div>
          <div class="ayar-ray"><input type="range" min="${x.min}" max="${x.max}" step="5" value="${sen[x.id]}" aria-label="${kac(x.ad)} değişimi"><i class="ayar-gercek" style="left:${(-x.min) / (x.max - x.min) * 100}%"></i></div>
        </div>`).join('')}
      <p class="dipnot">Kaydırıcı sınırları: bu mevsimde (±30 gün, 2023–2026) görülmüş değerlerin %2–98 aralığı. Model bu aralığın dışını görmedi. Bir koşulu değiştirmek, ona bağlı bütün model girdilerini birlikte değiştirir; geri kalan girdiler o günün gerçek değerinde kalır.</p>`;
    sol.querySelectorAll('.d-gunler button').forEach((b) => b.addEventListener('click', () => gunSec(b.dataset.gun)));
    el('d-sifirla').addEventListener('click', () => { ayar = { ...gercek }; sen = { ...SIFIR }; solCiz(); hesapla(); });
    sol.querySelectorAll('[data-sen]').forEach((k) => {
      const g = k.querySelector('input'), o = k.querySelector('output');
      const yaz = () => { o.textContent = `${sen[k.dataset.sen] > 0 ? '+' : ''}%${sen[k.dataset.sen]}`; k.classList.toggle('degisti', sen[k.dataset.sen] !== 0); };
      yaz();
      g.addEventListener('input', () => { sen = { ...sen, [k.dataset.sen]: Number(g.value) }; yaz(); hesapla(); });
    });
    for (const a of AYARLAR) {
      const kutu = sol.querySelector(`[data-ayar="${a.id}"]`);
      const ray = kutu.querySelector('input[type=range]'), sayiK = kutu.querySelector('input[type=number]');
      ray.addEventListener('input', () => { ayar[a.id] = yuvarla(a, degerden(a, ray.value / 1000)); hesapla(a.id); });
      sayiK.addEventListener('change', () => {
        const v = parseFloat(sayiK.value.replace(',', '.'));
        if (!Number.isFinite(v)) { ayarlariYaz(); return; }
        const { min, max } = sinir(a);
        ayar[a.id] = Math.min(max, Math.max(min, v));
        kutu.classList.toggle('kirpildi', v < min || v > max);
        hesapla();
      });
      kutu.querySelector('.ayar-geri').addEventListener('click', () => { ayar[a.id] = gercek[a.id]; hesapla(); });
    }
  }

  function ayarlariYaz(haric) {
    for (const a of AYARLAR) {
      const kutu = sol.querySelector(`[data-ayar="${a.id}"]`);
      const v = ayar[a.id], g = gercek[a.id], { min, max } = sinir(a);
      if (a.id !== haric) kutu.querySelector('input[type=range]').value = Math.round(konum(a, v) * 1000);
      const sk = kutu.querySelector('input[type=number]');
      if (document.activeElement !== sk) sk.value = v.toFixed(ondalik(a));
      kutu.querySelector('.ayar-gercek').style.left = `${konum(a, g) * 100}%`;
      const degisti = Math.abs(v - g) > a.adim / 2;
      kutu.classList.toggle('degisti', degisti);
      kutu.querySelector('.ayar-alt').textContent = `gerçek ${sayi(g, ondalik(a))} ${a.birim} · ${a.kaynak} · aralık ${sayi(min, ondalik(a))}–${sayi(max, ondalik(a))}`;
    }
  }

  /* ---------- Model ---------- */
  const calistir = (a) => tahminEt(veri.model, girdiKur(gun.x, okuyucu.ix, a), veri.alarm_esigi);

  function hesapla(haric) {
    sonuc = calistir(ayar);
    ayarlariYaz(haric);
    sagCiz();
    const yeniAlarm = sonuc.alarm_verildi;
    if (yeniAlarm !== alarm) { alarm = yeniAlarm; S.durum.alarm = alarm; S.gecis(); }
    S.ayarla({ kapakH: ayar.kapak, pm: sonuc.tahmin_pm10 });
    R.guncelle(ayar.kapak, sonuc.tahmin_pm10, carpan());
    bolgeCiz();
  }

  /* Sağ panelin bölge bölümü: katman her güncellemede yeniden okunur */
  function bolgeCiz() {
    const kutu = el('d-bolgeler'); if (!kutu) return;
    const ana = S.ist.find((s) => s.rol === 'ana');
    const istSen = R.noktaDegeri(ana.dogu, ana.kuzey);
    const senVar = Object.values(sen).some((v) => v !== 0);
    const liste = R.enRiskliler(4);
    const enUst = liste[0];
    const baskin = enUst ? Object.keys(AGIRLIK).reduce((a, k) => (enUst.pay[k] * AGIRLIK[k] > enUst.pay[a] * AGIRLIK[a] ? k : a), 'isinma') : null;
    kutu.innerHTML = `
      ${enUst ? `<li><span class="nokta" style="background:${enUst.deger > veri.esik_pm10 ? 'var(--asim)' : 'var(--sinir)'}"></span><div><b>${kac(enUst.ad)} çevresi</b><small>en yüksek · en büyük pay ${KAYNAK_ADI[baskin]} · diğer ${liste.length - 1} bölge haritada</small></div><em>${sayi(enUst.deger)}</em></li>` : ''}
      ${senVar ? `<li class="senaryo-etki"><div><b>Senaryo, istasyon çevresinde: ${sayi(sonuc.tahmin_pm10)} → ${sayi(istSen)} µg/m³</b>${sen.saglik !== 0 && hastane ? `<small>${kac(hastane.kisa)} çevresi <b>${sayi(R.noktaDegeri(hastane.dogu, hastane.kuzey))}</b> µg/m³ (hastane yolu ${sen.saglik > 0 ? '+' : ''}%${sen.saglik}, ÖRNEK)</small>` : ''}<small>varsayım: kaynak payları; sayım verisi yok. Modelin aşım ihtimali bu kaynakları görmez.</small></div></li>` : ''}`;
  }

  /* Her değişikliğin payı: o koşul gerçeğe döndürülünce ihtimal ne kadar değişir (model yeniden çalıştırılarak) */
  function etkiler() {
    return AYARLAR.filter((a) => Math.abs(ayar[a.id] - gercek[a.id]) > a.adim / 2).map((a) => {
      const onsuz = calistir({ ...ayar, [a.id]: gercek[a.id] }).asim_olasiligi;
      return { a, fark: sonuc.asim_olasiligi - onsuz };
    });
  }

  /* ---------- Sağ panel ---------- */
  function sagCiz() {
    const p = sonuc.asim_olasiligi, esik = veri.esik_pm10;
    const gercekSonuc = calistir(gercek);
    const degisik = AYARLAR.some((a) => Math.abs(ayar[a.id] - gercek[a.id]) > a.adim / 2);
    const kapakY = S.zemin0 + ayar.kapak;
    const alttaki = S.pinler.filter((x) => x.zemin < kapakY);
    const etki = etkiler();
    const enBuyuk = Math.max(0.01, ...etki.map((e) => Math.abs(e.fark)));
    const aktifMi = (k) => !k.ardisik && p >= k.esik;
    const kurumlar = KURUMLAR.filter(aktifMi).map((k) => `<li class="aktif" title="${kac(k.kim)} · eşik %${puan(k.esik)}">
        <span class="nokta"></span><div><b>${kac(k.ad)}</b><p>${kac(k.eylem)}</p></div><em>devrede</em></li>`).join('')
      + (KURUMLAR.some((k) => !aktifMi(k)) ? `<li class="kapali"><small>Devrede değil: ${KURUMLAR.filter((k) => !aktifMi(k)).map((k) => `${kac(k.ad)} (${k.ardisik ? `art arda ${k.ardisik} gün` : `eşik %${puan(k.esik)}`})`).join(' · ')}</small></li>` : '');
    const olay = gun.gerceklesen_pm10;
    sag.innerHTML = `
      <div class="kart-ust"><span class="nokta ${sonuc.alarm_verildi ? 'alarm' : ''}"></span>Modelin cevabı <small>${uzunGun(gun.hedef_tarihi)} için</small></div>
      <div class="d-cevap">
        <div class="kk-halka" style="--p:${p}"><b>%${puan(p)}</b></div>
        <div class="d-cevap-sag">
          <small>sınır (${sayi(esik)} µg/m³) aşım ihtimali</small>
          <div class="kk-karar ${sonuc.alarm_verildi ? 'alarm' : ''}">${sonuc.alarm_verildi ? 'ALARM' : 'NORMAL'}</div>
          <small>tahmin <b>${sayi(sonuc.tahmin_pm10)}</b> µg/m³ · aralık ${sayi(sonuc.alt_sinir)}–${sayi(sonuc.ust_sinir)}</small>
        </div>
      </div>
      ${degisik ? `<div class="d-etki">
        <div class="d-baslik">Senin değişikliklerin</div>
        <small class="etki-ozet">gerçek gün %${puan(gercekSonuc.asim_olasiligi)} → şimdi <b>%${puan(p)}</b></small>
        ${etki.map((e) => `<div class="etki-satir"><span>${kac(e.a.ad)}</span><div class="etki-cubuk"><i class="${e.fark >= 0 ? 'arti' : 'eksi'}" style="width:${Math.abs(e.fark) / enBuyuk * 50}%"></i></div><b>${e.fark >= 0 ? '+' : '−'}${Math.abs(puan(e.fark))}</b></div>`).join('')}
        <small class="etki-not">puan: o koşul gerçeğe döndürülünce ihtimalin ne kadar değiştiği</small>
      </div>` : `<p class="d-ipucu">Soldaki koşullardan birini değiştir ya da haritadaki <b>kapak cetvelini</b> sürükle.</p>`}
      <div class="d-baslik">OVA'nın önerisi <span class="rozet-ornek" title="Kurum eşikleri ve metinler örnektir; kurumla birlikte belirlenir. Olasılık gerçek modelden.">ÖRNEK</span></div>
      <ul class="d-kurumlar">${kurumlar}</ul>
      <div class="d-baslik">En riskli bölgeler <span class="rozet-ornek" title="Göreli risk: şehir tahmini arazi + bina + yol verisine göre dağıtılır. Ölçüm değildir.">GÖRELİ</span><small>µg/m³</small></div>
      <ul class="d-kurumlar d-bolgeler" id="d-bolgeler"></ul>
      <div class="d-alt-sayi">Kapağın altında: <b>${sayi(alttaki.length)}/${sayi(S.pinler.length)}</b> okul ve sağlık kurumu <small>arazi + kapak yüksekliğinden</small></div>
      ${!degisik && olay != null ? `<div class="d-olay ${olay > esik ? 'kirli' : 'temiz'}">${uzunGun(gun.hedef_tarihi)} gerçekte: <b>${sayi(olay)} µg/m³</b> · ${olay > esik ? 'sınır aşıldı' : 'sınırın altında'}</div>` : ''}
      ${gun.egitimde_goruldu ? '<p class="dipnot" title="Geri test kararları olay tekrarındadır.">Bu gün modelin eğitim verisinde var; ihtimal geri test sonucu değildir.</p>' : ''}`;
  }

  /* ---------- Harita: kapak cetveli (sürüklenebilir) ve kurum kartı ---------- */
  const cetvel = el('cetvel'), cetvelSvg = el('cetvel-svg'), tutamac = el('cetvel-tutamac');
  const ana = () => S.ist.find((s) => s.rol === 'ana');
  const yukseklikNoktasi = (h) => { const n = ana().nokta.clone(); n.y = S.zemin0 + h; return S.ekranKonumu(n); };

  function cetvelCiz() {
    const a = yukseklikNoktasi(0), u = yukseklikNoktasi(sinir(AYARLAR[1]).max), k = yukseklikNoktasi(S.durum.kapakH);
    if (!a || !u || !k) { cetvel.style.opacity = 0; return; }
    cetvel.style.opacity = 1;
    let svg = `<line x1="${a.x}" y1="${a.y}" x2="${u.x}" y2="${u.y}" class="cv-hat"/>`;
    for (const h of CETVEL_IZLER) {
      if (h > sinir(AYARLAR[1]).max) continue;
      const p = yukseklikNoktasi(h);
      if (p) svg += `<line x1="${p.x - 5}" y1="${p.y}" x2="${p.x + 5}" y2="${p.y}" class="cv-iz"/><text x="${p.x + 9}" y="${p.y + 3}" class="cv-yazi">${sayi(h)} m</text>`;
    }
    svg += `<line x1="${a.x}" y1="${a.y}" x2="${k.x}" y2="${k.y}" class="cv-dolu"/>`;
    cetvelSvg.innerHTML = svg;
    tutamac.style.transform = `translate(${k.x}px, ${k.y}px)`;
    tutamac.querySelector('b').textContent = `kapak ${sayi(S.durum.kapakH)} m`;
  }
  tutamac.addEventListener('pointerdown', (e) => { kapaktaSurukle = true; tutamac.setPointerCapture(e.pointerId); e.preventDefault(); });
  tutamac.addEventListener('pointerup', () => { kapaktaSurukle = false; });
  tutamac.addEventListener('pointermove', (e) => {
    if (!kapaktaSurukle) return;
    // ekrandaki y'ye denk gelen yüksekliği ikili aramayla bul (log ölçekte; yukarı = daha yüksek)
    const a = AYARLAR[1], { min, max } = sinir(a);
    let lo = Math.log(min), hi = Math.log(max);
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2, p = yukseklikNoktasi(Math.exp(m)); if (!p || p.y < e.clientY) hi = m; else lo = m; }
    ayar.kapak = yuvarla(a, Math.exp((lo + hi) / 2));
    hesapla();
  });

  const kart = el('pin-kart');
  let basildi = null;
  addEventListener('pointerdown', (e) => { basildi = { x: e.clientX, y: e.clientY }; });
  addEventListener('click', (e) => {
    if (!acik || !basildi || Math.hypot(e.clientX - basildi.x, e.clientY - basildi.y) > 5) return;
    if (e.target.closest?.('#pin-kart')) return;
    if (e.target !== tuval) return;
    let en = null, enD = 18;
    for (const p of S.pinler) { const k = S.ekranKonumu(p.tepe); if (!k) continue; const d = Math.hypot(k.x - e.clientX, k.y - e.clientY); if (d < enD) { enD = d; en = p; } }
    if (!en) { kart.hidden = true; return; }
    const fark = S.zemin0 + ayar.kapak - en.zemin;
    const k = KURUMLAR.find((x) => x.id === KURUM_TURU[en.tur]);
    const aktif = k && sonuc.asim_olasiligi >= k.esik;
    kart.innerHTML = `<button type="button" class="kk-kapat" aria-label="Kapat">×</button>
      <b>${kac(en.ad)}</b><small>${en.tur === 'hastane' ? 'Sağlık kurumu' : en.tur === 'anaokulu' ? 'Anaokulu' : 'Okul'} · OSM</small>
      <span class="${fark > 0 ? 'asim' : 'temiz'}">${fark > 0 ? `Kapağın ${sayi(fark)} m altında: kirli hava burada birikir` : `Kapağın ${sayi(-fark)} m üstünde`}</span>
      ${k ? `<div class="pk-oneri ${aktif ? 'aktif' : ''}"><small>Bu senaryoda OVA'nın önerisi <i class="rozet-ornek">ÖRNEK</i></small>${aktif ? `<p>${kac(k.eylem)}</p><small>${kac(k.kim)} üzerinden · eşik %${puan(k.esik)}, ihtimal %${puan(sonuc.asim_olasiligi)}</small>` : `<p>Gerek yok: ihtimal %${puan(sonuc.asim_olasiligi)}, ${kac(k.ad.toLowerCase())} için eşik %${puan(k.esik)}.</p>`}</div>` : ''}`;
    kart.style.transform = `translate(${Math.min(innerWidth - 300, e.clientX + 14)}px, ${Math.min(innerHeight - 220, e.clientY + 10)}px)`;
    kart.hidden = false;
    el('ipucu').hidden = true;
    kart.querySelector('.kk-kapat').addEventListener('click', () => { kart.hidden = true; });
  });

  /* ---------- Gün seçimi, açma/kapama ---------- */
  function gunSec(tarih) {
    gun = veri.gunler.find((g) => g.tarih === tarih) ?? veri.gunler[0];
    gercek = okuyucu.ayarDegerleri(gun.x);
    ayar = { ...gercek };
    alarm = null;
    solCiz(); hesapla();
    S.ayarla({ kapakH: ayar.kapak, pm: sonuc.tahmin_pm10, ani: false });
    el('saat').textContent = `Senaryo · ${uzunGun(gun.tarih)} 16:00`;
  }

  async function ac(tarih) {
    if (!veri) {
      const r = await fetch('data/deney_model.json');
      if (!r.ok) throw new Error(`data/deney_model.json okunamadı (${r.status})`);
      veri = await r.json();
      okuyucu = girdiOkuyucu(veri.model.sutunlar);
    }
    acik = true;
    document.body.classList.add('deney');
    N.kur([]);
    gunSec(tarih);
  }
  function kapat() { acik = false; document.body.classList.remove('deney'); kart.hidden = true; }

  function kare() {
    if (!acik || !gun) return;
    istasyonCiz(ayar.son24, gun.x[okuyucu.ix.oth_pm10_24h_1600] * (ayar.son24 / gercek.son24));
    cetvelCiz();
  }
  return { ac, kapat, kare, acik: () => acik, gunler: () => veri?.gunler.map((g) => g.tarih) ?? [] };
}

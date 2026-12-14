/* OVA uygulaması – giriş noktası: durum, sekmeler, eylemler, URL parametreleri.
 * URL: ?sekme=ozet|harita|plan|asistan|kanit&soru=ertele|temiz|asfalt|kazi&gun=0..2&is=1..6&saat=0..23&tasi=1&uygula=1&katman=1&panel=0&kanit=0..4
 */
import { veriYukle, gunler as gunListesi, isDegerlendir, ornekIsler, tarihKisa, tarihUzun, gunAdi, saatYaz, sayi, yuzde, TASIMA_ESIGI } from './uygulama-veri.js';
import { asistanKur, isGerekcesi, brifingMetni, brifingOzeti, isOzeti, gunOzeti, baglamOlustur } from './uygulama-asistan.js';
import { sohbetHtml, yerelCevap, cevapCozumle, HAZIR_SORULAR } from './uygulama-sohbet.js';
import { ozetHtml, isListesiHtml, isAyrintiHtml, kac } from './uygulama-panel.js';
import { planHtml, kanitHtml, KANIT_GRAFIKLERI } from './uygulama-plan.js';
import { cizelgeKur } from './uygulama-cizelge.js';
import { ciplerKur } from './uygulama-cipler.js';
import { sahneKur, RENK } from './uygulama-sahne.js';
import { riskHaritasiKur } from './uygulama-risk.js';
import { denemeBaslat, denemeGunleri, denemeMenuHtml, denemeGuncelle, ciktiYaz } from './uygulama-deneme.js';
import { geriTestYukle, gecmisUfuklar, eylemPaketiHtml, gecmisMenuHtml, seritMetni, varsayilanEsikler, GECMIS_ILK, GECMIS_SON,
  surecOlaylari, surecHtml, zamanSeridiHtml, gunEkle, OYNAT_GUN, OYNAT_PLAN_MS, OYNAT_OLCUM_MS,
  havaYukle, nedenHtml, kesitKur, KURUMLAR } from './uygulama-eylem.js';
import { oyunGunleri, yeniOyun, oyunHtml } from './uygulama-oyun.js';

const MAKET_BEKLEME_MS = 90000;
const MAKET_YOKLAMA_MS = 100;
const ATMOSFER_TEMIZ_PM = 20;
const ATMOSFER_ARALIK_PM = 80;
const SAHNE_TIK_ESIGI_PX = 5;
const KARE_DT_SINIRI = 0.5;   // yavaş makinede geçişler yarıda kalmasın
const PANEL_SOL_PX = 84;      // ray + kenar boşlukları
const PANEL_GECIS_MS = 320;
const DENEME_LLM_BEKLEME_MS = 900;   // kaydırıcı dururken dil modeline sor, her adımda değil
const YUZDE = 100;
const GENIS_SEKMELER = ['plan', 'kanit', 'asistan'];
const SEKMELER = {
  ozet: { ust: 'OVA · Erzincan', baslik: 'Bugünün özeti' },
  harita: { ust: 'Harita', baslik: 'Gün, saat ve iş seçimi' },
  plan: { ust: 'Plan', baslik: 'Üç günlük iş çizelgesi' },
  asistan: { ust: 'OVA Asistan', baslik: 'Veriye dayalı sohbet' },
  kanit: { ust: 'Kanıt', baslik: 'Modelin geçmiş başarımı' },
};

const el = (id) => document.getElementById(id);
function uyar(metin) {
  const u = el('uyari');
  u.textContent = metin; u.hidden = false;
  clearTimeout(uyar.z); uyar.z = setTimeout(() => { u.hidden = true; }, 9000);
}

const maketHazir = () => new Promise((coz, reddet) => {
  const bas = performance.now();
  const t = setInterval(() => {
    if (document.body.dataset.hazir === '1' && window.maket) { clearInterval(t); coz(window.maket); }
    else if (performance.now() - bas > MAKET_BEKLEME_MS) { clearInterval(t); reddet(new Error('3B maket zamanında yüklenemedi')); }
  }, MAKET_YOKLAMA_MS);
});

async function baslat() {
  const ham = await veriYukle();
  const q = new URLSearchParams(location.search);
  const sayiParam = (ad, min, max, vars) => { const n = Number(q.get(ad)); return q.has(ad) && Number.isInteger(n) && n >= min && n <= max ? n : vars; };
  let modelGunleri = gunListesi(ham.tahmin);   // geçmişi oynatırken o günün tahminiyle yeniden kurulur
  let gunler = modelGunleri;   // deneme modunda elle girilen değerlerle türetilir
  const isler = ornekIsler(ham.adliYollar, ham.hassas);
  const v = {
    ...ham, gunler, isler, degerler: [],
    esik: ham.tahmin.esik_pm10_ugm3, alarmEsigi: ham.tahmin.alarm_esigi_olasilik, tasimaEsigi: TASIMA_ESIGI,
  };
  const varsayilanSaat = Number(ham.guncel.istasyonlar.find((i) => i.rol === 'ana').olcum_zamani.slice(11, 13));
  const d = {
    sekme: SEKMELER[q.get('sekme')] ? q.get('sekme') : 'ozet',
    gun: sayiParam('gun', 0, 2, 0), saat: sayiParam('saat', 0, 23, varsayilanSaat),
    seciliIs: null, vurguIs: null, deneme: null, gecmis: null, karne: false, oynat: null, esikler: varsayilanEsikler(), katmanHassas: q.get('katman') === '1', kanit: sayiParam('kanit', 0, KANIT_GRAFIKLERI.length - 1, 0),
  };
  const asistan = asistanKur(() => ({ gunler: gunOzeti(gunler), ...baglamOlustur(v) }));
  const sohbet = { mesajlar: [], yaziyor: false, taslak: '', servisVar: false };
  const asistanOnbellek = new Map();

  const degerlendir = () => { v.degerler = isler.map((is) => isDegerlendir(is, gunler, ham.gunIci, v.esik)); };
  degerlendir();

  /* ---------- Asistan: şablon hemen, dil modeli gelirse yerine geçer ---------- */
  function asistanMetni(anahtar, is, de, sablon) {
    if (d.deneme) anahtar += `|deneme|${JSON.stringify(d.deneme)}`;
    if (!asistanOnbellek.has(anahtar)) {
      asistanOnbellek.set(anahtar, { metin: sablon, kaynak: 'sablon' });
      if (d.deneme) {
        clearTimeout(asistanMetni.z);
        asistanMetni.z = setTimeout(() => { if (asistanMetni.son === anahtar) asistanIste(anahtar, is, de, sablon); }, DENEME_LLM_BEKLEME_MS);
      } else asistanIste(anahtar, is, de, sablon);
    }
    asistanMetni.son = anahtar;
    const kayit = asistanOnbellek.get(anahtar);
    const sonuc = { ...kayit, soruVar: false };
    kayit.yeni = false;   // yumuşak geçiş yalnızca ilk gösterimde
    return sonuc;
  }
  function asistanIste(anahtar, is, de, sablon) {
    {
      const istek = is
        ? asistan.gerekce(isOzeti(is, de, gunler), gunOzeti(gunler), { sablon })
        : asistan.brifing(gunOzeti(gunler), brifingOzeti(v), sablon);
      istek.then((c) => {
        if (c.kaynak !== 'llm') return;
        asistanOnbellek.set(anahtar, { ...c, yeni: true });
        const gorunen = is ? d.sekme === 'harita' && d.seciliIs === is.no : d.sekme === 'ozet';
        if (gorunen && asistanMetni.son === anahtar) panelCiz();
      }).catch(() => {});
    }
  }

  /* ---------- Panel ---------- */
  const icerik = el('panel-icerik');
  function panelCiz() {
    const s = SEKMELER[d.sekme];
    el('panel-ust-yazi').textContent = s.ust;
    el('panel-baslik').textContent = s.baslik;
    let html;
    if (d.sekme === 'ozet') {
      const sablon = brifingMetni(gunler, isler, v.degerler);
      html = ozetHtml(v, d, asistanMetni(`brifing|${d.gecmis ?? ''}|${isler.map((is) => `${is.gun}${is.saat}`).join('')}`, null, null, sablon));
      const surec = d.gecmis ? surecHtml(surecOlaylari(geriTest, d.oynat?.bas ?? d.gecmis, d.gecmis, d.karne, d.esikler, v.esik), d.oynat?.calisiyor) : '';
      const neden = d.gecmis && havaVeri ? nedenHtml(havaVeri, geriTest, gunler[d.gun].hedef_tarihi, v.esik) : '';
      const paket = eylemPaketiHtml(v, d, geriTest, surec, neden);
      html = html.includes('<section class="asistan') ? html.replace('<section class="asistan', `${paket}<section class="asistan`) : html + paket;
    } else if (d.sekme === 'harita') {
      const i = isler.findIndex((is) => is.no === d.seciliIs);
      if (i >= 0) {
        const is = isler[i], de = v.degerler[i];
        el('panel-baslik').textContent = 'İş ayrıntısı';
        html = isAyrintiHtml(v, d, is, de, asistanMetni(`is|${is.no}|${is.gun}|${is.saat}|${is.karar}`, is, de, isGerekcesi(is, de).join('\n')));
      } else html = isListesiHtml(v, d);
    } else if (d.sekme === 'plan') html = planHtml(v);
    else if (d.sekme === 'asistan') { sohbet.taslak = icerik.querySelector('[data-sohbet-formu] input')?.value ?? sohbet.taslak; sohbet.servisVar = asistan.durum.servisVar; html = sohbetHtml(sohbet); }
    else html = kanitHtml(v, d.kanit, { geriTest, tarih: d.gecmis ?? ham.tahmin.karar_tarihi });   // seçili güne göre o an çizilir
    // aynı sekmede yeniden çizim: içerik değişmediyse dokunma, değiştiyse kaydırma yeri korunur ve giriş animasyonu oynamaz (panel zıplamasın)
    const ayniSekme = icerik.dataset.sekme === d.sekme;
    if (ayniSekme && html === icerik.dataset.sonHtml) return;
    const y = icerik.scrollTop;
    icerik.classList.toggle('sabit', ayniSekme);
    icerik.innerHTML = html;
    icerik.dataset.sonHtml = html; icerik.dataset.sekme = d.sekme;
    if (ayniSekme) icerik.scrollTop = y;
  }

  /* ---------- Tüm görünümü güncelle ---------- */
  let sahne3b = null, cipler = null, istasyonKayitlari = [], kapak = null, riskH = null;
  const cizelge = cizelgeKur(el('cizelge'), { saatDegisti: (h) => { d.saat = h; guncelle(false); } });

  function baglamCiz() {
    const g = gunler[d.gun];
    el('baglam').innerHTML = `<b>${kac(g.ad)}</b> ${tarihKisa(g.hedef_tarihi)}<span class="ayrac"></span>${saatYaz(d.saat)}<span class="ayrac"></span>` +
      `<span class="nokta" style="--r:${g.kirli ? 'var(--yuksek)' : 'var(--orta)'}"></span>şehir ${sayi(g.tahmin_pm10)} µg/m³ · aşım ${yuzde(g.asim_olasiligi)}`;
  }

  function sahneyiGuncelle() {
    if (!sahne3b) return;
    /* ova kapağı yalnız geçmiş oynatılırken: o günün saatlik hava modeli verisi */
    if (d.gecmis && havaVeri) kapak?.ayarla(havaVeri, gunler[d.gun].hedef_tarihi); else kapak?.kapat();
    isler.forEach((is, i) => {
      const de = v.degerler[i], bugun = is.gun === d.gun;
      const toz = 0;   // toz bulutu kaldırıldı: işin yerinde kirlilik varmış gibi okunuyordu (ölçüm yok)
      sahne3b.isGorunumu(is.no, { renk: bugun ? RENK[de.durum] : RENK.soluk, opaklik: bugun ? 1 : 0.4, secili: d.seciliIs === is.no || d.vurguIs === is.no, toz });
    });
    for (const s of istasyonKayitlari) {
      const u = s.ist.rol === 'ana' ? gunler[d.gun] : s.ist.ufuklar[d.gun];
      sahne3b.istasyonRengi(s, u.alarm_verildi ? RENK.yuksek : RENK[u.risk_seviyesi] || RENK.orta);
    }
    /* geçmiş oynatılırken ölçüm açıldıysa şehrin pusu tahmini değil gerçekte ölçüleni gösterir */
    const gs = gunler[d.gun], pmSahne = d.gecmis && d.karne && gs.gercek_pm10 != null ? gs.gercek_pm10 : gs.tahmin_pm10;
    sahne3b.atmosferAyarla((pmSahne - ATMOSFER_TEMIZ_PM) / ATMOSFER_ARALIK_PM);
    riskH?.guncelle(gs.hedef_tarihi, d.saat, pmSahne);
    cipler.guncelle(v, d);
  }

  function gorusuAyarla() {
    if (!sahne3b) return;
    const panelAcik = !document.body.classList.contains('panel-kapali');
    const sol = PANEL_SOL_PX + (panelAcik ? el('panel').offsetWidth : 0);
    const alt = d.sekme === 'harita' ? el('cizelge').offsetHeight : 0;
    sahne3b.gorusKaydir(Math.round(sol / 2), Math.round(alt / 2));
  }

  function guncelle(panelDe = true) {
    degerlendir();
    document.body.classList.toggle('sekme-harita', d.sekme === 'harita');
    document.body.classList.toggle('genis-panel', GENIS_SEKMELER.includes(d.sekme));
    document.body.classList.toggle('sekme-asistan', d.sekme === 'asistan');
    document.querySelectorAll('#ray [data-sekme]').forEach((b) => b.classList.toggle('etkin', b.dataset.sekme === d.sekme));
    if (panelDe) panelCiz();
    zamanSeridiCiz();
    cizelge.ciz(v, d);
    baglamCiz();
    sahneyiGuncelle();
    gorusuAyarla();
  }

  /* ---------- Eylemler ---------- */
  const isBul = (no) => isler.find((is) => is.no === no);
  const eylem = {
    sekme(s) { d.sekme = s; if (s !== 'harita' && s !== 'plan') d.seciliIs = null; if (s !== 'asistan') d.vurguIs = null; guncelle(); setTimeout(gorusuAyarla, PANEL_GECIS_MS); },
    gun(i) { d.gun = i; guncelle(); },
    isSec(no) {
      const is = isBul(no);
      if (!is) return;
      d.seciliIs = no; d.sekme = 'harita'; d.gun = is.gun; d.saat = is.saat; d.hassasOdak = null;
      el('panel').scrollTop = 0;
      document.body.classList.remove('panel-kapali');
      guncelle();
      sahne3b?.iseUc(no);
    },
    liste() { d.seciliIs = null; guncelle(); },
    tasi(no) {
      const i = isler.findIndex((is) => is.no === no), de = v.degerler[i];
      Object.assign(isler[i], { gun: de.yeniGun, saat: de.yeniSaat, karar: 'tasindi' });
      if (d.seciliIs === no) { d.gun = de.yeniGun; d.saat = de.yeniSaat; }
      guncelle();
    },
    kalsin(no) { isBul(no).karar = 'kalsin'; guncelle(); },
    geri(no) { const is = isBul(no); Object.assign(is, { gun: is.ilkGun, saat: is.ilkSaat, karar: null }); if (d.seciliIs === no) { d.gun = is.gun; d.saat = is.saat; } guncelle(); },
    uygula() { isler.forEach((is, i) => { if (v.degerler[i].durum === 'tasi' && is.karar !== 'tasindi') { degerlendir(); eylem.tasiSessiz(i); } }); guncelle(); },
    tasiSessiz(i) { const de = v.degerler[i]; Object.assign(isler[i], { gun: de.yeniGun, saat: de.yeniSaat, karar: 'tasindi' }); },
    sifirla() { isler.forEach((is) => Object.assign(is, { gun: is.ilkGun, saat: is.ilkSaat, karar: null })); guncelle(); },
    hucre(no, gun) { const is = isBul(no); if (is.gun === gun) { eylem.isSec(no); return; }   // dolu hücre: işi haritada aç
      Object.assign(is, { gun, karar: 'elle' }); guncelle(); },
  };

  /* ---------- Deneme modu ---------- */
  const denemeMenu = el('deneme-menu');
  const denemeMenuCiz = () => { denemeMenu.innerHTML = denemeMenuHtml(modelGunleri, d.deneme ?? denemeBaslat(modelGunleri)); };
  function denemeUygula(yeni) {
    d.deneme = yeni;
    gunler = yeni ? denemeGunleri(modelGunleri, yeni, v.alarmEsigi) : modelGunleri;
    v.gunler = gunler; v.deneme = Boolean(yeni);
    document.body.classList.toggle('deneme', Boolean(yeni));
    el('deneme-serit').hidden = !yeni;
    guncelle();
  }
  el('deneme-ac').addEventListener('click', () => { if (denemeMenu.hidden) denemeMenuCiz(); });
  denemeMenu.addEventListener('input', (e) => {
    if (!e.target.dataset.deneme) return;
    const yeni = denemeGuncelle(d.deneme ?? denemeBaslat(modelGunleri), e.target);
    const [i, alan] = e.target.dataset.deneme.split(':');
    denemeMenu.querySelector(`[data-cikti="${i}:${alan}"]`).textContent = ciktiYaz(alan, yeni[i][alan]);
    denemeUygula(yeni);
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-deneme-don]')) return;
    denemeUygula(null);
    if (!denemeMenu.hidden) denemeMenuCiz();
  });

  /* ---------- Geçmişi oynat + eylem paketi ---------- */
  let geriTest = null, havaVeri = null;
  havaYukle().then((h) => { havaVeri = h; if (d.gecmis) { panelCiz(); sahneyiGuncelle(); } }).catch(() => {});
  const tahminAsil = { karar: ham.tahmin.karar_zamani, ufuklar: ham.tahmin.istasyonlar.map((i) => i.ufuklar) };
  /* Hangi kararın gösterildiği üst barda görünsün; Rapor bağlantısı aynı güne gitsin */
  function kararEtiketi(tarih) {
    const t = tarih ?? tahminAsil.karar.slice(0, 10);
    el('gecmis-ac-yazi').textContent = `Karar: ${tarihUzun(t)} ${t.slice(0, 4)} ${gunAdi(t)} 16:00 · gün seç`;
    const rapor = el('rapor-ac');
    if (rapor) rapor.href = tarih ? `rapor.html?tarih=${tarih}` : 'rapor.html';
    const pdf = el('pdf-ac');
    if (pdf) pdf.href = tarih ? `rapor.html?tarih=${tarih}&yazdir=1` : 'rapor.html?yazdir=1';
  }
  kararEtiketi(null);
  const olcumAsil = ham.guncel.istasyonlar.map((i) => ({ PM10: i.olcumler.PM10, zaman: i.olcum_zamani }));
  geriTestYukle().then((g) => { geriTest = g; if (d.sekme === 'ozet' || d.sekme === 'kanit') panelCiz(); }).catch(() => {});
  const gecmisMenu = el('gecmis-menu');
  const gecmisMenuCiz = () => { gecmisMenu.innerHTML = gecmisMenuHtml(d.gecmis); };
  async function gecmisUygula(tarih, oynatmadan = false) {
    if (!oynatmadan) oynatDurdur(true);
    if (tarih && (tarih < GECMIS_ILK || tarih > GECMIS_SON)) { uyar(`Geçmiş ${GECMIS_ILK} ile ${GECMIS_SON} arasında oynatılabilir.`); return; }
    if (tarih) {
      geriTest = await geriTestYukle();
      if (gecmisUfuklar(geriTest, tarih, 'ana', v.alarmEsigi).length !== 3) { uyar(`${tarih} için geri test kaydı yok.`); return; }
      ham.tahmin.istasyonlar.forEach((ist, i) => {
        const u = gecmisUfuklar(geriTest, tarih, ist.rol, v.alarmEsigi);
        ist.ufuklar = u.length === 3 ? u : tahminAsil.ufuklar[i];
      });
      ham.tahmin.karar_zamani = `${tarih}T16:00:00+03:00`;
      ham.guncel.istasyonlar.forEach((g) => {
        const u = ham.tahmin.istasyonlar.find((i) => i.rol === g.rol)?.ufuklar[0];
        if (u?.son24s != null) { g.olcumler.PM10 = u.son24s; g.olcum_zamani = `${tarih}T16:00:00`; }
      });
    } else {
      ham.tahmin.istasyonlar.forEach((ist, i) => { ist.ufuklar = tahminAsil.ufuklar[i]; });
      ham.tahmin.karar_zamani = tahminAsil.karar;
      ham.guncel.istasyonlar.forEach((g, i) => { g.olcumler.PM10 = olcumAsil[i].PM10; g.olcum_zamani = olcumAsil[i].zaman; });
    }
    d.gecmis = tarih; d.karne = false; d.gun = 0; d.deneme = null;
    modelGunleri = gunListesi(ham.tahmin);
    gunler = modelGunleri; v.gunler = gunler; v.deneme = false;
    isler.forEach((is) => Object.assign(is, { gun: is.ilkGun, saat: is.ilkSaat, karar: null }));
    document.body.classList.remove('deneme'); el('deneme-serit').hidden = true;
    document.body.classList.toggle('gecmis', Boolean(tarih));
    el('gecmis-serit').hidden = !tarih;
    if (tarih) el('gecmis-yazi').innerHTML = seritMetni(tarih);
    kararEtiketi(tarih);
    el('gecmis-karne').textContent = 'Gerçekte ne ölçüldü?';
    if (!gecmisMenu.hidden) gecmisMenuCiz();
    if (d.sekme !== 'ozet' && d.sekme !== 'kanit') d.sekme = 'ozet';   // Kanıt açıksa yeni güne göre yeniden çizilir
    guncelle();
  }
  /* ---------- Canlı oynatma: her adım ya bir 16:00 kararı ya da ertesi günün ölçümü ---------- */
  const seritKutu = el('zaman-seridi'), sunumYazi = el('sunum-yazi');
  const SUNUM = q.get('sunum') === '1';
  document.body.classList.toggle('sunum', SUNUM);
  function zamanSeridiCiz() {
    seritKutu.hidden = !(d.gecmis && geriTest);
    document.body.classList.toggle('zaman-seridi-acik', !seritKutu.hidden);
    if (!seritKutu.hidden) seritKutu.innerHTML = zamanSeridiHtml(geriTest, d.oynat?.bas ?? d.gecmis, d.gecmis, d.karne, v.esik, d.oynat?.calisiyor);
    /* sunum modu: kayıt için en son süreç olayı büyük altyazı olarak */
    if (SUNUM) {
      const son = d.gecmis && geriTest ? surecOlaylari(geriTest, d.oynat?.bas ?? d.gecmis, d.gecmis, d.karne, d.esikler, v.esik).at(-1) : null;
      sunumYazi.hidden = !son;
      if (son) sunumYazi.innerHTML = `<small>${kac(son.zaman)}</small><b>${kac(son.baslik)}</b><span>${kac(son.metin)}</span>`;
    }
  }
  const ADIM_SAYISI = OYNAT_GUN * 2;
  async function adimaGit(adim) {
    const o = d.oynat;
    o.adim = Math.max(0, Math.min(ADIM_SAYISI - 1, adim));
    const tarih = gunEkle(o.bas, Math.floor(o.adim / 2));
    if (d.gecmis !== tarih) await gecmisUygula(tarih, true);
    karneAc(o.adim % 2 === 1);
  }
  function oynatDurdur(sifirla = false) {
    clearTimeout(oynatDurdur.z);
    if (d.oynat) d.oynat.calisiyor = false;
    if (sifirla) d.oynat = null;
  }
  function oynatSonraki() {
    const o = d.oynat;
    if (!o?.calisiyor) return;
    if (o.adim >= ADIM_SAYISI - 1) { oynatDurdur(); zamanSeridiCiz(); panelCiz(); return; }
    oynatDurdur.z = setTimeout(async () => { if (!o.calisiyor) return; await adimaGit(o.adim + 1); oynatSonraki(); }, o.adim % 2 ? OYNAT_OLCUM_MS : OYNAT_PLAN_MS);
  }
  async function oynatBaslat() {
    if (!d.gecmis) return;
    if (!d.oynat || d.oynat.adim >= ADIM_SAYISI - 1) { d.oynat = { bas: d.gecmis, adim: 0, calisiyor: true }; await adimaGit(0); }
    else d.oynat.calisiyor = true;
    zamanSeridiCiz(); panelCiz();
    oynatSonraki();
  }
  seritKutu.addEventListener('click', async (e) => {
    // gün kartı ("?" dahil): o güne atla ve ölçümü aç
    const kart = e.target.closest('[data-zs-adim]');
    if (kart && d.gecmis) { oynatDurdur(); if (!d.oynat) d.oynat = { bas: d.gecmis, adim: 0, calisiyor: false }; await adimaGit(Number(kart.dataset.zsAdim)); zamanSeridiCiz(); panelCiz(); return; }
    const b = e.target.closest('button');
    if (!b || !d.gecmis) return;
    if (b.id === 'zs-oynat') { if (d.oynat?.calisiyor) { oynatDurdur(); zamanSeridiCiz(); panelCiz(); } else oynatBaslat(); return; }
    oynatDurdur();
    if (!d.oynat) d.oynat = { bas: d.gecmis, adim: d.karne ? 1 : 0, calisiyor: false };
    await adimaGit(d.oynat.adim + (b.id === 'zs-ileri' ? 1 : -1));
  });

  function karneAc(ac = !d.karne) {
    d.karne = ac;
    el('gecmis-karne').textContent = ac ? 'Sonucu gizle' : 'Gerçekte ne ölçüldü?';
    if (d.sekme !== 'ozet') d.sekme = 'ozet';
    guncelle();
  }
  el('gecmis-ac').addEventListener('click', () => { if (gecmisMenu.hidden) gecmisMenuCiz(); });
  gecmisMenu.addEventListener('click', (e) => {
    const h = e.target.closest('[data-gecmis],[data-gecmis-don]');
    if (!h) return;
    gecmisMenu.hidden = true;
    // gün seçilince oynatma kendiliğinden başlar (şeritteki Oynat düğmesi dar ekranda görünmeyebiliyor)
    gecmisUygula(h.dataset.gecmis ?? null).then(() => { if (d.gecmis) oynatBaslat(); });
  });
  gecmisMenu.addEventListener('change', (e) => { if (e.target.dataset.gecmisTarih != null && e.target.value) { gecmisMenu.hidden = true; gecmisUygula(e.target.value).then(() => { if (d.gecmis) oynatBaslat(); }); } });
  el('gecmis-karne').addEventListener('click', () => karneAc());
  el('gecmis-don').addEventListener('click', () => gecmisUygula(null));
  icerik.addEventListener('input', (e) => {
    const k = e.target.dataset.esik;
    if (!k) return;
    d.esikler[k] = Number(e.target.value) / YUZDE;
    const y = icerik.scrollTop; panelCiz(); icerik.scrollTop = y;
  });
  icerik.addEventListener('click', (e) => {
    if (e.target.closest('[data-karne]')) karneAc(true);
    else if (e.target.closest('[data-eylem-harita]')) haritadaGoster(e.target.closest('[data-eylem-harita]').dataset.eylemHarita);
  });
  /* Eylem paketi "Haritada göster": kurumun yerleri (okul/anaokulu ya da hastane) vurgulanır, kamera hepsini sığdırır */
  function haritadaGoster(id) {
    const k = KURUMLAR.find((x) => x.id === id);
    if (!Array.isArray(k?.harita)) return;
    d.katmanHassas = true; el('katman-hassas').checked = true;
    d.hassasOdak = { id: k.id, ad: k.ad, kim: k.kim, turler: k.harita };
    guncelle(false);
    if (cipler) sahne3b?.noktalaraUc(cipler.hassasNoktalari(k.harita));
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-odak-kapat]')) { d.hassasOdak = null; guncelle(false); } });

  /* Panel içi olaylar (tek dinleyici) */
  icerik.addEventListener('click', (e) => {
    const h = e.target.closest('[data-gun],[data-is],[data-eylem],[data-sekme-git],[data-hucre],[data-kanit]');
    if (!h) return;
    if (h.dataset.gun != null) eylem.gun(Number(h.dataset.gun));
    else if (h.dataset.is != null) eylem.isSec(Number(h.dataset.is));
    else if (h.dataset.sekmeGit) eylem.sekme(h.dataset.sekmeGit);
    else if (h.dataset.hucre) { const [no, g] = h.dataset.hucre.split(':').map(Number); eylem.hucre(no, g); }
    else if (h.dataset.kanit != null) { d.kanit = Number(h.dataset.kanit); panelCiz(); }
    else if (h.dataset.eylem === 'genislet') { const k = h.closest('.asistan'); k.classList.toggle('acik'); h.textContent = k.classList.contains('acik') ? 'Daha az göster' : 'Devamını göster'; }
    else if (h.dataset.eylem === 'liste') eylem.liste();
    else if (h.dataset.eylem === 'uygula') eylem.uygula();
    else if (h.dataset.eylem === 'sifirla') eylem.sifirla();
    else if (eylem[h.dataset.eylem]) eylem[h.dataset.eylem](d.seciliIs);
  });
  /* ---------- Asistan sohbeti ---------- */
  function mesajlariKaydir() { const m = el('mesajlar'); if (m) m.scrollTop = m.scrollHeight; }
  function vurgula(no) {
    const is = isBul(no);
    if (!is) return;
    d.vurguIs = no; d.gun = is.gun;
    guncelle(false);
    sahne3b?.iseUc(no);
  }
  async function sohbetSor(soru, hazirId = null) {
    if (sohbet.yaziyor || !soru) return;
    sohbet.mesajlar.push({ kim: 'ben', metin: soru });
    sohbet.yaziyor = true; sohbet.taslak = '';
    panelCiz(); mesajlariKaydir();
    const secili = isler.findIndex((is) => is.no === d.seciliIs);
    const c = await asistan.sor(soru, secili >= 0 ? isOzeti(isler[secili], v.degerler[secili], gunler) : null);
    let cevap;
    if (c.metin) cevap = { kim: 'o', metin: c.metin, ...cevapCozumle(c.metin, v) };
    else if (hazirId) cevap = { kim: 'o', ...yerelCevap(hazirId, v), cevrimdisi: true };
    else cevap = { kim: 'o', metin: 'Asistan servisine şu an ulaşılamıyor. Yukarıdaki hazır sorular veriden yanıtlanabilir.' };
    sohbet.mesajlar.push(cevap);
    sohbet.yaziyor = false;
    if (d.sekme === 'asistan') { panelCiz(); mesajlariKaydir(); }
    if (cevap.isNo != null) vurgula(cevap.isNo);
  }
  icerik.addEventListener('click', (e) => {
    const h = e.target.closest('[data-hazir]');
    if (!h) return;
    const s0 = HAZIR_SORULAR.find((x) => x.id === h.dataset.hazir);
    if (s0) sohbetSor(s0.metin, s0.id);
  });
  icerik.addEventListener('submit', (e) => {
    e.preventDefault();
    const soru = e.target.soru.value.trim();
    const hazir = HAZIR_SORULAR.find((x) => x.metin.toLocaleLowerCase('tr-TR') === soru.toLocaleLowerCase('tr-TR'));
    sohbetSor(soru, hazir?.id ?? null);
  });

  document.querySelectorAll('#ray [data-sekme]').forEach((b) => b.addEventListener('click', () => eylem.sekme(b.dataset.sekme)));
  el('panel-daralt').addEventListener('click', () => { document.body.classList.add('panel-kapali'); gorusuAyarla(); });
  el('panel-ac').addEventListener('click', () => { document.body.classList.remove('panel-kapali'); gorusuAyarla(); });
  const acKapa = (dugme, kutu) => {
    dugme.addEventListener('click', (e) => { e.stopPropagation(); kutu.hidden = !kutu.hidden; dugme.setAttribute('aria-expanded', String(!kutu.hidden)); });
    document.addEventListener('click', (e) => { if (!kutu.hidden && !kutu.contains(e.target)) { kutu.hidden = true; dugme.setAttribute('aria-expanded', 'false'); } });
  };
  acKapa(el('kunye-ac'), el('kunye'));
  acKapa(el('katman-ac'), el('katman-menu'));
  acKapa(el('deneme-ac'), denemeMenu);
  acKapa(el('gecmis-ac'), gecmisMenu);

  /* ---------- Model mi, sen mi? (jüri oyunu, geri testten gerçek kış günleri) ---------- */
  const oyunPerde = el('oyun'), oyunKart = el('oyun-kart');
  let oyun = null, oyunHavuz = null;
  const oyunCiz = () => { oyunKart.innerHTML = oyunHtml(oyun, havaVeri, oyunHavuz, v.esik); };
  async function oyunAc() {
    geriTest ??= await geriTestYukle();
    havaVeri ??= await havaYukle().catch(() => null);
    oyunHavuz ??= oyunGunleri(geriTest);
    oynatDuraklat();
    oyun = yeniOyun(oyunHavuz);
    oyunPerde.hidden = false; oyunCiz();
    oyunKart.querySelector('[data-oyun="alarm"]')?.focus();
  }
  function oynatDuraklat() { if (d.oynat?.calisiyor) { oynatDurdur(); zamanSeridiCiz(); panelCiz(); } }
  const oyunKapat = () => { oyunPerde.hidden = true; oyun = null; el('oyun-ac').focus(); };
  el('oyun-ac').addEventListener('click', oyunAc);
  oyunPerde.addEventListener('click', async (e) => {
    if (e.target === oyunPerde) return oyunKapat();
    const b = e.target.closest('[data-oyun]');
    if (!b || !oyun) return;
    const t = oyun.turlar[oyun.i];
    switch (b.dataset.oyun) {
      case 'alarm': case 'yok': t.sen = b.dataset.oyun === 'alarm'; break;
      case 'sonraki': oyun.i++; break;
      case 'yeniden': oyun = yeniOyun(oyunHavuz); break;
      case 'kapat': return oyunKapat();
      case 'harita': { const tarih = b.dataset.tarih; oyunKapat(); await gecmisUygula(tarih); karneAc(true); return; }
    }
    oyunCiz();
    oyunKart.querySelector('.dugme.ana')?.focus();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !oyunPerde.hidden) oyunKapat(); });
  el('katman-hassas').checked = d.katmanHassas;
  el('katman-hassas').addEventListener('change', (e) => { d.katmanHassas = e.target.checked; if (!d.katmanHassas) d.hassasOdak = null; guncelle(false); });
  const riskKatmanlari = () => { riskH?.katman({ risk: el('katman-risk').checked }); sahneyiGuncelle(); };
  el('katman-risk').addEventListener('change', riskKatmanlari);
  if (q.get('panel') === '0') document.body.classList.add('panel-kapali');
  /* ?deneme=20,80,10 (aşım %) veya 20:43,80:70,10:40 (aşım %:PM10) */
  if (q.has('deneme')) {
    const parcalar = q.get('deneme').split(',').slice(0, modelGunleri.length);
    const taban = denemeBaslat(modelGunleri);
    const yeni = taban.map((x, i) => {
      const [a, p] = (parcalar[i] ?? '').split(':').map(Number);
      return { asim: Number.isFinite(a) && a >= 0 && a <= YUZDE ? a / YUZDE : x.asim, pm: Number.isFinite(p) && p >= 0 ? p : x.pm };
    });
    denemeUygula(yeni);
  }
  if (q.get('menu') === 'deneme') { denemeMenuCiz(); denemeMenu.hidden = false; }
  /* ?tarih=2026-11-25: geçmişi oynat · &karne=1: gerçekte ölçüleni de göster */
  if (/^\d{4}-\d{2}-\d{2}$/.test(q.get('tarih') ?? '')) { await gecmisUygula(q.get('tarih')); if (q.get('karne') === '1') karneAc(true); if (q.get('oynat') === '1') oynatBaslat(); }

  guncelle();

  /* ---------- 3B sahne ---------- */
  const maket = await maketHazir();
  sahne3b = sahneKur(maket, ham.meta);
  kapak = kesitKur();
  cipler = ciplerKur(el('cipler'), sahne3b, { isTiklandi: (no) => eylem.isSec(no) });
  istasyonKayitlari = ham.tahmin.istasyonlar.filter((i) => i.rol === 'ana' || i.rol === 'ikincil').map((ist) => sahne3b.istasyonEkle(ist));
  istasyonKayitlari.forEach((s) => cipler.istasyonCipi(s));
  ham.hassas.yerler.forEach((y) => cipler.hassasCipi(y));
  isler.forEach((is) => { sahne3b.isEkle(is); cipler.isCipi(is); });
  riskHaritasiKur({ maket, meta: ham.meta, hassas: ham.hassas.yerler, istasyonlar: ham.tahmin.istasyonlar, kok: el('cipler'), sahne3b })
    .then((r) => { riskH = r; riskKatmanlari(); })
    .catch((h) => uyar(`Risk katmanı yüklenemedi: ${h.message}`));

  let basildi = null;
  const tuval = maket.renderer.domElement;
  tuval.addEventListener('pointerdown', (e) => { basildi = [e.clientX, e.clientY]; });
  tuval.addEventListener('pointerup', (e) => {
    if (!basildi || Math.hypot(e.clientX - basildi[0], e.clientY - basildi[1]) > SAHNE_TIK_ESIGI_PX) return;
    const no = sahne3b.tiklananIs(e.clientX, e.clientY);
    if (no != null) eylem.isSec(no);
  });

  /* URL'deki etkileşimli durumlar (ekran görüntüsü ve sunum için) */
  if (q.get('uygula') === '1') eylem.uygula();
  const isParam = sayiParam('is', 1, isler.length, null);
  if (isParam != null) {
    eylem.isSec(isParam);
    if (q.get('tasi') === '1') eylem.tasi(isParam);
    if (q.has('saat')) { d.saat = sayiParam('saat', 0, 23, d.saat); guncelle(); }
  }
  if (q.has('sekme') && isParam == null) eylem.sekme(d.sekme);
  const soruParam = HAZIR_SORULAR.find((x) => x.id === q.get('soru'));
  if (soruParam) { eylem.sekme('asistan'); sohbetSor(soruParam.metin, soruParam.id); }
  guncelle();

  let once = performance.now();
  function kare(t) {
    const dt = Math.min(KARE_DT_SINIRI, (t - once) / 1000); once = t;
    sahne3b.kare(dt, t / 1000);
    kapak.kare(dt);
    riskH?.kare(t / 1000);
    cipler.kare();
    requestAnimationFrame(kare);
  }
  requestAnimationFrame(kare);
  window.ovaUygulama = { d, v, eylem };
  document.body.dataset.uygulama = '1';
}

baslat().catch((h) => uyar(`Uygulama yüklenemedi: ${h.message}`));
window.addEventListener('error', (e) => uyar(`Beklenmeyen hata: ${e.message}`));
window.addEventListener('unhandledrejection', (e) => uyar(`Beklenmeyen hata: ${e.reason?.message ?? e.reason}`));

/* OVA – Kanıt grafikleri: seçili karar gününe göre geri test verisinden o an çizilen SVG'ler.
 * Saf modül: DOM yok, Node'da da import edilebilir. Stil: css/kanit.css (kg- sınıfları, tema değişkenleri).
 * Sözleşme: kanitGrafikleri({ geriTest, gunIci, ucGun, tarih, esik }) → [{ id, baslik, alt, svg }] */
import {
  kac, sayiYaz, yuzdeYaz, tarihUzun, tarihOrta, tarihKisa, saatYaz, gunNo, gunEkle, olcek, cizgiler,
  svgAc, cizgi, metin, yol, daire, kutu, ucgen, cizgiYolu, bantYolu, yIzgara, aciklama,
} from './kanit-svg.js';
import { anaSatirlar, enYakinKarar, cevre, guvenilirlik, dilimNo, mevsimHatasi, gunIciOzet, ucGunKarari, PENCERE_GUN } from './kanit-hesap.js';

export const KANIT_GRAFIK_LISTESI = [
  { id: 'cevre', kisa: 'Seçili günün çevresi' },
  { id: 'guvenilirlik', kisa: 'Güvenilirlik' },
  { id: 'hata', kisa: 'Basit yöntemlerle kıyas' },
  { id: 'gun-ici', kisa: 'Gün içi' },
  { id: 'is-planlama', kisa: 'İş planlama' },
];
export const GERI_TEST_TANIMI = "geri test: her gün 16:00'da yalnızca o ana kadarki veriyle verilen karar";
const AZ_GUN = 10;
const W = 480;

/* Hangi karar gününe göre çizilecek? İstenen gün geri testte yoksa en yakını. */
export function kanitTarihi(geriTest, tarih) {
  const k = enYakinKarar(anaSatirlar(geriTest, 1), tarih);
  return k && { kullanilan: k.satir.karar_tarihi, hedef: k.satir.hedef_tarihi, tam: k.tam, istenen: tarih };
}

const isabet = (x, y, w, h, baslik) => `<rect class="kg-isabet" x="${x}" y="${y}" width="${Math.max(1, w)}" height="${h}" fill="transparent"><title>${kac(baslik)}</title></rect>`;
const bosGrafik = (id, baslik, neden) => ({ id, baslik, alt: neden, svg: svgAc(W, 120, neden, metin(W / 2, 64, neden, 'kg-yazi-soluk', 'middle')) });

/* ---------- 1. Seçili günün çevresi: ±45 gün, ertesi gün tahmini ---------- */
function ayCizgileri(x0, x1, x, ust, alt) {
  const parca = [];
  for (let g = x0; g <= x1; g++) {
    const t = gunEkle('1970-01-01', g);
    if (!t.endsWith('-01')) continue;
    const ay = new Date(`${t}T12:00:00Z`).toLocaleDateString('tr-TR', { month: 'short', timeZone: 'UTC' });
    parca.push(cizgi(x(g), ust, x(g), alt, 'kg-izgara'), metin(x(g) + 3, alt + 13, t.slice(5, 7) === '01' ? `${ay} ${t.slice(0, 4)}` : ay, 'kg-eksen'));
  }
  return parca.join('');
}
function cevreGrafigi({ satirlar, secili, esik, not }) {
  const c = cevre(satirlar, secili.karar_tarihi, esik);
  const L = 38, R = 470, T = 40, B = 258;
  const x0 = gunNo(c.gunler[0]?.hedef_tarihi ?? gunEkle(c.bas, 1)), x1 = Math.max(x0 + 1, gunNo(c.gunler.at(-1)?.hedef_tarihi ?? gunEkle(c.bit, 1)));
  const x = olcek(x0, x1, L, R);
  const enCok = Math.max(esik, ...c.gunler.flatMap((s) => [s.ust_sinir, s.gercek_pm10, s.tahmin_pm10]).filter((v) => v != null));
  const { ust, degerler } = cizgiler(enCok * 1.04, 5);
  const y = olcek(0, ust, B, T);
  const nk = c.gunler.map((s, i, a) => ({ s, x: x(gunNo(s.hedef_tarihi)), kopuk: i > 0 && gunNo(s.hedef_tarihi) - gunNo(a[i - 1].hedef_tarihi) > 1 }));
  const yd = (v) => (v == null ? null : y(v));
  const xs = x(gunNo(secili.hedef_tarihi)), sag = xs > R - 185;
  const genislik = (R - L) / Math.max(1, x1 - x0);
  const govde = [
    yIzgara(degerler, y, L, R), ayCizgileri(x0, x1, x, T, B),
    yol(bantYolu(nk.map((n) => ({ x: n.x, alt: yd(n.s.alt_sinir), ust: yd(n.s.ust_sinir), kopuk: n.kopuk }))), 'kg-bant', true),
    cizgi(L, y(esik), R, y(esik), 'kg-sinir'), metin(sag ? L + 4 : R, y(esik) - 4, `sınır ${sayiYaz(esik)}`, 'kg-sinir-yazi', sag ? 'start' : 'end'),
    yol(cizgiYolu(nk.map((n) => ({ x: n.x, y: yd(n.s.tahmin_pm10), kopuk: n.kopuk }))), 'kg-tahmin'),
    yol(cizgiYolu(nk.map((n) => ({ x: n.x, y: yd(n.s.gercek_pm10), kopuk: n.kopuk }))), 'kg-gercek'),
    nk.filter((n) => n.s.gercek_pm10 > esik).map((n) => daire(n.x, y(n.s.gercek_pm10), 2.8, 'kg-nokta-kirli')).join(''),
    nk.filter((n) => n.s.alarm_verildi).map((n) => ucgen(n.x, T - 7, 3.5, 'kg-alarm')).join(''),
    cizgi(xs, T - 2, xs, B, 'kg-secili'),
    metin(sag ? xs - 4 : xs + 4, T + 11, `seçili: ${tarihKisa(secili.karar_tarihi)} kararı → ${tarihKisa(secili.hedef_tarihi)}`, 'kg-secili-yazi', sag ? 'end' : 'start'),
    nk.map((n) => isabet(n.x - genislik / 2, T, genislik, B - T, `${tarihUzun(n.s.hedef_tarihi)} · tahmin ${sayiYaz(n.s.tahmin_pm10)} (aralık ${sayiYaz(n.s.alt_sinir)}–${sayiYaz(n.s.ust_sinir)}) · ölçülen ${n.s.gercek_pm10 == null ? 'yok' : sayiYaz(n.s.gercek_pm10)} · aşım ihtimali ${yuzdeYaz(n.s.asim_olasiligi)}${n.s.alarm_verildi ? ' · alarm verildi' : ''}`)).join(''),
    aciklama([
      { isaret: (a, b) => cizgi(a, b, a + 16, b, 'kg-gercek'), yazi: 'Ölçülen' },
      { isaret: (a, b) => cizgi(a, b, a + 16, b, 'kg-tahmin'), yazi: 'Tahmin' },
      { isaret: (a, b) => kutu(a, b - 5, 16, 10, 'kg-bant'), yazi: 'Tahmin aralığı' },
      { isaret: (a, b) => ucgen(a + 8, b, 3.5, 'kg-alarm'), yazi: 'Alarm' },
      { isaret: (a, b) => daire(a + 8, b, 2.8, 'kg-nokta-kirli'), yazi: 'Sınır aşıldı' },
    ], L - 30, 12),
    metin(L - 5, T - 14, 'µg/m³', 'kg-eksen', 'end'),
  ].join('');
  const ilk = c.gunler[0]?.hedef_tarihi, son = c.gunler.at(-1)?.hedef_tarihi;
  return {
    id: 'cevre',
    baslik: `${tarihOrta(secili.karar_tarihi)} kararının ±${PENCERE_GUN} gün çevresi: tahmin ve ölçüm`,
    alt: `${not}Erzincan ana istasyon · ertesi gün tahmini · ${ilk ? `${tarihUzun(ilk)} – ${tarihUzun(son)}` : ''}, ${c.gunler.length} karar günü · sınır aşılan gün ${c.asim}/${c.olculen} · ${c.alarm ? `alarm verilen ${c.alarm} günden ${c.alarmIsabet} gün sınır aşıldı` : 'bu aralıkta alarm verilmedi'} · ölçüm ${c.aralikta}/${c.olculen} gün tahmin aralığında kaldı · ${GERI_TEST_TANIMI}`,
    svg: svgAc(W, 278, 'Seçili günün çevresinde tahmin ve ölçüm', govde),
  };
}

/* ---------- 2. Güvenilirlik: söylenen ihtimal ile gerçekleşen oran ---------- */
function guvenilirlikGrafigi({ satirlar, secili, esik, not }) {
  const dilimler = guvenilirlik(satirlar, esik);
  const p = secili.asim_olasiligi, sd = dilimler[dilimNo(p)];
  const L = 40, R = 466, T = 30, B = 226;
  const x = olcek(0, 1, L, R), y = olcek(0, 1, B, T);
  const adimlar = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const dolu = dilimler.filter((d) => d.gun > 0);
  const dilimAdi = (d) => `${yuzdeYaz(d.alt)}–${yuzdeYaz(d.ust)}`;
  const govde = [
    kutu(x(sd.alt), T, x(sd.ust) - x(sd.alt), B - T, 'kg-dilim-secili'),
    yIzgara(adimlar, y, L, R, yuzdeYaz),
    adimlar.filter((v) => v > 0).map((v) => metin(x(v), B + 14, yuzdeYaz(v), 'kg-eksen', 'middle')).join(''),
    cizgi(x(0), y(0), x(1), y(1), 'kg-kosegen'),
    aciklama([{ isaret: (a, b) => cizgi(a, b, a + 16, b, 'kg-kosegen'), yazi: 'söylenen = gerçekleşen' }], R - 170, 12),
    yol(cizgiYolu(dolu.map((d) => ({ x: x(d.ortIhtimal), y: y(d.oran) }))), 'kg-guven-cizgi'),
    dolu.map((d) => daire(x(d.ortIhtimal), y(d.oran), d === sd ? 5.5 : 4, `kg-guven-nokta${d === sd ? ' secili' : ''}${d.gun < AZ_GUN ? ' az' : ''}`,
      `${dilimAdi(d)} dilimi: ${d.gun} gün · ortalama söylenen ihtimal ${yuzdeYaz(d.ortIhtimal)} · sınır ${d.asim} gün aşıldı (${yuzdeYaz(d.oran)})`)).join(''),
    metin(L - 5, B + 32, 'gün', 'kg-eksen', 'end'),
    dilimler.map((d) => metin(x((d.alt + d.ust) / 2), B + 32, d.gun, d === sd ? 'kg-eksen-guclu' : 'kg-eksen', 'middle')).join(''),
    ucgen(x(p), T - 6, 4, 'kg-secili-ucgen'),
    metin(x(p) + (p > 0.75 ? -7 : 7), T - 3, `seçili gün ${yuzdeYaz(p)}`, 'kg-secili-yazi', p > 0.75 ? 'end' : 'start'),
    metin(L, T - 14, 'gerçekleşen aşım oranı', 'kg-eksen'),
    metin((L + R) / 2, B + 50, 'tahmin edilen aşım ihtimali (yarın için, %10\'luk dilimler)', 'kg-eksen', 'middle'),
  ].join('');
  const toplam = dilimler.reduce((t, d) => t + d.gun, 0);
  const cumle = sd.gun
    ? `Seçili kararın yarın için aşım ihtimali ${yuzdeYaz(p)}; bu güne benzer ihtimalli (${dilimAdi(sd)} dilimi) ${sd.gun} günde sınır ${yuzdeYaz(sd.oran)} oranında aşıldı (${sd.asim} gün).`
    : `Seçili kararın yarın için aşım ihtimali ${yuzdeYaz(p)}; geri testte bu dilimde (${dilimAdi(sd)}) ölçümü olan gün yok.`;
  return {
    id: 'guvenilirlik',
    baslik: 'Güvenilirlik: söylenen ihtimal ile gerçekleşen aşım',
    alt: `${not}${cumle} Erzincan ana istasyon · ertesi gün · geri testin tamamı, ölçümü olan ${toplam} gün · içi boş nokta: ${AZ_GUN} günden az · ${GERI_TEST_TANIMI}`,
    svg: svgAc(W, 284, 'Tahmin edilen ihtimal ile gerçekleşen aşım oranı', govde),
  };
}

/* ---------- 3. Model ve basit yöntemler: mevsim penceresinde ortalama mutlak hata ---------- */
function hataGrafigi({ satirlar, secili, not }) {
  const m = mevsimHatasi(satirlar, secili.hedef_tarihi);
  if (!m.gun) return bosGrafik('hata', 'Model ve basit yöntemler', `${not}Bu mevsim penceresinde karşılaştırılacak gün yok.`);
  const L = 132, R = 410, T = 14, SATIR = 38, B = T + SATIR * m.yontemler.length;
  const { ust, degerler } = cizgiler(Math.max(...m.yontemler.map((y) => y.hata)), 4);
  const x = olcek(0, ust, L, R);
  const govde = [
    degerler.map((v) => `${cizgi(x(v), T, x(v), B, 'kg-izgara')}${metin(x(v), B + 14, sayiYaz(v), 'kg-eksen', 'middle')}`).join(''),
    m.yontemler.map((y, i) => {
      const yy = T + i * SATIR + 10;
      return `${metin(L - 8, yy + 13, y.ad, y.model ? 'kg-yazi-guclu' : 'kg-yazi', 'end')}${kutu(L, yy, x(y.hata) - L, 20, y.model ? 'kg-cubuk-model' : 'kg-cubuk', `${y.ad}: ortalama mutlak hata ${sayiYaz(y.hata, 1)} µg/m³ (${m.gun} gün)`, 3)}${metin(x(y.hata) + 6, yy + 14, `${sayiYaz(y.hata, 1)} µg/m³`, y.model ? 'kg-yazi-guclu' : 'kg-yazi')}`;
    }).join(''),
    metin((L + R) / 2, B + 32, `ortalama mutlak hata (µg/m³) · küçük daha iyi · ${m.gun} gün`, 'kg-eksen', 'middle'),
  ].join('');
  const model = m.yontemler[0], basitler = m.yontemler.slice(1);
  const enIyi = basitler.reduce((a, y) => (y.hata < a.hata ? y : a));
  const fark = 1 - model.hata / enIyi.hata;
  const cumle = fark >= 0
    ? `Model, bu pencerede en iyi basit yönteme (${enIyi.cumle}) göre ${yuzdeYaz(fark)} daha az yanıldı.`
    : `Bu pencerede en iyi basit yöntem (${enIyi.cumle}) modele göre ${yuzdeYaz(-fark)} daha az yanıldı.`;
  return {
    id: 'hata',
    baslik: 'Model ve basit yöntemler: aynı mevsimde ortalama hata',
    alt: `${not}${cumle} Hedef gün ${tarihOrta(secili.hedef_tarihi)}; yılın gününe göre ±${PENCERE_GUN} gün penceresi, ${m.yillar.join(' ve ')} · ${m.gun} gün · Erzincan ana istasyon, ertesi gün · ${GERI_TEST_TANIMI}`,
    svg: svgAc(W, B + 42, 'Model ve basit yöntemlerin ortalama mutlak hatası', govde),
  };
}

/* ---------- 4. Gün içi: saatlik ortalama profil ---------- */
function gunIciGrafigi({ gunIci, secili, esik, not }) {
  const o = gunIciOzet(gunIci);
  if (!o.saatler.length) return bosGrafik('gun-ici', 'Gün içi', `${not}Gün içi verisi yok.`);
  const L = 38, R = 470, T = 34, B = 214, bw = (R - L) / 24;
  const { ust, degerler } = cizgiler(Math.max(esik, o.enCok.pm10_ort) * 1.04, 5);
  const y = olcek(0, ust, B, T);
  const temizMi = (h) => o.temiz && h >= o.temiz.bas && h < o.temiz.bit;
  const govde = [
    yIzgara(degerler, y, L, R),
    o.saatler.map((s) => kutu(L + s.saat * bw + 1.5, y(s.pm10_ort), bw - 3, B - y(s.pm10_ort), temizMi(s.saat) ? 'kg-saat temiz' : 'kg-saat',
      `${saatYaz(s.saat)}: ortalama ${sayiYaz(s.pm10_ort, 1)} µg/m³ (${s.olcum_sayisi ?? '–'} ölçüm)`, 2)).join(''),
    [0, 3, 6, 9, 12, 15, 18, 21].map((h) => metin(L + (h + 0.5) * bw, B + 14, String(h).padStart(2, '0'), 'kg-eksen', 'middle')).join(''),
    cizgi(L, y(esik), R, y(esik), 'kg-sinir'), metin(R, y(esik) - 4, `günlük sınır ${sayiYaz(esik)} (yalnızca referans)`, 'kg-sinir-yazi', 'end'),
    metin(L + (o.enCok.saat + 0.5) * bw, y(o.enCok.pm10_ort) - 5, sayiYaz(o.enCok.pm10_ort), 'kg-yazi-guclu', 'middle'),
    metin(L + (o.enAz.saat + 0.5) * bw, y(o.enAz.pm10_ort) - 5, sayiYaz(o.enAz.pm10_ort), 'kg-yazi', 'middle'),
    aciklama([
      { isaret: (a, b) => kutu(a, b - 5, 14, 10, 'kg-saat', '', 2), yazi: 'Saat ortalaması' },
      { isaret: (a, b) => kutu(a, b - 5, 14, 10, 'kg-saat temiz', '', 2), yazi: 'Mesaide en temiz 3 saat' },
    ], L - 30, 12),
    metin((L + R) / 2, B + 32, 'saat (yerel)', 'kg-eksen', 'middle'),
  ].join('');
  const ay = Number(secili.hedef_tarihi.slice(5, 7));
  const mevsimde = (gunIci.aylar ?? []).includes(ay);
  const mevsim = gunIci.mevsim ?? 'mevsim';
  const giris = mevsimde
    ? `Seçili gün (${tarihOrta(secili.hedef_tarihi)}) ${mevsim} dönemine düşüyor; profil bu mevsimin ortalaması.`
    : `Seçili gün (${tarihOrta(secili.hedef_tarihi)}) bu dönemin dışında; veride yalnızca ${mevsim} profili var, karşılaştırma için gösteriliyor.`;
  const temiz = o.temiz ? ` Mesai içinde en temiz 3 saat ${saatYaz(o.temiz.bas)}–${saatYaz(o.temiz.bit)} (ortalama ${sayiYaz(o.temiz.ort)});` : '';
  return {
    id: 'gun-ici',
    baslik: `Gün içi: ${mevsim} saatlik ortalama PM10`,
    alt: `${not}${giris}${temiz} en kirli saat ${saatYaz(o.enCok.saat)} (${sayiYaz(o.enCok.pm10_ort)}), en temiz saat ${saatYaz(o.enAz.saat)} (${sayiYaz(o.enAz.pm10_ort)}). Erzincan ana istasyon · saatlik resmî ölçüm, ${gunIci.donem?.baslangic?.slice(0, 4)}–${gunIci.donem?.bitis?.slice(0, 4)} · ${sayiYaz(o.olcum)} ölçüm · o güne özel saatlik tahmin değildir`,
    svg: svgAc(W, 256, 'Gün içi saatlik ortalama PM10', govde),
  };
}

/* ---------- 5. İş planlama benzetimi + seçili kararın üç günü ---------- */
function ucGunHucreleri(k, esik, T) {
  const hw = 140, bosluk = 12, L = (W - k.ufuklar.length * hw - (k.ufuklar.length - 1) * bosluk) / 2;
  return k.ufuklar.map((s, i) => {
    const xx = L + i * (hw + bosluk), model = s === k.modelTemiz, gercek = s === k.gercekTemiz;
    const olcum = s.gercek_pm10 == null ? 'ölçüm yok' : `ölçülen ${sayiYaz(s.gercek_pm10)}${s.gercek_pm10 > esik ? ' · sınır aşıldı' : ''}`;
    return [
      kutu(xx, T, hw, 94, `kg-hucre${model && k.ufuklar.length === 3 ? ' secili' : ''}`, `${tarihUzun(s.hedef_tarihi)}: aşım ihtimali ${yuzdeYaz(s.asim_olasiligi)}, tahmin ${sayiYaz(s.tahmin_pm10)}, ${olcum}`, 6),
      metin(xx + 8, T + 16, `d+${s.ufuk_gun} · ${tarihKisa(s.hedef_tarihi)}`, 'kg-yazi-guclu'),
      metin(xx + 8, T + 31, `aşım ihtimali ${yuzdeYaz(s.asim_olasiligi)}`, 'kg-eksen-guclu'),
      metin(xx + 8, T + 45, `tahmin ${sayiYaz(s.tahmin_pm10)} · ${s.gercek_pm10 == null ? 'ölçüm yok' : `ölçülen ${sayiYaz(s.gercek_pm10)}`}`, 'kg-eksen'),
      [model && k.ufuklar.length === 3 && ['model: en temiz', 'kg-eksen-guclu'], gercek && ['en düşük ölçüm', 'kg-eksen-guclu'], s.gercek_pm10 > esik && ['sınır aşıldı', 'kg-yazi-kirli']]
        .filter(Boolean).map(([y, sinif], j) => metin(xx + 8, T + 60 + j * 12.5, y, sinif)).join(''),
    ].join('');
  }).join('');
}
function isPlanlamaGrafigi({ ucGun, geriTest, secili, esik, not }) {
  const k = ucGun?.istasyonlar?.Erzincan;
  if (!k) return bosGrafik('is-planlama', 'İş planlama', `${not}İş planlama benzetimi verisi yok.`);
  const satirlar = [
    { ad: 'Sabit takvim', d: k.sabit_takvim },
    { ad: 'Fark 10 puanı aşarsa taşı', d: k.fark_10_ustu_tasi, model: true },
    { ad: 'Üç günün en temizine taşı', d: k.en_temiz_gun, model: true },
    { ad: 'Geleceği bilseydik', d: { kirli_gune_denk_gelen_is: k.ust_sinir_gelecegi_bilsek }, sinir: true },
  ];
  const L = 160, R = 400, T = 10, SATIR = 30, B = T + SATIR * satirlar.length;
  const x = olcek(0, cizgiler(k.sabit_takvim.kirli_gune_denk_gelen_is, 4).ust, L, R);
  const ug = ucGunKarari(geriTest, secili.karar_tarihi);
  const govde = [
    satirlar.map((s, i) => {
      const yy = T + i * SATIR + 6, n = s.d.kirli_gune_denk_gelen_is;
      const ek = s.d.azalma_yuzde != null ? ` (%${sayiYaz(s.d.azalma_yuzde)} az)` : '';
      return `${metin(L - 8, yy + 12, s.ad, s.model ? 'kg-yazi-guclu' : 'kg-yazi', 'end')}${kutu(L, yy, x(n) - L, 17, s.model ? 'kg-cubuk-model' : 'kg-cubuk', `${s.ad}: ${n} iş kirli güne denk geldi${s.d.tasinan_is != null ? `, ${s.d.tasinan_is} iş taşındı` : ''}`, 3)}${metin(x(n) + 6, yy + 12, `${n} iş${ek}`, s.model ? 'kg-yazi-guclu' : 'kg-yazi')}`;
    }).join(''),
    metin(W / 2, B + 14, `kirli güne denk gelen iş · ${k.karar_gunu} karar günü`, 'kg-eksen', 'middle'),
    ug ? metin(W / 2, B + 42, `Seçili karar, ${tarihOrta(secili.karar_tarihi)} 16:00: ${ug.ufuklar.length === 3 ? 'üç günün hangisi en temiz?' : 'geri testteki kayıtlar'}`, 'kg-yazi-guclu', 'middle') + ucGunHucreleri(ug, esik, B + 52) : '',
  ].join('');
  const cumle = !ug ? 'Seçili karar için üç günlük kayıt eksik.'
    : ug.ufuklar.length < 3 ? `Seçili karar için geri testte yalnızca ${ug.ufuklar.map((s) => `d+${s.ufuk_gun}`).join(', ')} kaydı var; üç gün karşılaştırılamıyor.`
    : `Seçili kararda model en temiz günü d+${ug.modelTemiz.ufuk_gun} (${tarihKisa(ug.modelTemiz.hedef_tarihi)}) gördü; ${ug.gercekTemiz ? `ölçümde en düşük gün d+${ug.gercekTemiz.ufuk_gun} oldu${ug.gercekTemiz === ug.modelTemiz ? ' (aynı gün)' : ''}.` : 'üç günün ölçümü tam değil.'}`;
  return {
    id: 'is-planlama',
    baslik: 'İşi üç günün en temizine koymak: kirli güne denk gelen iş',
    alt: `${not}${cumle} Üstteki toplamlar seçili güne bağlı değildir: ${ucGun.varsayim ?? 'benzetim'} Erzincan ana istasyon · ${ucGun.donem ? `${tarihUzun(ucGun.donem.baslangic)} – ${tarihUzun(ucGun.donem.bitis)}` : ''} · ${GERI_TEST_TANIMI}`,
    svg: svgAc(W, ug ? B + 152 : B + 24, 'İş planlama benzetimi', govde),
  };
}

const CIZICILER = [cevreGrafigi, guvenilirlikGrafigi, hataGrafigi, gunIciGrafigi, isPlanlamaGrafigi];

export function kanitGrafikleri({ geriTest, gunIci, ucGun, tarih, esik }) {
  const satirlar = anaSatirlar(geriTest, 1);
  const k = enYakinKarar(satirlar, tarih);
  if (!k) return [];
  const sinir = esik ?? geriTest.esik_pm10_ugm3 ?? 50;
  const not = k.tam ? '' : `Seçilen ${tarihUzun(tarih)} geri testte yok; en yakın karar günü ${tarihUzun(k.satir.karar_tarihi)} kullanıldı. `;
  const baglam = { satirlar, secili: k.satir, esik: sinir, not, geriTest, gunIci, ucGun };
  return CIZICILER.map((ciz) => ciz(baglam));
}

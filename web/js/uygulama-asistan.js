/* OVA Asistan – istemci ve şablon yedekleri. Tek arayüz: window.ovaAsistan
 *   .gerekce(is, gunler, {sablon, soru}) -> Promise<{metin, kaynak:'llm'|'sablon'}>
 *   .sor(soru, is) -> Promise<{metin|null, kaynak}>
 * Servis: POST ASISTAN_ADRESI gövde {is, gunler, ozet, soru} -> {metin} | {yedek:true}; GET /saglik -> {hazir}.
 * Servis yoksa, hazır değilse, 65 sn içinde yanıt vermezse ya da yedek derse şablon metne düşülür.
 * Şablon metindeki her sayı veri dosyalarından hesaplanır.
 */
import { yuzde, puan, saatAraligi, saatYaz, tarihUzun, yonelme, sayi, KIS_KACINILACAK_SAATLER } from './uygulama-veri.js';

export const ASISTAN_KOK = 'http://localhost:8767';
export const ASISTAN_ADRESI = `${ASISTAN_KOK}/asistan`;
const ZAMAN_ASIMI_MS = 65000;   // servis yüksek düşünme düzeyinde 25–35 sn sürebiliyor
const SAGLIK_ZAMAN_ASIMI_MS = 3000;
const SAGLIK_TEKRAR_MS = 20000;
const SORU_EN_COK = 300;

const sabahAraligi = `${saatYaz(KIS_KACINILACAK_SAATLER[0])}–${saatYaz(KIS_KACINILACAK_SAATLER.at(-1))}`;

/* İş için üç satırlık gerekçe: (a) tahmin, (b) işin türü, (c) öneri ve kazanç */
export function isGerekcesi(is, d) {
  const g = d.planli, esik = Math.round(d.esik);
  const a = `${g.ad} ${tarihUzun(g.hedef_tarihi)} için ana istasyon tahmini ${sayi(g.tahmin_pm10)} µg/m³ ` +
    (g.deneme ? '(deneme modu: elle girilen değer, model tahmini değil); günlük' : `(aralık ${sayi(g.alt_sinir)}–${sayi(g.ust_sinir)}); günlük`) + `  sınırı (${esik}) aşma ihtimali ${yuzde(g.asim_olasiligi)}` +
    (g.kirli ? ', alarm eşiğinin üstünde.' : '.') +
    (d.saatSorunu ? ` Planlanan ${saatAraligi(is.saat, is.sure)} kışın en kirli sabah saatlerine denk geliyor (kış ortalaması ${sayi(d.planliSaatOrt)} µg/m³).` : '');
  const b = is.toz ? `${is.tur} toz kaldıran bir iştir: ${is.neden}.` : `${is.tur}: ${is.neden}.`;
  let c;
  if (d.durum === 'ertele') {
    c = `Önümüzdeki üç günde belirgin biçimde daha temiz bir gün yok (en iyisi ${d.gunO.iyi.ad} ${yuzde(d.gunO.iyi.asim_olasiligi)}); işi ertelemek önerilir.`;
  } else if (d.gunO.tasi) {
    c = `Öneri: ${yonelme(d.gunO.iyi.ad)} al${d.saatO ? `, ${saatYaz(d.saatO.saat)}'dan itibaren` : ''}. ` +
      `${d.gunO.iyi.ad} ihtimali ${yuzde(d.gunO.iyi.asim_olasiligi)}, fark ${puan(d.gunO.fark)} puan.`;
  } else if (d.saatO) {
    c = `Öneri: gün aynı kalsın, saat ${saatAraligi(d.saatO.saat, is.sure)} olsun ` +
      `(kış ortalaması ${sayi(d.planliSaatOrt)} yerine ${sayi(d.saatO.ort)} µg/m³).`;
  } else {
    c = d.gunO.iyi.i === is.gun
      ? `Uygun: üç günün en temizi zaten bu gün${d.saatSorunu ? '' : ` ve saat ${sabahAraligi} dışında`}.`
      : `Uygun: en temiz gün ${d.gunO.iyi.ad} (${yuzde(d.gunO.iyi.asim_olasiligi)}) ama fark yalnızca ${puan(d.gunO.fark)} puan; taşıma eşiği ${puan(0.1)} puan.`;
  }
  return [a, b, c];
}

/* Özet sekmesi brifingi (is = null) */
/* Saatle bulunma hâli eki: "09:00'da", "14:00'te" (son okunan sözcüğe göre) */
const SAAT_EKI = ['da', 'de', 'de', 'te', 'te', 'te', 'da', 'de', 'de', 'da'];
export const saatteYaz = (h) => `${saatYaz(h)}'${h === 10 ? 'da' : h === 20 ? 'de' : SAAT_EKI[h % 10]}`;

/* Kartın en üstündeki tek cümle + kanıt rozetleri */
export function nedenBilgisi(is, d) {
  const g = d.planli;
  const yakin = is.yakinlar[0];
  const yakinRozet = yakin ? `${sayi(yakin.mesafe)} m'de ${yakin.tur}` : null;
  if (d.durum === 'uygun') {
    return {
      uygun: true,
      cumle: `Uygun: ${g.ad} aşım ihtimali ${yuzde(g.asim_olasiligi)}, ${saatAraligi(is.saat, is.sure)} kirli sabah diliminin dışında.`,
      rozetler: [`${yuzde(g.asim_olasiligi)} aşım`, `kış ort. ${sayi(d.planliSaatOrt)} µg/m³`, yakinRozet].filter(Boolean),
    };
  }
  const nedenler = [];
  if (g.kirli || d.gunO.tasi) nedenler.push(`sınırı aşma ihtimali ${yuzde(g.asim_olasiligi)}`);
  if (d.saatSorunu) nedenler.push('en kirli saat dilimi');
  return {
    uygun: false,
    cumle: `${g.ad} ${saatteYaz(is.saat)} yapılmamalı: ${nedenler.join(' ve ')}.`,
    rozetler: [
      (g.kirli || d.gunO.tasi) ? `${yuzde(g.asim_olasiligi)} aşım` : null,
      d.saatSorunu ? `${sabahAraligi} kirli dilim` : null,
      is.toz ? 'toz kaldırır' : null,
      yakinRozet,
    ].filter(Boolean),
  };
}

/* Özet brifingi: en çok iki cümle (is = null) */
export function brifingMetni(gunListesi, isler, degerler) {
  const kirli = gunListesi.find((g) => g.kirli);
  const temiz = gunListesi.reduce((x, g) => (g.asim_olasiligi < x.asim_olasiligi ? g : x));
  const tasinacak = isler.filter((is, i) => degerler[i].gunO.tasi && is.karar !== 'tasindi').length;
  const sabah = isler.filter((is, i) => degerler[i].saatSorunu && !degerler[i].gunO.tasi).length;
  const bir = kirli
    ? `${kirli.ad} alarm günü (aşım ihtimali ${yuzde(kirli.asim_olasiligi)})${tasinacak ? `; ${tasinacak} örnek iş ${yonelme(temiz.ad)} (${yuzde(temiz.asim_olasiligi)}) alınmalı.` : '.'}`
    : `Üç günde alarm yok; en temiz gün ${temiz.ad} (${yuzde(temiz.asim_olasiligi)}).`;
  const ikinci = sabah ? ` ${sabah} iş kışın en kirli ${sabahAraligi} saatlerine denk geliyor; öğleden sonraya alın.` : '';
  return bir + ikinci;
}

/* Kısa brifing isteği için özet (servise giden sade sayılar) */
export function brifingOzeti(v) {
  return {
    is_sayisi: v.isler.length,
    kirli_gune_denk_gelen: v.isler.filter((is) => v.gunler[is.gun].kirli).length,
    tasinmasi_onerilen: v.isler.map((is, i) => ({ is, d: v.degerler[i] })).filter((x) => x.d.durum !== 'uygun' && x.is.karar !== 'tasindi')
      .map((x) => `${x.is.tur} · ${x.is.cadde}: ${v.gunler[x.is.gun].ad} ${saatYaz(x.is.saat)} → ${v.gunler[x.d.yeniGun].ad} ${saatYaz(x.d.yeniSaat)}`),
  };
}

async function zamanliFetch(url, secenek, ms) {
  const kesici = new AbortController();
  const z = setTimeout(() => kesici.abort(), ms);
  try { return await fetch(url, { ...secenek, signal: kesici.signal }); } finally { clearTimeout(z); }
}

/* Servise gönderilen sade bağlam: yalnızca ekrandaki veriden (geometri ve Three.js nesneleri gönderilmez) */
export const isOzeti = (is, d, gunler) => is && ({
  no: is.no, tur: is.tur, cadde: is.cadde, ornek_is: true, planli_gun: gunler ? gunler[is.gun].ad : is.gun, saat: saatAraligi(is.saat, is.sure),
  toz_kaldirir: is.toz, durum: d?.durum, kisa_gerekce: d?.kisa,
  oneri: d && d.durum !== 'uygun' && gunler ? `${gunler[d.yeniGun].ad} ${saatYaz(d.yeniSaat)}` : null,
  yakin_hassas_yerler: is.yakinlar.map((h) => ({ ad: h.ad, tur: h.tur, mesafe_m: Math.round(h.mesafe) })),
});
const iki = (x) => Math.round(x * 100) / 100;   // olasılıklar servise 2 haneyle gider
export const gunOzeti = (gunler) => gunler.map((g) => ({
  gun: g.ad, tarih: g.hedef_tarihi, tahmin_pm10: Math.round(g.tahmin_pm10), alt_sinir: g.alt_sinir == null ? null : Math.round(g.alt_sinir), ust_sinir: g.ust_sinir == null ? null : Math.round(g.ust_sinir),
  asim_olasiligi: iki(g.asim_olasiligi), alarm: g.kirli, risk: g.risk_seviyesi,
}));

export function baglamOlustur(v) {
  const istasyonlar = v.tahmin.istasyonlar.map((ist) => ({
    istasyon: ist.istasyon_adi, rol: ist.rol,
    gunler: (v.deneme && ist.rol === 'ana' ? v.gunler : ist.ufuklar.slice(0, 3)).map((u) => ({ tarih: u.hedef_tarihi, tahmin_pm10: Math.round(u.tahmin_pm10), asim_olasiligi: iki(u.asim_olasiligi), risk: u.risk_seviyesi, alarm: u.alarm_verildi })),
  }));
  const prof = [...v.gunIci.saatler].sort((a, b) => b.pm10_ort - a.pm10_ort);
  const k = v.ucGun.istasyonlar.Erzincan;
  const bugun = v.guncel.istasyonlar.find((i) => i.rol === 'ana').olcum_zamani.slice(0, 10);
  const yarin = new Date(Date.parse(`${bugun}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
  return {
    ...(v.deneme ? { deneme_modu: true, deneme_notu: 'ana istasyonun üç günlük değerleri kullanıcı tarafından elle girildi; model tahmini değildir' } : {}),
    bugun_tarihi: bugun, yarin_tarihi: yarin,
    gun_adlari: Object.fromEntries(v.gunler.map((g) => [g.hedef_tarihi, g.ad])),
    esik_pm10: Math.round(v.esik), alarm_esigi_olasilik: iki(v.alarmEsigi), tasima_esigi_puan: puan(v.tasimaEsigi),
    karar_zamani: v.tahmin.karar_zamani, istasyonlar,
    isler: v.isler.map((is, i) => isOzeti(is, v.degerler[i], v.gunler)),
    gun_ici_kis_profili: {
      aciklama: 'ana istasyon, saat başına kış (Kasım–Mart) ortalaması, resmî ölçüm 2023–2026; o güne özel tahmin değil',
      en_kirli_saatler: prof.slice(0, 4).map((s) => ({ saat: saatYaz(s.saat), pm10: Math.round(s.pm10_ort) })),
      en_temiz_saatler: prof.slice(-4).reverse().map((s) => ({ saat: saatYaz(s.saat), pm10: Math.round(s.pm10_ort) })),
      kacinilacak_saatler: sabahAraligi,
    },
    geri_test: {
      donem: `${v.ucGun.donem.baslangic}–${v.ucGun.donem.bitis}`, karar_gunu: k.karar_gunu,
      kirli_gune_denk_gelen_is_sabit_takvim: k.sabit_takvim.kirli_gune_denk_gelen_is,
      kirli_gune_denk_gelen_is_ova: k.en_temiz_gun.kirli_gune_denk_gelen_is, azalma_yuzde: Math.round(k.en_temiz_gun.azalma_yuzde),
      not: 'benzetim: her karar gününde bir iş varsayıldı',
    },
  };
}

export function asistanKur(baglamVer) {
  const durum = { servisVar: false, sonSaglik: 0 };
  async function hazirMi() {
    if (durum.servisVar && performance.now() - durum.sonSaglik < SAGLIK_TEKRAR_MS) return true;
    if (!durum.servisVar && durum.sonSaglik && performance.now() - durum.sonSaglik < SAGLIK_TEKRAR_MS) return false;
    durum.sonSaglik = performance.now();
    try {
      const r = await zamanliFetch(`${ASISTAN_KOK}/saglik`, {}, SAGLIK_ZAMAN_ASIMI_MS);
      durum.servisVar = r.ok && Boolean((await r.json()).hazir);
    } catch { durum.servisVar = false; }
    return durum.servisVar;
  }
  async function servisSor(is, soru, ek = {}) {
    if (!(await hazirMi())) return null;
    try {
      const { gunler, ...ozet } = baglamVer();
      const govde = { is, gunler, ozet, ...(ozet.deneme_modu ? { deneme_modu: true } : {}), ...ek, soru: String(soru || '').slice(0, SORU_EN_COK) };
      const r = await zamanliFetch(ASISTAN_ADRESI, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde) }, ZAMAN_ASIMI_MS);
      if (!r.ok) return null;
      const c = await r.json();
      return c && !c.yedek && typeof c.metin === 'string' && c.metin.trim() ? c.metin.trim() : null;
    } catch {
      return null;   // zaman aşımı / ağ hatası: şablona düşülür
    }
  }
  const asistan = {
    durum, hazirMi,
    async gerekce(is, _gunler, { sablon, soru } = {}) {
      const metin = await servisSor(is, soru || (is ? 'Bu işin gerekçesini iki üç cümleyle açıkla.' : 'Bugünün planını üç cümleyle özetle.'));
      return metin ? { metin, kaynak: 'llm' } : { metin: sablon ?? null, kaynak: 'sablon' };
    },
    async brifing(gunler, ozet, sablon) {
      const metin = await servisSor(null, 'Bugünün planını özetle.', { uzunluk: 'kisa', gunler, ozet });
      return metin ? { metin, kaynak: 'llm' } : { metin: sablon, kaynak: 'sablon' };
    },
    async sor(soru, is = null) {
      const metin = await servisSor(is, soru);
      return { metin, kaynak: metin ? 'llm' : 'cevrimdisi' };
    },
  };
  window.ovaAsistan = asistan;
  return asistan;
}

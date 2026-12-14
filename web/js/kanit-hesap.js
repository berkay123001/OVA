/* OVA – Kanıt grafiklerinin hesapları (geri test özetleri). Saf: DOM yok, Node'da da çalışır.
 * Yalnızca '16:00_karar' protokolü kullanılır: her gün 16:00'da yalnızca o ana kadarki veriyle verilen karar. */
import { gunNo, gunEkle, mevsimFarki } from './kanit-svg.js';

export const PROTOKOL = '16:00_karar';
export const PENCERE_GUN = 45;
export const DILIM_SAYISI = 10;
const IS_SAAT = 3, MESAI_BAS = 8, MESAI_BIT = 18;

const bellek = new WeakMap();
/* Ana istasyon, ufuk 1..3 satırları, karar tarihine göre sıralı; aynı geri test nesnesi için bir kez süzülür */
export function anaSatirlar(geriTest, ufuk = 1) {
  if (!bellek.has(geriTest)) bellek.set(geriTest, new Map());
  const b = bellek.get(geriTest);
  if (!b.has(ufuk)) {
    b.set(ufuk, (geriTest?.satirlar ?? [])
      .filter((s) => s.protokol === PROTOKOL && s.rol === 'ana' && s.ufuk_gun === ufuk)
      .sort((a, c) => (a.karar_tarihi < c.karar_tarihi ? -1 : 1)));
  }
  return b.get(ufuk);
}

/* İstenen tarih geri testte yoksa en yakın karar günü (eşitlikte öncesi) */
export function enYakinKarar(satirlar, tarih) {
  if (!satirlar.length) return null;
  const hedef = gunNo(tarih);
  const en = satirlar.reduce((a, s) => (Math.abs(gunNo(s.karar_tarihi) - hedef) < Math.abs(gunNo(a.karar_tarihi) - hedef) ? s : a));
  return { satir: en, tam: en.karar_tarihi === tarih, istenen: tarih };
}

const olculmus = (s) => s.gercek_pm10 != null && s.tahmin_pm10 != null;

/* ---------- Seçili günün çevresi ---------- */
export function cevre(satirlar, tarih, esik, pencere = PENCERE_GUN) {
  const bas = gunEkle(tarih, -pencere), bit = gunEkle(tarih, pencere);
  const gunler = satirlar.filter((s) => s.karar_tarihi >= bas && s.karar_tarihi <= bit);
  const olcum = gunler.filter(olculmus);
  const alarm = gunler.filter((s) => s.alarm_verildi);
  return {
    gunler, bas, bit,
    olculen: olcum.length,
    asim: olcum.filter((s) => s.gercek_pm10 > esik).length,
    alarm: alarm.length,
    alarmIsabet: alarm.filter((s) => s.gercek_pm10 != null && s.gercek_pm10 > esik).length,
    aralikta: olcum.filter((s) => s.alt_sinir != null && s.gercek_pm10 >= s.alt_sinir && s.gercek_pm10 <= s.ust_sinir).length,
  };
}

/* ---------- Güvenilirlik: ihtimal dilimleri ---------- */
export const dilimNo = (p, n = DILIM_SAYISI) => Math.min(n - 1, Math.max(0, Math.floor(p * n)));
export function guvenilirlik(satirlar, esik, n = DILIM_SAYISI) {
  const bos = Array.from({ length: n }, (_, i) => ({ i, alt: i / n, ust: (i + 1) / n, gun: 0, asim: 0, ihtimalTop: 0 }));
  const dilimler = satirlar.filter((s) => s.gercek_pm10 != null && s.asim_olasiligi != null).reduce((acc, s) => {
    const i = dilimNo(s.asim_olasiligi, n);
    return acc.map((d) => (d.i !== i ? d : { ...d, gun: d.gun + 1, asim: d.asim + (s.gercek_pm10 > esik ? 1 : 0), ihtimalTop: d.ihtimalTop + s.asim_olasiligi }));
  }, bos);
  return dilimler.map((d) => ({ ...d, ortIhtimal: d.gun ? d.ihtimalTop / d.gun : null, oran: d.gun ? d.asim / d.gun : null }));
}

/* ---------- Model ve basit yöntemler: mevsim penceresinde ortalama mutlak hata ---------- */
export const YONTEMLER = [
  { alan: 'tahmin_pm10', ad: 'Model', cumle: 'model', model: true },
  { alan: 'kiyas_son24s_1600', ad: 'Son 24 saat (16:00)', cumle: "16:00'a kadarki son 24 saatin ortalaması" },
  { alan: 'kiyas_dun', ad: 'Dünün ortalaması', cumle: 'dünün ortalaması' },
  { alan: 'kiyas_son7g', ad: 'Son 7 gün ortalaması', cumle: 'son 7 günün ortalaması' },
];
export function mevsimHatasi(satirlar, hedefTarih, pencere = PENCERE_GUN) {
  const gunler = satirlar.filter((s) => s.gercek_pm10 != null && mevsimFarki(s.hedef_tarihi, hedefTarih) <= pencere
    && YONTEMLER.every((y) => s[y.alan] != null));
  const yillar = [...new Set(gunler.map((s) => s.hedef_tarihi.slice(0, 4)))].sort();
  const yontemler = YONTEMLER.map((y) => ({
    ...y, hata: gunler.length ? gunler.reduce((t, s) => t + Math.abs(s[y.alan] - s.gercek_pm10), 0) / gunler.length : null,
  }));
  return { gun: gunler.length, yillar, yontemler };
}

/* ---------- Gün içi: mesai içinde en temiz ve en kirli saatler ---------- */
export function gunIciOzet(gunIci) {
  const saatler = (gunIci?.saatler ?? []).filter((s) => s.pm10_ort != null);
  const deger = new Map(saatler.map((s) => [s.saat, s.pm10_ort]));
  let temiz = null;
  for (let b = MESAI_BAS; b + IS_SAAT <= MESAI_BIT; b++) {
    const d = Array.from({ length: IS_SAAT }, (_, i) => deger.get(b + i));
    if (d.some((x) => x == null)) continue;
    const ort = d.reduce((a, x) => a + x, 0) / IS_SAAT;
    if (!temiz || ort < temiz.ort) temiz = { bas: b, bit: b + IS_SAAT, ort };
  }
  const enCok = saatler.reduce((a, s) => (!a || s.pm10_ort > a.pm10_ort ? s : a), null);
  const enAz = saatler.reduce((a, s) => (!a || s.pm10_ort < a.pm10_ort ? s : a), null);
  const olcum = saatler.reduce((t, s) => t + (s.olcum_sayisi ?? 0), 0);
  return { saatler, temiz, enCok, enAz, olcum };
}

/* ---------- Seçili kararın üç günü: model hangi günü en temiz gördü, ölçüm ne dedi ---------- */
export function ucGunKarari(geriTest, kararTarihi) {
  const ufuklar = [1, 2, 3].map((u) => anaSatirlar(geriTest, u).find((s) => s.karar_tarihi === kararTarihi)).filter(Boolean);
  if (!ufuklar.length) return null;
  const modelTemiz = ufuklar.reduce((a, s) => (s.asim_olasiligi < a.asim_olasiligi
    || (s.asim_olasiligi === a.asim_olasiligi && s.tahmin_pm10 < a.tahmin_pm10) ? s : a));
  const olculen = ufuklar.filter((s) => s.gercek_pm10 != null);
  const gercekTemiz = olculen.length === 3 && ufuklar.length === 3 ? olculen.reduce((a, s) => (s.gercek_pm10 < a.gercek_pm10 ? s : a)) : null;
  return { ufuklar, modelTemiz, gercekTemiz };
}

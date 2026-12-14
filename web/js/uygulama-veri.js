/* OVA uygulaması – veri yükleme, biçimlendirme ve karar kuralları (DOM ve Three.js'ten bağımsız).
 * GERÇEK: tahmin.json, guncel.json, uc_gun.json, gun_ici.json, olaylar.json, adli_yollar.json (OSM), hassas_yerler.json (OSM).
 * ÖRNEK: iş listesi (türü, günü, saati örnektir; yeri gerçek, adı olan bir caddedir).
 */

export const TASIMA_ESIGI = 0.10;            // aşım ihtimali farkı bundan küçükse taşıma önerilmez (geri testteki kural)
export const KIS_KACINILACAK_SAATLER = [9, 10, 11, 12];  // kışın 09:00–12:59 açık hava işi için uygun değil
export const OGLEDEN_SONRA_BAS = 13;         // önerilen saat bu saatten başlayarak aranır
export const MESAI_BITIS = 18;               // iş en geç bu saatte bitmeli
export const ETKI_YARICAPI_M = 250;          // iş şeridinin çevresindeki etki alanı (temsili)
export const IS_SERIDI_M = 380;              // haritada vurgulanan yol parçasının uzunluğu
export const MERKEZ = { dogu: 350, kuzey: 700 };  // örnek işlerin aranacağı şehir merkezi (m, köken = ana istasyon)
export const MERKEZ_YARICAP_M = 2000;
export const ISLER_ARASI_MIN_M = 550;
export const ORNEK_IS_SAYISI = 6;

/* Örnek iş şablonları: tür, planlı gün (0 = d+1), başlangıç saati, süre (saat), toz kaldırıp kaldırmadığı */
const IS_SABLONLARI = [
  { tur: 'Asfalt kazıma', gun: 0, saat: 10, sure: 3, toz: true, neden: 'asfalt kazıma havaya ince toz kaldırır' },
  { tur: 'Altyapı kazısı', gun: 1, saat: 9, sure: 4, toz: true, neden: 'kazı ve toprak dökümü toz kaldırır' },
  { tur: 'Yol süpürme', gun: 1, saat: 14, sure: 3, toz: true, neden: 'kuru süpürme yerdeki tozu yeniden havalandırır' },
  { tur: 'Hafriyat taşıma', gun: 2, saat: 14, sure: 3, toz: true, neden: 'kamyon yükleme ve taşıma toz kaldırır' },
  { tur: 'Kaldırım yenileme', gun: 0, saat: 15, sure: 2, toz: true, neden: 'taş kesme ve kum serme toz kaldırır' },
  { tur: 'Açık hava etkinliği', gun: 2, saat: 11, sure: 2, toz: false, neden: 'toz kaldırmaz ama katılımcılar kirli havaya maruz kalır' },
];

export const json = (yol) => fetch(yol).then((r) => {
  if (!r.ok) throw new Error(`${yol} okunamadı (HTTP ${r.status})`);
  return r.json();
});

export async function veriYukle() {
  const [tahmin, guncel, ucGun, gunIci, adliYollar, hassas, meta] = await Promise.all([
    json('data/tahmin.json'), json('data/guncel.json'), json('data/uc_gun.json'), json('data/gun_ici.json'),
    json('data/adli_yollar.json'), json('data/hassas_yerler.json'), json('data/maket/meta.json'),
  ]);
  return { tahmin, guncel, ucGun, gunIci, adliYollar, hassas, meta };
}

/* ---------- Biçimlendirme ---------- */
const tarihNesnesi = (t) => new Date(`${t}T12:00:00`);
export const gunAdi = (t) => tarihNesnesi(t).toLocaleDateString('tr-TR', { weekday: 'long' });
export const gunKisa = (t) => tarihNesnesi(t).toLocaleDateString('tr-TR', { weekday: 'short' });
export const tarihUzun = (t) => tarihNesnesi(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
export const tarihKisa = (t) => tarihNesnesi(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
export const yuzde = (p) => `%${Math.round(p * 100)}`;
export const puan = (p) => Math.round(p * 100);
export const saatYaz = (h) => `${String(h).padStart(2, '0')}:00`;
export const sayi = (x) => Math.round(x).toLocaleString('tr-TR');
export const saatAraligi = (bas, sure) => `${saatYaz(bas)}–${saatYaz(bas + sure)}`;
export const zamanYaz = (iso) => `${tarihUzun(iso.slice(0, 10))} ${iso.slice(11, 16)}`;

/* Yönelme hâli: "Çarşamba'ya", "Pazartesi'ye" (ünlü uyumu) */
export function yonelme(ad) {
  const unluler = ad.toLocaleLowerCase('tr-TR').match(/[aıoueiöü]/g) || ['a'];
  const son = unluler[unluler.length - 1];
  const ek = 'aıou'.includes(son) ? 'a' : 'e';
  const sonHarf = ad.slice(-1).toLocaleLowerCase('tr-TR');
  return `${ad}'${'aıoueiöü'.includes(sonHarf) ? 'y' : ''}${ek}`;
}

/* ---------- Gün ve saat kuralları ---------- */
export function gunler(tahmin, istasyonRol = 'ana') {
  const ist = tahmin.istasyonlar.find((i) => i.rol === istasyonRol);
  return ist.ufuklar.slice(0, 3).map((u, i) => ({
    i, ...u, kirli: Boolean(u.alarm_verildi), ad: gunAdi(u.hedef_tarihi), kisa: gunKisa(u.hedef_tarihi),
  }));
}

export function enTemizGun(gunListesi) {
  return gunListesi.reduce((iyi, g) => (g.asim_olasiligi < iyi.asim_olasiligi ? g : iyi), gunListesi[0]);
}

/* Geri testteki kural: en temiz gün planlıdan en az TASIMA_ESIGI kadar iyiyse taşı */
export function gunOnerisi(gunListesi, planli) {
  const iyi = enTemizGun(gunListesi);
  const fark = gunListesi[planli].asim_olasiligi - iyi.asim_olasiligi;
  return { iyi, fark, tasi: iyi.i !== planli && fark >= TASIMA_ESIGI };
}

export const profilDegeri = (gunIci, h) => gunIci.saatler.find((s) => s.saat === h)?.pm10_ort ?? null;
export function pencereOrtalamasi(gunIci, bas, sure) {
  const d = [];
  for (let h = bas; h < bas + sure; h++) { const v = profilDegeri(gunIci, h % 24); if (v != null) d.push(v); }
  return d.length ? d.reduce((a, b) => a + b, 0) / d.length : null;
}
export const kisMi = (gunIci, tarih) => gunIci.aylar.includes(Number(tarih.slice(5, 7)));
export const sabahCakisir = (bas, sure) => KIS_KACINILACAK_SAATLER.some((h) => h >= bas && h < bas + sure);

export function saatOnerisi(gunIci, sure) {
  let enIyi = null;
  for (let h = OGLEDEN_SONRA_BAS; h + sure <= MESAI_BITIS; h++) {
    const ort = pencereOrtalamasi(gunIci, h, sure);
    if (ort != null && (!enIyi || ort < enIyi.ort)) enIyi = { saat: h, ort };
  }
  return enIyi;
}

/* Bir işin tam değerlendirmesi: durum, kısa gerekçe (çip), öneri */
export function isDegerlendir(is, gunListesi, gunIci, esik) {
  const planli = gunListesi[is.gun];
  const gunO = gunOnerisi(gunListesi, is.gun);
  const hedefGun = gunO.tasi ? gunO.iyi : planli;
  const saatSorunu = kisMi(gunIci, hedefGun.hedef_tarihi) && sabahCakisir(is.saat, is.sure);
  const saatO = saatSorunu ? saatOnerisi(gunIci, is.sure) : null;
  const ertele = planli.kirli && !gunO.tasi;
  let durum = 'uygun', kisa = 'Uygun', cip = 'Uygun';
  if (ertele) { durum = 'ertele'; kisa = 'Ertele'; cip = `${yuzde(planli.asim_olasiligi)} aşım · ertele`; }
  else if (gunO.tasi) { durum = 'tasi'; kisa = `${yonelme(gunO.iyi.ad)} al`; cip = `${yuzde(planli.asim_olasiligi)} aşım → ${gunO.iyi.ad}`; }
  else if (saatO) { durum = 'tasi'; kisa = 'Öğleden sonraya al'; cip = `Kirli saat → ${saatYaz(saatO.saat)}`; }
  return {
    durum, kisa, cip, planli, gunO, saatSorunu, saatO, esik,
    kirliGun: planli.kirli,
    yeniGun: gunO.tasi ? gunO.iyi.i : is.gun,
    yeniSaat: saatO ? saatO.saat : is.saat,
    planliSaatOrt: pencereOrtalamasi(gunIci, is.saat, is.sure),
  };
}

/* ---------- Geometri yardımcıları ---------- */
export function cizgiUzunlugu(p) {
  let L = 0;
  for (let i = 0; i < p.length - 2; i += 2) L += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
  return L;
}

/* Çoklu çizgiden [bas, bit] yay uzunluğu aralığını kes */
export function altCizgi(p, bas, bit) {
  const out = [];
  let acc = 0;
  for (let i = 0; i < p.length - 2; i += 2) {
    const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3];
    const s = Math.hypot(bx - ax, by - ay);
    if (s === 0) continue;
    const t0 = (bas - acc) / s, t1 = (bit - acc) / s;
    if (t1 >= 0 && t0 <= 1) {
      const a = Math.max(0, t0), b = Math.min(1, t1);
      if (!out.length) out.push(ax + (bx - ax) * a, ay + (by - ay) * a);
      out.push(ax + (bx - ax) * b, ay + (by - ay) * b);
    }
    acc += s;
  }
  return out;
}

export function noktaCizgiMesafesi(x, y, p) {
  let enAz = Infinity;
  for (let i = 0; i < p.length - 2; i += 2) {
    const ax = p[i], ay = p[i + 1], dx = p[i + 2] - ax, dy = p[i + 3] - ay;
    const L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
    enAz = Math.min(enAz, Math.hypot(x - (ax + dx * t), y - (ay + dy * t)));
  }
  return enAz;
}

const ozet = (n) => (Math.imul(n | 0, 2654435761) >>> 0) % 1000;  // belirlenimli sıralama

/* Örnek işleri gerçek, adı olan caddelere belirlenimli yerleştir */
export function ornekIsler(adliYollar, hassas) {
  const adaylar = [];
  for (const y of adliYollar.yollar) {
    const L = cizgiUzunlugu(y.p);
    if (L < IS_SERIDI_M * 0.8) continue;
    const orta = altCizgi(y.p, L / 2, L / 2 + 1);
    if (orta.length < 2) continue;
    if (Math.hypot(orta[0] - MERKEZ.dogu, orta[1] - MERKEZ.kuzey) > MERKEZ_YARICAP_M) continue;
    adaylar.push({ y, L, sira: ozet(y.osm_id) });
  }
  adaylar.sort((a, b) => a.sira - b.sira);
  const secilen = [];
  for (const a of adaylar) {
    const p = altCizgi(a.y.p, Math.max(0, a.L / 2 - IS_SERIDI_M / 2), Math.min(a.L, a.L / 2 + IS_SERIDI_M / 2));
    const m = altCizgi(p, cizgiUzunlugu(p) / 2, cizgiUzunlugu(p) / 2 + 1);
    const orta = { dogu: m[0], kuzey: m[1] };
    const ayni = secilen.some((s) => s.cadde === a.y.ad || Math.hypot(s.orta.dogu - orta.dogu, s.orta.kuzey - orta.kuzey) < ISLER_ARASI_MIN_M);
    if (ayni) continue;
    secilen.push({ cadde: a.y.ad, sinif: a.y.sinif, p, orta, uzunluk: cizgiUzunlugu(p) });
    if (secilen.length === ORNEK_IS_SAYISI) break;
  }
  return secilen.map((s, i) => {
    const sablon = IS_SABLONLARI[i % IS_SABLONLARI.length];
    const yakinlar = hassas.yerler
      .map((h) => ({ ...h, mesafe: noktaCizgiMesafesi(h.dogu, h.kuzey, s.p) }))
      .filter((h) => h.mesafe <= ETKI_YARICAPI_M)
      .sort((a, b) => a.mesafe - b.mesafe);
    return { no: i + 1, ...sablon, ilkGun: sablon.gun, ilkSaat: sablon.saat, ...s, yakinlar, karar: null };
  });
}

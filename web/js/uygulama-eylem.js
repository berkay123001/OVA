/* OVA – tahminden eyleme: geçmişi oynat, kurum başına eylem paketi, ertesi gün karnesi.
 * GERÇEK: geçmiş tarihlerdeki tahminler ve ölçümler geritest.json'dan (16:00 kararı); okul/hastane sayıları hassas_yerler.json (OSM).
 * ÖRNEK: kurumlar, eşikler ve eylem metinleri; kurumla birlikte belirlenecek değerlerdir ve ekranda öyle etiketlenir.
 */
import { json, yuzde, sayi, tarihUzun, gunAdi, saatYaz } from './uygulama-veri.js';
import { kac } from './uygulama-panel.js';
import { riskSeviyesi } from './uygulama-deneme.js';

export const GECMIS_PROTOKOL = '16:00_karar';
export const GECMIS_ILK = '2025-01-01';
export const GECMIS_SON = '2026-12-12';
export const HAZIR_TARIHLER = [
  { tarih: '2026-11-25', ad: '25 Kasım 2026', not: 'Hava temizken 3 gün sonraki kirliliği gördü' },
  { tarih: '2026-12-08', ad: '8 Aralık 2026', not: 'Kaçırdığı olay: 11 Aralık' },
  { tarih: '2025-11-04', ad: '4 Kasım 2025', not: 'Kışın ilk uzun kirli dönemi' },
];

/* Kurum başına bir eşik: önlemi ucuz olan erken, pahalı olan ancak çok emin olunca davranır (maliyet-kayıp modeli). */
export const KURUMLAR = [
  { id: 'okul', ad: 'Okullar', kim: 'İl Milli Eğitim', esik: 0.2,
    eylem: 'Beden eğitimi ve açık hava etkinlikleri kapalı alana alınır.', hedef: (s) => `${s.okul} okul ve anaokuluna bildirim${s.pencere ? ` · dışarı için en temiz saatler ${s.pencere} (kış ortalaması, ölçüm)` : ''}`, harita: ['okul', 'anaokulu'] },
  { id: 'vatandas', ad: 'Hassas gruplar', kim: 'İl Sağlık · muhtarlıklar', esik: 0.3,
    eylem: 'Astım ve KOAH hastaları, yaşlılar ve çocuklar için: dışarıda efor yapmayın.', hedef: (s) => `${s.hastane} hastane, aile hekimleri ve muhtarlıklar üzerinden`, harita: ['hastane'] },
  { id: 'fen', ad: 'Toz çıkaran işler', kim: 'Belediye Fen İşleri', esik: 0.4,
    eylem: 'Asfalt kazıma, kazı ve hafriyat en temiz güne taşınır.', hedef: (s) => `bu güne planlı ${s.tozIsi} toz işi (örnek iş listesi)`, plan: true },
  { id: 'denetim', ad: 'Katı yakıt denetimi', kim: 'Belediye Zabıta', esik: 0.5,
    eylem: 'Denetim ekipleri bu güne planlanır.', hedef: () => 'denetim takvimi' },
  { id: 'kurul', ad: 'Kısıtlama kararı', kim: 'Valilik · Mahalli Çevre Kurulu', esik: 0.8, ardisik: 2,
    eylem: 'Art arda kirli günlerde kurul toplantısı gündeme alınır; kararı kurul verir.', hedef: () => 'en az 2 gün art arda eşik üstü' },
];
export const varsayilanEsikler = () => Object.fromEntries(KURUMLAR.map((k) => [k.id, k.esik]));

/* ---------- Geri test verisi ---------- */
let geriTest = null;
export async function geriTestYukle() {
  if (!geriTest) geriTest = json('data/geritest.json').then((g) => ({ ...g, satirlar: g.satirlar.filter((s) => s.protokol === GECMIS_PROTOKOL) }));
  return geriTest;
}

/* Bir karar gününün (16:00) üç günlük tahmini; tahmin.json'daki ufuklar biçiminde, yanında gerçekte ölçülen değerle */
export function gecmisUfuklar(gt, tarih, rol, alarmEsigi) {
  return gt.satirlar.filter((s) => s.karar_tarihi === tarih && s.rol === rol).sort((a, b) => a.ufuk_gun - b.ufuk_gun).map((s) => ({
    ufuk: `d+${s.ufuk_gun}`, ufuk_gun: s.ufuk_gun, hedef_tarihi: s.hedef_tarihi,
    tahmin_pm10: s.tahmin_pm10, alt_sinir: s.alt_sinir, ust_sinir: s.ust_sinir, asim_olasiligi: s.asim_olasiligi,
    alarm_verildi: s.alarm_verildi, risk_seviyesi: riskSeviyesi(s.asim_olasiligi, alarmEsigi),
    gercek_pm10: s.gercek_pm10, son24s: s.kiyas_son24s_1600,
  }));
}

/* İki yıllık geri testte bu eşikle ne olurdu? (ana istasyon, aynı ufuk) */
const karneBellek = new Map();
export function esikKarnesi(gt, ufuk, esik, sinir) {
  const anahtar = `${ufuk}|${esik}`;
  if (!karneBellek.has(anahtar)) {
    let yakalandi = 0, bosa = 0, kacti = 0;
    for (const s of gt.satirlar) {
      if (s.rol !== 'ana' || s.ufuk_gun !== ufuk || s.gercek_pm10 == null) continue;
      const uyar = s.asim_olasiligi >= esik, kirli = s.gercek_pm10 > sinir;
      if (uyar && kirli) yakalandi++; else if (uyar) bosa++; else if (kirli) kacti++;
    }
    karneBellek.set(anahtar, { yakalandi, bosa, kacti });
  }
  return karneBellek.get(anahtar);
}

/* ---------- Eylem paketi ---------- */
function etkin(k, gunler, i, esikler) {
  const e = esikler[k.id];
  if (!k.ardisik) return gunler[i].asim_olasiligi >= e;
  const ust = gunler.map((g) => g.asim_olasiligi >= e);
  if (!ust[i]) return false;
  let seri = 1;
  for (let j = i - 1; j >= 0 && ust[j]; j--) seri++;
  for (let j = i + 1; j < ust.length && ust[j]; j++) seri++;
  return seri >= k.ardisik;
}

const SONUC = {
  yakalandi: { ad: 'Yakalandı', r: 'var(--uygun)' },
  bosa: { ad: 'Boşa uyarı', r: 'var(--tasi)' },
  kacti: { ad: 'Kaçırıldı', r: 'var(--ertele)' },
  gereksiz: { ad: 'Gerek yoktu', r: 'var(--silik)' },
  esikAlti: { ad: 'Eşik altı', r: 'var(--silik)' },   // kurul yalnızca uzun ve ağır dönemler için; tek kirli gün onun kaçırması sayılmaz
};
const sonucBul = (aktif, kirli) => (aktif ? (kirli ? 'yakalandi' : 'bosa') : (kirli ? 'kacti' : 'gereksiz'));

export function eylemPaketiHtml(v, d, gt, surec = '', neden = '') {
  const g = v.gunler[d.gun];
  const sinir = v.esik;
  const sayilar = {
    okul: v.hassas.yerler.filter((y) => y.tur === 'okul' || y.tur === 'anaokulu').length,
    hastane: v.hassas.yerler.filter((y) => y.tur === 'hastane').length,
    tozIsi: v.isler.filter((is) => is.ilkGun === d.gun && is.toz).length,
    pencere: temizPencere(v.gunIci),
  };
  const karneAcik = d.gecmis && d.karne && g.gercek_pm10 != null;
  const kirli = karneAcik && g.gercek_pm10 > sinir;
  const aktifSay = KURUMLAR.filter((k) => etkin(k, v.gunler, d.gun, d.esikler)).length;

  const kartlar = KURUMLAR.map((k) => {
    const aktif = etkin(k, v.gunler, d.gun, d.esikler);
    const e = d.esikler[k.id];
    const gk = gt && !k.ardisik ? esikKarnesi(gt, d.gun + 1, e, sinir) : null;
    const sonuc = karneAcik ? SONUC[k.ardisik && !aktif ? (kirli ? 'esikAlti' : 'gereksiz') : sonucBul(aktif, kirli)] : null;
    return `<div class="eylem-kart${aktif ? ' aktif' : ''}">
      <div class="eylem-ust">
        <span class="eylem-durum" style="--r:${aktif ? 'var(--ertele)' : 'var(--silik)'}"></span>
        <div class="eylem-ad"><b>${kac(k.ad)}</b><small>${kac(k.kim)}</small></div>
        ${sonuc ? `<span class="eylem-sonuc" style="--r:${sonuc.r}">${sonuc.ad}</span>` : `<span class="eylem-etiket">${aktif ? 'Devrede' : 'Gerek yok'}</span>`}
      </div>
      ${aktif ? `<p class="eylem-metin">${kac(k.eylem)}</p><p class="eylem-hedef">${kac(k.hedef(sayilar))}${k.harita ? ` · <button class="metin-dugme" data-eylem-harita="${k.id}" type="button">Haritada göster</button>` : ''}${k.plan ? ' · <button class="metin-dugme" data-sekme-git="plan" type="button">Planı aç</button>' : ''}</p>` : ''}
      <label class="eylem-esik"><span>Eşik</span><input type="range" min="5" max="95" step="5" value="${Math.round(e * 100)}" data-esik="${k.id}"><output>${yuzde(e)}</output></label>
      ${gk ? `<p class="eylem-gecmis">Bu eşikle iki yılda: <b>${gk.yakalandi}</b> kirli gün önceden haber verildi · <b>${gk.bosa}</b> boşa uyarı · <b>${gk.kacti}</b> kaçırıldı</p>` : ''}
    </div>`;
  }).join('');

  const sonucSatiri = karneAcik ? `<div class="karne-satir">${v.gunler.map((x) => {
    const kx = x.gercek_pm10 > sinir;
    return `<div class="karne-gun${x.i === d.gun ? ' secili' : ''}"><small>${kac(x.kisa)} ${tarihUzun(x.hedef_tarihi)}</small>
      <span>tahmin <b>${sayi(x.tahmin_pm10)}</b> · aşım ${yuzde(x.asim_olasiligi)}</span>
      <span class="olculen" style="--r:${kx ? 'var(--ertele)' : 'var(--uygun)'}">ölçülen <b>${sayi(x.gercek_pm10)}</b> µg/m³</span></div>`;
  }).join('')}</div>` : '';

  return `<section class="eylem-paketi">
    <div class="bolum-baslik"><span>Eylem paketi · ${kac(g.ad)} <span class="etiket-ornek">örnek</span></span><small>aşım ${yuzde(g.asim_olasiligi)} · ${aktifSay} kurum devrede</small></div>
    ${neden}
    ${surec}
    ${sonucSatiri}
    ${d.gecmis && !karneAcik && !d.oynat ? '<button class="dugme ana tam" data-karne type="button">Zamanı ileri sar: gerçekte ne ölçüldü?</button>' : ''}
    <div class="eylem-kartlar">${kartlar}</div>
    <p class="not">Tek tahmin, kurum başına bir eşik: önlemi ucuz olan kurum erken, pahalı olan ancak çok emin olunca devreye girer. Eşikler örnektir; kurumla birlikte belirlenir.</p>
  </section>`;
}

/* ---------- Geçmiş menüsü ve şerit ---------- */
export function gecmisMenuHtml(seciliTarih) {
  return `<div class="deneme-ust"><b>Geçmişi oynat</b><small>Seçtiğiniz günün saat 16:00'ında modelin gerçekten verdiği üç günlük tahmin yüklenir. Sonra gerçekte ne ölçüldüğünü açabilirsiniz.</small></div>
    <div class="gecmis-hazir">${HAZIR_TARIHLER.map((h) => `<button class="gecmis-secenek${h.tarih === seciliTarih ? ' secili' : ''}" data-gecmis="${h.tarih}" type="button"><b>${h.ad}</b><small>${kac(h.not)}</small></button>`).join('')}</div>
    <label class="gecmis-tarih"><span>Başka bir gün</span><input type="date" min="${GECMIS_ILK}" max="${GECMIS_SON}" value="${seciliTarih ?? ''}" data-gecmis-tarih></label>
    ${seciliTarih ? '<button class="dugme tam" data-gecmis-don type="button">Bugünün tahminine dön</button>' : ''}`;
}

export const seritMetni = (tarih) => `<b>GEÇMİŞ</b> · ${tarihUzun(tarih)} ${tarih.slice(0, 4)} ${gunAdi(tarih)}, saat 16:00 · modelin o gün verdiği gerçek tahmin`;

/* ---------- Canlı oynatma: gün gün karar (16:00) → ölçüm → karne ---------- */
export const OYNAT_GUN = 7;               // kaç karar günü oynatılır
export const OYNAT_PLAN_MS = 3200;        // 16:00 kararı ekranda kalma süresi
export const OYNAT_OLCUM_MS = 2800;       // ertesi gün ölçümü ekranda kalma süresi
const SURE_GOSTER = 6;                    // süreç akışında görünen son olay sayısı

export const gunEkle = (t, n) => { const x = new Date(`${t}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

let kararIndeksi = null;
function kararlar(gt) {
  if (!kararIndeksi) {
    kararIndeksi = new Map();
    for (const s of gt.satirlar) {
      if (s.rol !== 'ana') continue;
      if (!kararIndeksi.has(s.karar_tarihi)) kararIndeksi.set(s.karar_tarihi, new Map());
      kararIndeksi.get(s.karar_tarihi).set(s.hedef_tarihi, s);
    }
  }
  return kararIndeksi;
}
/* D gününün 16:00 kararında hedef t için verilen aşım olasılığı (yoksa null) */
const olasilik = (gt, D, t) => kararlar(gt).get(D)?.get(t)?.asim_olasiligi ?? null;
const olculen = (gt, t) => kararlar(gt).get(gunEkle(t, -1))?.get(t)?.gercek_pm10 ?? null;
const PLANLI = KURUMLAR.filter((k) => !k.ardisik);

/* t günü için kurum kaç gün önceden haberdar edildi? (son karardan geriye kesintisiz eşik üstü) */
function haberSuresi(gt, t, esik) {
  let n = 0;
  for (let g = 1; g <= 3; g++) { const p = olasilik(gt, gunEkle(t, -g), t); if (p != null && p >= esik) n = g; else break; }
  return n;
}

/* bas karar gününden şimdiki ana (simdi kararı, olcumAcik) kadar olan süreç olayları, eskiden yeniye */
export function surecOlaylari(gt, bas, simdi, olcumAcik, esikler, sinir) {
  if (!gt || !bas || !simdi) return [];
  const olaylar = [];
  for (let D = bas; D <= simdi; D = gunEkle(D, 1)) {
    for (let g = 1; g <= 3; g++) {
      const t = gunEkle(D, g), p = olasilik(gt, D, t);
      if (p == null) continue;
      const onceki = D === bas ? null : olasilik(gt, gunEkle(D, -1), t);
      const yeni = PLANLI.filter((k) => p >= esikler[k.id] && !(onceki != null && onceki >= esikler[k.id]));
      const iptal = PLANLI.filter((k) => p < esikler[k.id] && onceki != null && onceki >= esikler[k.id]);
      if (yeni.length || iptal.length) olaylar.push({ tur: 'plan', zaman: `${tarihUzun(D)} 16:00`, baslik: `${gunAdi(t)} ${tarihUzun(t)} için aşım ${yuzde(p)}`,
        metin: [yeni.length ? `Devreye alındı: ${yeni.map((k) => k.ad).join(', ')}` : '', iptal.length ? `Geri çekildi: ${iptal.map((k) => k.ad).join(', ')}` : ''].filter(Boolean).join(' · ') });
    }
    const t = gunEkle(D, 1);
    if (D === simdi && !olcumAcik) break;
    const m = olculen(gt, t);
    if (m == null) continue;
    const kirli = m > sinir;
    const hazir = PLANLI.filter((k) => (olasilik(gt, D, t) ?? 0) >= esikler[k.id]);
    const sure = hazir.length ? Math.max(...hazir.map((k) => haberSuresi(gt, t, esikler[k.id]))) : 0;
    let metin;
    if (kirli && hazir.length) metin = `Yakalandı: ${hazir.map((k) => k.ad).join(', ')} hazırdı (${sure} gün önceden haber)`;
    else if (kirli) metin = 'Kaçırıldı: hiçbir kurum hazır değildi';
    else if (hazir.length) metin = `Boşa uyarı: ${hazir.map((k) => k.ad).join(', ')} devredeydi`;
    else metin = 'Temiz gün, önlem gerekmedi';
    olaylar.push({ tur: kirli ? (hazir.length ? 'yakalandi' : 'kacti') : (hazir.length ? 'bosa' : 'temiz'), zaman: tarihUzun(t), baslik: `Ölçülen ${sayi(m)} µg/m³ · ${kirli ? 'sınır üstü' : 'sınır altı'}`, metin });
  }
  return olaylar;
}

const OLAY_RENK = { plan: 'var(--tasi)', yakalandi: 'var(--uygun)', kacti: 'var(--ertele)', bosa: 'var(--tasi)', temiz: 'var(--silik)' };
export function surecHtml(olaylar, oynuyor) {
  if (!olaylar.length) return '';
  const son = olaylar.slice(-SURE_GOSTER).reverse();
  return `<div class="surec${oynuyor ? ' oynuyor' : ''}"><div class="bolum-baslik"><span>Süreç</span><small>${olaylar.length} olay · en yenisi üstte</small></div>
    ${son.map((o, i) => `<div class="olay${i === 0 ? ' yeni' : ''}" style="--r:${OLAY_RENK[o.tur]}"><small>${kac(o.zaman)}</small><b>${kac(o.baslik)}</b><span>${kac(o.metin)}</span></div>`).join('')}</div>`;
}

/* Alt şerit: oynatılan dönemin günleri; her günde o ana kadar verilmiş son tahmin ve (açıldıysa) ölçülen */
export function zamanSeridiHtml(gt, bas, simdi, olcumAcik, sinir, oynuyor) {
  if (!gt || !bas) return '';
  const hucreler = [];
  for (let i = 1; i <= OYNAT_GUN + 2; i++) {
    const t = gunEkle(bas, i);
    const acik = t < gunEkle(simdi, 1) || (t === gunEkle(simdi, 1) && olcumAcik);
    let p = null, kaynak = null;
    for (let g = 1; g <= 3; g++) { const D = gunEkle(t, -g); if (D <= simdi) { p = olasilik(gt, D, t); kaynak = g; break; } }
    const m = acik ? olculen(gt, t) : null;
    const simdiki = t === gunEkle(simdi, 1);
    hucreler.push(`<div class="zs-gun${simdiki ? ' simdi' : ''}${acik ? ' acik' : ''}"${gunEkle(t, -1) <= GECMIS_SON ? ` data-zs-adim="${Math.min(OYNAT_GUN * 2 - 1, 2 * (i - 1) + 1)}" role="button" tabindex="0" title="${kac(tarihUzun(t))}: tıkla, o gün ne ölçüldü gör"` : ' title="Bu gün için henüz veri yok"'}>
      <div class="zs-cubuk">${p == null ? '' : `<i style="height:${Math.round(p * 100)}%;--r:${p >= 0.5 ? 'var(--ertele)' : p >= 0.3 ? 'var(--tasi)' : 'var(--uygun)'}"></i><em>${yuzde(p)}</em>`}</div>
      <b class="zs-olc" style="--r:${m == null ? 'var(--silik)' : m > sinir ? 'var(--ertele)' : 'var(--uygun)'}">${m == null ? '?' : sayi(m)}</b>
      <small>${kac(gunAdi(t).slice(0, 3))} ${tarihUzun(t)}</small>${p != null && !acik ? `<span class="zs-kaynak">${kaynak} gün önceki tahmin</span>` : ''}</div>`);
  }
  return `<div class="zs-ust"><b>${tarihUzun(simdi)} ${olcumAcik ? `→ ${tarihUzun(gunEkle(simdi, 1))} ölçüldü` : '16:00 · yeni tahmin geldi'}</b><span>çubuk: o ana kadarki en güncel aşım olasılığı · sayı: ölçülen PM10</span>
    <button id="zs-oynat" type="button">${oynuyor ? 'Duraklat' : 'Oynat'}</button><button id="zs-geri" type="button" aria-label="Bir adım geri">◀</button><button id="zs-ileri" type="button" aria-label="Bir adım ileri">▶</button></div>
    <div class="zs-govde">${kesitHtml()}<div class="zs-gunler">${hucreler.join('')}</div></div>`;
}

/* ---------- Temiz pencere: kış ortalamasında okul saatleri içinde en düşük PM10'lu 3 saat (gun_ici.json, ölçüm) ---------- */
const PENCERE_SAAT = 3, OKUL_BAS = 9, OKUL_BIT = 17;
export function temizPencere(gunIci) {
  const s = new Map((gunIci?.saatler ?? []).map((x) => [x.saat, x.pm10_ort]));
  let en = null;
  for (let b = OKUL_BAS; b + PENCERE_SAAT <= OKUL_BIT; b++) {
    const d = Array.from({ length: PENCERE_SAAT }, (_, i) => s.get(b + i));
    if (d.some((x) => x == null)) continue;
    const ort = d.reduce((a, x) => a + x, 0) / PENCERE_SAAT;
    if (!en || ort < en.ort) en = { b, ort };
  }
  return en ? `${saatYaz(en.b)}–${saatYaz(en.b + PENCERE_SAAT)}` : null;
}

/* ---------- Hava modeli: ova kapağı (sınır tabakası yüksekliği) ve rüzgâr — Open-Meteo, ~11 km, tüm şehir için tek değer ---------- */
let hava = null;
export async function havaYukle() {
  if (!hava) hava = json('data/hava_saatlik.json').then((h) => {
    const saat = new Map(h.saatler.map((x) => [x.t, x]));
    return { saat, kaynak: h.kaynak };
  });
  return hava;
}
const YON = ['kuzey', 'kuzeydoğu', 'doğu', 'güneydoğu', 'güney', 'güneybatı', 'batı', 'kuzeybatı'];
const yonAdi = (der) => YON[Math.round((((der % 360) + 360) % 360) / 45) % 8];
export function gunHavasi(hv, t) {
  if (!hv) return null;
  const xs = Array.from({ length: 24 }, (_, i) => hv.saat.get(`${t}T${String(i).padStart(2, '0')}:00`)).filter(Boolean);
  if (xs.length < 20) return null;
  const ruz = xs.reduce((a, x) => a + (x.wind_speed_10m ?? 0), 0) / xs.length;
  let u = 0, w = 0;
  for (const x of xs) { const r = (x.wind_direction_10m ?? 0) * Math.PI / 180; u += Math.sin(r) * (x.wind_speed_10m ?? 0); w += Math.cos(r) * (x.wind_speed_10m ?? 0); }
  const gunduz = xs.filter((x) => { const h = Number(x.t.slice(11, 13)); return h >= 10 && h <= 15; }).map((x) => x.boundary_layer_height ?? 0);
  const gece = xs.filter((x) => Number(x.t.slice(11, 13)) < 9).map((x) => x.boundary_layer_height ?? 0);
  return { ruzgar: ruz, yon: yonAdi(Math.atan2(u, w) * 180 / Math.PI), gunduzKapak: Math.max(...gunduz), geceKapak: Math.min(...gece) };
}

/* Gün tipi: kış günlerinde (Kasım–Mart) ortalama rüzgâra göre geri testte sınırın aşılma oranı */
const RUZGAR_SINIF = [{ ust: 4, ad: 'durgun (4 km/s altı)' }, { ust: 7, ad: 'hafif (4–7 km/s)' }, { ust: Infinity, ad: 'rüzgârlı (7 km/s ve üstü)' }];
const KIS_AYLAR = [11, 12, 1, 2, 3];
let tipBellek = null;
function gunTipiOranlari(hv, gt, sinir) {
  if (!tipBellek) {
    tipBellek = RUZGAR_SINIF.map(() => ({ n: 0, asim: 0 }));
    for (const s of gt.satirlar) {
      if (s.rol !== 'ana' || s.ufuk_gun !== 1 || s.gercek_pm10 == null || !KIS_AYLAR.includes(Number(s.hedef_tarihi.slice(5, 7)))) continue;
      const h = gunHavasi(hv, s.hedef_tarihi);
      if (!h) continue;
      const k = tipBellek[RUZGAR_SINIF.findIndex((c) => h.ruzgar < c.ust)];
      k.n++; if (s.gercek_pm10 > sinir) k.asim++;
    }
  }
  return tipBellek;
}
export function nedenHtml(hv, gt, t, sinir) {
  const h = gunHavasi(hv, t);
  if (!h || !gt) return '';
  const i = RUZGAR_SINIF.findIndex((c) => h.ruzgar < c.ust);
  const o = gunTipiOranlari(hv, gt, sinir)[i];
  const kis = KIS_AYLAR.includes(Number(t.slice(5, 7)));
  return `<div class="neden-tip"><div class="bolum-baslik"><span>Neden? · ${kac(gunAdi(t))} ${tarihUzun(t)}</span><small>hava modeli · Open-Meteo, ~11 km</small></div>
    <p><b>${kac(RUZGAR_SINIF[i].ad)}</b> bir gün: rüzgâr ortalama ${sayi(h.ruzgar)} km/s, ${kac(h.yon)} yönünden. Ova kapağı gece ${sayi(h.geceKapak)} m'ye iniyor, gündüz en çok ${sayi(h.gunduzKapak)} m'ye çıkıyor.</p>
    ${kis && o.n ? `<p class="tip-oran">Kışın bu tip günlerde sınırın aşılma oranı <b>%${Math.round(100 * o.asim / o.n)}</b> <small>(geri test 2025–2026, ${o.n} kış günü)</small></p>` : ''}</div>`;
}

/* ---------- Ova kesiti: şematik vadi, kapak yüksekliği ve rüzgâr, saat saat (tüm şehir için tek model değeri) ---------- */
const KESIT_GUN_S = 10, KESIT_UST_M = 2000;
const ZEMIN_Y = 86, TEPE_Y = 10, SOL = [[0, 12], [58, ZEMIN_Y]], SAG = [[202, ZEMIN_Y], [260, 16]];
const kesitY = (h) => ZEMIN_Y - Math.sqrt(Math.min(KESIT_UST_M, Math.max(0, h)) / KESIT_UST_M) * (ZEMIN_Y - TEPE_Y);
const solX = (y) => SOL[0][0] + (SOL[1][0] - SOL[0][0]) * (y - SOL[0][1]) / (SOL[1][1] - SOL[0][1]);
const sagX = (y) => SAG[0][0] + (SAG[1][0] - SAG[0][0]) * (ZEMIN_Y - y) / (ZEMIN_Y - SAG[1][1]);
const BINALAR = [[70, 8], [78, 13], [88, 6], [96, 17], [106, 10], [114, 21], [124, 12], [133, 15], [142, 7], [150, 18], [160, 9], [168, 12], [178, 6], [186, 10]];
export function kesitHtml() {
  const olcek = [50, 200, 500, 1000].map((h) => `<line x1="262" x2="268" y1="${kesitY(h)}" y2="${kesitY(h)}"/><text x="272" y="${kesitY(h) + 3}">${h}</text>`).join('');
  return `<div class="zs-kesit"><svg viewBox="0 0 300 100" aria-label="Ova kesiti: kapak yüksekliği ve rüzgâr">
    <path class="k-pus" id="k-pus" d=""/>
    <path class="k-dag" d="M${SOL[0]} L${SOL[1]} L${SAG[0]} L${SAG[1]} L260,100 L0,100 Z"/>
    ${BINALAR.map(([x, h]) => `<rect class="k-bina" x="${x}" y="${ZEMIN_Y - h}" width="6" height="${h}"/>`).join('')}
    <line class="k-kapak" id="k-kapak" x1="0" x2="0" y1="0" y2="0"/>
    <text class="k-etiket" id="k-etiket" x="130" y="0" text-anchor="middle"></text>
    <g class="k-olcek">${olcek}<text x="262" y="8">m</text></g>
    <g id="k-ruzgar" transform="translate(30 24)"><circle r="11"/><path d="M0,-8 L4,4 L0,1.5 L-4,4 Z"/></g>
    <text class="k-ruzgar-yazi" id="k-ruzgar-yazi" x="46" y="27"></text>
    <text class="k-saat" id="k-saat" x="130" y="97" text-anchor="middle"></text>
  </svg><small>ova kesiti · şematik · hava modeli</small></div>`;
}
export function kesitKur() {
  let hv = null, gun = null, saat = 0, h = 200;
  const el = {};
  const al = (id) => { if (!el[id]?.isConnected) el[id] = document.getElementById(id); return el[id]; };
  function kare(dt) {
    if (!hv || !gun || !al('k-kapak')) return;
    saat = (saat + dt * 24 / KESIT_GUN_S) % 24;
    const x = hv.saat.get(`${gun}T${String(Math.floor(saat)).padStart(2, '0')}:00`);
    if (!x) return;
    h += ((x.boundary_layer_height ?? 0) - h) * Math.min(1, dt * 2.5);
    const y = kesitY(h), xl = solX(y), xr = sagX(y);
    const k = al('k-kapak'); k.setAttribute('x1', xl); k.setAttribute('x2', xr); k.setAttribute('y1', y); k.setAttribute('y2', y);
    const pus = al('k-pus'); pus.setAttribute('d', `M${xl},${y} L${xr},${y} L${SAG[0]} L${SOL[1]} Z`);
    pus.style.opacity = (0.18 + 0.55 * (1 - Math.min(1, h / 800))).toFixed(2);
    const e = al('k-etiket'); e.setAttribute('y', Math.max(TEPE_Y + 8, y - 4)); e.textContent = `ova kapağı ${sayi(x.boundary_layer_height ?? 0)} m`;
    al('k-saat').textContent = `${tarihUzun(gun)} · ${saatYaz(Math.floor(saat))}`;
    al('k-ruzgar').setAttribute('transform', `translate(30 24) rotate(${((x.wind_direction_10m ?? 0) + 180) % 360})`);
    al('k-ruzgar-yazi').textContent = `rüzgâr ${sayi(x.wind_speed_10m ?? 0)} km/s`;
  }
  return { ayarla(veri, tarih) { hv = veri; if (gun !== tarih) { gun = tarih; saat = 0; } }, kapat() { gun = null; }, kare };
}

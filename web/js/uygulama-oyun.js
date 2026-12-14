/* OVA – "Model mi, sen mi?": jüri geri testteki gerçek bir kış gününde 16:00 kararını kendisi verir,
 * sonra ertesi gün gerçekte ölçülen açılır; jüri, model ve "yarın bugün gibi" aynı ölçüte göre puanlanır.
 * Tüm değerler web/data/geritest.json (16:00 protokolü, ana istasyon, 1 gün sonrası) ve hava_saatlik.json'dan gelir. */
import { yuzde, sayi, tarihUzun, gunAdi } from './uygulama-veri.js';
import { kac } from './uygulama-panel.js';
import { gunHavasi } from './uygulama-eylem.js';

export const TUR_SAYISI = 5;
const KIS_AYLAR = [11, 12, 1, 2, 3];

/* Oynanabilir günler: kış, ölçüm ve son 24 saat kıyası var */
export function oyunGunleri(gt) {
  return gt.satirlar.filter((s) => s.rol === 'ana' && s.ufuk_gun === 1 && s.gercek_pm10 != null && s.kiyas_son24s_1600 != null
    && KIS_AYLAR.includes(Number(s.hedef_tarihi.slice(5, 7))));
}

/* İki kışın tamamında model ve "yarın bugün gibi" kaç günü doğru bildi */
export function genelKarne(gunler, sinir) {
  let model = 0, dun = 0;
  for (const s of gunler) {
    const kirli = s.gercek_pm10 > sinir;
    if (Boolean(s.alarm_verildi) === kirli) model++;
    if ((s.kiyas_son24s_1600 > sinir) === kirli) dun++;
  }
  return { n: gunler.length, model, dun };
}

export function yeniOyun(gunler) {
  const havuz = [...gunler];
  for (let i = havuz.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [havuz[i], havuz[j]] = [havuz[j], havuz[i]]; }
  return { turlar: havuz.slice(0, TUR_SAYISI).map((s) => ({ s, sen: null })), i: 0 };
}

const kararlar = (t, sinir) => ({
  sen: t.sen,
  model: Boolean(t.s.alarm_verildi),
  dun: t.s.kiyas_son24s_1600 > sinir,
});
const dogruMu = (karar, t, sinir) => karar === (t.s.gercek_pm10 > sinir);

export function skor(oyun, sinir) {
  const x = { sen: 0, model: 0, dun: 0 };
  for (const t of oyun.turlar) {
    if (t.sen == null) continue;
    const k = kararlar(t, sinir);
    for (const ad of Object.keys(x)) if (dogruMu(k[ad], t, sinir)) x[ad]++;
  }
  return x;
}

const KARAR_YAZI = (a) => (a ? 'Alarm' : 'Gerek yok');
const isaret = (ok) => `<i class="oyun-isaret ${ok ? 'dogru' : 'yanlis'}" aria-label="${ok ? 'doğru' : 'yanlış'}">${ok ? '✓' : '✕'}</i>`;

function ipuclari(t, hv) {
  const h = gunHavasi(hv, t.s.hedef_tarihi);
  return `<ul class="oyun-ipucu">
    <li><span>Bugün son 24 saat</span><b>${sayi(t.s.kiyas_son24s_1600)} µg/m³</b></li>
    ${h ? `<li><span>Yarın rüzgâr</span><b>${sayi(h.ruzgar)} km/s · yön ${kac(h.yon)}</b></li>
    <li><span>Yarın ova kapağı</span><b>gece ${sayi(h.geceKapak)} m · gündüz en çok ${sayi(h.gunduzKapak)} m</b></li>` : ''}
  </ul><small class="oyun-kaynak">Rüzgâr ve kapak: hava modeli (Open-Meteo, ~11 km). Ölçüm: ana istasyon.</small>`;
}

export function oyunHtml(oyun, hv, gunler, sinir) {
  if (!oyun) return '';
  const sk = skor(oyun, sinir);
  const ust = (alt) => `<div class="oyun-ust"><div><b>Model mi, sen mi?</b><small>${alt}</small></div><button class="oyun-kapat" type="button" data-oyun="kapat" aria-label="Kapat">✕</button></div>`;

  if (oyun.i >= oyun.turlar.length) {
    const g = genelKarne(gunler, sinir);
    const sira = [['Sen', sk.sen], ['Model', sk.model], ['Yarın bugün gibi', sk.dun]].sort((a, b) => b[1] - a[1]);
    return `${ust(`${TUR_SAYISI} tur bitti`)}
      <div class="oyun-sonuc">${sira.map(([ad, p], i) => `<div class="oyun-skor${i === 0 ? ' birinci' : ''}"><span>${kac(ad)}</span><b>${p}/${TUR_SAYISI}</b><i style="width:${(p / TUR_SAYISI) * 100}%"></i></div>`).join('')}</div>
      <p class="oyun-not">Beş tur şansa açıktır. İki kışın tamamında (${g.n} gün) doğru bilme oranı: model <b>%${Math.round(100 * g.model / g.n)}</b>, “yarın bugün gibi” kuralı <b>%${Math.round(100 * g.dun / g.n)}</b>.</p>
      <div class="oyun-dugmeler"><button class="dugme ana" type="button" data-oyun="yeniden">Yeniden oyna</button><button class="dugme" type="button" data-oyun="kapat">Kapat</button></div>`;
  }

  const t = oyun.turlar[oyun.i], D = t.s.karar_tarihi, T = t.s.hedef_tarihi;
  const soru = `<p class="oyun-soru"><small>${kac(gunAdi(D))} ${tarihUzun(D)} ${D.slice(0, 4)}, saat 16:00</small>Yarın (${kac(gunAdi(T))} ${tarihUzun(T)}) PM10 günlük sınırı <b>${sinir} µg/m³</b> aşılır mı?</p>`;
  const alt = `Tur ${oyun.i + 1}/${TUR_SAYISI} · sen ${sk.sen} · model ${sk.model}`;

  if (t.sen == null) {
    return `${ust(alt)}${soru}${ipuclari(t, hv)}
      <div class="oyun-dugmeler"><button class="dugme ana" type="button" data-oyun="alarm">Alarm ver</button><button class="dugme" type="button" data-oyun="yok">Gerek yok</button></div>`;
  }

  const kirli = t.s.gercek_pm10 > sinir, k = kararlar(t, sinir);
  const satir = (ad, karar, ek) => `<div class="oyun-satir">${isaret(dogruMu(karar, t, sinir))}<span>${ad}</span><b>${KARAR_YAZI(karar)}</b><small>${ek}</small></div>`;
  return `${ust(alt)}${soru}
    <div class="oyun-acilis ${kirli ? 'kirli' : 'temiz'}"><small>Ertesi gün ölçülen</small><b>${sayi(t.s.gercek_pm10)}<em> µg/m³</em></b><span>${kirli ? 'sınır aşıldı' : 'sınırın altında kaldı'}</span></div>
    <div class="oyun-satirlar">
      ${satir('Sen', k.sen, '')}
      ${satir('Model', k.model, `aşım olasılığı ${yuzde(t.s.asim_olasiligi)} · tahmin ${sayi(t.s.tahmin_pm10)}`)}
      ${satir('Yarın bugün gibi', k.dun, `bugün ${sayi(t.s.kiyas_son24s_1600)} → yarın da öyle`)}
    </div>
    <div class="oyun-dugmeler"><button class="dugme ana" type="button" data-oyun="sonraki">${oyun.i + 1 < TUR_SAYISI ? 'Sonraki tur' : 'Sonucu gör'}</button><button class="metin-dugme" type="button" data-oyun="harita" data-tarih="${D}">Bu günü haritada oynat</button></div>`;
}

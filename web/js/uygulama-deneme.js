/* OVA – deneme modu: üç günün aşım ihtimali ve PM10 değeri elle girilir, tüm kararlar canlı güncellenir.
 * Elle girilen değerler model tahmini DEĞİLDİR; ekranda şerit ve asistana deneme_modu ile bildirilir.
 */
import { yuzde, sayi } from './uygulama-veri.js';
import { kac } from './uygulama-panel.js';

/* model/export_web.py _risk_level ile aynı: >= alarm eşiği yüksek, >= 0.30 orta, altı düşük */
export const RISK_ORTA_ESIGI = 0.30;
export const DENEME_PM_EN_COK = 200;
const YUZDE = 100;

export const denemeBaslat = (modelGunleri) => modelGunleri.map((g) => ({
  asim: Math.round(g.asim_olasiligi * YUZDE) / YUZDE,
  pm: Math.round(g.tahmin_pm10),
}));

export function riskSeviyesi(asim, alarmEsigi) {
  if (asim >= alarmEsigi) return 'yuksek';
  return asim >= RISK_ORTA_ESIGI ? 'orta' : 'dusuk';
}

/* Model günlerinin üstüne elle girilen değerleri yazar (yeni nesneler; model verisi değişmez) */
export function denemeGunleri(modelGunleri, deneme, alarmEsigi) {
  return modelGunleri.map((g, i) => {
    const { asim, pm } = deneme[i];
    const kirli = asim >= alarmEsigi;
    return {
      ...g, asim_olasiligi: asim, tahmin_pm10: pm, alarm_verildi: kirli, kirli,
      risk_seviyesi: riskSeviyesi(asim, alarmEsigi), alt_sinir: null, ust_sinir: null, deneme: true,
    };
  });
}

export function denemeMenuHtml(modelGunleri, deneme) {
  const satirlar = modelGunleri.map((g, i) => {
    const x = deneme[i];
    return `<div class="deneme-gun">
      <div class="deneme-ad"><b>${kac(g.ad)}</b><small>model: ${yuzde(g.asim_olasiligi)} · ${sayi(g.tahmin_pm10)} µg/m³</small></div>
      <label class="deneme-kay"><span>Aşım ihtimali</span><input type="range" min="0" max="100" step="1" value="${Math.round(x.asim * YUZDE)}" data-deneme="${i}:asim"><output data-cikti="${i}:asim">${yuzde(x.asim)}</output></label>
      <label class="deneme-kay"><span>PM10</span><input type="range" min="0" max="${DENEME_PM_EN_COK}" step="1" value="${x.pm}" data-deneme="${i}:pm"><output data-cikti="${i}:pm">${sayi(x.pm)}</output></label>
    </div>`;
  }).join('');
  return `<div class="deneme-ust"><b>Deneme modu</b><small>Değerleri değiştirin, kararlar canlı güncellenir. Elle girilen değerler model tahmini değildir.</small></div>
    ${satirlar}
    <button class="metin-dugme" type="button" data-deneme-don>Model tahminine dön</button>`;
}

/* Kaydırıcı değerini okuyup yeni deneme dizisi döndürür (eski dizi değişmez) */
export function denemeGuncelle(deneme, girdi) {
  const [i, alan] = girdi.dataset.deneme.split(':');
  const ham = Number(girdi.value);
  const deger = alan === 'asim' ? ham / YUZDE : ham;
  return deneme.map((x, j) => (j === Number(i) ? { ...x, [alan]: deger } : x));
}

export const ciktiYaz = (alan, deger) => (alan === 'asim' ? yuzde(deger) : sayi(deger));

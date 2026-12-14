/* OVA uygulaması – sol panel: Özet ve Harita (iş listesi ↔ iş ayrıntısı) sekmeleri.
 * Her sayı veri dosyalarından gelir; iş listesi ÖRNEKTİR ve öyle etiketlenir.
 */
import { yuzde, sayi, tarihUzun, tarihKisa, saatYaz, saatAraligi, zamanYaz, puan, ETKI_YARICAPI_M } from './uygulama-veri.js';
import { isGerekcesi, nedenBilgisi } from './uygulama-asistan.js';

export const kac = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const durumRengi = (durum) => `var(--${durum})`;
export const riskRengi = (g) => (g.kirli ? 'var(--yuksek)' : `var(--${g.risk_seviyesi === 'dusuk' ? 'dusuk' : g.risk_seviyesi === 'yuksek' ? 'yuksek' : 'orta'})`);
const TUR_ADI = { okul: 'okul', hastane: 'hastane', anaokulu: 'anaokulu' };

export function gunSecici(gunler, secili) {
  return `<div class="gunler" role="radiogroup" aria-label="Gün seçimi">${gunler.map((g) => `
    <button class="gun${g.i === secili ? ' secili' : ''}" data-gun="${g.i}" type="button" role="radio" aria-checked="${g.i === secili}">
      ${g.kirli ? '<span class="alarm-rozet">ALARM</span>' : ''}
      <div class="ad">${kac(g.ad)}</div><div class="tarih">${tarihUzun(g.hedef_tarihi)}</div>
      <div class="deger">${sayi(g.tahmin_pm10)}<small>µg/m³</small></div>
      <div class="ihtimal"><span class="nokta" style="--r:${riskRengi(g)}"></span>aşım ${yuzde(g.asim_olasiligi)}</div>
    </button>`).join('')}</div>`;
}

export function sayacHtml(v, dugme = '') {
  const kirli = v.isler.filter((is) => v.gunler[is.gun].kirli).length;
  return `<div class="sayac${kirli ? '' : ' temiz'}"><b>${kirli}</b><span>${v.isler.length} örnek işten ${kirli ? `${kirli}'${kirli === 1 ? 'i' : 'si'} kirli güne denk geliyor` : 'hiçbiri kirli güne denk gelmiyor'}</span>${dugme}</div>`;
}

export function kanitSatiri(v, link = false) {
  const k = v.ucGun.istasyonlar.Erzincan;
  return `<div class="kanit-satir"><span>Geri test · kirli güne denk gelen iş</span>
    <b>${k.sabit_takvim.kirli_gune_denk_gelen_is}</b><span class="ok">→</span><b>${k.en_temiz_gun.kirli_gune_denk_gelen_is}</b>
    <span>(%${sayi(k.en_temiz_gun.azalma_yuzde)} azalma)</span>
    <small>${k.karar_gunu} karar günü, ${v.ucGun.donem.baslangic.slice(0, 4)}–${v.ucGun.donem.bitis.slice(0, 4)} · benzetim: her karar gününde bir iş varsayıldı${link ? ' · <button class="metin-dugme" data-sekme-git="kanit" type="button">Kanıtları gör</button>' : ''}</small></div>`;
}

const BRIFING_CUMLE = 2;
function nedenHtml(is, de) {
  const n = nedenBilgisi(is, de);
  return `<div class="neden${n.uygun ? ' uygun' : ''}"><div class="neden-cumle">${kac(n.cumle)}</div>
    <div class="rozetler">${n.rozetler.map((r) => `<span class="rozet">${kac(r)}</span>`).join('')}</div></div>`;
}
const ikiCumle = (m) => m.split(/(?<=[.!?])\s+/).slice(0, BRIFING_CUMLE).join(' ');

function asistanKutusu(baslik, kimlik, metin, kaynak, soruVar, yeni = false) {
  const satirlar = (metin || '').split('\n').filter(Boolean);
  const govde = kimlik === 'brifing'
    ? `<p class="kisalt">${kac(ikiCumle(satirlar.join(' ')))}</p>`
    : kaynak === 'llm'
    ? `<div class="uzun">${satirlar.map((s) => `<p>${kac(s)}</p>`).join('')}</div><button class="metin-dugme" data-eylem="genislet" type="button">Devamını göster</button>`
    : `<ul class="gerekce">${satirlar.map((s) => `<li>${kac(s)}</li>`).join('')}</ul>`;
  return `<section class="asistan${yeni ? ' yeni' : ''}${kimlik === 'brifing' ? ' brifing' : ''}" data-asistan="${kimlik}">
    <div class="asistan-ust"><span class="ai">AI</span>OVA Asistan · ${baslik}<small>${kaynak === 'llm' ? 'dil modeli' : 'kural tabanlı'}</small></div>
    <div class="asistan-govde">${govde}</div>
    ${soruVar ? `<form data-soru-formu="${kimlik}"><input name="soru" type="text" placeholder="Bu iş hakkında soru sorun…" autocomplete="off" aria-label="Asistana soru"><button class="dugme" type="submit">Sor</button></form><div class="not" data-soru-cevap="${kimlik}"></div>` : ''}
  </section>`;
}

/* ---------- Özet ---------- */
export function ozetHtml(v, d, asistan) {
  const ana = v.tahmin.istasyonlar.find((i) => i.rol === 'ana');
  const olcum = v.guncel.istasyonlar.find((i) => i.rol === 'ana');
  const g0 = v.gunler[0];
  return `
    <p class="not cozum" style="font-size:12.5px;color:var(--soluk)">Şehirde açık havada yapılan her işin gününü ve saatini hava tahminine göre seçer.</p>
    <div class="kutular">
      <div class="kutu"><div class="k-etiket">${kac(g0.ad)} tahmini</div><div class="k-deger">${sayi(g0.tahmin_pm10)}<small>µg/m³</small></div>
        <div class="k-alt">aşım ${yuzde(g0.asim_olasiligi)} · sınır ${sayi(v.esik)}</div></div>
      <div class="kutu"><div class="k-etiket">Son ölçüm</div><div class="k-deger">${olcum.olcumler.PM10 == null ? '—' : sayi(olcum.olcumler.PM10)}<small>µg/m³</small></div>
        <div class="k-alt">${kac(ana.istasyon_adi)} · ${zamanYaz(olcum.olcum_zamani)}</div></div>
    </div>
    <div class="bolum-baslik"><span>Önümüzdeki üç gün</span><small>ana istasyon · ${zamanYaz(v.tahmin.karar_zamani)} kararı</small></div>
    ${gunSecici(v.gunler, d.gun)}
    ${sayacHtml(v, '<button class="dugme" data-sekme-git="plan" type="button">Planı aç</button>')}
    ${asistanKutusu('günün brifingi', 'brifing', asistan.metin, asistan.kaynak, false, asistan.yeni)}
    ${kanitSatiri(v, true)}`;
}

/* ---------- Harita: iş listesi ---------- */
export function isListesiHtml(v, d) {
  const satirlar = v.isler.map((is, i) => {
    const de = v.degerler[i], g = v.gunler[is.gun];
    const baska = is.gun !== d.gun;
    return `<button class="is-satir${d.seciliIs === is.no ? ' secili' : ''}${baska ? ' baska-gun' : ''}" data-is="${is.no}" type="button">
      <span class="is-no" style="--r:${durumRengi(de.durum)}">${is.no}</span>
      <span style="min-width:0"><div class="is-ad">${kac(is.tur)}</div><div class="is-alt">${kac(g.kisa)} ${saatYaz(is.saat)} · ${kac(is.cadde)}</div></span>
      <span class="durum-hap" style="--r:${durumRengi(de.durum)}">${kac(de.kisa)}</span>
    </button>`;
  }).join('');
  return `
    ${gunSecici(v.gunler, d.gun)}
    <div class="bolum-baslik"><span>İşler <span class="etiket-ornek">örnek</span></span><small>örnek iş listesi · cadde adları OSM</small></div>
    <div class="isler">${satirlar}</div>
    <p class="not">Bir işe tıklayın: haritada alanı açılır, gerekçe ve öneri görünür. Soluk satırlar başka güne planlı.</p>`;
}

/* ---------- Harita: iş ayrıntısı (tek kart) ---------- */
export function isAyrintiHtml(v, d, is, de, asistan) {
  const karsilastir = v.gunler.map((g) => `
    <div class="k-satir${g.i === is.gun ? ' planli' : ''}${g.i === de.yeniGun && de.durum !== 'uygun' ? ' oneri-gun' : ''}">
      <span class="g-ad">${kac(g.ad)}${g.i === is.gun ? ' <em class="etk">planlı</em>' : ''}${g.i === de.yeniGun && de.durum !== 'uygun' ? ' <em class="etk oneri">öneri</em>' : ''}<small>${sayi(g.tahmin_pm10)} µg/m³ · ${tarihKisa(g.hedef_tarihi)}</small></span>
      <span class="cubuk"><i style="width:${puan(g.asim_olasiligi)}%;--r:${riskRengi(g)}"></i><span class="esik" style="left:${puan(v.alarmEsigi)}%" title="alarm eşiği ${yuzde(v.alarmEsigi)}"></span></span>
      <span class="yuz">${yuzde(g.asim_olasiligi)}</span>
    </div>`).join('');
  const planliYazi = `${v.gunler[is.ilkGun].ad} ${saatAraligi(is.ilkSaat, is.sure)}`;
  const yeniYazi = `${v.gunler[de.yeniGun].ad} ${saatAraligi(de.yeniSaat, is.sure)}`;
  let oneri;
  if (is.karar === 'tasindi') {
    oneri = `<div class="oneri-kutu" style="--r:var(--uygun)"><div class="baslik"><s>${kac(planliYazi)}</s> → ${kac(v.gunler[is.gun].ad)} ${saatAraligi(is.saat, is.sure)}</div>
      <div class="not">İş taşındı; toz bulutu kalktı.</div><div class="dugme-satir"><button class="dugme" data-eylem="geri" type="button">Geri al</button></div></div>`;
  } else if (de.durum === 'uygun') {
    oneri = `<div class="oneri-kutu" style="--r:var(--uygun)"><div class="baslik">Planlı gün ve saat uygun</div>
      <div class="not">${kac(v.gunler[is.gun].ad)} ${saatAraligi(is.saat, is.sure)} · değişiklik önerilmiyor.</div></div>`;
  } else if (is.karar === 'kalsin') {
    oneri = `<div class="oneri-kutu" style="--r:var(--${de.durum})"><div class="baslik">Yerinde bırakıldı</div>
      <div class="not">Öneri: ${kac(yeniYazi)}.</div><div class="dugme-satir"><button class="dugme" data-eylem="geri" type="button">Geri al</button><button class="dugme ana" data-eylem="tasi" type="button">Yine de taşı</button></div></div>`;
  } else if (de.durum === 'ertele') {
    oneri = `<div class="oneri-kutu" style="--r:var(--ertele)"><div class="baslik">Ertele</div>
      <div class="not">Üç günlük ufukta belirgin biçimde temiz gün yok.</div><div class="dugme-satir"><button class="dugme" data-eylem="kalsin" type="button">Yerinde kalsın</button></div></div>`;
  } else {
    oneri = `<div class="oneri-kutu" style="--r:var(--tasi)"><div class="baslik">${kac(v.gunler[is.gun].ad)} ${saatYaz(is.saat)} yerine ${de.yeniGun === is.gun ? '' : `${kac(v.gunler[de.yeniGun].ad)} `}${saatYaz(de.yeniSaat)}</div>
      <div class="dugme-satir"><button class="dugme ana" data-eylem="tasi" type="button">Taşı</button><button class="dugme" data-eylem="kalsin" type="button">Yerinde kalsın</button></div></div>`;
  }
  const yakin = is.yakinlar.length
    ? `<div class="yakin"><span>${ETKI_YARICAPI_M} m içinde (OSM):</span>${is.yakinlar.slice(0, 3).map((h) => `<span><b>${kac(h.ad)}</b> · ${TUR_ADI[h.tur]} · ${sayi(h.mesafe)} m</span>`).join('')}</div>`
    : `<div class="yakin"><span>${ETKI_YARICAPI_M} m içinde OSM'de kayıtlı okul veya hastane yok.</span></div>`;
  return `
    <button class="metin-dugme geri" data-eylem="liste" type="button"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>İş listesi</button>
    <div class="ayrinti-ust">
      <h2><span class="is-no" style="--r:${durumRengi(de.durum)}">${is.no}</span>${kac(is.tur)} <span class="etiket-ornek">örnek</span></h2>
      <span class="cadde">${kac(is.cadde)} · ${sayi(is.uzunluk)} m yol parçası</span>
      <span class="cadde">Planlı: ${kac(v.gunler[is.gun].ad)} ${tarihUzun(v.gunler[is.gun].hedef_tarihi)} · ${saatAraligi(is.saat, is.sure)}</span>
    </div>
    ${nedenHtml(is, de)}
    <div class="bolum-baslik"><span>Üç gün karşılaştırması</span><small>sınırı aşma ihtimali</small></div>
    <div class="karsilastirma">${karsilastir}</div>
    ${asistanKutusu('gerekçe', `is-${is.no}`, asistan.metin || isGerekcesi(is, de).join('\n'), asistan.kaynak, false, asistan.yeni)}
    ${oneri}
    ${yakin}`;
}

/* OVA uygulaması – Asistan sekmesi: mesaj balonlu sohbet.
 * Cevap önce dil modeli servisinden istenir; servis yoksa / hazır değilse / yedek derse hazır sorulara
 * veriden şablonla üretilen yerel cevap verilir ("çevrimdışı yanıt"), serbest soruda servis yok denir.
 * Her cevabın altında "Dayanak" satırı: istemcinin gönderdiği veriden ilgili sayılar.
 */
import { yuzde, sayi, saatYaz, saatAraligi, tarihUzun, profilDegeri, saatOnerisi, KIS_KACINILACAK_SAATLER, OGLEDEN_SONRA_BAS, MESAI_BITIS } from './uygulama-veri.js';
import { isGerekcesi } from './uygulama-asistan.js';
import { kac } from './uygulama-panel.js';

export const HAZIR_SORULAR = [
  { id: 'ertele', metin: 'Yarın hangi işleri ertelemeliyim?' },
  { id: 'temiz', metin: 'Bu hafta en temiz gün hangisi?' },
  { id: 'asfalt', metin: 'Asfalt kazımayı neden taşımalıyım?' },
  { id: 'kazi', metin: 'Kazıyı saat kaçta yapmalıyım?' },
];
const GUN_MS = 86400000;

const gunEtiketi = (g) => `${g.ad} ${yuzde(g.asim_olasiligi)}`;
const isBul = (v, kosul) => { const i = v.isler.findIndex(kosul); return i < 0 ? null : { is: v.isler[i], de: v.degerler[i] }; };

function yarinIndeksi(v) {
  const bugun = v.guncel.istasyonlar.find((i) => i.rol === 'ana').olcum_zamani.slice(0, 10);
  const yarin = new Date(Date.parse(`${bugun}T12:00:00Z`) + GUN_MS).toISOString().slice(0, 10);
  const i = v.gunler.findIndex((g) => g.hedef_tarihi === yarin);
  return i < 0 ? 0 : i;
}

/* Hazır sorular için veriden üretilen yerel cevaplar */
export function yerelCevap(id, v) {
  const temiz = v.gunler.reduce((a, g) => (g.asim_olasiligi < a.asim_olasiligi ? g : a));
  if (id === 'ertele') {
    const y = v.gunler[yarinIndeksi(v)];
    const sorunlu = v.isler.map((is, i) => ({ is, de: v.degerler[i] })).filter((x) => x.is.gun === y.i && x.de.durum !== 'uygun');
    const metin = sorunlu.length
      ? `Yarın (${y.ad}, ${tarihUzun(y.hedef_tarihi)}) sınırı aşma ihtimali ${yuzde(y.asim_olasiligi)}${y.kirli ? ', alarm eşiğinin üstünde' : ''}. ` +
        `Taşınması önerilen işler: ${sorunlu.map((x) => `${x.is.tur} (${x.is.cadde}) → ${v.gunler[x.de.yeniGun].ad} ${saatYaz(x.de.yeniSaat)}`).join('; ')}.`
      : `Yarın (${y.ad}) için planlı örnek işlerde taşıma önerisi yok; aşım ihtimali ${yuzde(y.asim_olasiligi)}.`;
    return { metin, dayanak: `${gunEtiketi(y)} · ${gunEtiketi(temiz)} · ana istasyon tahmini`, isNo: sorunlu[0]?.is.no ?? null };
  }
  if (id === 'temiz') {
    const digerleri = v.gunler.filter((g) => g !== temiz).map((g) => `${g.ad} ${sayi(g.tahmin_pm10)} µg/m³ (${yuzde(g.asim_olasiligi)})`).join(', ');
    return {
      metin: `Tahmin üç günü kapsıyor. En temiz gün ${temiz.ad} ${tarihUzun(temiz.hedef_tarihi)}: ${sayi(temiz.tahmin_pm10)} µg/m³, sınırı aşma ihtimali ${yuzde(temiz.asim_olasiligi)}. Diğerleri: ${digerleri}.`,
      dayanak: `${v.gunler.map(gunEtiketi).join(' · ')} · ana istasyon tahmini`, isNo: null,
    };
  }
  if (id === 'asfalt') {
    const x = isBul(v, (is) => is.tur.startsWith('Asfalt'));
    if (!x) return { metin: 'Örnek iş listesinde asfalt kazıma yok.', dayanak: '', isNo: null };
    const g = v.gunler[x.is.gun];
    return {
      metin: isGerekcesi(x.is, x.de).join(' '),
      dayanak: `${gunEtiketi(g)} · ${saatAraligi(x.is.saat, x.is.sure)} kış ort. ${sayi(x.de.planliSaatOrt)} µg/m³ · ${x.is.cadde}`, isNo: x.is.no,
    };
  }
  if (id === 'kazi') {
    const x = isBul(v, (is) => /kazı/i.test(is.tur) && !is.tur.startsWith('Asfalt')) || isBul(v, (is) => /kazı/i.test(is.tur));
    if (!x) return { metin: 'Örnek iş listesinde kazı işi yok.', dayanak: '', isNo: null };
    const sabahEnKotu = KIS_KACINILACAK_SAATLER.reduce((a, h) => (profilDegeri(v.gunIci, h) > profilDegeri(v.gunIci, a) ? h : a));
    const o = saatOnerisi(v.gunIci, x.is.sure);
    return {
      metin: `Kışın ${saatYaz(KIS_KACINILACAK_SAATLER[0])}–${saatYaz(KIS_KACINILACAK_SAATLER.at(-1))} arası en kirli sabah saatleri; ${saatYaz(sabahEnKotu)}'da kış ortalaması ${sayi(profilDegeri(v.gunIci, sabahEnKotu))} µg/m³. ` +
        `${x.is.tur} (${x.is.cadde}, ${x.is.sure} saat) için ${saatYaz(OGLEDEN_SONRA_BAS)}–${saatYaz(MESAI_BITIS)} arasındaki en temiz pencere ${o ? `${saatAraligi(o.saat, x.is.sure)} (ortalama ${sayi(o.ort)} µg/m³)` : 'bulunamadı'}. Bu bir kış ortalamasıdır, o güne özel saatlik tahmin değildir.`,
      dayanak: `${saatYaz(sabahEnKotu)} → ${sayi(profilDegeri(v.gunIci, sabahEnKotu))} · ${o ? `${saatYaz(o.saat)}–${saatYaz(o.saat + x.is.sure)} → ${sayi(o.ort)}` : ''} µg/m³ · kış ortalaması (resmî ölçüm)`, isNo: x.is.no,
    };
  }
  return null;
}

/* Dil modeli cevabından dayanak ve vurgulanacak iş */
export function cevapCozumle(metin, v) {
  const kucuk = metin.toLocaleLowerCase('tr-TR');
  const gunler = v.gunler.filter((g) => kucuk.includes(g.ad.toLocaleLowerCase('tr-TR')));
  const saatler = [...new Set((metin.match(/\b([01]\d|2[0-3]):00\b/g) || []))].slice(0, 2);
  const parcalar = [...(gunler.length ? gunler : v.gunler).map(gunEtiketi), 'ana istasyon tahmini'];
  for (const s of saatler) parcalar.push(`${s} kış ort. ${sayi(profilDegeri(v.gunIci, Number(s.slice(0, 2))))} µg/m³`);
  const is = v.isler.find((x) => kucuk.includes(x.cadde.toLocaleLowerCase('tr-TR')) || kucuk.includes(x.tur.toLocaleLowerCase('tr-TR')));
  return { dayanak: parcalar.join(' · '), isNo: is?.no ?? null };
}

export function sohbetHtml(s) {
  const balonlar = s.mesajlar.map((m) => m.kim === 'ben'
    ? `<div class="balon ben">${kac(m.metin)}</div>`
    : `<div class="balon o"><div>${kac(m.metin)}</div>${m.dayanak ? `<div class="dayanak">Dayanak: ${kac(m.dayanak)}</div>` : ''}${m.cevrimdisi ? '<div class="dayanak">çevrimdışı yanıt · veriden kural tabanlı</div>' : ''}</div>`).join('');
  return `
    <div class="hazir-sorular">${HAZIR_SORULAR.map((q) => `<button class="soru-hap" data-hazir="${q.id}" type="button"${s.yaziyor ? ' disabled' : ''}>${kac(q.metin)}</button>`).join('')}</div>
    <div class="mesajlar" id="mesajlar">
      ${s.mesajlar.length ? '' : '<div class="balon o"><div>Merhaba. Üç günlük tahmin, örnek iş listesi, gün içi profil ve geri test sonuçları üzerinden soru sorabilirsiniz. Yalnızca bu verilerden konuşurum.</div></div>'}
      ${balonlar}
      ${s.yaziyor ? '<div class="balon o yaziyor"><span></span><span></span><span></span><em>yazıyor…</em></div>' : ''}
    </div>
    <form class="sohbet-form" data-sohbet-formu>
      <input name="soru" type="text" maxlength="300" placeholder="Bir soru yazın…" autocomplete="off" aria-label="Asistana soru" value="${kac(s.taslak || '')}">
      <button class="dugme ana" type="submit"${s.yaziyor ? ' disabled' : ''}>Gönder</button>
    </form>
    <div class="not">${s.servisVar ? 'Dil modeli bağlı · cevaplar yalnızca gönderilen veriye dayanır.' : 'Dil modeli servisine ulaşılamıyor: hazır sorular veriden kural tabanlı yanıtlanır.'}</div>`;
}

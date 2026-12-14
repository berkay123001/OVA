/* OVA uygulaması – alt zaman çizelgesi: ana istasyonun kış ortalaması gün içi PM10 profili (resmî ölçüm)
 * + saat kaydırıcısı + seçili güne planlı örnek işlerin saat blokları. O güne özel saatlik tahmin DEĞİLDİR.
 */
import { saatYaz, sayi, profilDegeri, KIS_KACINILACAK_SAATLER, kisMi } from './uygulama-veri.js';
import { durumRengi } from './uygulama-panel.js';

const ETIKET_ARALIGI = 3;
const UST_PAY = 1.12;
const BLOK_Y = 13;
const ALT_Y = 14;

export function cizelgeKur(kok, { saatDegisti }) {
  kok.innerHTML = `
    <div class="cz-ust">
      <span class="baslik">Gün içi PM10<small>kış ortalaması (resmî ölçüm) · o güne özel saatlik tahmin değil</small></span>
      <span class="cz-okuma"></span>
    </div>
    <div class="cz-alan"><svg aria-hidden="true"></svg><input type="range" min="0" max="23" step="1" aria-label="Saat seçimi"></div>`;
  const svg = kok.querySelector('svg'), okuma = kok.querySelector('.cz-okuma'), girdi = kok.querySelector('input');
  girdi.addEventListener('input', () => saatDegisti(Number(girdi.value)));
  let son = null;

  function ciz(v, d) {
    son = { v, d };
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H) return;
    girdi.value = String(d.saat);
    const prof = v.gunIci.saatler, enCok = Math.max(...prof.map((s) => s.pm10_ort)) * UST_PAY;
    const grafikH = H - BLOK_Y - ALT_Y, sw = W / 24;
    const y = (deger) => grafikH - (deger / enCok) * grafikH;
    const kis = kisMi(v.gunIci, v.gunler[d.gun].hedef_tarihi);
    const kacin = kis ? KIS_KACINILACAK_SAATLER : [];
    let s = '';
    if (kacin.length) {
      const x0 = kacin[0] * sw, x1 = (kacin.at(-1) + 1) * sw;
      s += `<rect x="${x0}" y="0" width="${x1 - x0}" height="${grafikH}" fill="rgba(200,69,46,0.07)" rx="4"/>`;
      s += `<text x="${(x0 + x1) / 2}" y="10" style="fill:var(--ertele)" font-size="10" text-anchor="middle">açık hava işine uygun değil</text>`;
    }
    for (const p of prof) {
      const ust = p.pm10_ort > v.esik;
      const sec = p.saat === d.saat;
      s += `<rect x="${p.saat * sw + sw * 0.18}" y="${y(p.pm10_ort)}" width="${sw * 0.64}" height="${grafikH - y(p.pm10_ort)}" rx="2.5"
        fill="${ust ? '#c98a24' : '#8a9894'}" opacity="${sec ? 1 : 0.5}"/>`;
    }
    s += `<line x1="0" x2="${W}" y1="${y(v.esik)}" y2="${y(v.esik)}" style="stroke:var(--soluk)" stroke-dasharray="3 4"/>`;
    s += `<text x="${W - 2}" y="${y(v.esik) - 4}" style="fill:var(--soluk)" font-size="10" text-anchor="end">sınır ${sayi(v.esik)}</text>`;
    /* seçili güne planlı işlerin saat blokları */
    v.isler.forEach((is, i) => {
      if (is.gun !== d.gun) return;
      const de = v.degerler[i], secili = d.seciliIs === is.no;
      const x = is.saat * sw + 1, w = is.sure * sw - 2;
      s += `<rect x="${x}" y="${grafikH + 2}" width="${w}" height="${BLOK_Y - 4}" rx="4" fill="${durumRengi(de.durum)}" opacity="${secili ? 1 : 0.55}"/>`;
      s += `<text x="${x + 5}" y="${grafikH + BLOK_Y - 4.5}" fill="#fff" font-size="8.5" font-weight="700">${is.no}</text>`;
    });
    for (let h = 0; h < 24; h += ETIKET_ARALIGI) {
      s += `<text x="${h * sw + sw / 2}" y="${H - 2}" style="fill:var(--silik)" font-size="10" text-anchor="middle">${saatYaz(h)}</text>`;
    }
    const cx = d.saat * sw + sw / 2;
    s += `<line x1="${cx}" x2="${cx}" y1="0" y2="${grafikH + BLOK_Y}" style="stroke:var(--yazi)" stroke-width="1.5"/>`;
    s += `<circle cx="${cx}" cy="${y(profilDegeri(v.gunIci, d.saat))}" r="4" style="fill:var(--yazi)"/>`;
    svg.innerHTML = s;

    const deger = profilDegeri(v.gunIci, d.saat);
    const kotu = kacin.includes(d.saat);
    const calisan = v.isler.filter((is) => is.gun === d.gun && d.saat >= is.saat && d.saat < is.saat + is.sure).length;
    okuma.innerHTML = `<b>${saatYaz(d.saat)}</b> · ${sayi(deger)} µg/m³ · ` +
      `<span style="color:${kotu ? 'var(--ertele)' : deger > v.esik ? 'var(--tasi)' : 'var(--uygun)'}">${kotu ? 'açık hava işine uygun değil' : deger > v.esik ? 'ortalama sınırın üstünde' : 'uygun'}</span>` +
      (calisan ? ` · bu saatte ${calisan} örnek iş` : '');
  }

  addEventListener('resize', () => { if (son) ciz(son.v, son.d); });
  return { ciz };
}

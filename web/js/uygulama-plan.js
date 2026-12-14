/* OVA uygulaması – Plan (üç günlük iş çizelgesi) ve Kanıt (geçmiş başarım galerisi) sekmeleri. */
import { yuzde, tarihKisa, saatYaz, puan, KIS_KACINILACAK_SAATLER } from './uygulama-veri.js';
import { kac, durumRengi, sayacHtml, kanitSatiri } from './uygulama-panel.js';
import { kanitGrafikleri, kanitTarihi, KANIT_GRAFIK_LISTESI } from './kanit-grafik.js';
import { tarihUzun } from './kanit-svg.js';

/* Kanıt grafikleri artık seçili karar gününe göre geri test verisinden o an çiziliyor (kanit-grafik.js).
 * Bu liste yalnızca sıra ve sayı içindir: uygulama-ana.js ?kanit=0..n-1 parametresini buna göre sınırlar. */
export const KANIT_GRAFIKLERI = KANIT_GRAFIK_LISTESI;

export function planHtml(v) {
  const bekleyen = v.isler.filter((is, i) => v.degerler[i].durum === 'tasi' && is.karar !== 'tasindi').length;
  const degisti = v.isler.some((is) => is.gun !== is.ilkGun || is.saat !== is.ilkSaat || is.karar);
  const basliklar = v.gunler.map((g) => `<th class="${g.kirli ? 'kirli' : ''}">${kac(g.kisa)} ${tarihKisa(g.hedef_tarihi)}<small>aşım ${yuzde(g.asim_olasiligi)}${g.kirli ? ' · alarm' : ''}</small></th>`).join('');
  const satirlar = v.isler.map((is, i) => {
    const de = v.degerler[i];
    const hucreler = v.gunler.map((g) => {
      const burada = g.i === is.gun;
      const sinif = `hucre${burada ? ' dolu' : ''}${g.kirli ? ' kirli-sutun' : ''}`;
      const icerik = burada ? `<span>${saatYaz(is.saat)}<small>${kac(de.kisa)}</small></span>` : '';
      const baslik = burada ? `${is.tur}: ${g.ad} ${saatYaz(is.saat)} · haritada aç` : `${g.ad} gününe taşı`;
      return `<td><button class="${sinif}" style="--r:${durumRengi(de.durum)}" data-hucre="${is.no}:${g.i}" type="button" title="${kac(baslik)}">${icerik}</button></td>`;
    }).join('');
    return `<tr><td class="is-hucre"><div class="is-ad">${is.no} · ${kac(is.tur)}</div><div class="is-alt">${kac(is.cadde)}</div></td>${hucreler}</tr>`;
  }).join('');
  const sabah = `${saatYaz(KIS_KACINILACAK_SAATLER[0])}–${saatYaz(KIS_KACINILACAK_SAATLER.at(-1))}`;
  return `
    ${sayacHtml(v)}
    <div class="dugme-satir">
      <button class="dugme ana" data-eylem="uygula" type="button"${bekleyen ? '' : ' disabled'}>Önerileri uygula${bekleyen ? ` (${bekleyen})` : ''}</button>
      <button class="dugme" data-eylem="sifirla" type="button"${degisti ? '' : ' disabled'}>Planı sıfırla</button>
    </div>
    <table class="plan-tablo">
      <thead><tr><th>İş <span class="etiket-ornek">örnek</span></th>${basliklar}</tr></thead>
      <tbody>${satirlar}</tbody>
    </table>
    <p class="not"><b>Kural:</b> en temiz gün, planlı günden en az ${puan(v.tasimaEsigi)} puan daha düşük aşım ihtimali taşıyorsa iş oraya alınır; kışın ${sabah} arası açık hava işi öğleden sonraya alınır. Boş hücreye tıklayarak işi elle taşıyabilirsiniz.</p>`;
}

/* kaynak: { geriTest, tarih } — tarih: geçmiş seçiliyse o gün, değilse bugünün karar tarihi */
export function kanitHtml(v, secili, { geriTest, tarih } = {}) {
  if (!geriTest) return `${kanitSatiri(v)}<div class="kanit-yukleniyor">Geri test verisi yükleniyor…</div>`;
  const grafikler = kanitGrafikleri({ geriTest, gunIci: v.gunIci, ucGun: v.ucGun, tarih, esik: v.esik });
  if (!grafikler.length) return `${kanitSatiri(v)}<div class="kanit-yukleniyor">Geri testte kayıt bulunamadı.</div>`;
  const i = Math.min(Math.max(0, secili), grafikler.length - 1), g = grafikler[i];
  const k = kanitTarihi(geriTest, tarih);
  const gun = k.tam ? `<b>${tarihUzun(k.kullanilan)}</b> 16:00 kararına göre çizildi`
    : `<b>${tarihUzun(k.kullanilan)}</b> 16:00 kararına göre çizildi (seçilen ${tarihUzun(tarih)} geri testte yok, en yakın gün)`;
  return `
    ${kanitSatiri(v)}
    <div class="kanit-ust"><div class="galeri-baslik">${kac(g.baslik)}</div><div class="kanit-gun">${gun}</div></div>
    <figure class="kanit-cizim" data-kanit-grafik="${kac(g.id)}">${g.svg}</figure>
    <div class="galeri-alt">${kac(g.alt)}</div>
    <div class="kg-kucukler">${grafikler.map((x, j) => `<button class="kg-kucuk${j === i ? ' secili' : ''}" data-kanit="${j}" type="button" title="${kac(x.baslik)}" aria-pressed="${j === i}"><div class="kg-kucuk-resim" aria-hidden="true">${x.svg}</div><span>${kac(KANIT_GRAFIK_LISTESI[j]?.kisa ?? x.baslik)}</span></button>`).join('')}</div>`;
}

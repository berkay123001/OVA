/* OVA uygulaması – Plan (üç günlük iş çizelgesi) ve Kanıt (geçmiş başarım galerisi) sekmeleri. */
import { yuzde, tarihKisa, saatYaz, puan, KIS_KACINILACAK_SAATLER } from './uygulama-veri.js';
import { kac, durumRengi, sayacHtml, kanitSatiri } from './uygulama-panel.js';

/* Grafikler sunum/grafikler'den kopyalandı; başlık ve alt yazılar grafiklerin kendisindekiyle aynıdır */
export const KANIT_GRAFIKLERI = [
  { dosya: 'gorsel/kanit/4-is-planlama.png', baslik: 'İşi üç günden en temizine koymak', alt: 'Erzincan ana istasyon · 640 karar günü, 2025–2026 · benzetim: her gün bir iş varsayıldı' },
  { dosya: 'gorsel/kanit/1-hata.png', baslik: 'Model, basit yöntemlerden daha az yanılıyor', alt: 'Erzincan ana istasyon · 653 gün geri test · karar saati 16:00' },
  { dosya: 'gorsel/kanit/2-guvenilirlik.png', baslik: 'Model "kirli olacak" dediğinde gerçekten kirli oluyor', alt: 'Erzincan ana istasyon · yarın tahmini · sınır 50 µg/m³' },
  { dosya: 'gorsel/kanit/3-gecen-kis.png', baslik: 'Geçen kış: tahmin ile gerçek ölçüm', alt: 'Erzincan ana istasyon · Kasım 2025 – Şubat 2026 · 120 gün' },
  { dosya: 'gorsel/kanit/5-gun-ici.png', baslik: 'Kışın kirlilik gün içinde neredeyse iki kat değişiyor', alt: 'Erzincan ana istasyon · saatlik resmî ölçüm, 2023–2026 · kış: Kasım–Mart, yaz: Haziran–Ağustos' },
];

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
      const baslik = burada ? `${is.tur}: ${g.ad} ${saatYaz(is.saat)}` : `${g.ad} gününe taşı`;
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

export function kanitHtml(v, secili) {
  const g = KANIT_GRAFIKLERI[secili] || KANIT_GRAFIKLERI[0];
  return `
    ${kanitSatiri(v)}
    <div class="galeri-baslik">${kac(g.baslik)}</div>
    <figure class="galeri-ana"><img src="${g.dosya}" alt="${kac(g.baslik)}"></figure>
    <div class="galeri-alt">${kac(g.alt)}</div>
    <div class="kanit-kucukler kucukler">${KANIT_GRAFIKLERI.map((k, i) => `<button class="kanit-kucuk${i === secili ? ' secili' : ''}" data-kanit="${i}" type="button" title="${kac(k.baslik)}"><img src="${k.dosya}" alt=""></button>`).join('')}</div>`;
}

/* OVA – Kanıt grafikleri için küçük SVG ve biçim yardımcıları. Saf: DOM yok, Node'da da çalışır.
 * Renk ve çizgi kalınlığı css/kanit.css'teki kg- sınıflarından gelir; öğelerdeki öznitelikler yalnızca CSS yokken yedektir. */

export const kac = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yuvarla = (x) => Math.round(x * 10) / 10;

/* ---------- Biçim (Türkçe) ---------- */
export const sayiYaz = (x, ondalik = 0) => (x == null || !Number.isFinite(x) ? '–'
  : x.toLocaleString('tr-TR', { minimumFractionDigits: ondalik, maximumFractionDigits: ondalik }));
export const yuzdeYaz = (p) => `%${Math.round(p * 100)}`;
const tarihNesnesi = (t) => new Date(`${t}T12:00:00Z`);
export const tarihUzun = (t) => tarihNesnesi(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const tarihOrta = (t) => tarihNesnesi(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
export const tarihKisa = (t) => tarihNesnesi(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const ayAdi = (t) => tarihNesnesi(t).toLocaleDateString('tr-TR', { month: 'long', timeZone: 'UTC' });
export const saatYaz = (h) => `${String(h).padStart(2, '0')}:00`;

/* ---------- Tarih hesabı ---------- */
export const gunNo = (t) => Math.round(tarihNesnesi(t).getTime() / 864e5);
export const gunEkle = (t, n) => new Date(tarihNesnesi(t).getTime() + n * 864e5).toISOString().slice(0, 10);
export const yilinGunu = (t) => gunNo(t) - gunNo(`${t.slice(0, 4)}-01-01`) + 1;
/* Yılın günü farkı, yıl başını aşarak (31 Aralık ile 1 Ocak arası 1 gün) */
export function mevsimFarki(a, b) {
  const f = Math.abs(yilinGunu(a) - yilinGunu(b));
  return Math.min(f, 365 - f);
}

/* ---------- Ölçek ve eksen ---------- */
export const olcek = (d0, d1, r0, r1) => (x) => yuvarla(r0 + ((x - d0) / (d1 - d0 || 1)) * (r1 - r0));
export function guzelAdim(enCok, hedefSayi = 5) {
  const kaba = enCok / hedefSayi, us = 10 ** Math.floor(Math.log10(kaba || 1));
  return [1, 2, 5, 10].map((k) => k * us).find((a) => a >= kaba) ?? us * 10;
}
export function cizgiler(enCok, hedefSayi = 5) {
  const adim = guzelAdim(enCok, hedefSayi);
  const ust = Math.ceil(enCok / adim) * adim;
  return { ust, degerler: Array.from({ length: Math.round(ust / adim) + 1 }, (_, i) => i * adim) };
}

/* ---------- SVG öğeleri ---------- */
const ipucu = (t) => (t ? `<title>${kac(t)}</title>` : '');
export const svgAc = (w, h, etiket, icerik) => `<svg class="kg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${kac(etiket)}" font-family="system-ui, sans-serif" font-size="11" fill="currentColor">${icerik}</svg>`;
export const cizgi = (x1, y1, x2, y2, sinif) => `<line class="${sinif}" x1="${yuvarla(x1)}" y1="${yuvarla(y1)}" x2="${yuvarla(x2)}" y2="${yuvarla(y2)}" stroke="currentColor"/>`;
export const metin = (x, y, s, sinif = 'kg-yazi', yasla = 'start') => `<text class="${sinif}" x="${yuvarla(x)}" y="${yuvarla(y)}" text-anchor="${yasla}">${kac(s)}</text>`;
export const yol = (d, sinif, dolu = false) => (d ? `<path class="${sinif}" d="${d}" fill="${dolu ? 'currentColor' : 'none'}"${dolu ? ' fill-opacity="0.12"' : ' stroke="currentColor"'}/>` : '');
export const daire = (x, y, r, sinif, baslik) => `<circle class="${sinif}" cx="${yuvarla(x)}" cy="${yuvarla(y)}" r="${r}">${ipucu(baslik)}</circle>`;
export const kutu = (x, y, w, h, sinif, baslik = '', rx = 0) => `<rect class="${sinif}" x="${yuvarla(x)}" y="${yuvarla(y)}" width="${yuvarla(Math.max(0, w))}" height="${yuvarla(Math.max(0, h))}" rx="${rx}">${ipucu(baslik)}</rect>`;
export const ucgen = (x, y, r, sinif, baslik) => `<path class="${sinif}" d="M${yuvarla(x - r)} ${yuvarla(y - r)}L${yuvarla(x + r)} ${yuvarla(y - r)}L${yuvarla(x)} ${yuvarla(y + r * 0.7)}Z">${ipucu(baslik)}</path>`;

/* Ardışık noktalardan çizgi; null değerde ve gün atlamasında kırılır. nk: [{ x, y, kopuk }] */
export function cizgiYolu(nk) {
  let d = '', acik = false;
  for (const n of nk) {
    if (n.y == null || n.kopuk) { acik = false; if (n.y == null) continue; }
    d += `${acik ? 'L' : 'M'}${yuvarla(n.x)} ${yuvarla(n.y)}`;
    acik = true;
  }
  return d;
}
/* Alt-üst bant: her kesintisiz parça ayrı kapalı çokgen. nk: [{ x, alt, ust, kopuk }] */
export function bantYolu(nk) {
  const parcalar = [];
  for (const n of nk) {
    if (n.alt == null || n.ust == null) { parcalar.push([]); continue; }
    if (n.kopuk || !parcalar.length) parcalar.push([]);
    parcalar.at(-1).push(n);
  }
  return parcalar.filter((p) => p.length > 1).map((p) => `M${p.map((n) => `${yuvarla(n.x)} ${yuvarla(n.ust)}`).join('L')}L${[...p].reverse().map((n) => `${yuvarla(n.x)} ${yuvarla(n.alt)}`).join('L')}Z`).join('');
}

/* Yatay ızgara ve sol eksen yazıları */
export function yIzgara(degerler, y, x0, x1, bicim = (v) => sayiYaz(v)) {
  return degerler.map((v) => `${cizgi(x0, y(v), x1, y(v), 'kg-izgara')}${metin(x0 - 5, y(v) + 3.5, bicim(v), 'kg-eksen', 'end')}`).join('');
}

/* Üstte yatay açıklama dizisi: [{ isaret, yazi }] isaret bir SVG parçası üreten (x, y) => string */
export function aciklama(ogeler, x, y) {
  let imlec = x;
  return ogeler.map((o) => {
    const parca = `${o.isaret(imlec, y)}${metin(imlec + 20, y + 4, o.yazi, 'kg-aciklama')}`;
    imlec += 30 + o.yazi.length * 6.1;
    return parca;
  }).join('');
}

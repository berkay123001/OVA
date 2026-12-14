/* OVA Karar Raporu – bölüm HTML üreticileri (saf işlevler; DOM'a dokunmaz).
 * Her sayı rapor verisinden (R) okunur ya da hesaplanır; metne basılan her dizge kac() ile kaçışlanır.
 */
import { tarihUzun, gunAdi, yuzde, sayi, zamanYaz } from './uygulama-veri.js';
import { kac } from './uygulama-panel.js';
import { KURUMLAR, esikKarnesi } from './uygulama-eylem.js';

export const tamTarih = (t) => `${tarihUzun(t)} ${t.slice(0, 4)}`;
const deger = (x, birim = ' µg/m³') => (x == null ? '—' : `${sayi(x)}${birim}`);

/* ---------- Sonuç: alarm × gerçekleşen ---------- */
export const SONUC = {
  yakalandi: { ad: 'Yakalandı', r: 'var(--uygun)' },
  bosa: { ad: 'Boşa uyarı', r: 'var(--tasi)' },
  kacti: { ad: 'Kaçırıldı', r: 'var(--ertele)' },
  gereksiz: { ad: 'Gerek yoktu', r: 'var(--silik)' },
};
export function sonucAnahtari(alarm, gercek, esik) {
  if (gercek == null) return null;
  const kirli = gercek > esik;
  if (alarm) return kirli ? 'yakalandi' : 'bosa';
  return kirli ? 'kacti' : 'gereksiz';
}
const rozet = (anahtar) => (anahtar ? `<span class="r-rozet" style="--r:${SONUC[anahtar].r}">${SONUC[anahtar].ad}</span>` : '—');

/* ---------- Kurumlar: gün başına devrede mi (ardışık kuralı yalnızca görünen üç gün içinde) ---------- */
export function kurumEtkin(k, gunler, i) {
  const ust = gunler.map((g) => g.asim_olasiligi >= k.esik);
  if (!ust[i]) return false;
  if (!k.ardisik) return true;
  let seri = 1;
  for (let j = i - 1; j >= 0 && ust[j]; j--) seri++;
  for (let j = i + 1; j < ust.length && ust[j]; j++) seri++;
  return seri >= k.ardisik;
}
export const devredekiler = (gunler, i) => KURUMLAR.filter((k) => kurumEtkin(k, gunler, i));

/* ---------- Başlık ---------- */
export function baslikHtml(R) {
  const satir = (ad, d) => `<div><dt>${kac(ad)}</dt><dd>${d}</dd></div>`;
  return `<header class="r-baslik">
    <div class="r-marka"><span class="r-logo">OVA</span><span>Erzincan PM10 erken uyarı</span></div>
    <h1>Karar Raporu · ${kac(tamTarih(R.kararTarihi))}</h1>
    <p class="r-alt">${kac(gunAdi(R.kararTarihi))}, saat ${kac(R.kararSaati)} kararı · ${R.gecmis ? 'geçmiş gün: modelin o gün verdiği gerçek karar ve sonra ölçülen değerler' : 'bugünün kararı'}</p>
    <dl class="r-kunye">
      ${satir('İstasyon', `${kac(R.istasyon.adi)} (${kac(R.istasyon.kodu)}) · ana istasyon`)}
      ${satir('Protokol', `${kac(R.protokol)} · eşik ${deger(R.esik)} · alarm ≥ ${yuzde(R.alarmEsigi)}`)}
      ${satir('Model', kac(R.modelAdi))}
      ${satir('Veri durumu', kac(R.veriDurumu))}
      ${satir('Veri dosyası üretimi', kac(zamanYaz(R.uretilme)))}
      ${satir('Rapor oluşturma', kac(R.raporZamani))}
    </dl>
  </header>`;
}

/* ---------- Yönetici özeti ---------- */
export const ozetIskeletHtml = () => `<section class="r-bolum" id="b-ozet"><h2>Yönetici özeti</h2>
  <p class="r-kaynak" id="ozet-kaynak">Asistan bekleniyor…</p><div class="r-ozet" id="ozet-metin"></div></section>`;

export function ozetDoldurHtml(sonuc) {
  const llm = sonuc.kaynak === 'llm';
  const paragraflar = String(sonuc.metin ?? '').split(/\n{2,}/).map((p) => `<p>${kac(p.trim())}</p>`).join('');
  return {
    kaynak: llm ? 'Yapay zekâ özeti (LLM) · sayılar aşağıdaki tablolardan; bir çelişkide tablo esastır' : 'Şablon metin: asistan servisi kapalı · cümleler bu rapordaki verilerden kuruldu',
    sinif: llm ? 'llm' : 'sablon',
    metin: paragraflar,
  };
}

/* Asistan kapalıyken kullanılacak, tamamen veriden kurulan özet */
export function sablonOzet(R) {
  const g = R.gunler;
  const etiket = (x) => `${x.ad} ${tarihUzun(x.hedef_tarihi)}`;
  const alarmli = g.filter((x) => x.alarm_verildi);
  const enYuksek = g.reduce((a, x) => (x.asim_olasiligi > a.asim_olasiligi ? x : a), g[0]);
  const cumleler = [`${tamTarih(R.kararTarihi)} ${R.kararSaati} kararı (${R.istasyon.adi} ana istasyonu): ` + (alarmli.length
    ? `${alarmli.map((x) => `${etiket(x)} (tahmin ${sayi(x.tahmin_pm10)} µg/m³, aşım ihtimali ${yuzde(x.asim_olasiligi)})`).join(', ')} için alarm var.`
    : `önümüzdeki günlerde alarm yok; en yüksek aşım ihtimali ${etiket(enYuksek)} için ${yuzde(enYuksek.asim_olasiligi)}.`)];
  const enCok = g.map((x, i) => ({ x, d: devredekiler(g, i) })).reduce((a, b) => (b.d.length > a.d.length ? b : a));
  cumleler.push(enCok.d.length
    ? `Örnek kurum eşiklerine göre en çok kurumun devrede olduğu gün ${etiket(enCok.x)}: ${enCok.d.map((k) => k.ad).join(', ')}.`
    : 'Örnek kurum eşiklerinin hiçbiri aşılmıyor.');
  if (R.gecmis) {
    const say = (a) => g.filter((x) => sonucAnahtari(x.alarm_verildi, x.gercek_pm10, R.esik) === a).length;
    const parca = Object.keys(SONUC).map((a) => [say(a), SONUC[a].ad.toLocaleLowerCase('tr-TR')]).filter(([n]) => n).map(([n, ad]) => `${n} gün ${ad}`);
    cumleler.push(`Gerçekleşen ölçümlere göre: ${parca.join(', ')}.`);
  }
  return cumleler.join(' ');
}

/* ---------- Üç günlük tahmin tablosu ---------- */
export function tabloHtml(R) {
  const satirlar = R.gunler.map((g) => `<tr${g.alarm_verildi ? ' class="alarmli"' : ''}>
    <td><b>+${g.ufuk_gun}</b> ${kac(g.ad)}</td><td>${kac(tamTarih(g.hedef_tarihi))}</td>
    <td class="say">${deger(g.tahmin_pm10)}</td><td class="say">${sayi(g.alt_sinir)}–${sayi(g.ust_sinir)}</td>
    <td class="say"><span class="r-cubuk" style="--p:${Math.round(g.asim_olasiligi * 100)}%;--r:${g.alarm_verildi ? 'var(--ertele)' : g.asim_olasiligi >= 0.3 ? 'var(--tasi)' : 'var(--uygun)'}"></span>${yuzde(g.asim_olasiligi)}</td>
    <td>${g.alarm_verildi ? '<span class="r-alarm">Alarm</span>' : 'Yok'}</td>
    ${R.gecmis ? `<td class="say">${deger(g.gercek_pm10)}</td><td>${rozet(sonucAnahtari(g.alarm_verildi, g.gercek_pm10, R.esik))}</td>` : ''}
  </tr>`).join('');
  return `<section class="r-bolum"><h2>Üç günlük tahmin</h2>
    <table class="r-tablo"><thead><tr><th>Gün</th><th>Tarih</th><th class="say">Tahmin</th><th class="say">Aralık (${yuzde(R.kapsamaHedef)})</th><th class="say">Aşım ihtimali</th><th>Alarm</th>
      ${R.gecmis ? '<th class="say">Gerçekleşen</th><th>Sonuç</th>' : ''}</tr></thead><tbody>${satirlar}</tbody></table>
    <p class="r-not">Tahmin: hedef günün günlük ortalama PM10 değeri (µg/m³). Aşım ihtimali: günlük ortalamanın ${deger(R.esik)} sınırını aşma olasılığı; ${yuzde(R.alarmEsigi)} ve üstünde alarm verilir.${R.gecmis ? ` Sonuç: alarm ve gerçekleşen değerin sınırla karşılaştırılması.` : ''}</p>
  </section>`;
}

/* ---------- Modelin gördüğü ---------- */
export function gorduguHtml(R) {
  const kutu = (ad, x, aciklama) => `<div class="r-kutu"><small>${kac(ad)}</small><b>${deger(x, '')}</b><span>µg/m³</span><em>${kac(aciklama)}</em></div>`;
  return `<section class="r-bolum"><h2>Modelin gördüğü</h2>
    <p class="r-not">Karar anında (${kac(tamTarih(R.kararTarihi))} ${kac(R.kararSaati)}) ana istasyonda ölçülmüş olan ve kıyas için kullanılan değerler.</p>
    <div class="r-kutular">
      ${kutu('Son 24 saat', R.kiyas.son24s, `karar saatine kadar, sınır ${sayi(R.esik)}`)}
      ${kutu('Dün', R.kiyas.dun, 'tamamlanmış dünkü günlük ortalama')}
      ${kutu('Son 7 gün', R.kiyas.son7g, 'tamamlanmış son yedi günün ortalaması')}
    </div></section>`;
}

/* ---------- Kurumlara öneri (eylem paketi) ---------- */
function kurumHucre(R, k, i) {
  const aktif = kurumEtkin(k, R.gunler, i);
  const g = R.gunler[i];
  const s = R.gecmis && !k.ardisik ? sonucAnahtari(aktif, g.gercek_pm10, R.esik) : null;
  return `<td class="${aktif ? 'devrede' : 'kapali'}">${aktif ? 'Devrede' : '—'}${s && s !== 'gereksiz' ? `<br>${rozet(s)}` : ''}</td>`;
}
function karneHucre(R, k, ufuk) {
  if (k.ardisik) return '<td class="say silik">—</td>';
  const c = esikKarnesi(R.gt, ufuk, k.esik, R.esik);
  return `<td class="say"><b>${c.yakalandi}</b> / ${c.bosa} / ${c.kacti}</td>`;
}
export function kurumHtml(R) {
  const basliklar = R.gunler.map((g) => `<th>+${g.ufuk_gun} ${kac(g.ad)}<br><small>aşım ${yuzde(g.asim_olasiligi)}</small></th>`).join('');
  const satirlar = KURUMLAR.map((k) => `<tr>
    <td><b>${kac(k.ad)}</b><br><small>${kac(k.kim)}</small></td><td class="say">${yuzde(k.esik)}${k.ardisik ? `<br><small>${k.ardisik} gün art arda</small>` : ''}</td>
    ${R.gunler.map((_, i) => kurumHucre(R, k, i)).join('')}<td class="eylem">${kac(k.eylem)}</td></tr>`).join('');
  const ufuklar = R.gunler.map((g) => g.ufuk_gun);
  const karne = KURUMLAR.map((k) => `<tr><td>${kac(k.ad)}</td><td class="say">${yuzde(k.esik)}</td>${ufuklar.map((u) => karneHucre(R, k, u)).join('')}</tr>`).join('');
  return `<section class="r-bolum"><h2>Kurumlara öneri <span class="r-ornek">örnek</span></h2>
    <p class="r-not">Kurumlar, eşikler ve eylem metinleri örnektir; gerçek değerler kurumla birlikte belirlenir. Bir kurum, o günün aşım ihtimali kendi eşiğine ulaşınca devreye girer.${R.gecmis ? ' Geçmiş günde her hücrenin altında o kurum için sonuç gösterilir.' : ''}</p>
    <table class="r-tablo r-kurum"><thead><tr><th>Kurum</th><th class="say">Eşik</th>${basliklar}<th>Eylem (örnek)</th></tr></thead><tbody>${satirlar}</tbody></table>
    <h3>Eşik karnesi · geri test, ana istasyon</h3>
    <p class="r-not">Her eşik geri test dönemindeki (${kac(tamTarih(R.testAraligi.baslangic))} – ${kac(tamTarih(R.testAraligi.bitis))}) bütün ${kac(R.protokol)} kararlarına uygulanmıştır. Hücre: <b>yakalanan kirli gün</b> / boşa uyarı / kaçırılan kirli gün. Ardışık gün kuralı olan kurum için karne hesaplanmadı.</p>
    <table class="r-tablo r-karne"><thead><tr><th>Kurum</th><th class="say">Eşik</th>${ufuklar.map((u) => `<th class="say">+${u} gün</th>`).join('')}</tr></thead><tbody>${karne}</tbody></table>
  </section>`;
}

/* ---------- Kanıt ---------- */
export const kanitIskeletHtml = () => `<section class="r-bolum" id="b-kanit"><h2>Kanıt</h2><div id="kanit-govde"><p class="r-not">Kanıt grafikleri yükleniyor…</p></div></section>`;
export function kanitHtml(grafikler) {
  if (!grafikler.length) return '<p class="r-not">Bu tarih için kanıt grafiği üretilmedi.</p>';
  return grafikler.map((g) => `<figure class="r-sekil" id="${kac(`kanit-${g.id}`)}">
    <figcaption><b>${kac(g.baslik)}</b></figcaption><div class="r-svg">${g.svg}</div>${g.alt ? `<p class="r-not">${kac(g.alt)}</p>` : ''}</figure>`).join('');
}
export const kanitHataHtml = () => '<p class="r-uyari">Kanıt grafikleri yüklenemedi. Raporun geri kalanı veriden üretildi ve geçerlidir.</p>';

/* ---------- Yöntem ve sınırlar ---------- */
export function yontemHtml(R) {
  const madde = [
    `<b>${kac(R.kararSaati)} protokolü.</b> Model her gün saat ${kac(R.kararSaati)}'da yalnızca o ana kadar erişilebilen verilerle ${kac(R.ufukListesi.map((u) => `+${u}`).join(', '))} gün için günlük ortalama PM10 tahmini, ${yuzde(R.kapsamaHedef)} hedefli tahmin aralığı ve ${deger(R.esik)} sınırını aşma ihtimali üretir. İhtimal ${yuzde(R.alarmEsigi)} ve üstündeyse alarm verilir.`,
    `<b>Geri test.</b> ${kac(tamTarih(R.testAraligi.baslangic))} – ${kac(tamTarih(R.testAraligi.bitis))} arasındaki ${sayi(R.kararGunuSayisi)} karar gününün her biri, gün gün ilerleyen yürüyen pencereyle yalnızca o güne kadarki veriyle değerlendirildi; tahmin sonra gerçekleşen günlük ortalamayla karşılaştırıldı. Yalnızca yeterli ölçümü olan hedef günler sayılır.`,
    '<b>Kurum eşikleri örnektir.</b> Kurumlar, eşikler ve eylem metinleri karar desteğini göstermek içindir; uygulanacak değerleri ilgili kurumlar belirler. Kararı her zaman yetkili kurum verir.',
    `<b>Tek değer.</b> PM10 tahmini ${kac(R.istasyon.adi)} ana istasyonunun günlük ortalamasıdır ve şehir için tek bir değerdir; mahalle ayrımı yapmaz, kirliliğin kaynağı hakkında çıkarım yapmaz.`,
    '<b>Yapay zekâ metni.</b> Yönetici özeti yapay zekâ asistanı tarafından yazıldıysa bu rapordaki sayılarla beslenir; tablolardaki sayıları değiştirmez. Asistan kapalıysa özet, aynı verilerden kurulan şablon metindir.',
    'Bu rapor bir erken uyarı tahminidir; kesin bir öngörü değildir. Aralığın dışında kalan günler olur ve bazı kirli günler kaçırılabilir.',
  ];
  return `<section class="r-bolum"><h2>Yöntem ve sınırlar</h2><ul class="r-liste">${madde.map((m) => `<li>${m}</li>`).join('')}</ul></section>`;
}

export const hataHtml = (mesaj) => `<section class="r-bolum"><h2>Rapor üretilemedi</h2><p class="r-uyari">${kac(mesaj)}</p></section>`;

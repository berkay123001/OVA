/* OVA · Kapak sayfası – arayüz: sol durum paneli, sağ karar listesi, alt zaman çizelgesi, sahne etiketleri.
 * Ekrandaki her sayı veriden gelir; elle sayı yazılmaz.
 */
export const el = (id) => document.getElementById(id);
const SVGNS = 'http://www.w3.org/2000/svg';
const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const AYLAR_UZUN = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

export const sayi = (v, b = 0) => v == null ? '—' : Number(v).toLocaleString('tr-TR', { minimumFractionDigits: b, maximumFractionDigits: b });
export const kisaGun = (t) => `${+t.slice(8, 10)} ${AYLAR[+t.slice(5, 7) - 1]}`;
export const uzunGun = (t) => `${+t.slice(8, 10)} ${AYLAR_UZUN[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}`;
export const durumAdi = (pm) => pm == null ? { ad: 'Veri yok', sinif: 'notr' } : pm > 50 ? { ad: 'Sınır aşıldı', sinif: 'asim' } : pm > 35 ? { ad: 'Sınıra yakın', sinif: 'sinir' } : { ad: 'Temiz', sinif: 'temiz' };

function svg(ad, oz = {}, ebeveyn) {
  const e = document.createElementNS(SVGNS, ad);
  for (const [k, v] of Object.entries(oz)) e.setAttribute(k, v);
  if (ebeveyn) ebeveyn.appendChild(e);
  return e;
}

/* ---------- Sol panel: anlık durum ---------- */
export function solPanel(veri) {
  const kok = el('anlik');
  kok.innerHTML = `
    <div class="kart-ust"><span class="nokta canli"></span>Anlık durum <small>Merkez istasyon · saatlik</small></div>
    <div class="buyuk-sayi"><b id="a-pm">—</b><span>µg/m³ PM10</span></div>
    <div id="a-durum" class="durum-hap">—</div>
    <div class="olcek"><div class="olcek-dolgu" id="a-olcek"></div><i class="olcek-sinir" style="left:${50 / 200 * 100}%"></i><span class="olcek-yazi" style="left:${50 / 200 * 100}%">sınır ${sayi(veri.esik)}</span></div>
    <div class="izgara">
      <div><small>Kapak</small><b id="a-kapak">—</b><span>m</span></div>
      <div><small>Yağışsız</small><b id="a-kuru">—</b><span>gün</span></div>
      <div><small>Rüzgâr</small><b id="a-ruzgar">—</b><span>km/sa</span></div>
      <div><small>Trafik ist.</small><b id="a-trafik">—</b><span>µg/m³</span></div>
    </div>
    <div class="gun-tipi"><small>Gün tipi (yalnızca hava koşulundan)</small><b id="a-tip">—</b><span id="a-tip-kanit"></span></div>
    <div class="alti-kutu">
      <div class="kart-ust ince"><span class="nokta alarm"></span>Kapağın altında kalan</div>
      <div class="alti-satir">Binalar<b id="a-bina">—</b><div class="alti-cubuk"><i id="a-bina-c"></i></div></div>
      <div class="alti-satir">Okul ve hastaneler<b id="a-hassas">—</b><div class="alti-cubuk"><i id="a-hassas-c"></i></div></div>
      <small>Zemin yüksekliği kapağın altında kalanlar. Arazi + kapak yüksekliğinden hesaplanır; mahalle ölçümü değildir.</small>
    </div>
    <div class="kesit-kutu">
      <div class="kart-ust ince">Kesit <small>yükseklik, log ölçek</small></div>
      <svg id="kesit" viewBox="0 0 260 120" preserveAspectRatio="none"></svg>
    </div>`;
  const kesit = el('kesit');
  const Y = (m) => 112 - (Math.log10(Math.max(5, m)) - Math.log10(5)) / (Math.log10(3000) - Math.log10(5)) * 104;
  for (const m of [10, 100, 1000]) {
    svg('line', { x1: 30, x2: 258, y1: Y(m), y2: Y(m), class: 'kesit-cizgi' }, kesit);
    svg('text', { x: 2, y: Y(m) + 3, class: 'kesit-yazi' }, kesit).textContent = m >= 1000 ? '1 km' : `${m} m`;
  }
  // dağ silueti: ova tabanından en yüksek zirveye (maket arazisinden ölçülen fark)
  const dagY = Y(veri.dagFarki);
  svg('path', { d: `M30 112 L150 112 L185 ${(112 + dagY) / 2 + 10} L205 ${dagY} L222 ${(112 + dagY) / 2} L258 ${(112 + dagY) / 2 + 18} L258 112 Z`, class: 'kesit-dag' }, kesit);
  svg('text', { x: 208, y: dagY - 4, class: 'kesit-yazi', 'text-anchor': 'middle' }, kesit).textContent = `dağ +${sayi(veri.dagFarki)} m`;
  for (let i = 0; i < 9; i++) {
    const h = [10, 14, 8, 16, 12, 9, 15, 11, 13][i];
    svg('rect', { x: 40 + i * 11, y: Y(h), width: 9, height: 112 - Y(h), class: 'kesit-bina' }, kesit);
  }
  const kapakCizgi = svg('line', { x1: 30, x2: 258, class: 'kesit-kapak' }, kesit);
  const kapakAlan = svg('rect', { x: 30, width: 145, class: 'kesit-pus' }, kesit);
  const kapakYazi = svg('text', { x: 140, class: 'kesit-kapak-yazi', 'text-anchor': 'middle' }, kesit);
  kesit.insertBefore(kapakAlan, kesit.firstChild);

  return function guncelle(s) {
    const d = durumAdi(s.pm10);
    el('a-pm').textContent = sayi(s.pm10);
    el('a-pm').className = d.sinif;
    el('a-durum').textContent = d.ad; el('a-durum').className = 'durum-hap ' + d.sinif;
    el('a-olcek').style.width = `${Math.min(100, (s.pm10 ?? 0) / 200 * 100)}%`;
    el('a-olcek').className = 'olcek-dolgu ' + d.sinif;
    el('a-kapak').textContent = sayi(s.karisim_m);
    el('a-kuru').textContent = sayi(s.kuru_gun);
    el('a-ruzgar').textContent = sayi(s.ruzgar_kmsa, 1);
    el('a-trafik').textContent = sayi(s.pm10_trafik);
    el('a-tip').textContent = s.tipAdi ?? '—';
    el('a-bina').textContent = `%${sayi(s.binaOran * 100)}`;
    el('a-bina-c').style.width = `${s.binaOran * 100}%`;
    el('a-hassas').textContent = `${sayi(s.hassasAlt)}/${sayi(s.hassasTop)}`;
    el('a-hassas-c').style.width = `${s.hassasAlt / Math.max(1, s.hassasTop) * 100}%`;
    el('a-tip-kanit').textContent = s.tipKanit ?? '';
    const ky = Y(s.karisim_m);
    kapakCizgi.setAttribute('y1', ky); kapakCizgi.setAttribute('y2', ky);
    kapakAlan.setAttribute('y', ky); kapakAlan.setAttribute('height', Math.max(0, 112 - ky));
    kapakAlan.style.opacity = Math.min(0.45, Math.max(0.1, ((s.pm10 ?? 0) - 20) / 250));
    kapakYazi.setAttribute('y', ky - 4); kapakYazi.textContent = `kapak ${sayi(s.karisim_m)} m`;
  };
}

/* ---------- Sağ panel: 16:00 kararları ---------- */
export function kararPaneli(veri) {
  const kok = el('kararlar');
  kok.innerHTML = `<div class="kart-ust"><span class="nokta"></span>OVA'nın 16:00 kararları <small>ertesi gün için</small></div><ol id="karar-liste"></ol>
    <p class="dipnot">Geri test: her gün 16:00'da yalnızca o ana kadarki veriyle verilen karar.</p>`;
  const liste = el('karar-liste');
  const satirlar = veri.kararlar.map((k) => {
    const li = document.createElement('li');
    const p = k.model_cikti.asim_olasiligi;
    li.innerHTML = `
      <div class="k-tarih"><b>${kisaGun(k.karar_tarihi)}</b><small>→ ${kisaGun(k.hedef_tarihi)}</small></div>
      <div class="k-orta">
        <div class="k-cubuk"><i style="width:${Math.round(p * 100)}%"></i></div>
        <small>son 24 sa <b>${sayi(k.modelin_gordugu.son24s_1600_pm10)}</b> · ihtimal <b>%${sayi(p * 100)}</b></small>
      </div>
      <div class="k-sonuc"></div>
      ${k.gerceklesen.surpriz_gun ? '<span class="rozet-surpriz">sürpriz gün</span>' : ''}`;
    liste.appendChild(li);
    return { k, li, sonuc: li.querySelector('.k-sonuc') };
  });
  return function guncelle(i, indeksOf) {
    for (const s of satirlar) {
      const verildi = i >= indeksOf(s.k.karar_zamani.slice(0, 16));
      const bitti = i >= indeksOf(s.k.hedef_tarihi + 'T23:00');
      s.li.className = (verildi ? 'verildi ' : 'bekliyor ') + (bitti ? 'bitti' : '');
      if (!verildi) s.sonuc.innerHTML = '<span class="k-bekle">bekliyor</span>';
      else if (!bitti) s.sonuc.innerHTML = s.k.model_cikti.alarm_verildi ? '<span class="k-alarm">ALARM</span>' : '<span class="k-normal">normal</span>';
      else {
        const dogru = s.k.model_cikti.alarm_verildi === s.k.gerceklesen.asim_50;
        s.sonuc.innerHTML = `<span class="k-gercek ${dogru ? 'dogru' : 'yanlis'}">${sayi(s.k.gerceklesen.hedef_gun_pm10)} ${dogru ? '✓' : '✗'}</span>`;
      }
    }
  };
}

/* ---------- Alt zaman çizelgesi ---------- */
export function zamanCizelgesi(veri, { surukle }) {
  const kutu = el('cizelge-svg');
  const n = veri.saatler.length;
  let W = 0, H = 0, oynatimCizgi, oynatimNokta, ilerleme;
  const pmMax = Math.max(200, ...veri.saatler.map((s) => s.pm10 ?? 0));
  const X = (i) => 8 + i / (n - 1) * (W - 16);
  const ciz = () => {
    W = kutu.clientWidth; H = kutu.clientHeight;
    kutu.setAttribute('viewBox', `0 0 ${W} ${H}`);
    kutu.innerHTML = '';
    const ust = 16, pmAlt = H - 34, kapakUst = H - 26, kapakAlt = H - 14;
    const P = (v) => pmAlt - Math.min(v, pmMax) / pmMax * (pmAlt - ust);
    const tanim = svg('defs', {}, kutu);
    const gr = svg('linearGradient', { id: 'pm-gr', x1: 0, y1: ust, x2: 0, y2: pmAlt, gradientUnits: 'userSpaceOnUse' }, tanim);
    // pafta veri renkleri (kapak.css --asim/--sinir/--temiz), düşük doygunluk: çizgi okunur, dolgu bağırmaz
    for (const [o, r, a] of [[0, '#c8452e', 0.3], [1 - 60 / pmMax, '#c8452e', 0.2], [1 - 45 / pmMax, '#c98a24', 0.16], [1 - 30 / pmMax, '#3e7c6b', 0.1], [1, '#3e7c6b', 0.02]]) {
      svg('stop', { offset: Math.max(0, Math.min(1, o)), 'stop-color': r, 'stop-opacity': a }, gr);
    }
    // gece bantları
    veri.saatler.forEach((s, i) => { const h = +s.zaman.slice(11, 13); if (h < 7 || h >= 17) svg('rect', { x: X(i) - (W - 16) / (n - 1) / 2, y: ust - 6, width: (W - 16) / (n - 1) + 0.6, height: kapakAlt - ust + 6, class: 'c-gece' }, kutu); });
    // gün çizgileri ve etiketleri
    veri.saatler.forEach((s, i) => {
      if (s.zaman.slice(11, 13) !== '00') return;
      svg('line', { x1: X(i), x2: X(i), y1: ust - 6, y2: kapakAlt, class: 'c-gun' }, kutu);
      svg('text', { x: X(i) + 4, y: H - 2, class: 'c-gun-yazi' }, kutu).textContent = kisaGun(s.zaman);
    });
    // PM10 alanı ve çizgisi
    let d = '', alan = `M${X(0)} ${pmAlt}`;
    veri.saatler.forEach((s, i) => { const y = P(s.pm10); d += `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${y.toFixed(1)}`; alan += `L${X(i).toFixed(1)} ${y.toFixed(1)}`; });
    alan += `L${X(n - 1)} ${pmAlt}Z`;
    svg('path', { d: alan, fill: 'url(#pm-gr)' }, kutu);
    svg('path', { d, class: 'c-pm' }, kutu);
    // sınır
    svg('line', { x1: 8, x2: W - 8, y1: P(veri.esik), y2: P(veri.esik), class: 'c-sinir' }, kutu);
    svg('text', { x: W - 10, y: P(veri.esik) - 4, class: 'c-sinir-yazi', 'text-anchor': 'end' }, kutu).textContent = `sınır ${sayi(veri.esik)} µg/m³`;
    // kapak şeridi (log): kalınlık = kapak yüksekliği
    const K = (m) => (Math.log10(Math.max(5, m)) - Math.log10(5)) / (Math.log10(600) - Math.log10(5));
    let kd = `M${X(0)} ${kapakAlt}`;
    veri.saatler.forEach((s, i) => { kd += `L${X(i).toFixed(1)} ${(kapakAlt - K(s.karisim_m) * (kapakAlt - kapakUst)).toFixed(1)}`; });
    kd += `L${X(n - 1)} ${kapakAlt}Z`;
    svg('path', { d: kd, class: 'c-kapak' }, kutu);
    svg('text', { x: 10, y: kapakUst - 2, class: 'c-kapak-yazi' }, kutu).textContent = 'kapak yüksekliği';
    // karar elmasları
    for (const k of veri.kararlar) {
      const i = veri.indeks(k.karar_zamani.slice(0, 16));
      const g = svg('g', { transform: `translate(${X(i)} ${ust - 2})`, class: 'c-karar' + (k.gerceklesen.surpriz_gun ? ' surpriz' : '') }, kutu);
      svg('path', { d: 'M0 -5 L5 0 L0 5 L-5 0 Z' }, g);
    }
    // bölüm işaretleri
    for (const b of veri.bolumler) {
      const sonda = X(b.i) > W - 90;
      svg('text', { x: X(b.i) + (sonda ? -4 : 3), y: 9, class: 'c-bolum', 'text-anchor': sonda ? 'end' : 'start' }, kutu).textContent = b.ad;
      svg('line', { x1: X(b.i), x2: X(b.i), y1: 2, y2: ust - 6, class: 'c-bolum-cizgi' }, kutu);
    }
    ilerleme = svg('rect', { x: 8, y: ust - 6, height: kapakAlt - ust + 6, class: 'c-ilerleme' }, kutu);
    oynatimCizgi = svg('line', { y1: ust - 8, y2: kapakAlt + 2, class: 'c-oynatim' }, kutu);
    oynatimNokta = svg('circle', { r: 4.5, class: 'c-oynatim-nokta' }, kutu);
    kutu.__P = P;
  };
  ciz();
  addEventListener('resize', ciz);

  let tutuyor = false;
  const konumdanIndeks = (e) => { const r = kutu.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, (e.clientX - r.left - 8) / (r.width - 16) * (n - 1))); };
  kutu.addEventListener('pointerdown', (e) => { tutuyor = true; kutu.setPointerCapture(e.pointerId); surukle(konumdanIndeks(e)); });
  kutu.addEventListener('pointermove', (e) => { if (tutuyor) surukle(konumdanIndeks(e)); });
  kutu.addEventListener('pointerup', () => { tutuyor = false; });

  return function guncelle(i, pm) {
    const x = X(i);
    oynatimCizgi.setAttribute('x1', x); oynatimCizgi.setAttribute('x2', x);
    oynatimNokta.setAttribute('cx', x); oynatimNokta.setAttribute('cy', kutu.__P(pm ?? 0));
    ilerleme.setAttribute('width', Math.max(0, x - 8));
  };
}

/* ---------- Sahne etiketleri (3B noktaya iliştirilmiş HTML çipleri) ---------- */
export function etiket(sinif, hizala = null) {
  const d = document.createElement('div');
  d.className = 'etiket ' + sinif;
  el('etiketler').appendChild(d);
  return {
    d,
    yerlestir(konum) {
      if (!konum || konum.x < -50 || konum.x > innerWidth + 50 || konum.y < -50 || konum.y > innerHeight + 50) { d.style.opacity = 0; return; }
      d.style.opacity = 1;
      const dx = hizala === 'sol' ? -d.offsetWidth - 12 : hizala === 'sag' ? 12 : 0;
      const dy = hizala ? -d.offsetHeight - 14 : 0;
      d.style.transform = `translate(${(konum.x + dx).toFixed(1)}px, ${(konum.y + dy).toFixed(1)}px)`;
    },
  };
}

export function uyariGoster(metin) {
  const u = el('uyari');
  u.textContent = metin; u.hidden = false;
}

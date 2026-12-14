/* Deprem modu: gerçek tarihsel depremleri (USGS) ve aktif fayları (GEM) Erzincan'ın 3B modeli üzerinde tekrar oynatır.
 *
 * Şiddet (MMI): I = 1.68 + 1.5·M − 2.5·log10(R)   (basit azalım bağıntısı, yaklaşık)
 *   R: hiposantr mesafesi (km). M ≥ 7 depremlerde kırılma fay boyunca uzandığı için R = Kuzey Anadolu Fayı'na mesafe.
 * Hasar: bina yapım dönemi + kat sayısından kırılganlık; yapım dönemi açık veride olmadığı için SİMÜLE.
 */
(() => {
  const KATMANLAR = ['faylar-isik', 'faylar', 'depremler', 'dalga-dolgu', 'dalga-cizgi', 'barinak'];
  const RENK = { hafif: '#3ddc97', orta: '#ffd166', agir: '#ff8a3d', yikik: '#ff3b3b' };
  const KIRILGANLIK = { once1992: 1.0, '1992-2007': 0.75, '2007-2018': 0.5, '2018sonra': 0.3 };
  const DONEM_AD = { once1992: '1992 öncesi', '1992-2007': '1992–2007', '2007-2018': '2007–2018', '2018sonra': '2018 sonrası' };

  let M, faylarKaf = [], senaryolar = [], secili = null, ozelMerkez = null, animasyon = null, sonuc = null;

  const yil = ms => new Date(ms).getUTCFullYear();
  const tarih = ms => new Date(ms).toISOString().slice(0, 10);
  const roma = i => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][Math.max(1, Math.min(12, Math.round(i)))];

  // Nokta – çizgi parçası mesafesi (km), küçük alanda düzlem yaklaşımı
  function cizgiyeMesafe(p, cizgiler) {
    const kx = 111.32 * Math.cos(p[1] * Math.PI / 180), ky = 110.57;
    let en = Infinity;
    for (const c of cizgiler) {
      for (let i = 0; i < c.length - 1; i++) {
        const ax = (c[i][0] - p[0]) * kx, ay = (c[i][1] - p[1]) * ky;
        const bx = (c[i + 1][0] - p[0]) * kx, by = (c[i + 1][1] - p[1]) * ky;
        const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
        en = Math.min(en, Math.hypot(ax + t * dx, ay + t * dy));
      }
    }
    return en;
  }

  function siddet(nokta, s) {
    const yatay = s.mag >= 7 && faylarKaf.length ? cizgiyeMesafe(nokta, faylarKaf) : M.mesafeKm(nokta, s.merkez);
    const R = Math.max(Math.hypot(yatay, s.derinlik), 3);
    return Math.max(1, Math.min(12, 1.68 + 1.5 * s.mag - 2.5 * Math.log10(R)));
  }

  function hasar(b, I) {
    let v = KIRILGANLIK[b.donem];
    if (b.kat >= 6) v += 0.12; else if (b.kat <= 2) v -= 0.1;
    const esik = 9.6 - 3 * v;              // 1992 öncesi ~6.6, 2018 sonrası ~8.7
    const P = 1 / (1 + Math.exp(-(I - esik) * 1.6));
    const r = M.ozet(b.id + 'h');
    if (r < P * 0.45) return 'yikik';
    if (r < P) return 'agir';
    if (r < P + (1 - P) * Math.min(1, Math.max(0, (I - 5.5) / 3))) return 'orta';
    return 'hafif';
  }

  function daire(merkez, km, n = 96) {
    const [lon, lat] = merkez, kx = 111.32 * Math.cos(lat * Math.PI / 180), ky = 110.57, pts = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 2 * Math.PI;
      pts.push([lon + (km * Math.cos(a)) / kx, lat + (km * Math.sin(a)) / ky]);
    }
    return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [pts] }, properties: {} };
  }

  // ------------------------------------------------------------ senaryo
  function senaryoAl() {
    if (secili === 'ozel') {
      const mag = +document.getElementById('dp-mag').value;
      return ozelMerkez && { ad: `Özel senaryo M${mag.toFixed(1)}`, mag, derinlik: 10, merkez: ozelMerkez };
    }
    return senaryolar.find(s => s.id === secili);
  }

  function calistir() {
    const s = senaryoAl();
    if (!s) { alert('Özel senaryo için önce haritada merkez üssüne tıklayın.'); return; }
    cancelAnimationFrame(animasyon);
    M.binaRenkle(null);

    // Her binanın şiddetini ve hasarını önceden hesapla, sonra dalga geçtikçe boya
    const sonuclar = M.binalar.map(b => {
      const I = siddet(b.merkez, s);
      return { b, I, h: hasar(b, I), d: M.mesafeKm(b.merkez, s.merkez) };
    }).sort((a, b) => a.d - b.d);

    const enUzak = sonuclar[sonuclar.length - 1].d;
    const enYakin = sonuclar[0].d;
    const baslangic = performance.now();
    const SURE = 3500;                       // animasyon ms
    let i = 0;
    M.harita.easeTo({ center: M.harita.getCenter(), zoom: Math.min(M.harita.getZoom(), 13.2), duration: 600 });

    const kare = (now) => {
      const t = Math.min(1, (now - baslangic) / SURE);
      const yaricap = enYakin * (1 - t) + enUzak * 1.05 * t + 0.0001;
      const dalga = daire(s.merkez, Math.max(yaricap, 0.2));
      M.harita.getSource('dalga').setData({ type: 'FeatureCollection', features: [dalga] });
      while (i < sonuclar.length && sonuclar[i].d <= yaricap) {
        const r = sonuclar[i];
        M.harita.setFeatureState({ source: 'binalar', id: r.b.fid }, { renk: RENK[r.h] });
        i++;
      }
      // hafif sarsıntı efekti
      if (t < 0.6) M.harita.setBearing(M.harita.getBearing() + Math.sin(now / 25) * 0.15 * (1 - t));
      if (t < 1) animasyon = requestAnimationFrame(kare);
      else { M.harita.getSource('dalga').setData({ type: 'FeatureCollection', features: [] }); bitti(s, sonuclar); }
    };
    animasyon = requestAnimationFrame(kare);
  }

  function bitti(s, sonuclar) {
    const say = { hafif: 0, orta: 0, agir: 0, yikik: 0 }, kisi = { hafif: 0, orta: 0, agir: 0, yikik: 0 };
    const hasarHarita = new Map();
    for (const r of sonuclar) { say[r.h]++; kisi[r.h] += r.b.kisi; hasarHarita.set(r.b.fid, r); }
    const merkezI = siddet([39.4914, 39.7468], s);
    const okullar = M.veri['noktalar.geojson'].features.filter(f => f.properties.kategori === 'egitim');
    const saglik = M.veri['noktalar.geojson'].features.filter(f => f.properties.kategori === 'saglik');
    const yuksekI = fs => fs.filter(f => siddet(f.geometry.coordinates, s) >= 8.5).length;
    sonuc = { s, say, kisi, merkezI, okulRisk: yuksekI(okullar), saglikRisk: yuksekI(saglik), okulToplam: okullar.length, saglikToplam: saglik.length, hasarHarita };
    M.binaIpucuEki = (p) => {
      const r = hasarHarita.get(p.fid);
      return r ? `<br>Şiddet <b>${roma(r.I)}</b> · hasar <b style="color:${RENK[r.h]}">${r.h}</b><br><span class="alt">Yapım: ${DONEM_AD[p.donem]} <span class="simule">simüle</span></span>` : '';
    };
    sonucYaz();
    barinakHesapla();
  }

  // ------------------------------------------------------------ barınma (kış gecesi)
  function barinakHesapla() {
    if (!sonuc) return;
    const kis = document.getElementById('dp-kis').checked;
    const kat = kis ? 'egitim' : 'acik_alan';
    const KAPASITE = kis ? 600 : 2500;      // SİMÜLE: okul spor salonu+derslik / park
    const yerler = M.veri['noktalar.geojson'].features.filter(f => f.properties.kategori === kat)
      .map(f => ({ ...f.properties, merkez: f.geometry.coordinates, kisi: 0 }));
    if (!yerler.length) return;
    let toplam = 0;
    for (const b of M.binalar) {
      const r = sonuc.hasarHarita.get(b.fid);
      if (!b.kisi || !r || r.h === 'hafif') continue;   // hafif hasarlı binalarda oturanlar evde kalabilir
      let en = null, enD = Infinity;
      for (const y of yerler) { const d = M.mesafeKm(b.merkez, y.merkez); if (d < enD) { enD = d; en = y; } }
      en.kisi += b.kisi; toplam += b.kisi;
    }
    const tasan = yerler.filter(y => y.kisi > KAPASITE);
    const tasanKisi = tasan.reduce((s, y) => s + y.kisi - KAPASITE, 0);
    M.harita.getSource('barinak').setData({ type: 'FeatureCollection', features: yerler.filter(y => y.kisi > 0).map(y => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: y.merkez },
      properties: { ad: y.ad || '(adsız)', kisi: y.kisi, doluluk: y.kisi / KAPASITE, kapasite: KAPASITE },
    })) });
    M.gorunur('barinak', true);
    document.getElementById('dp-barinak').innerHTML = `
      <div class="sayilar">
        <div class="sayi"><b>${toplam.toLocaleString('tr')}</b><span>barınma arayan kişi <span class="simule">tahmin</span></span></div>
        <div class="sayi"><b>${yerler.length}</b><span>${kis ? 'ısıtılabilir okul' : 'park / açık alan'}</span></div>
        <div class="sayi ${tasan.length ? 'kirmizi' : 'yesil'}"><b>${tasan.length}</b><span>kapasitesi aşılan nokta</span></div>
        <div class="sayi ${tasanKisi ? 'kirmizi' : 'yesil'}"><b>${tasanKisi.toLocaleString('tr')}</b><span>yer bulamayan kişi</span></div>
      </div>
      <p class="alt">${kis
        ? 'Kış gecesi: açık alanlar −10 °C\'de kullanılamaz, herkes en yakın okula yönlendirildi. Okul kapasitesi 600 kişi varsayıldı.'
        : 'Yaz: herkes en yakın park ya da açık alana yönlendirildi. Kapasite 2.500 kişi varsayıldı.'} <span class="simule">simüle</span></p>`;
  }

  function sonucYaz() {
    const { s, say, kisi, merkezI, okulRisk, saglikRisk, okulToplam, saglikToplam } = sonuc;
    const n = M.binalar.length, yuzde = x => Math.round((100 * x) / n);
    document.getElementById('dp-sonuc').innerHTML = `
      <h3>Sonuç – ${s.ad}</h3>
      <p>Şehir merkezinde tahmini şiddet: <b>${roma(merkezI)}</b> (MMI)</p>
      <div class="sayilar">
        <div class="sayi kirmizi"><b>${say.yikik.toLocaleString('tr')}</b><span>yıkılma riski (%${yuzde(say.yikik)})</span></div>
        <div class="sayi sari"><b>${say.agir.toLocaleString('tr')}</b><span>ağır hasar (%${yuzde(say.agir)})</span></div>
        <div class="sayi kirmizi"><b>${(kisi.yikik + kisi.agir).toLocaleString('tr')}</b><span>riskli binalarda yaşayan</span></div>
        <div class="sayi"><b>${say.orta.toLocaleString('tr')}</b><span>orta hasar</span></div>
        <div class="sayi sari"><b>${okulRisk}/${okulToplam}</b><span>okul VIII+ şiddet bölgesinde</span></div>
        <div class="sayi sari"><b>${saglikRisk}/${saglikToplam}</b><span>sağlık tesisi VIII+ bölgede</span></div>
      </div>
      <p class="alt">Bina sayıları basit bir kırılganlık modelinden gelir ve yapım dönemleri <span class="simule">simüle</span>. Gerçek kayıp tahmini değildir.</p>
      <h3>Barınma</h3>
      <label><input type="checkbox" id="dp-kis"> Kış gecesi (−10 °C): açık alanlar kullanılamaz</label>
      <div id="dp-barinak"></div>`;
    document.getElementById('dp-kis').onchange = barinakHesapla;
  }

  // ------------------------------------------------------------ mod tanımı
  Motor.modEkle({
    id: 'deprem', ad: 'Deprem',

    async kur(m) {
      M = m;
      const [faylar, depremler] = await Promise.all([M.yukle('faylar.geojson'), M.yukle('depremler.geojson')]);
      faylarKaf = faylar.features.filter(f => f.properties.kaf_olasi).flatMap(f => f.geometry.coordinates);

      const merkez = [39.4914, 39.7468];
      senaryolar = depremler.features
        .filter(f => f.properties.mag >= 6 && M.mesafeKm(f.geometry.coordinates, merkez) < 180)
        .sort((a, b) => b.properties.mag - a.properties.mag)
        .map(f => ({
          id: f.properties.usgs_id, mag: f.properties.mag, derinlik: Math.max(5, f.properties.derinlik_km || 10),
          merkez: f.geometry.coordinates,
          ad: `${tarih(f.properties.zaman)} M${f.properties.mag.toFixed(1)}`,
          yer: f.properties.yer,
        }));
      secili = senaryolar[0]?.id || 'ozel';

      const h = M.harita;
      h.addSource('faylar', { type: 'geojson', data: faylar });
      h.addLayer({ id: 'faylar-isik', type: 'line', source: 'faylar', layout: { visibility: 'none' },
        paint: { 'line-color': '#ff2d2d', 'line-width': 10, 'line-blur': 8, 'line-opacity': ['case', ['get', 'kaf_olasi'], 0.55, 0.25] } });
      h.addLayer({ id: 'faylar', type: 'line', source: 'faylar', layout: { visibility: 'none' },
        paint: { 'line-color': ['case', ['get', 'kaf_olasi'], '#ff5252', '#ff9f80'], 'line-width': ['case', ['get', 'kaf_olasi'], 2.5, 1.2] } });

      h.addSource('depremler', { type: 'geojson', data: depremler });
      h.addLayer({ id: 'depremler', type: 'circle', source: 'depremler', layout: { visibility: 'none' },
        paint: {
          'circle-radius': ['interpolate', ['exponential', 2], ['get', 'mag'], 3.5, 2, 5, 5, 6, 10, 7, 18, 8, 30],
          'circle-color': ['interpolate', ['linear'], ['get', 'zaman'], -2208988800000, '#ffd166', 946684800000, '#ff8a3d', 1767225600000, '#ff3b3b'],
          'circle-opacity': 0.55, 'circle-stroke-color': '#fff', 'circle-stroke-width': 0.6, 'circle-stroke-opacity': 0.6,
        } });
      M.ipucu('depremler', p => `<b>M${(+p.mag).toFixed(1)}</b> · ${tarih(+p.zaman)}<br>${p.yer}<br><span class="alt">Derinlik ${(+p.derinlik_km).toFixed(0)} km · USGS</span>`);
      M.ipucu('faylar', p => `<b>Aktif fay</b><br>${p.tur}<br>${p.kayma_mm_yil ? `Kayma hızı ~${p.kayma_mm_yil} mm/yıl` : ''}${p.kaf_olasi ? '<br>Kuzey Anadolu Fay Zonu (olası)' : ''}<br><span class="alt">GEM ${p.id}</span>`);

      h.addSource('dalga', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      h.addLayer({ id: 'dalga-dolgu', type: 'fill', source: 'dalga', layout: { visibility: 'none' }, paint: { 'fill-color': '#ff3b3b', 'fill-opacity': 0.06 } });
      h.addLayer({ id: 'dalga-cizgi', type: 'line', source: 'dalga', layout: { visibility: 'none' }, paint: { 'line-color': '#ff6b6b', 'line-width': 3, 'line-blur': 2 } });

      h.addSource('barinak', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      h.addLayer({ id: 'barinak', type: 'circle', source: 'barinak', layout: { visibility: 'none' },
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'kisi']], 0, 3, 50, 14, 120, 30],
          'circle-color': ['interpolate', ['linear'], ['get', 'doluluk'], 0, '#3ddc97', 1, '#ffd166', 2, '#ff3b3b'],
          'circle-opacity': 0.75, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1,
        } });
      M.ipucu('barinak', p => `<b>${p.ad}</b><br>${(+p.kisi).toLocaleString('tr')} kişi / kapasite ${(+p.kapasite).toLocaleString('tr')}<br>Doluluk %${Math.round(p.doluluk * 100)} <span class="simule">simüle</span>`);

      h.on('click', (e) => {
        if (secili !== 'ozel' || !document.getElementById('dp-mag')) return;
        ozelMerkez = [e.lngLat.lng, e.lngLat.lat];
        M.harita.getSource('dalga').setData({ type: 'FeatureCollection', features: [daire(ozelMerkez, 0.3)] });
        document.getElementById('dp-ozel-bilgi').textContent = `Merkez üssü: ${ozelMerkez[1].toFixed(3)}, ${ozelMerkez[0].toFixed(3)}`;
      });
    },

    ac(panel) {
      M.gorunur(['faylar-isik', 'faylar', 'depremler', 'dalga-dolgu', 'dalga-cizgi'], true);
      const secenekler = senaryolar.map(s => `<option value="${s.id}" ${s.id === secili ? 'selected' : ''}>${s.ad} · ${s.yer}</option>`).join('');
      panel.innerHTML = `
        <h2>Deprem senaryosu</h2>
        <p class="alt">Erzincan, Kuzey Anadolu Fayı üzerinde. USGS kataloğundaki gerçek depremleri bugünkü şehrin üzerinde tekrar oynatın.</p>
        <h3>Senaryo</h3>
        <select id="dp-senaryo">${secenekler}<option value="ozel" ${secili === 'ozel' ? 'selected' : ''}>Özel: haritaya tıkla</option></select>
        <div id="dp-ozel" ${secili === 'ozel' ? '' : 'hidden'}>
          <label>Büyüklük <b id="dp-mag-y">7.0</b></label>
          <input id="dp-mag" type="range" min="5" max="8" step="0.1" value="7">
          <p class="alt" id="dp-ozel-bilgi">Merkez üssü için haritaya tıklayın.</p>
        </div>
        <div class="satir" style="margin-top:10px">
          <button class="buton birincil" id="dp-baslat">Depremi başlat</button>
          <button class="buton" id="dp-sifirla">Sıfırla</button>
          <button class="buton" id="dp-bolge">Bölgeyi göster</button>
        </div>
        <h3>Katmanlar</h3>
        <label><input type="checkbox" id="dp-fay" checked> Aktif faylar <span class="gercek">GEM</span></label>
        <label><input type="checkbox" id="dp-gecmis" checked> 1900'den bu yana M3.5+ depremler <span class="gercek">USGS</span></label>
        <div id="dp-sonuc"></div>
        <h3>Lejant</h3>
        <div class="lejant">
          <span><i style="background:${RENK.hafif}"></i>Hafif</span><span><i style="background:${RENK.orta}"></i>Orta</span>
          <span><i style="background:${RENK.agir}"></i>Ağır</span><span><i style="background:${RENK.yikik}"></i>Yıkılma riski</span>
        </div>
        <p class="alt">Şiddet: I = 1.68 + 1.5·M − 2.5·log₁₀R (yaklaşık). M7+ depremlerde R, Kuzey Anadolu Fayı'na olan mesafedir (kırılma fay boyunca uzanır).</p>`;

      const sec = document.getElementById('dp-senaryo');
      sec.onchange = () => { secili = sec.value; document.getElementById('dp-ozel').hidden = secili !== 'ozel'; };
      const mag = document.getElementById('dp-mag');
      mag.oninput = () => { document.getElementById('dp-mag-y').textContent = (+mag.value).toFixed(1); };
      document.getElementById('dp-baslat').onclick = calistir;
      document.getElementById('dp-sifirla').onclick = () => {
        cancelAnimationFrame(animasyon); sonuc = null; M.binaRenkle(null); M.binaIpucuEki = null;
        M.gorunur('barinak', false); document.getElementById('dp-sonuc').innerHTML = '';
      };
      document.getElementById('dp-bolge').onclick = (e) => {
        const bolgede = e.target.dataset.bolge === '1';
        e.target.dataset.bolge = bolgede ? '0' : '1';
        e.target.textContent = bolgede ? 'Bölgeyi göster' : 'Şehre dön';
        M.harita.flyTo(bolgede ? { center: [39.4914, 39.7468], zoom: 13.4, pitch: 62, bearing: -22 }
          : { center: [39.6, 39.55], zoom: 7.6, pitch: 40, bearing: 0 });
      };
      document.getElementById('dp-fay').onchange = e => M.gorunur(['faylar-isik', 'faylar'], e.target.checked);
      document.getElementById('dp-gecmis').onchange = e => M.gorunur('depremler', e.target.checked);
      if (sonuc) { sonucYaz(); barinakHesapla(); for (const [fid, r] of sonuc.hasarHarita) M.harita.setFeatureState({ source: 'binalar', id: fid }, { renk: RENK[r.h] }); }
    },

    kapat() {
      cancelAnimationFrame(animasyon);
      M.gorunur(KATMANLAR, false);
    },
  });
})();

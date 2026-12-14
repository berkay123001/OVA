/* Hava modu – "Ova Kapanı".
 *
 * Gerçek veri (Open-Meteo, saatlik): şehir ortalaması PM2.5/PM10, yer ve ~850 hPa sıcaklığı (inversiyon),
 * karışım katmanı yüksekliği, rüzgâr. Model verisi ~11 km çözünürlüklü: tüm şehir için tek değer verir.
 *
 * SİMÜLE: mahalle dağılımı. Her 300 m'lik hücrenin payı, içindeki konut hacmine (ısınma kaynaklı salım için vekil)
 * ve rüzgârın üst tarafındaki komşu hücreye göre hesaplanır; hücrelerin ortalaması şehir değerine eşitlenir.
 */
(() => {
  const KATMANLAR = ['pus', 'kapak'];
  const WHO_GUNLUK = 15;          // µg/m³, DSÖ 2021 günlük PM2.5 kılavuz değeri
  const HUCRE_M = 300;
  const KAPAK_HUCRE_M = 700;

  let M, veri, saatler, hucreler = [], kapakHucreleri = [], vadiTabani = 0;
  let pencere = [0, 0], suankiIdx = 0, seciliIdx = 0, donusum = 0;

  const fmt = t => new Date(t).toLocaleString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const renk = pm => pm == null ? '#555' : pm < 10 ? '#3ddc97' : pm < 15 ? '#b5e655' : pm < 25 ? '#ffd166' : pm < 35 ? '#ff8a3d' : pm < 50 ? '#ff3b3b' : '#b23bff';
  const inversiyon = s => s.temperature_850hPa != null && s.temperature_2m != null && s.temperature_850hPa > s.temperature_2m;

  // ------------------------------------------------------------ ızgaralar
  function pusIzgarasi() {
    let [b, g, d, k] = [180, 90, -180, -90];
    for (const x of M.binalar) { b = Math.min(b, x.merkez[0]); d = Math.max(d, x.merkez[0]); g = Math.min(g, x.merkez[1]); k = Math.max(k, x.merkez[1]); }
    const dLat = HUCRE_M / 110570, dLon = HUCRE_M / (111320 * Math.cos(((g + k) / 2) * Math.PI / 180));
    const sut = Math.ceil((d - b) / dLon) + 1, sat = Math.ceil((k - g) / dLat) + 1;
    const hacim = new Float64Array(sut * sat);
    for (const x of M.binalar) {
      const i = Math.floor((x.merkez[0] - b) / dLon), j = Math.floor((x.merkez[1] - g) / dLat);
      hacim[j * sut + i] += (x.kisi || x.alan * 0.2);     // konut ağırlıklı ısınma salımı vekili
    }
    const enCok = Math.max(...hacim);
    hucreler = [];
    for (let j = 0; j < sat; j++) for (let i = 0; i < sut; i++) {
      const v = hacim[j * sut + i];
      if (v <= 0) continue;
      const x0 = b + i * dLon, y0 = g + j * dLat;
      hucreler.push({ i, j, kaynak: 0.5 + 1.2 * Math.pow(v / enCok, 0.6), sira: 0,
        f: { type: 'Feature', id: hucreler.length, properties: { pm: 0 },
          geometry: { type: 'Polygon', coordinates: [[[x0, y0], [x0 + dLon, y0], [x0 + dLon, y0 + dLat], [x0, y0 + dLat], [x0, y0]]] } } });
    }
    // doğalgaz senaryosu için en yoğun hücreler önce
    [...hucreler].sort((a, b) => b.kaynak - a.kaynak).forEach((h, s) => { h.sira = s / hucreler.length; });
    hucreler.dizin = new Map(hucreler.map(h => [h.i + ',' + h.j, h]));
  }

  // Mutlak yükseklik: yerel Terrarium karolarını (z11) kendimiz çözüyoruz.
  // (map.queryTerrainElevation kameraya göre göreli değer döndürür ve yüklenmemiş karoda 0 verir.)
  async function yukseklikOkuyucu(z = 11) {
    const n = 2 ** z, karolar = new Map();
    const karoXY = (lon, lat) => [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n];
    async function karo(x, y) {
      const anahtar = x + '/' + y;
      if (!karolar.has(anahtar)) {
        karolar.set(anahtar, new Promise((tamam) => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas'); c.width = c.height = 256;
            const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
            tamam(ctx.getImageData(0, 0, 256, 256).data);
          };
          img.onerror = () => tamam(null);
          img.src = `data/arazi/${z}/${x}/${y}.png`;
        }));
      }
      return karolar.get(anahtar);
    }
    return async (lon, lat) => {
      const [fx, fy] = karoXY(lon, lat);
      const veri = await karo(Math.floor(fx), Math.floor(fy));
      if (!veri) return null;
      const px = Math.min(255, Math.floor((fx % 1) * 256)), py = Math.min(255, Math.floor((fy % 1) * 256));
      const i = (py * 256 + px) * 4;
      return veri[i] * 256 + veri[i + 1] + veri[i + 2] / 256 - 32768;
    };
  }

  async function kapakIzgarasi() {
    const [b, g, d, k] = [39.18, 39.60, 39.85, 39.90];
    const dLat = KAPAK_HUCRE_M / 110570, dLon = KAPAK_HUCRE_M / (111320 * Math.cos(39.75 * Math.PI / 180));
    const oku = await yukseklikOkuyucu();
    vadiTabani = (await oku(39.4914, 39.7468)) ?? 1215;
    kapakHucreleri = [];
    for (let y = g; y < k; y += dLat) for (let x = b; x < d; x += dLon) {
      const yuk = await oku(x + dLon / 2, y + dLat / 2);
      if (yuk == null) continue;
      kapakHucreleri.push({ yuk, f: { type: 'Feature', properties: { taban: 0, tavan: 0 },
        geometry: { type: 'Polygon', coordinates: [[[x, y], [x + dLon, y], [x + dLon, y + dLat], [x, y + dLat], [x, y]]] } } });
    }
  }

  // ------------------------------------------------------------ bir saati çiz
  function saatCiz(idx) {
    seciliIdx = idx;
    const s = saatler[idx];
    const pm = s.pm2_5 ?? 0;

    // rüzgârın geldiği yöndeki komşudan kirlilik taşınır (yön: rüzgârın geldiği yön, meteorolojik)
    const a = ((s.wind_direction_10m ?? 0) * Math.PI) / 180;
    const di = Math.round(Math.sin(a)), dj = Math.round(Math.cos(a));
    const tasima = Math.min(0.45, (s.wind_speed_10m ?? 0) / 25);
    let toplam = 0;
    for (const h of hucreler) {
      const ust = hucreler.dizin.get((h.i + di) + ',' + (h.j + dj));
      const azalim = h.sira < donusum ? 0.6 : 1;            // varsayım: doğalgaza geçen hücrede salım %40 azalır
      h.deger = ((1 - tasima) * h.kaynak * azalim + tasima * (ust ? ust.kaynak * (ust.sira < donusum ? 0.6 : 1) : 0.4));
      toplam += h.deger;
    }
    const ort = toplam / hucreler.length;
    // dönüşüm yoksa şehir ortalaması = model değeri; dönüşüm varsa salım oranında düşer
    const temel = hucreler.reduce((t, h) => t + h.kaynak, 0) / hucreler.length;
    const olcek = pm / temel;
    const sehirPm = ort * olcek;
    const pusYuk = Math.min(Math.max(s.boundary_layer_height ?? 200, 25), 400);
    for (const h of hucreler) {
      h.f.properties.pm = +(h.deger * olcek).toFixed(1);
      h.f.properties.yukseklik = pusYuk;
    }
    M.harita.getSource('pus').setData({ type: 'FeatureCollection', features: hucreler.map(h => h.f) });

    const inv = inversiyon(s);
    const kapakYuk = Math.min(Math.max(s.boundary_layer_height ?? 1500, 25), 1500);
    const ust = vadiTabani + kapakYuk;
    const gorunen = [];
    for (const k of kapakHucreleri) {
      if (k.yuk >= ust) continue;           // kapak dağ yamacına değdiği yerde biter
      k.f.properties.taban = ust - k.yuk;
      k.f.properties.tavan = ust - k.yuk + 12;
      gorunen.push(k.f);
    }
    M.harita.getSource('kapak').setData({ type: 'FeatureCollection', features: inv ? gorunen : [] });
    M.harita.setPaintProperty('pus', 'fill-extrusion-opacity', inv ? 0.42 : 0.22);

    durumYaz(s, sehirPm, inv);
  }

  function durumYaz(s, sehirPm, inv) {
    const kutu = document.getElementById('hv-durum');
    if (!kutu) return;
    const tahmin = seciliIdx > suankiIdx;
    kutu.innerHTML = `
      <div class="sayilar">
        <div class="sayi" style="grid-column: span 2">
          <b style="color:${renk(sehirPm)}; font-size:30px">${sehirPm.toFixed(1)} <small style="font-size:13px">µg/m³ PM2.5</small></b>
          <span>${tahmin ? 'Tahmin' : 'Model'} · DSÖ günlük sınırı ${WHO_GUNLUK} ${donusum ? '· doğalgaz senaryosu uygulandı' : ''} <span class="gercek">Open-Meteo</span></span>
        </div>
        <div class="sayi ${inv ? 'kirmizi' : 'yesil'}"><b>${inv ? 'VAR' : 'YOK'}</b><span>inversiyon</span></div>
        <div class="sayi"><b>${s.boundary_layer_height != null ? Math.round(s.boundary_layer_height) + ' m' : '–'}</b><span>karışım katmanı</span></div>
        <div class="sayi"><b>${s.temperature_2m?.toFixed(1)}° / ${s.temperature_850hPa?.toFixed(1)}°</b><span>yer / ~300 m yukarısı</span></div>
        <div class="sayi"><b>${s.wind_speed_10m?.toFixed(0)} km/s</b><span>rüzgâr</span></div>
      </div>`;
  }

  // ------------------------------------------------------------ uyarı ve grafik
  function uyariYaz() {
    const ileri = saatler.slice(suankiIdx, suankiIdx + 36);
    const kritik = ileri.filter(s => inversiyon(s) && (s.pm2_5 ?? 0) > WHO_GUNLUK);
    const kutu = document.getElementById('hv-uyari');
    if (!kritik.length) {
      kutu.className = 'uyari-kutu sakin';
      kutu.innerHTML = '<b>Önümüzdeki 36 saat sakin.</b> İnversiyon ile birlikte DSÖ sınırını aşan saat beklenmiyor.';
      return;
    }
    const enKotu = kritik.reduce((a, b) => (b.pm2_5 > a.pm2_5 ? b : a));
    kutu.className = 'uyari-kutu';
    kutu.innerHTML = `<b>⚠ Ova kapanıyor: ${fmt(kritik[0].t)}</b><br>
      Önümüzdeki 36 saatte ${kritik.length} saat inversiyon + DSÖ sınırı aşımı. En kötü saat ${fmt(enKotu.t)} (${enKotu.pm2_5.toFixed(1)} µg/m³).
      <ul><li>Sabah 06–09 toplu taşıma indirimi</li><li>Kömür kullanan mahallelere SMS: "Bu gece sobayı alttan yakın / nemli kömür yakmayın"</li>
      <li>Okullarda bahçe etkinliklerini iç mekâna alın</li><li>Kronik hastalara (KOAH, astım) ASM üzerinden uyarı</li></ul>
      <button class="buton" id="hv-git">Bu saate git</button>`;
    document.getElementById('hv-git').onclick = () => pencereAc(Math.max(0, suankiIdx - 24), suankiIdx + 72, saatler.indexOf(enKotu));
  }

  function grafikCiz() {
    const tuval = document.getElementById('hv-grafik');
    if (!tuval) return;
    const gunler = veri.ozet.gunluk.slice(-75);
    const dpr = window.devicePixelRatio || 1, w = tuval.clientWidth, h = tuval.clientHeight;
    tuval.width = w * dpr; tuval.height = h * dpr;
    const c = tuval.getContext('2d'); c.scale(dpr, dpr);
    const enCok = Math.max(30, ...gunler.map(g => g.pm2_5 || 0));
    const bw = w / gunler.length;
    gunler.forEach((g, i) => {
      const y = h - 14 - ((g.pm2_5 || 0) / enCok) * (h - 22);
      c.fillStyle = renk(g.pm2_5); c.globalAlpha = g.tahmin ? 0.45 : 0.9;
      c.fillRect(i * bw + 0.5, y, Math.max(1, bw - 1), h - 14 - y);
      if (g.inversiyon_saat >= 6) { c.globalAlpha = 0.9; c.fillStyle = '#9fb4ff'; c.fillRect(i * bw + 0.5, h - 10, Math.max(1, bw - 1), 4); }
    });
    c.globalAlpha = 1;
    const wy = h - 14 - (WHO_GUNLUK / enCok) * (h - 22);
    c.strokeStyle = '#ff4d4f'; c.setLineDash([4, 3]); c.beginPath(); c.moveTo(0, wy); c.lineTo(w, wy); c.stroke();
    c.setLineDash([]); c.fillStyle = '#ff8a8a'; c.font = '10px Segoe UI'; c.fillText('DSÖ 15', 2, wy - 3);
    c.fillStyle = '#8a96a8'; c.fillText(gunler[0].gun, 2, h - 1); c.fillText(gunler[gunler.length - 1].gun, w - 58, h - 1);
  }

  // ------------------------------------------------------------ zaman penceresi
  function pencereAc(bas, son, hedef) {
    bas = Math.max(0, bas); son = Math.min(saatler.length - 1, son);
    pencere = [bas, son];
    M.zamanCubugu({
      adet: son - bas + 1, baslangic: (hedef ?? suankiIdx) - bas, hiz: 140,
      etiket: i => `${fmt(saatler[bas + i].t)}${bas + i > suankiIdx ? ' · tahmin' : ''}`,
      degisti: i => saatCiz(bas + i),
    });
  }

  // ------------------------------------------------------------ mod tanımı
  Motor.modEkle({
    id: 'hava', ad: 'Hava kirliliği',

    async kur(m) {
      M = m;
      veri = await M.yukle('hava_saatlik.json');
      saatler = veri.saatler;
      const simdi = new Date();
      const anahtar = `${simdi.getFullYear()}-${String(simdi.getMonth() + 1).padStart(2, '0')}-${String(simdi.getDate()).padStart(2, '0')}T${String(simdi.getHours()).padStart(2, '0')}:00`;
      suankiIdx = Math.max(0, saatler.findIndex(s => s.t >= anahtar));
      if (saatler[suankiIdx].t < anahtar) suankiIdx = saatler.length - 1;

      pusIzgarasi();
      await kapakIzgarasi();
      const h = M.harita;
      h.addSource('pus', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      h.addLayer({ id: 'pus', type: 'fill-extrusion', source: 'pus', layout: { visibility: 'none' },
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'pm'], 5, '#3ddc97', 12, '#b5e655', 18, '#ffd166', 28, '#ff8a3d', 40, '#ff3b3b', 60, '#b23bff'],
          'fill-extrusion-height': ['get', 'yukseklik'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.4,
        } });
      h.addSource('kapak', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      h.addLayer({ id: 'kapak', type: 'fill-extrusion', source: 'kapak', layout: { visibility: 'none' },
        paint: { 'fill-extrusion-color': '#9fb4ff', 'fill-extrusion-base': ['get', 'taban'], 'fill-extrusion-height': ['get', 'tavan'], 'fill-extrusion-opacity': 0.22 } });
      M.ipucu('pus', p => `Bu hücrede PM2.5 ≈ <b>${p.pm}</b> µg/m³<br><span class="alt">Şehir değeri gerçek, mahalle dağılımı <span class="simule">simüle</span></span>`);
    },

    ac(panel) {
      M.gorunur(KATMANLAR, true);
      M.binaRenkle(() => '#20293a');
      const o = veri.ozet;
      const kat = (o.kis_inversiyonlu_gun_ort_pm25 / o.kis_inversiyonsuz_gun_ort_pm25 - 1) * 100;
      const enKirli = o.en_kirli_10_gun.map(g => `<option value="${g.gun}">${g.gun} · ${g.pm2_5} µg/m³ · ${g.inversiyon_saat} sa inversiyon</option>`).join('');
      panel.innerHTML = `
        <h2>Ova Kapanı</h2>
        <p class="alt">Erzincan, Kara Rapor 2025'te havası en kirli 2. il (2024 verisi). Ova çevresindeki dağlar, inversiyon gecelerinde dumanı şehrin üstüne hapsediyor.</p>
        <div id="hv-durum"></div>
        <div id="hv-uyari" class="uyari-kutu"></div>
        <h3>Zaman</h3>
        <select id="hv-pencere">
          <option value="simdi">Şimdi (−2 gün / +3 gün tahmin)</option>
          <optgroup label="Model verisinde en kirli 10 gün">${enKirli}</optgroup>
        </select>
        <h3>Son 75 gün <span class="gercek">Open-Meteo / CAMS</span></h3>
        <canvas id="hv-grafik" class="grafik"></canvas>
        <div class="lejant"><span><i style="background:#9fb4ff"></i>≥6 saat inversiyon olan gün</span><span><i style="background:#ff4d4f"></i>DSÖ günlük sınırı</span></div>
        <h3>${o.donem[0]} – ${o.donem[1]} (${o.gun_sayisi} gün)</h3>
        <div class="sayilar">
          <div class="sayi kirmizi"><b>${o.who_gunluk_pm25_asim_gun}</b><span>gün DSÖ sınırının üstünde</span></div>
          <div class="sayi sari"><b>${(o.kis_ort_pm25 / o.yaz_ort_pm25).toFixed(1)}×</b><span>kış / yaz PM2.5</span></div>
          <div class="sayi sari"><b>+%${Math.round(kat)}</b><span>inversiyonlu kış günü, inversiyonsuza göre</span></div>
          <div class="sayi"><b>${o.kis_inversiyonlu_gun_sayisi}</b><span>kış gününde ≥6 sa inversiyon</span></div>
        </div>
        <h3>Senaryo: doğalgaz dönüşümü</h3>
        <label>En yoğun konut hücrelerinin <b id="hv-donusum-y">%0</b>'ı doğalgaza geçerse</label>
        <input id="hv-donusum" type="range" min="0" max="60" step="5" value="${donusum * 100}">
        <p class="alt">Varsayım: dönüşen hücrede ısınma kaynaklı salım %40 azalır. Erzincan'da doğalgaza geçişten sonra PM10 ve SO2'nin belirgin düştüğü akademik çalışmalarda raporlandı. <span class="simule">simüle</span></p>
        <h3>Not</h3>
        <p class="alt">PM2.5 ve meteoroloji CAMS/Open-Meteo modelinden (~11 km). Model, sobadan kaynaklanan yerel kirliliği genelde <b>olduğundan düşük</b> gösterir. Resmi istasyon ölçümleri sim.csb.gov.tr'den indirilebilir. Mahalle dağılımı <span class="simule">simüle</span>.</p>`;

      uyariYaz();
      requestAnimationFrame(grafikCiz);
      document.getElementById('hv-pencere').onchange = (e) => {
        if (e.target.value === 'simdi') return pencereAc(suankiIdx - 48, suankiIdx + 72);
        const bas = saatler.findIndex(s => s.t.startsWith(e.target.value));
        pencereAc(bas - 24, bas + 48, bas + 7);   // en kirli günün sabah 07:00'si
      };
      const don = document.getElementById('hv-donusum');
      don.oninput = () => { donusum = +don.value / 100; document.getElementById('hv-donusum-y').textContent = `%${don.value}`; saatCiz(seciliIdx); };
      don.oninput();
      pencereAc(suankiIdx - 48, suankiIdx + 72);
    },

    kapat() {
      M.gorunur(KATMANLAR, false);
    },
  });
})();

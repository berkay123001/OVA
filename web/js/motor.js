/* Erzincan Dijital İkiz – ortak 3B harita motoru.
 *
 * Her senaryo (deprem, hava, kar, ...) bir "mod" olarak eklenir:
 *
 *   Motor.modEkle({
 *     id: 'ornek', ad: 'Örnek',
 *     async kur(M)   { ... katmanları bir kez ekle (gizli) ... },
 *     ac(panel, M)   { ... katmanları göster, paneli doldur ... },
 *     kapat(M)       { ... katmanları gizle, zaman çubuğunu kapat ... },
 *   });
 *
 * Mod içinde kullanılabilecek yardımcılar: M.harita (maplibregl.Map), M.veri (yüklü GeoJSON'lar),
 * M.binalar (zenginleştirilmiş bina listesi), M.binaRenkle(fn), M.gorunur(id, bool), M.zamanCubugu(...),
 * M.ipucu(katman, fn), M.mesafeKm(a, b), M.yukle(ad).
 */
const Motor = (() => {
  const MERKEZ = [39.4914, 39.7468];
  const VARSAYILAN_RENK = '#2b3a4f';
  const modlar = [];
  let aktif = null;

  const M = {
    harita: null,
    veri: {},
    binalar: [],
    modEkle(mod) { modlar.push(mod); },
  };

  // ------------------------------------------------------------ yardımcılar
  M.yukle = async (ad) => {
    if (!M.veri[ad]) {
      const cevap = await fetch(`data/${ad}`);
      if (!cevap.ok) throw new Error(`${ad} yüklenemedi (${cevap.status})`);
      M.veri[ad] = await cevap.json();
    }
    return M.veri[ad];
  };

  M.mesafeKm = ([lon1, lat1], [lon2, lat2]) => {
    const r = Math.PI / 180;
    const a = Math.sin((lat2 - lat1) * r / 2) ** 2 +
      Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(a));
  };

  // Aynı bina her açılışta aynı "rastgele" değeri alsın diye kimlikten sayı üretir (0..1)
  M.ozet = (metin) => {
    let h = 2166136261;
    for (let i = 0; i < metin.length; i++) { h ^= metin.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ((h >>> 0) % 100000) / 100000;
  };

  M.gorunur = (ids, acik) => {
    for (const id of [].concat(ids)) {
      if (M.harita.getLayer(id)) M.harita.setLayoutProperty(id, 'visibility', acik ? 'visible' : 'none');
    }
  };

  M.binaRenkle = (fn) => {
    for (const b of M.binalar) {
      M.harita.setFeatureState({ source: 'binalar', id: b.fid }, { renk: fn ? fn(b) : null });
    }
  };

  M.ipucu = (katman, fn) => {
    const kutu = document.getElementById('ipucu');
    M.harita.on('mousemove', katman, (e) => {
      const f = e.features && e.features[0];
      if (!f) return;
      const html = fn(f.properties, f);
      if (!html) return;
      kutu.innerHTML = html;
      kutu.style.left = (e.point.x + 14) + 'px';
      kutu.style.top = (e.point.y + 14) + 'px';
      kutu.hidden = false;
      M.harita.getCanvas().style.cursor = 'pointer';
    });
    M.harita.on('mouseleave', katman, () => { kutu.hidden = true; M.harita.getCanvas().style.cursor = ''; });
  };

  let zamanTimer = null;
  M.zamanCubugu = (ayar) => {
    const kutu = document.getElementById('zaman');
    const kay = document.getElementById('kaydirici');
    const etiket = document.getElementById('zaman-etiket');
    const oynat = document.getElementById('oynat');
    clearInterval(zamanTimer); zamanTimer = null; oynat.textContent = '▶';
    if (!ayar) { kutu.hidden = true; return; }
    kutu.hidden = false;
    kay.max = ayar.adet - 1;
    kay.value = ayar.baslangic ?? 0;
    const guncelle = () => { const i = +kay.value; etiket.textContent = ayar.etiket(i); ayar.degisti(i); };
    kay.oninput = guncelle;
    oynat.onclick = () => {
      if (zamanTimer) { clearInterval(zamanTimer); zamanTimer = null; oynat.textContent = '▶'; return; }
      oynat.textContent = '❚❚';
      zamanTimer = setInterval(() => {
        kay.value = (+kay.value + (ayar.adim || 1)) % ayar.adet;
        guncelle();
      }, ayar.hiz || 120);
    };
    M.zamanAyarla = (i) => { kay.value = i; guncelle(); };
    guncelle();
  };

  // ------------------------------------------------------------ binalar
  // OSM'de Erzincan binalarının neredeyse hiçbirinde kat bilgisi yok: türüne göre tahmin edilir (SİMÜLE).
  function katTahmin(tur, r, alan) {
    if (['house', 'detached', 'bungalow', 'farm', 'shed', 'garage', 'garages', 'hut', 'roof', 'cabin'].includes(tur)) return 1 + Math.round(r);
    if (['industrial', 'warehouse', 'service', 'barn', 'greenhouse'].includes(tur)) return 1;
    if (['mosque', 'church'].includes(tur)) return 3;
    if (['school', 'hospital', 'university', 'public', 'government', 'civic', 'office', 'dormitory', 'college'].includes(tur)) return 3 + Math.round(r * 2);
    if (['commercial', 'retail', 'hotel'].includes(tur)) return 2 + Math.round(r * 3);
    if (alan < 60) return 1 + Math.round(r);
    // apartments / residential / yes: Erzincan'da 1992 sonrası tipik 4-8 kat
    return 3 + Math.round(r * r * 6);
  }

  function binalariHazirla(geo) {
    const KONUT = new Set(['yes', 'apartments', 'residential', 'house', 'detached', 'terrace', 'dormitory']);
    geo.features.forEach((f, i) => {
      const p = f.properties;
      const halka = f.geometry.coordinates[0];
      let x = 0, y = 0, alan = 0;
      const kLat = Math.cos(halka[0][1] * Math.PI / 180) * 111320, kLon = 111320;
      for (let j = 0; j < halka.length - 1; j++) {
        const [x1, y1] = halka[j], [x2, y2] = halka[j + 1];
        alan += (x1 * kLat) * (y2 * kLon) - (x2 * kLat) * (y1 * kLon);
        x += x1; y += y1;
      }
      alan = Math.abs(alan) / 2;
      const r = M.ozet(p.id);
      const katGercek = parseInt(p.kat, 10);
      const kat = katGercek > 0 ? katGercek : katTahmin(p.tur, r, alan);
      // Yapım dönemi açık veride yok: dağılım varsayımıyla SİMÜLE edilir (sunumda belirtilmeli)
      const r2 = M.ozet(p.id + 'd');
      const donem = r2 < 0.30 ? 'once1992' : r2 < 0.65 ? '1992-2007' : r2 < 0.85 ? '2007-2018' : '2018sonra';
      p.fid = i;
      p.kat = kat;
      p.kat_kaynak = katGercek > 0 ? 'OSM' : 'tahmin';
      p.yukseklik = parseFloat(p.yukseklik) || kat * 3.1;
      p.alan = Math.round(alan);
      p.donem = donem;
      p.kisi = KONUT.has(p.tur) && alan > 40 ? Math.round(alan * 0.8 * kat / 35) : 0;
      M.binalar.push({ fid: i, id: p.id, merkez: [x / (halka.length - 1), y / (halka.length - 1)], ...p });
    });
  }

  // ------------------------------------------------------------ katmanlar
  function stil() {
    return {
      version: 8,
      sources: {
        dem: {
          type: 'raster-dem', tiles: [new URL('data/arazi/{z}/{x}/{y}.png', location.href).href.replace('%7Bz%7D', '{z}').replace('%7Bx%7D', '{x}').replace('%7By%7D', '{y}')],
          tileSize: 256, encoding: 'terrarium', maxzoom: 12, bounds: [39.10, 39.50, 39.95, 40.00],
          attribution: 'Yükseklik: Mapzen/AWS Terrarium',
        },
      },
      layers: [
        { id: 'zemin', type: 'background', paint: { 'background-color': '#0b0f17' } },
        { id: 'golge', type: 'hillshade', source: 'dem',
          paint: { 'hillshade-shadow-color': '#05070b', 'hillshade-highlight-color': '#2a3850', 'hillshade-accent-color': '#101826', 'hillshade-exaggeration': 0.6 } },
      ],
    };
  }

  function katmanlariEkle() {
    const h = M.harita;
    h.addSource('sular', { type: 'geojson', data: M.veri['sular.geojson'] });
    h.addLayer({ id: 'sular', type: 'line', source: 'sular',
      paint: { 'line-color': '#1f6fb2', 'line-width': ['match', ['get', 'tur'], 'river', 4, 1.5], 'line-opacity': 0.8 } });

    h.addSource('yollar', { type: 'geojson', data: M.veri['yollar.geojson'] });
    h.addLayer({ id: 'yollar', type: 'line', source: 'yollar',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'sinif'], ['motorway', 'trunk', 'primary', 'trunk_link', 'primary_link'], '#5b6b82', ['secondary', 'tertiary', 'secondary_link'], '#46546a', '#323d4f'],
        'line-width': ['interpolate', ['linear'], ['zoom'], 12, ['match', ['get', 'sinif'], ['motorway', 'trunk', 'primary'], 2, 0.6], 16, ['match', ['get', 'sinif'], ['motorway', 'trunk', 'primary'], 9, ['secondary', 'tertiary'], 6, 3]],
      } });

    h.addSource('binalar', { type: 'geojson', data: M.veri['binalar.geojson'], promoteId: 'fid' });
    h.addLayer({ id: 'binalar', type: 'fill-extrusion', source: 'binalar',
      paint: {
        'fill-extrusion-color': ['coalesce', ['feature-state', 'renk'], VARSAYILAN_RENK],
        'fill-extrusion-height': ['get', 'yukseklik'],
        'fill-extrusion-opacity': 0.92,
        'fill-extrusion-vertical-gradient': true,
      } });

    h.addSource('noktalar', { type: 'geojson', data: M.veri['noktalar.geojson'] });
    h.addLayer({ id: 'noktalar', type: 'circle', source: 'noktalar',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 3, 16, 7],
        'circle-color': ['match', ['get', 'kategori'], 'saglik', '#ff5c8a', 'egitim', '#ffd166', 'itfaiye', '#ff7b00', 'polis', '#4cc9f0', 'acik_alan', '#3ddc97', 'toplanma', '#3ddc97', '#aaaaaa'],
        'circle-stroke-color': '#0b0f17', 'circle-stroke-width': 1.5,
      } });

    const KAT = { saglik: 'Sağlık', egitim: 'Eğitim', itfaiye: 'İtfaiye', polis: 'Polis', acik_alan: 'Park / açık alan', toplanma: 'Toplanma alanı', otogar: 'Otogar' };
    M.ipucu('noktalar', p => `<b>${p.ad || '(adsız)'}</b><br>${KAT[p.kategori] || p.kategori}`);
    M.ipucu('binalar', (p, f) => {
      const ek = M.binaIpucuEki ? M.binaIpucuEki(p, f) : '';
      return `<b>${p.ad || 'Bina'}</b> <span class="alt">(${p.tur})</span><br>` +
        `${p.kat} kat <span class="alt">(${p.kat_kaynak})</span> · ${p.alan} m²` +
        (p.kisi ? ` · ~${p.kisi} kişi <span class="simule">tahmin</span>` : '') + ek;
    });
  }

  // ------------------------------------------------------------ arayüz
  function sekmeler() {
    const nav = document.getElementById('modlar');
    nav.innerHTML = '';
    for (const mod of modlar) {
      const b = document.createElement('button');
      b.textContent = mod.ad;
      b.onclick = () => modAc(mod.id);
      b.dataset.id = mod.id;
      nav.appendChild(b);
    }
  }

  async function modAc(id) {
    const mod = modlar.find(m => m.id === id);
    if (!mod || mod === aktif) return;
    if (aktif && aktif.kapat) aktif.kapat(M);
    M.binaRenkle(null);
    M.binaIpucuEki = null;
    M.zamanCubugu(null);
    const panel = document.getElementById('panel');
    panel.innerHTML = '';
    aktif = mod;
    document.querySelectorAll('#modlar button').forEach(b => b.classList.toggle('aktif', b.dataset.id === id));
    if (!mod._kuruldu) { await mod.kur?.(M); mod._kuruldu = true; }
    mod.ac?.(panel, M);
    history.replaceState(null, '', '#' + id);
  }
  M.modAc = modAc;

  // ------------------------------------------------------------ genel bakış modu
  M.modEkle({
    id: 'sehir', ad: 'Şehir',
    ac(panel) {
      const n = M.veri['noktalar.geojson'].features.reduce((s, f) => (s[f.properties.kategori] = (s[f.properties.kategori] || 0) + 1, s), {});
      const kisi = M.binalar.reduce((s, b) => s + b.kisi, 0);
      const katli = M.binalar.filter(b => b.kat_kaynak === 'OSM').length;
      panel.innerHTML = `
        <h2>Erzincan merkez</h2>
        <p class="alt">OpenStreetMap, USGS, GEM ve Open-Meteo verileriyle kurulmuş 3B şehir modeli. Bir senaryo seçmek için üstteki sekmeleri kullanın.</p>
        <h3>Haritadaki veri</h3>
        <div class="sayilar">
          <div class="sayi"><b>${M.binalar.length.toLocaleString('tr')}</b><span>bina <span class="gercek">OSM</span></span></div>
          <div class="sayi"><b>${M.veri['yollar.geojson'].features.length.toLocaleString('tr')}</b><span>yol parçası <span class="gercek">OSM</span></span></div>
          <div class="sayi"><b>${n.egitim || 0}</b><span>okul / kampüs</span></div>
          <div class="sayi"><b>${n.saglik || 0}</b><span>hastane / klinik</span></div>
          <div class="sayi"><b>${n.acik_alan || 0}</b><span>park / açık alan</span></div>
          <div class="sayi kirmizi"><b>${n.toplanma || 0}</b><span>resmi toplanma alanı (OSM)</span></div>
        </div>
        <h3>Dikkat</h3>
        <p>Kat bilgisi yalnızca <b>${katli}</b> binada var, diğerlerinin yüksekliği türüne göre <span class="simule">tahmin</span>. Nüfus (~${kisi.toLocaleString('tr')} kişi) de taban alanı × kat ile <span class="simule">tahmin</span>.</p>
        <p class="alt">AFAD toplanma alanları açık veri olarak yayınlanmıyor (yalnızca e-Devlet'te tek tek sorgulanıyor).</p>
        <h3>Lejant</h3>
        <div class="lejant">
          <span><i style="background:#ff5c8a"></i>Sağlık</span><span><i style="background:#ffd166"></i>Eğitim</span>
          <span><i style="background:#ff7b00"></i>İtfaiye</span><span><i style="background:#4cc9f0"></i>Polis</span>
          <span><i style="background:#3ddc97"></i>Park</span>
        </div>`;
    },
  });

  // ------------------------------------------------------------ başlat
  M.baslat = async () => {
    const durum = document.getElementById('durum');
    await Promise.all(['binalar.geojson', 'yollar.geojson', 'sular.geojson', 'noktalar.geojson'].map(M.yukle));
    binalariHazirla(M.veri['binalar.geojson']);

    M.harita = new maplibregl.Map({
      container: 'harita', style: stil(), center: MERKEZ, zoom: 13.4, pitch: 62, bearing: -22,
      maxPitch: 80, antialias: true, attributionControl: false,
    });
    M.harita.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '© OpenStreetMap katkıcıları · USGS · GEM · Open-Meteo/CAMS' }), 'bottom-left');
    M.harita.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-left');
    window.harita = M.harita; // konsoldan denemek için

    await new Promise(r => M.harita.on('load', r));
    // Abartı 1: hava modundaki inversiyon kapağı mutlak yükseklikle (m) hesaplanıyor, arazi de gerçek ölçekte olmalı
    M.harita.setTerrain({ source: 'dem', exaggeration: 1 });
    katmanlariEkle();
    sekmeler();
    durum.textContent = `${M.binalar.length.toLocaleString('tr')} bina · 3B model hazır`;
    const ilk = location.hash.slice(1);
    await modAc(modlar.some(m => m.id === ilk) ? ilk : 'sehir');
  };

  return M;
})();

/* OVA – açık, canlı 3B maket harita.
 * Her katman gerçek veriden otomatik üretilir; renkler TEMA nesnesinden gelir (stili değiştirmek için yalnızca TEMA'yı değiştir).
 *   Arazi şekli : AWS Terrarium (data/arazi)
 *   Zemin rengi : ESA WorldCover 10 m 2021, kendi paletimizle (data/zemin.png, scripts/veri_indir.py zemin)
 *   Binalar     : Microsoft Global ML Building Footprints, yükseklik TEMSİLİ (data/binalar_ms.geojson)
 *   Yol, su     : OpenStreetMap
 */
const OvaHarita = (() => {
  const TEMA = {
    zemin: '#d6cca0',            // zemin görüntüsünün dışı: bozkır rengiyle aynı, kenar görünmesin
    gokyuzu: '#b9d6ee', ufuk: '#eef2f4', sis: '#f1efe9',
    sinir: [38.95, 39.42, 40.10, 40.08],  // kamera bu alanın dışına çıkmaz (batı, güney, doğu, kuzey)
    golgeKoyu: 'rgba(84, 66, 46, 0.42)', golgeAcik: 'rgba(255, 255, 255, 0.30)',
    su: '#6fa8d6',
    yolDolgu: '#ffffff', yolKenar: '#d9cfbf',
    bina: '#fbf9f4', binaUst: '#ffffff',
    arazi_abartma: 1.25,
  };

  const kok = location.href.replace(/[^/]*([?#].*)?$/, '');

  async function json(ad) {
    const r = await fetch(`data/${ad}`);
    if (!r.ok) throw new Error(`${ad} yüklenemedi`);
    return r.json();
  }

  async function baslat(kapId, secenek = {}) {
    const [zemin, binalar, yollar, sular] = await Promise.all(
      ['zemin.json', 'binalar_ms.geojson', 'yollar.geojson', 'sular.geojson'].map(json));

    const dem = { type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 12,
                  bounds: [39.10, 39.50, 39.95, 40.00], tiles: [kok + 'data/arazi/{z}/{x}/{y}.png'] };
    const harita = new maplibregl.Map({
      container: kapId,
      center: secenek.merkez || [39.493, 39.733],
      zoom: secenek.zoom ?? 12.9, pitch: secenek.pitch ?? 64, bearing: secenek.bearing ?? -18,
      maxPitch: 80, antialias: true, attributionControl: { compact: false },
      maxBounds: [[TEMA.sinir[0], TEMA.sinir[1]], [TEMA.sinir[2], TEMA.sinir[3]]],
      style: {
        version: 8,
        sources: {
          dem: { ...dem, attribution: 'Yükseklik: AWS Terrarium · Zemin: ESA WorldCover 2021 · Binalar: Microsoft · © OpenStreetMap' },
          dem_golge: { ...dem },  // gölgelendirme ayrı kaynaktan: MapLibre aynı kaynağı arazi ve gölge için paylaşınca kalite düşüyor
          zemin: { type: 'image', url: kok + 'data/zemin.png', coordinates: zemin.koseler },
        },
        sky: { 'sky-color': TEMA.gokyuzu, 'horizon-color': TEMA.ufuk, 'fog-color': TEMA.sis,
               'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.4, 'fog-ground-blend': 0.25, 'atmosphere-blend': 0 },
        light: { anchor: 'map', position: [1.4, 215, 40], color: '#ffffff', intensity: 0.32 },
        layers: [
          { id: 'zemin-renk', type: 'background', paint: { 'background-color': TEMA.zemin } },
          { id: 'zemin', type: 'raster', source: 'zemin', paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear' } },
          { id: 'golge', type: 'hillshade', source: 'dem_golge',
            paint: { 'hillshade-shadow-color': TEMA.golgeKoyu, 'hillshade-highlight-color': TEMA.golgeAcik,
                     'hillshade-accent-color': 'rgba(0,0,0,0)', 'hillshade-exaggeration': 0.55,
                     'hillshade-illumination-direction': 315 } },
        ],
      },
    });
    harita.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-left');

    await new Promise(r => harita.on('load', r));
    harita.setTerrain({ source: 'dem', exaggeration: TEMA.arazi_abartma });
    harita.getSource('zemin').setCoordinates(zemin.koseler);

    harita.addSource('sular', { type: 'geojson', data: sular });
    harita.addLayer({ id: 'sular', type: 'line', source: 'sular',
      paint: { 'line-color': TEMA.su, 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.2, 16, 5] } });

    harita.addSource('yollar', { type: 'geojson', data: yollar });
    const genislik = (carpan) => ['interpolate', ['exponential', 1.6], ['zoom'], 11, 0.4 * carpan, 17,
      ['*', carpan, ['match', ['get', 'sinif'], ['motorway', 'trunk', 'primary'], 9, ['secondary', 'tertiary'], 6, 3]]];
    harita.addLayer({ id: 'yol-kenar', type: 'line', source: 'yollar', minzoom: 12.5,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': TEMA.yolKenar, 'line-width': genislik(1.35) } });
    harita.addLayer({ id: 'yollar', type: 'line', source: 'yollar',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': TEMA.yolDolgu, 'line-width': genislik(1),
               'line-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0.55, 13, 1] } });

    harita.addSource('binalar', { type: 'geojson', data: binalar, promoteId: 'fid' });
    harita.addLayer({ id: 'binalar', type: 'fill-extrusion', source: 'binalar', minzoom: 11,
      paint: {
        'fill-extrusion-color': ['coalesce', ['feature-state', 'renk'],
          ['interpolate', ['linear'], ['get', 'kat'], 1, TEMA.bina, 5, TEMA.binaUst]],
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 11, 0, 12.5, ['get', 'yukseklik']],
        'fill-extrusion-opacity': 1,
        'fill-extrusion-vertical-gradient': true,
      } });

    harita.getContainer().dataset.hazir = '1';
    window.ovaHarita = harita;  // hata ayıklama için (window.harita sayfadaki #harita div'iyle çakışıyor)
    return harita;
  }

  return { baslat, TEMA };
})();

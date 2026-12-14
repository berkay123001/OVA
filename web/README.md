# Erzincan Dijital İkiz (3B simülasyon iskeleti)

> ⚠️ **Bu ilk sürümdeki deprem hasarı, nüfus, barınak kapasitesi ve mahalle bazında hava dağılımı DAYANAKSIZ varsayımlara dayanıyor. Sunumda kullanmayın.** Ayrıntı: [arastirma/salih/05-veri-denetimi.md](../arastirma/salih/05-veri-denetimi.md)

MapLibre GL tabanlı, **mod eklenebilen** 3B Erzincan modeli. Tüm veri ve kütüphaneler repoda olduğu için **internetsiz çalışır**.

```powershell
python -m http.server 8765 --directory web
# tarayıcı: http://localhost:8765
```

`index.html` doğrudan dosya olarak açılmaz, `fetch` için yerel sunucu gerekir.

## Modlar

| Sekme | Ne gösteriyor | Gerçek veri | Simüle |
|---|---|---|---|
| Şehir | Binalar, yollar, okul/hastane/park, arazi | OSM, AWS Terrarium | Kat sayısı ve nüfus (OSM'de kat bilgisi 4.248 binanın 7'sinde var) |
| Deprem | 1939 M7.8, 1949 M6.8, 1992 M6.7… tekrarı; dalga animasyonu, bina hasarı, kış gecesi barınma | USGS kataloğu (1900–bugün, M3.5+), GEM aktif faylar | Yapım dönemi, kırılganlık, barınak kapasitesi |
| Hava kirliliği | Saatlik PM2.5, inversiyon kapağı (dağ yamacına değince biter), pus, 36 saatlik uyarı, doğalgaz senaryosu | Open-Meteo/CAMS saatlik PM2.5/PM10/NO2/SO2, 850 hPa ve yer sıcaklığı, karışım katmanı, rüzgâr (Kas 2024 – bugün + 3 gün tahmin) | Mahalle dağılımı, doğalgaz etkisi (%40 varsayım) |

Simüle edilen her değer arayüzde turuncu **"simüle" / "tahmin"** etiketiyle gösteriliyor. Jüriye bu şekilde anlatın.

## Yeni mod eklemek (ör. kar / karla mücadele)

`web/js/mod-ornek.js` dosyasını oluşturup `index.html`'e ekleyin:

```js
Motor.modEkle({
  id: 'kar', ad: 'Kar',
  async kur(M) {        // bir kez: veri yükle, katman ekle (gizli)
    const yollar = M.veri['yollar.geojson'];
    M.harita.addLayer({ id: 'kar-yol', type: 'line', source: 'yollar', layout: { visibility: 'none' },
      paint: { 'line-color': '#fff', 'line-width': 3 } });
  },
  ac(panel, M) {        // sekmeye her geçişte
    M.gorunur('kar-yol', true);
    panel.innerHTML = '<h2>Kar</h2>';
    M.binaRenkle(b => b.kat > 5 ? '#ff3b3b' : null);           // binaları boya
    M.zamanCubugu({ adet: 24, etiket: i => i + ':00', degisti: i => {} });
  },
  kapat(M) { M.gorunur('kar-yol', false); },
});
```

Yardımcılar: `M.harita`, `M.veri`, `M.binalar` (merkez, kat, alan, kisi, donem…), `M.binaRenkle`, `M.gorunur`, `M.zamanCubugu`, `M.ipucu`, `M.mesafeKm`, `M.yukle`.

## Veriyi yenilemek

```powershell
python scripts/veri_indir.py            # hepsi
python scripts/veri_indir.py hava       # sadece hava (her sabah tahmini güncellemek için)
```

Salonun ağında `overpass-api.de` yasaklı. Script önce `maps.mail.ru` yedek sunucusunu dener, ağ koparsa tekrar dener.

## Dosyalar

```
web/
  index.html, css/stil.css
  js/motor.js        ortak motor: harita, arazi, binalar, sekmeler, zaman çubuğu
  js/mod-deprem.js   deprem senaryosu
  js/mod-hava.js     Ova Kapanı
  vendor/            MapLibre GL 4.7.1 (çevrimdışı)
  data/              binalar, yollar, sular, noktalar, depremler, faylar, hava_saatlik.json, arazi/ (z4–12)
scripts/veri_indir.py
```

Lisanslar: © OpenStreetMap katkıcıları (ODbL), USGS (kamu malı), GEM Global Active Faults (CC BY-SA 4.0), Open-Meteo/CAMS (CC BY 4.0), Mapzen/AWS Terrarium.

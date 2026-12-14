# Veri erişimi ve teknik yığın

14 Aralık 2026'da salondaki ağdan denendi.

## Bu ağdan çalışmayanlar

- **overpass-api.de (OpenStreetMap sorgu servisi):** Bu ağın sorguları kalıcı olarak yasaklanmış. Servisin cevabı: *"Your queries are permanently banned from overpass-api.de"*. **Overpass Turbo** da aynı servisi kullandığı için büyük ihtimalle çalışmaz.
- **overpass.kumi.systems ve overpass.private.coffee:** Yedek sunucular sunucu taraflı hata verdi.
- **Alternatifler (denenmedi):** BBBike'tan özel bölge kesiti, Geofabrik Türkiye `.osm.pbf` dosyası (büyük, `.gitignore` zaten `*.pbf` hariç tutuyor) ya da mobil hattan Overpass.

## Bu ağdan çalışanlar

**Open-Meteo**, API anahtarı istemiyor:

```
# Hava kalitesi: PM2.5 ve PM10, son 3 gün ve 2 günlük tahmin
https://air-quality-api.open-meteo.com/v1/air-quality?latitude=39.75&longitude=39.49&hourly=pm2_5,pm10&past_days=3&forecast_days=2&timezone=Europe/Istanbul

# Meteoroloji: inversiyon (850 hPa ve yer sıcaklığı), karışım katmanı, rüzgâr
https://api.open-meteo.com/v1/forecast?latitude=39.75&longitude=39.49&hourly=temperature_2m,temperature_850hPa,boundary_layer_height,wind_speed_10m&forecast_days=2&timezone=Europe/Istanbul
```

**Kar konusu için:** Aynı forecast endpoint'i `snowfall`, `snow_depth` ve `freezing_level_height` değişkenlerini de veriyor. Bu değişkenleri bu ağdan ayrıca denemedim.

**Sonradan çalıştığı görülenler:** `maps.mail.ru` Overpass yedek sunucusu, USGS FDSN, GEM fay GeoJSON'u (GitHub), AWS Terrarium arazi karoları, unpkg (MapLibre). Hepsi `scripts/veri_indir.py` içinde kullanılıyor ve sonuçlar `web/data/` altında.

## Önerilen teknik yığın (12 saatlik demo)

- **Harita:** MapLibre GL. Binalar `fill-extrusion` ile 3B olur, arazi için terrain eklenir. Görsel efektler için deck.gl.
- **Veri:** OSM binaları ve yollar GeoJSON olarak (yukarıdaki erişim sorununa dikkat), Open-Meteo canlı veri.
- **Rota ve öncelik (kar konusu):** networkx ile yol grafiği, ağırlıklar eğim, yol sınıfı, hastane, okul ve otobüs hattına yakınlık.
- **Backend:** Gerekirse FastAPI ve senaryo JSON'u. Demo için tek bir HTML dosyası bile yeterli.
- **LLM (isteğe bağlı):** Uyarı metni üretme ya da ihbar sınıflandırma.

## Demo kuralları

- Veriyi **önceden indirin ve repoya (ya da `data/`) koyun**. Salonun interneti kötü.
- Gerçek zamanlıya zorlamayın, senaryoyu önceden kodlayın. Demo takılmamalı.
- Koyu tema harita ve parlayan vurgu renkleri kullanın, görsellik puan getiriyor.

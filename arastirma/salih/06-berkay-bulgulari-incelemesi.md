# Berkay'ın bulgular özetinin incelemesi (507d704)

14 Aralık 2026. İncelenen: `arastirma/00-bulgular-ozeti.md`, `veri/erzincan_istasyon_gunluk_2023_2026.json`, README.

## 1. Rakamlar ham veriyle tutuyor ✅

`veri/erzincan_istasyon_gunluk_2023_2026.json` dosyasından (2.886 satır, 2 istasyon) PM10 > 50 µg/m³ gün sayılarını yeniden hesapladım. Tablodaki sayıların **hepsi birebir aynı** çıktı:

- Trafik istasyonu: 108, 199, 219, 120 gün
- Erzincan istasyonu: 127, 95, 111, 59 gün

En kötü gün 7 Aralık 2024. Trafik istasyonunda 368, Erzincan istasyonunda 203 µg/m³ ölçülmüş. Bu da doğru.

Not: PM2.5 yalnızca Trafik istasyonunda var (1.400 gün). Erzincan istasyonunda PM2.5 sütunu tamamen boş.

## 2. Yeni bulgu: Open-Meteo/CAMS modeli kirliliği 2–5 kat düşük gösteriyor ⚠️

`web/` içinde kullandığım model verisini istasyon ölçümleriyle gün gün karşılaştırdım (Kasım 2024 – Aralık 2026):

| İstasyon | Kirletici | Ölçüm ort. | Model ort. | Ölçüm / model | Korelasyon | PM10 > 50 gün (ölçüm / model) |
|---|---|---|---|---|---|---|
| Trafik | PM2.5 | 16,7 | 9,0 | 1,8× (kışın 2,2×) | r = 0,58 | |
| Trafik | PM10 | 61,3 | 12,4 | **4,9×** | r = 0,58 | **391 / 0** |
| Erzincan | PM10 | 41,8 | 12,7 | **3,3×** | r = 0,58 | **203 / 0** |

Sonuçlar:

- **Model hiçbir gün PM10 sınırını aşmıyor**, ölçümde ise yüzlerce aşım günü var. Benim notlarımdaki "92 gün DSÖ aşımı" gibi model tabanlı rakamlar **düzey olarak kullanılamaz**. Rakam gerekiyorsa istasyon verisi kullanılmalı.
- Model günlerin **sırasını** kısmen yakalıyor (r = 0,58): hangi günün daha kirli olacağını belli ölçüde gösteriyor. Tahmin modelinde düzey doğrudan değil, **girdi değişkeni** olarak işe yarayabilir. Karışım katmanı, sıcaklık ve rüzgâr da aynı şekilde girdi olabilir.
- Berkay'ın "tahmin modeli 'yarın = bugün' kıyasını geçiyor mu?" sorusu bu yüzden kritik. Geri testte model PM'si ham haliyle değil, istasyona göre düzeltilerek kullanılmalı.

## 3. Uyumlu olduğumuz noktalar

- "Binaları kirliliğe göre tek tek boyamak yok": benim veri denetimimle (05) aynı sonuç. İki istasyonla mahalle düzeyinde veri yok.
- "Kaynağı kömür ya da trafik diye kanıtsız iddia kurmayalım": doğru. Gemini'nin "akşam SO2 = kömür" iddiasını ben de modelin varsayımı olabileceği için zayıf bulmuştum.
- Rol dağılımı: **Salih: arayüz.** `web/` iskeletindeki 3B motor, arazi ve inversiyon kapağı bu role doğrudan aktarılabilir. Uydurma katmanlar (mahalle pusu, doğalgaz %40, deprem hasarı) çıkarılmalı.

## 4. Düzeltme / ek önerileri

- **"Overpass API engelli, kodda kullanılmayacak":** `overpass-api.de` engelli, ama `maps.mail.ru` yedek sunucusu çalışıyor (`scripts/veri_indir.py`). Microsoft Building Footprints kullanılacaksa OSM'ye gerek yok. Ancak okul, hastane ve park noktaları için OSM hâlâ tek kaynak.
- **Arayüz için iki istasyonun konumu** gerekiyor (sütunları haritaya koymak için). Bu JSON dosyasında koordinat yok, yalnızca `Stationid` var. Hangi kimliğin hangi istasyona ait olduğunu da dosyadan anlayamadım. PM2.5'in olmasından 4a5df435'in Trafik istasyonu olduğu anlaşılıyor, bu da Berkay'ın tablosuyla uyumlu.
- Yönetmelik sınırı (günlük PM10 50 µg/m³, yılda en çok 35 aşım) Hava Kalitesi Değerlendirme ve Yönetimi Yönetmeliği'nden teyit edilmeli. Benim notlarımdaki DSÖ PM2.5 15 µg/m³ sınırı ayrı bir ölçüt, ikisi karıştırılmamalı.

# Akıllı şehir operasyon planlayıcısı: değerlendirme

14 Aralık 2026. Fikir: toz üreten çalışmaların, yol bakımının ve açık hava faaliyetlerinin zamanlamasını tahmine göre düzenlemek.

## Veri ne diyor? (Berkay'ın istasyon verisi + Open-Meteo, kendi hesabım)

Haftanın günlerine göre medyanlar (µg/m³):

| Dönem | Seri | Pzt | Sal | Çar | Per | Cum | Cmt | **Paz** |
|---|---|---|---|---|---|---|---|---|
| 2024–26 kış (Kas–Nis) | Merkez PM10 | 39 | 42 | 46 | 47 | 50 | 44 | **34** |
| 2024–26 kış | Trafik iri toz (PM10 − PM2.5) | 39 | 39 | 44 | 46 | 41 | 40 | **31** |
| 2024–26 yaz (May–Eki) | Merkez PM10 | 31 | 28 | 28 | 29 | 29 | 28 | **26** |
| 2024–26 yaz | Trafik iri toz | 37 | 37 | 35 | 35 | 38 | 38 | 35 |

- **Pazar etkisi:** Kışın merkez istasyonunda pazar günü PM10, perşembe ve cuma gününden yaklaşık %25–30 düşük. Isınma pazar günü azalmaz, hatta insanlar evde olduğu için artabilir. Bu yüzden fark büyük olasılıkla **hafta içi insan faaliyetinden** kaynaklanıyor. Yani faaliyetlerin zamanlamasında bir kaldıraç var.
- **Ama hangi faaliyet olduğu belli değil:** Trafik, iş yerleri ya da inşaat olabilir. Veri bunları ayırmıyor.
- **Trafik istasyonundaki yaz tozunda hafta içi deseni yok,** gün gün neredeyse sabit. Kuru günlerde daha yüksek: ortalama nem %40'ın altındayken medyan 38, %55'in üstündeyken 28. Rüzgârla ilişkisi görünmüyor (r = −0,05). Bu, hafta içi çalışan bir şantiyeden çok sürekli bir kaynağa işaret ediyor, örneğin çıplak zemin ya da yol tozu. **Hipotez.**
- **OSM'de inşaat alanı kayıtlı değil.** Kayıtlı olanlar 7 taş ve kireç ocağı, Şeker Fabrikası ve birkaç fabrika.

## Değerlendirme

**Güçlü yanları**

- Belediye kendi işlerini doğrudan kontrol ediyor. Yasak ya da ceza gerekmiyor, yalnızca takvim değişiyor. Maliyeti en düşük önlem bu, bu yüzden tahmin orta güvende olsa bile uygulanabilir.
- Soba kullanan hanelere yük getirmiyor, adalet sorunu yok.
- NEFES gibi izleme ve tahmin araçlarından farklı bir konumu var: **izleme değil, planlama.**
- İki mevsim için iki tetik çıkıyor:
  - **Kış:** Durgun ve inversiyonlu günler. Toz çıkaran işler ertelenir.
  - **Yaz:** Kuru günler. Sulama ve yol yıkama öne alınır.

**Zayıf yanları ve riskleri**

- En kötü günler kışta, ama soğukta inşaat zaten yavaşlar. Kışın ertelenecek iş az olabilir.
- Belediyenin iş takvimi (asfalt, kazı, şantiye) açık veri değil. Gerçek kullanımda işleri belediye girer.
- İhale ve sözleşmeli işleri kaydırmanın bir maliyeti var.
- Önlemin etkisi bilinmiyor. Önlem karnesiyle ölçülmesi gerekiyor.

## Öneri

Bu fikir protokolün **belediye tarafındaki uygulama ekranı** olabilir:

- **Protokol** karar mantığını verir: seviyeler, kim ne yapar.
- **Operasyon planlayıcısı** önümüzdeki 3 günü takvim olarak gösterir. Örneğin: "Perşembe durgun, bu kazıyı cumartesiye kaydır" ya da "Salı kuru, yol yıkamayı öne al."
- **3B:** Gerçek yol ağı, ocaklar ve fabrikalar (OSM). Open-Meteo'nun gerçek rüzgâr tahminine göre bir iş alanının **rüzgâr altında kalan** okulları ve hastaneleri gösterilir. Toz yoğunluğu hesaplanmaz, yalnızca yön gösterilir.
- **Demo:** Belediyenin iş takvimi elimizde olmadığı için demodaki işler "örnek giriş" diye etiketlenmeli. Ya da belediyenin haberlerde duyurduğu gerçek asfalt ve kazı çalışmaları kullanılmalı.

# Bulgular özeti (14 Aralık 2026)

Bu dosya şu ana kadarki araştırmanın süzülmüş hali. Herkes okuyup kendi branch'inde `arastirma/<isim>/` altına itirazını ve eklemesini yazsın.

## Önerilen ürün

**Erzincan için 3 günlük hava kirliliği erken uyarı sistemi**, 3D şehir arayüzüyle.

Jürinin isteği: çok özellik değil, tek somut konu; yatırımcı gibi ikna edilmek istiyorlar.

## Sorun: resmi veriyle

Kaynak: Çevre Bakanlığı Sürekli İzleme Merkezi (sim.csb.gov.tr), iki sabit istasyon. Rakamlar 14 Aralık'ta indirilen günlük ortalamalardan hesaplandı; ham veri `veri/erzincan_istasyon_gunluk_2023_2026.json` dosyasında.

PM10 günlük ortalamasının 50 µg/m³'ü aştığı gün sayısı:

| Yıl | Erzincan istasyonu | Erzincan - Trafik istasyonu |
|---|---|---|
| 2023 | 127 gün (354 ölçüm günü) | 108 gün (340) |
| 2024 | 95 gün (353) | 199 gün (348) |
| 2025 | 111 gün (334) | 219 gün (359) |
| 2026 (13 Aralık'a kadar) | 59 gün (336) | 120 gün (346) |

- **En kötü olay:** 2–9 Aralık 2024. Trafik istasyonunda günlük ortalama 7 Aralık'ta 368 µg/m³, saatlik en yüksek değer aynı gün 12:00'de 698 µg/m³.
- **Mevsim:** Erzincan istasyonunda aşımlar kışa yığılıyor (2024–2025'te haziran 0, kasım 39 gün). Trafik istasyonunda yaz aylarında da aşım var (ağustos 37, eylül 46 gün). Yani sorun yalnızca kış inversiyonu değil; trafik istasyonunda yıl boyu süren ayrı bir kaynak var.
- **Kaynak hakkında:** Trafik istasyonunda NO₂ yüksek, SO₂ (kömür göstergesi) düşük. Bu veriden kirliliğin kaynağı kesin söylenemez; "kömür" ya da "trafik" diye kanıtsız iddia kurmayalım.

Teyit edilecek: yönetmelikteki sınır (günlük 50 µg/m³, yılda en çok 35 aşım olarak biliniyor) yönetmelik metninden doğrulanmalı.

## Doğrulanan veri kaynakları

Hepsi anahtarsız ve ücretsiz; bağımsız olarak yeniden sorgulanıp doğrulandı.

| Kaynak | Ne veriyor | Durum |
|---|---|---|
| sim.csb.gov.tr | Saatlik ve günlük PM10, PM2.5, SO₂, NO₂ | Programla iniyor |
| Open-Meteo | Sıcaklık, rüzgar, yağış, sınır tabakası yüksekliği, hava kalitesi modeli | Çalışıyor |
| Microsoft Building Footprints | Erzincan bina tabanları (Şubat 2026) | Çalışıyor; yükseklik sütunu boş |
| PVGIS, AFAD, Geofabrik | Güneş, deprem, yol ağı | Çalışıyor |

Overpass API bu ağdan engellenmiş; kodda kullanılmayacak.

## Henüz doğrulanmayanlar

- "Erzincan Türkiye'nin havası en kirli 2. ili": haberler Iğdır, Erzincan, Kütahya sırasıyla veriyor; raporun aslından ölçüt ve değer alınmalı.
- Sınır tabakası yüksekliği ölçüm değil, hava modeli çıktısı. Ocak 2026 örneğinde en düşük 10 m, medyan 70 m; "25–35 m inversiyon kapağı" yalnızca en düşük saatleri anlatıyor.
- Devlet hâlihazırda şehir bazında kirlilik tahmini yayımlıyor mu? Rakip kontrolü yapılmadı; en kritik açık soru.
- Tahmin modeli "yarın = bugün" kıyasını geçiyor mu? Geri test sürüyor; sonuç ürünün iddiasını belirleyecek.
- Erzincan'da solunum hastalığı ve hastane başvurusu verisi.

## Elenen fikirler

| Fikir | Neden elendi |
|---|---|
| Büyük çatı güneş paneli fizibilite yazılımı | Tema dışı, hava kirliliğini azaltmaz, pazar kalabalık, getiri hesabı tüketim verisi olmadan şişik |
| Karbon bütçe optimizatörü | Hangi binanın ne yaktığı bilinmiyor; çok parçalı |
| Elektrikli otobüs | Filo özel kooperatifte, geri dönüş süresi uzun |
| Deprem toplanma alanı | Hava kirliliğiyle bağı yok |
| Karla mücadele önceliklendirme | Elazığ için düşünülmüştü; yol kapanma verisi yok |

## Arayüz yönü

Referans görseller `tasarim/referans/` klasöründe. 3D şehir sahnesi ortada, veriler yan kartlarda.

- Binaları kirliliğe göre tek tek boyamak yok: iki istasyonla mahalle düzeyinde veri yok.
- Şehrin üstünde yükselip alçalan hava tabakası ve iki istasyonun değer sütunları gösterilecek.
- Her paneldeki rakam gerçek veriden gelecek.

## Görev önerisi

- **Berkay:** Veri hattı, tahmin modeli, denetim.
- **Salih:** Arayüz.
- **Beyzanur, Sıla:** Yukarıdaki "henüz doğrulanmayanlar" listesi, kaynak linkleriyle.

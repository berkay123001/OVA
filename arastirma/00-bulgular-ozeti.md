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

## Güncelleme (14 Aralık, öğleden sonra)

### Düzeltme: trafik istasyonu rakamları dikkatle kullanılmalı

Trafik istasyonunda 2024'ten itibaren yerel bir iri toz kaynağı belirmiş görünüyor. Yarıyıl medyanları (µg/m³):

| Dönem | Trafik PM10 | Merkez PM10 | Trafik PM2.5 | Trafik iri parçacık (PM10 − PM2.5) |
|---|---|---|---|---|
| 2023 ilk yarı | 37 | 37 | 20,9 | 13 |
| 2024 ikinci yarı | 64 | 33 | 14,9 | 49 |
| 2025 ikinci yarı | 65 | 41 | 12,5 | 51 |
| 2026 ikinci yarı | 43 | 35 | 9,3 | 35 |

- İki istasyon 2023'te aynı düzeydeydi; fark 2024'te açıldı, 2026'da kapanmaya başladı. Neden bilinmiyor (yakında inşaat ya da yol çalışması, cihaz ya da konum değişikliği olabilir).
- Bu yüzden "trafik istasyonunda 199 ve 219 aşım günü" rakamı şehrin genelini temsil etmeyebilir. Ana rakam olarak Erzincan (merkez) istasyonu kullanılmalı: 2023–2025'te yılda 95–127 aşım günü, yönetmelik sınırı 35.
- Özetin önceki bölümündeki "trafik istasyonunda yıl boyu süren ayrı bir kaynak var" cümlesi fazla kesin; doğrusu "2024'ten beri o noktada yerel bir iri toz kaynağı var gibi görünüyor".
- İnce parçacık (PM2.5) 2023'ten 2026'ya yarıdan fazla düşmüş; nedeni doğrulanmadı.

### Codex incelemesinden gelenler (bağımsız doğrulanmadı)

- Yönetmelik günlük 50 µg/m³ sınırını ve yılda en çok 35 aşımı doğruluyor.
- Erzincan 2025–2029 Temiz Hava Eylem Planı var. Plana göre merkezde katı yakıt denetimini belediye yapıyor ve kışın denetim personelinin artırılması öngörülüyor. Planda 2024 için 98 ve 200 aşım günü yazıyor (bizim hesap 95 ve 199).
- Bakanlığın NEFES yazılımında Erzincan'ın 3B haritası zaten var ve tahmin çalışmaları 81 ile yayılmış. "İlk 3B hava kalitesi sistemi" denmemeli.
- Daha katı kurulan bağımsız geri testte (karar saati 16.00, yalnızca o an elde olan hava tahmini) model yarın için basit kıyası %14–22 geçiyor.

### Tahmin modeli denetimi

Gemini'nin geri testinde hedef günün havası gerçekte elde olmayacak kadar isabetli veriyle temsil ediliyor; 2 ve 3 gün sonrası için verilen %47–51 iyileşme üst sınır. Gelecek havayı hiç kullanmayan modelin iyileşmesi %22–26 (alt sınır).

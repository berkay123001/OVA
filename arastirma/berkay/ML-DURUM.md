# ML tarafı nasıl gidiyor? (ekip için kısa özet)

Son güncelleme: 14 Aralık 2026, 15:45. Sayılar modelin çıktı dosyalarından bağımsız olarak yeniden hesaplandı.

## Tek cümleyle

Model çalışıyor ve bitti sayılır: her gün saat 16:00'da Erzincan için önümüzdeki üç günün PM10 değerini tahmin ediyor. Bundan sonra model üzerinde uğraşmıyoruz; emek arayüze ve sunuma gidecek.

## Model ne yapıyor?

- **Girdi:** İstasyonların son günlerdeki ölçümleri, önümüzdeki günlerin hava tahmini (rüzgâr, sıcaklık, yağış) ve Avrupa'nın kirlilik tahmini (CAMS).
- **Çıktı:** Yarın, öbür gün ve ondan sonraki gün için üç şey:
  1. Tahmini PM10 değeri (örnek: 41)
  2. Olası aralık (örnek: 25–68)
  3. Yasal sınırı (50) aşma olasılığı (örnek: %42)
- **Nerede:** Sonuçlar `web/data/tahmin.json` dosyasına yazılıyor. Arayüz bu dosyayı okuyor.

## Ne kadar iyi?

Üç farklı soruya üç farklı cevap var.

### 1. "Yarının değerini ne kadar tutturuyor?" → İyi

Erzincan merkez istasyonunda, saat 16:00'da verilen yarın tahmini ortalama 8,8 birim yanılıyor (tipik günlük değer 40 civarı).
Aynı saatte "yarın, son 24 saat gibi olur" diyen basit yöntem 14,2 birim yanılıyor. Yani model yaklaşık yüzde 40 daha isabetli.

### 2. "Üç günden hangisi daha temiz?" → Çok iyi, sunumun ana sayısı bu

Belediye toz çıkaran bir işi (asfalt kazıma, kazı, yol süpürme) üç günden en temizine koyarsa ne olur diye son iki yılın verisinde denedik:

| Yöntem | Kirli güne denk gelen iş |
|---|---|
| Sabit takvim (iş hep ertesi gün yapılır) | 165 |
| Model en temiz günü seçer | 99 |
| Model yalnızca fark büyükse taşır (işlerin beşte biri taşınır) | 113 |

**Kirli güne denk gelen iş %40 azalıyor.** İki yılda da aynı sonuç çıktı (2025 ve 2026 ayrı ayrı).

### 3. "Temizken birden kirlenen günü önceden yakalıyor mu?" → Orta

En zor soru bu: saat 16:00'da hava temiz görünüyor ama ertesi gün sınır aşılıyor. İki yılda böyle 72 gün var.

- Model bunların 27'sini yakalıyor (yüzde 38), 15 de yanlış alarm veriyor.
- Alarm eşiğini biraz düşürünce 34'ünü yakalıyor, yanlış alarm 21'e çıkıyor.
- Basit yöntemler 0 ile 14 arasında yakalıyor.
- Tüm kirli günlere bakınca (sürpriz olsun olmasın) 167 günün 108'i önceden uyarılmış.
- Yani model basit yöntemlerden belirgin şekilde iyi ama sürpriz günlerin yarıdan fazlasını hâlâ kaçırıyor.

Bu yüzden ürünü "ani kirlilik alarmı" olarak değil, "işi hangi güne koyalım" aracı olarak anlatıyoruz.

## Neleri deneyip bıraktık?

| Deneme | Sonuç |
|---|---|
| Google'ın TimesFM 2.5 ve 3.0 modelleri (eğitimsiz) | Bizim modelden kötü |
| TimesFM 3.0'ı Türkiye'nin 176 istasyonuyla eğitmek | Yaklaştı ama geçemedi (aynı sınavda TimesFM 8,8, bizimki 7,6; bu sınav gün sonu kararıyla yapıldı) |
| Eğitim verisini 2018'e kadar uzatmak | Ortalamada fark yok, son kışta kötüleştirdi; 2023 sonrası veriyle devam |
| Başka bir model türü (CatBoost) ve beş yeni girdi | 2026'da fark yaratmadı |
| Zor günlere eğitimde daha çok ağırlık vermek | Fark yaratmadı |

Sunumda bu tablo tek cümleye iner: "Google'ın en yeni tahmin modeli dahil alternatifleri denedik, kendi modelimiz önde kaldı."

## Bilmeniz gereken kayıtlar (jüri sorarsa)

- **"%40 azalma" bir benzetim.** "Her gün bir iş planlı" varsayımıyla geçmiş veride hesaplandı; gerçek belediye iş programıyla denenmedi.
- **Ana istasyon merkez istasyonu.** Trafik istasyonunun ölçümleri 2024'ten itibaren merkezden ayrışıyor, sebebini bilmiyoruz. O yüzden başlık sayıları merkez istasyonundan.
- **Sorunun büyüklüğü resmî veri:** Yasal sınır yılda 35 gün; merkez istasyonda 2023, 2024 ve 2025'te sırasıyla 127, 95 ve 111 gün aşıldı.

## Kim neye bakmalı?

- **Arayüz yapanlar:** `web/data/SEMA.md` (dosyalardaki alanların açıklaması) ve `web/data/tahmin.json`.
- **Sunum yapanlar:** Yukarıdaki 2. başlık ve "kayıtlar" bölümü.
- **Ayrıntı isteyen:** `arastirma/berkay/1600-protokol-ve-karar-olcumleri.md` ve `arastirma/berkay/timesfm/SONUCLAR.md`.

# TimesFM 3.0 denemesi ve "üç günden en temizini seç" sınavı

14 Aralık 2026. Deneme RunPod L40S üzerinde yapıldı; pod kapatıldı, tahmin dosyaları ve ağırlıklar saklanmadı. Aşağıdaki sayılar çalıştırma çıktılarından alındı.

## 1. Kendi modelimiz ile Google TimesFM 3.0

Aynı istasyon, aynı günler (2025-01-01 – 2026-12-12), aynı karar anı (gün sonu), gelecek günler için gerçekten önceden yapılmış hava tahminleri (Open-Meteo Previous Runs). Ölçü: günlük PM10 ortalama mutlak hatası, µg/m³. Düşük olan iyi.

### Erzincan (merkez), 655 gün

| Yöntem | 1 gün | 2 gün | 3 gün |
|---|---|---|---|
| Yarın bugün gibi olur | 11,56 | 15,97 | 17,66 |
| TimesFM 3.0, eğitimsiz, yalnız PM10 geçmişi | 10,89 | 13,68 | 14,26 |
| TimesFM 3.0, eğitimsiz, hava tahminli | 9,18 | 10,75 | 11,15 |
| TimesFM 3.0, hava verisiyle eğitilmiş (174 istasyon, Erzincan hariç) | 8,94 | 10,58 | 10,97 |
| TimesFM 3.0, Erzincan dahil eğitilmiş + NO₂, SO₂, komşu istasyon | 8,82 | 10,14 | 10,49 |
| **Kendi modelimiz (gradient boosting + ridge)** | **7,58** | **9,01** | **9,54** |

### Erzincan - Trafik, 696 gün

| Yöntem | 1 gün | 2 gün | 3 gün |
|---|---|---|---|
| Yarın bugün gibi olur | 15,88 | 21,81 | 24,62 |
| TimesFM 3.0, eğitimsiz, hava tahminli | 12,28 | 14,47 | 15,78 |
| TimesFM 3.0, Erzincan dahil eğitilmiş + ek girdiler | 11,52 | 13,69 | 14,60 |
| **Kendi modelimiz** | **9,86** | **11,92** | **13,08** |

Notlar:
- Yalnız PM10 geçmişiyle yapılan eğitim (295 istasyon) işe yaramadı; doğrulama hatası 250. adımdan sonra kötüleşti.
- Son satırdaki TimesFM sonucu eğitimin 1500. adımındaki kayıtla alındı (2500 adımlık eğitim bitmeden).
- TimesFM 3.0 ağırlıklarının lisansı ticari kullanıma izin vermiyor (ticari kullanım BigQuery üzerinden).
- Eğitim verisi: sim.csb.gov.tr, 81 il, 2019–2026 günlük PM10/PM2.5/SO₂/NO₂ (`tr_indir.py`). Hava: Open-Meteo ERA5, 2022-07 – 2024-12.
- Sızıntı önlemi: eğitim hedefleri ≤ 2024-06-30, ayar seçimi 2024'ün ikinci yarısı, sınav 2025+.

## 2. Üç günden en temizini seç

Senaryo: toz çıkaran iş ertesi güne planlı; model D+1, D+2, D+3 arasından en düşük PM10 tahminli güne taşıyabilir. Kaynak: `daily_backtest_predictions_2025_2026.csv` (gün sonu kararı). Betik: `uc_gun.py`.

### Erzincan (merkez), 645 karar günü

| Yöntem | Kirli güne (>50) denk gelen iş | Tarih değişikliği | İş günü ort. PM10 |
|---|---|---|---|
| Sabit takvim | 166 | 0 | 40,1 |
| Model, en temiz günü seçer | 100 | 341 | 33,8 |
| Model, fark 10 birimden büyükse taşır | 107 | 144 | 35,0 |
| Hava tahmini kullanmayan model | 122 | 301 | 36,4 |
| CAMS ham tahmini | 131 | 364 | 35,1 |
| Geleceği bilsek (üst sınır) | 74 | – | – |

Yıllara göre (model, en temiz gün): 2025'te 108 → 73, 2026'da 58 → 27.

### 16:00 kuralıyla (ürünün gerçek karar anı)

Kaynak: `model/artifacts/daily_backtest_1600.parquet`. Erzincan (merkez), 640 karar günü.

| Yöntem | Kirli güne (>50) denk gelen iş | Taşınan iş | İş günü ort. PM10 |
|---|---|---|---|
| Sabit takvim | 165 | 0 | 40,1 |
| Model, en temiz günü seçer | 99 | 357 | 34,3 |
| Model, fark 10 birimden büyükse taşır | 113 | 120 | 35,5 |
| Model, fark 15 birimden büyükse taşır | 131 | 71 | 36,8 |
| Hava tahmini kullanmayan model | 125 | 328 | 36,9 |
| Geleceği bilsek (üst sınır) | 73 | – | – |

Yıllara göre (model, en temiz gün): 2025'te 107 → 72, 2026'da 58 → 27. Trafik istasyonu: 328 → 229.

### Erzincan - Trafik, 688 karar günü

Sabit takvim 329 → model 218 (fark 10 birim kuralıyla 226, 224 tarih değişikliği).

Kayıtlar:
- İlk tablo gün sonu kararıyla, "16:00 kuralıyla" başlıklı tablo ürünün gerçek karar anıyla hesaplandı.
- "Her gün bir iş planlı" varsayımıyla yapılmış bir benzetim; gerçek belediye iş programı değil.

## Dosyalar

| Dosya | İş |
|---|---|
| `tr_indir.py` | sim.csb'den 81 ilin günlük verisi |
| `hazirla.py` | JSON → tarih × istasyon tabloları |
| `tahmin_et.py` | TimesFM, yalnız PM10 geçmişi, tüm istasyonlar |
| `hava_indir.py`, `hava_tr.py` | Erzincan ve Türkiye geneli hava verisi |
| `ince_ayar.py`, `ince_ayar_hava.py`, `ince_ayar_hava2.py` | Üç eğitim denemesi |
| `tahmin_hava.py`, `tahmin_hava2.py` | Erzincan sınavı, kendi modelimizle aynı satırlarda |
| `uc_gun.py` | Üç günden birini seçme sınavı |
| `harman.py` | İki modelin karışımı (iyileştirme sağlamadı) |

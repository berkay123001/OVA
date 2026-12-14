# İŞ 7 — Eğitim Verisini 2018–2022 Dönemine Genişletme Deneyi ve Karşılaştırma Raporu (`16:00_karar`)

**Tarih:** 14 Aralık 2026  
**Dal / Betik:** `berkay` (`model/expand_pre2023.py`)  
**Sabit Test Penceresi:** `2025-01-01` – `2026-12-13` (`2023+` baz modeliyle **birebir aynı günler, aynı özellikler ve aynı hedefler**)  
**Eklenen Tarihsel Eğitim Aralığı:** `2018-01-01 00:00` – `2022-12-31 23:00` (`Europe/Istanbul`, `UTC+03:00`)

---

## 1. Deney Amacı ve Kurulumu

`2023–2026` aralığında kurulan katı `16:00` TRT karar protokolü (`16:00_karar`, yayın-saati güvenli `d+k → _previous_day{k+1}`) için ÇŞİDB Sürekli İzleme Merkezi (`sim.csb.gov.tr`) arşivinde `2023` öncesine ait resmi saatlik ölçüm bulunup bulunmadığı sınanmış; her iki istasyon (`Erzincan` [ana] ve `Erzincan - Trafik` [ikincil]) için `2018–2022` yıllarının tamamında yüksek bütünlüklü saatlik veri bulunduğu doğrulanmıştır.

Deney tasarımı:
1. **Veri Önbellekleme (`gitignored`):**
   - `model/data/sim_erzincan_hourly_2018_2022.parquet`: İki istasyon için `2018-01-01 00:00 .. 2022-12-31 23:00` saatlik resmi ölçüm arşivi (`87.648` istasyon-saat satırı).
   - `model/data/open_meteo_previous_runs_hourly_2018_2022.parquet`: Aynı dönem için saatlik Open-Meteo meteoroloji arşivi (`43.824` saat).
   - Birleştirilmiş `2018–2026` deney verisi `model/data/pre2023_2018_2026/` yalıtılmış dizinine yazılmış; ana üretim verisi ve `*_1600.*` / `*_gece_yarisi.*` çıktı dosyaları değiştirilmemiştir.
2. **Test Penceresi Özdeşliği Doğrulaması (`assert`):**
   - `2025-01-01 .. 2026-12-13` test penceresindeki tüm geçerli tarih dizinleri (`Erzincan`: `n = 653 / 649 / 646`, `Erzincan - Trafik`: `n = 694 / 693 / 692`), eksik değer maskeleri, özellik matrisleri (`max |ΔX| < 1e-10`) ve hedef `y_true` değerleri (`max |Δy| < 1e-12`) `2023+` baz modeliyle bit düzeyinde özdeştir. Üç zorunlu kıyas (`son24s_1600`, `dün`, `son7g`) her iki koşuda birebir aynı MAE, RMSE ve F1 değerlerini üretir.
3. **2024 Öncesi NWP Arşiv Kısıtı:**
   - Open-Meteo `previous-runs` arşivinde çok değişkenli `_previous_day{2,3,4}` serileri `2024-01-23` tarihinde (Day-0 `boundary_layer_height` ise `2024-09-01` tarihinde) başlamaktadır. Bu nedenle `2018-01-01 .. 2024-01-22` arasındaki eğitim satırları 9 temel meteoroloji değişkeninin Day-0 NWP yedek serisini kullanır (gelecek hava özelliklerinde yine sıfır BLH, sıfır CAMS); **`2025–2026` test satırlarının `%100`'ü ise gerçek, yayın-saati güvenli `_previous_day{k+1}` tahminleriyle değerlendirilir.**

---

## 2. 9 Yıllık (`2018–2026`) Resmi İstasyon Envanteri ve Rejim Kaymaları

Günlük geçerlilik kuralı (`≥18/24` geçerli saat, sıfır hedef doldurma) altında `2018–2026` yıllık istasyon özeti:

| Yıl | `Erzincan` (Ana) Geçerli Gün | `Erzincan` Aşım (`>50`) | `Erzincan` PM10 Medyan (`µg/m³`) | `Erzincan - Trafik` (İkincil) Geçerli Gün | `Trafik` Aşım (`>50`) | `Trafik` PM10 Medyan (`µg/m³`) | `Trafik` PM2.5 Geçerli Gün | `Trafik` PM2.5 Medyan (`µg/m³`) | `Trafik` İri Parçacık (`PM10 - PM2.5`) Medyan (`µg/m³`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `2018` | `331` | `239` (`%72.21`) | **`63.96`** | `354` | `164` (`%46.33`) | `48.02` | `324` | `23.08` | **`23.96`** |
| `2019` | `333` | `193` (`%57.96`) | **`56.22`** | `358` | `78` (`%21.79`) | `34.23` | `0` | `—` | `—` |
| `2020` | `327` | `196` (`%59.94`) | **`59.60`** | `363` | `147` (`%40.50`) | `40.83` | `309` | `19.76` | **`22.89`** |
| `2021` | `358` | `134` (`%37.43`) | `42.22` | `352` | `130` (`%36.93`) | `39.60` | `343` | `20.34` | **`19.54`** |
| `2022` | `358` | `201` (`%56.15`) | **`55.94`** | `315` | `146` (`%46.35`) | `47.10` | `313` | `17.89` | **`21.58`** |
| `2023` | `354` | `127` (`%35.88`) | `38.52` | `340` | `108` (`%31.76`) | `37.25` | `357` | `18.42` | **`16.56`** |
| `2024` | `353` | `95` (`%26.91`) | `32.73` | `348` | `199` (`%57.18`) | `56.04` | `356` | `15.89` | **`38.28`** |
| `2025` | `334` | `111` (`%33.23`) | `39.58` | `359` | `219` (`%61.00`) | `58.96` | `350` | `13.23` | **`45.05`** |
| `2026` *(13 Ara'ya kadar)* | `336` | `59` (`%17.56`) | `30.67` | `346` | `120` (`%34.68`) | `41.82` | `337` | `8.96` | **`33.16`** |

### Nesnel Yapısal Gözlemler (Kaynak Tahmini Yapılmaksızın)

1. **`Erzincan` (Ana İstasyon) Taban Seviyesi Düşüşü:** `2018–2022` döneminde yıllık PM10 medyanı `42.22 – 63.96 µg/m³` ve aşım oranı `%37.4 – %72.2` bandındayken, `2023–2026` döneminde yıllık PM10 medyanı **`30.67 – 39.58 µg/m³`** ve aşım oranı **`%17.6 – %35.9`** bandına inmiştir.
2. **`Erzincan - Trafik` (İkincil İstasyon) 6 Yıllık İri Toz İstikrarı ve 2024 Sonrası Kayma:** `Erzincan - Trafik` istasyonunda günlük iri parçacık (`PM10 - PM2.5`) medyanı `2018–2023` arasındaki **6 yıl boyunca `16.56 – 23.96 µg/m³`** dar bandında kararlı kalmış (`2019`'da `PM2.5` kaydı yoktur); `2024` yılında **`38.28 µg/m³`** ve `2025` yılında **`45.05 µg/m³`** düzeyine sıçramış (`2026`: `33.16 µg/m³`), aynı süreçte `PM2.5` medyanı `23.08 µg/m³` (`2018`) düzeyinden `8.96 µg/m³` (`2026`) düzeyine gerilemiştir. Bu rejim kaymalarının fiziksel veya yerel nedeni yalnızca istasyon verisinden çıkarsanamaz; ancak iki dönemde hedef dağılımının belirgin biçimde farklı olduğu açıktır.

---

## 3. Ufuk Bazında (`d+1`, `d+2`, `d+3`) `2023+` vs `2018+` Karşılaştırması

Test penceresi her iki eğitim kurulumunda da **`2025-01-01` – `2026-12-13`** olarak sabitlenmiştir (`Δ = Eğitim 2018+ eksi Eğitim 2023+`; negatif `Δ MAE` iyileşmeyi, pozitif `Δ MAE` kötüleşmeyi gösterir):

### 3.1. Ana İstasyon: `Erzincan` (`TR240141`)

| Ufuk (`n`) | Model | `2023+` MAE | `2018+` MAE | `Δ MAE` (`µg/m³`) | `2023+` RMSE | `2018+` RMSE | `Δ RMSE` | `2023+` F1 | `2018+` F1 | `2023+` Brier | `2018+` Brier |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `d+1` (`653`) | `NoFutWeather 16:00 HGB` *(Alt Sınır)* | **`10.373`** | `10.614` | **`+0.241`** *(kötüleşti)* | **`14.592`** | `14.686` | `+0.094` | `0.6623` | `0.6645` | `—` | `—` |
| `d+1` (`653`) | `NoFutWeather 16:00 Blend` *(Alt Sınır)* | **`10.108`** | `10.315` | **`+0.207`** *(kötüleşti)* | **`14.071`** | `14.274` | `+0.203` | **`0.6901`** | `0.6645` | `—` | `—` |
| `d+1` (`653`) | `PrevRuns FullHist HGB` (`_previous_day2`) | `9.194` | **`9.016`** | `-0.178` | `13.163` | **`12.724`** | `-0.439` | `0.6965` | **`0.7143`** | `—` | `—` |
| **`d+1` (`653`)** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day2`) | `8.752` | **`8.649`** | **`-0.103`** (`-%1.18`) | `12.443` | **`12.234`** | `-0.209` | `0.7029` | **`0.7129`** | `—` | `—` |
| **`d+1` (`653`)** | **`PrevRuns FullHist Clf (P≥0.50)`** *(Ham)* | `8.752` | **`8.649`** | `-0.103` | `12.443` | **`12.234`** | `-0.209` | `0.7055` | **`0.7161`** | `0.0993` | **`0.0947`** |
| `d+2` (`649`) | `NoFutWeather 16:00 Blend` | **`12.550`** | `12.633` | `+0.083` *(kötüleşti)* | **`17.037`** | `17.250` | `+0.213` | `0.5955` | `0.5948` | `—` | `—` |
| **`d+2` (`649`)** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day3`) | **`9.524`** | `9.585` | **`+0.061`** *(kötüleşti)* | **`13.344`** | `13.422` | `+0.078` | **`0.7085`** | `0.6997` | `—` | `—` |
| `d+2` (`649`) | `PrevRuns FullHist Clf (P≥0.50)` *(Ham)* | **`9.524`** | `9.585` | `+0.061` | **`13.344`** | `13.422` | `+0.078` | `0.6923` | **`0.6987`** | `0.1005` | **`0.0997`** |
| `d+3` (`646`) | `NoFutWeather 16:00 Blend` | `13.610` | **`13.589`** | `-0.021` | `18.291` | **`18.267`** | `-0.024` | `0.5387` | **`0.5531`** | `—` | `—` |
| **`d+3` (`646`)** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day4`) | **`9.777`** | `9.855` | **`+0.078`** *(kötüleşti)* | **`13.826`** | `13.877` | `+0.051` | **`0.7152`** | `0.6767` | `—` | `—` |
| `d+3` (`646`) | `PrevRuns FullHist Clf (P≥0.50)` *(Ham)* | **`9.777`** | `9.855` | `+0.078` | **`13.826`** | `13.877` | `+0.051` | `0.6752` | **`0.6978`** | `0.1061` | **`0.1060`** |

### 3.2. İkincil İstasyon: `Erzincan - Trafik` (`TR240231`)

| Ufuk (`n`) | Model | `2023+` MAE | `2018+` MAE | `Δ MAE` (`µg/m³`) | `2023+` RMSE | `2018+` RMSE | `Δ RMSE` | `2023+` F1 | `2018+` F1 | `2023+` Brier | `2018+` Brier |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `d+1` (`694`) | `NoFutWeather 16:00 HGB` / `Blend` | `14.141` / **`13.595`** | **`13.867`** / `13.719` | `-0.274` / **`+0.124`** | `19.202` / `18.752` | **`18.685`** / **`18.701`** | `-0.517` / `-0.051` | `0.7791` / **`0.7912`** | `0.7864` / `0.7779` | `—` | `—` |
| **`d+1` (`694`)** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day2`) | `11.299` | **`11.227`** | **`-0.072`** (`-%0.64`) | `15.938` | **`15.797`** | `-0.141` | **`0.8473`** | `0.8400` | `—` | `—` |
| **`d+1` (`694`)** | **`PrevRuns FullHist Clf (P≥0.50)`** *(Ham)* | `11.299` | **`11.227`** | `-0.072` | `15.938` | **`15.797`** | `-0.141` | `0.8298` | **`0.8331`** | `0.1148` | **`0.1105`** |
| `d+2` (`693`) | `NoFutWeather 16:00 Blend` | `17.793` | **`17.264`** | `-0.529` | `24.111` | **`23.395`** | `-0.716` | **`0.7195`** | `0.7170` | `—` | `—` |
| **`d+2` (`693`)** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day3`) | `12.772` | **`12.262`** | **`-0.510`** (`-%3.99`) | `18.349` | **`17.635`** | `-0.714` | `0.8230` | **`0.8308`** | `—` | `—` |
| `d+2` (`693`) | `PrevRuns FullHist Clf (P≥0.50)` *(Ham)* | `12.772` | **`12.262`** | `-0.510` | `18.349` | **`17.635`** | `-0.714` | `0.8043` | **`0.8088`** | `0.1219` | **`0.1163`** |
| `d+3` (`692`) | `NoFutWeather 16:00 Blend` | `18.920` | **`18.560`** | `-0.360` | `25.680` | **`25.123`** | `-0.557` | **`0.7297`** | `0.7245` | `—` | `—` |
| **`d+3` (`692`)** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day4`) | `13.199` | **`12.924`** | **`-0.275`** (`-%2.08`) | `19.075` | **`18.684`** | `-0.391` | **`0.8150`** | `0.8061` | `—` | `—` |
| `d+3` (`692`) | `PrevRuns FullHist Clf (P≥0.50)` *(Ham)* | `13.199` | **`12.924`** | `-0.275` | `19.075` | **`18.684`** | `-0.391` | `0.7853` | **`0.7880`** | `0.1326` | **`0.1288`** |

---

## 4. Eğitim Başlangıç Yılı Ablasyonu, Yıl/Mevsim Dilimleri ve Karar Metrikleri (`d+1`)

### 4.1. Eğitim Başlangıç Yılı Ablasyonu (`PrevRuns FullHist Blend`, `d+1`, `2025–2026`)

| İstasyon | Eğitim Başlangıcı (`min_issue_date`) | Eğitim Gün Sayısı (`Katman 1 → Katman 24`) | Test `n` | MAE (`µg/m³`) | RMSE (`µg/m³`) | $R^2$ | Spearman | Regresyon F1 (`>50`) | Sınıflandırıcı F1 (`P≥0.50`) | Ham Brier | PR-AUC |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **`Erzincan`** | `2018-01-01` *(7+ yıl)* | `2.413 → 3.070` | `653` | `8.649` | `12.234` | `0.6747` | `0.8172` | `0.7129` | **`0.7161`** | **`0.0947`** | `0.8019` |
| **`Erzincan`** | `2020-01-01` *(5+ yıl)* | `1.748 → 2.405` | `653` | **`8.639`** | **`12.220`** | **`0.6755`** | **`0.8188`** | `0.7152` | `0.7070` | `0.0960` | **`0.8027`** |
| **`Erzincan`** | `2022-01-01` *(3+ yıl)* | `1.063 → 1.720` | `653` | `8.748` | `12.439` | `0.6637` | `0.8132` | **`0.7231`** | `0.6981` | `0.0983` | `0.8007` |
| **`Erzincan`** | `2023-01-01` *(2+ yıl, `18–26` tablosu içi)*\* | `705 → 1.362` | `653` | `8.787` *(saf `23+`: `8.752`)* | `12.467` | `0.6622` | `0.8138` | `0.6990` | `0.7093` | `0.0994` | `0.8022` |
| `Erzincan - Trafik` | `2018-01-01` *(7+ yıl)* | `2.428 → 3.120` | `694` | `11.227` | `15.797` | `0.7316` | `0.8483` | `0.8400` | `0.8331` | `0.1105` | **`0.9288`** |
| `Erzincan - Trafik` | `2020-01-01` *(5+ yıl)* | `1.716 → 2.408` | `694` | **`11.162`** | **`15.677`** | **`0.7357`** | **`0.8491`** | **`0.8497`** | `0.8255` | **`0.1104`** | `0.9281` |
| `Erzincan - Trafik` | `2022-01-01` *(3+ yıl)* | `1.001 → 1.693` | `694` | `11.332` | `15.763` | `0.7327` | `0.8418` | `0.8359` | `0.8233` | `0.1117` | `0.9278` |
| `Erzincan - Trafik` | `2023-01-01` *(2+ yıl, `18–26` tablosu içi)*\* | `686 → 1.378` | `694` | `11.373` *(saf `23+`: `11.299`)* | `15.979` | `0.7254` | `0.8473` | `0.8361` | **`0.8336`** | `0.1143` | `0.9235` |

> \* **Teknik Ayrıntı (`8.787` vs `8.752`):** `2018–2026` birleşik tablosu içinde `min_issue_date = "2023-01-01"` kesimi uygulandığında, `2023-01-01 .. 2023-01-30` eğitim satırlarının 14 ve 30 günlük yuvarlanan geçmiş özellikleri `Aralık 2022` gözlemleriyle tam dolu hesaplanırken, saf `2023–2026` tablosunda bu ilk 30 eğitim satırı `min_periods` kısmi penceresiyle hesaplanır (`2025–2026` test satırları her iki tabloda `%100` özdeştir). Ayrıca her iki istasyonda da `2018–2019` yıllarını eklemek (`2020+ → 2018+`) hiçbir ek iyileşme sağlamamakta, aksine MAE'yi hafifçe kötüleştirmektedir (`Erzincan`: `8.639 → 8.649`; `Trafik`: `11.162 → 11.227`).

### 4.2. Yıl ve Mevsim Dilimlerinde Bozulma Analizi (`PrevRuns FullHist Blend`, `d+1`)

Toplam ortalamanın gizlediği kritik rejim etkisi yıl ve mevsim dilimlerinde açıkça ortaya çıkmaktadır:

| İstasyon | Dilim | `n` (Aşım) | `2023+` MAE | `2018+` MAE | `Δ MAE` (`µg/m³`) | Yorum |
|---|---|---:|---:|---:|---:|---|
| **`Erzincan`** | `2025` Tam Yıl | `325` (`108`) | `9.219` *(bias `+0.736`)* | **`9.056`** *(bias `+0.893`)* | `-0.163` | Erken katmanlarda küçük kazanç |
| **`Erzincan`** | `2026` (`13 Ara`'ya kadar) | `328` (`59`) | `8.289` *(bias `-1.170`)* | **`8.246`** *(bias `-1.246`)* | `-0.043` | `2023–2025` birikince fark sıfırlanıyor |
| **`Erzincan`** | **`DJF 2025–2026` (Ara 2025 – Şub 2026 Kışı)** | `90` (`29`) | **`10.832`** | `11.924` | **`+1.092`** *(belirgin kötüleşme)* | `2018–2022` yüksek kış tabanı güncel kışı şaşırtıyor |
| **`Erzincan`** | `Yaz (Haz–Ağu 2025–2026)` | `143` (`6`) | **`4.610`** | `4.870` | **`+0.260`** *(kötüleşme)* | Yüksek eski yaz tabanı güncel temiz yazları yukarı çekiyor |
| `Erzincan - Trafik` | `2025` Tam Yıl | `351` (`213`) | `12.581` *(bias `+0.163`)* | **`12.263`** *(bias `-0.280`)* | `-0.319` | `2025`'te nokta hatası hafif düşük |
| **`Erzincan - Trafik`** | **`2026` (`13 Ara`'ya kadar)** | `343` (`120`) | **`9.987`** *(bias `-0.837`)* | `10.168` *(bias **`-2.053`**)* | **`+0.181`** *(kötüleşme)* | Eski düşük iri-toz rejimi `-2.05 µg/m³` sistematik eksik tahmine yol açıyor |
| **`Erzincan - Trafik`** | **`DJF 2025–2026` (Ara 2025 – Şub 2026 Kışı)** | `85` (`42`) | **`15.397`** | `16.854` | **`+1.457`** *(belirgin kötüleşme)* | Güncel kış rejiminde `1.46 µg/m³` kayıp |

### 4.3. Nedensel Olasılık Kalibrasyonu, CQR Kapsaması ve Sürpriz Gün Etkisi (`d+1`, `2025–2026`)

Aynı yürüyen-pencereli 365 günlük birim-merkezli Platt kalibrasyonu ve Romano vd. (2019) CQR (`kapsama_hedef = 0.80`) prosedürü `2018+` modeline de sıfır test sızıntısıyla uygulanmıştır:

| İstasyon | Metrik (`d+1`, `2025–2026`) | `2023+` Baz Model | `2018+` Genişletilmiş Model | Fark / Değerlendirme |
|---|---|---|---|---|
| **`Erzincan` (`ana`, `n=653`)** | Ham ECE / Kalibreli ECE | `0.0295` / `0.0169` | **`0.0163`** / `0.0176` | Ham ECE daha düşük; kalibreli ECE neredeyse aynı (`~%1.7`) |
| **`Erzincan` (`ana`)** | Ham Brier / Kalibreli Brier | `0.0993` / `0.0998` | **`0.0947`** / **`0.0957`** | Brier'de `-0.0041` hafif iyileşme |
| **`Erzincan` (`ana`)** | Ham `P10–P90` → CQR Kapsama (Ort. Genişlik) | `%64.93 → %80.55` (`31.99 µg/m³`) | `%70.29 → %81.32` (`31.58 µg/m³`) | Her iki model de `%80` CQR hedefini tam karşılıyor |
| **`Erzincan` (`ana`)** | **Sürpriz Gün Yakalama (`TP / 72`, Kalibreli `P≥0.50`)** | **`27 / 72` (`%37.5`, `K=141`)** | **`28 / 72` (`%38.9`, `K=142`)** | `+1` alarm bütçesiyle `+1` ek sürpriz gün (`son24s`: `0/72`, `dün`: `5/72`, `son7g`: `12/72`) |
| `Erzincan - Trafik` (`ikincil`, `n=694`) | Ham ECE / Kalibreli ECE | `0.0218` / `0.0238` | **`0.0125`** / **`0.0143`** | Kalibrasyon hatası daha düşük |
| `Erzincan - Trafik` (`ikincil`) | Ham Brier / Kalibreli Brier | `0.1148` / `0.1169` | **`0.1105`** / **`0.1124`** | Brier'de `-0.0045` iyileşme |
| `Erzincan - Trafik` (`ikincil`) | Ham `P10–P90` → CQR Kapsama (Ort. Genişlik) | `%68.59 → %83.57` (`48.81 µg/m³`) | `%70.75 → %81.12` (`44.82 µg/m³`) | CQR kapsaması `%80` hedefine daha yakın ve daha dar |
| **`Erzincan - Trafik` (`ikincil`)** | **Sürpriz Gün Yakalama (`TP / 100`, Kalibreli `P≥0.50`)** | **`57 / 100` (`%57.0`, `K=324`)** | `52 / 100` (`%52.0`, `K=329`) | **`-5` sürpriz gün kaybı!** (`+5` fazla alarm vermesine rağmen `5` sürpriz günü kaçırıyor) |

---

## 5. Dürüst Sonuç ve Operasyonel Karar

`2018–2022` dönemine ait **5 tam yıllık (`~1.700+` gün) resmi ölçüm verisini eğitime eklemek net, tek yönlü bir kazanç sağlamamakta; aksine karmaşık ve marjinal (`~0.1 µg/m³`) bir ödünleşim üretmektedir:**

1. **Ana istasyon `Erzincan`'da etki ihmal edilebilir düzeydedir ve ufuklar arası çelişkilidir:** `d+1` toplam MAE yalnızca `8.752 → 8.649 µg/m³` (`-0.103 µg/m³`, `-%1.18`) oynarken, **`DJF 2025–2026` güncel kış diliminde MAE `10.832 → 11.924 µg/m³` (`+1.092 µg/m³`) kötüleşmekte**, `d+2` (`9.524 → 9.585`, `+0.061`) ve `d+3` (`9.777 → 9.855`, `+0.078`) ufukları ile saf otoregresif `NoFutWeather` modeli (`10.108 → 10.315`, `+0.207`) gerilemektedir.
2. **İkincil istasyon `Erzincan - Trafik`'te sürpriz gün duyarlılığı düşmektedir:** Nokta MAE ortalaması hafif iyileşse de (`d+1: -0.072`, `d+2: -0.510`), `2018–2023` arasındaki düşük iri-toz rejimi (`16.6–24.0 µg/m³`) `2024–2026` rejimini seyrelttiği için `2026` yılı MAE'si kötüleşmekte (`9.987 → 10.168`, bias `-2.053 µg/m³`), `DJF 2025–2026` kış hatası `+1.457 µg/m³` artmakta ve **yakalanan sürpriz gün sayısı `57/100`'den `52/100`'e (`-5` gün) düşmektedir**.
3. **Fiziksel ve İstatistiksel Neden:** (a) Her iki istasyonda `2018–2022` ile `2024–2026` arasında güçlü taban seviyesi / iri toz rejimi kayması vardır; (b) `2024-01-23` öncesinde gerçek çok değişkenli `_previous_day{2,3,4}` NWP arşivi (ve `2024-09-01` öncesinde Day-0 BLH) bulunmadığından eski yıllar NWP hata yapısını öğretememektedir.

**Operasyonel Karar:** Güncel atmosferik ve yerel rejimi temsil eden, gerçek `previous-runs` NWP arşiviyle uyumlu **`2023–2026` (`2023+`) eğitim penceresi birincil operasyonel üretim modeli olarak korunmuş**; `2018–2022` veri indirme, önbellekleme ve karşılaştırma boru hattı (`model/expand_pre2023.py`) tüm olumlu ve olumsuz bulgularıyla birlikte şeffaf biçimde kayıt altına alınmıştır.

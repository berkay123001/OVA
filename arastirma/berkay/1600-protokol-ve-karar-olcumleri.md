# Erzincan PM10 Erken Uyarı Sistemi — Katı 16:00 TRT Karar Protokolü ve Karar Odaklı Değerlendirme Raporu

**Tarih:** 14 Aralık 2026  
**Dal / Kod Tabanı:** `berkay` (`model/download.py`, `model/features.py`, `model/train_backtest.py`, `model/decision_eval.py`)  
**Geri Test Penceresi:** `2025-01-01` – `2026-12-13` (24 aylık genişleyen yürüyen-pencere, `0` sınır çakışması)  
**Zaman Dilimi:** `Europe/Istanbul` (`UTC+03:00`)

---

## 1. Kapsam, İstasyon Ayrımı ve İri Toz (`PM10 - PM2.5`) Analizi

Bu değerlendirme yalnızca Çevre, Şehircilik ve İklim Değişikliği Bakanlığı Sürekli İzleme Merkezi (`sim.csb.gov.tr`) ağındaki iki sabit noktasal istasyonun resmi ölçümlerine ve Open-Meteo `previous-runs` sayısal hava tahmini (NWP) arşivine dayanır. İki sabit istasyonla istasyon dışı alansal dağılım kestirimi veya kesin kirlilik kaynağı atfı yapılmaz.

### 1.1. İstasyon Rolleri ve Sensör Envanteri

| İstasyon Adı | Rol | Ulusal Kod | ÇŞİDB SIM UUID | Enlem (°K) | Boylam (°D) | Aktif Sensörler | Bulunmayan Sensörler |
|---|---|---|---|---:|---:|---|---|
| `Erzincan` | **Ana (`ana`)** | `TR240141` | `e21efb2b-6f82-4f00-8d1e-ea94cacdcfff` | `39.7433` | `39.4953` | `PM10`, `NO2`, `SO2`, `O3` | `PM2.5`, `CO` (`null`) |
| `Erzincan - Trafik` | **İkincil (`ikincil`)** | `TR240231` | `4a5df435-f064-4031-b824-61c84f4aa309` | `39.7465` | `39.4970` | `PM10`, `PM2.5`, `NO2`, `SO2`, `CO` | `O3` (`null`) |

### 1.2. Yıllık Aşım Özeti (`2023` – `2026-12-13`, `≥18/24` Geçerli Saat, Sıfır Doldurma)

Yönetmelik referansı: Hava Kalitesi Değerlendirme ve Yönetimi Yönetmeliği günlük ortalama eşiği **`50.0 µg/m³`**, yıllık izin verilen en fazla aşım sayısı **`35 gün`**.

| Yıl | `Erzincan` (Ana) Geçerli Gün | `Erzincan` Aşım (`>50`) | `Erzincan` PM10 Medyan (`µg/m³`) | `Erzincan - Trafik` (İkincil) Geçerli Gün | `Trafik` Aşım (`>50`) | `Trafik` PM10 Medyan (`µg/m³`) | `Trafik` PM2.5 Medyan (`µg/m³`) | `Trafik` İri Parçacık (`PM10 - PM2.5`) Medyan (`µg/m³`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `2023` | `354` | `127` (`%35.88`) | `38.52` | `340` | `108` (`%31.76`) | `37.25` | `18.42` | `16.56` |
| `2024` | `353` | `95` (`%26.91`) | `32.73` | `348` | `199` (`%57.18`) | `56.04` | `15.89` | `38.28` |
| `2025` | `334` | `111` (`%33.23`) | `39.58` | `359` | `219` (`%61.00`) | `58.96` | `13.23` | `45.05` |
| `2026` *(13 Ara'ya kadar)* | `336` | `59` (`%17.56`) | `30.67` | `346` | `120` (`%34.68`) | `41.82` | `8.96` | `33.16` |

### 1.3. Yarıyıl (`H1`: Oca–Haz, `H2`: Tem–Ara) Medyanları ve İri Toz Kayması (`2023–2026`)

Hem günlük geçerli ortalamalardan (`≥18/24` saat) hem de ham saatlik eşli ölçümlerden hesaplanan yarıyıl medyanları (`µg/m³`):

| Dönem | `Erzincan` (Ana) Günlük PM10 Medyan (`n`) | `Trafik` (İkincil) Günlük PM10 Medyan (`n`) | `Trafik` Günlük PM2.5 Medyan | `Trafik` Günlük `PM10 - PM2.5` Medyan | `Erzincan` Saatlik PM10 Medyan | `Trafik` Saatlik PM10 / PM2.5 / `PM10 - PM2.5` Medyan |
|---|---:|---:|---:|---:|---:|---:|
| `2023-H1` | `36.85` (`177`) | `37.05` (`162`) | `20.85` | `13.24` | `33.67` | `34.38` / `19.79` / `12.47` |
| `2023-H2` | `39.71` (`177`) | `37.48` (`178`) | `17.30` | `20.95` | `36.06` | `35.56` / `15.63` / `20.40` |
| `2024-H1` | `31.51` (`170`) | `46.57` (`167`) | `16.48` | `28.38` | `28.02` | `42.60` / `14.97` / `27.08` |
| `2024-H2` | `32.77` (`183`) | `64.23` (`181`) | `14.88` | `48.89` | `30.56` | `60.74` / `13.32` / `46.96` |
| `2025-H1` | `34.21` (`177`) | `55.80` (`180`) | `13.94` | `39.80` | `33.08` | `51.20` / `13.82` / `36.10` |
| `2025-H2` | `41.41` (`157`) | `64.83` (`179`) | `12.53` | `51.34` | `37.00` | `59.06` / `11.41` / `47.17` |
| `2026-H1` | `27.98` (`170`) | `39.92` (`180`) | `8.46` | `30.33` | `25.00` | `37.46` / `8.18` / `29.41` |
| `2026-H2` | `34.74` (`166`) | `42.64` (`166`) | `9.25` | `34.96` | `32.00` | `40.39` / `8.75` / `32.33` |

**Nesnel Gözlem:** `2023-H1`'de iki istasyonun günlük PM10 medyanı neredeyse özdeştir (`36.85` vs `37.05 µg/m³`). `2024` yılından itibaren `Erzincan - Trafik` istasyonunda ince parçacık (`PM2.5`) medyanı düzenli biçimde düşerken (`20.85 → 8.46–9.25 µg/m³`), iri parçacık (`PM10 - PM2.5`) medyanı `13.24 µg/m³` düzeyinden `2024-H2` ve `2025-H2`'de `48.89–51.34 µg/m³` düzeyine çıkmış, `2026`'da ise `30.33–34.96 µg/m³` bandına gerilemiştir. Bu kaymanın kesin fiziksel veya operasyonel nedeni eldeki istasyon verisinden doğrulanamaz; bu nedenle şehir geneli erken uyarı değerlendirmesinde **`Erzincan` (merkez)** ana istasyon olarak tutulmuş, **`Erzincan - Trafik`** tüm tablolarda ayrı ikincil seri olarak raporlanmıştır.

---

## 2. Katı `16:00` TRT Karar Protokolü (`16:00_karar`) ve Geri Test Sonuçları

### 2.1. Nedensellik, Yayın-Saati Güvenli NWP (`_previous_day{k+1}`) ve Zaman Damgası Kuralları

1. **İstasyon Zaman Damgası Doğrulaması:** `sim.csb.gov.tr` saatlik `ReadTime = HH:00` kayıtlarının dönem-sonu `(HH-1:00 .. HH:00]` ortalaması olduğu hem resmi günlük istasyon serisiyle (`00:00..23:00` ortalamasıyla birebir uyum) hem de canlı sorguyla doğrulanmıştır. Karar günü `d` saat **`16:00:00 TRT`** anında yalnızca `ReadTime <= d 16:00:00` ölçümleri kullanılabilir; **`d 17:00 .. d 23:00` saatlerine ait hiçbir ölçüm (çapraz istasyon ve yuvarlanan özetler dahil) hiçbir özelliğe girmez.**
2. **Yayın-Saati Güvenli Muhafazakâr Hava Tahmini (`d+k → _previous_day{k+1}`):** Open-Meteo `previous-runs` arşivinde `_previous_day1` her saat için `-24s` dikilmiş seri olduğundan hedef gün `d+1` akşam saatleri (`17:00..23:00 TRT`) karar günü `d` akşam (`18Z = 21:00 TRT`) koşusunu barındırabilir. Bu yayın-saati sızıntısını matematiksel olarak sıfırlamak için `16:00_karar` protokolünde tüm hedef ve ara adımlarda **muhafazakâr `k+1` kaydırması** uygulanmıştır:
   - Hedef gün **`d+1`** → **`_previous_day2`** (tüm 24 saati en geç `d-1 23:00 TRT` başlatılmış koşudan gelir; `d 16:00 TRT` karar anından **en az 17 saat önce** yayımlanmıştır)
   - Hedef gün **`d+2`** → **`_previous_day3`** (`d-1` koşusu; ara adım `d+1` de `_previous_day2`)
   - Hedef gün **`d+3`** → **`_previous_day4`** (`d-1` koşusu; `2024-01-22 15:00` arşiv başlangıcı, `2024-01-23+` tam gün ve 9/9 meteoroloji değişkeninde günlük `MAE(d1) < MAE(d2) < MAE(d3) < MAE(d4)` monotonikliği doğrulandı).
   - `_previous_day1` sütunları `16:00` özellik tablosuna hiç yüklenmez (`_previous_day1 = 999999.0` pertürbasyonunda `diff == 0.0` otomatik doğrulanır). **CAMS hava kalitesi tahmini ve gelecek-gün sınır tabakası yüksekliği (`boundary_layer_height`, BLH) kesinlikle kullanılmaz**; Day-0 meteoroloji ve Day-0 BLH (doğrudan ölçüm değil, hava modeli çıktısıdır) yalnızca `(d-1 16:00 .. d 16:00]` penceresiyle sınırlandırılmıştır.
3. **Sıfır-Çakışmalı Yürüyen-Pencere (24 Aylık Katman):** Her test ayı `m_start` (`2025-01` .. `2026-12`) için eğitim kümesi `target_date < m_start - h` koşuluyla kesilir (`train_target_end 23:00 < test_decision_min 16:00`, en az **17 saatlik** katı nedensel boşluk).
4. **Gece Yarısı (`gece_yarisi`) Referansının Korunması:** Mevcut `23:00` (`gece_yarisi`) sonuçları `model/artifacts/*_gece_yarisi.*` altında bit düzeyinde korunmuş; `16:00` protokolü `*_1600.*` dosyalarına ayrı kaydedilmiştir.

### 2.2. Üç Zorunlu Kıyas ve Model Performansı (`2025-01-01` – `2026-12-13`)

Tüm modeller ve 3 zorunlu kıyas her istasyon×ufuk diliminde **birebir aynı geçerli günlerde** (`≥18/24` saat, sıfır hedef doldurma) karşılaştırılmıştır:
- **Kıyas 1 (`son24s_1600`):** `16:00`'daki son 24 saatlik PM10 ortalaması (`(d-1 16:00 .. d 16:00]`, `≥18/24` saat)
- **Kıyas 2 (`dün`):** Tamamlanmış dünün (`d-1`, `00:00..23:00`) günlük PM10 ortalaması
- **Kıyas 3 (`son7g`):** Son 7 tamamlanmış günün (`d-7..d-1`) günlük PM10 ortalaması

#### A. Ana İstasyon: `Erzincan` (`TR240141`)

| Ufuk (`n`, Aşım) | Yöntem | MAE (`µg/m³`) | RMSE (`µg/m³`) | $R^2$ | Spearman | `son24s_1600`'a Göre MAE İyileşme | Aşım F1 (`>50` / `P≥0.50`) | Brier (Ham / Kalibreli) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **`d+1`** (`n=653`, `167` aşım = `%25.6`) | Kıyas 1: `son24s_1600` | `14.214` | `20.280` | `0.106` | `0.509` | `—` | `0.5588` | `—` |
| `d+1` | Kıyas 2: `dün (d-1)` | `16.060` | `22.793` | `-0.129` | `0.388` | `-%13.0` *(daha kötü)* | `0.5075` | `—` |
| `d+1` | Kıyas 3: `son7g (d-7..d-1)` | `16.127` | `22.286` | `-0.079` | `0.259` | `-%13.5` *(daha kötü)* | `0.3931` | `—` |
| `d+1` | `NoFutWeather 16:00 HGB` *(Alt Sınır)* | `10.373` | `14.592` | `0.537` | `0.722` | **`+%27.0`** | `0.6623` | `—` |
| `d+1` | `NoFutWeather 16:00 Blend` *(Alt Sınır)* | `10.108` | `14.071` | `0.570` | `0.737` | **`+%28.9`** | `0.6901` | `—` |
| `d+1` | `PrevRuns Pure>=24 HGB` (`_previous_day2`) | `9.372` | `13.590` | `0.599` | `0.785` | **`+%34.1`** | `0.6821` | `0.1016` *(Pure Clf)* |
| `d+1` | `PrevRuns Pure>=24 Blend` (`_previous_day2`) | `8.843` | `12.724` | `0.648` | `0.811` | **`+%37.8`** | `0.7171` | `—` |
| `d+1` | `PrevRuns FullHist HGB` (`_previous_day2`) | `9.194` | `13.163` | `0.624` | `0.801` | **`+%35.3`** | `0.6965` | `—` |
| **`d+1`** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day2`) | **`8.752`** | **`12.443`** | **`0.664`** | **`0.814`** | **`+%38.4`** *(düne göre `+%45.5`)* | **`0.7055` / `0.7013`** *(Clf ham/kal.)* | **`0.0993` / `0.0998`** |
| **`d+2`** (`n=649`, `166` aşım) | Kıyaslar (`son24s` / `dün` / `son7g`) | `17.460` / `17.627` / `16.753` | `24.849` / `24.936` / `23.301` | `-0.340`..`-0.179` | `0.318`..`0.210` | `—` | `0.4438` / `0.4625` / `0.3529` | `—` |
| `d+2` | `NoFutWeather 16:00 Blend` | `12.550` | `17.037` | `0.370` | `0.545` | **`+%28.1`** | `0.5955` | `—` |
| `d+2` | `PrevRuns Pure>=24 HGB` / `Blend` (`_previous_day3`) | `10.173` / `9.741` | `14.582` / `13.740` | `0.538` / `0.590` | `0.729` / `0.760` | **`+%41.7` / `+%44.2`** | `0.6965` / `0.7025` | `0.1059` *(Pure Clf)* |
| **`d+2`** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day3`) | **`9.524`** | **`13.344`** | **`0.613`** | **`0.782`** | **`+%45.5`** | **`0.6923` / `0.6926`** | **`0.1005` / `0.1010`** |
| **`d+3`** (`n=646`, `165` aşım) | Kıyaslar (`son24s` / `dün` / `son7g`) | `18.749` / `18.879` / `17.335` | `26.254` / `26.294` / `23.929` | `-0.494`..`-0.241` | `0.214`..`0.184` | `—` | `0.4048` / `0.4048` / `0.3264` | `—` |
| `d+3` | `NoFutWeather 16:00 Blend` | `13.610` | `18.291` | `0.275` | `0.460` | **`+%27.4`** | `0.5387` | `—` |
| `d+3` | `PrevRuns Pure>=24 HGB` / `Blend` (`_previous_day4`) | `10.465` / `10.017` | `14.914` / `14.264` | `0.518` / `0.559` | `0.714` / `0.739` | **`+%44.2` / `+%46.6`** | `0.7000` / `0.7077` | `0.1113` *(Pure Clf)* |
| **`d+3`** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day4`) | **`9.777`** | **`13.826`** | **`0.586`** | **`0.761`** | **`+%47.9`** | **`0.6752` / `0.6776`** | **`0.1061` / `0.1060`** |

#### B. İkincil İstasyon: `Erzincan - Trafik` (`TR240231`)

| Ufuk (`n`, Aşım) | Yöntem | MAE (`µg/m³`) | RMSE (`µg/m³`) | $R^2$ | Spearman | `son24s_1600`'a Göre MAE İyileşme | Aşım F1 (`>50` / `P≥0.50`) | Brier (Ham / Kalibreli) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **`d+1`** (`n=694`, `333` aşım = `%48.0`) | Kıyas 1 / 2 / 3 (`son24s` / `dün` / `son7g`) | `18.521` / `21.843` / `22.100` | `26.094` / `30.811` / `30.703` | `0.268`..`-0.021` | `0.568`..`0.357` | `—` | `0.7071` / `0.6577` / `0.6483` | `—` |
| `d+1` | `NoFutWeather 16:00 HGB` / `Blend` | `14.141` / `13.595` | `19.202` / `18.752` | `0.603` / `0.622` | `0.745` / `0.762` | **`+%23.6` / `+%26.6`** | `0.7791` / `0.7912` | `—` |
| `d+1` | `PrevRuns Pure>=24 HGB` / `Blend` (`_previous_day2`) | `12.440` / `11.869` | `17.292` / `16.230` | `0.678` / `0.717` | `0.819` / `0.837` | **`+%32.8` / `+%35.9`** | `0.8239` / `0.8404` | `0.1247` *(Pure Clf)* |
| **`d+1`** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day2`) | **`11.299`** | **`15.938`** | **`0.727`** | **`0.849`** | **`+%39.0`** *(düne göre `+%48.3`)* | **`0.8298` / `0.8280`** *(Clf ham/kal.)* | **`0.1148` / `0.1169`** |
| **`d+2`** (`n=693`, `332` aşım) | Kıyas 1 / 2 / 3 (`son24s` / `dün` / `son7g`) | `23.133` / `24.555` / `22.898` | `32.711` / `34.436` / `32.217` | `-0.150`..`-0.115` | `0.386`..`0.316` | `—` | `0.6413` / `0.6344` / `0.6307` | `—` |
| `d+2` | `NoFutWeather Blend` / `Pure>=24 HGB` (`_previous_day3`) | `17.793` / `14.198` | `24.111` / `19.938` | `0.376` / `0.573` | `0.567` / `0.770` | **`+%23.1` / `+%38.6`** | `0.7195` / `0.7886` | `0.1311` *(Pure Clf)* |
| **`d+2`** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day3`) | **`12.772`** | **`18.349`** | **`0.638`** | **`0.802`** | **`+%44.8`** | **`0.8043` / `0.8119`** | **`0.1219` / `0.1264`** |
| **`d+3`** (`n=692`, `330` aşım) | Kıyas 1 / 2 / 3 (`son24s` / `dün` / `son7g`) | `25.634` / `26.120` / `23.727` | `35.619` / `36.646` / `33.203` | `-0.355`..`-0.178` | `0.278`..`0.295` | `—` | `0.6107` / `0.5991` / `0.6325` | `—` |
| `d+3` | `NoFutWeather Blend` / `Pure>=24 HGB` (`_previous_day4`) | `18.920` / `15.123` | `25.680` / `20.677` | `0.296` / `0.543` | `0.493` / `0.734` | **`+%26.2` / `+%41.0`** | `0.7297` / `0.7744` | `0.1447` *(Pure Clf)* |
| **`d+3`** | **`PrevRuns FullHist Blend (OPER)`** (`_previous_day4`) | **`13.199`** | **`19.075`** | **`0.611`** | **`0.781`** | **`+%48.5`** | **`0.7853` / `0.7791`** | **`0.1326` / `0.1381`** |

> **Şeffaflık Notu (`_previous_day{k+1}` Yayın-Saati Düzeltmesi, `gece_yarisi` Farkı ve Seçim Yanlılığı):**  
> - **Yayın-Saati Düzeltmesi Etkisi:** Hedef gün `d+k` için akşam saatlerinde `18Z` koşusu sızdırabilen `_previous_day{k}` yerine en geç `d-1 23:00 TRT` (`16:00`'dan ≥17 saat önce) başlatılmış muhafazakâr `_previous_day{k+1}` serisine geçildiğinde, `PrevRuns FullHist Blend` MAE değeri `Erzincan`'da `d+1: 8.727 → 8.752` (`+0.025 µg/m³`), `d+2: 9.549 → 9.524` (`-0.025 µg/m³`), `d+3: 9.578 → 9.777` (`+0.199 µg/m³`); `Erzincan - Trafik`'te `d+1: 11.262 → 11.299` (`+0.037 µg/m³`), `d+2: 12.633 → 12.772` (`+0.139 µg/m³`), `d+3: 12.757 → 13.199` (`+0.442 µg/m³`) olarak değişmiştir. Sonuçlar yayın-saati sızıntısı sıfırlandığında da hemen hemen aynı kalmaktadır.  
> - **`gece_yarisi` ile Fark & Seçim Yanlılığı:** `23:00` (`gece_yarisi`) protokolünde akşam saatleri (`17:00..23:00`) bilindiğinden `Erzincan d+1` MAE `7.608 µg/m³` (Persistence `11.633 µg/m³`) iken `16:00` protokolünde `8.752 µg/m³` (`son24s_1600`: `14.214 µg/m³`) olmaktadır. Model mimarisi `gece_yarisi` varyant karşılaştırmasından sabitlenerek `16:00` protokolüne hiperparametre değiştirmeden aktarılmıştır.

---

## 3. Sürpriz Gün Analizi ve Eşit Alarm Bütçeli (`Top-K`) Kıyaslama (`d+1`)

**Tanım (Sürpriz Gün):** Karar günü saat `16:00`'daki son 24 saatlik PM10 ortalaması eşik veya altında (**`son24s_1600 <= 50.0 µg/m³`**) iken ertesi takvim günü (`d+1`) gerçekleşen günlük ortalama PM10'un eşiği aşması (**`gercek_pm10 > 50.0 µg/m³`**).  
**Eşit Alarm Bütçesi Kuralı:** Modelin ilgili istasyon ve yılda verdiği toplam alarm sayısı **`K`** (`P_kalibreli >= 0.50`) sabit alınarak, üç kıyas yönteminin (`son24s_1600`, `dün`, `son7g`) tüm geçerli günler içinde en yüksek `K` değerine sahip günlerinde kaç sürpriz günü yakaladığı ölçülmüştür. Tüm dilimlerde `K` sınırında eşitlik hassasiyeti yoktur (`boundary_tie_sensitive = false`).

### 3.1. İstasyon ve Yıl Bazında Sürpriz Gün Tablosu (Kalibreli Olasılık `P ≥ 0.50`)

| İstasyon (Rol) | Yıl | Geçerli Gün (`n`) | Toplam Aşım (`>50`) | Sürpriz Gün Sayısı | Model Toplam Alarm (`K`) | Genel `TP / FP / FN / TN` | Sürpriz Gün `TP` (Yakalanan) / `FN` (Kaçırılan) | `16:00`'da Temiz Günde Yanlış Alarm (`FP_clean16`) | Eşit Bütçe (`Top-K`) `son24s_1600` Yakalanan | Eşit Bütçe (`Top-K`) `dün` Yakalanan | Eşit Bütçe (`Top-K`) `son7g` Yakalanan |
|---|---|---:|---:|---:|---:|---|---|---|---|---|---|
| **`Erzincan` (`ana`)** | **`2025`** | `325` | `108` | **`39`** | **`96`** | `75 / 21 / 33 / 196` | **`16 / 39` (`%41.0`)** / `23` | `9` (`TN=166`) | **`0 / 39`** (`%0.0`) | **`2 / 39`** (`%5.1`) | **`7 / 39`** (`%17.9`) |
| **`Erzincan` (`ana`)** | **`2026`** | `328` | `59` | **`33`** | **`45`** | `33 / 12 / 26 / 257` | **`11 / 33` (`%33.3`)** / `22` | `6` (`TN=227`) | **`0 / 33`** (`%0.0`) | **`3 / 33`** (`%9.1`) | **`5 / 33`** (`%15.2`) |
| **`Erzincan` (`ana`)** | **`2025–2026`** | `653` | `167` | **`72`** | **`141`** *(ham: `142`)* | `108 / 33 / 59 / 453` | **`27 / 72` (`%37.5`)** / `45` *(ham: `27/72`)* | `15` (`TN=393`) | **`0 / 72`** (`%0.0`) | **`5 / 72`** (`%6.9`) | **`12 / 72`** (`%16.7`) |
| `Erzincan - Trafik` (`ikincil`) | `2025` | `351` | `213` | **`43`** | **`220`** | `194 / 26 / 19 / 112` | **`33 / 43` (`%76.7`)** / `10` | `8` (`TN=89`) | **`3 / 43`** (`%7.0`) | **`18 / 43`** (`%41.9`) | **`23 / 43`** (`%53.5`) |
| `Erzincan - Trafik` (`ikincil`) | `2026` | `343` | `120` | **`57`** | **`104`** | `78 / 26 / 42 / 197` | **`24 / 57` (`%42.1`)** / `33` | `9` (`TN=162`) | **`0 / 57`** (`%0.0`) | **`10 / 57`** (`%17.5`) | **`17 / 57`** (`%29.8`) |
| `Erzincan - Trafik` (`ikincil`) | `2025–2026` | `694` | `333` | **`100`** | **`324`** *(ham: `325`)* | `272 / 52 / 61 / 309` | **`57 / 100` (`%57.0`)** / `43` *(ham: `59/100`)* | `17` (`TN=251`) | **`0 / 100`** (`%0.0`) | **`25 / 100`** (`%25.0`) | **`41 / 100`** (`%41.0`) |

**Temel Bulgu:** Ana istasyon `Erzincan`'da 2025–2026 boyunca gerçekleşen 167 aşım gününün **72'si (`%43.1`)** karar saati `16:00`'da son 24 saat ortalaması `≤ 50 µg/m³` olan **sürpriz geçiş günleridir**. Aynı alarm bütçesiyle (`K=96` ve `K=45`, toplam `K=141`) `son24s_1600` kıyası **sıfır (`0/72`)**, `dün` kıyası **`5/72` (`%6.9`)**, `son7g` kıyası **`12/72` (`%16.7`)** sürpriz gün yakalayabilirken; yayın-saati güvenli (`_previous_day2`) model **`27/72` (`%37.5`)** sürpriz günü yakalamakta, kalan `45/72` sürpriz günü (`%62.5`) ise kaçırmaktadır.

### 3.2. `olaylar.json` (İŞ 5) İçin Belirlenen Gerçek Vaka Adayları (`Erzincan`, `16:00_karar`, `d+1`)

1. **Çok Günlü Yüksek Kirlilik Epizodu:** `2024-12-02` – `2024-12-09` (`model/artifacts/replay_2024_12_1600.json`, yalnızca `target_date < 2024-11-30` verisi ve `_previous_day2` ile eğitilmiş nedensel `16:00` modeliyle üretildi).
2. **Yakalanan Sürpriz Gün (`yakalanan_surpriz_gun`):** Karar anı **`2026-01-04T16:00:00+03:00`** → Hedef gün **`2026-01-05`**.
   - `16:00`'da bilinen kıyaslar: `son24s_1600 = 42.96 µg/m³`, `dün = 39.79 µg/m³`, `son7g = 22.56 µg/m³` (üçü de eşik altında).
   - Model çıktısı (`_previous_day2`): `tahmin_pm10 = 71.98 µg/m³`, CQR aralığı `[36.73, 81.86] µg/m³`, `P_ham = 0.9148`, `P_kalibreli = 0.8991` (`alarm_verildi = true`).
   - Gerçekleşen (`2026-01-05`): **`85.50 µg/m³`** (yakalandı).
3. **Kaçırılan Sürpriz Gün (`kacirilan_surpriz_gun`):** Karar anı **`2025-04-17T16:00:00+03:00`** → Hedef gün **`2025-04-18`**.
   - `16:00`'da bilinen kıyaslar: `son24s_1600 = 34.21 µg/m³`, `dün = 21.56 µg/m³`, `son7g = 19.06 µg/m³`.
   - Model çıktısı (`_previous_day2`): `tahmin_pm10 = 43.82 µg/m³`, CQR aralığı `[27.91, 63.53] µg/m³`, `P_ham = 0.1642`, `P_kalibreli = 0.1475` (`alarm_verildi = false`).
   - Gerçekleşen (`2025-04-18`): **`93.19 µg/m³`** (ani bahar sıçraması; model alarm eşiğinin altında kalarak kaçırdı).

---

## 4. Nedensel Olasılık Kalibrasyonu (`BEFORE` vs `AFTER`)

**Yöntem (Sıfır Test Sızıntısı):** Her aylık test katmanı `m_start` için yalnızca geçmiş katman-dışı (out-of-fold) tahminler (`m_start - h - 365 gün <= target_date < m_start - h`, en az 17 saat nedensel boşluk) kullanılarak birim-merkezli Platt ölçeklemesi ($\min_{a,b} \sum \text{BCE}(y_i, \sigma(a\,\text{logit}(p_i)+b)) + \frac{\lambda}{2}[(a-1)^2 + b^2]$, $\lambda=10$) uygulanmıştır.

### 4.1. Özet Kalibrasyon Metrikleri (`2025–2026`)

| İstasyon | Ufuk | `n` | ECE (Önce / Ham) | ECE (Sonra / Kalibreli) | Brier (Önce / Ham) | Brier (Sonra / Kalibreli) | Alternatif: Genişleyen Platt (ECE / Brier) | Alternatif: İzotonik-365g (ECE / Brier) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **`Erzincan` (`ana`)** | **`d+1`** | `653` | `0.0295` | **`0.0169`** (`-%42.7`) | **`0.0993`** | `0.0998` (`+0.0005`) | `0.0232` / `0.0999` | `0.0272` / `0.1005` |
| `Erzincan` (`ana`) | `d+2` | `649` | `0.0235` | **`0.0123`** (`-%47.7`) | **`0.1005`** | `0.1010` (`+0.0005`) | `0.0189` / `0.1002` | `0.0210` / `0.1037` |
| `Erzincan` (`ana`) | `d+3` | `646` | `0.0245` | **`0.0245`** (`%0.0`) | `0.1061` | **`0.1060`** (`-0.0001`) | `0.0194` / `0.1057` | `0.0169` / `0.1086` |
| **`Erzincan - Trafik` (`ikincil`)** | **`d+1`** | `694` | **`0.0218`** | `0.0238` (`+0.0020`) | **`0.1148`** | `0.1169` (`+0.0021`) | `0.0347` / `0.1179` | `0.0258` / `0.1194` |
| `Erzincan - Trafik` (`ikincil`) | `d+2` | `693` | **`0.0165`** | `0.0282` (`+0.0117`) | **`0.1219`** | `0.1264` (`+0.0045`) | `0.0674` / `0.1289` | `0.0362` / `0.1333` |
| `Erzincan - Trafik` (`ikincil`) | `d+3` | `692` | **`0.0217`** | `0.0324` (`+0.0107`) | **`0.1326`** | `0.1381` (`+0.0055`) | `0.0814` / `0.1426` | `0.0386` / `0.1454` |

### 4.2. Güvenilirlik Kutuları (`d+1` Birincil Ufuk — Önce vs Sonra Yan Yana)

#### `Erzincan` (Ana İstasyon, `d+1`, `n=653`)

| Olasılık Kutusu | Ham Gün Sayısı | Ham Ort. Tahmin | Ham Gözlenen Aşım Oranı | Ham Fark (`Tahmin - Gözlem`) | Kalibreli Gün Sayısı | Kalibreli Ort. Tahmin | Kalibreli Gözlenen Aşım Oranı | Kalibreli Fark (`Tahmin - Gözlem`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `[0.0, 0.2)` | `409` | `0.0444` | `0.0562` | `-0.0119` | `415` | `0.0509` | `0.0602` | **`-0.0093`** |
| `[0.2, 0.4)` | `74` | `0.2897` | `0.3649` | `-0.0751` | `74` | `0.3007` | `0.2973` | **`+0.0034`** |
| `[0.4, 0.6)` | `43` | `0.4790` | `0.3721` | `+0.1069` | `42` | `0.4925` | `0.5238` | **`-0.0313`** |
| `[0.6, 0.8)` | `49` | `0.6913` | `0.6327` | `+0.0587` | `49` | `0.6933` | `0.6122` | `+0.0810` |
| `[0.8, 1.0]` | `78` | `0.9152` | `0.8974` | `+0.0178` | `73` | `0.9092` | `0.9315` | `-0.0223` |

#### `Erzincan - Trafik` (İkincil İstasyon, `d+1`, `n=694`)

| Olasılık Kutusu | Ham Gün Sayısı | Ham Ort. Tahmin | Ham Gözlenen Aşım Oranı | Ham Fark (`Tahmin - Gözlem`) | Kalibreli Gün Sayısı | Kalibreli Ort. Tahmin | Kalibreli Gözlenen Aşım Oranı | Kalibreli Fark (`Tahmin - Gözlem`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `[0.0, 0.2)` | `225` | `0.0815` | `0.0622` | `+0.0193` | `224` | `0.0752` | `0.0670` | **`+0.0082`** |
| `[0.2, 0.4)` | `102` | `0.2957` | `0.3039` | `-0.0082` | `102` | `0.2952` | `0.3137` | `-0.0185` |
| `[0.4, 0.6)` | `82` | `0.4932` | `0.4634` | `+0.0298` | `79` | `0.4987` | `0.4177` | `+0.0810` |
| `[0.6, 0.8)` | `76` | `0.7100` | `0.6579` | `+0.0521` | `70` | `0.6992` | `0.6429` | `+0.0564` |
| `[0.8, 1.0]` | `209` | `0.9400` | `0.9569` | `-0.0169` | `219` | `0.9387` | `0.9498` | **`-0.0110`** |

**Dürüst Değerlendirme:** Ana istasyon `Erzincan`'da yürüyen-pencereli 365 günlük birim-merkezli Platt kalibrasyonu `d+1` ECE'yi **`%2.95 → %1.69` (`-%42.7`)** ve `d+2` ECE'yi **`%2.35 → %1.23` (`-%47.7`)** oranında belirgin biçimde düşürürken (`[0.4, 0.6)` karar eşiği kutusundaki sapma `+0.1069 → -0.0313`), Brier skorunu sabit tutmaktadır (`0.0993 → 0.0998`). Buna karşılık ikincil istasyon `Erzincan - Trafik`'te `2025 → 2026` iri toz rejimi kayması (yıllık aşım oranı `%61.0 → %34.7`) nedeniyle geçmiş 365 günün baz oranına göre yapılan her türlü sonradan kalibrasyon (özellikle genişleyen Platt: `ECE %3.47–%8.14` ve izotonik: `ECE %2.58–%3.86`) ham topluluk olasılığının (`ECE %1.65–%2.18`) hafif gerisinde kalmaktadır (`IdPlatt-365 d+1: %2.38`). Bu rejim etkisi gizlenmeden hem `ham` hem `kalibreli` olasılık ve Brier metrikleri birlikte saklanmaktadır.

---

## 5. Tahmin Aralığı Gerçek Kapsaması — Nedensel CQR (`BEFORE` vs `AFTER`)

**Sorun:** Ham nicelik regresyonu (`P10–P90`) nominal `%80` (`0.80`) hedefinin altında kalarak `16:00` protokolünde **`%64.93 – %69.55`** ampirik kapsama üretmiştir.  
**Nedensel Çözüm (Walk-Forward CQR):** Her aylık test katmanı `m_start` öncesinde yalnızca `m_start - h - 365 gün <= target_date < m_start - h` aralığındaki geçmiş katman-dışı (OOF) artıklar $E_i = \max(\hat{q}_{0.10,i} - y_i,\; y_i - \hat{q}_{0.90,i})$ üzerinden sonlu-örneklem Romano vd. (2019) konformal niceliği $\hat{Q}_{\lceil(n_{\text{cal}}+1)\cdot 0.80\rceil / n_{\text{cal}}}(E)$ hesaplanmış ve test aralığı $[\max(0, \hat{q}_{0.10} - \hat{Q}),\; \hat{q}_{0.90} + \hat{Q}]$ olarak düzeltilmiştir (**sıfır test sızıntısı**).

| İstasyon (Rol) | Ufuk | `n` | Hedef Kapsama (`kapsama_hedef`) | Ham `P10–P90` Kapsama (`kapsama_gercek_ham`) | CQR Sonrası Gerçek Kapsama (`kapsama_gercek`) | Ham Ort. Genişlik (`µg/m³`) | CQR Ort. Genişlik (`µg/m³`) | `2025` Kapsama (Ham → CQR) | `2026` Kapsama (Ham → CQR) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **`Erzincan` (`ana`)** | **`d+1`** | `653` | `0.8000` | `0.6493` (`%64.9`) | **`0.8055` (`%80.6`)** | `24.85` | `31.99` | `%66.2 → %83.1` | `%63.7 → %78.0` |
| `Erzincan` (`ana`) | `d+2` | `649` | `0.8000` | `0.6656` (`%66.6`) | **`0.8059` (`%80.6`)** | `26.84` | `35.10` | `%67.1 → %80.1` | `%66.1 → %81.0` |
| `Erzincan` (`ana`) | `d+3` | `646` | `0.8000` | `0.6780` (`%67.8`) | **`0.8282` (`%82.8`)** | `28.25` | `37.32` | `%65.7 → %83.5` | `%69.8 → %82.2` |
| **`Erzincan - Trafik` (`ikincil`)** | **`d+1`** | `694` | `0.8000` | `0.6859` (`%68.6`) | **`0.8357` (`%83.6`)** | `35.54` | `48.81` | `%67.0 → %84.6` | `%70.3 → %82.5` |
| `Erzincan - Trafik` (`ikincil`) | `d+2` | `693` | `0.8000` | `0.6955` (`%69.6`) | **`0.8557` (`%85.6`)** | `39.46` | `52.68` | `%69.4 → %87.1` | `%69.7 → %84.0` |
| `Erzincan - Trafik` (`ikincil`) | `d+3` | `692` | `0.8000` | `0.6879` (`%68.8`) | **`0.8454` (`%84.5`)** | `40.92` | `56.08` | `%67.6 → %85.1` | `%70.0 → %84.0` |

**Sonuç:** Ana istasyon `Erzincan`'da nedensel CQR düzeltmesi `%64.9–%67.8` olan eksik kapsamayı doğrudan **`%80.55` (`d+1`), `%80.59` (`d+2`) ve `%82.82` (`d+3`)** düzeyine taşımıştır. `web/data/` ihracatı için hem `kapsama_hedef` (`0.80`) hem de ölçülen `kapsama_gercek` ve ham/CQR alt-üst sınırları üretim paketlerine ve geri test tablolarına kaydedilmiştir.

---

## 6. Eğitim Verisini 2018–2022 Dönemine Genişletme Deneyi Özeti (İŞ 7)

`sim.csb.gov.tr` arşivinden her iki istasyon için `2018-01-01 .. 2022-12-31` resmi saatlik ölçümleri (`87.648` satır) ve Open-Meteo meteoroloji serileri (`43.824` saat) indirilerek (`model/expand_pre2023.py`), **`2025-01-01 .. 2026-12-13` test penceresi bit düzeyinde sabit tutulmak** kaydıyla `16:00_karar` modelleri `2018+` üzerinden yeniden eğitilmiştir (tam rapor: `arastirma/berkay/2018-2022-veri-genisletme-deneyi.md`):

- **Yapısal Rejim Bulgusu (`2018–2026`):** `Erzincan` (ana) yıllık PM10 medyanı `2018–2022`'de `42.22–63.96 µg/m³` iken `2023–2026`'da `30.67–39.58 µg/m³` bandına düşmüştür. `Erzincan - Trafik` (ikincil) günlük iri parçacık (`PM10 - PM2.5`) medyanı ise `2018–2023` arasındaki **6 yıl boyunca `16.56–23.96 µg/m³`** bandında sabit kaldıktan sonra `2024–2025`'te `38.28–45.05 µg/m³` düzeyine çıkmıştır.
- **Karşılaştırma Sonucu (`2023+` vs `2018+`):** 5 yıllık eski veriyi eklemek `Erzincan` `d+1` toplam MAE'de yalnızca marjinal bir değişim (`8.752 → 8.649 µg/m³`, `-0.103`, sürpriz gün `27/72 → 28/72`) sağlarken; güncel `DJF 2025–2026` kış diliminde MAE'yi **`10.832 → 11.924 µg/m³` (`+1.092`)** kötüleştirmekte, `Erzincan` `d+2` (`9.524 → 9.585`, `+0.061`), `d+3` (`9.777 → 9.855`, `+0.078`) ve `NoFutWeather` (`10.108 → 10.315`, `+0.207`) hatalarını artırmakta ve `Erzincan - Trafik` istasyonunda yakalanan sürpriz gün sayısını **`57/100`'den `52/100`'e (`-5` gün)** düşürmektedir (`2026` MAE `9.987 → 10.168`, `DJF 2025–2026` MAE `15.397 → 16.854`).
- **Karar:** Eski rejim kayması ve `2024-01-23` öncesinde çok değişkenli `_previous_day{2,3,4}` NWP arşivinin bulunmaması nedeniyle `2018–2022` verisi net operasyonel üstünlük sağlamadığından, güncel rejimi temsil eden **`2023+` eğitim penceresi birincil üretim modeli olarak korunmuştur.**

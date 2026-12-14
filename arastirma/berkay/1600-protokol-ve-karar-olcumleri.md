# Erzincan PM10 Erken Uyarı Sistemi — Katı 16:00 TRT Karar Protokolü ve Karar Odaklı Değerlendirme Raporu

**Tarih:** 14 Aralık 2026  
**Dal / Kod Tabanı:** `berkay` (`model/features.py`, `model/train_backtest.py`, `model/decision_eval.py`)  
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

### 2.1. Nedensellik ve Zaman Damgası Kuralları

1. **İstasyon Zaman Damgası Doğrulaması:** `sim.csb.gov.tr` saatlik `ReadTime = HH:00` kayıtlarının dönem-sonu `(HH-1:00 .. HH:00]` ortalaması olduğu hem resmi günlük istasyon serisiyle (`00:00..23:00` ortalamasıyla birebir uyum) hem de canlı sorguyla doğrulanmıştır. Karar günü `d` saat **`16:00:00 TRT`** anında yalnızca `ReadTime <= d 16:00:00` ölçümleri kullanılabilir; **`d 17:00 .. d 23:00` saatlerine ait hiçbir ölçüm (çapraz istasyon ve yuvarlanan özetler dahil) hiçbir özelliğe girmez.**
2. **16:00'da Erişilebilir Hava Tahmini:** Hedef günler için yalnızca Open-Meteo `previous-runs` arşivindeki gerçek geçmiş model koşuları kullanılır (`d+1 → _previous_day1`, `d+2 → _previous_day2`, `d+3 → _previous_day3`; `12Z = 15:00 TRT` koşusu `16:00 TRT` öncesinde hazırdır). `previous-runs` arşivinde bulunmayan **CAMS hava kalitesi tahmini ve gelecek-gün sınır tabakası yüksekliği (`boundary_layer_height`, BLH) kesinlikle kullanılmaz.** Day-0 meteoroloji ve Day-0 BLH (doğrudan ölçüm değil, hava modeli çıktısıdır) yalnızca `(d-1 16:00 .. d 16:00]` penceresiyle sınırlandırılmıştır.
3. **Sıfır-Çakışmalı Yürüyen-Pencere (24 Aylık Katman):** Her test ayı `m_start` (`2025-01` .. `2026-12`) için eğitim kümesi `target_date < m_start - h` koşuluyla kesilir; böylece son eğitim hedef gününün bitişi (`23:00`) ile ilk test karar anı (`16:00`) arasında en az **17 saatlik** katı nedensel boşluk bulunur. `model/features.py` içindeki 108 vakalık kara-kutu pertürbasyon ve fiziksel kesme (`len=N` vs `len=N+3`) testleri her koşuda otomatik doğrulanır.
4. **Gece Yarısı (`gece_yarisi`) Referansının Korunması:** Mevcut `23:00` (`gece_yarisi`) sonuçları `model/artifacts/*_gece_yarisi.*` altında bit düzeyinde korunmuş; `16:00` protokolü `*_1600.*` dosyalarına ayrı kaydedilmiştir.

### 2.2. Üç Zorunlu Kıyas ve Model Performansı (`2025-01-01` – `2026-12-13`)

Aşağıdaki tabloda tüm modeller ve 3 zorunlu kıyas her istasyon×ufuk diliminde **birebir aynı geçerli günlerde** (`≥18/24` saat, sıfır hedef doldurma) karşılaştırılmıştır:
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
| `d+1` | `PrevRuns Pure>=24 HGB` | `9.363` | `13.463` | `0.606` | `0.782` | **`+%34.1`** | `0.6983` | `0.1020` *(Clf)* |
| `d+1` | `PrevRuns Pure>=24 Blend` | `8.940` | `12.918` | `0.637` | `0.807` | **`+%37.1`** | `0.7195` | `—` |
| `d+1` | `PrevRuns FullHist HGB` | `9.165` | `12.884` | `0.639` | `0.806` | **`+%35.5`** | `0.7115` | `—` |
| **`d+1`** | **`PrevRuns FullHist Blend (OPER)`** | **`8.727`** | **`12.388`** | **`0.666`** | **`0.819`** | **`+%38.6`** *(düne göre `+%45.7`)* | **`0.7210` / `0.7197`** *(Clf ham/kal.)* | **`0.0972` / `0.0979`** |
| **`d+2`** (`n=649`, `166` aşım) | Kıyaslar (`son24s` / `dün` / `son7g`) | `17.460` / `17.627` / `16.753` | `24.849` / `24.936` / `23.301` | `-0.340`..`-0.179` | `0.318`..`0.210` | `—` | `0.4438` / `0.4625` / `0.3529` | `—` |
| `d+2` | `NoFutWeather 16:00 Blend` | `12.550` | `17.037` | `0.370` | `0.545` | **`+%28.1`** | `0.5955` | `—` |
| `d+2` | `PrevRuns Pure>=24 HGB` / `Blend` | `10.278` / `9.677` | `14.493` / `13.631` | `0.544` / `0.597` | `0.741` / `0.771` | **`+%41.1` / `+%44.6`** | `0.6645` / `0.6883` | `0.1053` *(Pure Clf)* |
| **`d+2`** | **`PrevRuns FullHist Blend (OPER)`** | **`9.549`** | **`13.497`** | **`0.605`** | **`0.792`** | **`+%45.3`** | **`0.6859` / `0.6732`** | **`0.1035` / `0.1044`** |
| **`d+3`** (`n=646`, `165` aşım) | Kıyaslar (`son24s` / `dün` / `son7g`) | `18.749` / `18.879` / `17.335` | `26.254` / `26.294` / `23.929` | `-0.494`..`-0.241` | `0.214`..`0.184` | `—` | `0.4048` / `0.4048` / `0.3264` | `—` |
| `d+3` | `NoFutWeather 16:00 Blend` | `13.610` | `18.291` | `0.264` | `0.462` | **`+%27.4`** | `0.5387` | `—` |
| `d+3` | `PrevRuns Pure>=24 HGB` / `Blend` | `10.155` / `9.642` | `14.541` / `13.731` | `0.535` / `0.585` | `0.733` / `0.768` | **`+%45.8` / `+%48.6`** | `0.6877` / `0.7112` | `0.1081` *(Pure Clf)* |
| **`d+3`** | **`PrevRuns FullHist Blend (OPER)`** | **`9.578`** | **`13.570`** | **`0.595`** | **`0.775`** | **`+%48.9`** | **`0.6984` / `0.6965`** | **`0.1020` / `0.1030`** |

#### B. İkincil İstasyon: `Erzincan - Trafik` (`TR240231`)

| Ufuk (`n`, Aşım) | Yöntem | MAE (`µg/m³`) | RMSE (`µg/m³`) | $R^2$ | Spearman | `son24s_1600`'a Göre MAE İyileşme | Aşım F1 (`>50` / `P≥0.50`) | Brier (Ham / Kalibreli) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **`d+1`** (`n=694`, `333` aşım = `%48.0`) | Kıyas 1 / 2 / 3 (`son24s` / `dün` / `son7g`) | `18.521` / `21.843` / `22.100` | `26.094` / `30.811` / `30.703` | `0.268`..`-0.021` | `0.568`..`0.357` | `—` | `0.7071` / `0.6577` / `0.6483` | `—` |
| `d+1` | `NoFutWeather 16:00 HGB` / `Blend` | `14.141` / `13.595` | `19.202` / `18.752` | `0.603` / `0.622` | `0.745` / `0.768` | **`+%23.6` / `+%26.6`** | `0.7791` / `0.7912` | `—` |
| `d+1` | `PrevRuns Pure>=24 HGB` / `Blend` | `12.558` / `11.892` | `17.401` / `16.443` | `0.674` / `0.709` | `0.819` / `0.835` | **`+%32.2` / `+%35.8`** | `0.8189` / `0.8324` | `0.1220` *(Pure Clf)* |
| **`d+1`** | **`PrevRuns FullHist Blend (OPER)`** | **`11.262`** | **`15.941`** | **`0.727`** | **`0.850`** | **`+%39.2`** *(düne göre `+%48.4`)* | **`0.8260` / `0.8230`** *(Clf ham/kal.)* | **`0.1120` / `0.1143`** |
| **`d+2`** (`n=693`, `332` aşım) | Kıyas 1 / 2 / 3 (`son24s` / `dün` / `son7g`) | `23.133` / `24.555` / `22.898` | `32.711` / `34.436` / `32.217` | `-0.149`..`-0.115` | `0.386`..`0.316` | `—` | `0.6413` / `0.6344` / `0.6307` | `—` |
| `d+2` | `NoFutWeather Blend` / `Pure>=24 HGB` | `17.793` / `13.597` | `24.111` / `19.260` | `0.376` / `0.602` | `0.567` / `0.792` | **`+%23.1` / `+%41.2`** | `0.7195` / `0.8257` | `0.1258` *(Pure Clf)* |
| **`d+2`** | **`PrevRuns FullHist Blend (OPER)`** | **`12.633`** | **`18.138`** | **`0.647`** | **`0.816`** | **`+%45.4`** | **`0.8139` / `0.8102`** | **`0.1200` / `0.1237`** |
| **`d+3`** (`n=692`, `330` aşım) | Kıyas 1 / 2 / 3 (`son24s` / `dün` / `son7g`) | `25.634` / `26.120` / `23.727` | `35.619` / `36.646` / `33.203` | `-0.355`..`-0.178` | `0.278`..`0.295` | `—` | `0.6107` / `0.5991` / `0.6325` | `—` |
| `d+3` | `NoFutWeather Blend` / `Pure>=24 HGB` | `18.920` / `14.357` | `25.680` / `20.302` | `0.295` / `0.560` | `0.493` / `0.764` | **`+%26.2` / `+%44.0`** | `0.7297` / `0.8050` | `0.1348` *(Pure Clf)* |
| **`d+3`** | **`PrevRuns FullHist Blend (OPER)`** | **`12.757`** | **`18.527`** | **`0.633`** | **`0.802`** | **`+%50.2`** | **`0.8037` / `0.8066`** | **`0.1246` / `0.1295`** |

> **Şeffaflık Notu (`gece_yarisi` ile Fark ve Seçim Yanlılığı):**  
> - `23:00` (`gece_yarisi`) protokolünde o günün akşam inversiyon/ısınma saatleri (`17:00..23:00`) bilindiği için `Erzincan d+1` MAE `7.608 µg/m³` (Persistence `11.633 µg/m³`) idi; karar saati `16:00`'a çekildiğinde hem en güçlü basit kıyas (`son24s_1600`: `14.214 µg/m³`) hem de operasyonel model (`8.727 µg/m³`) fiziksel olarak beklenen biçimde ~`1.1 µg/m³` yükselmekte, buna karşılık kıyaslara göre bağıl hata düşüşü (`%38.6`) korunmaktadır.  
> - Model mimarisi (`PrevRuns FullHist Blend`) `gece_yarisi` deneylerindeki varyant karşılaştırmasından sabitlenerek `16:00` protokolüne hiperparametre değiştirmeden aktarılmıştır; aynı `2025–2026` penceresinde birden çok varyantın raporlandığı göz önünde bulundurulmalıdır.

---

## 3. Sürpriz Gün Analizi ve Eşit Alarm Bütçeli (`Top-K`) Kıyaslama (`d+1`)

**Tanım (Sürpriz Gün):** Karar günü saat `16:00`'daki son 24 saatlik PM10 ortalaması eşik veya altında (**`son24s_1600 <= 50.0 µg/m³`**) iken ertesi takvim günü (`d+1`) gerçekleşen günlük ortalama PM10'un eşiği aşması (**`gercek_pm10 > 50.0 µg/m³`**).  
**Eşit Alarm Bütçesi Kuralı:** Modelin ilgili istasyon ve yılda verdiği toplam alarm sayısı **`K`** (`P_kalibreli >= 0.50`) sabit alınarak, üç kıyas yönteminin (`son24s_1600`, `dün`, `son7g`) tüm geçerli günler içinde en yüksek `K` değerine sahip günlerinde kaç sürpriz günü yakaladığı ölçülmüştür. Tüm dilimlerde `K` sınırında eşitlik hassasiyeti yoktur (`boundary_tie_sensitive = false`).

### 3.1. İstasyon ve Yıl Bazında Sürpriz Gün Tablosu (Kalibreli Olasılık `P ≥ 0.50`)

| İstasyon (Rol) | Yıl | Geçerli Gün (`n`) | Toplam Aşım (`>50`) | Sürpriz Gün Sayısı | Model Toplam Alarm (`K`) | Genel `TP / FP / FN / TN` | Sürpriz Gün `TP` (Yakalanan) / `FN` (Kaçırılan) | `16:00`'da Temiz Günde Yanlış Alarm (`FP_clean16`) | Eşit Bütçe (`Top-K`) `son24s_1600` Yakalanan | Eşit Bütçe (`Top-K`) `dün` Yakalanan | Eşit Bütçe (`Top-K`) `son7g` Yakalanan |
|---|---|---:|---:|---:|---:|---|---|---|---|---|---|
| **`Erzincan` (`ana`)** | **`2025`** | `325` | `108` | **`39`** | **`99`** | `77 / 22 / 31 / 195` | **`16 / 39` (`%41.0`)** / `23` | `10` (`TN=165`) | **`0 / 39`** (`%0.0`) | **`3 / 39`** (`%7.7`) | **`7 / 39`** (`%17.9`) |
| **`Erzincan` (`ana`)** | **`2026`** | `328` | `59` | **`33`** | **`48`** | `36 / 12 / 23 / 257` | **`13 / 33` (`%39.4`)** / `20` | `5` (`TN=228`) | **`0 / 33`** (`%0.0`) | **`3 / 33`** (`%9.1`) | **`7 / 33`** (`%21.2`) |
| **`Erzincan` (`ana`)** | **`2025–2026`** | `653` | `167` | **`72`** | **`147`** *(ham: `152`)* | `113 / 34 / 54 / 452` | **`29 / 72` (`%40.3`)** / `43` *(ham: `29/72`)* | `15` (`TN=393`) | **`0 / 72`** (`%0.0`) | **`5 / 72`** (`%6.9`) | **`13 / 72`** (`%18.1`) |
| `Erzincan - Trafik` (`ikincil`) | `2025` | `351` | `213` | **`43`** | **`220`** | `193 / 27 / 20 / 111` | **`33 / 43` (`%76.7`)** / `10` | `9` (`TN=88`) | **`3 / 43`** (`%7.0`) | **`18 / 43`** (`%41.9`) | **`23 / 43`** (`%53.5`) |
| `Erzincan - Trafik` (`ikincil`) | `2026` | `343` | `120` | **`57`** | **`108`** | `79 / 29 / 41 / 194` | **`24 / 57` (`%42.1`)** / `33` | `11` (`TN=160`) | **`0 / 57`** (`%0.0`) | **`10 / 57`** (`%17.5`) | **`18 / 57`** (`%31.6`) |
| `Erzincan - Trafik` (`ikincil`) | `2025–2026` | `694` | `333` | **`100`** | **`328`** *(ham: `328`)* | `272 / 56 / 61 / 305` | **`57 / 100` (`%57.0`)** / `43` *(ham: `55/100`)* | `20` (`TN=248`) | **`0 / 100`** (`%0.0`) | **`25 / 100`** (`%25.0`) | **`42 / 100`** (`%42.0`) |

**Temel Bulgu:** Ana istasyon `Erzincan`'da 2025–2026 boyunca gerçekleşen 167 aşım gününün **72'si (`%43.1`)** karar saati `16:00`'da son 24 saat ortalaması `≤ 50 µg/m³` olan **sürpriz geçiş günleridir**. `son24s_1600` kıyası tanım gereği önce halihazırda `> 50 µg/m³` olan günleri sıraladığı için aynı alarm bütçesiyle (`K=99` ve `K=48`) **sıfır (`0/72`)** sürpriz gün yakalayabilirken; model gerçek NWP meteoroloji tahminleri ve öğleden sonra eğilimleriyle **`29/72` (`%40.3`)** sürpriz günü yakalamakta (`dün`: `5/72`, `son7g`: `13/72`), buna karşılık kalan `43/72` sürpriz günü (`%59.7`) kaçırmaktadır.

### 3.2. `olaylar.json` (İŞ 5) İçin Belirlenen Gerçek Vaka Adayları (`Erzincan`, `16:00_karar`, `d+1`)

1. **Çok Günlü Yüksek Kirlilik Epizodu:** `2024-12-02` – `2024-12-09` (`model/artifacts/replay_2024_12_1600.json`, yalnızca `target_date < 2024-11-30` verisiyle eğitilmiş nedensel `16:00` modeliyle üretildi).
2. **Yakalanan Sürpriz Gün (`yakalanan_surpriz_gun`):** Karar anı **`2026-01-04T16:00:00+03:00`** → Hedef gün **`2026-01-05`**.
   - `16:00`'da bilinen kıyaslar: `son24s_1600 = 42.96 µg/m³`, `dün = 39.79 µg/m³`, `son7g = 22.56 µg/m³` (üçü de eşik altında).
   - Model çıktısı: `tahmin_pm10 = 71.93 µg/m³`, CQR aralığı `[34.41, 85.17] µg/m³`, `P_ham = 0.9004`, `P_kalibreli = 0.8860` (`alarm_verildi = true`).
   - Gerçekleşen (`2026-01-05`): **`85.50 µg/m³`** (yakalandı).
3. **Kaçırılan Sürpriz Gün (`kacirilan_surpriz_gun`):** Karar anı **`2025-04-17T16:00:00+03:00`** → Hedef gün **`2025-04-18`**.
   - `16:00`'da bilinen kıyaslar: `son24s_1600 = 34.21 µg/m³`, `dün = 21.56 µg/m³`, `son7g = 19.06 µg/m³`.
   - Model çıktısı: `tahmin_pm10 = 42.34 µg/m³`, CQR aralığı `[25.98, 55.27] µg/m³`, `P_ham = 0.1581`, `P_kalibreli = 0.1384` (`alarm_verildi = false`).
   - Gerçekleşen (`2025-04-18`): **`93.19 µg/m³`** (ani bahar sıçraması; model alarm eşiğinin altında kalarak kaçırdı).

---

## 4. Nedensel Olasılık Kalibrasyonu (`BEFORE` vs `AFTER`)

**Yöntem (Sıfır Test Sızıntısı):** Her aylık test katmanı `m_start` için yalnızca geçmiş katman-dışı (out-of-fold) tahminler (`m_start - h - 365 gün <= target_date < m_start - h`, en az 17 saat nedensel boşluk) kullanılarak birim-merkezli Platt ölçeklemesi ($\min_{a,b} \sum \text{BCE}(y_i, \sigma(a\,\text{logit}(p_i)+b)) + \frac{\lambda}{2}[(a-1)^2 + b^2]$, $\lambda=10$) uygulanmıştır.

### 4.1. Özet Kalibrasyon Metrikleri (`2025–2026`)

| İstasyon | Ufuk | `n` | ECE (Önce / Ham) | ECE (Sonra / Kalibreli) | Brier (Önce / Ham) | Brier (Sonra / Kalibreli) | Alternatif: Genişleyen Platt (ECE / Brier) | Alternatif: İzotonik-365g (ECE / Brier) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **`Erzincan` (`ana`)** | **`d+1`** | `653` | `0.0219` | **`0.0164`** (`-%25.1`) | **`0.0972`** | `0.0979` (`+0.0007`) | `0.0164` / `0.0977` | `0.0370` / `0.1019` |
| `Erzincan` (`ana`) | `d+2` | `649` | `0.0227` | **`0.0207`** (`-%8.8`) | **`0.1035`** | `0.1044` (`+0.0009`) | `0.0158` / `0.1036` | `0.0213` / `0.1042` |
| `Erzincan` (`ana`) | `d+3` | `646` | `0.0239` | **`0.0174`** (`-%27.2`) | **`0.1020`** | `0.1030` (`+0.0010`) | `0.0163` / `0.1021` | `0.0220` / `0.1065` |
| **`Erzincan - Trafik` (`ikincil`)** | **`d+1`** | `694` | `0.0170` | **`0.0108`** (`-%36.5`) | **`0.1120`** | `0.1143` (`+0.0023`) | `0.0349` / `0.1151` | `0.0344` / `0.1175` |
| `Erzincan - Trafik` (`ikincil`) | `d+2` | `693` | **`0.0201`** | `0.0206` (`+0.0005`) | **`0.1200`** | `0.1237` (`+0.0037`) | `0.0593` / `0.1266` | `0.0301` / `0.1298` |
| `Erzincan - Trafik` (`ikincil`) | `d+3` | `692` | **`0.0337`** | `0.0357` (`+0.0020`) | **`0.1246`** | `0.1295` (`+0.0049`) | `0.0728` / `0.1337` | `0.0394` / `0.1362` |

### 4.2. Güvenilirlik Kutuları (`d+1` Birincil Ufuk — Önce vs Sonra Yan Yana)

#### `Erzincan` (Ana İstasyon, `d+1`, `n=653`)

| Olasılık Kutusu | Ham Gün Sayısı | Ham Ort. Tahmin | Ham Gözlenen Aşım Oranı | Ham Fark (`Tahmin - Gözlem`) | Kalibreli Gün Sayısı | Kalibreli Ort. Tahmin | Kalibreli Gözlenen Aşım Oranı | Kalibreli Fark (`Tahmin - Gözlem`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `[0.0, 0.2)` | `413` | `0.0463` | `0.0533` | `-0.0070` | `412` | `0.0499` | `0.0534` | **`-0.0034`** |
| `[0.2, 0.4)` | `75` | `0.2820` | `0.2933` | `-0.0114` | `76` | `0.2780` | `0.3026` | `-0.0247` |
| `[0.4, 0.6)` | `38` | `0.5157` | `0.6316` | `-0.1159` | `42` | `0.5077` | `0.5952` | **`-0.0875`** |
| `[0.6, 0.8)` | `49` | `0.6977` | `0.6327` | `+0.0650` | `53` | `0.7017` | `0.6415` | **`+0.0601`** |
| `[0.8, 1.0]` | `78` | `0.9099` | `0.8718` | `+0.0381` | `70` | `0.9077` | `0.9000` | **`+0.0077`** |

#### `Erzincan - Trafik` (İkincil İstasyon, `d+1`, `n=694`)

| Olasılık Kutusu | Ham Gün Sayısı | Ham Ort. Tahmin | Ham Gözlenen Aşım Oranı | Ham Fark (`Tahmin - Gözlem`) | Kalibreli Gün Sayısı | Kalibreli Ort. Tahmin | Kalibreli Gözlenen Aşım Oranı | Kalibreli Fark (`Tahmin - Gözlem`) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `[0.0, 0.2)` | `218` | `0.0801` | `0.0642` | `+0.0159` | `232` | `0.0741` | `0.0733` | **`+0.0008`** |
| `[0.2, 0.4)` | `108` | `0.2885` | `0.2593` | `+0.0292` | `93` | `0.2912` | `0.2581` | `+0.0331` |
| `[0.4, 0.6)` | `73` | `0.4954` | `0.4521` | `+0.0434` | `75` | `0.4922` | `0.4933` | **`-0.0012`** |
| `[0.6, 0.8)` | `78` | `0.6981` | `0.6795` | `+0.0186` | `78` | `0.7025` | `0.6538` | `+0.0487` |
| `[0.8, 1.0]` | `217` | `0.9421` | `0.9447` | `-0.0026` | `216` | `0.9461` | `0.9444` | **`+0.0017`** |

**Dürüst Değerlendirme:** Ham sınıflandırıcı topluluğu (`0.55 * HGB + 0.45 * Lojistik Regresyon`) zaten düşük ECE (`%1.70–%2.19`) üretmektedir. Yürüyen-pencereli birim-merkezli 365 günlük Platt kalibrasyonu `d+1` ECE'yi her iki istasyonda da daha da düşürmekte (`Erzincan`: `%2.19 → %1.64`, `Trafik`: `%1.70 → %1.08`), özellikle `[0.8, 1.0]` ve `[0.4, 0.6)` kutularındaki sapmayı daraltmaktadır. Buna karşılık sonlu örneklem tahmini ve `Erzincan - Trafik` istasyonundaki `2025 → 2026` baz oran düşüşü (`%61.0 → %34.7`) nedeniyle Brier skorunda `+0.0007` (`Erzincan d+1`) ile `+0.0023` (`Trafik d+1`) arasında küçük bir artış görülmektedir; düzenlileştirilmemiş genişleyen Platt ve izotonik regresyon ise `Trafik` istasyonundaki rejim kaymasında belirgin biçimde bozulmaktadır (`ECE %3.44–%7.28`). `geritest.json` ve `ozet.json` şemasında hem `ham` hem `kalibreli` olasılık ve Brier değerleri birlikte saklanmaktadır.

---

## 5. Tahmin Aralığı Gerçek Kapsaması — Nedensel CQR (`BEFORE` vs `AFTER`)

**Sorun:** Ham nicelik regresyonu (`P10–P90`) nominal `%80` (`0.80`) hedefinin altında kalarak `16:00` protokolünde **`%64.93 – %70.95`** ampirik kapsama üretmiştir.  
**Nedensel Çözüm (Walk-Forward CQR):** Her aylık test katmanı `m_start` öncesinde yalnızca `m_start - h - 365 gün <= target_date < m_start - h` aralığındaki geçmiş katman-dışı (OOF) artıklar $E_i = \max(\hat{q}_{0.10,i} - y_i,\; y_i - \hat{q}_{0.90,i})$ üzerinden sonlu-örneklem Romano vd. (2019) konformal niceliği $\hat{Q}_{\lceil(n_{\text{cal}}+1)\cdot 0.80\rceil / n_{\text{cal}}}(E)$ hesaplanmış ve test aralığı $[\max(0, \hat{q}_{0.10} - \hat{Q}),\; \hat{q}_{0.90} + \hat{Q}]$ olarak düzeltilmiştir (**sıfır test sızıntısı**).

| İstasyon (Rol) | Ufuk | `n` | Hedef Kapsama (`kapsama_hedef`) | Ham `P10–P90` Kapsama (`kapsama_gercek_ham`) | CQR Sonrası Gerçek Kapsama (`kapsama_gercek`) | Ham Ort. Genişlik (`µg/m³`) | CQR Ort. Genişlik (`µg/m³`) | `2025` Kapsama (Ham → CQR) | `2026` Kapsama (Ham → CQR) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **`Erzincan` (`ana`)** | **`d+1`** | `653` | `0.8000` | `0.6493` (`%64.9`) | **`0.8025` (`%80.2`)** | `24.92` | `31.50` | `%64.9 → %82.5` | `%64.9 → %78.0` |
| `Erzincan` (`ana`) | `d+2` | `649` | `0.8000` | `0.6595` (`%65.9`) | **`0.8120` (`%81.2`)** | `26.40` | `34.08` | `%68.3 → %81.4` | `%63.6 → %81.0` |
| `Erzincan` (`ana`) | `d+3` | `646` | `0.8000` | `0.6842` (`%68.4`) | **`0.8127` (`%81.3`)** | `27.91` | `35.76` | `%67.9 → %82.9` | `%68.9 → %79.7` |
| **`Erzincan - Trafik` (`ikincil`)** | **`d+1`** | `694` | `0.8000` | `0.7003` (`%70.0`) | **`0.8300` (`%83.0`)** | `35.69` | `46.90` | `%69.8 → %85.2` | `%70.3 → %80.8` |
| `Erzincan - Trafik` (`ikincil`) | `d+2` | `693` | `0.8000` | `0.7042` (`%70.4`) | **`0.8499` (`%85.0`)** | `39.03` | `52.36` | `%70.9 → %85.7` | `%70.0 → %84.3` |
| `Erzincan - Trafik` (`ikincil`) | `d+3` | `692` | `0.8000` | `0.7095` (`%71.0`) | **`0.8483` (`%84.8`)** | `40.58` | `54.58` | `%70.2 → %86.2` | `%71.7 → %83.4` |

**Sonuç:** Ana istasyon `Erzincan`'da nedensel CQR düzeltmesi `%64.9–%68.4` olan eksik kapsamayı doğrudan **`%80.25` (`d+1`), `%81.20` (`d+2`) ve `%81.27` (`d+3`)** düzeyine taşımıştır. `web/data/` ihracatı için hem `kapsama_hedef` (`0.80`) hem de ölçülen `kapsama_gercek` ve ham/CQR alt-üst sınırları üretim paketlerine ve geri test tablolarına kaydedilmiştir.

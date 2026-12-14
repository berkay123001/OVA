# Erzincan PM10 Erken Uyarı Sistemi — Veri Şeması (`web/data/SEMA.md`)

**Şema sürümü:** `1.0.0`  
**Kapsam:** Arayüzün (`web/`) okuyacağı 6 adet statik JSON veri sözleşmesi.  
**Güncelleme akışı:** Şema ve dosya adları sabittir. Örnek dosyalarda üst düzeyde `"ornek_veri": true` yer alır; gerçek 2023–2026 geçmiş verisi ve 2025–2026 geri test/üretim çıktıları üretildiğinde aynı şema ve dosya adlarıyla `"ornek_veri": false` olarak güncellenir.

---

## 1. Genel Sözleşme Kuralları

| Kural | Standart |
|---|---|
| Zaman dilimi | Tüm zaman damgaları `Europe/Istanbul` (UTC+3), ISO-8601 `+03:00` biçiminde: `YYYY-MM-DDTHH:MM:SS+03:00` |
| Tarih biçimi | ISO-8601 yerel takvim günü: `YYYY-MM-DD` |
| Eksik değer (`null`) | Eksik ölçüm, yetersiz saat (`gecerli_saat < 18`) veya istasyonda bulunmayan sensör her zaman JSON `null` olarak yazılır. `NaN`, `Infinity`, `-999`, `""` veya eksik yerine `0` **kullanılmaz**. |
| Günlük geçerlilik kuralı | Bir takvim gününün PM10 ortalaması yalnızca o günde **en az 18/24 geçerli saat** ölçümü varsa hesaplanır; hedef değer doldurma (imputation) yapılmaz. |
| Yönetmelik eşiği | Günlük ortalama PM10 eşik değeri **`50.0 µg/m³`** (yönetmelikteki yıllık izin verilen aşım sınırı 35 gün). |
| Karar protokolü | Birincil operasyonel protokol **`16:00_karar`** (karar günü saat `16:00` TRT itibarıyla yalnızca o ana kadar erişilebilen verilerle ertesi günlerin tahmini). Karşılaştırma amacıyla gece yarısı (`gece_yarisi`) referans sonuçları ayrı etiketle saklanır. |
| Kapsam ve kısıtlar | Veriler yalnızca iki sabit ÇŞİDB istasyonunun noktasal ölçümlerini temsil eder; istasyon dışı alansal kestirim veya kirlilik kaynağı çıkarımı yapılmaz. `boundary_layer_height` alanı doğrudan ölçüm değil, Open-Meteo hava modeli çıktısıdır. |

### Ortak Üst Düzey Zarf Alanları (Tüm 6 Dosyada)

| Alan | Tip | Birim | Null? | Açıklama |
|---|---|---|---|---|
| `sema_surumu` | `string` | — | Hayır | Şema sürüm numarası (`"1.0.0"`). |
| `ornek_veri` | `boolean` | — | Hayır | Örnek şema verisi için `true`, gerçek veri hattı çıktısı için `false`. |
| `zaman_dilimi` | `string` | — | Hayır | Her zaman `"Europe/Istanbul"`. |
| `uretilme_zamani` | `string` | ISO-8601 | Hayır | Dosyanın üretildiği zaman damgası (`+03:00`). |

---

## 2. İstasyon Üstverisi ve Sensör Envanteri

Tüm dosyalarda iki sabit istasyon aşağıdaki sabit kimlik, koordinat ve rol bilgileriyle yer alır:

| `istasyon_adi` | `rol` | `istasyon_id` (ÇŞİDB SIM) | `istasyon_kodu` | `enlem` (K) | `boylam` (D) | Aktif Gaz/Partikül Sensörleri | Her Zaman `null` Olanlar |
|---|---|---|---|---:|---:|---|---|
| `Erzincan` | `ana` | `e21efb2b-6f82-4f00-8d1e-ea94cacdcfff` | `TR240141` | `39.7433` | `39.4953` | `PM10`, `NO2`, `SO2`, `O3` | `PM25`, `CO` |
| `Erzincan - Trafik` | `ikincil` | `4a5df435-f064-4031-b824-61c84f4aa309` | `TR240231` | `39.7465` | `39.4970` | `PM10`, `PM25`, `NO2`, `SO2`, `CO` | `O3` |

> **Önemli İstasyon Ayrımı ve Yerel İri Toz Uyarısı:**  
> - **`Erzincan` (`rol: "ana"`):** Şehir geneli değerlendirmesi ve ana uyarı kartları için birincil referans istasyonudur. Bu istasyonda `PM2.5` ve `CO` sensörü yoktur; ilgili alanlar daima `null` döner.  
> - **`Erzincan - Trafik` (`rol: "ikincil"`):** 2024 yılından itibaren bu noktada yerel bir iri toz artışı (`PM10 - PM2.5` farkında belirgin yükselme) gözlenmektedir; artışın kesin nedeni doğrulanmamıştır. Bu nedenle `Erzincan - Trafik` verileri arayüzde `uyari` metniyle birlikte ve `Erzincan` ana istasyonundan ayrı gösterilmelidir.

---

## 3. Dosya Şemaları

### 3.1. `web/data/guncel.json`

İki istasyonun son saatlik ölçümleri, koordinatları, rolleri ve karar saati (`16:00` TRT) bazlı son 24 saatlik hareketli PM10 ortalaması.

#### Alanlar

| Alan | Tip | Birim | Null? | Açıklama |
|---|---|---|---|---|
| `veri_durumu` | `string` | — | Hayır | `"canli"` (anlık API güncellemesi başarılı) veya `"onbellek"` (son geçerli önbellek). |
| `kaynak` | `string` | — | Hayır | Veri kaynağı (`"sim.csb.gov.tr"`). |
| `esik_pm10_ugm3` | `number` | `µg/m³` | Hayır | Günlük PM10 eşiği (`50.0`). |
| `istasyonlar[]` | `array<object>` | — | Hayır | İki istasyon kaydı (`Erzincan`, `Erzincan - Trafik`). |
| `istasyonlar[].istasyon_id` | `string` | — | Hayır | ÇŞİDB SIM istasyon UUID'si. |
| `istasyonlar[].istasyon_kodu` | `string` | — | Hayır | Ulusal istasyon kodu (`TR240141`, `TR240231`). |
| `istasyonlar[].istasyon_adi` | `string` | — | Hayır | Resmi istasyon adı. |
| `istasyonlar[].rol` | `string` | — | Hayır | `"ana"` veya `"ikincil"`. |
| `istasyonlar[].enlem` | `number` | `°K` | Hayır | WGS84 enlem (`39.7433` / `39.7465`). |
| `istasyonlar[].boylam` | `number` | `°D` | Hayır | WGS84 boylam (`39.4953` / `39.4970`). |
| `istasyonlar[].pm25_sensoru` | `boolean` | — | Hayır | İstasyonda PM2.5 sensörü bulunup bulunmadığı. |
| `istasyonlar[].uyari` | `string \| null` | — | Evet | Arayüzde gösterilecek istasyon notu/uyarısı. |
| `istasyonlar[].olcum_zamani` | `string` | ISO-8601 | Hayır | Son geçerli saatlik ölçüm zamanı (`+03:00`). |
| `istasyonlar[].olcumler.PM10` | `number \| null` | `µg/m³` | Evet | Son saatlik PM10 ölçümü. |
| `istasyonlar[].olcumler.PM25` | `number \| null` | `µg/m³` | Evet | Son saatlik PM2.5 ölçümü (`Erzincan` için her zaman `null`). |
| `istasyonlar[].olcumler.NO2` | `number \| null` | `µg/m³` | Evet | Son saatlik NO2 ölçümü. |
| `istasyonlar[].olcumler.SO2` | `number \| null` | `µg/m³` | Evet | Son saatlik SO2 ölçümü. |
| `istasyonlar[].olcumler.CO` | `number \| null` | `µg/m³` | Evet | Son saatlik CO ölçümü (`Erzincan` için her zaman `null`). |
| `istasyonlar[].olcumler.O3` | `number \| null` | `µg/m³` | Evet | Son saatlik O3 ölçümü (`Erzincan - Trafik` için her zaman `null`). |
| `istasyonlar[].son_24s_1600.karar_zamani` | `string` | ISO-8601 | Hayır | 16:00 TRT karar anı (`+03:00`). |
| `istasyonlar[].son_24s_1600.pencere_baslangic` | `string` | ISO-8601 | Hayır | 24 saatlik pencere başlangıcı (`d-1 17:00+03:00`). |
| `istasyonlar[].son_24s_1600.pencere_bitis` | `string` | ISO-8601 | Hayır | 24 saatlik pencere bitişi (`d 16:00+03:00`). |
| `istasyonlar[].son_24s_1600.pm10_ortalama` | `number \| null` | `µg/m³` | Evet | Penceredeki 24 saatlik PM10 ortalaması (`gecerli_saat < 18` ise `null`). |
| `istasyonlar[].son_24s_1600.gecerli_saat` | `integer` | `saat` | Hayır | Penceredeki geçerli saatlik PM10 sayısı (`0..24`). |
| `istasyonlar[].son_24s_1600.yeterli_veri` | `boolean` | — | Hayır | `gecerli_saat >= 18` koşulunun sağlanıp sağlanmadığı. |
| `istasyonlar[].son_24s_1600.asim_50` | `boolean \| null` | — | Evet | `pm10_ortalama > 50.0` durumu (`pm10_ortalama == null` ise `null`). |

#### Örnek Kayıt (`istasyonlar[0]`)

```json
{
  "istasyon_id": "e21efb2b-6f82-4f00-8d1e-ea94cacdcfff",
  "istasyon_kodu": "TR240141",
  "istasyon_adi": "Erzincan",
  "rol": "ana",
  "enlem": 39.7433,
  "boylam": 39.4953,
  "pm25_sensoru": false,
  "uyari": "Bu istasyonda PM2.5 ve CO sensörü bulunmamaktadır; ilgili ölçüm alanları null döner.",
  "olcum_zamani": "2026-12-14T16:00:00+03:00",
  "olcumler": {
    "PM10": 62.4,
    "PM25": null,
    "NO2": 41.8,
    "SO2": 9.2,
    "CO": null,
    "O3": 24.6
  },
  "son_24s_1600": {
    "karar_zamani": "2026-12-14T16:00:00+03:00",
    "pencere_baslangic": "2026-12-13T17:00:00+03:00",
    "pencere_bitis": "2026-12-14T16:00:00+03:00",
    "pm10_ortalama": 46.8,
    "gecerli_saat": 24,
    "yeterli_veri": true,
    "asim_50": false
  }
}
```

---

### 3.2. `web/data/tahmin.json`

Saat `16:00` TRT karar protokolüyle üretilen `d+1` (birincil), `d+2` ve `d+3` (ikincil) günlük ortalama PM10 tahminleri, konformal tahmin aralıkları ve kalibreli aşım olasılıkları.

#### Alanlar

| Alan | Tip | Birim | Null? | Açıklama |
|---|---|---|---|---|
| `karar_tarihi` | `string` | `YYYY-MM-DD` | Hayır | Tahminin yayımlandığı takvim günü (`d`). |
| `karar_saati` | `string` | `HH:MM` | Hayır | Sabit karar saati (`"16:00"` TRT). |
| `karar_zamani` | `string` | ISO-8601 | Hayır | Karar anı tam zaman damgası (`dT16:00:00+03:00`). |
| `protokol` | `string` | — | Hayır | `"16:00_karar"`. |
| `veri_durumu` | `string` | — | Hayır | `"canli"` (taze API verisiyle üretildi) veya `"onbellek"` (önbellekten sunuldu). |
| `model_adi` | `string` | — | Hayır | Üretim modelinin tanımlayıcısı. |
| `esik_pm10_ugm3` | `number` | `µg/m³` | Hayır | Aşım eşiği (`50.0`). |
| `alarm_esigi_olasilik` | `number` | `[0, 1]` | Hayır | Alarm tetikleme olasılık eşiği (`0.5`). |
| `istasyonlar[]` | `array<object>` | — | Hayır | İki istasyon için tahmin blokları. Her istasyon nesnesi Bölüm 2 ve `3.1`'deki ortak istasyon üstveri alanlarını (`istasyon_id`, `istasyon_kodu`, `istasyon_adi`, `rol`, `enlem`, `boylam`, `pm25_sensoru`, `uyari`) birebir içerir. |
| `istasyonlar[].referans_kiyas.son24s_1600_pm10` | `number \| null` | `µg/m³` | Evet | Karar anı (`16:00`) son 24 saat PM10 ortalaması. |
| `istasyonlar[].referans_kiyas.dun_pm10` | `number \| null` | `µg/m³` | Evet | Tamamlanmış dün (`d-1`) günlük PM10 ortalaması. |
| `istasyonlar[].referans_kiyas.son7g_pm10` | `number \| null` | `µg/m³` | Evet | Son 7 tamamlanmış gün (`d-7..d-1`) PM10 ortalaması. |
| `istasyonlar[].ufuklar[]` | `array<object>` | — | Hayır | `d+1`, `d+2`, `d+3` tahmin kayıtları. |
| `ufuklar[].ufuk` | `string` | — | Hayır | `"d+1"`, `"d+2"` veya `"d+3"`. |
| `ufuklar[].ufuk_gun` | `integer` | `gün` | Hayır | `1`, `2` veya `3`. |
| `ufuklar[].oncelik` | `string` | — | Hayır | `d+1` için `"birincil"`, `d+2` ve `d+3` için `"ikincil"`. |
| `ufuklar[].hedef_tarihi` | `string` | `YYYY-MM-DD` | Hayır | Tahmin edilen hedef takvim günü (`d + ufuk_gun`). |
| `ufuklar[].tahmin_pm10` | `number` | `µg/m³` | Hayır | Tahmin edilen günlük ortalama PM10. |
| `ufuklar[].alt_sinir` | `number` | `µg/m³` | Hayır | Tahmin aralığı alt sınırı (konformal ayarlı). |
| `ufuklar[].ust_sinir` | `number` | `µg/m³` | Hayır | Tahmin aralığı üst sınırı (konformal ayarlı). |
| `ufuklar[].kapsama_hedef` | `number` | `[0, 1]` | Hayır | Hedeflenen aralık kapsaması (örn. `0.80`). |
| `ufuklar[].kapsama_gercek` | `number` | `[0, 1]` | Hayır | Geri testte ölçülen gerçek deneysel aralık kapsaması. |
| `ufuklar[].asim_olasiligi` | `number` | `[0, 1]` | Hayır | Kalibre edilmiş `P(PM10 > 50)` olasılığı. |
| `ufuklar[].kalibrasyon_durumu` | `string` | — | Hayır | `"kalibreli"` veya `"ham"`. |
| `ufuklar[].alarm_verildi` | `boolean` | — | Hayır | `asim_olasiligi >= alarm_esigi_olasilik`. |
| `ufuklar[].risk_seviyesi` | `string` | — | Hayır | `< 0.30`: `"dusuk"`, `0.30..0.4999`: `"orta"`, `>= 0.50`: `"yuksek"`. |

#### Örnek Kayıt (`istasyonlar[0].ufuklar[0]`)

```json
{
  "ufuk": "d+1",
  "ufuk_gun": 1,
  "oncelik": "birincil",
  "hedef_tarihi": "2026-12-15",
  "tahmin_pm10": 64.2,
  "alt_sinir": 45.6,
  "ust_sinir": 87.9,
  "kapsama_hedef": 0.8,
  "kapsama_gercek": 0.8,
  "asim_olasiligi": 0.72,
  "kalibrasyon_durumu": "kalibreli",
  "alarm_verildi": true,
  "risk_seviyesi": "yuksek"
}
```

---

### 3.3. `web/data/geritest.json`

Her iki istasyon, 3 ufuk (`d+1`, `d+2`, `d+3`) ve iki protokol (`16:00_karar`, `gece_yarisi`) için gün gün genişleyen yürüyen-pencere (walk-forward) geri test satırları. `ozet.json`'daki tüm model, kıyas, sürpriz gün, kalibrasyon ve aralık kapsaması metrikleri bu dosyadan bağımsız olarak yeniden hesaplanabilir.

#### Alanlar

| Alan | Tip | Birim | Null? | Açıklama |
|---|---|---|---|---|
| `esik_pm10_ugm3` | `number` | `µg/m³` | Hayır | Aşım eşiği (`50.0`). |
| `alarm_esigi_olasilik` | `number` | `[0, 1]` | Hayır | Alarm olasılık eşiği (`0.5`). |
| `kapsama_hedef` | `number` | `[0, 1]` | Hayır | Hedef tahmin aralığı kapsaması (`0.80`). |
| `protokoller` | `array<string>` | — | Hayır | Dosyada bulunan protokoller (`["16:00_karar", "gece_yarisi"]`). |
| `test_araligi` | `object` | `YYYY-MM-DD` | Hayır | `{ "baslangic", "bitis" }` test penceresi. |
| `istasyonlar[]` | `array<object>` | — | Hayır | İstasyon üstverileri. |
| `satirlar[]` | `array<object>` | — | Hayır | Gün bazlı geri test kayıtları (yalnızca hedef günü `>=18/24` geçerli saatli günler). |
| `satirlar[].protokol` | `string` | — | Hayır | `"16:00_karar"` (birincil) veya `"gece_yarisi"` (referans). |
| `satirlar[].istasyon_id` | `string` | — | Hayır | İstasyon UUID'si. |
| `satirlar[].istasyon_adi` | `string` | — | Hayır | `"Erzincan"` veya `"Erzincan - Trafik"`. |
| `satirlar[].rol` | `string` | — | Hayır | `"ana"` veya `"ikincil"`. |
| `satirlar[].karar_tarihi` | `string` | `YYYY-MM-DD` | Hayır | Tahminin üretildiği gün (`d`). |
| `satirlar[].hedef_tarihi` | `string` | `YYYY-MM-DD` | Hayır | Tahmin edilen hedef takvim günü (`d + ufuk_gun`). |
| `satirlar[].ufuk_gun` | `integer` | `gün` | Hayır | Tahmin ufku (`1`, `2`, `3`). |
| `satirlar[].gercek_pm10` | `number` | `µg/m³` | Hayır | Hedef günde gerçekleşen günlük ortalama PM10. |
| `satirlar[].tahmin_pm10` | `number` | `µg/m³` | Hayır | Ana model günlük ortalama PM10 tahmini. |
| `satirlar[].tahmin_hava_yok` | `number \| null` | `µg/m³` | Evet | Gelecek hava tahmini kullanmayan alt sınır modeli tahmini. |
| `satirlar[].alt_sinir` | `number` | `µg/m³` | Hayır | Konformal ayarlı (CQR sonrası) alt sınır. |
| `satirlar[].ust_sinir` | `number` | `µg/m³` | Hayır | Konformal ayarlı (CQR sonrası) üst sınır. |
| `satirlar[].alt_sinir_ham` | `number \| null` | `µg/m³` | Evet | Konformal ayar öncesi ham alt sınır (`P10`). |
| `satirlar[].ust_sinir_ham` | `number \| null` | `µg/m³` | Evet | Konformal ayar öncesi ham üst sınır (`P90`). |
| `satirlar[].asim_olasiligi` | `number` | `[0, 1]` | Hayır | Kalibrasyon sonrası `P(PM10 > 50)`. |
| `satirlar[].asim_olasiligi_ham` | `number \| null` | `[0, 1]` | Evet | Kalibrasyon öncesi ham `P(PM10 > 50)`. |
| `satirlar[].alarm_verildi` | `boolean` | — | Hayır | `asim_olasiligi >= 0.5`. |
| `satirlar[].kiyas_son24s_1600` | `number \| null` | `µg/m³` | Evet | `16:00`'daki son 24 saat ortalaması (`gece_yarisi` protokolünde veya `<18` saatte `null`). |
| `satirlar[].kiyas_dun` | `number \| null` | `µg/m³` | Evet | Tamamlanmış dünün (`d-1`) günlük ortalaması (`gece_yarisi` protokolünde `d` günü). |
| `satirlar[].kiyas_son7g` | `number \| null` | `µg/m³` | Evet | Son 7 tamamlanmış günün ortalaması. |
| `satirlar[].surpriz_gun` | `boolean \| null` | — | Evet | `kiyas_son24s_1600 <= 50.0` ve `gercek_pm10 > 50.0` ise `true`; `kiyas_son24s_1600 == null` ise `null`. |

#### Örnek Kayıt (`satirlar[1]`)

```json
{
  "protokol": "16:00_karar",
  "istasyon_id": "e21efb2b-6f82-4f00-8d1e-ea94cacdcfff",
  "istasyon_adi": "Erzincan",
  "rol": "ana",
  "karar_tarihi": "2025-11-11",
  "hedef_tarihi": "2025-11-12",
  "ufuk_gun": 1,
  "gercek_pm10": 68.0,
  "tahmin_pm10": 62.0,
  "tahmin_hava_yok": 44.0,
  "alt_sinir": 45.0,
  "ust_sinir": 82.0,
  "alt_sinir_ham": 48.0,
  "ust_sinir_ham": 74.0,
  "asim_olasiligi": 0.74,
  "asim_olasiligi_ham": 0.86,
  "alarm_verildi": true,
  "kiyas_son24s_1600": 42.0,
  "kiyas_dun": 33.0,
  "kiyas_son7g": 32.14,
  "surpriz_gun": true
}
```

---

### 3.4. `web/data/gecmis.json`

2023'ten bugüne her iki istasyonun günlük ölçüm serisi, geçerli saat sayısı, 50 µg/m³ aşım durumu ve iri parçacık (`PM10 - PM2.5`) farkı.

#### Alanlar

| Alan | Tip | Birim | Null? | Açıklama |
|---|---|---|---|---|
| `kaynak` | `string` | — | Hayır | `"sim.csb.gov.tr"`. |
| `esik_pm10_ugm3` | `number` | `µg/m³` | Hayır | `50.0`. |
| `min_gecerli_saat` | `integer` | `saat` | Hayır | Günlük ortalama için asgari saat sayısı (`18`). |
| `tarih_araligi` | `object` | `YYYY-MM-DD` | Hayır | `{ "baslangic", "bitis" }`. |
| `istasyonlar[]` | `array<object>` | — | Hayır | İstasyon üstverileri. |
| `gunler[]` | `array<object>` | — | Hayır | Günlük kayıtlar (`istasyon_adi`, `tarih` sıralı). |
| `gunler[].istasyon_id` | `string` | — | Hayır | İstasyon UUID'si. |
| `gunler[].istasyon_adi` | `string` | — | Hayır | `"Erzincan"` veya `"Erzincan - Trafik"`. |
| `gunler[].rol` | `string` | — | Hayır | `"ana"` veya `"ikincil"`. |
| `gunler[].tarih` | `string` | `YYYY-MM-DD` | Hayır | Takvim günü. |
| `gunler[].pm10` | `number \| null` | `µg/m³` | Evet | Günlük ortalama PM10 (`gecerli_saat < 18` ise `null`). |
| `gunler[].pm25` | `number \| null` | `µg/m³` | Evet | Günlük ortalama PM2.5 (`Erzincan` için daima `null`). |
| `gunler[].no2` | `number \| null` | `µg/m³` | Evet | Günlük ortalama NO2. |
| `gunler[].so2` | `number \| null` | `µg/m³` | Evet | Günlük ortalama SO2. |
| `gunler[].gecerli_saat` | `integer` | `saat` | Hayır | O günkü geçerli saatlik PM10 ölçüm sayısı (`0..24`). |
| `gunler[].asim_50` | `boolean \| null` | — | Evet | `pm10 > 50.0` durumu (`pm10 == null` ise `null`). |
| `gunler[].iri_parcacik_pm10_eksi_pm25` | `number \| null` | `µg/m³` | Evet | `pm10 - pm25` farkı (`pm10` veya `pm25` eksikse `null`; `Erzincan` için daima `null`). |

#### Örnek Kayıt (`gunler[8]`)

```json
{
  "istasyon_id": "4a5df435-f064-4031-b824-61c84f4aa309",
  "istasyon_adi": "Erzincan - Trafik",
  "rol": "ikincil",
  "tarih": "2023-01-15",
  "pm10": 54.4,
  "pm25": 41.5,
  "no2": 69.3,
  "so2": 12.1,
  "gecerli_saat": 24,
  "asim_50": true,
  "iri_parcacik_pm10_eksi_pm25": 12.9
}
```

---

### 3.5. `web/data/olaylar.json`

3B sahne zaman çizelgesi (replay) için 3 sabit vaka (`2024_12_02_09_episodu`, `yakalanan_surpriz_gun`, `kacirilan_surpriz_gun`). Her olay hem saatlik istasyon + meteoroloji serisini hem de modelin karar günü saat `16:00`'da tam olarak ne görüp ne tahmin ettiğini gösteren `karar_ani_1600` bloğunu taşır.

#### Alanlar

| Alan | Tip | Birim | Null? | Açıklama |
|---|---|---|---|---|
| `protokol` | `string` | — | Hayır | `"16:00_karar"`. |
| `esik_pm10_ugm3` | `number` | `µg/m³` | Hayır | `50.0`. |
| `meteoroloji_notu` | `string` | — | Hayır | `boundary_layer_height` alanının hava modeli çıktısı olduğuna dair şeffaflık notu. |
| `istasyonlar[]` | `array<object>` | — | Hayır | İstasyon üstverileri. |
| `olaylar[]` | `array<object>` | — | Hayır | 3 vaka kaydı. |
| `olaylar[].olay_id` | `string` | — | Hayır | `"2024_12_02_09_episodu"`, `"yakalanan_surpriz_gun"` veya `"kacirilan_surpriz_gun"`. |
| `olaylar[].olay_turu` | `string` | — | Hayır | `"yuksek_kirlilik_episodu"`, `"yakalanan_surpriz_gun"` veya `"kacirilan_surpriz_gun"`. |
| `olaylar[].baslik` | `string` | — | Hayır | Kart başlığı. |
| `olaylar[].ozet` | `string` | — | Hayır | Kısa olay özeti. |
| `olaylar[].odak_istasyon` | `string` | — | Hayır | Olayın odak istasyonu (`"Erzincan"` veya `"Erzincan - Trafik"`). |
| `olaylar[].baslangic_tarihi` | `string` | `YYYY-MM-DD` | Hayır | Olayın başlangıç günü. |
| `olaylar[].bitis_tarihi` | `string` | `YYYY-MM-DD` | Hayır | Olayın bitiş günü. |
| `olaylar[].karar_ani_1600[]` | `array<object>` | — | Hayır | İlgili günlerin `16:00` TRT karar anı girdileri, model çıktısı ve gerçekleşme sonucu. |
| `karar_ani_1600[].karar_tarihi` | `string` | `YYYY-MM-DD` | Hayır | Karar günü (`d`). |
| `karar_ani_1600[].karar_zamani` | `string` | ISO-8601 | Hayır | `dT16:00:00+03:00`. |
| `karar_ani_1600[].hedef_tarihi` | `string` | `YYYY-MM-DD` | Hayır | Hedef gün (`d+1`). |
| `karar_ani_1600[].istasyon_adi` | `string` | — | Hayır | Tahmin yapılan istasyon. |
| `karar_ani_1600[].modelin_gordugu` | `object` | — | Hayır | `16:00` anındaki istasyon özetleri (`son24s_1600_pm10`, `dun_pm10`, `son7g_pm10`, `saat_1600_pm10`, `karar_ani_blh_m`) ve yalnızca `16:00`'da erişilebilir ertesi gün hava tahmini (`ertesi_gun_hava_tahmini`: `temperature_2m_ort`, `wind_speed_10m_ort`, `surface_pressure_ort`, `precipitation_toplam`, `tahmin_kaynagi`; gelecek BLH içermez). |
| `karar_ani_1600[].model_cikti` | `object` | — | Hayır | `tahmin_pm10`, `alt_sinir`, `ust_sinir`, `asim_olasiligi`, `alarm_verildi`. |
| `karar_ani_1600[].gerceklesen` | `object` | — | Hayır | `hedef_gun_pm10`, `asim_50`, `surpriz_gun`, `yakalandi`. |
| `olaylar[].saatlik_seri[]` | `array<object>` | — | Hayır | Saatlik istasyon ve meteoroloji dizisi. |
| `saatlik_seri[].zaman` | `string` | ISO-8601 | Hayır | Saatlik zaman damgası (`+03:00`). |
| `saatlik_seri[].istasyonlar.<istasyon_adi>` | `object` | `µg/m³` | Hayır | `{ "PM10", "PM25", "NO2", "SO2" }` (eksik veya sensörsüz ise `null`). |
| `saatlik_seri[].meteoroloji.temperature_2m` | `number \| null` | `°C` | Evet | 2 m hava sıcaklığı. |
| `saatlik_seri[].meteoroloji.wind_speed_10m` | `number \| null` | `km/h` | Evet | 10 m rüzgar hızı. |
| `saatlik_seri[].meteoroloji.wind_direction_10m` | `number \| null` | `°` | Evet | 10 m rüzgar yönü (`0..360`). |
| `saatlik_seri[].meteoroloji.surface_pressure` | `number \| null` | `hPa` | Evet | Yüzey basıncı. |
| `saatlik_seri[].meteoroloji.precipitation` | `number \| null` | `mm` | Evet | Saatlik yağış miktarı. |
| `saatlik_seri[].meteoroloji.boundary_layer_height` | `number \| null` | `m` | Evet | Sınır tabakası yüksekliği (Open-Meteo hava modeli çıktısı). |

#### Örnek Kayıt (`olaylar[1].karar_ani_1600[0]` ve `saatlik_seri[0]`)

```json
{
  "karar_ani_1600_ornek": {
    "karar_tarihi": "2025-11-11",
    "karar_zamani": "2025-11-11T16:00:00+03:00",
    "hedef_tarihi": "2025-11-12",
    "istasyon_adi": "Erzincan",
    "modelin_gordugu": {
      "son24s_1600_pm10": 42.0,
      "dun_pm10": 33.0,
      "son7g_pm10": 32.14,
      "saat_1600_pm10": 46.5,
      "karar_ani_blh_m": 185.0,
      "ertesi_gun_hava_tahmini": {
        "temperature_2m_ort": 2.1,
        "wind_speed_10m_ort": 3.4,
        "surface_pressure_ort": 888.2,
        "precipitation_toplam": 0.0,
        "tahmin_kaynagi": "open_meteo_previous_runs_day1"
      }
    },
    "model_cikti": {
      "tahmin_pm10": 62.0,
      "alt_sinir": 45.0,
      "ust_sinir": 82.0,
      "asim_olasiligi": 0.74,
      "alarm_verildi": true
    },
    "gerceklesen": {
      "hedef_gun_pm10": 68.0,
      "asim_50": true,
      "surpriz_gun": true,
      "yakalandi": true
    }
  },
  "saatlik_seri_ornek": {
    "zaman": "2025-11-11T16:00:00+03:00",
    "istasyonlar": {
      "Erzincan": { "PM10": 46.5, "PM25": null, "NO2": 36.0, "SO2": 9.8 },
      "Erzincan - Trafik": { "PM10": 51.2, "PM25": 16.4, "NO2": 65.5, "SO2": 7.1 }
    },
    "meteoroloji": {
      "temperature_2m": 5.2,
      "wind_speed_10m": 3.9,
      "wind_direction_10m": 92.0,
      "surface_pressure": 887.8,
      "precipitation": 0.0,
      "boundary_layer_height": 185.0
    }
  }
}
```

---

### 3.6. `web/data/ozet.json`

Sunumda ve arayüz özet kartlarında gösterilecek **her sayının** tek kaynağı. `metrikler` ağacındaki her yaprak kayıt, bağımsız doğrulama için zorunlu 5 kaynak-izleme (provenance) alanına sahiptir ve istisnasız olarak `geritest.json` veya `gecmis.json` dosyalarından yeniden hesaplanabilir.

#### Alanlar

| Alan | Tip | Birim | Null? | Açıklama |
|---|---|---|---|---|
| `protokol_birincil` | `string` | — | Hayır | Birincil değerlendirme protokolü (`"16:00_karar"`). |
| `yonetmelik_referansi` | `object` | — | Hayır | Sabit mevzuat referansı (`gunluk_pm10_esik_ugm3: 50.0`, `yillik_en_cok_asim_gun: 35`, `kaynak`). |
| `istasyonlar[]` | `array<object>` | — | Hayır | İstasyon üstverileri. |
| `metrikler.<grup>.<metrik_adi>` | `object` (`MetrikKaydi`) | — | Hayır | Gruplar: `tarihsel_ozet`, `iri_toz_ozeti`, `geritest_1600_d1_erzincan`, `geritest_1600_d1_trafik`, `surpriz_gun_1600_d1_erzincan`, `surpriz_gun_1600_d1_trafik`, `geritest_gece_yarisi_d1_erzincan` (gerçek üretimde isteğe bağlı ek ufuk/yıl alt grupları aynı `MetrikKaydi` sözleşmesiyle eklenebilir). |
| `MetrikKaydi.deger` | `number \| null` | — | Evet | Hesaplanan sayısal metrik değeri. |
| `MetrikKaydi.birim` | `string` | — | Hayır | Ölçü birimi (`"µg/m³"`, `"%"`, `"oran"`, `"gün"`, `"adet"`, `"birimsiz"`). |
| `MetrikKaydi.kaynak_dosya` | `string` | — | Hayır | Metriğin yeniden hesaplandığı kaynak dosya (`"geritest.json"` veya `"gecmis.json"`). |
| `MetrikKaydi.hesap_yontemi` | `string` | — | Hayır | Filtre ve matematiksel formül tanımı (bağımsız denetim betiği tarafından birebir tekrarlanabilir). |
| `MetrikKaydi.not` | `string` | — | Hayır | Bağlam, kısıt veya örnek veri uyarısı. |

#### Örnek Kayıt (`metrikler.geritest_1600_d1_erzincan.model_mae`)

```json
{
  "deger": 6.6,
  "birim": "µg/m³",
  "kaynak_dosya": "geritest.json",
  "hesap_yontemi": "protokol='16:00_karar', istasyon_adi='Erzincan', ufuk_gun=1 satırlarında mean(|tahmin_pm10 - gercek_pm10|)",
  "not": "Şema doğrulaması için örnek veriden hesaplandı; gerçek 2023-2026 ve 2025-2026 geri test sayıları İŞ 5'te doldurulacaktır."
}
```

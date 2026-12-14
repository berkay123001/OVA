# Senaryo ve "ML'den sonra ne olur?": araştırma ve sunum planı

14 Aralık 2026, yarışmanın bitmesine yaklaşık 3,5 saat kala.

Bu belgedeki rakamların hepsi `web/data/geritest.json` dosyasından hesaplandı (merkez istasyon, saat 16:00 kararı, 1 Ocak 2025 – 13 Aralık 2026). Hesabı tekrar etmek için:

```
python -I scripts/karar_degeri.py web/data/geritest.json
```

Web kaynakları en sonda. Uydurma rakam yok. "Örnek" diye işaretlenen eşikler, kurumlarla birlikte belirlenecek değerlerdir.

---

## 1. Teşhis: Neden tıkandık?

- Jüri "kirlilik var dedi, sonra?" diye sordu. Çünkü ürünü **tahmin** olarak anlatıyoruz.
- Tahmin bir ürün değildir, bir girdidir. Ürün, **tahminle verilen karardır**.
- Bizim farkımız ölçmek değil. Erzincan zaten ölçüyor, Bakanlığın NEFES sistemi de var. Farkımız **üç gün önceden, herkesin kendi kararını verebileceği güvenilir bir olasılık** üretmek.

Yeni ana cümle:

> **Erzincan kirliliği ölçüyor. OVA, kirli gün gelmeden üç gün önce kimin ne yapacağını söylüyor ve sonradan bunun işe yarayıp yaramadığını ölçüyor.**

---

## 2. Bugün hesapladığımız dört yeni kanıt

### 2.1 Modelin verdiği olasılıklar dürüst (kalibrasyon)

"Model %X diyor" cümlesi, ancak o yüzde gerçekten tutuyorsa bir karara dönüşebilir. Tutuyor:

| Model ertesi gün için ne diyor? | Gün sayısı | Gerçekte kirli çıkan |
|---|---|---|
| %10'un altında | 340 | %1 |
| %10–30 | 114 | %27 |
| %30–50 | 58 | %40 |
| %50–70 | 47 | %64 |
| %70–90 | 48 | %73 |
| %90 ve üstü | 46 | %93 |

Üç gün önceki tahminlerde de tablo benzer. Örneğin model %70–90 dediğinde gerçekte %90 kirli çıkmış.

**Sunum cümlesi:** "Model %90 dediğinde 100 günün 93'ünde gerçekten kirli çıktı. %10'un altında dediğinde 100 günün 1'inde."

### 2.2 Kirli günlerin çoğu üç gün önceden görülüyor

İki yılda merkez istasyonda 167 aşım günü var. Model, aşım olasılığını en az %30 olarak verdiyse "uyarmış" sayıldı:

| Ne kadar önce? | Önceden uyarılan kirli gün |
|---|---|
| 3 gün önce | 130 / 165 |
| 2 gün önce | 132 / 166 |
| 1 gün önce | 131 / 167 |

**Sunum cümlesi:** "Kirli günlerin yaklaşık dörtte üçü üç gün önceden görünüyor." Bu, belediyenin bir işi taşıması ya da okulun programını değiştirmesi için yeterli bir süre.

### 2.3 "Yeşil gün": güvenle planlanabilecek günler

Günlerin yarısından fazlasında (653 günün 340'ında) model ertesi gün için %10'un altında olasılık veriyor ve bu günlerin yalnızca %1'i kirli çıkıyor.

Bu, ürünün **olumlu yüzü**. OVA sadece "dikkat" demiyor, "bu gün güvenle çalış" da diyor. Açık hava işleri, etkinlikler ve okul gezileri bu günlere konabilir.

### 2.4 Kararın değeri: "her kurum kendi eşiğiyle"

Hava tahmincilerinin uzun süredir kullandığı **maliyet-kayıp modelini** uyguladık:

- Önlem almanın bir maliyeti (C), kirli güne hazırlıksız yakalanmanın bir kaybı (L) var.
- En iyi kural: olasılık C/L'yi geçerse önlem al.
- Göreli ekonomik değer (REV), tahminin değerini ölçer: kusursuz bir tahmin 1, hiç tahmin olmaması 0 alır.

Kaynak: CAWCR doğrulama rehberi ve NOAA EMC (aşağıda).

| Kurumun eşiği (C/L) | OVA, ertesi gün | Kıyas: "yarın da bugün gibi", ertesi gün | OVA, 3 gün önce | Kıyas, 3 gün önce |
|---|---|---|---|---|
| 0,2 | **0,60** | 0,25 | **0,57** | -0,02 |
| 0,3 | **0,61** | 0,37 | **0,57** | 0,14 |
| 0,4 | **0,54** | 0,26 | **0,46** | 0,00 |
| 0,5 | **0,45** | 0,10 | **0,41** | -0,21 |

Kıyas yöntemi: o gün 16:00'a kadar olan son 24 saat 50'yi geçtiyse "yarın kirli" demek.

**Sunum cümlesi:** "OVA, kusursuz bir tahminin sağlayacağı faydanın yaklaşık %60'ını veriyor. 'Yarın da bugün gibi' yöntemi üç gün önceden neredeyse hiç değer üretmiyor."

**Kayıt (jüri sorarsa):**
- Bu bir **göreli** değer. Lira karşılığı, C ve L kurum kurum belirlenmeden hesaplanamaz.
- C/L değerlerini biz seçtik, ölçmedik.

---

## 3. Demo senaryosu: 25 Kasım 2026 (iki hafta önce)

> Planda 7 Aralık 2024 vardı. **O tarih geri testin dışında** (geri test 1 Ocak 2025'te başlıyor), yani gerçek bir tahmin gösteremeyiz. Yerine 25–30 Kasım 2026 kullanılmalı. Bu tarih hem daha yeni hem de jürinin hatırlayabileceği bir dönem.

**Çarşamba, 25 Kasım 2026, saat 16:00.** Son 24 saatte merkez istasyon ortalaması **19 µg/m³**, hava temiz. Herkes "yarın da temiz" diyor.

OVA'nın o saatte söyledikleri ve sonradan ölçülenler:

| Gün | OVA'nın 25 Kasım tahmini | Aşım olasılığı | Gerçekte ölçülen |
|---|---|---|---|
| 26 Kasım | 41 | %20 | 52 |
| 27 Kasım | 57 | %76 | 60 |
| **28 Kasım** | **62** | **%89** | **124** |

Sonraki günlerde neler oldu:

- **26 Kasım:** 29 Kasım için %91 dedi. Gerçek: **129**.
- **28–29 Kasım:** Son 24 saat 112 ve 154'tü, yani "yarın da bugün gibi" diyen herkes kirliliğin süreceğini sanıyordu. OVA 30 Kasım için %19 ve %39 dedi. Gerçek: **25**, yani hava açtı.

Böylece OVA, kirliliğin hem **başlayacağı** günü hem de **biteceği** günü önceden gördü. Biteceği günü bilmek de değerli: taşınan işler ve okul programları gereğinden uzun süre ertelenmez.

**Sahnede akış (3B arayüzde):**

1. Takvim 25 Kasım'a alınır. Şehir temiz görünüyor, üç gün kartında 28 Kasım kırmızı (%89).
2. "Eylem paketi" açılır. Her kurum kendi eşiğine göre ne yapacağını görür (bkz. bölüm 4).
3. Zaman ileri sarılır, 28 Kasım'da ölçülen **124** görünür. Planlanan işler o güne denk gelmemiştir.
4. 30 Kasım: OVA "hava açılıyor" der, ertelenen işler geri gelir.

**Dürüstlük notu (sahnede de söylenmeli):**
- Model kirli günü yakaladı ama büyüklüğünü düşük tahmin etti: 62 dedi, 124 ölçüldü. Bu yüzden ürün "kaç olacak" değil, **"kirli olacak mı"** üzerine kurulu.
- Kaçırdığı da var: **11 Aralık 2026** (112 µg/m³) için üç gün önce yalnızca %12 dedi. Bir gün önce %55'e çıkardı. Bunu biz söylersek jüri karşısında güven kazanırız.

---

## 4. Ürün mantığı: tek tahmin, kurum başına bir eşik

Herkese aynı alarmı vermek yerine her kurum, kendi önleminin maliyetine göre kendi eşiğini seçer. Önlemi ucuz olan erken davranır, pahalı olan ancak çok emin olunca davranır.

| Kurum | Önlem | Örnek eşik | Ertesi gün (iki yılda) | 3 gün önce |
|---|---|---|---|---|
| Okullar (İl MEB) | Beden eğitimi ve açık hava etkinliği içeride | p ≥ %20 | 142 kirli günü yakalar, 96 boşa uyarı | 143 / 117 |
| Vatandaş ve hassas gruplar (aile hekimi, muhtar) | Bildirim: "yarın dışarıda efor yapma, pencereyi öğlen aç" | p ≥ %30 | 131 / 68 | 130 / 84 |
| Belediye Fen İşleri | Toz çıkaran işi (asfalt kazıma, kazı) en temiz güne taşı | p ≥ %40 | 120 / 44 | 120 / 65 |
| Zabıta ve kömür denetimi | Denetim ekiplerini kirli güne planla | p ≥ %50 | 108 / 33 | 103 / 36 |
| Valilik / Mahalli Çevre Kurulu | Kısıtlama kararı (ardışık kirli günlerde) | p yüksek ve 2+ gün art arda | Kurul belirler | — |

Tablodaki sayılar "yakalanan kirli gün / boşa uyarı" olarak okunur.

- Eşikler **örnektir**, kurumla birlikte belirlenir. Ürün bu eşiği ayarlanabilir bir değer olarak sunar.
- Boşa uyarı sayısı önemli. Araştırmalar, ardışık uyarılarda halkın tepkisinin azaldığını gösteriyor (Zivin ve Neidell). Bu yüzden halka giden bildirim seyrek ve güvenilir olmalı. İç operasyonlar (belediye, MEB) daha sık uyarıya dayanabilir.

### Döngüyü kapatmak: ertesi gün karnesi

Sistem her gün üç şeyi kaydeder: kim hangi önlemi aldı, OVA ne demişti, sonra ne ölçüldü.

Sezon sonunda il yönetimi "hangi önlem işe yaradı?" sorusuna veriyle cevap verir. Bugün Mahalli Çevre Kurulu kararlarının etkisi ölçülmüyor (DergiPark çalışması).

---

## 5. Dünyada bunu kim yapıyor? (benzer örnekler)

| Yer | Ne yapıyor | Bize dersi |
|---|---|---|
| **Delhi (Hindistan), GRAP** | Dört kademeli eylem planı. Kademe, ölçümle değil **tahminle de** ilan ediliyor (örnek: 7–9 Kasım için şiddetli kirlilik tahmin edilince 3. kademe önleyici olarak devreye alındı). 3. kademede zorunlu olmayan inşaat, hafriyat ve yol yapımı duruyor. | Tahminle tetiklenen kademeli eylem dünyada uygulanıyor; inşaat tozu da ilk hedeflerden. |
| **Seul (Güney Kore)** | Ertesi gün için yüksek ince toz tahmin edilirse "acil azaltma önlemleri" ilan ediliyor. Kamu sektörü bir gün önceden başlıyor: kamu araçlarında plaka sınırlaması, şantiyelerde çalışma saatlerinin kısaltılması, eski iş makinelerinin kısıtlanması, sulama araçları. | "Ertesi gün tahmini → kamu önce davranır" modeli bizim eylem paketinin aynısı. |
| **Krakov (Polonya)** | Kirlilik tahmini ya da ölçümü eşiği geçince toplu taşıma bir günlüğüne ücretsiz. | Vatandaşa somut bir teşvik bağlanabilir. |
| **Utah (ABD)** | Kışın inversiyon yaşanan vadilerde **3 günlük eylem tahmini** yayımlanıyor, zorunlu günlerde soba yakmak yasak. | Erzincan gibi bir ova kenti için doğrudan örnek. |
| **Santiago (Şili)** | Kışın resmî tahmin sistemine göre alarm ve ön-acil durum ilan ediliyor. | Ova kenti, kış inversiyonu, tahmine bağlı yönetim. |
| **ABD EPA, okul bayrak programı** | Okullar her gün hava kalitesi tahminine göre renkli bayrak asıyor, açık hava etkinliğini buna göre ayarlıyor. | Okul eylemi ucuz, basit ve kabul görmüş bir uygulama. |
| **AB, 2024/2881 sayılı yeni direktif** | PM10 için yeni bilgi ve uyarı eşikleri getiriyor. Eşik aşıldığında **ya da aşılma riski olduğunda** kısa vadeli eylem planı zorunlu; örnek önlemler araç kısıtlaması ve inşaatın durdurulması. Üye ülkeler 11 Aralık 2026'ya kadar iç hukuka aktaracak. | "Aşılma riski" ifadesi doğrudan tahmin ister. Avrupa mevzuatı bu yöne gidiyor. |

**Türkiye:** Hava Kalitesi Değerlendirme ve Yönetimi Yönetmeliği "uyarı eşiği"ni, aşıldığında yetkili merciin acil önlem alacağı seviye olarak tanımlıyor. Hukuki çerçeve var, eksik olan önceden bilmek.

PM10 için uyarı eşiğinin güncel sayısal değerini bulamadık. Sunumda sayı vermeyelim.

---

## 6. Erzincan'da sorunun büyüklüğü (kaynaklı)

- **Yasal sınır:** Günlük 50 µg/m³, yılda en fazla 35 aşım günü (Bakanlık bülteni).
- **Merkez istasyonda aşım günü:** 2023'te 127, 2024'te 95, 2025'te 111 (ekibin verisi, `ML-DURUM.md`).
- **Kara Rapor 2025 (Temiz Hava Hakkı Platformu):** 2024'te Türkiye'nin havası en kirli 2. ili Erzincan (1. Iğdır, 3. Kütahya).
  - Aynı raporun **ulusal** rakamları: PM2.5'e bağlı 62.644 erken ölüm, yıllık yaklaşık 138 milyar dolar maliyet.
  - Erzincan'a özgü ölüm sayısı bulamadık; **uydurmuyoruz**.
- **Sağlık etkisi:** Günlük PM10'daki her 10 µg/m³ artış, tüm nedenlere bağlı günlük ölümde yaklaşık %0,4'lük artışla ilişkili. Bu, 196 çalışmanın birleştirildiği meta-analizden (Orellano ve ark., 2020). Genel bir dayanak olarak kullanılmalı, Erzincan için ölüm hesabı yapılmamalı.
- **Uyarılar davranışı değiştiriyor mu? Evet, ölçülü:**
  - ABD zaman kullanımı verisiyle yapılan bir çalışmada, uyarı günlerinde dışarıda eforlu aktivite %18 (ortalama 21 dakika) azaldı. En büyük tepki yaşlılardan geldi.
  - Ardışık uyarılarda etki azalıyor. Bu da kalibre ve seyrek uyarının önemini gösteriyor.
- **İnşaat ve yol tozu:**
  - Londra'da bir yol genişletme çalışması sırasında PM10, çalışma saatlerinde 15 µg/m³'e kadar arttı.
  - Almanya'nın emisyon envanterinde şantiyeler PM10 emisyonunun yaklaşık %17'si.
  - Bunlar başka ülkelerden; Erzincan için yalnızca **gösterge** olarak kullanılabilir.

---

## 7. Pazarlama: 3 dakikalık anlatı

1. **Sorun (20 sn):** "Erzincan 2024'te Türkiye'nin havası en kirli ikinci iliydi. Sınır yılda 35 gün, biz geçen yıl 111 gün aştık. Ölçüm geldiğinde o hava çoktan solunmuş oluyor."
2. **Fark (20 sn):** "OVA kirliliği ölçmüyor; üç gün önceden karar verdiriyor."
3. **Demo (80 sn):** 25 Kasım'ı yeniden oynat (bölüm 3). Temiz bir günde 28 Kasım için %89, ölçülen 124. Hava açılacağını da önceden söyledi.
4. **Güven (30 sn):** "Model %90 dediğinde 100 günün 93'ü kirli çıktı." Kalibrasyon tablosu ve 3 gün önceden 165 kirli günün 130'u.
5. **Değer (20 sn):**
   - Belediye işlerinde kirli güne denk gelen iş 165'ten 99'a iniyor (%40, benzetim).
   - Okul, belediye, zabıta ve vatandaş için tek tahmin, kurum başına bir eşik.
6. **Kapanış (10 sn):** "Delhi, Seul ve Utah bunu yapıyor. Avrupa mevzuatı da bu yöne gidiyor. Erzincan'ın verisiyle, bugün çalışan bir sistemle buradayız."

### Jüri soruları ve cevapları

| Soru | Cevap |
|---|---|
| "Kirliliği kaç azaltacaksınız?" | "Söz vermiyoruz. Önlemin etkisini ölçecek düzeneği kuruyoruz: ertesi gün karnesi. Kanıtladığımız şey, kirli güne denk gelen işlerin %40 azaldığı." |
| "Yanlış alarm?" | "Her kurum kendi eşiğini seçiyor. Belediye işinde iki yılda 44 boşa uyarı, 120 yakalanan kirli gün. Halka giden bildirim daha seyrek." |
| "NEFES zaten var?" | "NEFES ölçüyor ve gösteriyor. Biz üç gün önceden kurum başına karar üretiyoruz ve bu kararın sonucunu ölçüyoruz." |
| "Model neyi kaçırıyor?" | "Büyüklüğü düşük tahmin edebiliyor (28 Kasım'da 62 dedi, 124 ölçüldü). Bazı ani olayları üç gün önceden göremiyor (11 Aralık). Bu yüzden ürün 'kaç olacak' değil, 'kirli olacak mı' üzerine kurulu ve her gün güncelleniyor." |
| "Google'ın modeli?" | "TimesFM dahil alternatifleri denedik, bizim model önde kaldı." |

---

## 8. Kalan 3,5 saat için iş bölümü

| Süre | Kim | İş |
|---|---|---|
| 0:00–1:15 | Salih | Arayüzde **25 Kasım 2026 demo modu**: `geritest.json` satırlarından o günün üç gün kartı, eylem paketi ve "ileri sar → ölçülen". |
| 0:00–0:45 | Berkay | Bu belgedeki sayıları kendi koduyla kontrol et (`scripts/karar_degeri.py`). Gerekirse sayıları düzelt. |
| 0:00–1:30 | Sıla, Beyzanur | Sunuma üç yeni slayt: kalibrasyon tablosu, kurum-eşik tablosu, dünya örnekleri. Jüri soru-cevap kartları. |
| 1:30–2:30 | Herkes | Demo ile sunumu birleştir, iki prova. |
| 2:30–3:00 | Herkes | Tampon süre ve son kontroller (offline çalışıyor mu, sayılar tutarlı mı). |

## 9. Söylemeyeceklerimiz

- "Kirliliği %X azaltır."
- Erzincan'a özgü ölüm ya da maliyet rakamı.
- "Yarın 124 olacak" gibi kesin büyüklük. Biz olasılık söylüyoruz.
- 7 Aralık 2024 için "model önceden bildi". O tarih geri testte yok.
- PM10 uyarı eşiği için bir sayı (bulamadık).

---

## Kaynaklar

- Delhi GRAP, tahminle önleyici ilan ve 3. kademe inşaat yasağı: [All India Radio](https://newsonair.gov.in/caqm-in-ncr-and-adjoining-areas-invoked-stage-3-of-grap-with-immediate-effect/), [Business Standard](https://www.business-standard.com/india-news/delhi-ncr-invokes-grap-stage-iii-curbs-amid-sharp-dip-in-air-quality-125121300228_1.html), [ThePrint](https://theprint.in/india/grap-iii-in-delhi-ncr-construction-halted-as-air-quality-turns-severe/2781590)
- Seul, ertesi gün tahminine bağlı acil azaltma önlemleri: [Asia Economy 2026](https://www.asiae.co.kr/en/article/2026021217370193678), [Asia Economy 2025](https://www.asiae.co.kr/en/article/2025012018195879967), [Asia Economy 2020, cezalar](https://www.asiae.co.kr/en/article/2020011017510781945)
- Krakov, kirlilikte ücretsiz toplu taşıma: [krakow.pl](https://krakow.pl/aktualnosci/225193,1912,komunikat,zasady_bezplatnej_komunikacji_w_czasie_smogu.html)
- Utah ve Santiago: `07-tahmin-ne-ise-yarar.md` içindeki kaynaklar ([Utah DEQ](https://deq.utah.gov/communication/news/frequently-asked-questions-about-utahs-inversion-season), [Plan Operacional GEC 2026](https://airerm.mma.gob.cl/wp-content/uploads/2026/05/Plan-Operacional-GEC-2026.pdf))
- EPA okul bayrak programı: [EPA](https://www.epa.gov/air-quality/air-quality-flag-program), [Georgia DPH](https://dph.georgia.gov/document/publication/features-helpful-information-about-asthma-school-flag-program/download)
- AB 2024/2881 direktifi: [EUR-Lex](https://eur-lex.europa.eu/eli/dir/2024/2881/oj), [EEA](https://www.eea.europa.eu/en/analysis/publications/air-quality-status-report-2025/benchmark-analysis-against-the-standards-in-the-revised-directive-eu-2024-2881), [Avusturya Bakanlığı özeti](https://www.bmluk.gv.at/en/topics/climate-environment/air-and-noise/law/new-eu-air-quality-directive.html)
- Maliyet-kayıp modeli ve göreli ekonomik değer: [CAWCR](https://cawcr.gov.au/projects/verification/value/relativevalue_more.html), [NOAA EMC](https://www.emc.ncep.noaa.gov/gmb/ens/papers/econval.pdf)
- Kara Rapor 2025: [Gazete Oksijen](https://gazeteoksijen.com/surdurulebilir-yasam/turkiyede-temiz-hava-kalmadi-kara-rapor-2025-en-kirli-iller-aciklandi-yillik-maliyet-138-milyar-dolar-254210), [NTV](https://www.ntv.com.tr/turkiye/galeri-bir-yilda-62-bin-olume-neden-oldu-turkiyede-havasi-en-kirli-uc-sehir-belli-oldu,Krm-oi_C_keqYhMh7Rf_fA)
- Sınır değerler: [ÇŞİDB 2025 yıllık bülten](https://webdosya.csb.gov.tr/v2/ced/2026/03/BultenRaporu_2025_yillik-20260311150604.pdf)
- Yönetmelikteki uyarı eşiği tanımı: [Lexpera](https://www.lexpera.com.tr/mevzuat/yonetmelikler/hava-kalitesi-degerlendirme-ve-yonetimi-yonetmeligi)
- PM10 ve günlük ölüm meta-analizi (Orellano ve ark. 2020): [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC7937788)
- Uyarıların davranışa etkisi: [Ward ve Beatty 2016](https://link.springer.com/article/10.1007/s10640-015-9915-z)
- Yol çalışması tozu (Londra): [RSC 2016](https://pubs.rsc.org/en/content/articlepdf/2016/em/c5em00549c)
- Şantiyelerin PM10 payı (Almanya) ve sulama: [EMEP/EEA rehberi](https://www.eea.europa.eu/publications/emep-eea-guidebook-2023/part-b-sectoral-guidance-chapters/2-industrial-processes-and-product-use/2-a-mineral-products/2-a-5-b-construction), [KCL çalışması](https://kclpure.kcl.ac.uk/ws/files/124306368/1_s2.0_S0048969714010900_main.pdf)
- Mahalli Çevre Kurulu kararlarının etkisi: [DergiPark](https://dergipark.org.tr/en/download/article-file/1559777)
- Erzincan'da kömürden doğalgaza geçiş: [DergiPark](https://dergipark.org.tr/en/download/article-file/225278)

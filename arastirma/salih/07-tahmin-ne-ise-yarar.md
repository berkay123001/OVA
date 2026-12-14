# Tahmin ettik, sonra ne yapacağız? Çözüm önerileri

14 Aralık 2026. Kural: sonuç iddiası (ör. "kirliliği %X azaltır") kurmuyoruz. Vaadimiz **önceden haber, önceden plan, sonradan ölçüm**.

## Ana fikir

> Erzincan kirliliği ölçüyor ama ölçüm geldiğinde o hava çoktan solunmuş oluyor.
> Biz kötü günü **48 saat önceden** söylüyoruz, buna bağlı önceden tanımlı önlemleri devreye sokuyoruz ve **alınan önlemin işe yarayıp yaramadığını ilk kez ölçüyoruz**.

## 1. Kademeli "kötü hava günü" protokolü (çekirdek)

Tahmin, ilin önceden onayladığı bir eylem listesine bağlanır:

| Seviye | Tetik (tahmin) | Kim, ne yapar (örnek) |
|---|---|---|
| 0 Normal | — | — |
| 1 Dikkat | Yarın sınır aşımı olası | Hassas gruplara bildirim, okullara bilgi |
| 2 Uyarı | Yarın aşım kuvvetle olası | Beden eğitimi dersleri kapalı alanda, belediye yol yıkama ve toz önlemi, kömür denetim ekipleri o güne planlanır |
| 3 Alarm | Ardışık birkaç gün yüksek aşım | Mahalli Çevre Kurulu'nun önceden kararlaştırdığı kısıtlamalar |

Eşik değerleri ve önlemler **bizim değil, ilin kararı**. Biz karar destek aracını sunuyoruz.

**Dayanaklar:**

- **Santiago (Şili):** Ova kenti, kışın inversiyon yaşıyor. Her kış "Kritik Olay Yönetimi" uygulanıyor: resmi bir **tahmin sistemine** göre alarm ve ön-acil durum ilan ediliyor, odun sobası yasağı gibi önlemler devreye giriyor. [Plan Operacional GEC 2026](https://airerm.mma.gob.cl/wp-content/uploads/2026/05/Plan-Operacional-GEC-2026.pdf)
- **Utah (ABD):** Kış inversiyonu yaşanan vadiler. **3 günlük "eylem tahmini"** yayımlanıyor. Zorunlu günlerde odun ve kömür sobası yasak, ilk ihlalin cezası 150 $. [Utah DEQ](https://deq.utah.gov/communication/news/frequently-asked-questions-about-utahs-inversion-season), [R307-302-3](https://www.law.cornell.edu/regulations/utah/Utah-Admin-Code-R307-302-3)
- **Türkiye:** Hava Kalitesi Değerlendirme ve Yönetimi Yönetmeliği "uyarı eşiği"ni, aşıldığında yetkili merciin **acil önlem** alacağı seviye olarak tanımlıyor. Kömür özelliklerini Mahalli Çevre Kurulları belirliyor. Yani hukuki çerçeve hazır, eksik olan "önceden bilmek". [Yönetmelik](https://www.lexpera.com.tr/mevzuat/yonetmelikler/hava-kalitesi-degerlendirme-ve-yonetimi-yonetmeligi), [ÇŞB ısınma sunumu 2026](https://webdosya.csb.gov.tr/v2/cygm/2026/05/5_ISINMA-KATIYAKIT-SUNUM28-04-26-20260506091245.pdf)
- **Doğrulanacak:** Güncel uyarı eşiği sayıları ve Erzincan'ın son Mahalli Çevre Kurulu kararları (aramada bulunamadı). Ayrıca Türkiye'de tahmine bağlı bir protokol olup olmadığı (rakip kontrolü).

## 2. Önlem karnesi (asıl yenilik)

Tahmin, "önlem alınmasaydı ne olurdu" sorusunun cevabı olarak da kullanılabilir:

- Uyarı günlerinde **tahmin edilen** ve **ölçülen** değerler kayda geçer.
- Önlem alınan günlerde ölçüm, tahminin sistematik olarak altında kalıyorsa önlemin etkisi görünür.
- Bir sezon sonunda il yönetimi "hangi önlem işe yaradı?" sorusuna veriyle cevap verir.

Neden önemli: Bir makaleye göre Mahalli Çevre Kurulu kararlarıyla hava kirliliği sürekli gündeme geliyor ama uzun yıllardır çözüm üretilemiyor ([DergiPark](https://dergipark.org.tr/en/download/article-file/1559777)). Kararların etkisi ölçülmüyor.

**Dürüst sınır:** Tek günlük farklar gürültülüdür, anlamlı sonuç için çok sayıda olay gerekir. Bu yöntem ancak tahminin geri testte güvenilir çıkmasıyla işe yarar.

## 3. Hedefli uyarı kanalları

Herkese aynı mesaj yerine en çok etkilenen gruplara bir gün önceden ulaşmak:

- Okullar (açık hava etkinliği), yaşlı bakımevleri, aile hekimleri aracılığıyla astım ve KOAH hastaları, muhtarlıklar.
- Vatandaş kartı: **"Yarın Erzincan"**: renk, tek cümlelik neden ("ova kapanıyor, rüzgâr yok") ve 3 öneri.

## 4. Belediye operasyon takvimi

Kötü gün tahmini, belediyenin günlük işlerini önceden planlamasına yarar: yol yıkama ve süpürme, inşaat ve hafriyat toz önlemi, toplu taşıma kampanyası, denetim ekiplerinin günü.

**Hipotez (kanıtlanmadı):** Trafik istasyonunda yaz aylarında da aşım var. Bu, yalnızca sobayla açıklanamaz. Toz ya da trafik payı olabilir, kaynak ayrımı yapılmadan iddia kurulmaz.

## Demo önerisi: 7 Aralık 2024'ü yeniden oynatmak

En kötü olay. **Merkez istasyonu rakamı kullanılmalı: günlük PM10 203 µg/m³.** Trafik istasyonundaki 368 değeri, 2024'ten beri o noktada görülen yerel toz kaynağı nedeniyle şehri temsil etmeyebilir (Berkay, 75c92e3). **"Sistem 5 Aralık'ta çalışıyor olsaydı ne derdi?"** Geri testten gelen gerçek tahmin, seviye ve devreye girecek önlemler gösterilir. Sonra gerçekleşen ölçüm gösterilir. Gösterilen her şey gerçek veriye dayanır, bu sahne ancak tahmin geri testi tamamlanınca kurulabilir.

## Berkay'ın güncellemesinden sonra (75c92e3)

- **Rakip var:** Bakanlığın NEFES yazılımında Erzincan'ın 3B haritası ve tahmin çalışmaları zaten mevcut. "3B harita + tahmin" tek başına yenilik değil. Farkımız tahmini **eyleme ve ölçüme** bağlamak: protokol, önlem karnesi, temiz hava noktaları.
- **Bağlanacak plan:** Erzincan 2025–2029 Temiz Hava Eylem Planı'na göre merkezde katı yakıt denetimini belediye yapıyor ve kışın denetim personelinin artırılması öngörülüyor. Protokolün "denetim ekiplerini kötü günlere planla" adımı bu plana doğrudan oturuyor (Codex kaynağı, bağımsız doğrulanmadı).
- **Kanıtlı tahmin rakamı:** Katı geri testte model, ertesi gün için "yarın = bugün" kıyasını %14–22 geçiyor. Sunumda bu alt-üst aralık kullanılmalı.

## Söylemeyeceklerimiz

- "İlk 3B hava kalitesi sistemi." NEFES var.

- "Kirliliği %X azaltacağız." Kanıtımız yok.
- "Kirliliğin kaynağı kömür." İstasyon verisi bunu ayırmıyor.
- Mahalle bazında kirlilik. İki istasyon buna yetmez.

## 5. Protokol dışı öneriler

| Öneri | Zaman ölçeği | Dayanak | Kanıt durumu |
|---|---|---|---|
| **Temiz hava noktaları:** Kötü gün tahmininde kütüphane, aile sağlık merkezi ve okul gibi kamu binalarında hava temizleyicili odalar hassas gruplara açılır. 3B haritada en yakın nokta ve yürüme mesafesi gösterilir. | Gün | ABD EPA "cleaner air spaces" programı (orman yangını dumanı için) [EPA](https://www.epa.gov/emergencies-iaq/wildfire-smoke-preparedness-community-buildings-grant-program), [Okullar](https://epa.gov/arp/schools-community-cleaner-air-and-cooling-centers) | Bina konumları OSM'den gerçek. İç ortam etkisi pilotta sensörle ölçülür |
| **Havalandırma saati:** Evlerin ve okulların pencere açma saati, dış havanın en temiz olduğu saatlere göre önerilir. | Saat | İstasyonun saatlik verisi | Saatlik veriden **hesaplanmalı**. 7 Aralık 2024'te zirve 12:00'deydi, yani "öğlen temizdir" diye varsayılamaz |
| **Sensör yerleşim planı:** İki istasyonun boşluğunu kapatmak için 10–15 düşük maliyetli sensörün nereye konacağı arazi (ova tabanı, yamaç), yapılaşma ve karışım katmanına göre seçilir. Sensörler resmi istasyona göre kalibre edilir. | Ay | Kendi veri boşluğumuz | Dürüst yol haritası: "Mahalle verisi yok, şöyle üreteceğiz" |
| **Soğuk hava koridorları ve imar:** Munzur ve Keşiş yamaçlarından ovaya inen soğuk hava yolları arazi modelinden çıkarılır. Bu koridorlara gelen yeni yüksek yapılar işaretlenir. | Yıl | Stuttgart Klimaatlas, havalandırma koridorlarının yapılaşmadan korunması [EEA Climate-ADAPT](https://climate-adapt.eea.europa.eu/en/metadata/case-studies/stuttgart-combating-the-heat-island-effect-and-poor-air-quality-with-green-ventilation-corridors), [Stuttgart](https://www.stuttgart.de/leben/umwelt/klima/klimawandel/klima-in-der-planung) | Akış yolları bizdeki arazi verisinden hesaplanabilir. Kirliliği taşıyıp taşımadığı **hipotez** |
| **Sağlık hazırlığı pilotu:** Tahmin İl Sağlık Müdürlüğü ile paylaşılır, acil başvurularıyla sonradan karşılaştırılır. | Sezon | Literatürde PM ile solunum başvuruları ilişkisi | Erzincan verisi yok, rakam söylenmez |
| **Kamu kazanları:** Kamu binalarında kömürlü kazan varsa, devletin doğrudan kontrol ettiği tek kaynak bunlar. Alarm günlerinde çalışma saatleri planlanır. | Gün | — | Erzincan'da kömürlü kamu kazanı olup olmadığı **doğrulanmalı** |

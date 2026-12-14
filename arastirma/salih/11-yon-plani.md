# Yön planı: görsel dil ve "tahminden sonra ne olur?"

14 Aralık 2026, akşam. Jüri geri bildirimi ve arayüz değerlendirmesinden sonra yazıldı.

İki sorun var:

1. **Görsel uyumsuzluk.** Gerçekçi maket her öğeye ayrı renk veriyor: kiremit, sıva, asfalt, tarla. Veri katmanları (toz bulutu, istasyon, iş işaretleri) bu renk karmaşasının içinde kayboluyor. Panel koyu cam, sahne açık; ikisi aynı ürün gibi durmuyor.
2. **Sonrası yok.** Model "salı kirli" diyor, arayüz bir işi başka güne taşıyor, ama jüri şu soruların cevabını görmüyor: kime haber gidiyor, kim ne yapıyor, ertesi gün ne oldu, bunun karşılığı ne?

---

## Karar 1 — Görsel dil: "beyaz maket + tek veri rengi"

### Neden

- Şehir plancılarının fiziksel maketleri ve mimari "kil" görselleri tek renktir: binalar, yollar ve zemin aynı kâğıt/alçı tonunun açık-koyu halleridir. Derinliği gölge verir, renk vermez.
- Renk yalnızca **veriye** ayrılınca göz doğrudan kirliliğe, okula, işe gider. Jürinin 5 saniyede okuması gereken şey bu.
- Dürüstlük kazancı: kiremit rengi, cephe, tarla ekini gibi **temsilî** öğeler görünmez olur. Kat sayısı ve çatı biçimi kalır (gölge için), ama "uydurulmuş renk" kalkar. Künyedeki TEMSİLÎ listesi kısalır.
- Zaten var olan OVA pafta kimliğiyle (kâğıt `#F3EEE2`, mürekkep `#1F2A2A`, `tasarim/kimlik-pafta.png`) aynı aileden. Panel ile sahne tek palete bağlanır.
- Koyu "kontrol merkezi" (lacivert zemin, parlayan neon çizgiler) seçilmedi: her hackathon projesinde görülen, jenerik görünüm.

### Palet (sahne ve arayüz ortak)

| Rol | Renk | Nerede |
|---|---|---|
| Kâğıt | `#F3EEE2` | Ova zemini, panel zemini |
| Alçı | `#E6E0D2` | Binalar (gölgeyle açılıp koyulaşır) |
| Taş | `#CFC7B6` | Yollar, kaldırım |
| Mürekkep | `#1F2A2A` | Yazı, yol adları, çizgi |
| Kontur | `#B9B09C` | Dağlarda eşyükselti çizgileri |
| Su | `#9FB3B8` | Karasu, kanallar (tek soğuk ton) |
| **Veri: temiz → kirli** | `#3E7C6B` → `#E3A33B` → `#C8452E` | Yalnızca tahmin, istasyon, toz bulutu, iş durumu |

Kural: **veri dışında hiçbir şey doygun renk almaz.**

### Sahnede yapılacaklar (maket.js içinde `?stil=maket`, varsayılan bu olur)

1. Binalar: cephe dokuları kapalı, tek alçı rengi; çatı biçimi ve kat yüksekliği kalır. Hafif bina altı gölgesi (AO) kalır.
2. Zemin: arazi dokusu yerine kâğıt rengi + yamaç gölgesi + her 50 m'de ince eşyükselti çizgisi (pafta görünümü). Ova düz ve sakin, dağlar çizgiyle okunur.
3. Yollar: taş rengi, çizgisiz; ana yollar biraz daha koyu ve geniş.
4. Ağaçlar: tek tip yuvarlak, alçının biraz yeşile çalan tonu, düşük yoğunluk (sahne sadeleşir, kare hızı artar).
5. Gökyüzü ve sis: kâğıt tonuna eriyen düz ufuk; mavi gökyüzü yok.
6. Veri katmanları (Berkay'ın `uygulama-sahne.js`): toz bulutu, istasyon halkası, iş alanı yalnızca veri rengiyle.
7. Gerçekçi görünüm silinmez: `?stil=gercekci` ile açılır; sunumda bir kez "aynı şehir, gerçek veriden kurulmuş" diye gösterilebilir.

### Arayüzde yapılacaklar (`web/css/uygulama.css`)

- Koyu cam paneller → kâğıt zemin, mürekkep yazı, 1 px kontur, gölgesiz.
- Tek yazı ailesi: rakamlar için eşit genişlikli (tabular) rakamlar.
- "ALARM", "Taşı", "Ertele" etiketleri veri renk skalasından; başka vurgu rengi yok.
- "AI" rozeti yalnızca dil modeli gerçekten bağlıyken görünür (bugünkü hali yanıltıcı).

**Bitti sayılması için:** Aynı açıdan iki ekran görüntüsü (önce / sonra); jüri gözüyle 5 saniyede "salı kirli, şu iş şuraya taşındı" okunuyor.

---

## Karar 2 — "Sonrası": tahmini kapalı bir döngüye bağlamak

Jürinin sorusu "kirlilik var dedin, sonra?" Cevabımız üç adım ve hepsi ekranda görünecek:

```
TAHMİN (16:00)  →  EYLEM PAKETİ (kime, ne)  →  ONAY (tek tık)  →  ERTESİ GÜN KARNESİ (ne oldu)
```

### 2.1 Eylem paketi — "kime, ne gidiyor?"

Alarm seviyesi çıktığında sistem **hazır bir paket** üretir. Her satır gerçek bir alıcıya ve gerçek bir veriye bağlı:

| Alıcı | Kaynak | Mesaj (örnek) |
|---|---|---|
| Okul ve anaokulu müdürleri | OSM: 25 okul, 2 anaokulu (`hassas_yerler.json`) | "Salı açık hava etkinliği ve beden eğitimi kapalı alanda yapılsın." |
| Hastaneler (7) | OSM | "Salı solunum başvurusu artabilir; acil servis bilgilendirmesi." |
| Fen İşleri / yükleniciler | Örnek iş listesi | "Asfalt kazıma Pazartesi 10:00 → 14:00'e alındı. Altyapı kazısı Salı → Çarşamba." |
| Temizlik İşleri | Ana yollar (OSM) | "Salı sabahı ana caddelerde yol yıkama ve toz bastırma." |
| Vatandaş ("Yarın Erzincan" kartı) | Tahmin | Renk + tek cümle neden + 3 öneri |

Ekranda: alarm kartının altında "Eylem paketi (5 alıcı grubu, 34 kurum, 4 iş değişikliği)" ve her mesajın taslağı. (34 = 25 okul + 2 anaokulu + 7 hastane; 4 = bugünkü örnek iş listesindeki öneri sayısı.) **Mesajlar gönderilmez, taslak olarak gösterilir** ve "örnek iş listesi / taslak mesaj" etiketiyle işaretlenir.

Dayanak: Hava Kalitesi Değerlendirme ve Yönetimi Yönetmeliği'nde uyarı eşiği aşıldığında yetkili merciin acil önlem alması öngörülüyor; Mahalli Çevre Kurulu bu önlemleri belirliyor. Biz kararı vermiyoruz, kararı **önceden ve hazır** hale getiriyoruz. (Kaynaklar: `07-tahmin-ne-ise-yarar.md`; issue #4 bu dayanağı tamamlıyor.)

### 2.2 Onay — "kim karar veriyor?"

Tek düğme: **"Paketi onayla"** (İl Çevre Müdürlüğü / Belediye kriz masası rolü). Onaydan sonra kart "16:12 onaylandı · 34 kuruma iletildi (demo)" olur ve iş çizelgesi güncellenir. Bu sahne, ürünün bir "gösterge paneli" değil bir **iş akışı** olduğunu gösterir.

### 2.3 Ertesi gün karnesi — "işe yaradı mı?"

Ertesi gün 16:00'da sistem kendi kendini puanlar. Biçim (sayılar ekranda geri test dosyasından dolar, burada yer tutucu):

- Tahmin ⟨x⟩ → ölçülen ⟨y⟩: alarm doğru / yanlış.
- Kirli saatlere denk gelen örnek iş: ⟨önce⟩ → ⟨sonra⟩.
- Sezon özeti, bugünkü gerçek geri test sayılarıyla: kirli güne denk gelen iş 165 → 99, 357 iş taşındı; ani kirlenen 72 günün 27'si önceden yakalandı, 15 yanlış alarm (`ML-DURUM.md`).

Bunun ilk kez yapıldığını vurgula: bugün il, aldığı önlemin işe yarayıp yaramadığını ölçmüyor.

### 2.4 Değer — "bunun karşılığı ne?"

Uydurma TL hesabı yapmıyoruz. Elimizdeki gerçek sayılar:

| Sayı | Kaynak |
|---|---|
| 2025'te Erzincan istasyonunda 111 aşım günü; yönetmelikteki yıllık izin 35 | SIM verisi, `00-bulgular-ozeti.md` |
| Kirli güne denk gelen iş 165 → 99 (%40 azalma), 640 karar günü | Geri test, `uc_gun.json` |
| Gelecek kesin bilinse alt sınır 73 → model bu farkın büyük kısmını kapatıyor | `uc_gun.json` |
| 25 okul, 2 anaokulu, 7 hastane | OSM |

Değer cümlesi: **"Bu kış Erzincan'daki dış mekân işlerinin kirli güne denk gelme sayısı %40 azalabilirdi; bunu yapan sistemin maliyeti bir sunucu ve ücretsiz kamu verisi."** Ölçeklenme: SIM verisi 81 ilde aynı biçimde var, model il başına yeniden eğitilir.

### 2.5 Demo hikâyesi — 7 Aralık 2024'ü yeniden oynatmak

Sunumun ana sahnesi, gerçek geri test verisiyle:

1. **5 Aralık 2024, 16:00.** Ekran: o günkü gerçek tahmin ve aşım ihtimali (değer geri test dosyasından okunur; Berkay çıkarana kadar boş).
2. **Eylem paketi** açılır: okullar, hastaneler, yükleniciler, temizlik.
3. **Onayla.**
4. **7 Aralık:** gerçekleşen ölçüm 203 µg/m³ (merkez istasyon). "Sistem 48 saat önce söyledi."
5. **Sezon karnesi:** 165 → 99.

Bu sahne Berkay'ın geri test çıktısındaki 5 Aralık 2024 tahminine bağlı; tahmin o gün alarm vermiyorsa sahne en güçlü **doğru alarm** gününe kaydırılır, dürüstçe.

### 2.6 Pazarlama: 3 dakikalık anlatı

| Süre | İçerik |
|---|---|
| 0:00–0:30 | Sorun tek cümle: "Erzincan geçen yıl 111 gün kirli hava soludu; ölçüm geldiğinde hava çoktan solunmuş oluyor." |
| 0:30–0:50 | Çözüm tek cümle: "OVA kirli günü 2 gün önceden söyler ve şehrin o günkü işlerini hazır bir eylem paketine çevirir." |
| 0:50–2:10 | Canlı demo: 7 Aralık 2024 (beyaz maket üzerinde) — tahmin → paket → onay → gerçekleşen. |
| 2:10–2:40 | Kanıt: 165 → 99, alarm isabeti, dürüst sınırlar (iki istasyon, mahalle verisi yok). |
| 2:40–3:00 | Müşteri ve ölçek: İl Çevre Müdürlüğü + Belediye; 81 ilde aynı veri; kurulum maliyeti düşük. |

Kapanış cümlesi ölçülebilir olmalı: "Bir kış kullanın; karne sizin önleminizin işe yarayıp yaramadığını söyleyecek."

---

## İş bölümü ve sıra

| Sıra | İş | Kim | Süre |
|---|---|---|---|
| 1 | `?stil=maket`: alçı binalar, kâğıt zemin + eşyükselti, sade yollar ve ağaçlar | Salih | 1,5 sa |
| 2 | Panel ve CSS'i kâğıt/mürekkep paletine çevirme; "AI" rozeti düzeltmesi | Salih | 1 sa |
| 3 | Eylem paketi verisi: alıcı grupları, mesaj taslakları (`eylem_paketi.json`) | Berkay + Sıla | 1 sa |
| 4 | Eylem paketi ve onay kartı arayüzü | Salih | 1 sa |
| 5 | 5–7 Aralık 2024 geri test değerlerini çıkarma; ertesi gün karnesi verisi | Berkay | 1 sa |
| 6 | Karne ekranı ve demo kipi (`?demo=2024-12-07`) | Salih | 1 sa |
| 7 | Sunum metni, jüri soru-cevap (issue #4), yönetmelik dayanağı | Sıla + Beyzanur | paralel |
| 8 | Prova + yedek video | Herkes | 30 dk |

1–2 ile 3 ve 5 aynı anda yürür. 4 ve 6, 3 ve 5'in verisini bekler.

## Yapmayacaklarımız

- Mahalle mahalle kirlilik boyamak (iki istasyon var, veri yok).
- "Kirliliği %X azaltır" iddiası (iddiamız maruziyet ve planlama, kirliliğin kendisi değil).
- TL cinsinden sağlık tasarrufu (kaynaklı bir katsayı bulunmadıkça).
- Yeni özellik eklemek: döngüyü (tahmin → paket → onay → karne) eksiksiz göstermek her şeyden önce gelir.

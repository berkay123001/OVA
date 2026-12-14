# Tasarım brifi: OVA – Erzincan Hava Operasyon Merkezi

> Bu brif Claude Design için. Tek bir ana belge. **[DOLDURULACAK]** işaretli yerler sonradan tamamlanacak.
> Arayüz dili: **Türkçe**. Hedef ekran: **1920×1080**, projeksiyonla sunulacak.
> Ekler: `kimlik-pafta.svg/.png` (ana referans), `logo-ova.svg`, `harita-genel.jpg`, `harita-yakin.jpg`.

---

## 1. Ürün tek cümlede

Erzincan'da kötü hava günlerini 1–3 gün önceden tahmin eden, bu tahmini kurumlara önceden tanımlı **eylemlere** çeviren ve alınan önlemin işe yarayıp yaramadığını **ölçen** bir operasyon paneli.

- **Bağlam:** Erzincan bir ovada kurulu ve kışın inversiyon (sıcaklık terselmesi) yaşanıyor. Ova "kapanıyor" ve kirli hava şehrin üstünde hapsoluyor.
- **Biz izleme yapmıyoruz** (Bakanlığın bunun için zaten bir sistemi var). Biz **planlama ve eylem** yapıyoruz.

## 2. Kullanıcılar: tek ekran, iki okuma katmanı

1. **Herkes** (vatandaş, jüri): Pafta kenarının en üstündeki **"Yarın"** bloğu. 3 saniyede anlaşılmalı: seviye rengi, tek cümlelik neden, 3 öneri.
2. **Operasyon ekibi** (valilik, belediye, il müdürlükleri): Bloğun altındaki ayrıntılar. Kurum lejantı, kayıt, 3 günlük takvim.

## 3. Kimlik: OVA bir harita paftasıdır

### Tek fikir

Erzincan bir ovada kurulu. Ova bir çanak; kışın üstüne bir **kapak** (inversiyon) iner ve kirli hava şehrin üstünde hapsolur. OVA'nın bütün görsel dili bu tek fikirden gelir:

- **Ekran bir harita paftasıdır.** Topografik haritalardaki gibi çift çizgili bir çerçeve, kenarlarda koordinat çentikleri ve derece etiketleri, sağda pafta kenarı (lejant sütunu). Bilgi panelleri cam kartlar değil, paftanın kenar notlarıdır.
- **Her ekranın altında ovanın kesiti durur.** Güney–kuzey kesit gerçek yükseklik verisinden çizildi. Munzur tarafı 3.018 m, ova tabanı 1.143 m, Keşiş tarafı 2.451 m. Üzerinde kapak çizgisi yer alır. Bu şerit ürünün imzasıdır: kapak alçaldıkça ova kapanır.
- **Logo aynı kesittir:** Çanak çizgisi, dibinde turuncu kapak, yanında aralıklı yazılmış `O V A`.

Ekteki dosyalar:
- `kimlik-pafta.svg` (ve `.png`): Genel bakış ekranının kompozisyon taslağı. Düzen, yazı ve renk için **ana referans budur**.
- `logo-ova.svg`: Logo.

Referans görseldeki (UrbanOS) koyu cam panel düzeni **artık kullanılmıyor**. Ondan yalnızca "ortada büyük harita, kenarda bilgi" fikrini alıyoruz.

### Harita alanı

Pafta çerçevesinin içine ekteki gerçek harita görüntüleri konur. İkisi de 1920×1080 ve bizim haritamızdan alındı:

- `harita-genel.jpg`: Ova, Karasu ve şehrin tamamı. Genel bakış ekranı için.
- `harita-yakin.jpg`: Şehir merkezi, binalar. Protokol oynatıcı ve takvim ekranı için.

Haritayı yeniden çizme, stilini değiştirme. Renkleri kâğıt zeminle zaten uyumlu: ova açık yeşil, dağlar bej, binalar beyaz, nehir mavi.

Haritanın üstündeki öğeler **kartografik sembollerle** çizilir, kutulu etiketlerle değil:

| Öğe | Sembol |
|---|---|
| Ölçüm istasyonu (2 adet) | Nirengi noktası: üçgen içinde nokta. Yanında `Merkez 203 µg/m³ [ÖLÇÜM]` |
| Okul | Küçük kare, üstünde bayrak çizgisi |
| Sağlık birimi | Daire içinde artı |
| Otobüs durağı / hattı | Küçük daire / kesikli çizgi |
| Muhtarlık | Küçük üçgen |
| İnversiyon kapağı | Ovanın üstünde, yamaca değdiği yerde biten yarı saydam tabaka, seviye renginde |

- **Harita yazıları kutusuzdur.** Kâğıt renginde ince bir halo (dış çizgi) ile okunur.
- Etkilenen kurum sembolü seviye renginde bir halkayla çevrilir.

### Renk

| Kullanım | Renk |
|---|---|
| Kâğıt (zemin) | `#F3EEE2` |
| Mürekkep (metin, çerçeve, çizgiler) | `#1F2A2A` |
| İkincil mürekkep | `#5E625A` |
| Topografya kahvesi (dağ adları, kesit çizgisi) | `#6B4E2E`, kesit dolgusu `#D8C7A6` |
| Su mavisi (nehir adları, bağlantılar) | `#2F6E9E` |
| **Hava kalitesi seviyeleri** | İyi `#00E400` · Orta `#FFFF00` · Hassas `#FF7E00` · Sağlıksız `#FF0000` · Kötü `#8F3F97` · Tehlikeli `#7E0023` [DOLDURULACAK: resmi HKİ renkleriyle teyit] |

Kurallar:
- Ayrı bir "vurgu rengi" yok. Seçili durum mürekkeple tersine çevrilerek gösterilir: koyu zemin üstünde kâğıt rengi yazı. Örnek: pafta numarası `1`.
- Seviye renkleri **yalnızca hava kalitesi** için kullanılır. Düğme, grafik ya da ikonda kullanılmaz. Seviye bloğundaki yazı, aynı rengin çok koyu tonudur. Örnek: turuncu üstünde `#3A1C00`.
- Gradyan, gölge ve bulanıklık yok. Bütün yüzeyler düz kâğıt.

### Yazı

Dört yazı tipi var, her birinin tek bir işi var:

| Yazı tipi | Görevi |
|---|---|
| **IBM Plex Sans Condensed** | Başlıklar, seviye adı ("Hassas"), kurum adları. Bölüm başlıkları ve ova adı aralıklı büyük harfle: `Y A R I N`, `E R Z İ N C A N  O V A S I` |
| **IBM Plex Mono** | Bütün sayılar, saatler, koordinatlar, kayıt satırları, kanıt etiketleri. Sayılar her zaman monospace |
| **Source Serif 4 Italic** | Doğal yer adları (dağlar kahverengi, sular mavi; kartografya geleneği) ve "Yarın" bloğundaki tek cümlelik neden |
| **IBM Plex Sans** | Gövde metni ve öneriler |

- **Boyutlar:** Seviye adı 64–72 px. Bölüm başlıkları 16 px aralıklı büyük harf. Gövde metni en az 16 px, mono etiketler en az 13 px. Projeksiyonda uzaktan okunacak.
- **Sayı ve birim:** `203` mono ve koyu, `µg/m³` mono ve ikincil mürekkep rengi.

### Çizgi ve bileşenler

- **Çizgiler:** İnce mürekkep çizgileri (0,8–1 px) bölümleri ayırır. Kart, kutu ya da yuvarlak köşe yok.
- **Pafta çerçevesi:** Çift çizgi: içte 2 px, dışta 0,8 px.
- **Pafta numaraları (navigasyon):** Sağ üstte `1 2 3` kareleri. Seçili olan mürekkep dolgulu.
- **Lejant satırı (kurum durumu):** Kurum adı, iş özeti, noktalı çizgi ve durum. Paftalardaki lejant gibi.
- **Kayıt:** Saat damgalı mono satırlar. Yeni satır, daktilo gibi soldan sağa yazılarak eklenir.
- **Kanıt etiketi:** Her sayının yanında köşeli parantezli mono bir etiket: `[ÖLÇÜM]` `[TAHMİN]` `[MODEL]` `[TEMSİLİ]`. Üzerine gelince kaynağı ve tarihi gösteren bir ipucu açılır.
- **Kesit şeridi:** Haritanın altında, harita genişliğinde. Gerçek profil kahverengi dolgulu, kapak çizgisi seviye renginde, etiketi mono.

### Hareket

Az ve anlamlı:
- Kapak çizgisi yeni tahminle yavaşça yerine oturur.
- Kayıt satırları tek tek basılır.
- Protokol oynatıcıda kesit şeridindeki kapak zamanla iner ve kalkar.

Başka animasyon yok.

## 4. YAPILMAYACAKLAR

- Koyu cam paneller, glassmorphism, yuvarlak köşeli kartlar, gölgeler, gradyanlar, neon ya da parıltı
- Camgöbeği ya da mor vurgu rengi; seviye renklerinin süs olarak kullanılması
- Hazır genel ikon seti görüntüsü. Harita üstünde yalnızca yukarıdaki kartografik semboller kullanılır.
- Harita üstünde kutulu ya da hap biçimli etiketler
- **Sahte etki kutuları:** "+%18 ekonomik çıktı", "−%22 emisyon" gibi rakamlar
- Radar, örümcek ağı ve halka grafikler
- Stok avatarlar, "Hoş geldin Ahmet" metinleri
- Uydurma rakamlar. **Yalnızca aşağıdaki rakam listesini kullan.** Bilinmeyen değerler için `—` yaz.
- Lorem ipsum, İngilizce arayüz metni
- Mahalle bazında kirlilik ısı haritası. Böyle bir veri yok.

## 5. Ekranlar

Üç ekran, üç pafta. Hepsinde aynı iskelet var:

```
┌─ pafta çerçevesi (koordinat çentikli) ─────────────────┐ │ OVA logo        [1][2][3]
│                                                        │ │ Erzincan hava operasyon paftası
│                 harita görüntüsü                        │ ├──────────────────────────
│        (kartografik semboller, kapak tabakası)          │ │ pafta kenarı:
│                                                        │ │ bu paftanın bilgileri
└────────────────────────────────────────────────────────┘ │
  kesit şeridi: ovanın G–K kesiti + kapak çizgisi           │ kaynaklar · temsili notu
```

### Pafta 1: Genel bakış (ana ekran)

Ayrıntı için `kimlik-pafta.png` dosyasına bak. Pafta kenarında yukarıdan aşağı:

1. Logo, pafta numaraları, alt başlık
2. **Yarın bloğu:** Tarih başlığı (`YARIN · 15 ARALIK SALI`). Seviye renginde büyük blok ("Hassas", `— µg/m³ [TAHMİN]`). İtalik tek cümlelik neden. 3 öneri.
3. **3 günlük görünüm:** Üç satır; her satırda gün, seviye renginde küçük bir kare ve aralık (`— [TAHMİN]`).
4. **Kurum durumu, lejant gibi:** Okullar, Sağlık, Belediye, Ulaşım, Muhtarlar. Her satırda iş özeti ve durum (bekliyor / gönderildi / uygulandı).
5. **Kayıt:** Protokol akışı. Örnek: `16:00 tahmin üretildi`, `16:30 seviye onaylandı`, `17:00 57 okula bildirim`.
6. En altta merkez istasyonunun yıllık aşım günleri (`[ÖLÇÜM]`), kaynaklar ve "bina yükseklikleri temsilidir" notu.

### Pafta 2: Protokol oynatıcı (demonun yıldızı)

Gerçek bir olayın yeniden oynatılması: **5–8 Aralık 2024.**

- **Kesit şeridi büyür:** Alt şerit iki katına çıkar. Kapak çizgisi saat saat iner. Altında zaman çubuğu yer alır: oynat/duraklat, gün ve saat çentikleri (pafta çentikleriyle aynı dilde).
- **Zaman çubuğunda iki iz:** Tahmin kesikli, ölçüm düz mürekkep. Ölçüm izi zaman ilerledikçe çizilir.
- **Harita:** Kapak tabakası koyulaşır. Kurum sembolleri sırayla halkalanır: okullar → sağlık → hatlar → muhtarlar.
- **Pafta kenarı:**
  - O anki seviye
  - "Bu seviyede devreye girenler" lejantı
  - **Önlem karnesi** tablosu: tarih / tahmin / ölçüm / alınan önlem / sonuç. Sonuç sütunu boş kalır, üzerinde "pilotta ölçülecek" yazar.
- **Doruk anı:** 7 Aralık 2024'te merkez istasyonunun nirengi sembolünün yanında **203 µg/m³ [ÖLÇÜM]** büyük mono rakamla belirir.

### Pafta 3: Operasyon takvimi (belediye ekranı)

- **Harita küçülür:** Sol üstte, pafta çerçevesiyle. Seçili işin konumunu, rüzgâr yönü okunu ve rüzgâr altında kalan okul ve hastaneleri gösterir.
- **3 günlük takvim:** Ana alanı kaplar. Saat dilimli, milimetrik ince ızgara üstünde. Her günün başlığı seviye renginde küçük bir kare taşır.
- **İş satırları:** Kazı, asfalt, yol yıkama, inşaat tozu önlemi, denetim ekibi, toplu taşıma. İşler mürekkep çerçeveli bloklardır.
- **Öneriler, pafta kenarında lejant gibi:** Örnek: "Perşembe durgun → kazıyı cumartesiye kaydır". Kabul / reddet düğmeleri var.
- Demodaki işler gerçek iş takvimi değil. Her iş bloğunda `[ÖRNEK GİRİŞ]` etiketi bulunur.

## 6. Rakam listesi: YALNIZCA bunları kullan

| Bilgi | Değer | Etiket | Kaynak |
|---|---|---|---|
| Günlük PM10 sınırı | 50 µg/m³, yılda en çok 35 aşım | — | Hava Kalitesi Değerlendirme ve Yönetimi Yönetmeliği |
| Merkez istasyonu, PM10 > 50 olan gün sayısı | 2023: 127 · 2024: 95 · 2025: 111 · 2026 (13 Aralık'a kadar): 59 | ÖLÇÜM | Çevre Bakanlığı SİM, merkez istasyonu |
| En kötü olay | 7 Aralık 2024, merkez istasyonu günlük PM10: **203 µg/m³** | ÖLÇÜM | SİM |
| Model doğruluğu | Ertesi gün için "yarın = bugün" kıyasından **%14–22 daha iyi** | TAHMİN | Takımın geri testi |
| Pazar etkisi (kış 2024–26) | Pazar günü PM10 medyanı 34, perşembe–cuma 47–50 µg/m³ | ÖLÇÜM | SİM, takımın hesabı |
| Karışım katmanı, 14 Aralık 2026 gecesi | 65 m | MODEL | Open-Meteo |
| Okul sayısı | 57 | — | OpenStreetMap |
| Otobüs hattı | 11 | — | Erzincan Belediyesi |
| CanKart ücreti | Tam 37 TL · öğrenci 30,50 TL | — | Esnaf ve Sanatkârlar Odaları Birliği kararı, 09.09.2026 |
| Mahalle sayısı (harita) | yaklaşık 80 | — | OpenStreetMap |
| Hastane | Mengücek Gazi Eğitim ve Araştırma Hastanesi | — | OpenStreetMap |
| İl nüfusu | 241.239 (2024) | — | TÜİK ADNKS |

Bilinmeyenler, tasarımda `—` olarak kalacak:

- Yarının ve sonraki günlerin tahmin değerleri
- Seviye eşikleri **[DOLDURULACAK]**
- Kurum eylem listelerinin son hâli **[DOLDURULACAK]**

## 7. Seviyeler ve kurum eylemleri (taslak)

| | Sarı: Dikkat | Turuncu: Uyarı | Kırmızı: Alarm |
|---|---|---|---|
| Okullar | Bilgi notu | Beden eğitimi kapalı alanda | Açık hava etkinlikleri iptal |
| Sağlık | Kronik hastalara mesaj | Acil servislere ön bilgi | Temiz hava noktaları açılır |
| Belediye | Denetim planı hazırlanır | Denetim o akşama kaydırılır, yol yıkama | Kurul'un önceden onayladığı kısıtlamalar |
| Ulaşım | — | Hat ve durak bilgilendirmesi | Toplu taşıma kampanyası |
| Muhtarlar | — | Duyuru | Kapı kapı yaşlı ziyareti |

**[DOLDURULACAK]**: Çözüm araştırması bitince eşikler ve eylemler kesinleşecek.

## 8. Teslim beklentisi

- 3 ekran (3 pafta), 1920×1080, kâğıt zemin, pafta çerçevesi, kesit şeridi, harita görüntüleri yerinde
- Bileşenler tutarlı olmalı: aynı çizgi kalınlıkları, lejant satırı, kanıt etiketi ve seviye bloğu
- Kartografik sembol seti ayrı bir sayfada: istasyon, okul, sağlık, durak, hat, muhtarlık, kapak
- Logo: `logo-ova.svg` temel alınır; ürün adı kesinleşirse güncellenecek **[DOLDURULACAK]**

# Tasarım brifi: OVA – Erzincan Hava Operasyon Merkezi

> Bu brif Claude Design için. Tek bir ana belge. **[DOLDURULACAK]** işaretli yerler sonradan tamamlanacak.
> Arayüz dili: **Türkçe**. Hedef ekran: **1920×1080**, projeksiyonla sunulacak.

---

## 1. Ürün tek cümlede

Erzincan'da kötü hava günlerini 1–3 gün önceden tahmin eden, bu tahmini kurumlara önceden tanımlı **eylemlere** çeviren ve alınan önlemin işe yarayıp yaramadığını **ölçen** bir operasyon paneli.

- **Bağlam:** Erzincan bir ovada kurulu ve kışın inversiyon (sıcaklık terselmesi) yaşanıyor. Ova "kapanıyor" ve kirli hava şehrin üstünde hapsoluyor.
- **Biz izleme yapmıyoruz** (Bakanlığın bunun için zaten bir sistemi var). Biz **planlama ve eylem** yapıyoruz.

## 2. Kullanıcılar: tek ekran, iki okuma katmanı

1. **Herkes** (vatandaş, jüri): Sağ panelin en üstündeki **"Yarın Erzincan"** kartı. 3 saniyede anlaşılmalı: seviye rengi, tek cümlelik neden, 3 öneri.
2. **Operasyon ekibi** (valilik, belediye, il müdürlükleri): Kartın altındaki ayrıntılar. Kurum kartları, protokol akışı, 3 günlük takvim.

## 3. Görsel dil

### Genel his

Ciddi, sakin ve güven veren bir **kriz/operasyon merkezi**. Referans: UrbanOS tarzı arayüz (ekte 7. görsel). Ortada büyük bir 3B harita, solda dar bir menü, sağda koyu cam paneller, altta bir şerit.

**Ondan farklı olarak:** Harita uydu görüntüsü değil. Kendi ürettiğimiz **açık ve canlı bir 3B maket**: toprak tonlu ova, yeşil tarlalar ve parklar, mavi su, krem renkli binalar, çevrede gölgeli dağlar.

### Harita alanı

Harita alanına ekteki gerçek ekran görüntülerini koy. İkisi de 1920×1080 ve bizim haritamızdan alındı:

- `harita-genel.jpg`: Ova, Karasu ve şehrin tamamı. Genel bakış ekranı için.
- `harita-yakin.jpg`: Şehir merkezi, binalar. Protokol oynatıcı ve takvim ekranı için.

Haritanın üstündeki paneller bu görüntünün renkleriyle uyumlu olmalı. Zemin renkleri şöyle:
- ova: açık yeşil
- dağlar: kum ve bej
- binalar: beyaz
- nehir: mavi

Haritayı yeniden çizme, stilini değiştirme. Görüntü yalnızca arka plan.

Haritanın üstünde şu katmanlar görünür:

- **İnversiyon kapağı:** Ovanın üstünde, dağ yamaçlarına değdiği yerde biten, yarı saydam yatay bir tabaka. Rengi seviyeye göre değişir.
- **İki ölçüm istasyonu:** Ölçülen değerle boyu ve rengi değişen dikey sütunlar. Üstlerinde küçük bir değer etiketi.
- **Kurum noktaları:** Okullar, sağlık birimleri, otobüs durakları ve hatları, muhtarlıklar. Sade, tek renkli simgeler. Etkilendiklerinde seviye rengiyle halkalanırlar.
- Sağ alt köşede küçük bir **"bina yükseklikleri temsilidir"** notu ve veri kaynakları satırı.

### Renk

| Kullanım | Renk |
|---|---|
| Panel zemini | Koyu lacivert cam, `#0E1726`, %78 opak, hafif bulanıklık |
| Panel kenarı | `#FFFFFF` %8 |
| Ana metin / ikincil metin | `#E8EEF5` / `#93A3B8` |
| Arayüz vurgu rengi (tek) | Camgöbeği `#3BC4D9`. Yalnızca seçili durum, bağlantı ve odak için |
| **Hava kalitesi seviyeleri** | İyi `#00E400` · Orta `#FFFF00` · Hassas `#FF7E00` · Sağlıksız `#FF0000` · Kötü `#8F3F97` · Tehlikeli `#7E0023` [DOLDURULACAK: resmi HKİ renkleriyle teyit] |

**Kural:** Yeşil, sarı, turuncu ve kırmızı **yalnızca hava kalitesi seviyesi** için kullanılır. Arayüzün başka hiçbir yerinde (düğmeler, grafikler, ikonlar) bu renkler kullanılmaz.

### Yazı

- **IBM Plex Sans** (Türkçe karakter desteği tam). Rakamlar için **tabular figures** (eşit genişlikli rakamlar).
- Boyutlar: Ana seviye/değer 56–72 px, kart başlıkları 18–20 px, gövde metni en az 15 px, etiketler en az 13 px. Projeksiyonda uzaktan okunacak.
- Sayılar ile birimler ayrı ağırlıkta yazılır: `203` kalın, `µg/m³` ince ve gri.

### İkonlar

Tek bir ince çizgili ikon seti (Lucide ya da Phosphor, 1,5 px). Emoji yok.

### Kanıt etiketi (ürünün imzası)

Ekrandaki **her sayının** yanında küçük bir etiket bulunur:

- `ÖLÇÜM`: resmi istasyon verisi
- `TAHMİN`: bizim modelimiz
- `MODEL`: dış hava modeli (Open-Meteo)
- `TEMSİLİ`: görsel amaçlı

Etiketler küçük, büyük harfli ve gri kenarlı olur. Üzerine gelince kaynağı ve tarihi gösteren bir ipucu açılır.

## 4. YAPILMAYACAKLAR (AI slop listesi)

- Mor-pembe ya da gökkuşağı gradyanlar, neon parıltı, her yere uygulanmış glassmorphism
- **Sahte etki kutuları:** "+%18 ekonomik çıktı", "−%22 emisyon" gibi rakamlar
- Radar ya da örümcek ağı grafikleri, anlamsız halka grafikler
- Stok avatarlar, profil fotoğrafları, "Hoş geldin Ahmet" metinleri
- Uydurma rakamlar. **Yalnızca aşağıdaki rakam listesini kullan.** Bilinmeyen değerler için `—` ya da `[tahmin bekleniyor]` yaz.
- Lorem ipsum, İngilizce arayüz metni
- Haritada mahalle bazında kirlilik ısı haritası. Böyle bir veri yok.
- Her kartın köşesinde gereksiz "…" menüleri ve süs ikonları

## 5. Ekranlar

### Ekran 1: Genel bakış (ana ekran)

```
┌ Üst bant ──────────────────────────────────────────────────────────────────┐
│ OVA logo │ Erzincan · 14 Aralık 2026 Pazar 16:00 │ tarih seçici │ 2B/3B │ Kurul raporu ↓ │
├─────┬──────────────────────────────────────────────────┬───────────────────┤
│ Menü│                                                  │ YARIN ERZİNCAN     │
│     │            3B ova haritası                       │ [seviye rengi]     │
│ Genel│   (kapak, 2 istasyon sütunu, kurum noktaları)    │ "Ova kapanıyor,    │
│ Proto│                                                  │  rüzgâr yok"       │
│ Takvim│                                                 │ 3 öneri            │
│ Kaynak│                                                 ├───────────────────┤
│     │                                                  │ 3 günlük görünüm   │
│     │                                                  │ (3 küçük gün kartı)│
│     │                                                  ├───────────────────┤
│     │                                                  │ Kurum durumu       │
│     │                                                  │ Okul·Sağlık·Belediye│
│     │                                                  │ ·Ulaşım·Muhtar     │
├─────┴──────────────────────────────────────────────────┴───────────────────┤
│ Alt şerit: Bugün ölçülen (2 istasyon) │ 2026'da aşım günü │ Protokol akışı (canlı liste) │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Sol menü:** Yalnızca 4 madde. Genel bakış, Protokol oynatıcı, Operasyon takvimi, Veri ve kaynaklar.
- **"Yarın Erzincan" kartı:** Sağ panelin üstünde, en büyük ve en renkli öğe. Seviye adı (ör. "Hassas"), tahmin değeri `TAHMİN` etiketiyle, nedeni (kapak yüksekliği ve rüzgâr), 3 öneri.
- **3 günlük görünüm:** Yarın, öbür gün ve sonraki gün. Her biri seviye rengi ve bir aralık içerir, örneğin `45–70 µg/m³ TAHMİN`. Değerler tasarımda `—` olarak kalır.
- **Kurum durumu:** 5 satır. Her satırda kurum adı, o seviyede yapılacak işin kısa özeti ve durumu (bekliyor / gönderildi / uygulandı).
- **Protokol akışı:** Zaman damgalı liste. Örnek: "16:00 Tahmin üretildi" → "16:30 Seviye onaylandı" → "17:00 57 okula bildirim gitti".

### Ekran 2: Protokol oynatıcı (demonun yıldızı)

Gerçek bir olayın yeniden oynatılması: **5–8 Aralık 2024.**

- **Altta geniş bir zaman çubuğu:** Oynat/duraklat düğmesi, gün ve saat işaretleri. Üzerinde iki çizgi: tahmin (kesikli) ve ölçüm (dolu). Ölçüm çizgisi zaman ilerledikçe çizilir.
- **Harita:** Kapak alçalır, kurum noktaları sırayla yanar (okullar → sağlık → hatlar → muhtarlar).
- **Sağ panel:** O anki seviye. "Bu seviyede devreye girenler" listesi, her önlemin maliyeti. **Önlem karnesi** tablosu: tarih / tahmin / ölçüm / alınan önlem / sonuç. Sonuç sütunu boş kalır ve üzerinde "pilotta ölçülecek" yazar.
- **Doruk anı:** 7 Aralık 2024'te merkez istasyonunun ölçtüğü **203 µg/m³** sütun olarak yükselir. Bu an büyük bir değerle vurgulanır.

### Ekran 3: Operasyon takvimi (belediye ekranı)

- **3 günlük takvim**, saat dilimli. Her gün seviye rengiyle başlık alır.
- **İş satırları:** Kazı, asfalt, yol yıkama, inşaat tozu önlemi, denetim ekibi, toplu taşıma. Her iş bir blok olarak görünür.
- **Öneri rozetleri:** Örnek: "Perşembe durgun → bu kazıyı cumartesiye kaydır", "Salı kuru → yol yıkamayı öne al". Kabul / reddet düğmeleri olur.
- **Küçük harita:** Seçili işin konumu, rüzgâr yönü oku ve rüzgâr altında kalan okul ve hastaneler.
- Demodaki işler gerçek iş takvimi değil. Her iş bloğunda `ÖRNEK GİRİŞ` etiketi bulunur.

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

- 3 ekran, 1920×1080, koyu cam paneller ve açık harita yer tutucusu
- Bileşenler tutarlı olmalı: aynı kart, etiket ve seviye rozeti stili
- Haritanın üstüne gelecek simgeler (okul, sağlık, durak, muhtarlık, istasyon) ayrı bir sette
- **[DOLDURULACAK]** Ürün adı kesinleşince logo

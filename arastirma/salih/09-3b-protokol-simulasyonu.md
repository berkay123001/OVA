# Protokolü 3B'de gerçek veriyle simüle etmek

14 Aralık 2026. Önceki: [08 – protokol tasarımı](08-protokol-tasarimi.md).

## Kural: işleyişi simüle et, sonucu değil

| Simüle edilebilir (veri var) | Simüle edilemez (veri yok) |
|---|---|
| Hangi hat, hangi durak, kim kaç metre uzakta | Ücretsiz ulaşım günü kaç kişinin arabayı bırakacağı |
| Hangi okul, hangi sağlık birimi, hangi mahalle bildirim alır | Önlemin kirliliği yüzde kaç düşüreceği |
| Bir önlemin günlük maliyeti (ücret × yolcu) | Kirliliğin kaynağı |
| O gün gerçekte ne ölçüldü (istasyon) | Mahalle bazında kirlilik |

Sağ sütundakiler simüle edilmez. Bunlar **önlem karnesinde ölçülür**.

## 1. Toplu taşıma: gerçek hatlarla yapılabilir ✅

### Veri durumu (kontrol edildi)

- **OSM'de Erzincan'ın hiç otobüs hattı yok** (yalnızca 1 durak). Açık veride hat yok.
- **Belediyenin resmi hat haritaları var:** [erzincan.bel.tr/sayfa/otobus-guzergahlari](https://erzincan.bel.tr/sayfa/otobus-guzergahlari) sayfasında 11 hat görseli. Güzergah kırmızı çizgiyle, duraklar siyah noktayla işaretli (ör. 4 ve 5 nolu hatlar).
- **Bütün hat görselleri aynı altlık harita** ("Erzincan İli Yerleşim Planı", 1/9.000) üzerine çizilmiş. Yani:
  1. Altlık bir kez OSM'ye göre konumlandırılır (4–6 kavşak eşlenir).
  2. Her görselden kırmızı pikseller renk eşiğiyle otomatik çıkarılır.
  3. Çıkan çizgi OSM yollarına oturtulur. 11 hat **resmi kaynaklı GeoJSON** olur.
  4. Duraklar (siyah noktalar) elle işaretlenir.
- **Ücret:** Halk otobüsü CanKart tam 37 TL, öğrenci 30,50 TL (Esnaf ve Sanatkârlar Odaları Birliği, 09.09.2026 tarihli, 16 sayılı karar; belediye sitesinde).
- **Yolcu sayısı:** Yalnızca eski bir rakam var: 2019'da yılda 11,4 milyon yolcu (bölge sorumlusunun beyanı, İHA, Ocak 2020). Günlük ortalaması yaklaşık 31 bin. **Güncel rakam CanKart sisteminden istenmeli.**

### 3B'de ne gösterilir

1. **Hatlar ve duraklar:** Resmi güzergahlar 3B haritada, durak noktalarıyla.
2. **Kapsama analizi:** Durağa 400 m içinde kalan binalar, okullar ve sağlık birimleri. Gerçek geometriyle hesaplanır, örneğin "okulların %X'i bir durağa 5 dakika yürüme mesafesinde".
3. **Alarm günü maliyeti:** Toplu taşımayı bir gün ücretsiz yapmanın kabaca maliyeti, günlük yolcu × 37 TL. 2019 rakamıyla yaklaşık 1,1 milyon TL. Rakam eski ve kart türleri karışık, sunumda bu açıkça belirtilmeli.
4. **Etki ölçümü:** Biniş artışı tahmin edilmez. CanKart verisiyle alarm günleri normal günlerle karşılaştırılır ve sonuç önlem karnesine girer.

**Dürüst not:** Kirliliğin kaynağını bilmediğimiz için toplu taşımanın havaya etkisi de bilinmiyor. Bu önlem Kurul'un seçebileceği seçeneklerden biri olarak sunulur, etkisini karne gösterir.

## 2. Diğer kurumlar

| Kurum | 3B'de ne görünür | Gerçek veri | Eksik |
|---|---|---|---|
| **Çevre İl Müdürlüğü** | İki istasyonun ölçüm sütunları, 7 Aralık 2024 tekrarı | Berkay'ın istasyon verisi | İstasyon koordinatları |
| **Milli Eğitim** | Turuncu seviyede okullar yanar. Karışım katmanının (kapağın) altında kalan okullar 3B'de görünür | OSM okulları (57), arazi verisi, Open-Meteo karışım katmanı | Resmi okul listesi (MEB) |
| **Sağlık** | Temiz hava noktaları ve gerçek yol ağı üzerinden yürüme mesafesi alanları | OSM: Mengücek Gazi Hastanesi, 2 aile sağlığı merkezi, eczaneler | OSM'de aile sağlığı merkezleri eksik. İl Sağlık Müdürlüğü listesi gerekli |
| **Belediye** | Yol yıkama aracının ana caddeler üzerindeki rotası, animasyonlu | OSM yol ağı (3.126 parça) | Araç hızı ve sayısı (belediyeden) |
| **Muhtarlar** | Alarm anında mahalleler sırayla "bildirim gitti" diye yanar | OSM'de 80 mahalle merkez noktası. Altlık haritada mahalle sınırları da var | Resmi mahalle sınırları, muhtar iletişim listesi |

## 3. Demo: "Protokol oynatıcı"

Zaman çubuğuyla **5–8 Aralık 2024** yeniden oynatılır:

1. **5 Aralık 16:00:** Geri testteki gerçek tahmin, seviye Turuncu.
2. **17:00:** Kurum katmanları sırayla yanar. Önce okullar, sonra sağlık birimleri, otobüs hatları ve muhtarlıklar.
3. **Gece:** Yol yıkama aracı rotada ilerler. Ova üstünde kapak alçalır.
4. **7 Aralık:** Merkez istasyonunun ölçtüğü 203 µg/m³ sütun olarak yükselir.
5. **Ekranın köşesinde:** O seviyede alınan önlemler ve maliyetleri.

Önlem karnesinde sonuç sütunu boş kalır. Bu boşluk "pilotta ölçülecek" olarak sunulur.

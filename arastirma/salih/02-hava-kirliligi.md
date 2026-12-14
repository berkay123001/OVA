# Hava kirliliği – "Ova Kapanı" (Erzincan)

## Sorun, kanıtlarıyla

- **Kara Rapor 2025** (Temiz Hava Hakkı Platformu, Ekim 2025, 2024 verisi): havası en kirli üç il sırasıyla **Iğdır, Erzincan, Kütahya**. 2024'te DSÖ kılavuz değerlerine göre havası temiz olan il yok.
- Türkiye'de PM2.5 yüzünden 2024'te **62.644** erken ölüm oldu. Ekonomik maliyet yılda yaklaşık **138 milyar dolar**, GSYH'nin yaklaşık %10'u.
- **Neden Erzincan:** Şehir dağlarla çevrili bir ovada ve **inversiyon katmanı alçak**. Kışın kalitesiz kömürle ısınma eklenince duman ovaya hapsoluyor. Doğalgaza geçişten sonra SO2 ve PM10 belirgin şekilde düştü (akademik çalışma). Diğer etkenler plansız kentleşme ve artan araç sayısı.
- **Ölçüm azlığı:** IQAir şehirde yalnızca birkaç istasyon gösteriyor ("Merkez" ve "Trafik"). Resmi liste sim.csb.gov.tr üzerinde.

## Canlı kanıt (14 Aralık 2026 sabahı, Open-Meteo tahmini)

| Saat | Yer sıcaklığı | 850 hPa (~300 m yukarısı) | Karışım katmanı | Rüzgâr |
|---|---|---|---|---|
| 14 Ara 00:00 | 1,2 °C | **3,4 °C** | **30 m** | 4,9 km/s |
| 15 Ara 06:00 | -1,3 °C | -0,1 °C | 30 m | 3,8 km/s |

- 300 m yukarısı yerden daha sıcak, yani **inversiyon var**. Karışım katmanı 30–35 m, duman yükselemiyor.
- PM2.5 tahmini 14–15 Aralık gecesi için **~31 µg/m³**. DSÖ'nün günlük sınırı 15 µg/m³. CAMS modeli kaba olduğu için gerçek değer genelde daha yüksek çıkar.
- **Açılış cümlesi önerisi:** *"Şu an bu salonun 300 metre üstü, sokaktan daha sıcak. Şehrin üstüne bir kapak kapandı."*

## Konsept

**Odak:** Kirliliği ölçmekten önce **inversiyon gecesini 24 saat önceden tahmin edip** belediyeyi harekete geçirmek.

### Demo akışı (yaklaşık 2 dakika)

1. Ova 3B arazi olarak açılır, çevredeki dağlar ve binalar görünür.
2. Saat kaydırıcısı akşama alınır, bacalardan duman yükselir ve ovanın üstüne yarı saydam bir **"inversiyon kapağı"** iner. Kapağın yüksekliğini gerçek veri (boundary_layer_height) belirler.
3. Duman kapağın altında birikir ve rüzgârla mahallelere yayılır. Okul ve hastanelerin üstü kırmızıya döner.
4. Panelde "Yarın 07:00'de kritik seviye" uyarısı çıkar ve altında aksiyonlar sıralanır: sabah toplu taşıma indirimi, kömür kullanan mahallelere SMS, okul bahçesi etkinliklerinin iptali.
5. "Doğalgaz dönüşümü" butonuna basılınca seçilen mahallelerin bacaları söner ve PM2.5 düşer. Bu, öncelik sıralaması için bir "ne olurdu" simülasyonu.

### Akıllı şehir bağlantısı
- Kartlı ödeme kullanan otobüslere düşük maliyetli PM2.5 sensörü takılırsa şehir **hareketli bir ölçüm ağına** dönüşür. Demoda sensörler simüle edilir, meteoroloji verisi gerçek gelir.
- İstenirse LLM her sabah halka ve belediyeye gidecek uyarı metnini üretir.

### Kim kullanır, kim öder
Belediye ve İl Çevre Müdürlüğü (B2G). Her ilin hazırladığı **Temiz Hava Eylem Planı'nın (THEP) dijital ikizi** olarak sunulabilir. Örnek THEP: Erzurum 2020–2024.

### Riskler
- Hangi binanın kömür yaktığına dair açık veri yok. Simüle edilip jüriye açıkça söylenmeli.
- Rakamlar model tahmini. Sunumda "tahmin" diye belirtilmeli.

## Kaynaklar

- [Diken – Kara Rapor: Havası temiz ilimiz yok](https://www.diken.com.tr/kara-rapor-havasi-temiz-ilimiz-yok/)
- [Gazete Oksijen – Kara Rapor 2025 en kirli iller](https://gazeteoksijen.com/surdurulebilir-yasam/turkiyede-temiz-hava-kalmadi-kara-rapor-2025-en-kirli-iller-aciklandi-yillik-maliyet-138-milyar-dolar-254210)
- [Gazete Kritik – En kirli 3 il](https://www.gazetekritik.com/yasam/kutahya-hava-kirliliginde-turkiyenin-en-kirli-3-ili-arasina-girdi/416238)
- [Forbes Türkiye – 138 milyar dolar maliyet](https://www.forbes.com.tr/surdurulebilirlik/turkiye-de-hava-kirliliginin-ekonomiye-maliyeti-yilda-138-milyar-dolar)
- [DergiPark – Erzincan'da doğalgaz ve hava kirliliği](https://dergipark.org.tr/en/download/article-file/225278)
- [DergiPark – Erzincan hava kirliliği yönetişimi](https://dergipark.org.tr/en/download/article-file/1559777)
- [Erzincan Çevre Durum Raporu 2020](https://webdosya.csb.gov.tr/db/ced/icerikler/2020_erz-ncan_-cdr-20210628105505.pdf)
- [Erzurum Temiz Hava Eylem Planı 2020–2024](https://webdosya.csb.gov.tr/db/erzurum/menu/thep-2020-2024_20201019103133.pdf)
- [IQAir – Erzincan](https://www.iqair.com/turkey/erzincan/erzincan)
- [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api)

# Veri denetimi: simülasyondaki hangi sayı neye dayanıyor?

14 Aralık 2026. Kural: **kaynağını gösteremediğimiz hiçbir sayı sunuma girmez.**

`web/` altındaki ilk sürüm (commit 9452437) hızlı bir iskelet olarak yazıldı ve içinde **dayanaksız varsayımlar var**. Aşağıdaki tablo bunları tek tek listeliyor.

## ✅ Gerçek veri (kaynak gösterilebilir)

| Ne | Kaynak | Not |
|---|---|---|
| Bina taban alanları (4.248), yollar, nehir | OpenStreetMap | OSM'de Erzincan eksik haritalanmış, gerçek bina sayısı daha fazla |
| Okul (57), sağlık (7), park (84), itfaiye (1), toplanma alanı (**0**) | OpenStreetMap | "OSM'de kayıtlı olan" diye sunulmalı |
| 1900'den bu yana M3.5+ 383 deprem | USGS FDSN kataloğu | |
| Aktif faylar, kayma hızı | GEM Global Active Faults | Fay adı yok. "KAF olası" etiketi bizim çıkarımımız (sağ yanal ve ≥10 mm/yıl) |
| Arazi yüksekliği | AWS Terrarium (SRTM tabanlı) | |
| Saatlik PM2.5/PM10/NO2/SO2, sıcaklık, karışım katmanı, rüzgâr | Open-Meteo (CAMS + tarihsel tahmin) | **Model** verisi, ~11 km. Ölçüm değil |
| ~~92 gün DSÖ aşımı~~, kış/yaz 2,3×, inversiyonlu gün +%40, akşam SO2 zirvesi | Yukarıdaki Open-Meteo verisinden **bizim hesabımız** | **Düzey olarak kullanılamaz:** model, istasyon ölçümünün 2–5 katı altında kalıyor (bkz. 06). Rakam için istasyon verisi (`veri/`, Berkay) kullanılmalı |

## ❌ Dayanaksız: kaldırılmalı ya da kaynaklı olanla değiştirilmeli

| Ne | Şu an nasıl yapılıyor | Sorun | Yerine |
|---|---|---|---|
| **Deprem şiddeti (MMI)** | `I = 1.68 + 1.5M − 2.5·log10(R)`, M7+ için R = KAF'a mesafe | Katsayıları ben seçtim, yayımlanmış bir bağıntı değil. 1939 için merkezde **X** veriyor, USGS ShakeMap **7,5** diyor | **USGS ShakeMap** ızgarası (aşağıda) |
| Bina yapım dönemi | %30 1992 öncesi, %35 1992–2007, %20 2007–2018, %15 2018 sonrası; binaya rastgele atanıyor | Dağılım uydurma | Bina bazında açık veri yok. Kaldır ya da TÜİK Bina Sayımı'ndaki il dağılımını **yalnızca toplam istatistik** olarak göster |
| Bina hasarı (yıkık/ağır/orta) | Kendi kırılganlık formülüm + rastgele | Yayımlanmış bir kırılganlık eğrisi değil | **Kaldır.** Yerine "hangi binalar hangi şiddet bölgesinde" (ShakeMap × OSM) göster |
| Kat sayısı | 4.241 binada türüne göre tahmin | Uydurma | Yalnızca görsel yükseklik. Hiçbir hesapta kullanılmamalı, "temsili" etiketi şart |
| Nüfus (~119 bin) | taban alanı × kat × 0,8 / 35 m² | Uydurma çarpanlar | TÜİK ADNKS: Erzincan il 2024 **241.239**, Merkez ilçe (2022) 166.181. Bina bazında dağıtılamaz |
| Barınak kapasitesi (okul 600, park 2.500), "90 bin kişi yer bulamıyor" | Uydurma kapasiteler | **Sunulamaz** | Yalnızca gerçek geometri: binaların en yakın açık alana / okula **mesafesi**. Kapasite için AFAD ölçütü bulunursa eklenir |
| Hava: mahalle bazında PM2.5 dağılımı | Konut yoğunluğu vekili + rüzgâr kaydırması | Uydurma uzamsal model | Şehir için tek gerçek değer göster. Uzamsal dağılım istenirse resmi istasyon verisi (sim.csb.gov.tr) gerekir |
| Doğalgaz senaryosu "%40 azalım" | Varsayım | Kaynaksız | DergiPark çalışmasındaki **ölçülmüş** önce/sonra PM10–SO2 değerleri okunup kullanılmalı (henüz okunmadı) |
| Okul 57/57 "VIII+ bölgede" | Uydurma MMI'dan | Yanlış | ShakeMap ile yeniden hesaplanır |

## Bulunan resmi kaynak: USGS ShakeMap Atlas v4

USGS her iki tarihî Erzincan depremi için şiddet ızgarası yayımlıyor (`grid.xml`: MMI, PGA, PGV, spektral ivme, **Vs30 zemin hızı**):

| Deprem | USGS kimliği | Erzincan merkezde MMI | Merkezde PGA | Haritadaki en yüksek MMI |
|---|---|---|---|---|
| 26.12.1939 M7.8 | iscgem902291 | **7,5** | %32 g | 7,9 |
| 13.03.1992 M6.7 | usp000547c | **8,3** | %62 g | 8,4 |

- 1939 ShakeMap'i "otomatik" (Atlas). Tarihî hasar raporları şehirde daha yüksek şiddet anlatır. Sunumda "USGS ShakeMap'e göre" diye kaynak verilmeli.
- **Vs30** sütunu, Gemini'nin önerdiği uydurma "ova 1,5×, yamaç 1,0×" zemin büyütme katsayılarının yerine kullanılabilecek gerçek bir zemin verisi.
- Bağlantılar: [1939 olay sayfası](https://earthquake.usgs.gov/earthquakes/eventpage/iscgem902291/shakemap), [1992 olay sayfası](https://earthquake.usgs.gov/earthquakes/eventpage/usp000547c/shakemap)

Türkiye'ye özgü şiddet–yer hareketi bağıntısı gerekirse: Bilal & Askan (2014), *Relationships between Felt Intensity and Recorded Ground-Motion Parameters for Turkey*, BSSA 104:484–496. [METU](https://avesis.metu.edu.tr/yayin/1d1468a0-1184-4cfd-ab9d-ae0f1edb895f/relationships-between-felt-intensity-and-recorded-ground-motion-parameters-for-turkey) (katsayılar henüz okunmadı).

## Yedisu sismik boşluğu (doğrulandı)

Kuzey Anadolu Fayı'nın Yedisu segmenti **18 Temmuz 1784**'ten beri kırılmadı ve sismik boşluk kabul ediliyor. Hendek çalışması gelecekte yaklaşık **Mw 7,2** olası bir deprem öngörüyor (J. Seismology 2017). 2013 tahminine göre biriken kayma açığı yaklaşık 2,67 m. Gemini'nin bu bilgisi doğru. [J. Seismology](https://doi.org/10.1007/s10950-017-9673-1), [Wikipedia: 1784 Erzincan](https://en.wikipedia.org/wiki/1784_Erzincan_earthquake)

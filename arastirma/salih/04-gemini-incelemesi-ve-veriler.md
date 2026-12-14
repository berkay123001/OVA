# Gemini sohbetinin incelemesi ve veriden çıkan somut rakamlar

14 Aralık 2026. Kaynak: takımın Gemini sohbeti ("Erzincan Akıllı Şehir Simülasyonu", PDF).

## 1. Referans doğrulaması: sunuma yalnızca ✅ olanları koyun

Gemini önce "canlı literatür taraması yapmadım" dedi, sonra makale listesi verdi. Tek tek aradım:

| Gemini'nin verdiği | Durum | Doğrusu / not |
|---|---|---|
| Teutscher ve ark. 2025, *A Digital Urban Twin Enabling Interactive Pollution Predictions and Enhanced Planning*, arXiv:2502.13746 | ✅ Gerçek | Building and Environment 281 (2025) olarak yayımlandı. OpenLB (Lattice Boltzmann) + canlı meteoroloji + OSM geometrisi. [arXiv](https://arxiv.org/pdf/2502.13746) |
| Li ve ark., *ContAQT: …Multi-Pollutant Air Quality Data Accessible*, ACM CHI 2026 | ✅ Gerçek | Georgia Tech. Tek AQI sayısı yerine çoklu kirletici keşfi. [proje](https://informalscience.org/?p=69757) |
| "Stuttgart basin", ACP 24, 10617 (2024) | ⚠️ Gerçek ama **yanlış özetlenmiş** | Doğru başlık: Zhang ve ark., *Aerosol composition, air quality, and boundary layer dynamics in the urban background of Stuttgart in winter*. "2 yıllık PM10 + ERA5" değil, bir **kış kampanyası** ve PALM-4U simülasyonu. İşimize yarayan bulgu: durgun hava aerosol biriktiriyor ve **model, ölçümün ~4,5 katı altında kalıyor**. Bu, bizim "CAMS düşük gösterir" uyarımızı destekliyor. [ACP](https://acp.copernicus.org/articles/24/10617/2024/) |
| Yue ve ark., *AirPollutionViz*, J. Visualization 27(2):215–233 (2024) | ✅ Gerçek | [Springer](https://link.springer.com/10.1007/s12650-024-00958-2) |
| *Explainable AI for Urban Air Quality Forecasting: Integrating Satellite, Traffic, and IoT…*, TechRxiv 2025, DOI 10.36227/… | ❌ **Bulunamadı** | Kullanmayın. Yerine (henüz okumadım, kontrol edin): İTÜ'nün Boğaz köprüsü koridoru için çok yöntemli XAI çalışması, MDPI *Atmosphere*. [İTÜ](https://research.itu.edu.tr/en/publications/multi-method-explainable-ai-framework-for-quantifying-traffic-and/) |
| Chen ve ark., Cornell "Manhattan hava kalitesi dijital ikizi" | ⚠️ Kısmen | Cornell'in Manhattan dijital ikizi gerçek, ama **CO2** üzerine (PM için "gelecek iş" diyorlar). Katmanlı mimari örneği olarak anılabilir. [Cornell Chronicle](https://news.cornell.edu/node/333464) |

## 2. Gemini'nin önerilerinden alınacaklar

Arayüzden kazanma fikri doğru. Uygulamada **zaten olanlar**: 3B ova ve arazi, inversiyon kapağı, zaman çubuğu, "ne olurdu" doğalgaz kaydırıcısı, koyu tema ve buzlu cam paneller.

Sırayla eklenebilecekler (etki/efor):

1. **Dikey kesit şeridi.** Munzur–ova–Keşiş profili ve kapak çizgisi, zamanla senkron. (Teutscher 2025'in kesit görünümüne dayanıyor.)
2. **Çoklu kirletici seçici (PM2.5 / SO2 / NO2).** Veri zaten indirildi (ContAQT, CHI 2026).
3. **Mahalle faktör kartı.** "Bu hücre neden kirli?": kapak yüksekliği, konut yoğunluğu, rüzgâr. Kutu modelinden türetilebilir. Bunu "SHAP" diye adlandırmayın, çünkü bir ML modeli yok.
4. **Algısal renk skalası** (magma/inferno). Renk körü dostu.
5. **Yönetici / vatandaş merceği.** Tek düğme.
6. **Sinematik sahneler** (`flyTo` ön ayarları). Demoda elle sürükleme riskini sıfırlar.

**Dikkat:** Gemini'nin "ova tabanı 1,5×, geçiş 1,2×" zemin büyütme katsayıları **uydurma**. Yerine USGS ShakeMap'teki Vs30 kullanılabilir. "Yedisu segmenti 1784'ten beri kırılmadı" bilgisi ise **doğrulandı** (bkz. 05).

## 3. Kendi verimizden çıkan somut rakamlar (Open-Meteo/CAMS modeli, Erzincan merkez)

Dönem 1 Kasım 2024 – 14 Aralık 2026 (774 gün):

- **92 gün** günlük PM2.5 DSÖ sınırının (15 µg/m³) üstünde.
- Kış PM2.5 ortalaması **yazın 2,3 katı** (12,2'ye karşı 5,4 µg/m³).
- ≥6 saat inversiyon yaşanan kış günlerinde PM2.5 **%40 daha yüksek** (12,7'ye karşı 9,1 µg/m³). Bu tür 246 gün var.
- **Kömür izi:** Kış SO2'si yazın 6–8 katı ve akşam 20–22 arasında zirve yapıyor. Kışın PM2.5 22:00'de 18,5, öğlen 8,1 µg/m³. Gemini'nin "akşam SO2 sıçraması = katı yakıt" iddiası veride görülüyor.
- **14 Aralık 2026 gecesi (bugün):** yer −0,3 °C, ~300 m yukarısı +0,5 °C, karışım katmanı 65 m, PM2.5 tahmini 31 µg/m³.

**Uyarı:** CAMS ~11 km çözünürlüklü bir model. Sobadan kaynaklanan yerel kirliliği düşük gösterir (Stuttgart çalışmasında model ölçümün 4,5 katı altında kalıyordu). Kara Rapor'un "en kirli 2. il" sıralaması resmi istasyon ölçümlerine dayanıyor. Resmi istasyon verisi sim.csb.gov.tr → İstasyon Veri İndirme ekranından Excel olarak **elle** indirilebilir. **Takımdan biri bunu yapabilir.**

## 4. Deprem verisinden

- USGS: Erzincan ±180 km'de 1900'den bu yana M3.5+ **383 deprem**. En büyükleri: **1939-12-26 M7.8** (Erzincan'ın 20 km KKD'su), 1949 M6.8 (Yedisu), **1992-03-13 M6.7**, 1971 M6.6 (Bingöl), 2003 M6.4 (Bingöl).
- GEM: bölgede 31 aktif fay parçası. Kayma hızı ≥10 mm/yıl olan sağ yanal faylar Kuzey Anadolu Fay Zonu olarak işaretlendi.
- OSM'de Erzincan için **0 resmi toplanma alanı** var, 84 park/açık alan ve 57 okul var.
- ~~Simülasyonda 1939 tekrarı: merkezde şiddet X, okulların 57/57'si VIII+, kış gecesi ~90 bin kişi yer bulamıyor.~~ **SUNULAMAZ:** uydurma şiddet formülü ve kapasite varsayımlarından geliyor. USGS ShakeMap'e göre 1939'da merkezdeki şiddet **7,5**. Ayrıntı: [05-veri-denetimi.md](05-veri-denetimi.md)

# Jüri soruları ve kısa cevaplar

**Ortak test düzeni:** Aşağıdaki performans sayıları Berkay'ın geri testinden geliyor (`arastirma/berkay/1600-protokol-ve-karar-olcumleri.md`, `arastirma/berkay/timesfm/SONUCLAR.md`).
- **Dönem:** 1 Ocak 2025 – 13 Aralık 2026.
- **İstasyon:** Erzincan merkez istasyonu (TR240141).
- **Gün sayısı:** Ertesi gün tahmini için en az 18 saati ölçülmüş 653 gün.
- **Karar anı:** Her gün 16:00. O anda elde olmayan hiçbir veri kullanılmadı. Hava tahminleri o saatten en az 17 saat önce yayımlanmış tahminlerden alındı.
- **Eğitim:** Her ay yalnızca o aydan önceki verilerle yeniden eğitildi (yürüyen pencere).

**1. Belediye bunu neden kullansın?**
- Merkez istasyonda 24 saatlik ortalama PM10, 2023'te 127, 2024'te 95, 2025'te 111 gün 50 µg/m³'ü aştı.
- Pilot öncesi bir simülasyonda toz çıkaran işi üç günün en temizine koymak, kirli güne denk gelen işi 165'ten 99'a indirdi (yaklaşık %40).
- Bunu belediyenin mevcut iş programı içinde öneriyoruz; uygulanabilirliği belediyeyle teyit edilecek.

**2. %40 azalma nasıl hesaplandı?**
- **Varsayım:** Her gün bir toz çıkaran iş ertesi güne planlı.
- **Sabit takvim:** İş hep planlandığı gün yapılır.
- **Model:** İş, ertesi üç günden tahmini en düşük güne taşınır.
- **Ölçüt:** İşin yapıldığı günün gerçekleşen 24 saatlik ortalama PM10 değeri 50'yi aştı mı?
- **Sonuç (640 karar günü):** Sabit takvimde 165 iş kirli güne denk geldi, modelle 99. Geleceği bilseydik alt sınır 73 olurdu.
- **Yıllara ayrı bakınca:** 2025'te 107'den 72'ye, 2026'da 58'den 27'ye düştü.
- **Sınırı:** Bu bir simülasyon; Erzincan Belediyesi'nin gerçek iş programıyla denenmedi. İşi bu kadar sık taşımak (640 günün 357'sinde) gerçekte zor olabilir. Daha temkinli kural, yani yalnızca fark 10 birimden büyükse taşımak, 120 taşımayla 113'e indiriyor.

**3. Tahmin ne kadar isabetli?**
- **Ölçüt:** Ortalama mutlak hata (MAE).
- **Sonuç:** Ertesi günün 24 saatlik ortalama PM10 değerinde 653 günde 8,8 µg/m³.
- **Karşılaştırma:** Aynı günlerde "yarın son 24 saat gibi olur" diyen basit yöntem 14,2 µg/m³.
- **Olası aralık:** Model her tahminle "%80 olası aralık" veriyor. Gerçek değer bu aralığın içine 653 günün %80,6'sında düştü. Hedef %80'di.

**4. Tahmin yanlış çıkarsa ne olur?**
Bu bir karar destek önerisi; son kararı belediye verir. Tahmin yanlışsa iş, planlanandan daha kirli bir güne de taşınabilir ya da taşımanın bir maliyeti olabilir. Bu yüzden her tahminle bir olasılık ve aralık gösteriyoruz. Fark küçükse işin yerinde kalmasını öneren temkinli kuralı da sunuyoruz.

**5. Ani kirlenmeyi yakalıyor mu?**
Kısmen.
- 2025–2026'da, saat 16:00'da son 24 saat temizken ertesi gün sınırın aşıldığı 72 gün var. Model bunların 27'sini önceden uyardı (%38).
- Aynı sayıda alarm hakkıyla basit yöntemler 0 ile 12 arasında yakaladı.
- Sürpriz günlerin yarıdan fazlası hâlâ kaçıyor. Bu yüzden ürün bir "alarm sistemi" değil, "işi hangi güne koyalım" aracı.

**6. Veri nereden geliyor?**
- Bakanlığın Sürekli İzleme Merkezi'ndeki (sim.csb.gov.tr) iki resmî istasyonun ölçümleri.
- Open-Meteo'nun geçmişte yayımlanmış hava tahmini arşivi.
- Open-Meteo'nun ücretsiz kullanımı ticari olmayan kullanım içindir. Ürün belediye hizmetine dönüşürse kullanım koşulları ve olası ücret ayrıca ele alınır.

**7. Rakibiniz kim? NEFES bunu yapmıyor mu?**
- Erzincan'da Bakanlığın NEFES sistemi var. İl Müdürlüğü'nün Çevre Durum Raporu NEFES'i anlatıyor, Erzincan'ın 3B haritasını veriyor; sistemde sınır aşımı uyarısı da bulunuyor ([Erzincan ÇDR](https://webdosya.csb.gov.tr/db/erzincan/icerikler/erzincan-cevre-ve-sehircilik-il-mudurlugu-20250528091643.pdf#page=23)).
- Biz NEFES'in yerine geçmiyoruz. Bizim katkımız, her gün 16:00'da üç günlük tahmini belediyenin toz çıkaran işlerinin planına bağlamak.
- NEFES'in böyle bir günlük iş planı önerisi verdiğini gösteren bir kaynak yok.

**8. Neden Erzincan?**
- Ana gerekçemiz resmî ölçüm: merkez istasyonda 2023–2025 boyunca her yıl 95–127 gün 50 µg/m³'ü aşan 24 saatlik ortalama PM10.
- Temiz Hava Hakkı Platformu'nun Kara Rapor 2025'ini aktaran haberler Erzincan'ı Iğdır'dan sonra ikinci sırada veriyor ([Gazete Oksijen](https://gazeteoksijen.com/surdurulebilir-yasam/turkiyede-temiz-hava-kalmadi-kara-rapor-2025-en-kirli-iller-aciklandi-yillik-maliyet-138-milyar-dolar-254210)).
- Sıralamanın hangi kirleticiye göre yapıldığı raporun tablosundan kontrol edilene kadar "en kirli ikinci il" denmez; ana gerekçe resmî ölçümdür.

**9. Kirliliğin kaynağı ne?**
- İki istasyonun verisinden kesin söylenemez; iddia etmiyoruz.
- Trafik istasyonunda 2024'ten beri iri toz (PM10 − PM2.5) yaklaşık üç katına çıkmış; nedeni bilinmiyor.
- Bu yüzden başlık sayılarını merkez istasyondan veriyoruz.

**10. Bu önlemleri kim uygulayacak, yetkisi var mı?**
- **İş takvimi:** Belediyenin kendi iş programı (5393 sayılı Kanun, md. 14).
- **Kömür denetimi:** Yetki İl Müdürlüğü'nde; belediyeler Bakanlıktan yetki devriyle denetleyebiliyor (2024'te 164 belediye).
- **Yakma saati gibi kısıtlamalar:** İl Mahalli Çevre Kurulu'nun yetkisinde.
- **Okul ve bilgilendirme önlemleri:** Bizim önerimiz; Millî Eğitim ve belediyeyle birlikte uygulanır.

Ayrıntılar ve kaynaklar: `dayanaklar.md`.

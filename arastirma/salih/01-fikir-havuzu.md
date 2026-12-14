# Fikir havuzu

Ölçüt: 3B haritada güçlü görünsün, şehre özgü olsun, 12 saatte demo bitsin, jüriye tek cümleyle satılsın.

## Puanlama (Erzincan için yapılan araştırmaya göre)

| Fikir | Güncel kanıt | 3B'de görünürlük | Yerel etki | 12 saatte biter mi |
|---|---|---|---|---|
| Hava kirliliği – "Ova Kapanı" | Kara Rapor 2025: en kirli 2. il | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐⭐ |
| Deprem dijital ikizi | Riskli mahalleler Meclis'te, Yedisu Fayı uyarıları | ⭐⭐⭐ | ⭐⭐⭐ | ⭐⭐ |
| Kar ve kış ulaşımı | Geçitler kapanıyor, kırsala paletli ambulans | ⭐⭐⭐ | ⭐⭐ | ⭐⭐⭐ |
| Kuraklık ve su | Göyne Barajı %10'un altında (Eylül 2025) | ⭐ | ⭐⭐ | ⭐⭐ |
| Çatı güneş potansiyeli | (şehre özgü bir sorun kaydı yok) | ⭐⭐ | ⭐ | ⭐⭐⭐ |
| İliç maden faciası | Dava sürüyor | ⭐⭐ | Siyasi risk, **önerilmez** | ⭐ |

## Fikirlerin kısa tarifi

### 1. Hava kirliliği – "Ova Kapanı"
Ayrıntısı `02-hava-kirliligi.md` içinde. İnversiyon gecesini 24 saat önceden tahmin edip belediyeye aksiyon listesi veren 3B hava dijital ikizi.

### 2. Deprem dijital ikizi – "Erzincan Ayakta"
- Binalar yaş ve kat sayısına göre risk rengine boyanır, deprem dalgası yayılır, yollar kapanır.
- Ambulans ve itfaiye için alternatif rota çizilir, toplanma alanlarının doluluğu canlı gösterilir.
- Bonus: LLM, dağınık ihbar mesajlarını (konum, ihtiyaç, aciliyet) ayrıştırıp haritaya nokta olarak düşürür.
- **Farklılaştırıcı açı: "Kışın deprem".** 1939 depremi 27 Aralık gecesi, 1992 depremi 13 Mart'ta oldu (bu tarihleri kaynaktan doğrulamadım). Açık toplanma alanları kışın kullanılamaz, geçitler kapanınca dış yardım gecikir.
- Boşluk: AFAD toplanma alanlarının indirilebilir açık verisi yok, yalnızca e-Devlet'te tek tek sorgulanabiliyor.

### 3. Kar ve kış ulaşımı – "Kış Kalkanı"
- 3B arazide eğimli ve yüksek yollar buzlanma riskine göre boyanır.
- Kar küreme ve tuzlama araçlarına öncelik sırası ve rota verilir.
- **Bu, takımın README'deki konusuyla (Elazığ karla mücadele) aynı fikir.**

### 4. Çatı güneş potansiyeli
Çatılar aldıkları güneşe göre boyanır, binaya tıklayınca yıllık kWh ve TL tasarrufu çıkar. Teknik olarak en garanti fikir, ama şehre özgü bir derdi yok.

### 5. İhbar haritası – "Enkaz Altı Değil, Haritada"
SMS, WhatsApp ve form mesajlarını LLM ile sınıflandırıp afet sonrası ihtiyaç haritası çıkarır. Diğer fikirlere modül olarak eklenebilir.

## Yurt dışında kazanan benzer projeler (önceki sohbetten)

- **İBB Dijital İkiz (2025 CEB Ödülü).** Afet yardım planlaması için dijital ikiz. Pitch'e "Avrupa'da ödül alan model" diye referans verilebilir. [unjobs](https://unjobs.org/channels/K2MFfd7gKUPhg68Nci9CbAR0WZ93/saQmCFVKoJA)
- **KYOTO PLATEAU HACK (Aralık 2025).** "INFERNO CITY", Kyoto'nun 3B modelinde yangın yayılımını oyunlaştırıyor. Ders: oyunlaştırma jüriyi etkiliyor. [mlit](https://www.mlit.go.jp/plateau/journal/j0103/)
- **HackPSU Bahar 2026, 1.lik – HomeBound.** Tehlikeli bölgeleri canlı gösterip en güvenli tahliye rotasını veriyor. [linkedin](https://my.linkedin.com/in/dnishaidn)
- **Aggie Hacks 2025, 1.lik.** Akıllı şehrin yapay zekâ kriz beyni: sahte paylaşım filtresi ve önceden üretilen müdahale planı. [gsm.ucdavis.edu](https://gsm.ucdavis.edu/blog/we-built-ai-outsmart-disasters-and-it-actually-worked)
- **Dublin Urban Tech Challenge – DTER.** İtfaiye için acil müdahale dijital ikizi. [bentley](https://www.bentley.com/en/blog/open-data-open-minds-dublins-urban-tech-challenge-draws-a-blueprint-for-a-smarter-city/)

**Kazananlarda ortak olanlar:** tek bir çarpıcı sayı, 3B ve canlı simülasyon, LLM katmanı ve gerçek bir kuruma (belediye, AFAD) bağlanan B2G modeli.

## Pitch iskeleti (hangi fikir seçilirse)

1. Sorun (30 sn): gerçek bir hikâye, ardından tek bir rakam
2. Çözüm (1 dk): tek cümle
3. Canlı demo (2 dk)
4. Kim kullanır, kim öder: belediye, valilik, AFAD (B2G)
5. Kapanış: "<şehir>'den başlayıp tüm bölgeye"

**Bağlam:** Bakanlığın eylem planına göre 81 il 2026 sonuna kadar akıllı şehir yol haritası hazırlayacak ve her belediyede akıllı şehir birimi kurulacak. Sunumda "yol haritasının ilk modülü" denebilir. [AA](https://www.aa.com.tr/tr/ekonomi/bakan-kurumdan-akilli-sehirler-stratejisi-ve-eylem-plani-paylasimi/4061887)

## Erzincan araştırma kaynakları

- [Erzincan Net – Riskli mahalleler Meclis'te](https://www.erzincannet.com/erzincanin-depremde-riskli-mahalleleri-mecliste-hangi-mahalleler-riskli)
- [Erzincan Net – Fiziki deprem hazırlığı](https://www.erzincannet.com/erzincan-fiziki-olarak-depreme-hazirlaniyor-neler-degisiyor)
- [Haber Erzincan – Kentsel dönüşüm](https://www.habererzincan.com/kentsel-donusum-icin-yeni-adim/)
- [Ajans Erzincan – Erzincan bir akıllı şehir mi?](https://www.ajanserzincan.com/erzincan-bir-akilli-sehir-mi)
- [Habertürk – Paletli ambulans](https://www.haberturk.com/erzincan-haberleri/40642717-erzincanda-saglik-ekipleri-kisin-kirsaldaki-hastalara-paletli-ambulanslarla-ulasiyor)
- [Habertürk – Geçitlerde karla mücadele](https://www.haberturk.com/erzincan-haberleri/115938139-erzincan-beyaza-burundu-gecitlerde-karla-mucadele-seferberligi)
- [Habertürk – Kış trafik tedbirleri](https://www.haberturk.com/erzincan-haberleri/115446868-erzincanda-kis-trafik-tedbirleri-masaya-yatirildi)
- [Karar – Göyne Barajı %10'un altında](https://www.karar.com/sehir-haberleri/erzincandaki-goyne-baraji-alarm-veriyor-seviye-yuzde-10un-altinda-1990201)
- [GZT – AFAD toplanma alanı sorgulama](https://www.gzt.com/gundem/afad-31-bin-afet-toplanma-alani-belirledi-toplanma-alani-e-devlet-uzerinden-nasil-sorgulanir-2042942)
- [IGGE – Erzincan toplanma alanları erişilebilirlik makalesi](https://dergipark.org.tr/tr/pub/igge/article/1633902)
- [bianet – Çöpler Altın Madeni](https://bianet.org/etiket/copler-altin-madeni-104179)

**Not:** Yerel haber sitelerindeki bazı rakamlar (ör. "~5.000 riskli konut") tek kaynaklı ve doğrulanmadı. Sunumda kullanmadan önce resmi kaynakla kontrol edilmeli.

<p align="center">
  <img src="docs/gorsel/banner.svg" alt="OVA · Erzincan için yarının havası, bugünden" width="100%">
</p>

<p align="center">
  <b>Erzincan için 3 günlük hava kirliliği (PM10) tahmini ve açık hava iş planlayıcısı.</b><br>
  Her gün saat 16:00'da, önümüzdeki üç günün hangisinin temiz kalacağını söyler; toz çıkaran işi o güne koymanı önerir.
</p>

<p align="center">
  <img alt="Veri" src="https://img.shields.io/badge/veri-resm%C3%AE%20%C3%B6l%C3%A7%C3%BCm%20%C2%B7%202%20istasyon-1F2A2A?style=flat-square">
  <img alt="Sınama" src="https://img.shields.io/badge/s%C4%B1nama-653%20g%C3%BCn%20%C2%B7%2024%20ayl%C4%B1k%20dilim-1F2A2A?style=flat-square">
  <img alt="Hata" src="https://img.shields.io/badge/ortalama%20hata-8%2C8%20%C2%B5g%2Fm%C2%B3-FF7E00?style=flat-square">
  <img alt="Karar saati" src="https://img.shields.io/badge/karar%20saati-16%3A00-FF7E00?style=flat-square">
</p>

<p align="center">
  <img src="docs/gorsel/uygulama.gif" alt="OVA uygulaması: özet, harita, plan, asistan ve kanıt ekranları" width="92%">
</p>

<p align="center"><sub>Hackathon'26 · Takım 10 · APEX · GDG on Campus Erzincan Binali Yıldırım Üniversitesi · 14 Aralık 2026</sub></p>

---

## Sorun: ova bir kap, kışın üstü kapanıyor

Erzincan dağlarla çevrili bir ovada. Kışın soğuk hava tabana çöküyor, üstünde bir **kapak** (inversiyon) oluşuyor ve şehrin çıkardığı her şey o kapağın altında birikiyor. Sorun şu: kapak kapanmadan bir gün önce hava **temiz görünüyor**. Ölçüme bakan biri ertesi günü göremiyor.

## Gerçek olay: 1 Aralık 2024

<p align="center">
  <img src="docs/gorsel/aralik-2024.gif" alt="Aralık 2024: 1 Aralık 16:00'da son 24 saat ortalaması 35 iken model ertesi gün için %67 aşım ihtimali verdi; ertesi gün ortalaması 99 oldu" width="92%">
</p>

1 Aralık 2024, saat 16:00. Son 24 saatin ortalaması **35 µg/m³**, yani yasal sınırın (50) altında. O andaki bilgiyle çalışan model ertesi gün için **%67 aşım ihtimali** verdi. Ertesi günün ortalaması **99** çıktı, sonraki hafta 186'ya kadar yükseldi.

Bu grafik sonradan uydurulmuş bir örnek değil: çizgi resmî istasyon ölçümü, yazı da modelin o gün yalnızca o saate kadarki veriyle ürettiği çıktı.

## Ne kadar güvenilir?

Tüm sayılar, modelin hiç görmediği günlerde sınandı (aylık kayan pencere, 24 dilim, 653 gün, ana istasyon, ertesi gün tahmini).

| Soru | Sonuç |
|---|---|
| Ortalama hata | **8,8 µg/m³** · "yarın da bugünkü gibi olur" demek: 14,2 |
| Model "**%80 ve üstü** ihtimalle aşılır" dediğinde | 73 günün **68'inde** gerçekten aşıldı (%93) |
| Model "**temiz**" dediğinde (ihtimal %20 altı) | 415 günün %94'ü temiz geçti |
| Aynı soru, sadece **kışın** | Model "temiz" dediğinde %90 temiz · rastgele bir kış günü %58 |
| İş planlama benzetimi (640 karar günü) | Kirli güne denk gelen iş **165 → 99** · geleceği bilsek en iyi: 73 |

<p align="center">
  <img src="sunum/grafikler/1-hata.png" width="49%" alt="Tahmin hatası karşılaştırması">
  <img src="sunum/grafikler/2-guvenilirlik.png" width="49%" alt="Model ihtimal dediğinde gerçekte ne oldu">
</p>
<p align="center">
  <img src="sunum/grafikler/4-is-planlama.png" width="49%" alt="İş planlama benzetimi">
  <img src="sunum/grafikler/5-gun-ici.png" width="49%" alt="Gün içi temiz pencere">
</p>

### Günün tipi: kapak açık mı, kapalı mı?

Sadece hava durumuna bakan üç basit kural, kış günlerini üç tipe ayırıyor (338 kış günü):

| Gün tipi | Kural | Gün | Sınırın aşıldığı gün oranı |
|---|---|---|---|
| Yağışlı | o gün yağış var | 112 | **%18** |
| Ara | ikisi de değil | 108 | **%34** |
| Kuru ve kapalı | en az 3 gündür yağış yok, karışım yüksekliği 300 m altında | 118 | **%80** |

Kurallar verinin ilk yarısında yazıldı, ikinci yarısında da tuttu (kuru ve kapalı günlerde %77 → %83). Kuru ve kapalı bir günde bile gün içinde temiz pencere var: saatlik ortalama sabah 10:00'da 97, öğleden sonra 16:00'da 52, akşam 21:00'de 113.

## Nasıl çalışıyor?

```mermaid
flowchart LR
    A["sim.csb.gov.tr<br/>saatlik resmî ölçüm"] --> C
    B["Open-Meteo<br/>hava tahmini"] --> C
    C["model/update_daily.py<br/>16:00 kararı"] --> D["web/data/*.json"]
    D --> E["web/uygulama.html<br/>3B şehir + plan"]
    D --> F["model/asistan_servis.py<br/>dil modeli asistanı"]
    F --> E
```

- **Veri:** Çevre Bakanlığı'nın iki istasyonunun saatlik ölçümü (2023'ten bugüne) ve Open-Meteo hava tahmini. İkisi de açık ve ücretsiz.
- **Model:** iki gradyan artırmalı ağaç modeli ile bir doğrusal modelin karışımı; aşım ihtimali ayrı bir sınıflandırıcıdan gelir ve gerçek sonuçlara göre ayarlanır. Eğitilmiş modeller repoda: `model/artifacts/models_production/`.
- **16:00 kuralı:** model, karar saatinden sonraki hiçbir bilgiyi kullanmaz. Bu, eğitim kodunda otomatik denetlenir; sınama sonuçları da bu kuralla üretildi.
- **Asistan:** yalnızca modelin ürettiği sayılar ve iş listesiyle konuşur. Veride olmayan bir şey sorulursa "bu bilgi elimde yok" der.

## Çalıştır

```bash
# 1) Arayüz
cd web && python3 -m http.server 8766
# tarayıcıda: http://localhost:8766/      (zayıf bilgisayar: ?hafif=1)

# 2) Tahmini güncelle (ölçümü ve hava tahminini çeker, modeli çalıştırır)
python model/update_daily.py

# 3) Asistan (isteğe bağlı; anahtar olmadan arayüz hazır metinle çalışır)
export META_API_KEY=...        # ya da anahtarı ~/.ova_meta_anahtar dosyasına koy
python3 model/asistan_servis.py
```

Gerekenler: Python 3.12, `pandas`, `numpy`, `scikit-learn` 1.6, `scipy`, `joblib`, `requests`. Arayüz için kurulum yok; Three.js `web/vendor/` içinde.

Not: sim.csb.gov.tr yurt dışı adreslerinden açılmıyor. Ağ yoksa güncelleme komutu son geçerli tahmini bozmadan bırakır.

## Ekranlar

| Ekran | Ne gösterir |
|---|---|
| **Özet** | Önümüzdeki üç gün: tahmin, aşım ihtimali, en temiz gün |
| **Harita** | 3B Erzincan maketi, iş noktaları, hassas yerler (okul, hastane) |
| **Plan** | İş listesi; her iş için önerilen gün ve saat, neden o gün |
| **Asistan** | Tahmine ve iş listesine dayanarak soru yanıtlar |
| **Kanıt** | Bu sayfadaki sınama sonuçlarının grafikleri |
| **Gerçek olay** (`kapak.html`) | Aralık 2024'ü gün gün oynatır: ölçüm, hava ve OVA'nın her gün 16:00'da verdiği karar |
| **Deneme modu** | Değerleri elle değiştirip önerinin nasıl değiştiğini görürsün |
| **Deney masası** | Eşikleri ve koşulları oynatıp sonucun nasıl değiştiğine bakarsın |
| **Model mi, sen mi?** | Geçmiş bir günü sen tahmin edersin, modelle yarışırsın |
| **Rapor / PDF** | Günün kararını tek sayfa rapor olarak verir |

## Dürüst sınırlar

- Şehirde **iki istasyon** var ve aralarında 400 m mesafe bulunuyor. Mahalle mahalle kirlilik haritası çıkaramıyoruz; haritadaki değer şehir geneli içindir.
- Karışım yüksekliği ölçüm değil, hava modelinin tahminidir.
- İş listesi örnektir; gerçek belediye iş programı değildir. İş planlama sonucu bir benzetimdir.
- İşi temiz güne taşımanın havayı ne kadar temizlediğini **ölçmedik**. Ölçtüğümüz şey, işin kirli güne denk gelme sayısıdır.
- Kirliliğin hangi yönden ya da hangi kaynaktan geldiğini aradık; bulgu rüzgâr dönüşü sınamasını geçemedi. Bu yüzden **kaynak tespiti iddia etmiyoruz**. Ayrıntı: `model/kaynak_yonu.py`.

## Repo haritası

| Klasör | İçerik |
|---|---|
| `model/` | Veri indirme, özellik üretimi, eğitim, sınama, günlük güncelleme, asistan servisi |
| `model/artifacts/models_production/` | Eğitilmiş üretim modelleri |
| `web/` | Arayüz: `uygulama.html` (ana uygulama), `maket.html` (3B maket), `web/data/*.json` (modelin çıktıları). Sayfa listesi: [`web/README.md`](web/README.md) |
| `sunum/` | Sunum dosyası ve grafikler |
| `sunum-video/` | Tanıtım videosu: [`ova-tanitim.mp4`](sunum-video/ova-tanitim.mp4) |
| `arastirma/` | Araştırma notları. Özet: [`arastirma/00-bulgular-ozeti.md`](arastirma/00-bulgular-ozeti.md) |
| `tasarim/` | Logo, kimlik ve stil referansları |
| `veri/` | İndirilen resmî istasyon verisi |
| `docs/gorsel/` | Bu sayfadaki görseller |

Daha fazlası: [`ML-DURUM.md`](arastirma/berkay/ML-DURUM.md) (model, sade anlatım) · [`1600-protokol-ve-karar-olcumleri.md`](arastirma/berkay/1600-protokol-ve-karar-olcumleri.md) (16:00 kuralı ve ölçümler) · [`arastirma/salih/`](arastirma/salih/) (protokol ve ürün tasarımı) · [`arastirma/sila/`](arastirma/sila/) (etkilenen gruplar, önlemler) · [`arastirma/beyzanur/`](arastirma/beyzanur/) (önlemlerin dayanağı, jüri soruları)

## Takım

APEX · Takım 10

- Berkay · [berkay123001](https://github.com/berkay123001)
- Salih Eren · [lsaliherenl](https://github.com/lsaliherenl)
- Sıla · [silaberk](https://github.com/silaberk)
- Beyzanur · [BeyzanurKarademirli](https://github.com/BeyzanurKarademirli)

## Veri kaynakları

- Hava kalitesi ölçümleri: T.C. Çevre, Şehircilik ve İklim Değişikliği Bakanlığı, Sürekli İzleme Merkezi (sim.csb.gov.tr)
- Hava durumu ve tahmin: Open-Meteo
- Binalar ve yollar: OpenStreetMap katkıcıları

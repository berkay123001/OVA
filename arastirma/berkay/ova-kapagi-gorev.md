# Görev: "Ova kapağı" — gün tiplerini 3B haritada göster ve gerçek olayı oynat

Bu dosya, arayüzü yazacak ajana (Gemini ya da başkası) olduğu gibi verilmek üzere hazırlandı.
Veri hazır; yapılacak iş yalnızca gösterim.

## Fikir (hepsi gerçek veriye dayanıyor)

Erzincan her gün benzer kirliliği üretiyor. Kirli günü belirleyen, ovanın üstündeki havanın
"kapak" gibi alçalması (karışım yüksekliği) ve yağışsızlık.

Kış günleri yalnızca hava koşuluna göre üç tipe ayrılıyor (kirlilik ölçümü kullanılmadan) ve
tipler iki ayrı dönemde aynı sonucu veriyor (toplam 338 kış günü):

| Gün tipi | Kural | İlk dönem: sınır aşımı | Sınama dönemi | Tüm dönem |
|---|---|---|---|---|
| Yağışlı gün | o gün toplam yağış > 1 mm | %23 | %16 | %18 (112 gün, ort. PM10 35) |
| Ara gün | diğer günler | %34 | %34 | %34 (108 gün, ort. PM10 43) |
| Kuru ve kapalı gün | ≥ 3 gün yağışsız VE karışım yüksekliği < 300 m | %77 | %83 | %80 (118 gün, ort. PM10 73) |

Kuru ve kapalı günlerde bile kapak öğleden sonra yükseliyor (05:00'te ~37 m, 14:00'te ~528 m)
ve PM10 düşüyor (10:00'da 97, 16:00'da 52, 21:00'de 113). "Temiz pencere" buradan çıkıyor.

Gerçek olay, Aralık 2024: 29 Kasım–1 Aralık arası 4, 5, 6 gündür yağış yok, kapak 38–51 m,
PM10 henüz 36–48. 1 Aralık 16:00'da son 24 saat ortalaması 35 iken model "yarın sınır aşılır,
ihtimal %67" dedi. 2 Aralık 99; sonraki günler 142, 98, 94, 138, 186, 177. Bütün hafta kapak
56–83 m'de kaldı.

Bugün (14 Aralık 2026) için güncel hava tahmini: 14, 15, 16, 17 Aralık dördü de "kuru ve kapalı".

## Veri

`web/data/gun_tipleri.json` (üreten betik: `model/gun_tipleri.py`). Önce aç ve yapısını oku:

- `tipler.{yagisli,ara,kuru_kapali}` → `ad`, `tanim`
- `kurallar` → eşikler
- `sinama.{ilk_donem,son_donem,tumu}.tipler.{tip}` → `gun`, `ortalama_pm10`, `sinir_asim_yuzde`
- `tipe_gore_saatlik_ortalama.{tip}[24]` → `{saat, pm10, karisim_m}`
- `ornek_gunler.{tip}[]` → gerçek örnek günler `{tarih, pm10, karisim_m, kuru_gun}`
- `kis_gunleri[]` → bütün kış günleri `{tarih, tip, pm10, karisim_m, kuru_gun, yagis_mm}`
- `senaryolar.aralik_2024.gunler[]` ve `.saatlik[]` → 29 Kasım–10 Aralık 2024;
  saatlik `{zaman, pm10, pm10_trafik, karisim_m, ruzgar_kmsa, ruzgar_yonu}`
- `onumuzdeki_gunler[]` → `{tarih, tip, yagis_mm, karisim_m, kuru_gun}`

Ayrıca:

- `web/data/tahmin.json` → üç günlük model tahmini
- `web/data/olaylar.json` → `olaylar[0].karar_ani_1600[]`: her gün 16:00'da modelin gördüğü ve
  söylediği (`modelin_gordugu.son24s_1600_pm10`, `model_cikti.{tahmin_pm10, asim_olasiligi,
  alarm_verildi}`, `gerceklesen.hedef_gun_pm10`)

Koordinat sistemi maketle aynı: köken = ana istasyon, x = doğu (m), y = yükseklik, z = −kuzey.

## Gösterim: "kapak"

- Şehrin üstünde, ovayı kaplayan büyük, yarı saydam yatay bir yüzey. Yüksekliği = karışım
  yüksekliği (m), istasyonun zemin yüksekliğinin üstünde. Maketin dikey ölçeğini `maket.js`'ten
  oku ve aynı ölçeği uygula; abartma yapılacaksa en çok ×2 ve ekranda yazılsın.
- Dağlar gerçek arazi olduğu için kapağı delip üstte kalmalı; "çanak" hissi bu.
- Kapak alçakken (38–80 m) binaların hemen üstünde, yüksekken (500–1000 m) gökte. Yükseklik
  değişimi yumuşak animasyonla.
- Kapağın altında pus: yoğunluğu o saatin/günün PM10'u ile orantılı, kapağın üstü berrak.
  Şehir okunaklı kalmalı (pus için üst sınır).
- Kapak kenarında etiket: "Hava 56 m'ye sıkıştı".
- Yağışlı tipte hafif yağış parçacıkları, kuru günlerde "X gündür yağış yok" sayacı.
- İki istasyon zeminde halka + değer çipi (direk/çubuk yok).

## Üç mod

### 1. Gerçek olay · Aralık 2024 (öncelik 1)

- Altta zaman çizelgesi: 12 günün saatlik PM10 çizgisi (ana istasyon) ve sınır çizgisi (50).
  Oynat, duraklat, hız, sürükle.
- Oynarken kapak saatlik karışım yüksekliğiyle iner-kalkar, pus PM10 ile koyulaşır, kuru gün
  sayacı artar.
- Her gün 16:00'da oynatma kısa durur ve karar kartı çıkar (`karar_ani_1600`):
  "1 Aralık 16:00 · Son 24 saat: 35 (temiz görünüyor) · OVA: yarın sınır aşılır, ihtimal %67 ·
  Gün tipi: kuru ve kapalı". Ertesi günün değeri geldiğinde kartta "Gerçekleşen: 99" ve
  doğru/yanlış işareti.
- Sol panelde o anın değerleri: tarih-saat, PM10, kapak yüksekliği, kuru gün, gün tipi.
- Sonunda özet: kaç gün alarm verildi, kaçı doğru çıktı (`karar_ani_1600`'den sayılacak,
  elle yazılmayacak).

### 2. Bugün ve önümüzdeki günler (öncelik 2)

- `onumuzdeki_gunler` + `tahmin.json`. Her gün kartı: gün tipi, kapak yüksekliği, kuru gün
  sayısı, model tahmini PM10 ve aşım ihtimali, "bu tip günlerin %80'inde sınır aşıldı
  (118 kış günü)" (`sinama.tumu`'ndan).
- Gün seçilince kapak o günün yüksekliğine iner.
- Saat kaydırıcısı: seçili günün tipinin `tipe_gore_saatlik_ortalama` profili. Yanında not:
  "tip ortalaması, o güne özel saatlik tahmin değil".
- "Temiz pencere" rozeti: profilde PM10'un en düşük olduğu ardışık saatler (veriden hesapla).

### 3. Gün tipleri (öncelik 3)

- Üç tip kartı: tanım, gün sayısı, ortalama PM10, sınır aşım oranı ve "iki ayrı dönemde:
  %77 → %83" kanıt satırı (`sinama.ilk_donem` / `son_donem`).
- Karta tıklayınca kapak ve pus o tipin tipik hâline geçer, tipik bir gün (24 saat) oynar.
- Altında o tipe ait gerçek örnek günler (`ornek_gunler`), tarih ve ölçülen PM10 ile.

## Dürüstlük etiketleri (küçük "i" düğmesinin arkasında, ama bulunmalı)

- Karışım yüksekliği ve yağış hava modelinden (Open-Meteo/ERA5) gelir; istasyonda ölçülmez.
- Kapak yüzeyi ve pus temsilî görselleştirmedir; yükseklik ve PM10 değerleri gerçektir.
- PM10 şehir geneli için tek değerdir (iki istasyon); mahalle farkı gösterilmez.
- Gün tipleri yalnızca hava koşulundan belirlenir.
- Ekrandaki her sayı JSON'dan okunur; elle sayı yazılmaz.

## Kurallar

- `web/js/maket.js` dosyasına dokunma. Sayfa `?hafif=1` ile de açılabilmeli (maket.js destekliyor).
- `console.log` yok, çalışmayan düğme yok; hatalar ekranda küçük bir uyarı kutusunda gösterilsin.
- Kapak tek düzlem, pus birkaç katman; ağır shader ya da post-process yok.
- 1600×900 ve 1366×768'de panel taşması olmamalı.

## Doğrulama

Her durumu URL parametresiyle doğrudan açılabilir yap ve ekran görüntüsüyle kontrol et:

- `?mod=olay&t=2024-12-01T16:00` (karar kartı görünür, kapak alçak, hava henüz temiz)
- `?mod=olay&t=2024-12-07T21:00` (en kirli an)
- `?mod=bugun&gun=1`
- `?mod=tipler&tip=kuru_kapali` ve `?mod=tipler&tip=yagisli` (kapak yükseklikleri belirgin farklı)

Bakılacaklar: kapak gerçekten görünüyor mu, yüksekliği modlar arasında değişiyor mu, dağlar
kapağın üstünde mi, şehir okunuyor mu.

Ekran görüntüsü komutu (8766 portunda `web/` klasöründen sunucu çalışıyor):

```
timeout 90 chromium --headless=new --no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader \
  --window-size=1600,900 --virtual-time-budget=25000 \
  --screenshot=$HOME/maket_goruntu/kapak1.png "http://localhost:8766/kapak.html?mod=olay&t=2024-12-01T16:00"
```

## Sunumda söylenmemesi gerekenler

- "Kirliliği azaltıyoruz" denmez; gösterilen şey kirli günün önceden bilinmesidir.
- "Kirliliğin kaynağını bulduk" denmez. Rüzgâr yönü analizi (kuzeybatı) gerçek olaylarla
  sınandığında doğrulanmadı: rüzgâr döndüğü 104 olayda kirlilik beklenen yönde değişmedi
  (yazı tura düzeyi). Sağlam kalan tek kaynak bulgusu: sanayi yönünden gelen hava ortalamadan
  10–21 puan temiz.

## Araştırma bulguları (14 Aralık 2026 akşam, uygulamadan önce)

Hepsi repodaki dosyalardan hesaplandı; yeniden üretmek için kullanılan veriler parantez içinde.

### 1. Kapak düz mü, araziyi izleyen mi?

> **Karar (14 Aralık akşam, `web/kapak.html`):** kapak **düz** çizildi. Ova çanağındaki soğuk hava gölünün tavanı
> yaklaşık yataydır; düz kapak sayesinde yüksekteki mahallelerin kapağın üstünde, alçaktakilerin altında kaldığı
> görülür ve "bütün şehir aynı renk" olmaz. Bu fark arazi yüksekliğinden hesaplanır, ölçüm değildir; künyede yazıyor.
> Aşağıdaki "araziyi izleyen kapak" analizi alternatif olarak duruyor.

- Maket gerçek ölçekli: `maket.js` dikey abartma yapmıyor (`meta.json` → `dem.*.olcek = 0.25` yalnızca
  kodlama adımı). İstasyon zemini 1199,75 m.
- Şehir eğimli: bina tabanları istasyon zemininden −45 m ile +90 m arasında (%5–%95; `data/maket/binalar.json`
  + `dem_sehir.bin`). İstasyon yüksekliğinde düz bir kapak 38 m'de dursa binaların %23'ü, 56 m'de %12'si
  kapağın üstünde kalan zeminde durur; kapak şehrin içinden geçer.
- Karışım yüksekliği zaten yerden yüksekliktir. Doğru gösterim: **kapak = yumuşatılmış arazi + karışım
  yüksekliği**. `dem_genis.bin` üzerinde Gauss yumuşatma ile denendi:

  | Yumuşatma (σ) | 38 m'de kapağın üstünde kalan bina | 38 m'de kapağı delen arazi (5–20 km halka) | 528 m'de delen |
  |---|---|---|---|
  | 1 km | %0 | %23 | %0 |
  | 2 km | %0 | %29 | %0 |
  | 3 km | %0 | %33 | %1 |

  **Öneri: σ ≈ 2–3 km.** Kapak alçakken dağlar deler ("çanak"), yüksekken neredeyse hiçbir şey delmez.
  Bu, hava modelinin araziyi kaba ızgarada görmesiyle de tutarlı. Yumuşatılmış yüzey Python'da bir kez
  hesaplanıp (`scripts/` altına) `data/maket/kapak_taban.bin` olarak yazılabilir; tarayıcıda blur yapılmaz.

### 2. Saatlik kapak çatı hizasının altına iniyor

- Aralık 2024 saatlik karışım yüksekliği: en düşük 10 m, %10'luk dilim 15 m, en yüksek 270 m
  (`gun_tipleri.json → senaryolar.aralik_2024.saatlik`).
- Maketteki binalar en çok 5 kat (~16 m, kat sayısı temsilî). Yani saatlerin yaklaşık %10'unda kapak
  çatıların altında kalır.
- Öneri: abartma yapma (×1). Çatıların kapağı delmesi gerçeği anlatıyor: "hava çatı hizasına sıkıştı".
  ×2 seçilirse ekranda yazılmalı (görev kuralı).

### 3. Karar kartı metni nokta tahminle çelişmesin

- 1 Aralık 16:00 kararı: `tahmin_pm10 = 48,1` (sınırın ALTINDA), `asim_olasiligi = 0,672`, `alarm_verildi = true`
  (`olaylar.json`).
- "Yarın sınır aşılır" yazıp yanında 48 göstermek çelişki gibi okunur. Önerilen metin:
  "Aşım ihtimali %67 → alarm · tahmin aralığı 28–78". Nokta tahmini gösterilecekse aralıkla birlikte.

### 4. Olay özeti şişirilmemeli

- `karar_ani_1600` 8 karar içeriyor (1–8 Aralık); 8 alarm, 8'i de doğru.
- Ama 2–8 Aralık kararlarında son 24 saat zaten sınırın üstünde (73–185); "yarın = bugün" kıyası da bu
  günlerde alarm verirdi. **Gerçek değer katan tek gün 1 Aralık** (`surpriz_gun = true`: son 24 saat 35 iken
  alarm).
- Önerilen özet: "8 alarm, 8'i doğru · 1 sürpriz gün (hava temiz görünürken) önceden yakalandı".
- 29–30 Kasım ve 9–10 Aralık için karar kaydı yok; zaman çizelgesinde bu günlerde kart çıkmamalı.

### 5. Görev metnindeki rakamlar veriyle tutarlı

Kontrol edildi: tip tablosu (%23/%34/%77, %16/%34/%83, %18/%34/%80; 112/108/118 gün; ort. 35/43/73),
kuru-kapalı profil (05:00 37 m, 14:00 528 m; PM10 10:00 97, 16:00 52, 21:00 113), Aralık 2024 günlük
dizisi (99, 142, 98, 94, 138, 186, 177; kapak 56–83 m), önümüzdeki 4 günün dördü de `kuru_kapali`.

### 6. Var olan, yeniden kullanılabilecek kod

- `web/js/maket-katman.js` + `web/canli.html` (commit edilmemiş): Aralık 2024 "Zaman Makinesi" zaten var
  (saat başına 250 ms, 16:00'da 2 sn duraklama, sis ile pus). Oynatıcı mantığı buradan alınabilir;
  pus ise sahne sisi yerine kapak altı katmanlara taşınmalı (sis kapağın üstünü de bulandırır).
- `window.maket` → `sahne, kamera, kontrol, renderer, yuk(e, n), hafif, git(...)`. `yuk` arazi yüksekliğini
  verir; kapak ve istasyon halkaları bununla oturtulur.
- Ekran görüntüsü için 8766 portunda sunucu zaten çalışıyor.

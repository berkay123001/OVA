# Erzincan Akıllı Şehir Hackathon

Erzincan için 3 günlük hava kirliliği erken uyarı sistemi, 3D şehir arayüzüyle.

Şu ana kadarki bulgular: [`arastirma/00-bulgular-ozeti.md`](arastirma/00-bulgular-ozeti.md)

Repo adı ilk fikirden (Elazığ) kaldı; proje Erzincan için.

## Nereden başlamalı

| Ne arıyorsun | Dosya |
|---|---|
| ML tarafı nasıl gidiyor (kısa, sade) | `arastirma/berkay/ML-DURUM.md` |
| 3B maket (çalıştır: `cd web && python3 -m http.server 8000`, sonra `http://localhost:8000/maket.html`) | `web/maket.html`, `web/js/maket.js` |
| Modelin ürettiği veriler ve alan açıklamaları | `web/data/*.json`, `web/data/SEMA.md` |
| Model kodu | `model/` |
| 16:00 kararı ölçümleri | `arastirma/berkay/1600-protokol-ve-karar-olcumleri.md` |
| TimesFM denemesi, "üç günden en temizini seç" sonucu | `arastirma/berkay/timesfm/SONUCLAR.md` |
| Protokol ve ürün tasarımı notları | `arastirma/salih/` |
| Etkilenen gruplar, önlemler, kirleticiler | `arastirma/sila/` |

## Klasörler

- `arastirma/` — araştırma notları; herkes `arastirma/<isim>/` altına yazar
- `tasarim/referans/` — arayüz için stil referansları
- `veri/` — indirilen resmi istasyon verisi

## Çalışma kuralı

- Herkes **kendi branch'ine** push eder (`berkay`, `salih`, `beyzanur`, `sila`). `main`'e doğrudan push yok.
- Araştırma notları kaynak linkleriyle birlikte yazılır.
- `main`'e birleştirmeyi Berkay yapar.

```
git clone git@github.com:berkay123001/elazig-akilli-sehir.git
cd elazig-akilli-sehir
git checkout <kendi-branch'in>
git merge main          # güncel bulguları al
# ... çalış ...
git add . && git commit -m "docs: <ne ekledin>" && git push
```

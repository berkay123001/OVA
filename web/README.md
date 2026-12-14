# web/

Kurulum yok. Bu klasörü herhangi bir statik sunucuyla aç:

```bash
python3 -m http.server 8766
# http://localhost:8766/  →  uygulama.html açılır
```

| Sayfa | Ne |
|---|---|
| `uygulama.html` | **Ana uygulama.** Özet, harita, plan, asistan, kanıt, deneme modu |
| `kapak.html` | **Gerçek olay.** Aralık 2024'ü gün gün oynatır; deney masasında koşulları değiştirirsin |
| `canli.html` | 3B karar ekranı: üç günlük tahmin ve örnek iş listesi harita üzerinde |
| `maket.html` | Yalnızca 3B Erzincan maketi (`?hafif=1` ya da `?hafif=2` zayıf bilgisayar için) |
| `planlama.html`, `ova.html` | Önceki arayüz denemeleri |
| `dijital-ikiz.html` | İlk prototip (MapLibre). Deprem modundaki bazı değerler veriyle desteklenmiyor; ürünün parçası değil |

- `data/` modelin ürettiği dosyalar. Alan açıklamaları: `data/SEMA.md`. `tahmin.json` ve `guncel.json` dosyalarını `model/update_daily.py` yeniler.
- `js/uygulama-*.js` ana uygulama, `js/maket.js` 3B sahne.
- `vendor/` Three.js ve MapLibre (internet gerekmez).
- Asistan için `model/asistan_servis.py` çalışıyor olmalı; çalışmıyorsa arayüz hazır metne düşer.

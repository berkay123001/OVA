/* Deney masası: tarayıcıdaki model hesabı Python üretim hesabıyla aynı mı?
 * Çalıştırma: node scripts/deney_esitlik.mjs   (web/data/deney_model.json gerekir) */
import { readFileSync } from 'node:fs';
import { tahminEt, girdiKur, girdiOkuyucu, AYARLAR } from '../web/js/deney-model.js';

const d = JSON.parse(readFileSync(new URL('../web/data/deney_model.json', import.meta.url)));
const m = d.model;
const { ix, ayarDegerleri } = girdiOkuyucu(m.sutunlar);
let hata = 0;
const yakin = (a, b, tol) => Math.abs(a - b) <= tol;

for (const g of d.gunler) {
  const js = tahminEt(m, g.x, d.alarm_esigi);
  const py = g.python;
  const tamam = yakin(js.tahmin_pm10, py.tahmin_pm10, 0.01) && yakin(js.alt_sinir, py.alt_sinir, 0.01)
    && yakin(js.ust_sinir, py.ust_sinir, 0.01) && yakin(js.asim_olasiligi, py.asim_olasiligi, 1e-4) && js.alarm_verildi === py.alarm_verildi;
  if (!tamam) hata++;
  console.log(`${tamam ? 'TAMAM' : 'FARK '} ${g.tarih}  JS ${js.tahmin_pm10.toFixed(2)} %${(js.asim_olasiligi * 100).toFixed(2)}  PY ${py.tahmin_pm10} %${(py.asim_olasiligi * 100).toFixed(2)}`);

  // ayarlar günün kendi değerlerine eşitse girdi değişmemeli
  const ayni = girdiKur(g.x, ix, ayarDegerleri(g.x));
  const bozuk = ayni.findIndex((v, i) => !(v === g.x[i] || (v == null && g.x[i] == null) || yakin(v, g.x[i], 1e-9)));
  if (bozuk >= 0) { hata++; console.log(`FARK  ${g.tarih} özdeş ayar girdiyi değiştirdi: ${m.sutunlar[bozuk]} ${g.x[bozuk]} → ${ayni[bozuk]}`); }

  // duyarlılık: her ayar uç değerlere çekilince olasılık nasıl değişiyor
  const taban = ayarDegerleri(g.x);
  const satir = AYARLAR.map((a) => {
    const lo = tahminEt(m, girdiKur(g.x, ix, { ...taban, [a.id]: a.min }), d.alarm_esigi).asim_olasiligi;
    const hi = tahminEt(m, girdiKur(g.x, ix, { ...taban, [a.id]: a.max }), d.alarm_esigi).asim_olasiligi;
    return `${a.id} %${Math.round(lo * 100)}→%${Math.round(hi * 100)}`;
  });
  console.log('      ' + satir.join(' · '));
}
console.log(hata ? `${hata} hata` : 'hepsi tamam');
process.exit(hata ? 1 : 0);

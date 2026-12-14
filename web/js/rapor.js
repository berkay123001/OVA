/* OVA Karar Raporu – rapor.html?tarih=YYYY-MM-DD
 * Parametre yoksa bugünün kararı (tahmin.json); geçmiş tarihte o günün gerçek 16:00 kararı ve gerçekleşen değerler (geritest.json).
 * Bittiğinde document.body.dataset.raporHazir = '1' (komut satırı PDF betiği bunu bekler).
 */
import { json, gunAdi, yuzde } from './uygulama-veri.js';
import { kac } from './uygulama-panel.js';
import { asistanKur, gunOzeti } from './uygulama-asistan.js';
import { geriTestYukle, gecmisUfuklar, GECMIS_PROTOKOL } from './uygulama-eylem.js';
import {
  baslikHtml, ozetIskeletHtml, ozetDoldurHtml, sablonOzet, tabloHtml, gorduguHtml, kurumHtml,
  kanitIskeletHtml, kanitHtml, kanitHataHtml, yontemHtml, hataHtml, devredekiler, sonucAnahtari, tamTarih,
} from './rapor-bolum.js';

const TARIH_BICIMI = /^\d{4}-\d{2}-\d{2}$/;
const ANA = 'ana';
const istenenTarih = () => new URLSearchParams(location.search).get('tarih')?.trim() || null;
const istegeBagli = (yol) => json(yol).catch(() => null);

/* geri testteki ana istasyon karar günleri: ilk, son, sayı */
function kararGunleri(gt) {
  const gunler = [...new Set(gt.satirlar.filter((s) => s.rol === ANA).map((s) => s.karar_tarihi))].sort();
  return { ilk: gunler[0], son: gunler.at(-1), sayi: gunler.length };
}

function ortakAlanlar(tahmin, gt, ist) {
  const kg = kararGunleri(gt);
  return {
    istasyon: { adi: ist.istasyon_adi, kodu: ist.istasyon_kodu },
    esik: tahmin.esik_pm10_ugm3, alarmEsigi: tahmin.alarm_esigi_olasilik,
    ufukListesi: ist.ufuklar.map((u) => u.ufuk_gun),
    gt, testAraligi: gt.test_araligi, kararGunuSayisi: kg.sayi, kararGunuSinir: kg,
    raporZamani: new Date().toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' }),
  };
}
const gunEkle = (u) => ({ ...u, ad: gunAdi(u.hedef_tarihi), kirli: Boolean(u.alarm_verildi) });

function bugunVerisi(tahmin, gt, ist) {
  const k = ist.referans_kiyas;
  return {
    ...ortakAlanlar(tahmin, gt, ist), gecmis: false,
    kararTarihi: tahmin.karar_tarihi, kararSaati: tahmin.karar_saati, protokol: tahmin.protokol,
    modelAdi: tahmin.model_adi, veriDurumu: `${tahmin.veri_durumu} · tahmin.json`, uretilme: tahmin.uretilme_zamani,
    kapsamaHedef: ist.ufuklar[0].kapsama_hedef,
    gunler: ist.ufuklar.map(gunEkle),
    kiyas: { son24s: k.son24s_1600_pm10, dun: k.dun_pm10, son7g: k.son7g_pm10 },
  };
}

function gecmisVerisi(tahmin, gt, ist, tarih) {
  const ortak = ortakAlanlar(tahmin, gt, ist);
  const { ilk, son } = ortak.kararGunuSinir;
  if (tarih < ilk || tarih > son) throw new Error(`${tarih} geri test dönemi dışında. Geçerli karar günleri: ${ilk} – ${son}.`);
  const gunler = gecmisUfuklar(gt, tarih, ANA, tahmin.alarm_esigi_olasilik);
  if (!gunler.length) throw new Error(`${tarih} için geri test kaydı yok (hedef günlerde yeterli ölçüm olmayabilir).`);
  const satir = gt.satirlar.find((s) => s.karar_tarihi === tarih && s.rol === ANA);
  return {
    ...ortak, gecmis: true,
    kararTarihi: tarih, kararSaati: GECMIS_PROTOKOL.split('_')[0], protokol: GECMIS_PROTOKOL,
    modelAdi: tahmin.model_adi, veriDurumu: 'geri test kaydı · geritest.json', uretilme: gt.uretilme_zamani,
    kapsamaHedef: gt.kapsama_hedef,
    gunler: gunler.map(gunEkle),
    kiyas: { son24s: satir.kiyas_son24s_1600, dun: satir.kiyas_dun, son7g: satir.kiyas_son7g },
  };
}

function raporVerisi(tahmin, gt, tarih) {
  const ist = tahmin.istasyonlar.find((i) => i.rol === ANA);
  if (tarih && !TARIH_BICIMI.test(tarih)) throw new Error(`Tarih YYYY-AA-GG biçiminde olmalı (verilen: ${tarih}).`);
  return !tarih || tarih === tahmin.karar_tarihi ? bugunVerisi(tahmin, gt, ist) : gecmisVerisi(tahmin, gt, ist, tarih);
}

/* ---------- Yönetici özeti: asistan (LLM) ya da şablon ---------- */
function asistanOzeti(R) {
  return {
    rapor: 'OVA karar raporu', karar_tarihi: R.kararTarihi, karar_saati: R.kararSaati, istasyon: R.istasyon.adi,
    gecmis_gun: R.gecmis, esik_pm10: R.esik, alarm_esigi_olasilik: R.alarmEsigi,
    modelin_gordugu: { son24s: R.kiyas.son24s, dun: R.kiyas.dun, son7g: R.kiyas.son7g },
    devredeki_ornek_kurumlar: R.gunler.map((g, i) => ({ tarih: g.hedef_tarihi, kurumlar: devredekiler(R.gunler, i).map((k) => k.ad) })),
    ...(R.gecmis ? { gerceklesen: R.gunler.map((g) => ({ tarih: g.hedef_tarihi, pm10: g.gercek_pm10 == null ? null : Math.round(g.gercek_pm10), sonuc: sonucAnahtari(g.alarm_verildi, g.gercek_pm10, R.esik) })) } : {}),
  };
}

async function ozetDoldur(R) {
  const sablon = sablonOzet(R);
  const gunler = gunOzeti(R.gunler);
  const ozet = asistanOzeti(R);
  const asistan = asistanKur(() => ({ gunler, ...ozet }));
  const sonuc = await asistan.brifing(gunler, ozet, sablon).catch(() => ({ metin: sablon, kaynak: 'sablon' }));
  const h = ozetDoldurHtml(sonuc.metin ? sonuc : { metin: sablon, kaynak: 'sablon' });
  const kaynak = document.getElementById('ozet-kaynak');
  kaynak.textContent = h.kaynak;
  kaynak.dataset.kaynak = h.sinif;
  document.getElementById('ozet-metin').innerHTML = h.metin;
}

/* ---------- Kanıt grafikleri (başka modül; yoksa ya da hata verirse not düşülür) ---------- */
async function kanitDoldur(R) {
  const govde = document.getElementById('kanit-govde');
  try {
    const [modul, gunIci, ucGun] = await Promise.all([import('./kanit-grafik.js'), istegeBagli('data/gun_ici.json'), istegeBagli('data/uc_gun.json')]);
    const grafikler = modul.kanitGrafikleri({ geriTest: R.gt, gunIci, ucGun, tarih: R.kararTarihi, esik: R.esik });
    govde.innerHTML = kanitHtml(Array.isArray(grafikler) ? grafikler : []);
  } catch (hata) {
    govde.innerHTML = kanitHataHtml();
    govde.dataset.hata = String(hata?.message ?? hata);
  }
}

function tarihSeciciKur(R) {
  const girdi = document.getElementById('tarih-sec');
  if (!girdi) return;
  girdi.min = R.kararGunuSinir.ilk;
  girdi.max = R.kararGunuSinir.son;
  girdi.value = R.gecmis ? R.kararTarihi : '';
}

function ciz(R) {
  document.title = `OVA Karar Raporu · ${tamTarih(R.kararTarihi)}`;
  document.getElementById('belge').innerHTML = [
    baslikHtml(R), ozetIskeletHtml(), tabloHtml(R), gorduguHtml(R), kurumHtml(R), kanitIskeletHtml(), yontemHtml(R),
    `<footer class="r-alt-bilgi">OVA · ${kac(R.istasyon.adi)} PM10 erken uyarı · ${kac(tamTarih(R.kararTarihi))} ${kac(R.kararSaati)} kararı · alarm eşiği ${yuzde(R.alarmEsigi)}</footer>`,
  ].join('');
}

async function basla() {
  document.getElementById('pdf-kaydet')?.addEventListener('click', () => window.print());
  try {
    const [tahmin, gt] = await Promise.all([json('data/tahmin.json'), geriTestYukle()]);
    const R = raporVerisi(tahmin, gt, istenenTarih());
    ciz(R);
    tarihSeciciKur(R);
    await Promise.all([ozetDoldur(R), kanitDoldur(R)]);
  } catch (hata) {
    document.getElementById('belge').innerHTML = hataHtml(hata?.message ?? String(hata));
    document.body.dataset.raporHata = '1';
  } finally {
    document.body.dataset.raporHazir = '1';
  }
  // ?yazdir=1: uygulamadaki "PDF indir" düğmesi – rapor hazır olunca kaydetme penceresi kendiliğinden açılır
  if (new URLSearchParams(location.search).get('yazdir') === '1' && !document.body.dataset.raporHata) setTimeout(() => window.print(), 400);
}

basla();

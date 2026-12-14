/* OVA · Deney masası – üretim modelinin tarayıcıdaki hesabı (DOM yok; Node'da da çalışır).
 * Kaynak: data/deney_model.json (model/deney_disa_aktar.py üretir).
 * Hesap model/update_daily.py::_predict_single_bundle ile aynıdır; scripts/deney_esitlik.mjs bunu sınar.
 */

const sigmoid = (z) => 1 / (1 + Math.exp(-z));
const logit = (p) => Math.log(p / (1 - p));
const eksik = (v) => v == null || Number.isNaN(v);

/* sklearn HistGradientBoosting: eksik değer missing_go_to_left yönüne, aksi halde x <= eşik → sol */
function agacTopla(paket, x) {
  let toplam = paket.taban;
  for (const a of paket.agaclar) {
    let d = 0;
    while (a.f[d] !== -1) {
      const v = x[a.f[d]];
      d = eksik(v) ? (a.m[d] ? a.l[d] : a.r[d]) : (v <= a.t[d] ? a.l[d] : a.r[d]);
    }
    toplam += a.v[d];
  }
  return toplam;
}

/* SimpleImputer(median) → StandardScaler → doğrusal katman */
function dogrusal(p, x) {
  let z = p.sabit;
  for (let j = 0; j < p.indeks.length; j++) {
    const v = x[p.indeks[j]];
    z += ((eksik(v) ? p.medyan[j] : v) - p.ort[j]) / p.olcek[j] * p.katsayi[j];
  }
  return z;
}

export function tahminEt(m, x, alarmEsigi = 0.5) {
  const hgbLog = Math.max(0, Math.exp(agacTopla(m.hgb_log, x)) * m.smear_hgb - 1);
  const hgbL1 = Math.max(0, agacTopla(m.hgb_l1, x));
  const ridge = Math.max(0, Math.exp(dogrusal(m.ridge_log, x)) * m.smear_ridge - 1);
  const tahmin = m.harman.hgb_log * hgbLog + m.harman.hgb_l1 * hgbL1 + m.harman.ridge_log * ridge;

  const pHgb = sigmoid(agacTopla(m.clf_hgb, x));
  const pLr = sigmoid(dogrusal(m.clf_lr, x));
  const ham = Math.min(1, Math.max(0, m.clf_agirlik.clf_hgb * pHgb + m.clf_agirlik.clf_lr * pLr));
  const kirp = Math.min(1 - 1e-4, Math.max(1e-4, ham));
  const olasilik = m.platt ? sigmoid(m.platt.a * logit(kirp) + m.platt.b) : ham;

  let p10 = Math.max(0, agacTopla(m.ceyrek.p10, x));
  const p50 = Math.max(0, agacTopla(m.ceyrek.p50, x));
  let p90 = Math.max(0, agacTopla(m.ceyrek.p90, x));
  p10 = Math.min(p10, p50); p90 = Math.max(p90, p50);
  const alt = Math.max(0, p10 - m.cqr_qhat);
  const ust = Math.max(alt, p90 + m.cqr_qhat);

  return { tahmin_pm10: tahmin, alt_sinir: alt, ust_sinir: ust, asim_olasiligi: olasilik, alarm_verildi: olasilik >= alarmEsigi };
}

/* ---------- Kullanıcı ayarları → 123 model girdisi ----------
 * Her ayar, model/features.py'deki tanımlara göre birbirine bağlı girdileri birlikte değiştirir.
 * Ayarlanmayan girdiler seçilen günün gerçek değerinde kalır. */
export const AYARLAR = [
  { id: 'son24', ad: 'Son 24 saat PM10', birim: 'µg/m³', min: 5, max: 250, adim: 1, kaynak: 'ölçüm',
    aciklama: 'Şehrin bugün 16:00\'a kadarki ortalaması. İki istasyon birlikte değişir.' },
  { id: 'kapak', ad: 'Bugünkü kapak', birim: 'm', min: 10, max: 1500, adim: 5, log: true, kaynak: 'hava modeli',
    aciklama: 'Karışım yüksekliği: kirli havanın yukarı karışabildiği tavan. Haritadaki kapak budur.' },
  { id: 'ruzgar', ad: 'Yarın rüzgâr', birim: 'km/sa', min: 0, max: 30, adim: 0.5, kaynak: 'hava tahmini',
    aciklama: 'Ertesi günün ortalama rüzgârı.' },
  { id: 'yagis', ad: 'Yarın yağış', birim: 'mm', min: 0, max: 20, adim: 0.5, kaynak: 'hava tahmini',
    aciklama: 'Ertesi günün toplam yağışı.' },
  { id: 'sicaklik', ad: 'Yarın sıcaklık', birim: '°C', min: -25, max: 30, adim: 0.5, kaynak: 'hava tahmini',
    aciklama: 'Ertesi günün ortalama sıcaklığı.' },
];

export function girdiOkuyucu(sutunlar) {
  const ix = Object.fromEntries(sutunlar.map((c, i) => [c, i]));
  return {
    ix,
    ayarDegerleri(x) {
      return {
        son24: x[ix.pm10_24h_1600],
        kapak: x[ix.wd0_1600_blh_mean],
        ruzgar: x[ix.wt_wind_mean] * 3.6,
        yagis: x[ix.wt_precip_sum],
        sicaklik: x[ix.wt_temp_mean],
      };
    },
  };
}

const oranla = (x, ix, adlar, r) => { for (const a of adlar) if (!eksik(x[ix[a]])) x[ix[a]] *= r; };
const kaydir = (x, ix, adlar, d) => { for (const a of adlar) if (!eksik(x[ix[a]])) x[ix[a]] += d; };

/* taban: seçilen günün gerçek girdileri; ayar: { son24, kapak, ruzgar, yagis, sicaklik }. Yeni dizi döner, taban değişmez. */
export function girdiKur(taban, ix, ayar) {
  const x = taban.slice();
  const g = (a) => x[ix[a]];
  const s = (a, v) => { x[ix[a]] = v; };

  // 1) Son 24 saat PM10: aynı pencerenin bütün özetleri aynı oranda; türetilmişler yeniden hesaplanır
  const pm0 = taban[ix.pm10_24h_1600];
  if (ayar.son24 != null && !eksik(pm0) && pm0 > 0) {
    const r = ayar.son24 / pm0;
    oranla(x, ix, ['pm10_24h_1600', 'pm10_24h_1600_med', 'pm10_24h_1600_max', 'pm10_24h_1600_std', 'pm10_at_1600',
      'pm10_last3h_1600', 'pm10_last6h_1600', 'pm10_today17h_1600', 'pm10_morn_05_10', 'pm10_prev_eve_18_23',
      'oth_pm10_24h_1600', 'oth_pm10_last6h_1600'], r);
    const fark = g('pm10_24h_1600') - pm0;
    for (const w of [3, 7, 14, 30]) s(`pm10_24h_roll${w}_mean`, taban[ix[`pm10_24h_roll${w}_mean`]] + fark / w);
    const p = g('pm10_24h_1600');
    s('pm10_aft_morn_ratio', g('pm10_last6h_1600') / (g('pm10_morn_05_10') + 5));
    s('pm10_24h_diff_1d', p - g('pm10_24h_lag1'));
    s('pm10_24h_minus_dun', p - g('pm10_dun'));
    s('pm10_last6h_minus_24h', g('pm10_last6h_1600') - p);
    s('pm10_at1600_minus_24h', g('pm10_at_1600') - p);
    s('pm10_rel_roll7', p / (g('pm10_dun_roll7_mean') + 5));
    s('pm10_rel_roll30', p / (g('pm10_dun_roll30_mean') + 5));
    s('own_minus_oth_24h_1600', p - g('oth_pm10_24h_1600'));
  }

  // 2) Bugünkü kapak (karışım yüksekliği): ortalama ve 16:00 değeri aynı oranda; havalanma = rüzgâr × kapak
  const k0 = taban[ix.wd0_1600_blh_mean];
  if (ayar.kapak != null && !eksik(k0) && k0 > 0) oranla(x, ix, ['wd0_1600_blh_mean', 'wd0_1600_blh_at_1600', 'wd0_1600_vent_mean'], ayar.kapak / k0);

  // 3) Yarın rüzgâr (model m/s kullanır)
  const r0 = taban[ix.wt_wind_mean];
  if (ayar.ruzgar != null && !eksik(r0)) {
    const yeni = ayar.ruzgar / 3.6;
    const r = r0 > 0.05 ? yeni / r0 : 1;
    if (r0 > 0.05) oranla(x, ix, ['wt_wind_mean', 'wt_wind_min', 'wt_wind_max', 'wt_wind_night_mean', 'wt_wind_u', 'wt_wind_v'], r);
    else { s('wt_wind_mean', yeni); s('wt_wind_min', yeni); s('wt_wind_max', yeni); s('wt_wind_night_mean', yeni); }
    const w = g('wt_wind_mean');
    s('wt_inv_wind', 1 / (w + 0.5));
    // sakin saat oranı (1,5 m/s altı saatler): saatlik rüzgârın günün en düşüğü ile en yükseği arasında düzgün dağıldığı
    // varsayılır; kayıtlı oran, bu varsayımla bulunan değişim kadar kaydırılır (ayar değişmediyse aynen kalır)
    const sakin = (a, b) => (b - a < 1e-6 ? (a < 1.5 ? 1 : 0) : Math.min(1, Math.max(0, (1.5 - a) / (b - a))));
    const fark = sakin(g('wt_wind_min'), g('wt_wind_max')) - sakin(taban[ix.wt_wind_min], taban[ix.wt_wind_max]);
    s('wt_wind_calm_frac', Math.min(1, Math.max(0, taban[ix.wt_wind_calm_frac] + fark)));
    s('wt_wind_chg_from_d0_1600', w - g('wd0_1600_wind_mean'));
    s('wt_wind_2d_mean', 0.5 * (w + g('wd0_1600_wind_mean')));
    s('wt_path_wind_mean', w);
  }

  // 4) Yarın yağış
  const y0 = taban[ix.wt_precip_sum];
  if (ayar.yagis != null && !eksik(y0)) {
    const y = ayar.yagis;
    if (y0 > 0.05) { oranla(x, ix, ['wt_precip_max'], y / y0); s('wt_precip_hrs', Math.min(24, taban[ix.wt_precip_hrs] * y / y0)); }
    else { s('wt_precip_max', y / 4); s('wt_precip_hrs', Math.min(24, Math.ceil(y / 1.0))); }
    s('wt_precip_sum', y);
    s('wt_precip_flag', y > 0.5 ? 1 : 0);
    s('wt_precip_2d_sum', y + g('wt_precip_prev1d'));
    s('wt_path_precip_sum', y);
  }

  // 5) Yarın sıcaklık: bütün günlük sıcaklık özetleri aynı miktarda kayar
  const t0 = taban[ix.wt_temp_mean];
  if (ayar.sicaklik != null && !eksik(t0)) {
    const d = ayar.sicaklik - t0;
    kaydir(x, ix, ['wt_temp_mean', 'wt_temp_min', 'wt_temp_max', 'wt_temp_night_mean', 'wt_temp_day_mean', 'wt_temp_chg_1d', 'wt_temp_chg_from_d0_1600'], d);
    s('wt_hdd18', Math.max(0, 18 - g('wt_temp_mean')));
  }
  return x;
}

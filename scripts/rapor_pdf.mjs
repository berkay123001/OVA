#!/usr/bin/env node
/* OVA Karar Raporu → PDF (A4).
 * Kullanım: node scripts/rapor_pdf.mjs [--tarih YYYY-MM-DD] [--cikti yol.pdf] [--adres http://localhost:8792]
 * Ortam değişkenleri:
 *   OVA_PLAYWRIGHT  playwright-core giriş dosyası (index.mjs) ya da paket adı
 *   OVA_CHROMIUM    Chromium çalıştırılabilir dosyası
 * Statik sunucu ayrı çalışmalı: python3 -m http.server 8792 --directory web
 */
import { homedir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const VARSAYILAN = {
  playwright: join(homedir(), 'cyber-agent-ui-backup/cyber-agent-ui-genkit-yeni/node_modules/playwright-core/index.mjs'),
  chromium: join(homedir(), '.cache/ms-playwright/chromium-1234/chrome-linux64/chrome'),
  adres: 'http://localhost:8792',
};
const HAZIR_ZAMAN_ASIMI_MS = 120000;   // asistan servisi açıksa LLM yanıtı 30–65 sn sürebilir
const TARIH_BICIMI = /^\d{4}-\d{2}-\d{2}$/;

const yaz = (m) => process.stderr.write(`${m}\n`);

function argumanlar(argv) {
  const sonuc = { tarih: null, cikti: null, adres: VARSAYILAN.adres };
  for (let i = 0; i < argv.length; i++) {
    const ad = argv[i].replace(/^--/, '');
    if (ad === 'yardim' || ad === 'help' || ad === 'h') { sonuc.yardim = true; continue; }
    if (!(ad in sonuc)) throw new Error(`Bilinmeyen seçenek: ${argv[i]}`);
    const deger = argv[++i];
    if (deger == null) throw new Error(`${argv[i - 1]} için değer verilmedi`);
    sonuc[ad] = deger;
  }
  if (sonuc.tarih && !TARIH_BICIMI.test(sonuc.tarih)) throw new Error(`--tarih YYYY-AA-GG biçiminde olmalı (verilen: ${sonuc.tarih})`);
  sonuc.cikti = resolve(sonuc.cikti ?? `rapor-${sonuc.tarih ?? 'bugun'}.pdf`);
  return sonuc;
}

async function chromiumYukle() {
  const kaynak = process.env.OVA_PLAYWRIGHT || VARSAYILAN.playwright;
  const yol = kaynak.startsWith('/') || kaynak.startsWith('.') ? pathToFileURL(resolve(kaynak)).href : kaynak;
  try {
    const pw = await import(yol);
    return pw.chromium ?? pw.default?.chromium;
  } catch (hata) {
    throw new Error(`playwright-core yüklenemedi (${kaynak}). OVA_PLAYWRIGHT ile yolu verin. Ayrıntı: ${hata.message}`);
  }
}

function raporAdresi({ adres, tarih }) {
  const url = new URL('rapor.html', adres.endsWith('/') ? adres : `${adres}/`);
  if (tarih) url.searchParams.set('tarih', tarih);
  return url.href;
}

async function pdfUret(secenek) {
  const chromium = await chromiumYukle();
  const tarayici = await chromium.launch({ executablePath: process.env.OVA_CHROMIUM || VARSAYILAN.chromium });
  try {
    const sayfa = await tarayici.newPage({ viewport: { width: 1000, height: 1400 } });
    const hatalar = [];
    sayfa.on('pageerror', (h) => hatalar.push(h.message));
    const url = raporAdresi(secenek);
    yaz(`Açılıyor: ${url}`);
    const yanit = await sayfa.goto(url, { waitUntil: 'load' });
    if (!yanit || !yanit.ok()) throw new Error(`Sayfa açılamadı (HTTP ${yanit?.status() ?? '?'}). Sunucu çalışıyor mu? ${secenek.adres}`);
    await sayfa.waitForSelector('body[data-rapor-hazir="1"]', { timeout: HAZIR_ZAMAN_ASIMI_MS });
    const durum = await sayfa.evaluate(() => ({
      hata: document.body.dataset.raporHata === '1',
      kaynak: document.getElementById('ozet-kaynak')?.dataset.kaynak ?? null,
      kanitHata: document.getElementById('kanit-govde')?.dataset.hata ?? null,
    }));
    if (durum.hata) throw new Error(`Rapor üretilemedi: ${await sayfa.textContent('.r-uyari')}`);
    await sayfa.emulateMedia({ media: 'print' });
    await mkdir(dirname(secenek.cikti), { recursive: true });
    await sayfa.pdf({ path: secenek.cikti, format: 'A4', printBackground: true, preferCSSPageSize: true });
    return { ...durum, hatalar };
  } finally {
    await tarayici.close();
  }
}

async function ana() {
  const secenek = argumanlar(process.argv.slice(2));
  if (secenek.yardim) {
    yaz('Kullanım: node scripts/rapor_pdf.mjs [--tarih YYYY-MM-DD] [--cikti yol.pdf] [--adres http://localhost:8792]');
    return;
  }
  const s = await pdfUret(secenek);
  yaz(`PDF yazıldı: ${secenek.cikti}`);
  yaz(`Yönetici özeti: ${s.kaynak === 'llm' ? 'yapay zekâ (LLM)' : 'şablon metin (asistan kapalı)'}`);
  if (s.kanitHata) yaz(`Uyarı: kanıt grafikleri yüklenemedi (${s.kanitHata})`);
  for (const h of s.hatalar) yaz(`Sayfa hatası: ${h}`);
}

ana().catch((hata) => {
  yaz(`Hata: ${hata.message}`);
  process.exitCode = 1;
});

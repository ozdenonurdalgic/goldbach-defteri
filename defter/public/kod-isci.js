// Kod bloklarını çalıştıran Worker. Sayfayı dondurmaz; "Durdur" bu Worker'ı öldürür.
// Bloklar aynı Worker'ı paylaşır: `ortak` nesnesi ve bildirimsiz atamalar (x = 5) bloklar arasında kalır.

import * as G from './goldbach.js';

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const ortak = {};
self.ortak = ortak;
let aktif = null;

const gonder = (m) => self.postMessage({ id: aktif, ...m });

function bicimle(d, derinlik = 0) {
  if (typeof d === 'string') return d;
  if (typeof d === 'bigint') return d + 'n';
  if (typeof d === 'function') return `ƒ ${d.name || 'anonim'}()`;
  if (d === undefined) return 'undefined';
  if (d instanceof Error) return d.stack || String(d);
  if (ArrayBuffer.isView(d)) d = Array.from(d.length > 1000 ? d.subarray(0, 1000) : d);
  if (Array.isArray(d) && d.length > 1000) {
    return bicimle(d.slice(0, 1000), derinlik) + ` … (+${d.length - 1000} öğe daha)`;
  }
  if (d instanceof Map) d = Object.fromEntries(d);
  if (d instanceof Set) d = [...d];
  try {
    const s = JSON.stringify(d, (_, v) => (typeof v === 'bigint' ? v + 'n' : v));
    return s && s.length > 20000 ? s.slice(0, 20000) + ' …' : s;
  } catch {
    return String(d);
  }
}

function yaz(...args) {
  gonder({ tur: 'yaz', metin: args.map((a) => bicimle(a)).join(' ') });
}

function tablo(satirlar, basliklar) {
  satirlar = Array.from(satirlar).slice(0, 2000);
  if (satirlar.length && !Array.isArray(satirlar[0]) && typeof satirlar[0] === 'object') {
    basliklar = basliklar || Object.keys(satirlar[0]);
    satirlar = satirlar.map((s) => basliklar.map((b) => s[b]));
  }
  gonder({
    tur: 'tablo',
    basliklar: basliklar || null,
    satirlar: satirlar.map((s) => (Array.isArray(s) ? s : [s]).map((h) => bicimle(h))),
  });
}

// ciz(veri, secenekler)
//   veri: [y...] | [[x,y]...] | {x:[], y:[]} | [{ad, x, y, tur, renk}, ...]
//   secenekler: { ad, tur: 'nokta'|'cizgi', renk, boyut, fonksiyonlar: ['x/ln(x)^2', ...], baslik }
function ciz(veri, secenekler = {}) {
  const tekSeri = (v, s) => {
    let xs, ys;
    if (v && !Array.isArray(v) && (v.x || v.xs)) {
      xs = Array.from(v.x || v.xs); ys = Array.from(v.y || v.ys);
    } else {
      v = Array.from(v);
      if (Array.isArray(v[0])) { xs = v.map((p) => p[0]); ys = v.map((p) => p[1]); }
      else { ys = v.map(Number); xs = ys.map((_, i) => i); }
    }
    return {
      ad: s.ad || v.ad || null,
      tur: s.tur || v.tur || (xs.length > 300 ? 'nokta' : 'cizgi'),
      renk: s.renk || v.renk || null,
      boyut: s.boyut || v.boyut || null,
      xs: xs.map(Number), ys: ys.map(Number),
    };
  };
  const coklu = Array.isArray(veri) && veri.length && typeof veri[0] === 'object' && !Array.isArray(veri[0]) && (veri[0].x || veri[0].xs);
  const seriler = coklu ? veri.map((v) => tekSeri(v, {})) : veri == null ? [] : [tekSeri(veri, secenekler)];
  gonder({
    tur: 'ciz',
    seriler,
    fonksiyonlar: secenekler.fonksiyonlar || [],
    baslik: secenekler.baslik || null,
  });
}

const yardimcilar = { ...G, yaz, tablo, ciz, ortak };
Object.assign(self, yardimcilar);
self.console.log = yaz;

self.onmessage = async (e) => {
  const { id, kod } = e.data;
  aktif = id;
  const bas = performance.now();
  try {
    const fn = new AsyncFunction(kod);
    const sonuc = await fn();
    if (sonuc !== undefined) yaz(sonuc);
    gonder({ tur: 'bitti', sure: performance.now() - bas });
  } catch (hata) {
    gonder({ tur: 'hata', metin: hata && hata.stack ? String(hata.stack).split('\n').slice(0, 4).join('\n') : String(hata), sure: performance.now() - bas });
  }
};

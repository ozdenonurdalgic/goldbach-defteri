// Grafik ifadelerini çözümleme: "y = sin(x)", "x^2 + y^2 = 4", "f(x) = ...", "(2, 3)", "a = 5" …
// math.js ile ayrıştırılır, Cizici katmanlarına dönüştürülür.

import { grafikFonksiyonlari } from './goldbach.js';

math.import(grafikFonksiyonlari, { override: true });

const OZEL = new Set(['x', 'y']);

// math.js'in tanıdığı ad mı? (sin, pi, e, log …)
const bilinen = (ad) => ad in math && ad !== 'x' && ad !== 'y';

export function sayiya(v) {
  if (typeof v === 'number') return v;
  if (v && typeof v.re === 'number') return Math.abs(v.im) < 1e-12 ? v.re : NaN;
  if (v && typeof v.toNumber === 'function') return v.toNumber();
  return NaN;
}

// En üst düzeydeki virgülden böl: "(f(1,2), 3)" → ["f(1,2)", "3"]
function virguldenBol(s) {
  let derinlik = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(' || c === '[') derinlik++;
    else if (c === ')' || c === ']') derinlik--;
    else if (c === ',' && derinlik === 0) return [s.slice(0, i), s.slice(i + 1)];
  }
  return null;
}

// Düğümde geçen semboller (fonksiyon adları hariç)
export function semboller(dugum) {
  const s = new Set();
  dugum.traverse((n, yol, ust) => {
    if (n.isSymbolNode && !(ust && ust.isFunctionNode && yol === 'fn')) s.add(n.name);
  });
  return s;
}

// Düğümde çağrılan fonksiyon adları
function cagrilar(dugum) {
  const s = new Set();
  dugum.traverse((n) => { if (n.isFunctionNode && n.fn.isSymbolNode) s.add(n.fn.name); });
  return s;
}

// Tek bir satırı çözümle. Dönüş: { tur, ... } ya da { tur: 'hata', mesaj }
export function cozumle(metin) {
  const m = (metin || '').trim();
  if (!m) return { tur: 'bos' };
  try {
    // nokta: (a, b)
    if (m.startsWith('(') && m.endsWith(')')) {
      const parca = virguldenBol(m.slice(1, -1));
      if (parca) {
        const xd = math.parse(parca[0]), yd = math.parse(parca[1]);
        return { tur: 'nokta', xd, yd, kullanir: birlesim(semboller(xd), semboller(yd)), cagirir: birlesim(cagrilar(xd), cagrilar(yd)) };
      }
    }
    if (/[<>]/.test(m)) return { tur: 'hata', mesaj: 'Eşitsizlikler henüz desteklenmiyor.' };
    const esit = m.split('=');
    if (esit.length > 2) return { tur: 'hata', mesaj: 'Birden fazla "=" var.' };

    if (esit.length === 1) {
      const d = math.parse(m);
      const s = semboller(d);
      if (s.has('y')) return { tur: 'hata', mesaj: 'y içeren ifade için "=" gerekli, ör. x^2 + y^2 = 4' };
      if (s.has('x')) return { tur: 'fonk', d, kullanir: s, cagirir: cagrilar(d) };
      return { tur: 'deger', d, kullanir: s, cagirir: cagrilar(d) };
    }

    const sol = math.parse(esit[0]), sag = math.parse(esit[1]);
    const ss = semboller(sol), sg = semboller(sag);

    // f(x) = ...
    if (sol.isFunctionNode && sol.fn.isSymbolNode && sol.args.length === 1 && sol.args[0].isSymbolNode) {
      const ad = sol.fn.name, param = sol.args[0].name;
      if (bilinen(ad)) return { tur: 'hata', mesaj: `"${ad}" yerleşik bir fonksiyon; başka ad seç.` };
      const kullanir = new Set([...sg].filter((v) => v !== param));
      return { tur: 'tanim', ad, param, d: sag, kullanir, cagirir: cagrilar(sag) };
    }
    if (sol.isSymbolNode && sol.name === 'y' && !sg.has('y')) return { tur: 'fonk', d: sag, kullanir: sg, cagirir: cagrilar(sag) };
    if (sag.isSymbolNode && sag.name === 'y' && !ss.has('y')) return { tur: 'fonk', d: sol, kullanir: ss, cagirir: cagrilar(sol) };
    if (sol.isSymbolNode && sol.name === 'x' && !sg.has('x')) return { tur: 'fonkY', d: sag, kullanir: sg, cagirir: cagrilar(sag) };
    if (sol.isSymbolNode && !OZEL.has(sol.name) && !sg.has('x') && !sg.has('y')) {
      if (bilinen(sol.name)) return { tur: 'hata', mesaj: `"${sol.name}" yerleşik bir ad.` };
      return { tur: 'degisken', ad: sol.name, d: sag, kullanir: sg, cagirir: cagrilar(sag) };
    }
    // örtük: sol − sağ = 0
    const d = new math.OperatorNode('-', 'subtract', [sol, sag]);
    return { tur: 'ortuk', d, kullanir: birlesim(ss, sg), cagirir: birlesim(cagrilar(sol), cagrilar(sag)) };
  } catch (e) {
    return { tur: 'hata', mesaj: e.message };
  }
}

function birlesim(a, b) { return new Set([...a, ...b]); }

// LaTeX önizleme metni
export function texle(metin) {
  const m = (metin || '').trim();
  if (!m) return '';
  try {
    if (m.startsWith('(') && m.endsWith(')')) {
      const p = virguldenBol(m.slice(1, -1));
      if (p) return `\\left(${math.parse(p[0]).toTex()},\\ ${math.parse(p[1]).toTex()}\\right)`;
    }
    return m.split('=').map((p) => math.parse(p).toTex({ implicit: 'hide', parenthesis: 'auto' })).join(' = ');
  } catch {
    return null;
  }
}

// Bütün satırları birlikte değerlendir.
// Dönüş: { sonuclar: [{ tur, katman?, deger?, mesaj? }], serbestler: [ad...] }
export function hepsiniDerle(metinler, kaydiricilar, renkler) {
  const cozum = metinler.map(cozumle);
  const kapsam = {};
  const tanimli = new Set(['x', 'y']);
  for (const c of cozum) if (c.tur === 'tanim' || c.tur === 'degisken') tanimli.add(c.ad);

  // tanımsız semboller → kaydırıcı
  const serbestler = new Set();
  for (const c of cozum) {
    if (!c.kullanir) continue;
    for (const s of c.kullanir) if (!tanimli.has(s) && !bilinen(s)) serbestler.add(s);
    for (const f of c.cagirir || []) if (!tanimli.has(f) && !bilinen(f)) c.hataMesaji = `Tanımsız fonksiyon: ${f}`;
  }
  for (const s of serbestler) kapsam[s] = kaydiricilar[s]?.deger ?? 1;

  // Kullanıcı fonksiyonları: çağrıldığında kendi kapsamında değerlendirilir
  for (const c of cozum) {
    if (c.tur !== 'tanim') continue;
    const derli = c.d.compile();
    const yerel = Object.create(kapsam);
    kapsam[c.ad] = (v) => { yerel[c.param] = v; return sayiya(derli.evaluate(yerel)); };
  }
  // Değişkenler: bağımlılık sırası bilinmediği için birkaç tur dene
  const degiskenler = cozum.filter((c) => c.tur === 'degisken');
  for (let tur = 0; tur <= degiskenler.length; tur++) {
    for (const c of degiskenler) {
      try { kapsam[c.ad] = sayiya(c.d.evaluate(kapsam)); c.deger = kapsam[c.ad]; c.hataMesaji = null; }
      catch (e) { c.hataMesaji = e.message; }
    }
  }

  const sonuclar = cozum.map((c, i) => {
    const renk = renkler[i];
    if (c.tur === 'hata') return { tur: 'hata', mesaj: c.mesaj };
    if (c.hataMesaji) return { tur: 'hata', mesaj: c.hataMesaji };
    try {
      if (c.tur === 'fonk' || (c.tur === 'tanim' && c.param === 'x')) {
        const derli = c.d.compile();
        const s = Object.create(kapsam);
        return { tur: c.tur, katman: { tur: 'fonk', renk, f: (x) => { s.x = x; return sayiya(derli.evaluate(s)); } } };
      }
      if (c.tur === 'fonkY') {
        const derli = c.d.compile();
        const s = Object.create(kapsam);
        return { tur: c.tur, katman: { tur: 'fonkY', renk, f: (y) => { s.y = y; return sayiya(derli.evaluate(s)); } } };
      }
      if (c.tur === 'ortuk') {
        const derli = c.d.compile();
        const s = Object.create(kapsam);
        return { tur: c.tur, katman: { tur: 'ortuk', renk, F: (x, y) => { s.x = x; s.y = y; return sayiya(derli.evaluate(s)); } } };
      }
      if (c.tur === 'nokta') {
        const x = sayiya(c.xd.evaluate(Object.create(kapsam)));
        const y = sayiya(c.yd.evaluate(Object.create(kapsam)));
        return { tur: c.tur, katman: { tur: 'nokta', renk, xs: [x], ys: [y], boyut: 4 } };
      }
      if (c.tur === 'deger') return { tur: c.tur, deger: sayiya(c.d.evaluate(Object.create(kapsam))) };
      if (c.tur === 'degisken') return { tur: c.tur, deger: c.deger };
      return { tur: c.tur };
    } catch (e) {
      return { tur: 'hata', mesaj: e.message };
    }
  });

  return { sonuclar, serbestler: [...serbestler].sort() };
}

// Kod bloğundaki ciz(..., {fonksiyonlar: [...]}) için tek fonksiyon derle
export function fonkDerle(metin, renk) {
  const { sonuclar } = hepsiniDerle([metin], {}, [renk]);
  const s = sonuclar[0];
  if (!s.katman) throw new Error(s.mesaj || `"${metin}" çizilebilir bir fonksiyon değil`);
  return { ...s.katman, ad: metin };
}

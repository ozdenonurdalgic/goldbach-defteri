// Kanvas üzerinde şekiller (çizgi, daire, dikdörtgen), seçim, taşıma ve gruplar.
//
// defter.sekiller: [{ id, tur: 'cizgi'|'daire'|'dikdortgen', x1, y1, x2, y2 }]  (daire = kutuya çizilen elips)
// defter.gruplar:  [{ id, ad, uyeler: [blok ya da şekil id] }]  — bir öğe en fazla bir grupta
//
// Uç noktalar kareli zemine (20 px) yapışır; Alt basılıyken yapışma kapalı.
// Shift: çizgide 45° adımlar, daire/dikdörtgende eşit kenar.

import { asalMi } from './goldbach.js';

const SVG = 'http://www.w3.org/2000/svg';
const MUREKKEP = '#1d2330';
export const RENKLER = ['#1d2330', '#c0392b', '#2d70b3', '#388c46', '#e67e22', '#6042a6'];
export const KALINLIKLAR = [1, 2, 4];

export function cizimKur(api) {
  const { sayfa, dunya, dunyaya, yasla, degisti, bildir, blokKap } = api;
  const defter = () => api.defter();

  let arac = 'sec';
  const secim = new Set();
  const stil = { renk: MUREKKEP, kalinlik: 2 }; // yeni şekillerin rengi ve kalınlığı

  const svg = document.createElementNS(SVG, 'svg');
  svg.classList.add('sekil-katmani');
  const grupKatmani = document.createElement('div');
  grupKatmani.className = 'grup-katmani';
  const ortu = document.createElement('div'); // çizim aracı seçiliyken imleci yakalar
  ortu.className = 'cizim-ortusu';

  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const sekiller = () => (defter().sekiller ||= []);
  const gruplar = () => (defter().gruplar ||= []);
  const yapis = (v, e) => (e.altKey ? v : yasla(v));
  const varMi = (i) => defter().bloklar.some((b) => b.id === i) || sekiller().some((s) => s.id === i);

  function grubu(i) { return gruplar().find((g) => g.uyeler.includes(i)); }
  function uyeler(i) { const g = grubu(i); return g ? g.uyeler.filter(varMi) : [i]; }

  // Öğenin dünya koordinatlarında kutusu
  function kutu(i) {
    const s = sekiller().find((x) => x.id === i);
    if (s) return { x0: Math.min(s.x1, s.x2), y0: Math.min(s.y1, s.y2), x1: Math.max(s.x1, s.x2), y1: Math.max(s.y1, s.y2) };
    const b = defter().bloklar.find((x) => x.id === i);
    const kap = blokKap(i);
    if (!b?.konum || !kap) return null;
    return { x0: b.konum.x, y0: b.konum.y, x1: b.konum.x + kap.offsetWidth, y1: b.konum.y + kap.offsetHeight };
  }

  // ---------- çizim ----------

  // ---------- Goldbach katlaması ----------
  // 2k için: alt sıra 0..k soldan sağa, k'da yukarı kıvrılır, üst sıra k+1..2k sağdan sola.
  // Böylece i ile 2k−i üst üste gelir. Asal: mavi, değil: kırmızı; iki asal karşılıklıysa ince mavi bağ.
  const KAT_ADIM = 20, KAT_YUKSEKLIK = 80;
  const ASAL = '#2d70b3', BILESIK = '#c0392b';

  function katlamaBoyut(s) {
    s.x2 = s.x1 + s.k * KAT_ADIM;
    s.y2 = s.y1 + KAT_YUKSEKLIK;
  }

  function el(ad, ozellik) {
    const e = document.createElementNS(SVG, ad);
    for (const [a, v] of Object.entries(ozellik)) e.setAttribute(a, v);
    return e;
  }

  function katlamaEl(s) {
    katlamaBoyut(s);
    const { x1: x, y1: ust, y2: alt, k } = s;
    const g = el('g', {});
    const bx = (i) => x + i * KAT_ADIM; // alt sırada i'nin, üst sırada 2k−i'nin x'i
    // bağlar (en altta)
    // i = k: k asalsa 2k = k + k; bağ kıvrımın kendisi olur
    for (let i = 0; i <= k; i++) {
      if (asalMi(i) && asalMi(2 * k - i)) g.append(el('line', { x1: bx(i), y1: alt, x2: bx(i), y2: ust, class: 'katlama-bag' }));
    }
    // köşeli ters C
    g.append(el('polyline', { points: `${bx(0)},${alt} ${bx(k)},${alt} ${bx(k)},${ust} ${bx(0)},${ust}`, class: 'katlama-hat' }));
    if (asalMi(k)) g.append(el('line', { x1: bx(k), y1: alt, x2: bx(k), y2: ust, class: 'katlama-kivrim-asal' }));
    // noktalar ve sayılar
    const nokta = (n, cx, cy, etiketY) => {
      g.append(el('circle', { cx, cy, r: 4, fill: asalMi(n) ? ASAL : BILESIK }));
      const t = el('text', { x: cx, y: etiketY, class: 'katlama-sayi' });
      t.textContent = n;
      g.append(t);
    };
    for (let i = 0; i <= k; i++) nokta(i, bx(i), alt, alt + 16);
    for (let i = 0; i < k; i++) nokta(2 * k - i, bx(i), ust, ust - 8);
    const baslik = el('text', { x: bx(k) + 10, y: (ust + alt) / 2 + 4, class: 'katlama-baslik' });
    baslik.textContent = `2k = ${2 * k}`;
    g.append(baslik);

    // tıklama alanı: tüm şekil (taşıma / seçme)
    const vur = el('rect', { x: x - 8, y: ust - 20, width: k * KAT_ADIM + 16, height: KAT_YUKSEKLIK + 40, class: 'katlama-vurus' + (secim.has(s.id) ? ' secili' : '') });
    vur.addEventListener('pointerdown', (e) => {
      if (arac !== 'sec' || e.button !== 0) return;
      e.stopPropagation();
      tasimaBaslat(s.id, e);
    });
    g.append(vur);
    // kıvrım tutamağı: sağa/sola sürükle → k artar/azalır
    const tut = el('rect', { x: bx(k) - 6, y: ust, width: 12, height: KAT_YUKSEKLIK, class: 'katlama-tutamak' });
    tut.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const k0 = s.k;
      surukle(tut, e, (dx) => {
        const yeni = Math.max(1, k0 + Math.round(dx / KAT_ADIM));
        if (yeni !== s.k) { s.k = yeni; sekilleriCiz(); }
      });
    });
    g.append(tut);
    return g;
  }

  // ---------- Goldbach çemberi ----------
  // 0..2k çember üzerinde: k en üstte, i ile 2k−i dikey eksene göre simetrik (yatay kirişle karşılıklı).
  // 0 ile 2k en altta, aralarında bir adımlık boşluk. Noktalar arası yay ~20 px.
  function cemberYaricap(k) { return Math.max(40, ((2 * k + 1) * KAT_ADIM) / (2 * Math.PI)); }
  function cemberBoyut(s, merkez) {
    const R = cemberYaricap(s.k);
    const m = merkez || { x: s.x1 + (s.x2 - s.x1) / 2, y: s.y1 + (s.y2 - s.y1) / 2 };
    s.x1 = m.x - R; s.y1 = m.y - R; s.x2 = m.x + R; s.y2 = m.y + R;
  }
  function cemberEl(s) {
    const { k } = s;
    const R = cemberYaricap(k);
    const cx = s.x1 + R, cy = s.y1 + R;
    const aci = (n) => (2 * Math.PI * (n - k)) / (2 * k + 1); // üstten saat yönünde
    const nx = (n, r = R) => cx + r * Math.sin(aci(n));
    const ny = (n, r = R) => cy - r * Math.cos(aci(n));
    const g = el('g', {});
    for (let i = 0; i < k; i++) {
      if (asalMi(i) && asalMi(2 * k - i)) g.append(el('line', { x1: nx(i), y1: ny(i), x2: nx(2 * k - i), y2: ny(2 * k - i), class: 'katlama-bag' }));
    }
    // 0'dan 2k'ya yay (alttaki boşluk açık kalır)
    const yay = [];
    for (let t = 0; t <= 2 * k * 8; t++) { const n = t / 8; yay.push(`${nx(n)},${ny(n)}`); }
    g.append(el('polyline', { points: yay.join(' '), class: 'katlama-hat' }));
    for (let n = 0; n <= 2 * k; n++) {
      g.append(el('circle', { cx: nx(n), cy: ny(n), r: 4, fill: asalMi(n) ? ASAL : BILESIK }));
      const t = el('text', { x: nx(n, R + 13), y: ny(n, R + 13) + 3, class: 'katlama-sayi' });
      t.textContent = n;
      g.append(t);
    }
    // k asalsa 2k = k + k: en üstteki noktaya halka
    if (asalMi(k)) g.append(el('circle', { cx: nx(k), cy: ny(k), r: 8, class: 'cember-kk' }));
    const baslik = el('text', { x: cx, y: cy + 4, class: 'katlama-baslik', 'text-anchor': 'middle' });
    baslik.textContent = `2k = ${2 * k}`;
    g.append(baslik);

    const vur = el('circle', { cx, cy, r: R + 20, class: 'katlama-vurus' + (secim.has(s.id) ? ' secili' : '') });
    vur.addEventListener('pointerdown', (e) => {
      if (arac !== 'sec' || e.button !== 0) return;
      e.stopPropagation();
      tasimaBaslat(s.id, e);
    });
    g.append(vur);
    // tepedeki tutamak: sağa/sola sürükle → k artar/azalır (merkez sabit)
    const tut = el('rect', { x: nx(k) - 14, y: ny(k) - 22, width: 28, height: 30, class: 'katlama-tutamak' });
    tut.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const k0 = s.k, merkez = { x: cx, y: cy };
      surukle(tut, e, (dx) => {
        const yeni = Math.max(1, k0 + Math.round(dx / KAT_ADIM));
        if (yeni !== s.k) { s.k = yeni; cemberBoyut(s, merkez); sekilleriCiz(); }
      });
    });
    g.append(tut);
    return g;
  }

  // ---------- Goldbach spirali ----------
  // Arşimet spirali: n'inci sayı θ = 2πn/m açısında, r = a + b·n/m yarıçapında (her turda b kadar büyür).
  // m: bir turdaki sayı adedi; aynı kalanı (mod m) veren sayılar aynı ışına düşer.
  const SPIRAL_A = 24, SPIRAL_B = 34;
  function spiralYaricap(s) { return SPIRAL_A + (SPIRAL_B * 2 * s.k) / s.m + 22; }
  function spiralBoyut(s, merkez) {
    const R = spiralYaricap(s);
    const m = merkez || { x: s.x1 + (s.x2 - s.x1) / 2, y: s.y1 + (s.y2 - s.y1) / 2 };
    s.x1 = m.x - R; s.y1 = m.y - R; s.x2 = m.x + R; s.y2 = m.y + R;
  }
  function spiralEl(s) {
    const { k, m } = s;
    const cx = (s.x1 + s.x2) / 2, cy = (s.y1 + s.y2) / 2;
    const r = (n) => SPIRAL_A + (SPIRAL_B * n) / m;
    const nx = (n, ek = 0) => cx + (r(n) + ek) * Math.sin((2 * Math.PI * n) / m);
    const ny = (n, ek = 0) => cy - (r(n) + ek) * Math.cos((2 * Math.PI * n) / m);
    const g = el('g', {});
    // m ışını (mod m kalan sınıfları), çok soluk
    for (let j = 0; j < m; j++) {
      const n = 2 * k - ((((2 * k - j) % m) + m) % m); // ≤ 2k, ≡ j (mod m) olan en büyük sayı
      if (n >= 0) g.append(el('line', { x1: cx, y1: cy, x2: nx(n), y2: ny(n), class: 'spiral-isin' }));
    }
    for (let i = 0; i < k; i++) {
      if (asalMi(i) && asalMi(2 * k - i)) g.append(el('line', { x1: nx(i), y1: ny(i), x2: nx(2 * k - i), y2: ny(2 * k - i), class: 'katlama-bag' }));
    }
    const yay = [];
    for (let t = 0; t <= 2 * k * 8; t++) { const n = t / 8; yay.push(`${nx(n)},${ny(n)}`); }
    g.append(el('polyline', { points: yay.join(' '), class: 'katlama-hat' }));
    for (let n = 0; n <= 2 * k; n++) {
      g.append(el('circle', { cx: nx(n), cy: ny(n), r: 4, fill: asalMi(n) ? ASAL : BILESIK }));
      const t = el('text', { x: nx(n, 11), y: ny(n, 11) + 3, class: 'katlama-sayi' });
      t.textContent = n;
      g.append(t);
    }
    if (asalMi(k)) g.append(el('circle', { cx: nx(k), cy: ny(k), r: 8, class: 'cember-kk' }));
    const baslik = el('text', { x: cx, y: s.y1 - 6, class: 'katlama-baslik', 'text-anchor': 'middle' });
    baslik.textContent = `2k = ${2 * k}, m = ${m}`;
    g.append(baslik);

    const vur = el('circle', { cx, cy, r: spiralYaricap(s), class: 'katlama-vurus' + (secim.has(s.id) ? ' secili' : '') });
    vur.addEventListener('pointerdown', (e) => {
      if (arac !== 'sec' || e.button !== 0) return;
      e.stopPropagation();
      tasimaBaslat(s.id, e);
    });
    g.append(vur);
    // uçtaki (2k) tutamak → k; merkezdeki tutamak → m. Sağa/sola sürükle.
    const tutamak = (x, y, ozellik, baslik_) => {
      const t = el('circle', { cx: x, cy: y, r: 10, class: 'katlama-tutamak' });
      const ti = el('title', {}); ti.textContent = baslik_; t.append(ti);
      t.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        const v0 = s[ozellik], merkez = { x: cx, y: cy };
        surukle(t, e, (dx) => {
          const yeni = Math.max(ozellik === 'm' ? 2 : 1, v0 + Math.round(dx / KAT_ADIM));
          if (yeni !== s[ozellik]) { s[ozellik] = yeni; spiralBoyut(s, merkez); sekilleriCiz(); }
        });
      });
      g.append(t);
    };
    tutamak(nx(2 * k), ny(2 * k), 'k', 'Sağa/sola sürükle: k');
    tutamak(cx, cy, 'm', 'Sağa/sola sürükle: m (bir turdaki sayı)');
    return g;
  }

  // ---------- çift kollu (Fermat tipi) spiral ----------
  // t = n − k; P(t) = işaret(t) · r(|t|) · (sin, −cos)(2π|t|/m). P(−t) = −P(t):
  // n ile 2k − n merkeze göre tam karşı karşıya (180°) ve aynı yarıçapta. k merkezde.
  // f: 'dogrusal' → r = R0 + B·|t|/m (turlar arası sabit),  'kok' → r = R0 + C·√(|t|/m) (Fermat).
  const CIFT_R0 = 14, CIFT_B = 40, CIFT_C = 90;
  function ciftR(s, u) { return u === 0 ? 0 : CIFT_R0 + (s.f === 'kok' ? CIFT_C * Math.sqrt(u / s.m) : (CIFT_B * u) / s.m); }
  function ciftBoyut(s, merkez) {
    const R = ciftR(s, s.k) + 22;
    const m = merkez || { x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 };
    s.x1 = m.x - R; s.y1 = m.y - R; s.x2 = m.x + R; s.y2 = m.y + R;
  }
  function ciftEl(s) {
    const { k, m } = s;
    const cx = (s.x1 + s.x2) / 2, cy = (s.y1 + s.y2) / 2;
    const P = (n, ek = 0) => {
      const t = n - k, u = Math.abs(t);
      if (u === 0) return [cx, cy];
      const r = (ciftR(s, u) + ek) * Math.sign(t), a = (2 * Math.PI * u) / m;
      return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
    };
    const g = el('g', {});
    for (let i = 0; i < k; i++) {
      if (asalMi(i) && asalMi(2 * k - i)) {
        const [x1, y1] = P(i), [x2, y2] = P(2 * k - i);
        g.append(el('line', { x1, y1, x2, y2, class: 'katlama-bag' }));
      }
    }
    const yay = [];
    for (let t = 0; t <= 2 * k * 8; t++) yay.push(P(t / 8).join(','));
    g.append(el('polyline', { points: yay.join(' '), class: 'katlama-hat' }));
    for (let n = 0; n <= 2 * k; n++) {
      const [x, y] = P(n);
      g.append(el('circle', { cx: x, cy: y, r: 4, fill: asalMi(n) ? ASAL : BILESIK }));
      if (n === k) continue;
      const [lx, ly] = P(n, 11);
      const t = el('text', { x: lx, y: ly + 3, class: 'katlama-sayi' });
      t.textContent = n;
      g.append(t);
    }
    if (asalMi(k)) g.append(el('circle', { cx, cy, r: 8, class: 'cember-kk' }));
    const baslik = el('text', { x: cx, y: s.y1 - 6, class: 'katlama-baslik cift-baslik', 'text-anchor': 'middle' });
    baslik.textContent = `2k = ${2 * k}, m = ${m}, r ~ ${s.f === 'kok' ? '√t' : 't'}`;
    const ti = el('title', {}); ti.textContent = 'Tıkla: yarıçap büyümesi doğrusal ↔ karekök';
    baslik.append(ti);
    baslik.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      s.f = s.f === 'kok' ? 'dogrusal' : 'kok';
      ciftBoyut(s, { x: cx, y: cy });
      degisti();
      sekilleriCiz();
    });
    g.append(baslik);

    const vur = el('circle', { cx, cy, r: ciftR(s, k) + 22, class: 'katlama-vurus' + (secim.has(s.id) ? ' secili' : '') });
    vur.addEventListener('pointerdown', (e) => {
      if (arac !== 'sec' || e.button !== 0) return;
      e.stopPropagation();
      tasimaBaslat(s.id, e);
    });
    g.append(vur);
    const tutamak = (x, y, ozellik, ipucu) => {
      const t = el('circle', { cx: x, cy: y, r: 10, class: 'katlama-tutamak' });
      const tt = el('title', {}); tt.textContent = ipucu; t.append(tt);
      t.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        const v0 = s[ozellik], merkez = { x: cx, y: cy };
        surukle(t, e, (dx) => {
          const yeni = Math.max(ozellik === 'm' ? 2 : 1, v0 + Math.round(dx / KAT_ADIM));
          if (yeni !== s[ozellik]) { s[ozellik] = yeni; ciftBoyut(s, merkez); sekilleriCiz(); }
        });
      });
      g.append(t);
    };
    tutamak(...P(2 * k), 'k', 'Sağa/sola sürükle: k');
    tutamak(cx, cy, 'm', 'Sağa/sola sürükle: m (bir turdaki sayı)');
    return g;
  }

  // M: katlama, O: çember, S: spiral, W: çift kollu spiral
  function katlamaEkle(tur = 'katlama') {
    const cevap = prompt('k (2k çift sayı):', '10');
    if (cevap === null) return;
    const k = Math.floor(Number(cevap));
    if (!(k >= 1)) return bildir('k pozitif bir tam sayı olmalı.');
    const r = sayfa.getBoundingClientRect();
    const p = sonFare || { x: r.left + r.width / 3, y: r.top + r.height / 3 };
    const d = dunyaya(p.x, p.y);
    const s = { id: id(), tur, k, x1: yasla(d.x), y1: yasla(d.y) };
    if (tur === 'cift') {
      const mc = prompt('m (bir turdaki sayı adedi):', '6');
      if (mc === null) return;
      s.m = Math.max(2, Math.floor(Number(mc)) || 6);
      s.f = 'dogrusal';
      ciftBoyut(s, { x: yasla(d.x), y: yasla(d.y) });
    } else if (tur === 'spiral') {
      const mc = prompt('m (bir turdaki sayı adedi):', '6');
      if (mc === null) return;
      s.m = Math.max(2, Math.floor(Number(mc)) || 6);
      spiralBoyut(s, { x: yasla(d.x), y: yasla(d.y) });
    } else if (tur === 'cember') cemberBoyut(s, { x: yasla(d.x), y: yasla(d.y) });
    else katlamaBoyut(s);
    sekiller().push(s);
    secim.clear();
    secim.add(s.id);
    degisti();
    secimGoster();
  }

  let sonFare = null;
  sayfa.addEventListener('pointermove', (e) => { sonFare = { x: e.clientX, y: e.clientY }; });
  sayfa.addEventListener('pointerleave', () => { sonFare = null; });

  function sekilEl(s) {
    if (s.tur === 'katlama') return katlamaEl(s);
    if (s.tur === 'cember') return cemberEl(s);
    if (s.tur === 'spiral') return spiralEl(s);
    if (s.tur === 'cift') return ciftEl(s);
    const g = document.createElementNS(SVG, 'g');
    const yap = () => {
      if (s.tur === 'cizgi') {
        const l = document.createElementNS(SVG, 'line');
        l.setAttribute('x1', s.x1); l.setAttribute('y1', s.y1); l.setAttribute('x2', s.x2); l.setAttribute('y2', s.y2);
        return l;
      }
      const x = Math.min(s.x1, s.x2), y = Math.min(s.y1, s.y2), w = Math.abs(s.x2 - s.x1), h = Math.abs(s.y2 - s.y1);
      if (s.tur === 'daire') {
        const e = document.createElementNS(SVG, 'ellipse');
        e.setAttribute('cx', x + w / 2); e.setAttribute('cy', y + h / 2); e.setAttribute('rx', w / 2); e.setAttribute('ry', h / 2);
        return e;
      }
      const r = document.createElementNS(SVG, 'rect');
      r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', w); r.setAttribute('height', h);
      return r;
    };
    const gor = yap();
    gor.setAttribute('class', 'sekil');
    gor.setAttribute('stroke', s.renk || MUREKKEP);
    gor.setAttribute('stroke-width', s.kalinlik || 2);
    const vur = yap(); // geniş tıklama alanı; seçiliyken mavi hale
    vur.setAttribute('class', 'sekil-vurus' + (secim.has(s.id) ? ' secili' : ''));
    vur.addEventListener('pointerdown', (e) => {
      if (arac !== 'sec' || e.button !== 0) return;
      e.stopPropagation();
      tasimaBaslat(s.id, e);
    });
    g.append(gor, vur);
    return g;
  }

  function tutamaklar(s) {
    const g = document.createElementNS(SVG, 'g');
    for (const uc of [1, 2]) {
      const c = document.createElementNS(SVG, 'circle');
      c.setAttribute('cx', s['x' + uc]); c.setAttribute('cy', s['y' + uc]); c.setAttribute('r', 5);
      c.setAttribute('class', 'sekil-tutamak');
      c.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const bas = { ...s };
        surukle(c, e, (dx, dy, ev) => {
          s['x' + uc] = yapis(bas['x' + uc] + dx, ev);
          s['y' + uc] = yapis(bas['y' + uc] + dy, ev);
          sekilleriCiz();
        });
      });
      g.append(c);
    }
    return g;
  }

  function sekilleriCiz() {
    svg.replaceChildren();
    for (const s of sekiller()) svg.append(sekilEl(s));
    const tek = secim.size === 1 && sekiller().find((s) => secim.has(s.id));
    if (tek && !['katlama', 'cember', 'spiral', 'cift'].includes(tek.tur) && !grubu(tek.id)) svg.append(tutamaklar(tek));
    gruplariCiz();
  }

  function gruplariCiz() {
    grupKatmani.replaceChildren();
    // boş ya da tek üyeli kalan grupları temizle
    const once = gruplar().length;
    defter().gruplar = gruplar().filter((g) => (g.uyeler = g.uyeler.filter(varMi)).length > 1);
    if (gruplar().length !== once) degisti();
    for (const g of gruplar()) {
      const kutular = g.uyeler.map(kutu).filter(Boolean);
      if (!kutular.length) continue;
      const k = {
        x0: Math.min(...kutular.map((b) => b.x0)) - 8, y0: Math.min(...kutular.map((b) => b.y0)) - 8,
        x1: Math.max(...kutular.map((b) => b.x1)) + 8, y1: Math.max(...kutular.map((b) => b.y1)) + 8,
      };
      const d = document.createElement('div');
      d.className = 'grup-kutu' + (g.uyeler.every((u) => secim.has(u)) ? ' secili' : '');
      Object.assign(d.style, { left: k.x0 + 'px', top: k.y0 + 'px', width: k.x1 - k.x0 + 'px', height: k.y1 - k.y0 + 'px' });
      const et = document.createElement('div');
      et.className = 'grup-ad';
      et.textContent = g.ad;
      et.title = 'Sürükle: grubu taşı · çift tık: yeniden adlandır';
      et.addEventListener('pointerdown', (e) => { e.stopPropagation(); tasimaBaslat(g.uyeler[0], e); });
      et.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const ad = prompt('Grup adı:', g.ad);
        if (ad?.trim()) { g.ad = ad.trim(); api.grupAdlandi(g); degisti(); gruplariCiz(); }
      });
      d.append(et);
      grupKatmani.append(d);
    }
  }

  // ---------- seçim ----------

  function secimGoster() {
    for (const b of defter().bloklar) blokKap(b.id)?.classList.toggle('secili', secim.has(b.id));
    sekilleriCiz();
  }

  function sec(i, ekle) {
    if (!ekle) secim.clear();
    for (const u of uyeler(i)) secim.add(u);
    secimGoster();
  }

  function secimTemizle() {
    if (!secim.size) return;
    secim.clear();
    secimGoster();
  }

  // Shift + boşluğu sürükle: dikdörtgenle seç
  function secimKutusu(e) {
    const bas = dunyaya(e.clientX, e.clientY);
    const kutuEl = document.createElement('div');
    kutuEl.className = 'secim-kutusu';
    dunya.append(kutuEl);
    surukle(sayfa, e, (dx, dy) => {
      const x0 = Math.min(bas.x, bas.x + dx), y0 = Math.min(bas.y, bas.y + dy);
      Object.assign(kutuEl.style, { left: x0 + 'px', top: y0 + 'px', width: Math.abs(dx) + 'px', height: Math.abs(dy) + 'px' });
      secim.clear();
      const x1 = x0 + Math.abs(dx), y1 = y0 + Math.abs(dy);
      for (const i of [...defter().bloklar.map((b) => b.id), ...sekiller().map((s) => s.id)]) {
        const k = kutu(i);
        if (k && k.x0 >= x0 && k.y0 >= y0 && k.x1 <= x1 && k.y1 <= y1) for (const u of uyeler(i)) secim.add(u);
      }
      secimGoster();
    }, () => kutuEl.remove(), false);
  }

  // ---------- taşıma ----------

  // Öğeyi (seçili değilse seçerek) ve seçimdeki her şeyi birlikte taşı
  function tasimaBaslat(i, e) {
    if (!secim.has(i)) sec(i, e.shiftKey);
    else if (e.shiftKey) { for (const u of uyeler(i)) secim.delete(u); secimGoster(); return; }
    const bas = new Map();
    for (const u of secim) {
      const b = defter().bloklar.find((x) => x.id === u);
      if (b) bas.set(u, { b, x: b.konum.x, y: b.konum.y });
      const s = sekiller().find((x) => x.id === u);
      if (s) bas.set(u, { s, ...s });
    }
    surukle(e.currentTarget || e.target, e, (dx, dy, ev) => {
      dx = ev.altKey ? dx : yasla(dx);
      dy = ev.altKey ? dy : yasla(dy);
      for (const [u, o] of bas) {
        if (o.b) {
          o.b.konum.x = o.x + dx; o.b.konum.y = o.y + dy;
          const kap = blokKap(u);
          if (kap) { kap.style.left = o.b.konum.x + 'px'; kap.style.top = o.b.konum.y + 'px'; }
        } else {
          o.s.x1 = o.x1 + dx; o.s.y1 = o.y1 + dy; o.s.x2 = o.x2 + dx; o.s.y2 = o.y2 + dy;
        }
      }
      sekilleriCiz();
    });
  }

  // fn(dx, dy, olay) dünya biriminde; bırakınca oynadıysa kaydeder.
  // Dinleyiciler window'da: sürüklenen SVG öğesi yeniden çizilip DOM'dan çıksa da sürer.
  function surukle(el, e, fn, bitis, kaydet = true) {
    e.preventDefault();
    const z = api.gorunum().z;
    const bas = { x: e.clientX, y: e.clientY };
    let oynadi = false;
    const hareket = (ev) => { oynadi = true; fn((ev.clientX - bas.x) / z, (ev.clientY - bas.y) / z, ev); };
    const birak = () => {
      window.removeEventListener('pointermove', hareket);
      window.removeEventListener('pointerup', birak);
      window.removeEventListener('pointercancel', birak);
      bitis?.();
      if (oynadi && kaydet) degisti();
    };
    window.addEventListener('pointermove', hareket);
    window.addEventListener('pointerup', birak);
    window.addEventListener('pointercancel', birak);
  }

  // ---------- şekil çizme ----------

  ortu.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const p = dunyaya(e.clientX, e.clientY);
    const s = { id: id(), tur: arac, ...stil, x1: yapis(p.x, e), y1: yapis(p.y, e), x2: yapis(p.x, e), y2: yapis(p.y, e) };
    sekiller().push(s);
    surukle(ortu, e, (dx, dy, ev) => {
      let x2 = yapis(p.x + dx, ev), y2 = yapis(p.y + dy, ev);
      if (ev.shiftKey) {
        const w = x2 - s.x1, h = y2 - s.y1;
        if (s.tur === 'cizgi') {
          const a = Math.round(Math.atan2(h, w) / (Math.PI / 4)) * (Math.PI / 4), r = Math.hypot(w, h);
          x2 = s.x1 + Math.round(Math.cos(a) * r); y2 = s.y1 + Math.round(Math.sin(a) * r);
        } else {
          const m = Math.max(Math.abs(w), Math.abs(h));
          x2 = s.x1 + Math.sign(w || 1) * m; y2 = s.y1 + Math.sign(h || 1) * m;
        }
      }
      s.x2 = x2; s.y2 = y2;
      sekilleriCiz();
    }, () => {
      // tıklayıp bırakınca oluşan boş şekli at
      if (s.x1 === s.x2 && s.y1 === s.y2) sekiller().splice(sekiller().indexOf(s), 1);
      sekilleriCiz();
    });
  });

  function aracSec(a) {
    arac = a;
    ortu.hidden = a === 'sec';
    for (const d of document.querySelectorAll('[data-arac]')) d.classList.toggle('etkin', d.dataset.arac === a);
  }

  // ---------- renk ve kalınlık ----------

  function stilUygula(deg) {
    Object.assign(stil, deg);
    let degisen = false;
    for (const s of defter() ? sekiller() : []) if (secim.has(s.id)) { Object.assign(s, deg); degisen = true; }
    if (degisen) { degisti(); sekilleriCiz(); }
    for (const d of document.querySelectorAll('[data-renk]')) d.classList.toggle('etkin', d.dataset.renk === stil.renk);
    for (const d of document.querySelectorAll('[data-kalinlik]')) d.classList.toggle('etkin', Number(d.dataset.kalinlik) === stil.kalinlik);
  }
  for (const d of document.querySelectorAll('[data-renk]')) d.addEventListener('click', () => stilUygula({ renk: d.dataset.renk }));
  for (const d of document.querySelectorAll('[data-kalinlik]')) d.addEventListener('click', () => stilUygula({ kalinlik: Number(d.dataset.kalinlik) }));
  stilUygula({});

  // Seçim tam olarak bir grubun üyeleriyse o grup
  function seciliGrup() {
    return gruplar().find((g) => g.uyeler.length === secim.size && g.uyeler.every((u) => secim.has(u)));
  }

  // ---------- gruplama, silme ----------

  function grupla() {
    if (secim.size < 2) return bildir('Gruplamak için en az iki öğe seç (Shift+tık ya da Shift+sürükle).');
    const ad = prompt('Grup adı:');
    if (!ad?.trim()) return;
    for (const g of gruplar()) g.uyeler = g.uyeler.filter((u) => !secim.has(u));
    const g = { id: id(), ad: ad.trim(), uyeler: [...secim] };
    gruplar().push(g);
    api.grupAdlandi(g); // kütüphaneye kaydet
    degisti();
    secimGoster();
  }

  function grubuCoz() {
    const once = gruplar().length;
    defter().gruplar = gruplar().filter((g) => !g.uyeler.some((u) => secim.has(u)));
    if (gruplar().length !== once) { degisti(); secimGoster(); }
  }

  function seciliSil() {
    if (!secim.size) return;
    const once = structuredClone({ bloklar: defter().bloklar, sekiller: sekiller(), gruplar: gruplar() });
    defter().bloklar = defter().bloklar.filter((b) => !secim.has(b.id));
    defter().sekiller = sekiller().filter((s) => !secim.has(s.id));
    secim.clear();
    degisti();
    api.yenidenCiz();
    bildir('Seçilenler silindi.', {
      ad: 'Geri al',
      yap: () => { Object.assign(defter(), once); degisti(); api.yenidenCiz(); },
    });
  }

  // ---------- klavye ----------

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.repeat) return;
    if (e.target.closest?.('input, textarea, select, math-field, [contenteditable], .terminal-panel')) return;
    const t = e.key.toLowerCase();
    const araclar = { v: 'sec', l: 'cizgi', e: 'daire', r: 'dikdortgen' };
    if (araclar[t] && !e.altKey) { e.preventDefault(); aracSec(araclar[t]); }
    else if (t === 'm' && !e.altKey) { e.preventDefault(); katlamaEkle('katlama'); }
    else if (t === 'o' && !e.altKey) { e.preventDefault(); katlamaEkle('cember'); }
    else if (t === 's' && !e.altKey) { e.preventDefault(); katlamaEkle('spiral'); }
    else if (t === 'w' && !e.altKey) { e.preventDefault(); katlamaEkle('cift'); }
    else if (t === 'g') { e.preventDefault(); e.shiftKey ? grubuCoz() : grupla(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); seciliSil(); }
    else if (e.key === 'Escape') { aracSec('sec'); secimTemizle(); }
  });

  for (const d of document.querySelectorAll('[data-arac]')) d.addEventListener('click', () => aracSec(d.dataset.arac));

  // Araç çubuğunu aç/kapat; durum defter/ayarlar.json'da (diğer ayarlarla birleştirerek yazılır)
  const acDugme = document.getElementById('araclar-ac');
  const icerik = document.querySelector('.araclar-icerik');
  const cubukGoster = (acik) => { icerik.hidden = !acik; acDugme.textContent = acik ? 'Çizim ▾' : 'Çizim ▸'; };
  fetch('/api/ayarlar').then((y) => y.json()).then((a) => cubukGoster(!!a.cizimCubugu)).catch(() => {});
  acDugme.addEventListener('click', async () => {
    const acik = icerik.hidden;
    cubukGoster(acik);
    try {
      const a = await (await fetch('/api/ayarlar')).json();
      await fetch('/api/ayarlar', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...a, cizimCubugu: acik }) });
    } catch {}
  });
  document.getElementById('grupla')?.addEventListener('click', grupla);
  aracSec('sec');

  return {
    // uygulama ciz() sonunda çağırır: katmanları dünyaya yeniden ekle
    ciz() {
      for (const i of [...secim]) if (!varMi(i)) secim.delete(i);
      dunya.append(grupKatmani, svg);
      sayfa.append(ortu);
      secimGoster();
    },
    gruplariCiz,
    seciliGrup,
    kutu,
    tasimaBaslat,
    secimKutusu,
    secimTemizle,
  };
}

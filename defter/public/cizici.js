// Canvas tabanlı grafik çizici: eksenler, ızgara, fonksiyonlar, örtük eğriler, nokta dizileri.
// Fareyle sürükle = kaydır, tekerlek = yakınlaştır (Alt: yalnız x, Shift: yalnız y).
//
// Katman türleri:
//   { tur: 'fonk',  f: x => y, renk }          y = f(x)
//   { tur: 'fonkY', f: y => x, renk }          x = f(y)
//   { tur: 'ortuk', F: (x, y) => v, renk }     F(x, y) = 0
//   { tur: 'nokta', xs, ys, renk, boyut, ad }  nokta dizisi
//   { tur: 'cizgi', xs, ys, renk, ad }         noktaları birleştiren çizgi

export const RENKLER = ['#c0392b', '#2d70b3', '#388c46', '#6042a6', '#e67e22', '#16a085', '#7f8c8d', '#d35400'];

export class Cizici {
  constructor(kap, { pencere, pencereDegisti, yukseklik = 380 } = {}) {
    this.kap = kap;
    this.pencere = pencere || { xmin: -10, xmax: 10, ymin: -6, ymax: 6 };
    this.pencereDegisti = pencereDegisti || (() => {});
    this.katmanlar = [];

    this.tuval = document.createElement('canvas');
    this.tuval.className = 'cizici-tuval';
    this.tuval.style.height = yukseklik + 'px';
    this.ipucu = document.createElement('div');
    this.ipucu.className = 'cizici-ipucu';
    this.dugmeler = document.createElement('div');
    this.dugmeler.className = 'cizici-dugmeler';
    this.dugmeler.innerHTML =
      '<button data-is="yakin" title="Yakınlaştır">+</button>' +
      '<button data-is="uzak" title="Uzaklaştır">−</button>' +
      '<button data-is="sigdir" title="Noktalara sığdır">⤢</button>' +
      '<button data-is="sifirla" title="Varsayılan görünüm">⌂</button>';
    kap.classList.add('cizici');
    kap.append(this.tuval, this.ipucu, this.dugmeler);

    this.dugmeler.addEventListener('click', (e) => {
      const is = e.target.dataset.is;
      if (is === 'yakin') this.yakinlastir(0.8);
      if (is === 'uzak') this.yakinlastir(1.25);
      if (is === 'sigdir') this.sigdir();
      if (is === 'sifirla') this.pencereAyarla({ xmin: -10, xmax: 10, ymin: -6, ymax: 6 });
    });
    this.fareBagla();
    this.gozlemci = new ResizeObserver(() => this.ciz());
    this.gozlemci.observe(this.tuval);
  }

  katmanlarAyarla(katmanlar) {
    this.katmanlar = katmanlar;
    this.ciz();
  }

  pencereAyarla(p, bildir = true) {
    this.pencere = { ...p };
    this.ciz();
    if (bildir) this.pencereDegisti(this.pencere);
  }

  yakinlastir(k, merkez) {
    const p = this.pencere;
    const cx = merkez ? merkez[0] : (p.xmin + p.xmax) / 2;
    const cy = merkez ? merkez[1] : (p.ymin + p.ymax) / 2;
    this.pencereAyarla({
      xmin: cx - (cx - p.xmin) * k, xmax: cx + (p.xmax - cx) * k,
      ymin: cy - (cy - p.ymin) * k, ymax: cy + (p.ymax - cy) * k,
    });
  }

  // Tüm nokta katmanlarını kapsayan pencere
  sigdir() {
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (const k of this.katmanlar) {
      if (!k.xs) continue;
      for (let i = 0; i < k.xs.length; i++) {
        const x = k.xs[i], y = k.ys[i];
        if (!isFinite(x) || !isFinite(y)) continue;
        if (x < xmin) xmin = x; if (x > xmax) xmax = x;
        if (y < ymin) ymin = y; if (y > ymax) ymax = y;
      }
    }
    if (!isFinite(xmin)) return;
    const dx = (xmax - xmin) * 0.05 || 1, dy = (ymax - ymin) * 0.05 || 1;
    this.pencereAyarla({ xmin: xmin - dx, xmax: xmax + dx, ymin: ymin - dy, ymax: ymax + dy });
  }

  // ekran ↔ dünya dönüşümleri (CSS pikseli)
  ex(x) { const p = this.pencere; return ((x - p.xmin) / (p.xmax - p.xmin)) * this.g; }
  ey(y) { const p = this.pencere; return ((p.ymax - y) / (p.ymax - p.ymin)) * this.y; }
  dx(px) { const p = this.pencere; return p.xmin + (px / this.g) * (p.xmax - p.xmin); }
  dy(py) { const p = this.pencere; return p.ymax - (py / this.y) * (p.ymax - p.ymin); }

  fareBagla() {
    const t = this.tuval;
    let surukle = null;
    t.addEventListener('pointerdown', (e) => {
      t.setPointerCapture(e.pointerId);
      surukle = { x: e.offsetX, y: e.offsetY, p: { ...this.pencere } };
    });
    t.addEventListener('pointermove', (e) => {
      if (surukle) {
        const p = surukle.p;
        const kx = ((e.offsetX - surukle.x) / this.g) * (p.xmax - p.xmin);
        const ky = ((e.offsetY - surukle.y) / this.y) * (p.ymax - p.ymin);
        this.pencere = { xmin: p.xmin - kx, xmax: p.xmax - kx, ymin: p.ymin + ky, ymax: p.ymax + ky };
        this.ciz();
      } else this.ipucuGoster(e.offsetX, e.offsetY);
    });
    const birak = () => {
      if (surukle) { surukle = null; this.pencereDegisti(this.pencere); }
    };
    t.addEventListener('pointerup', birak);
    t.addEventListener('pointercancel', birak);
    t.addEventListener('pointerleave', () => { this.ipucu.style.display = 'none'; });
    t.addEventListener('wheel', (e) => {
      e.preventDefault();
      const k = Math.exp(e.deltaY * 0.0015);
      const mx = this.dx(e.offsetX), my = this.dy(e.offsetY);
      const p = this.pencere;
      const kx = e.shiftKey ? 1 : k, ky = e.altKey ? 1 : k;
      this.pencere = {
        xmin: mx - (mx - p.xmin) * kx, xmax: mx + (p.xmax - mx) * kx,
        ymin: my - (my - p.ymin) * ky, ymax: my + (p.ymax - my) * ky,
      };
      this.ciz();
      clearTimeout(this._tekerZaman);
      this._tekerZaman = setTimeout(() => this.pencereDegisti(this.pencere), 300);
    }, { passive: false });
  }

  // İmlece en yakın veri noktasını (12 px içinde) ya da koordinatı göster
  ipucuGoster(px, py) {
    let en = null, enUzak = 144;
    for (const k of this.katmanlar) {
      if (!k.xs) continue;
      for (let i = 0; i < k.xs.length; i++) {
        const ax = this.ex(k.xs[i]) - px, ay = this.ey(k.ys[i]) - py;
        const u = ax * ax + ay * ay;
        if (u < enUzak) { enUzak = u; en = { k, i }; }
      }
    }
    let metin;
    if (en) {
      metin = `${en.k.ad ? en.k.ad + ': ' : ''}(${sayi(en.k.xs[en.i])}, ${sayi(en.k.ys[en.i])})`;
    } else {
      const adim = (this.pencere.xmax - this.pencere.xmin) / this.g;
      const basamak = Math.max(0, -Math.floor(Math.log10(adim)));
      metin = `(${this.dx(px).toFixed(basamak)}, ${this.dy(py).toFixed(basamak)})`;
    }
    this.ipucu.textContent = metin;
    this.ipucu.style.display = 'block';
    this.ipucu.style.left = Math.min(px + 12, this.g - 160) + 'px';
    this.ipucu.style.top = py + 14 + 'px';
  }

  ciz() {
    const t = this.tuval;
    const oran = window.devicePixelRatio || 1;
    this.g = t.clientWidth;
    this.y = t.clientHeight;
    if (!this.g || !this.y) return;
    if (t.width !== Math.round(this.g * oran) || t.height !== Math.round(this.y * oran)) {
      t.width = Math.round(this.g * oran);
      t.height = Math.round(this.y * oran);
    }
    const c = t.getContext('2d');
    c.setTransform(oran, 0, 0, oran, 0, 0);
    c.fillStyle = '#fff';
    c.fillRect(0, 0, this.g, this.y);
    this.izgara(c);
    for (const k of this.katmanlar) {
      c.save();
      try {
        if (k.tur === 'fonk') this.fonkCiz(c, k);
        else if (k.tur === 'fonkY') this.fonkYCiz(c, k);
        else if (k.tur === 'ortuk') this.ortukCiz(c, k);
        else if (k.tur === 'nokta') this.noktaCiz(c, k);
        else if (k.tur === 'cizgi') this.cizgiCiz(c, k);
      } catch (e) {
        console.warn('çizim hatası', e);
      }
      c.restore();
    }
    this.lejant(c);
  }

  izgara(c) {
    const p = this.pencere;
    const adimX = guzelAdim((p.xmax - p.xmin) / (this.g / 90));
    const adimY = guzelAdim((p.ymax - p.ymin) / (this.y / 70));
    c.lineWidth = 1;
    // ince ızgara (beşte bir)
    c.strokeStyle = '#f0f0f0';
    c.beginPath();
    for (let x = Math.ceil(p.xmin / (adimX / 5)) * (adimX / 5); x <= p.xmax; x += adimX / 5) {
      const X = Math.round(this.ex(x)) + 0.5; c.moveTo(X, 0); c.lineTo(X, this.y);
    }
    for (let y = Math.ceil(p.ymin / (adimY / 5)) * (adimY / 5); y <= p.ymax; y += adimY / 5) {
      const Y = Math.round(this.ey(y)) + 0.5; c.moveTo(0, Y); c.lineTo(this.g, Y);
    }
    c.stroke();
    // ana ızgara
    c.strokeStyle = '#d9d9d9';
    c.beginPath();
    for (let x = Math.ceil(p.xmin / adimX) * adimX; x <= p.xmax; x += adimX) {
      const X = Math.round(this.ex(x)) + 0.5; c.moveTo(X, 0); c.lineTo(X, this.y);
    }
    for (let y = Math.ceil(p.ymin / adimY) * adimY; y <= p.ymax; y += adimY) {
      const Y = Math.round(this.ey(y)) + 0.5; c.moveTo(0, Y); c.lineTo(this.g, Y);
    }
    c.stroke();
    // eksenler
    const X0 = Math.round(this.ex(0)) + 0.5, Y0 = Math.round(this.ey(0)) + 0.5;
    c.strokeStyle = '#333';
    c.beginPath();
    if (X0 >= 0 && X0 <= this.g) { c.moveTo(X0, 0); c.lineTo(X0, this.y); }
    if (Y0 >= 0 && Y0 <= this.y) { c.moveTo(0, Y0); c.lineTo(this.g, Y0); }
    c.stroke();
    // etiketler: eksen ekran dışındaysa kenara yapışır
    c.fillStyle = '#555';
    c.font = '11px system-ui, sans-serif';
    const ly = Math.min(Math.max(Y0 + 3, 2), this.y - 14);
    c.textAlign = 'center';
    c.textBaseline = 'top';
    for (let x = Math.ceil(p.xmin / adimX) * adimX; x <= p.xmax; x += adimX) {
      if (Math.abs(x) < adimX / 2) continue;
      c.fillText(sayi(x, adimX), this.ex(x), ly);
    }
    const lx = Math.min(Math.max(X0 - 4, 30), this.g - 2);
    c.textAlign = 'right';
    c.textBaseline = 'middle';
    for (let y = Math.ceil(p.ymin / adimY) * adimY; y <= p.ymax; y += adimY) {
      if (Math.abs(y) < adimY / 2) continue;
      c.fillText(sayi(y, adimY), lx, this.ey(y));
    }
  }

  fonkCiz(c, k) {
    c.strokeStyle = k.renk;
    c.lineWidth = 2;
    c.beginPath();
    let onceki = null;
    const adim = 0.5; // yarım piksel örnekleme
    for (let px = 0; px <= this.g; px += adim) {
      const y = k.f(this.dx(px));
      if (typeof y !== 'number' || !isFinite(y)) { onceki = null; continue; }
      const py = this.ey(y);
      // dikey asimptot sezgisi: ekranı aşan büyük sıçramada kalemi kaldır
      if (onceki !== null && Math.abs(py - onceki) > this.y * 2) onceki = null;
      if (onceki === null) c.moveTo(px, py); else c.lineTo(px, py);
      onceki = py;
    }
    c.stroke();
  }

  fonkYCiz(c, k) {
    c.strokeStyle = k.renk;
    c.lineWidth = 2;
    c.beginPath();
    let onceki = null;
    for (let py = 0; py <= this.y; py += 0.5) {
      const x = k.f(this.dy(py));
      if (typeof x !== 'number' || !isFinite(x)) { onceki = null; continue; }
      const px = this.ex(x);
      if (onceki !== null && Math.abs(px - onceki) > this.g * 2) onceki = null;
      if (onceki === null) c.moveTo(px, py); else c.lineTo(px, py);
      onceki = px;
    }
    c.stroke();
  }

  // Marching squares: 3 px'lik hücrelerde işaret değişimini çiz
  ortukCiz(c, k) {
    const h = 3;
    const nx = Math.ceil(this.g / h) + 1, ny = Math.ceil(this.y / h) + 1;
    const v = new Float64Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      const y = this.dy(j * h);
      for (let i = 0; i < nx; i++) {
        const d = k.F(this.dx(i * h), y);
        v[j * nx + i] = typeof d === 'number' ? d : NaN;
      }
    }
    c.strokeStyle = k.renk;
    c.lineWidth = 2;
    c.beginPath();
    const ara = (a, b) => a / (a - b);
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const a = v[j * nx + i], b = v[j * nx + i + 1];
        const d = v[(j + 1) * nx + i], e = v[(j + 1) * nx + i + 1];
        if (!(isFinite(a) && isFinite(b) && isFinite(d) && isFinite(e))) continue;
        const x0 = i * h, y0 = j * h;
        const kes = [];
        if ((a > 0) !== (b > 0)) kes.push([x0 + ara(a, b) * h, y0]);
        if ((b > 0) !== (e > 0)) kes.push([x0 + h, y0 + ara(b, e) * h]);
        if ((d > 0) !== (e > 0)) kes.push([x0 + ara(d, e) * h, y0 + h]);
        if ((a > 0) !== (d > 0)) kes.push([x0, y0 + ara(a, d) * h]);
        // işaret değişimi var ama değerler çok büyükse (ör. 1/x'in kutbu) eğri değildir
        const m = Math.max(Math.abs(a), Math.abs(b), Math.abs(d), Math.abs(e));
        const olcek = (this.pencere.xmax - this.pencere.xmin) * 50;
        if (m > olcek && kes.length) continue;
        for (let s = 0; s + 1 < kes.length; s += 2) {
          c.moveTo(kes[s][0], kes[s][1]);
          c.lineTo(kes[s + 1][0], kes[s + 1][1]);
        }
      }
    }
    c.stroke();
  }

  noktaCiz(c, k) {
    c.fillStyle = k.renk;
    const r = k.boyut || (k.xs.length > 2000 ? 1.2 : 3);
    const p = this.pencere;
    const kare = r < 2; // çok noktada kare çizmek çok daha hızlı
    if (!kare) c.beginPath();
    for (let i = 0; i < k.xs.length; i++) {
      const x = k.xs[i], y = k.ys[i];
      if (x < p.xmin || x > p.xmax || y < p.ymin || y > p.ymax) continue;
      const X = this.ex(x), Y = this.ey(y);
      if (kare) c.fillRect(X - r, Y - r, 2 * r, 2 * r);
      else { c.moveTo(X + r, Y); c.arc(X, Y, r, 0, 2 * Math.PI); }
    }
    if (!kare) c.fill();
  }

  cizgiCiz(c, k) {
    c.strokeStyle = k.renk;
    c.lineWidth = 1.6;
    c.beginPath();
    let basla = true;
    for (let i = 0; i < k.xs.length; i++) {
      const x = k.xs[i], y = k.ys[i];
      if (!isFinite(x) || !isFinite(y)) { basla = true; continue; }
      if (basla) c.moveTo(this.ex(x), this.ey(y)); else c.lineTo(this.ex(x), this.ey(y));
      basla = false;
    }
    c.stroke();
  }

  lejant(c) {
    const adli = this.katmanlar.filter((k) => k.ad);
    if (!adli.length) return;
    c.font = '12px system-ui, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    const gen = Math.max(...adli.map((k) => c.measureText(k.ad).width)) + 30;
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.fillRect(8, 8, gen, adli.length * 18 + 8);
    adli.forEach((k, i) => {
      c.fillStyle = k.renk;
      c.fillRect(14, 16 + i * 18 - 4, 12, 8);
      c.fillStyle = '#222';
      c.fillText(k.ad, 32, 16 + i * 18);
    });
  }
}

function guzelAdim(ham) {
  const us = Math.pow(10, Math.floor(Math.log10(ham)));
  const k = ham / us;
  return (k < 1.5 ? 1 : k < 3.5 ? 2 : k < 7.5 ? 5 : 10) * us;
}

// Sayıyı kısa yaz; adım verilirse o adımın basamağına göre yuvarla
export function sayi(x, adim) {
  if (!isFinite(x)) return String(x);
  if (Number.isInteger(x) && Math.abs(x) < 1e15) return String(x);
  if (adim) {
    const b = Math.max(0, -Math.floor(Math.log10(adim)) + 1);
    if (Math.abs(x) >= 1e6 || (Math.abs(x) < 1e-4 && x !== 0)) return x.toExponential(1);
    return String(Number(x.toFixed(b)));
  }
  return String(Number(x.toPrecision(8)));
}

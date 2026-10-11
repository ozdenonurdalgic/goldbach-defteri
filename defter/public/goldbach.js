// Goldbach yardımcıları. Hem kod bloklarında (Worker) hem grafik bloğunda kullanılır.
//
// Sayım kuralı: r(n) varsayılan olarak SIRASIZ çiftleri sayar (p ≤ q, p + q = n).
// Sıralı sayım (p, q) ve (q, p) ayrı: { sirali: true }.

export const C2 = 0.6601618158468695739; // ikiz asal sabiti ∏_{p>2} (1 − 1/(p−1)²)

let _elek = new Uint8Array(0); // _elek[k] = 1 ⇔ k asal

// Eratosthenes eleği; en büyük elek saklanır, küçük istekler ondan karşılanır.
export function elek(N) {
  N = Math.floor(N);
  if (N < _elek.length) return _elek;
  const s = new Uint8Array(N + 1).fill(1);
  s[0] = 0;
  if (N >= 1) s[1] = 0;
  for (let i = 2; i * i <= N; i++) {
    if (s[i]) for (let j = i * i; j <= N; j += i) s[j] = 0;
  }
  _elek = s;
  return s;
}

export function asalMi(n) {
  n = Math.floor(n);
  if (n < 2) return false;
  if (n < _elek.length) return _elek[n] === 1;
  if (n % 2 === 0) return n === 2;
  for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false;
  return true;
}

export function asallar(N) {
  const s = elek(N);
  const sonuc = [];
  for (let i = 2; i <= N; i++) if (s[i]) sonuc.push(i);
  return sonuc;
}

// π(x): x'e kadar asal sayısı
export function asalSayisi(x) {
  x = Math.floor(x);
  if (x < 2) return 0;
  const s = elek(x);
  let c = 0;
  for (let i = 2; i <= x; i++) c += s[i];
  return c;
}

// n = p + q yazılışlarının sayısı
export function r(n, { sirali = false } = {}) {
  n = Math.floor(n);
  if (n < 4) return 0;
  const s = elek(n);
  let c = 0;
  for (let p = 2; 2 * p <= n; p++) {
    if (s[p] && s[n - p]) c += sirali && 2 * p !== n ? 2 : 1;
  }
  return c;
}

// n = p + q çiftleri, p ≤ q
export function ciftler(n) {
  n = Math.floor(n);
  const s = elek(n);
  const sonuc = [];
  for (let p = 2; 2 * p <= n; p++) if (s[p] && s[n - p]) sonuc.push([p, n - p]);
  return sonuc;
}

// Goldbach kuyruklu yıldızı: 4 ≤ n ≤ N çift sayılar için r(n).
// Döndürür: { x: [n...], y: [r(n)...] } — doğrudan ciz(...)'e verilebilir.
// O(N · π(N)) yerine her n için asallar üzerinden gider.
export function kuyrukluYildiz(N, { sirali = false, baslangic = 4 } = {}) {
  N = Math.floor(N);
  const s = elek(N);
  const ps = asallar(N);
  const x = [];
  const y = [];
  for (let n = baslangic + (baslangic % 2); n <= N; n += 2) {
    let c = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (2 * p > n) break;
      if (s[n - p]) c += sirali && 2 * p !== n ? 2 : 1;
    }
    x.push(n);
    y.push(c);
  }
  return { x, y };
}

// n'in tek asal bölenleri için ∏ (p−1)/(p−2)
export function tekilSeriCarpani(n) {
  n = Math.floor(n);
  let m = n;
  while (m % 2 === 0 && m > 0) m /= 2;
  let carpim = 1;
  for (let p = 3; p * p <= m; p += 2) {
    if (m % p === 0) {
      carpim *= (p - 1) / (p - 2);
      while (m % p === 0) m /= p;
    }
  }
  if (m > 1) carpim *= (m - 1) / (m - 2);
  return carpim;
}

// Hardy–Littlewood tahmini (çift n):
//   sıralı:  r(n) ≈ 2·C2·∏_{p|n, p>2} (p−1)/(p−2) · n / ln²n
//   integral: n/ln²n yerine ∫_2^{n−2} dt / (ln t · ln(n−t))
//   sırasız sayım için sonuç yarıya bölünür.
export function hardyLittlewood(n, { sirali = false, integral = false } = {}) {
  n = Math.floor(n);
  if (n < 6) return NaN;
  const cekirdek = integral ? hlIntegral(n) : n / Math.log(n) ** 2;
  const sirali_ = 2 * C2 * tekilSeriCarpani(n) * cekirdek;
  return sirali ? sirali_ : sirali_ / 2;
}

function hlIntegral(n, adim = 2000) {
  const a = 2, b = n - 2;
  const f = (t) => 1 / (Math.log(t) * Math.log(n - t));
  const h = (b - a) / adim; // Simpson
  let t = f(a) + f(b);
  for (let i = 1; i < adim; i++) t += (i % 2 ? 4 : 2) * f(a + i * h);
  return (t * h) / 3;
}

// Grafik bloğunda ifadelerde kullanılabilen adlar
export const grafikFonksiyonlari = {
  asal: (n) => (asalMi(n) ? 1 : 0),
  primepi: asalSayisi,
  // Sürekli x ile çizilirken en yakın çift sayıya yuvarlanır
  goldbach: (x) => r(2 * Math.round(x / 2)),
  hl: (x) => hardyLittlewood(2 * Math.round(x / 2)),
  // tekil seri çarpanı olmadan: C2 · x / ln²x (kuyruklu yıldızın alt kenarı, sırasız)
  hltaban: (x) => (C2 * x) / Math.log(x) ** 2,
  ln: Math.log,
};

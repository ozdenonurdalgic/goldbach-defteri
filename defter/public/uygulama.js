// Defter: yükleme, blokları çizme, otomatik kayıt.
// Tek gerçek kaynak diskteki dosyadır; tarayıcıda hiçbir şey saklanmaz.

import metinBlogu from './bloklar/metin.js';
import denklemBlogu from './bloklar/denklem.js';
import grafikBlogu from './bloklar/grafik.js';
import kodBlogu, { kodMotoru } from './bloklar/kod.js';
import { cizimKur } from './cizim.js';

const BLOK_TURLERI = {
  metin: { ad: 'Metin', yap: metinBlogu, bos: () => ({ metin: '' }) },
  denklem: { ad: 'Denklem', yap: denklemBlogu, bos: () => ({ latex: '', not: '' }) },
  grafik: { ad: 'Grafik', yap: grafikBlogu, bos: () => ({ ifadeler: [{ metin: '' }], kaydiricilar: {} }) },
  kod: { ad: 'Kod', yap: kodBlogu, bos: () => ({ kod: '', cikti: [] }) },
};

const KAYIT_GECIKMESI = 800;

const $ = (s) => document.querySelector(s);
const sayfa = $('#sayfa');
const durumEl = $('#kayit-durumu');

let defterAdi = null;
let defter = null;
let kirli = false;
let kaydediliyor = false;
let tekrarKaydet = false;
let kilitli = false; // sürüm çakışması: artık yazmıyoruz
let zamanlayici = null;
const canliBloklar = new Map(); // id → { el, calistir? }

const yeniId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- kayıt ----------

function durumGoster(metin, sinif = '') {
  durumEl.textContent = metin;
  durumEl.className = 'kayit ' + sinif;
}

function hataSeridi(metin) {
  const s = $('#hata-seridi');
  s.textContent = metin || '';
  s.hidden = !metin;
}

export function degisti() {
  if (kilitli) return;
  kirli = true;
  durumGoster('kaydedilmedi', 'kirli');
  clearTimeout(zamanlayici);
  zamanlayici = setTimeout(kaydet, KAYIT_GECIKMESI);
}

async function kaydet() {
  clearTimeout(zamanlayici);
  if (kilitli || !kirli) return;
  if (kaydediliyor) { tekrarKaydet = true; return; }
  kaydediliyor = true;
  kirli = false;
  try { gruplariSenkronla(); } catch (e) { console.warn('grup senkronu', e); }
  durumGoster('kaydediliyor…');
  const d = defter; // kayıt sürerken başka deftere geçilirse yanıt doğru deftere yazılsın
  try {
    const yanit = await fetch('/api/defter/' + encodeURIComponent(defterAdi), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(d),
    });
    const govde = await yanit.json().catch(() => ({}));
    if (yanit.status === 409) {
      // Diskteki sürümün üzerine yazma; bu sekmedeki hali ayrı bir deftere kurtar.
      kilitli = true;
      kirli = false;
      const kopyaAdi = defterAdi + '-cakisma-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const k = await fetch('/api/defter/' + encodeURIComponent(kopyaAdi), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...d, surum: 0, baslik: (d.baslik || defterAdi) + ' (çakışma kopyası)' }),
      });
      kirli = !k.ok;
      durumGoster('KİLİTLİ', 'hata');
      hataSeridi(k.ok
        ? `Bu defter başka bir sekmede ya da dışarıda değişmiş; üzerine yazılmadı. Bu sekmedeki hali "${kopyaAdi}" defterine kaydedildi. Sayfayı yenile.`
        : 'Bu defter başka bir yerde değişmiş ve bu sekmedeki hal kurtarılamadı! Sayfayı yenilemeden önce içeriği kopyala.');
      return;
    }
    if (!yanit.ok) throw new Error(govde.hata || 'HTTP ' + yanit.status);
    d.surum = govde.surum;
    hataSeridi(null);
    if (!kirli) durumGoster('kaydedildi ' + new Date().toLocaleTimeString('tr-TR'));
  } catch (e) {
    kirli = true;
    durumGoster('KAYDEDİLEMEDİ', 'hata');
    hataSeridi('Kayıt başarısız: ' + e.message + ' — sunucu çalışıyor mu? (node sunucu.js). 5 sn sonra tekrar denenecek.');
    clearTimeout(zamanlayici);
    zamanlayici = setTimeout(kaydet, 5000);
  } finally {
    kaydediliyor = false;
    if (tekrarKaydet) { tekrarKaydet = false; kaydet(); }
  }
}

window.addEventListener('beforeunload', (e) => {
  if (kirli || kaydediliyor) { kaydet(); e.preventDefault(); e.returnValue = ''; }
});

window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 's') {
    e.preventDefault();
    kirli = true;
    kaydet();
  }
});

// ---------- bildirim / geri al ----------

let bildirimZaman;
function bildir(metin, eylem) {
  const b = $('#bildirim');
  b.innerHTML = '';
  b.append(metin);
  if (eylem) {
    const d = document.createElement('button');
    d.textContent = eylem.ad;
    d.onclick = () => { b.hidden = true; eylem.yap(); };
    b.append(d);
  }
  b.hidden = false;
  clearTimeout(bildirimZaman);
  bildirimZaman = setTimeout(() => (b.hidden = true), 10000);
}

// ---------- bloklar ----------

const VARSAYILAN_G = { metin: 640, denklem: 520, grafik: 780, kod: 700 };
const YERLESIM = new Set(['id', 'tur', 'konum']); // kütüphaneye gitmeyen, bloğun kendine ait alanlar

function blokEkle(tur, nokta, odakla = true) {
  const b = { id: yeniId(), tur, konum: { x: nokta.x, y: nokta.y, g: VARSAYILAN_G[tur] }, ...BLOK_TURLERI[tur].bos() };
  defter.bloklar.push(b);
  ciz();
  degisti();
  if (odakla) requestAnimationFrame(() => canliBloklar.get(b.id)?.odakla?.());
}

function blokSil(i) {
  const once = structuredClone(defter.bloklar);
  defter.bloklar.splice(i, 1); // kütüphanedeki içerik silinmez
  ciz();
  degisti();
  bildir('Blok silindi.', {
    ad: 'Geri al',
    yap: () => { defter.bloklar = once; ciz(); degisti(); },
  });
}

// ---------- kanvas: kaydır, yakınlaştır, sürükle ----------

const KARE = 20;
const yasla = (v) => Math.round(v / KARE) * KARE;
const dunya = document.createElement('div');
dunya.className = 'dunya';
let gorunum = { x: 40, y: 20, z: 1 }; // ekran = dünya · z + (x, y)
let gorunumZaman;
let enUst = 1;

function gorunumUygula(kaydet_ = true) {
  dunya.style.transform = `translate(${gorunum.x}px, ${gorunum.y}px) scale(${gorunum.z})`;
  const k = KARE * gorunum.z;
  sayfa.style.backgroundSize = `${k}px ${k}px`;
  sayfa.style.backgroundPosition = `${gorunum.x}px ${gorunum.y}px`;
  $('#yakinlik').textContent = Math.round(gorunum.z * 100) + '%';
  if (kaydet_ && defter) {
    clearTimeout(gorunumZaman);
    gorunumZaman = setTimeout(() => { defter.gorunum = { ...gorunum }; degisti(); }, 1500);
  }
}

// ekran koordinatı → dünya koordinatı
function dunyaya(ex, ey) {
  const r = sayfa.getBoundingClientRect();
  return { x: (ex - r.left - gorunum.x) / gorunum.z, y: (ey - r.top - gorunum.y) / gorunum.z };
}

function yakinlastir(k, ex, ey) {
  const r = sayfa.getBoundingClientRect();
  const z = Math.min(3, Math.max(0.2, gorunum.z * k));
  const mx = ex - r.left, my = ey - r.top;
  gorunum.x = mx - ((mx - gorunum.x) * z) / gorunum.z;
  gorunum.y = my - ((my - gorunum.y) * z) / gorunum.z;
  gorunum.z = z;
  gorunumUygula();
}

function sigdir() {
  if (!defter.bloklar.length && !defter.sekiller?.length) { gorunum = { x: 40, y: 20, z: 1 }; return gorunumUygula(); }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const { b, kap } of govdeler.values()) {
    x0 = Math.min(x0, b.konum.x); y0 = Math.min(y0, b.konum.y);
    x1 = Math.max(x1, b.konum.x + kap.offsetWidth); y1 = Math.max(y1, b.konum.y + kap.offsetHeight);
  }
  for (const s of defter.sekiller || []) {
    x0 = Math.min(x0, s.x1, s.x2); y0 = Math.min(y0, s.y1, s.y2);
    x1 = Math.max(x1, s.x1, s.x2); y1 = Math.max(y1, s.y1, s.y2);
  }
  const r = sayfa.getBoundingClientRect();
  const z = Math.min(1, (r.width - 80) / (x1 - x0), (r.height - 80) / (y1 - y0));
  gorunum = { z, x: 40 - x0 * z, y: 40 - y0 * z };
  gorunumUygula();
}

// boşluğu sürükle = kaydır
sayfa.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || (e.target !== sayfa && e.target !== dunya)) return;
  menuKapat();
  if (e.shiftKey) return cizim.secimKutusu(e);
  cizim.secimTemizle();
  try { sayfa.setPointerCapture(e.pointerId); } catch {}
  sayfa.classList.add('kaydiriliyor');
  const bas = { x: e.clientX, y: e.clientY, gx: gorunum.x, gy: gorunum.y };
  const hareket = (ev) => {
    gorunum.x = bas.gx + ev.clientX - bas.x;
    gorunum.y = bas.gy + ev.clientY - bas.y;
    gorunumUygula();
  };
  const birak = () => {
    sayfa.classList.remove('kaydiriliyor');
    sayfa.removeEventListener('pointermove', hareket);
    sayfa.removeEventListener('pointerup', birak);
  };
  sayfa.addEventListener('pointermove', hareket);
  sayfa.addEventListener('pointerup', birak);
});

// tekerlek / iki parmak = kaydır; ⌘/Ctrl + tekerlek ya da sıkıştırma = yakınlaştır
sayfa.addEventListener('wheel', (e) => {
  if (e.defaultPrevented) return; // grafik kendi içinde yakınlaştırdı
  const yakin = e.ctrlKey || e.metaKey;
  if (!yakin && e.target.closest('.kod-cikti, .ifadeler, textarea, .kanvas-menu')) return; // iç kaydırma
  e.preventDefault();
  if (yakin) yakinlastir(Math.min(1.25, Math.max(0.8, Math.exp(-e.deltaY * 0.01))), e.clientX, e.clientY);
  else { gorunum.x -= e.deltaX; gorunum.y -= e.deltaY; gorunumUygula(); }
}, { passive: false });

// boş yere çift tık = o noktaya blok ekle
sayfa.addEventListener('dblclick', (e) => {
  if (e.target !== sayfa && e.target !== dunya) return;
  kanvasMenu(dunyaya(e.clientX, e.clientY), e.clientX, e.clientY);
});

// sürükle-bırak yardımcısı: fark (dünya biriminde) ile çağırır, bırakınca kaydeder
function surukle(el, e, hareketFn) {
  e.preventDefault();
  try { el.setPointerCapture(e.pointerId); } catch {}
  const bas = { x: e.clientX, y: e.clientY };
  let oynadi = false;
  const hareket = (ev) => {
    oynadi = true;
    hareketFn((ev.clientX - bas.x) / gorunum.z, (ev.clientY - bas.y) / gorunum.z);
  };
  const birak = () => {
    el.removeEventListener('pointermove', hareket);
    el.removeEventListener('pointerup', birak);
    el.removeEventListener('pointercancel', birak);
    if (oynadi) degisti();
  };
  el.addEventListener('pointermove', hareket);
  el.addEventListener('pointerup', birak);
  el.addEventListener('pointercancel', birak);
}

// Klavye: B = blok ekle, K = kütüphaneden ekle (imlecin olduğu yere)
let sonFare = null;
sayfa.addEventListener('pointermove', (e) => { sonFare = { x: e.clientX, y: e.clientY }; });
sayfa.addEventListener('pointerleave', () => { sonFare = null; });
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  const t = e.target;
  if (t.closest?.('input, textarea, select, math-field, [contenteditable], .terminal-panel')) return;
  const tus = e.key.toLowerCase();
  if (tus !== 'b' && tus !== 'k') return;
  e.preventDefault();
  const r = sayfa.getBoundingClientRect();
  const p = sonFare || { x: r.left + r.width / 3, y: r.top + r.height / 3 };
  kanvasMenu(dunyaya(p.x, p.y), p.x, p.y, tus === 'k');
});

function menuKapat() { document.querySelector('.kanvas-menu')?.remove(); }
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') menuKapat(); });

// ---------- kütüphane: adlandırılmış bloklar, tüm defterlerde ortak ----------
// Kütüphane defterler/_kutuphane.json içinde. Defterdeki bağlı blok: { id, tur, kutuphane: kütüphaneId }

const KUTUPHANE = '_kutuphane';
let kutuphane = { baslik: 'Kütüphane', surum: 0, bloklar: [] };
let kutKirli = false, kutKaydediliyor = false, kutKilitli = false, kutZaman = null;
let kullanim = {}; // { kütüphaneId: { defter: sayi } } — diskteki hal

async function kutuphaneYukle() {
  const y = await fetch('/api/defter/' + KUTUPHANE);
  if (y.ok) kutuphane = await y.json();
  else if (y.status !== 404) throw new Error('Kütüphane okunamadı: HTTP ' + y.status);
}

async function kullanimYukle() {
  const y = await fetch('/api/kullanim');
  if (y.ok) kullanim = await y.json();
}

function kutuphaneDegisti() {
  if (kutKilitli) return;
  kutKirli = true;
  clearTimeout(kutZaman);
  kutZaman = setTimeout(kutuphaneKaydet, KAYIT_GECIKMESI);
}

async function kutuphaneKaydet() {
  clearTimeout(kutZaman);
  if (kutKilitli || !kutKirli) return;
  if (kutKaydediliyor) { kutZaman = setTimeout(kutuphaneKaydet, 300); return; }
  kutKaydediliyor = true;
  kutKirli = false;
  const k = kutuphane;
  try {
    const y = await fetch('/api/defter/' + KUTUPHANE, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(k),
    });
    if (y.status === 409) {
      kutKilitli = true;
      const kopya = 'kutuphane-cakisma-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const c = await fetch('/api/defter/' + kopya, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...k, surum: 0, baslik: 'Kütüphane (çakışma kopyası)' }),
      });
      hataSeridi(c.ok
        ? `Kütüphane başka bir sekmede değişmiş; üzerine yazılmadı. Bu sekmedeki hali "${kopya}" defterine kaydedildi. Sayfayı yenile.`
        : 'Kütüphane başka bir yerde değişmiş ve bu sekmedeki hal kurtarılamadı! Yenilemeden önce içeriği kopyala.');
      return;
    }
    if (!y.ok) throw new Error('HTTP ' + y.status);
    k.surum = (await y.json()).surum;
  } catch (e) {
    kutKirli = true;
    hataSeridi('Kütüphane kaydedilemedi: ' + e.message + ' — 5 sn sonra tekrar denenecek.');
    kutZaman = setTimeout(kutuphaneKaydet, 5000);
  } finally {
    kutKaydediliyor = false;
  }
}

window.addEventListener('beforeunload', (e) => {
  if (kutKirli || kutKaydediliyor) { kutuphaneKaydet(); e.preventDefault(); e.returnValue = ''; }
});

// Sekmeye dönünce: kütüphane başka yerde değiştiyse (ve burada kaydedilmemiş değişiklik yoksa) tazele
window.addEventListener('focus', async () => {
  if (!defter || kutKirli || kutKaydediliyor || kutKilitli) return;
  const y = await fetch('/api/defter/' + KUTUPHANE).catch(() => null);
  if (!y?.ok) return;
  const k = await y.json();
  if (k.surum === kutuphane.surum) return;
  kutuphane = k;
  await kullanimYukle();
  ciz();
});

// Eski biçim (defter içi ad / kaynak) → kütüphane
function eskiBaglariTasi() {
  let degisti_ = false;
  const harita = {};
  for (const b of defter.bloklar) {
    if (!b.ad || b.kaynak || b.kutuphane) continue;
    const { id, ad, konum, ...icerik } = b;
    let adi = ad;
    while (kutuphane.bloklar.some((k) => k.ad === adi)) adi += '*';
    const k = { ...icerik, id: yeniId(), ad: adi };
    kutuphane.bloklar.push(k);
    harita[id] = k.id;
    for (const anahtar of Object.keys(b)) if (!YERLESIM.has(anahtar)) delete b[anahtar];
    b.kutuphane = k.id;
    degisti_ = true;
  }
  for (const b of defter.bloklar) {
    if (b.kaynak && harita[b.kaynak]) { b.kutuphane = harita[b.kaynak]; delete b.kaynak; degisti_ = true; }
  }
  if (degisti_) { kutuphaneDegisti(); degisti(); }
}

const kutBlok = (id) => kutuphane.bloklar.find((k) => k.id === id);
const icerikBlok = (b) => (b.kutuphane ? kutBlok(b.kutuphane) : b);

// Bu blok kaç yerde kullanılıyor: diğer defterler (diskten) + bu defter (canlı)
function kullanimSay(kId) {
  const disk = { ...(kullanim[kId] || {}) };
  delete disk[defterAdi];
  const burada = defter.bloklar.filter((b) => b.kutuphane === kId).length;
  const digerYer = Object.values(disk).reduce((t, n) => t + n, 0);
  return { toplam: burada + digerYer, defterler: Object.keys(disk) };
}

function blokAdlandir(b) {
  const k = b.kutuphane && kutBlok(b.kutuphane);
  const ad = prompt(
    k ? 'Kütüphane adı (değiştirirsen her yerde değişir; boş bırakırsan bu blok bağımsız kopyaya dönüşür):'
      : 'Bloğa ad ver; kütüphaneye eklenir ve başka defterlere de eklenebilir:',
    k ? k.ad : '');
  if (ad === null) return;
  const temiz = ad.trim();
  if (k && !temiz) {
    // bağı kopar: içerik bu deftere kopyalanır
    const { id, ad: _, ...icerik } = structuredClone(k);
    delete b.kutuphane;
    Object.assign(b, icerik);
  } else if (temiz) {
    if (kutuphane.bloklar.some((x) => x !== k && x.ad === temiz)) return alert(`"${temiz}" adı kütüphanede zaten var.`);
    if (k) k.ad = temiz;
    else {
      const { id, konum, ...icerik } = b;
      const yeni = { ...structuredClone(icerik), id: yeniId(), ad: temiz };
      kutuphane.bloklar.push(yeni);
      for (const anahtar of Object.keys(b)) if (!YERLESIM.has(anahtar)) delete b[anahtar];
      b.kutuphane = yeni.id;
    }
    kutuphaneDegisti();
  } else return;
  ciz();
  degisti();
}

// bagli: kütüphanedeki bloğa bağlı; değilse bağımsız kopya
function kayitliEkle(k, nokta, bagli) {
  const konum = { x: nokta.x, y: nokta.y, g: VARSAYILAN_G[k.tur] };
  let b;
  if (bagli) b = { id: yeniId(), tur: k.tur, kutuphane: k.id, konum };
  else {
    const { ad, ...icerik } = structuredClone(k);
    b = { ...icerik, id: yeniId(), konum };
  }
  defter.bloklar.push(b);
  ciz();
  degisti();
}

// Grubun kütüphanedeki hali: üyeler grubun sol üst köşesine göre konumlanır.
// Kütüphaneye bağlı bloklar bağ olarak, diğerleri içerikleriyle saklanır.
function grupGorunumu(g) {
  const kutular = g.uyeler.map(cizim.kutu).filter(Boolean);
  if (!kutular.length) return null;
  const x0 = Math.min(...kutular.map((k) => k.x0)), y0 = Math.min(...kutular.map((k) => k.y0));
  return {
    ad: g.ad, tur: 'grup',
    bloklar: defter.bloklar.filter((b) => g.uyeler.includes(b.id)).map((b) => {
      const c = structuredClone(b);
      c.konum = { ...c.konum, x: c.konum.x - x0, y: c.konum.y - y0 };
      return c;
    }),
    sekiller: (defter.sekiller || []).filter((s) => g.uyeler.includes(s.id)).map((s) => ({
      ...s, x1: s.x1 - x0, y1: s.y1 - y0, x2: s.x2 - x0, y2: s.y2 - y0,
    })),
  };
}

// Grubu kütüphaneye yaz (yoksa ekle, varsa güncelle) ve grubu o kayda bağla
function grupKaydet(g) {
  const gor = grupGorunumu(g);
  if (!gor) return;
  let giris = g.kutuphane && kutBlok(g.kutuphane);
  const ayniAd = kutuphane.bloklar.find((k) => k.ad === g.ad && k !== giris);
  if (ayniAd) {
    if (ayniAd.tur !== 'grup') return bildir(`Kütüphanede "${g.ad}" adlı bir blok var; grup kütüphaneye eklenmedi. Başka ad ver (grup adına çift tıkla).`);
    if (!confirm(`Kütüphanede "${g.ad}" grubu zaten var. Bu grupla değiştirilsin mi?`)) return;
    if (giris) kutuphane.bloklar = kutuphane.bloklar.filter((k) => k !== giris);
    giris = ayniAd;
  }
  if (giris) Object.assign(giris, gor);
  else { giris = { id: yeniId(), ...gor }; kutuphane.bloklar.push(giris); }
  g.kutuphane = giris.id;
  kutuphaneDegisti();
  bildir(`"${g.ad}" grubu kütüphanede (K ile eklenebilir).`);
}

function grubuKutuphaneyeEkle() {
  const g = cizim.seciliGrup();
  if (!g) return bildir('Önce bir grup seç (grup adına tıkla).');
  grupKaydet(g);
  degisti();
}

// Kütüphaneye bağlı grupların kütüphanedeki halini güncel tut (her kayıttan önce)
function gruplariSenkronla() {
  let degisen = false;
  for (const g of defter?.gruplar || []) {
    if (!g.kutuphane) continue;
    const giris = kutBlok(g.kutuphane);
    if (!giris) { delete g.kutuphane; continue; } // kütüphaneden silinmiş
    const gor = grupGorunumu(g);
    if (!gor) continue;
    if (JSON.stringify({ ad: giris.ad, tur: giris.tur, bloklar: giris.bloklar, sekiller: giris.sekiller }) !== JSON.stringify(gor)) {
      Object.assign(giris, gor);
      degisen = true;
    }
  }
  if (degisen) kutuphaneDegisti();
}

function grupEkle(k, nokta) {
  const harita = {};
  const yeniBloklar = k.bloklar.map((b) => {
    const c = structuredClone(b);
    c.id = harita[b.id] = yeniId();
    c.konum = { ...c.konum, x: c.konum.x + nokta.x, y: c.konum.y + nokta.y };
    return c;
  });
  const yeniSekiller = k.sekiller.map((s) => {
    const id = (harita[s.id] = yeniId());
    return { ...s, id, x1: s.x1 + nokta.x, y1: s.y1 + nokta.y, x2: s.x2 + nokta.x, y2: s.y2 + nokta.y };
  });
  defter.bloklar.push(...yeniBloklar);
  (defter.sekiller ||= []).push(...yeniSekiller);
  (defter.gruplar ||= []).push({ id: yeniId(), ad: k.ad, uyeler: Object.values(harita) });
  ciz();
  degisti();
}

// Ekleme menüsü: blok türleri + kütüphane. nokta dünya koordinatı, (ex, ey) ekran konumu
function kanvasMenu(nokta, ex, ey, yalnizKutuphane = false) {
  menuKapat();
  nokta = { x: yasla(nokta.x), y: yasla(nokta.y) };
  const m = document.createElement('div');
  m.className = 'kanvas-menu';
  if (!yalnizKutuphane) {
  const turler = document.createElement('div');
  turler.className = 'turler';
  for (const [tur, t] of Object.entries(BLOK_TURLERI)) {
    const btn = document.createElement('button');
    btn.textContent = '+ ' + t.ad;
    btn.onclick = () => { menuKapat(); blokEkle(tur, nokta); };
    turler.append(btn);
  }
  m.append(turler);
  }
  const bas = document.createElement('div');
  bas.className = 'baslik-k';
  bas.textContent = kutuphane.bloklar.length ? 'Kütüphane' : 'Kütüphane boş — bir bloğa ✎ ile ad ver.';
  m.append(bas);
  for (const k of [...kutuphane.bloklar].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'))) {
    const { toplam } = kullanimSay(k.id);
    const sat = document.createElement('div');
    sat.className = 'kayitli-satir';
    const grup = k.tur === 'grup';
    sat.innerHTML = grup
      ? `<span class="kayitli-ad"></span><span class="blok-tur">Grup · ${k.bloklar.length + k.sekiller.length} öğe</span>` +
        '<button data-is="kopya" title="Grubun kopyası (içindeki bağlı bloklar bağlı kalır)">Kopya</button>' +
        '<button data-is="sil" title="Kütüphaneden sil">✕</button>'
      : `<span class="kayitli-ad"></span><span class="blok-tur">${BLOK_TURLERI[k.tur]?.ad || k.tur} · ${toplam} yerde</span>` +
        '<button data-is="bagli" title="Aynı içerik; değişiklik her yerde geçerli">Orijinal</button>' +
        '<button data-is="kopya" title="Bağımsız kopya">Kopya</button>' +
        (toplam ? '' : '<button data-is="sil" title="Kütüphaneden sil (hiçbir yerde kullanılmıyor)">✕</button>');
    sat.querySelector('.kayitli-ad').textContent = k.ad;
    sat.onclick = (e) => {
      const is = e.target.dataset.is;
      if (!is) return;
      menuKapat();
      if (is === 'sil') {
        kutuphane.bloklar = kutuphane.bloklar.filter((x) => x !== k);
        kutuphaneDegisti();
      } else if (grup) grupEkle(k, nokta);
      else kayitliEkle(k, nokta, is === 'bagli');
    };
    m.append(sat);
  }
  const r = sayfa.getBoundingClientRect();
  m.style.left = Math.max(4, Math.min(ex - r.left, r.width - 300)) + 'px';
  m.style.top = Math.max(4, Math.min(ey - r.top, r.height - 200)) + 'px';
  sayfa.append(m);
}

// Bağlı bloklardan biri değişince bu sayfadaki diğer görünümleri yeniden kur
const govdeler = new Map(); // görünen blok id → { govde, b, kap }
const yenileZaman = new Map();
function bagliYenile(kId, haricId) {
  clearTimeout(yenileZaman.get(kId));
  yenileZaman.set(kId, setTimeout(() => {
    for (const [id, g] of govdeler) {
      if (id === haricId || g.b.kutuphane !== kId) continue;
      const yeni = govdeKur(g.b);
      g.govde.replaceWith(yeni);
      g.govde = yeni;
    }
  }, 300));
}

function govdeKur(b) {
  const icerik = icerikBlok(b);
  const tur = BLOK_TURLERI[b.tur];
  if (!icerik || !tur) {
    const d = document.createElement('div');
    d.textContent = icerik ? `Bilinmeyen blok türü: ${b.tur}` : 'Bu blok kütüphanede bulunamadı.';
    return d;
  }
  const baglamB = {
    degisti: b.kutuphane
      ? () => { kutuphaneDegisti(); bagliYenile(b.kutuphane, b.id); }
      : degisti,
    kodMotoru: () => kodMotoru,
  };
  const canli = tur.yap(icerik, baglamB);
  // aynı kütüphane bloğu sayfada birden çok kez varsa "tümünü çalıştır" yalnız ilkini çalıştırır
  const ilk = !b.kutuphane || defter.bloklar.find((x) => x.kutuphane === b.kutuphane) === b;
  canliBloklar.set(b.id, ilk ? canli : { odakla: canli.odakla });
  return canli.el;
}

function ciz() {
  canliBloklar.clear();
  govdeler.clear();
  boyutGozlemci.disconnect();
  menuKapat();
  dunya.innerHTML = '';
  sayfa.innerHTML = '';
  sayfa.append(dunya);
  let alt = 0; // konumu olmayan (eski) blokları alt alta dizmek için
  for (const b of defter.bloklar) if (b.konum) alt = Math.max(alt, b.konum.y);
  defter.bloklar.forEach((b, i) => {
    const kap = document.createElement('section');
    kap.className = 'blok blok-' + b.tur;
    const arac = document.createElement('div');
    arac.className = 'blok-arac';
    arac.title = 'Sürükleyerek taşı';
    arac.innerHTML =
      `<span class="blok-tur">${BLOK_TURLERI[b.tur]?.ad || b.tur}</span><span class="bosluk"></span>` +
      '<button data-is="ad" title="Adlandır / kütüphaneye ekle">✎</button>' +
      '<button data-is="sil" title="Sil">✕</button>';
    arac.onclick = (e) => {
      const is = e.target.dataset.is;
      if (is === 'ad') blokAdlandir(b);
      if (is === 'sil') blokSil(i);
    };
    arac.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button') || e.button !== 0) return;
      cizim.tasimaBaslat(b.id, e); // seçimdeki / gruptaki her şey birlikte taşınır
    });
    kap.addEventListener('pointerdown', () => { kap.style.zIndex = ++enUst; }, true);
    kap.append(arac);

    const k = b.kutuphane && kutBlok(b.kutuphane);
    if (k) {
      const et = document.createElement('div');
      et.className = 'blok-etiket';
      const ad = document.createElement('span');
      ad.className = 'blok-ad';
      ad.textContent = k.ad;
      et.append(ad);
      const { toplam, defterler } = kullanimSay(k.id);
      if (toplam > 1) {
        const u = document.createElement('span');
        u.className = 'bagli-uyari';
        u.textContent = `⚠ bağlı: değişiklik ${toplam} yerin hepsini etkiler` +
          (defterler.length ? ` (diğer defterler: ${defterler.join(', ')})` : '');
        et.append(u);
      }
      kap.append(et);
    }
    const govde = govdeKur(b);
    kap.append(govde);

    const boyut = document.createElement('div');
    boyut.className = 'blok-boyut';
    boyut.title = 'Genişliği değiştir';
    boyut.addEventListener('pointerdown', (e) => {
      const g = b.konum.g;
      surukle(boyut, e, (dx) => {
        b.konum.g = Math.max(200, yasla(g + dx));
        kap.style.width = b.konum.g + 'px';
      });
    });
    kap.append(boyut);

    const yeni = !b.konum;
    if (yeni) b.konum = { x: 0, y: 0, g: VARSAYILAN_G[b.tur] || 640 };
    kap.style.left = b.konum.x + 'px';
    kap.style.top = b.konum.y + 'px';
    kap.style.width = b.konum.g + 'px';
    dunya.append(kap);
    if (yeni) {
      b.konum.y = yasla(alt + (alt ? KARE : 0));
      kap.style.top = b.konum.y + 'px';
      alt = b.konum.y + kap.offsetHeight;
      degisti();
    }
    govdeler.set(b.id, { govde, b, kap });
    boyutGozlemci.observe(kap);
  });
  cizim.ciz();
}

// blok yüksekliği değişince (yazı uzayınca) grup çerçevelerini güncelle
let grupKare = 0;
const boyutGozlemci = new ResizeObserver(() => {
  cancelAnimationFrame(grupKare);
  grupKare = requestAnimationFrame(() => cizim.gruplariCiz());
});

// ---------- defter yükleme ----------

async function defterListesi() {
  const y = await fetch('/api/defterler');
  return y.ok ? y.json() : [];
}

async function listeyiDoldur() {
  const sec = $('#defter-sec');
  const adlar = await defterListesi();
  if (!adlar.includes(defterAdi)) adlar.push(defterAdi);
  sec.innerHTML = '';
  for (const ad of adlar.sort()) {
    const o = document.createElement('option');
    o.value = o.textContent = ad;
    o.selected = ad === defterAdi;
    sec.append(o);
  }
}

async function yukle(ad) {
  defterAdi = ad;
  const y = await fetch('/api/defter/' + encodeURIComponent(ad));
  if (y.status === 404) {
    defter = {
      baslik: ad,
      surum: 0,
      olusturuldu: new Date().toISOString(),
      bloklar: [{ id: yeniId(), tur: 'metin', metin: '# ' + ad + '\n\n' }],
    };
    kirli = true;
    kaydet();
  } else if (y.ok) {
    defter = await y.json();
    durumGoster('yüklendi');
  } else {
    throw new Error('Defter okunamadı: HTTP ' + y.status);
  }
  $('#baslik').value = defter.baslik || ad;
  document.title = (defter.baslik || ad) + ' — Goldbach Defteri';
  await Promise.all([listeyiDoldur(), kutuphaneYukle(), kullanimYukle()]);
  eskiBaglariTasi();
  gorunum = { x: 40, y: 20, z: 1, ...defter.gorunum };
  gorunumUygula(false);
  ciz();
  // Daha önce adlandırılıp kütüphaneye girmemiş gruplar (aynı adla kayıt yoksa) kütüphaneye
  let eklendi = false;
  for (const g of defter.gruplar || []) {
    if (g.kutuphane || kutuphane.bloklar.some((k) => k.ad === g.ad)) continue;
    grupKaydet(g);
    eklendi = true;
  }
  if (eklendi) degisti();
}

$('#baslik').addEventListener('input', (e) => {
  defter.baslik = e.target.value;
  document.title = defter.baslik + ' — Goldbach Defteri';
  degisti();
});

$('#defter-sec').addEventListener('change', async (e) => {
  await kaydet();
  location.hash = e.target.value;
});

$('#yeni-defter').addEventListener('click', async () => {
  const ad = prompt('Yeni defterin adı (harf, rakam, - ve _):');
  if (!ad) return;
  if (!/^[\p{L}\p{N}_-]{1,80}$/u.test(ad)) return alert('Geçersiz ad.');
  await kaydet();
  location.hash = ad;
});

window.addEventListener('hashchange', () => {
  if (kirli) kaydet();
  kilitli = false;
  hataSeridi(null);
  yukle(decodeURIComponent(location.hash.slice(1)) || 'goldbach');
});

$('#tumunu-calistir').addEventListener('click', async () => {
  // yukarıdan aşağı, soldan sağa
  const sira = [...defter.bloklar].sort((a, b) => a.konum.y - b.konum.y || a.konum.x - b.konum.x);
  for (const b of sira) {
    const c = canliBloklar.get(b.id);
    if (c?.calistir) await c.calistir();
  }
});

$('#blok-ekle').addEventListener('click', (e) => {
  const r = sayfa.getBoundingClientRect();
  kanvasMenu(dunyaya(r.left + r.width / 3, r.top + r.height / 3), r.left + r.width / 3, r.top + r.height / 3);
  e.stopPropagation();
});
$('#sigdir').addEventListener('click', sigdir);
$('#kutuphaneye').addEventListener('click', grubuKutuphaneyeEkle);

$('#yardim-dugme').addEventListener('click', () => $('#yardim').showModal());

const cizim = cizimKur({
  defter: () => defter,
  gorunum: () => gorunum,
  sayfa, dunya, dunyaya, yasla, degisti, bildir,
  blokKap: (id) => govdeler.get(id)?.kap,
  yenidenCiz: () => ciz(),
  grupAdlandi: grupKaydet,
});

yukle(decodeURIComponent(location.hash.slice(1)) || 'goldbach').catch((e) => {
  durumGoster('HATA', 'hata');
  hataSeridi(e.message + ' — sunucu çalışıyor mu? (node sunucu.js)');
});

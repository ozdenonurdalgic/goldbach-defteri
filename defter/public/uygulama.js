// Defter: yükleme, blokları çizme, otomatik kayıt.
// Tek gerçek kaynak diskteki dosyadır; tarayıcıda hiçbir şey saklanmaz.

import metinBlogu from './bloklar/metin.js';
import denklemBlogu from './bloklar/denklem.js';
import grafikBlogu from './bloklar/grafik.js';
import kodBlogu, { kodMotoru } from './bloklar/kod.js';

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

function blokEkle(tur, konum, odakla = true) {
  const b = { id: yeniId(), tur, ...BLOK_TURLERI[tur].bos() };
  defter.bloklar.splice(konum, 0, b);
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

function blokTasi(i, yon) {
  const j = i + yon;
  if (j < 0 || j >= defter.bloklar.length) return;
  const b = defter.bloklar;
  [b[i], b[j]] = [b[j], b[i]];
  ciz();
  degisti();
}

function ekleCubugu(konum) {
  const d = document.createElement('div');
  d.className = 'ekle';
  for (const [tur, t] of Object.entries(BLOK_TURLERI)) {
    const btn = document.createElement('button');
    btn.textContent = '+ ' + t.ad;
    btn.onclick = () => blokEkle(tur, konum);
    d.append(btn);
  }
  const k = document.createElement('button');
  k.textContent = '+ Kayıtlı';
  k.onclick = () => kayitliMenu(k, konum);
  d.append(k);
  return d;
}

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
    const { id, ad, ...icerik } = b;
    let adi = ad;
    while (kutuphane.bloklar.some((k) => k.ad === adi)) adi += '*';
    const k = { ...icerik, id: yeniId(), ad: adi };
    kutuphane.bloklar.push(k);
    harita[id] = k.id;
    for (const anahtar of Object.keys(b)) if (anahtar !== 'id' && anahtar !== 'tur') delete b[anahtar];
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
      const { id, ...icerik } = b;
      const yeni = { ...structuredClone(icerik), id: yeniId(), ad: temiz };
      kutuphane.bloklar.push(yeni);
      for (const anahtar of Object.keys(b)) if (anahtar !== 'id' && anahtar !== 'tur') delete b[anahtar];
      b.kutuphane = yeni.id;
    }
    kutuphaneDegisti();
  } else return;
  ciz();
  degisti();
}

// bagli: kütüphanedeki bloğa bağlı; değilse bağımsız kopya
function kayitliEkle(k, konum, bagli) {
  let b;
  if (bagli) b = { id: yeniId(), tur: k.tur, kutuphane: k.id };
  else {
    const { ad, ...icerik } = structuredClone(k);
    b = { ...icerik, id: yeniId() };
  }
  defter.bloklar.splice(konum, 0, b);
  ciz();
  degisti();
}

function kayitliMenu(dugme, konum) {
  document.querySelector('.kayitli-menu')?.remove();
  const m = document.createElement('div');
  m.className = 'kayitli-menu';
  if (!kutuphane.bloklar.length) m.textContent = 'Kütüphane boş. Bir bloğun solundaki ✎ ile ad ver.';
  for (const k of [...kutuphane.bloklar].sort((a, b) => a.ad.localeCompare(b.ad, 'tr'))) {
    const { toplam } = kullanimSay(k.id);
    const sat = document.createElement('div');
    sat.className = 'kayitli-satir';
    sat.innerHTML = `<span class="kayitli-ad"></span><span class="blok-tur">${BLOK_TURLERI[k.tur]?.ad || k.tur} · ${toplam} yerde</span>` +
      '<button data-is="bagli" title="Aynı içerik; değişiklik her yerde geçerli">Orijinal</button>' +
      '<button data-is="kopya" title="Bağımsız kopya">Kopya</button>' +
      (toplam ? '' : '<button data-is="sil" title="Kütüphaneden sil (hiçbir yerde kullanılmıyor)">✕</button>');
    sat.querySelector('.kayitli-ad').textContent = k.ad;
    sat.onclick = (e) => {
      const is = e.target.dataset.is;
      if (!is) return;
      m.remove();
      if (is === 'sil') {
        kutuphane.bloklar = kutuphane.bloklar.filter((x) => x !== k);
        kutuphaneDegisti();
      } else kayitliEkle(k, konum, is === 'bagli');
    };
    m.append(sat);
  }
  dugme.after(m);
  setTimeout(() => document.addEventListener('click', function kapat(e) {
    if (!m.contains(e.target)) { m.remove(); document.removeEventListener('click', kapat); }
  }));
}

// Bağlı bloklardan biri değişince bu sayfadaki diğer görünümleri yeniden kur
const govdeler = new Map(); // görünen blok id → { govde, b }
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
  sayfa.innerHTML = '';
  defter.bloklar.forEach((b, i) => {
    sayfa.append(ekleCubugu(i));
    const kap = document.createElement('section');
    kap.className = 'blok blok-' + b.tur;
    const arac = document.createElement('div');
    arac.className = 'blok-arac';
    arac.innerHTML =
      `<span class="blok-tur">${BLOK_TURLERI[b.tur]?.ad || b.tur}</span>` +
      '<button data-is="ad" title="Adlandır / kütüphaneye ekle">✎</button>' +
      '<button data-is="yukari" title="Yukarı taşı">↑</button>' +
      '<button data-is="asagi" title="Aşağı taşı">↓</button>' +
      '<button data-is="sil" title="Sil">✕</button>';
    arac.onclick = (e) => {
      const is = e.target.dataset.is;
      if (is === 'ad') blokAdlandir(b);
      if (is === 'yukari') blokTasi(i, -1);
      if (is === 'asagi') blokTasi(i, 1);
      if (is === 'sil') blokSil(i);
    };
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
    govdeler.set(b.id, { govde, b });
    sayfa.append(kap);
  });
  sayfa.append(ekleCubugu(defter.bloklar.length));
}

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
  ciz();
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
  for (const b of defter.bloklar) {
    const c = canliBloklar.get(b.id);
    if (c?.calistir) await c.calistir();
  }
});

$('#yardim-dugme').addEventListener('click', () => $('#yardim').showModal());

yukle(decodeURIComponent(location.hash.slice(1)) || 'goldbach').catch((e) => {
  durumGoster('HATA', 'hata');
  hataSeridi(e.message + ' — sunucu çalışıyor mu? (node sunucu.js)');
});

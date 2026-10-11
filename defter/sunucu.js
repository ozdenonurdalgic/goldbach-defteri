// Goldbach Defteri — yerel sunucu.
// Statik dosyaları sunar ve defterleri diske JSON olarak yazar.
// Bağımlılık yok: yalnızca Node'un yerleşik modülleri.
//
//   node sunucu.js            → http://localhost:4321
//   PORT=5000 node sunucu.js

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const terminal = require('./terminal.js');

const PORT = Number(process.env.PORT) || 4321;
const KOK = __dirname;
const PUBLIC = path.join(KOK, 'public');
const DEFTERLER = path.join(KOK, 'defterler');
const YEDEK = path.join(KOK, 'yedek');
const YEDEK_ARALIGI_MS = 60 * 1000; // aynı defter için en fazla dakikada bir yedek
const AZAMI_GOVDE = 100 * 1024 * 1024;

const TURLER = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

fs.mkdirSync(DEFTERLER, { recursive: true });
fs.mkdirSync(YEDEK, { recursive: true });

const gecerliAd = (ad) => /^[\p{L}\p{N}_-]{1,80}$/u.test(ad);
const defterYolu = (ad) => path.join(DEFTERLER, ad + '.json');

// Aynı deftere yazmalar sıraya girer; iki yazma asla iç içe geçmez.
const kuyruklar = new Map();
const sonYedek = new Map();

function sirala(ad, is) {
  const onceki = kuyruklar.get(ad) || Promise.resolve();
  const sonraki = onceki.catch(() => {}).then(is);
  kuyruklar.set(ad, sonraki);
  return sonraki;
}

function zamanDamgasi() {
  return new Date().toISOString().replace(/[:.]/g, '-').replace('Z', '');
}

async function oku(ad) {
  try {
    return JSON.parse(await fsp.readFile(defterYolu(ad), 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}

async function yedekle(ad) {
  const simdi = Date.now();
  if (simdi - (sonYedek.get(ad) || 0) < YEDEK_ARALIGI_MS) return;
  const kaynak = defterYolu(ad);
  if (!fs.existsSync(kaynak)) return;
  const klasor = path.join(YEDEK, ad);
  await fsp.mkdir(klasor, { recursive: true });
  await fsp.copyFile(kaynak, path.join(klasor, zamanDamgasi() + '.json'));
  sonYedek.set(ad, simdi);
}

// Önce geçici dosyaya yaz, diske indir (fsync), sonra adını değiştir.
// rename atomik olduğu için dosya ya eski ya yeni haliyle kalır, yarım kalmaz.
async function atomikYaz(hedef, icerik) {
  const gecici = hedef + '.tmp';
  const fh = await fsp.open(gecici, 'w');
  try {
    await fh.writeFile(icerik, 'utf8');
    await fh.sync();
  } finally {
    await fh.close();
  }
  await fsp.rename(gecici, hedef);
}

async function kaydet(ad, defter) {
  return sirala(ad, async () => {
    const mevcut = await oku(ad);
    const mevcutSurum = mevcut ? mevcut.surum || 0 : 0;
    if ((defter.surum || 0) !== mevcutSurum) {
      return { durum: 409, govde: { hata: 'surum-cakismasi', mevcutSurum } };
    }
    await yedekle(ad);
    defter.surum = mevcutSurum + 1;
    defter.guncellendi = new Date().toISOString();
    await atomikYaz(defterYolu(ad), JSON.stringify(defter, null, 1));
    return { durum: 200, govde: { surum: defter.surum, guncellendi: defter.guncellendi } };
  });
}

function json(res, durum, govde) {
  res.writeHead(durum, { 'Content-Type': TURLER['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(govde));
}

function govdeOku(req) {
  return new Promise((coz, reddet) => {
    const parcalar = [];
    let boyut = 0;
    req.on('data', (p) => {
      boyut += p.length;
      if (boyut > AZAMI_GOVDE) {
        reddet(new Error('govde-cok-buyuk'));
        req.destroy();
      } else parcalar.push(p);
    });
    req.on('end', () => coz(Buffer.concat(parcalar).toString('utf8')));
    req.on('error', reddet);
  });
}

// Her açılışta yeni gizli anahtar; yalnız index.html içine gömülür.
// Başka siteler bu sayfayı okuyamadığı için anahtarı bilemez.
const ANAHTAR = crypto.randomBytes(24).toString('hex');

// DNS rebinding'e karşı: yalnız localhost adıyla gelen isteklere yanıt ver.
function hostUygun(req) {
  const h = req.headers.host;
  return h === `localhost:${PORT}` || h === `127.0.0.1:${PORT}`;
}

// Yalnızca bu sayfadan gelen yazma isteklerini kabul et.
function kokenUygun(req) {
  const koken = req.headers.origin;
  if (!koken) return true;
  return koken === `http://localhost:${PORT}` || koken === `http://127.0.0.1:${PORT}`;
}

async function api(req, res, yol) {
  if (yol === '/api/defterler' && req.method === 'GET') {
    const dosyalar = await fsp.readdir(DEFTERLER);
    const adlar = dosyalar.filter((d) => d.endsWith('.json') && !d.startsWith('_')).map((d) => d.slice(0, -5)).sort();
    return json(res, 200, adlar);
  }

  // Kütüphane bloklarının hangi defterde kaç kez kullanıldığı: { blokId: { defter: sayi } }
  if (yol === '/api/kullanim' && req.method === 'GET') {
    const sonuc = {};
    for (const d of await fsp.readdir(DEFTERLER)) {
      if (!d.endsWith('.json') || d.startsWith('_')) continue;
      const defter = await oku(d.slice(0, -5)).catch(() => null);
      for (const b of defter?.bloklar || []) {
        if (!b.kutuphane) continue;
        const k = (sonuc[b.kutuphane] ||= {});
        k[d.slice(0, -5)] = (k[d.slice(0, -5)] || 0) + 1;
      }
    }
    return json(res, 200, sonuc);
  }

  // Arayüz ayarları (terminal yüksekliği vb.) — tarayıcıda değil diskte
  if (yol === '/api/ayarlar') {
    const dosya = path.join(KOK, 'ayarlar.json');
    if (req.method === 'GET') {
      try { return json(res, 200, JSON.parse(await fsp.readFile(dosya, 'utf8'))); }
      catch { return json(res, 200, {}); }
    }
    if (req.method === 'PUT') {
      if (!kokenUygun(req)) return json(res, 403, { hata: 'koken' });
      let ayarlar;
      try { ayarlar = JSON.parse(await govdeOku(req)); } catch { return json(res, 400, { hata: 'gecersiz-json' }); }
      await sirala('\u0000ayarlar', () => atomikYaz(dosya, JSON.stringify(ayarlar, null, 1)));
      return json(res, 200, { tamam: true });
    }
  }

  const m = yol.match(/^\/api\/defter\/([^/]+)$/);
  if (!m) return json(res, 404, { hata: 'bulunamadi' });
  const ad = decodeURIComponent(m[1]);
  if (!gecerliAd(ad)) return json(res, 400, { hata: 'gecersiz-ad' });

  if (req.method === 'GET') {
    const defter = await oku(ad);
    return defter ? json(res, 200, defter) : json(res, 404, { hata: 'bulunamadi' });
  }

  if (req.method === 'PUT') {
    if (!kokenUygun(req)) return json(res, 403, { hata: 'koken' });
    let defter;
    try {
      defter = JSON.parse(await govdeOku(req));
    } catch (e) {
      return json(res, 400, { hata: 'gecersiz-json', ayrinti: String(e.message) });
    }
    if (!defter || !Array.isArray(defter.bloklar)) return json(res, 400, { hata: 'gecersiz-defter' });
    const sonuc = await kaydet(ad, defter);
    return json(res, sonuc.durum, sonuc.govde);
  }

  return json(res, 405, { hata: 'yontem' });
}

async function statik(req, res, yol) {
  if (yol === '/') yol = '/index.html';
  const dosya = path.normalize(path.join(PUBLIC, yol));
  if (!dosya.startsWith(PUBLIC + path.sep)) return json(res, 403, { hata: 'yasak' });
  try {
    let veri = await fsp.readFile(dosya);
    if (yol === '/index.html') veri = veri.toString('utf8').replace('%%ANAHTAR%%', ANAHTAR);
    res.writeHead(200, {
      'Content-Type': TURLER[path.extname(dosya)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(veri);
  } catch {
    json(res, 404, { hata: 'bulunamadi' });
  }
}

const sunucu = http.createServer(async (req, res) => {
  if (!hostUygun(req)) return json(res, 403, { hata: 'host' });
  const yol = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    if (yol.startsWith('/api/')) await api(req, res, yol);
    else await statik(req, res, yol);
  } catch (e) {
    console.error(new Date().toISOString(), req.method, yol, e);
    if (!res.headersSent) json(res, 500, { hata: 'sunucu', ayrinti: String(e.message) });
  }
});

terminal.bagla(sunucu, {
  yol: '/api/terminal',
  dogrula: (req, url) =>
    hostUygun(req) && !!req.headers.origin && kokenUygun(req) && url.searchParams.get('anahtar') === ANAHTAR,
  cwd: path.dirname(KOK),
});

sunucu.listen(PORT, '127.0.0.1', () => {
  console.log(`Goldbach Defteri: http://localhost:${PORT}`);
  console.log(`Defterler: ${DEFTERLER}`);
});

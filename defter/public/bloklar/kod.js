// Kod bloğu: JavaScript, Worker içinde çalışır. ⌘+Enter çalıştırır.
// Çıktılar (yazı, tablo, grafik) blokla birlikte dosyaya kaydedilir.

import { Cizici, RENKLER } from '../cizici.js';
import { fonkDerle } from '../ifade.js';
import { otoBoy } from './metin.js';

const AZAMI_KAYITLI_NOKTA = 300000; // bundan büyük grafik verisi dosyaya yazılmaz

// Tüm kod blokları tek Worker'ı sırayla kullanır.
class KodMotoru {
  constructor() { this.kuyruk = Promise.resolve(); this.yeniIsci(); }

  yeniIsci() {
    this.isci = new Worker('/kod-isci.js', { type: 'module' });
    this.isci.onmessage = (e) => this.aktif?.mesaj(e.data);
    this.isci.onerror = (e) => {
      this.aktif?.mesaj({ tur: 'hata', metin: e.message || 'Worker hatası' });
      e.preventDefault();
    };
  }

  calistir(id, kod, mesaj) {
    const is = () => new Promise((coz) => {
      this.aktif = {
        id,
        mesaj: (m) => {
          mesaj(m);
          if (m.tur === 'bitti' || m.tur === 'hata') { this.aktif = null; coz(); }
        },
      };
      this.isci.postMessage({ id, kod });
    });
    this.kuyruk = this.kuyruk.then(is);
    return this.kuyruk;
  }

  durdur() {
    this.isci.terminate();
    const a = this.aktif;
    this.yeniIsci();
    a?.mesaj({ tur: 'hata', metin: 'Durduruldu. (Bloklar arası paylaşılan değerler sıfırlandı.)' });
  }
}

export const kodMotoru = new KodMotoru();

function ciktiCiz(kap, c) {
  if (c.tur === 'yaz') {
    const pre = document.createElement('pre');
    pre.textContent = c.metin;
    kap.append(pre);
  } else if (c.tur === 'hata') {
    const pre = document.createElement('pre');
    pre.className = 'hata';
    pre.textContent = c.metin;
    kap.append(pre);
  } else if (c.tur === 'tablo') {
    const t = document.createElement('table');
    if (c.basliklar) {
      const tr = t.insertRow();
      for (const b of c.basliklar) { const th = document.createElement('th'); th.textContent = b; tr.append(th); }
    }
    for (const s of c.satirlar) {
      const tr = t.insertRow();
      for (const h of s) tr.insertCell().textContent = h;
    }
    kap.append(t);
  } else if (c.tur === 'ciz') {
    const d = document.createElement('div');
    kap.append(d);
    if (c.buyuk) {
      d.textContent = `(${c.buyuk} noktalık grafik dosyaya kaydedilmedi; görmek için bloğu yeniden çalıştır.)`;
      return;
    }
    const katmanlar = c.seriler.map((s, i) => ({
      tur: s.tur === 'cizgi' ? 'cizgi' : 'nokta',
      renk: s.renk || RENKLER[(i + 1) % RENKLER.length],
      boyut: s.boyut, ad: s.ad, xs: s.xs, ys: s.ys,
    }));
    (c.fonksiyonlar || []).forEach((f, i) => {
      try { katmanlar.push(fonkDerle(f, RENKLER[(c.seriler.length + i + 1) % RENKLER.length])); }
      catch (e) { const p = document.createElement('pre'); p.className = 'hata'; p.textContent = e.message; kap.append(p); }
    });
    const cz = new Cizici(d, { pencere: c.pencere });
    cz.katmanlarAyarla(katmanlar);
    if (!c.pencere) cz.sigdir();
    cz.pencereDegisti = (p) => { c.pencere = p; };
  }
}

export default function kodBlogu(blok, { degisti }) {
  const el = document.createElement('div');
  el.className = 'kod';
  el.innerHTML = `
    <div class="kod-ust">
      <button data-is="calistir" title="⌘+Enter">▶ Çalıştır</button>
      <button data-is="durdur" hidden>■ Durdur</button>
      <span class="durum"></span>
      <span class="bosluk"></span>
      <button data-is="temizle" title="Çıktıyı temizle">Çıktıyı sil</button>
    </div>`;
  const duzen = document.createElement('textarea');
  duzen.className = 'kod-duzen';
  duzen.spellcheck = false;
  duzen.placeholder = 'ciz(kuyrukluYildiz(20000), { fonksiyonlar: ["hl(x)"] })';
  duzen.value = blok.kod || '';
  const cikti = document.createElement('div');
  cikti.className = 'kod-cikti';
  el.append(duzen, cikti);

  const durum = el.querySelector('.durum');
  const calBtn = el.querySelector('[data-is=calistir]');
  const durBtn = el.querySelector('[data-is=durdur]');
  blok.cikti = blok.cikti || [];
  for (const c of blok.cikti) ciktiCiz(cikti, c);
  if (blok.sure != null) durum.textContent = `${Math.round(blok.sure)} ms`;
  requestAnimationFrame(() => otoBoy(duzen));

  duzen.addEventListener('input', () => {
    blok.kod = duzen.value;
    otoBoy(duzen);
    degisti();
  });
  duzen.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey || e.shiftKey) && e.key === 'Enter') {
      e.preventDefault();
      calistir();
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const { selectionStart: a, selectionEnd: b } = duzen;
      duzen.setRangeText('  ', a, b, 'end');
      duzen.dispatchEvent(new Event('input'));
    }
  });

  let calisiyor = false;
  async function calistir() {
    if (calisiyor) return;
    calisiyor = true;
    cikti.innerHTML = '';
    const yeni = [];
    calBtn.hidden = true;
    durBtn.hidden = false;
    durum.textContent = 'çalışıyor…';
    durum.className = 'durum calisiyor';
    await kodMotoru.calistir(blok.id, blok.kod || '', (m) => {
      if (m.tur === 'bitti' || m.tur === 'hata') {
        blok.sure = m.sure;
        durum.textContent = m.sure != null ? `${Math.round(m.sure)} ms` : '';
        if (m.tur === 'bitti') return;
      }
      const c = { ...m };
      delete c.id; delete c.sure;
      if (yeni.length < 5000) { yeni.push(c); ciktiCiz(cikti, c); }
    });
    // Büyük grafik verisini dosyaya yazma; yerine not bırak
    let toplam = 0;
    blok.cikti = yeni.map((c) => {
      if (c.tur !== 'ciz') return c;
      const n = c.seriler.reduce((t, s) => t + s.xs.length, 0);
      toplam += n;
      return toplam > AZAMI_KAYITLI_NOKTA ? { tur: 'ciz', buyuk: n } : c;
    });
    durum.className = 'durum';
    calBtn.hidden = false;
    durBtn.hidden = true;
    calisiyor = false;
    degisti();
  }

  el.querySelector('.kod-ust').addEventListener('click', (e) => {
    const is = e.target.dataset.is;
    if (is === 'calistir') calistir();
    if (is === 'durdur') kodMotoru.durdur();
    if (is === 'temizle') { blok.cikti = []; cikti.innerHTML = ''; durum.textContent = ''; degisti(); }
  });

  return { el, calistir, odakla: () => duzen.focus() };
}

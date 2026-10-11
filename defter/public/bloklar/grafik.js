// Grafik bloğu (Desmos benzeri): solda ifade listesi + kaydırıcılar, sağda çizim.

import { Cizici, RENKLER, sayi } from '../cizici.js';
import { hepsiniDerle, texle } from '../ifade.js';

export default function grafikBlogu(blok, { degisti }) {
  blok.ifadeler = blok.ifadeler?.length ? blok.ifadeler : [{ metin: '' }];
  blok.kaydiricilar = blok.kaydiricilar || {};

  const el = document.createElement('div');
  el.className = 'grafik';
  const liste = document.createElement('div');
  liste.className = 'ifadeler';
  const tuvalKap = document.createElement('div');
  tuvalKap.className = 'grafik-tuval';
  el.append(liste, tuvalKap);

  const cz = new Cizici(tuvalKap, {
    pencere: blok.pencere,
    pencereDegisti: (p) => { blok.pencere = p; degisti(); },
  });

  const renk = (i) => blok.ifadeler[i].renk || RENKLER[i % RENKLER.length];
  const satirlar = []; // her ifade için DOM parçaları
  const kaydiriciKap = document.createElement('div');

  // Yeniden derle ve çiz; listeyi baştan kurmadan yalnız değer/hata alanlarını günceller
  function guncelle() {
    const { sonuclar, serbestler } = hepsiniDerle(blok.ifadeler.map((f) => f.metin), blok.kaydiricilar, blok.ifadeler.map((_, i) => renk(i)));
    const katmanlar = [];
    sonuclar.forEach((s, i) => {
      const sat = satirlar[i];
      if (!sat) return;
      sat.hata.textContent = s.tur === 'hata' ? s.mesaj : '';
      sat.hata.hidden = s.tur !== 'hata';
      const degerVar = s.deger !== undefined;
      sat.deger.textContent = degerVar ? '= ' + sayi(s.deger) : '';
      sat.deger.hidden = !degerVar;
      if (s.katman && !blok.ifadeler[i].gizli) katmanlar.push(s.katman);
    });
    cz.katmanlarAyarla(katmanlar);
    kaydiricilariKur(serbestler);
  }

  function kaydiricilariKur(adlar) {
    const mevcut = [...kaydiriciKap.children].map((c) => c.dataset.ad).join(',');
    if (mevcut === adlar.join(',')) return; // aynıysa DOM'a dokunma (sürükleme kesilmesin)
    kaydiriciKap.innerHTML = '';
    for (const ad of adlar) {
      const k = (blok.kaydiricilar[ad] ||= { deger: 1, min: -10, max: 10 });
      const d = document.createElement('div');
      d.className = 'kaydirici';
      d.dataset.ad = ad;
      d.innerHTML = `
        <div class="kaydirici-ust"><b></b><input type="range"><input type="number"></div>
        <div class="kaydirici-sinir"><input class="min"><input class="max"></div>`;
      d.querySelector('b').textContent = ad + ' =';
      const aralik = d.querySelector('[type=range]');
      const kutu = d.querySelector('[type=number]');
      const mn = d.querySelector('.min'), mx = d.querySelector('.max');
      const sinirla = () => {
        aralik.min = k.min; aralik.max = k.max; aralik.step = (k.max - k.min) / 400;
        aralik.value = k.deger; kutu.value = sayi(k.deger); mn.value = k.min; mx.value = k.max;
      };
      sinirla();
      aralik.oninput = () => { k.deger = Number(aralik.value); kutu.value = sayi(k.deger); guncelle(); degisti(); };
      kutu.onchange = () => {
        const v = Number(kutu.value);
        if (!isFinite(v)) return;
        k.deger = v;
        if (v < k.min) k.min = v;
        if (v > k.max) k.max = v;
        sinirla(); guncelle(); degisti();
      };
      mn.onchange = () => { const v = Number(mn.value); if (isFinite(v) && v < k.max) k.min = v; sinirla(); degisti(); };
      mx.onchange = () => { const v = Number(mx.value); if (isFinite(v) && v > k.min) k.max = v; sinirla(); degisti(); };
      kaydiriciKap.append(d);
    }
  }

  function onizle(sat, metin) {
    const tex = texle(metin);
    if (tex) katex.render(tex, sat.onizleme, { throwOnError: false });
    else sat.onizleme.textContent = metin;
  }

  function satirKur(i) {
    const f = blok.ifadeler[i];
    const d = document.createElement('div');
    d.className = 'ifade';
    d.innerHTML = `
      <div class="ifade-renk" title="Göster / gizle"><span></span></div>
      <div class="ifade-govde">
        <input spellcheck="false" placeholder="ifade" hidden>
        <div class="ifade-onizleme"></div>
        <div class="ifade-deger" hidden></div>
        <div class="ifade-hata" hidden></div>
      </div>
      <button class="ifade-sil" title="Sil">✕</button>`;
    const sat = {
      kok: d,
      nokta: d.querySelector('.ifade-renk span'),
      giris: d.querySelector('input'),
      onizleme: d.querySelector('.ifade-onizleme'),
      deger: d.querySelector('.ifade-deger'),
      hata: d.querySelector('.ifade-hata'),
    };
    sat.nokta.style.color = renk(i);
    sat.nokta.classList.toggle('dolu', !f.gizli);
    sat.giris.value = f.metin;

    const duzenle = () => {
      sat.onizleme.hidden = true;
      sat.giris.hidden = false;
      sat.giris.focus();
    };
    const bitir = () => {
      if (!f.metin.trim()) return; // boş satır düzenleme kutusu olarak kalsın
      sat.giris.hidden = true;
      sat.onizleme.hidden = false;
      onizle(sat, f.metin);
    };
    sat.onizleme.onclick = duzenle;
    sat.giris.onblur = bitir;
    sat.giris.oninput = () => { f.metin = sat.giris.value; guncelle(); degisti(); };
    sat.giris.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const j = blok.ifadeler.indexOf(f) + 1;
        blok.ifadeler.splice(j, 0, { metin: '' });
        kur();
        satirlar[j].duzenle();
        degisti();
      } else if (e.key === 'Backspace' && !sat.giris.value && blok.ifadeler.length > 1) {
        e.preventDefault();
        const j = blok.ifadeler.indexOf(f);
        blok.ifadeler.splice(j, 1);
        kur();
        satirlar[Math.max(0, j - 1)].duzenle();
        degisti();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const j = blok.ifadeler.indexOf(f) + (e.key === 'ArrowDown' ? 1 : -1);
        if (satirlar[j]) { e.preventDefault(); satirlar[j].duzenle(); }
      } else if (e.key === 'Escape') sat.giris.blur();
    };
    d.querySelector('.ifade-renk').onclick = () => {
      f.gizli = !f.gizli;
      sat.nokta.classList.toggle('dolu', !f.gizli);
      guncelle(); degisti();
    };
    d.querySelector('.ifade-sil').onclick = () => {
      blok.ifadeler.splice(blok.ifadeler.indexOf(f), 1);
      if (!blok.ifadeler.length) blok.ifadeler.push({ metin: '' });
      kur(); degisti();
    };
    sat.duzenle = duzenle;
    if (f.metin) onizle(sat, f.metin);
    else { sat.onizleme.hidden = true; sat.giris.hidden = false; }
    return sat;
  }

  function kur() {
    liste.innerHTML = '';
    satirlar.length = 0;
    blok.ifadeler.forEach((_, i) => {
      const sat = satirKur(i);
      satirlar.push(sat);
      liste.append(sat.kok);
    });
    const ekle = document.createElement('button');
    ekle.textContent = '+ ifade';
    ekle.style.margin = '6px';
    ekle.onclick = () => {
      blok.ifadeler.push({ metin: '' });
      kur();
      satirlar.at(-1).duzenle();
      degisti();
    };
    liste.append(kaydiriciKap, ekle);
    kaydiriciKap.innerHTML = '';
    guncelle();
  }

  kur();
  return { el, odakla: () => satirlar[0]?.duzenle() };
}

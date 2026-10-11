// Metin bloğu: Markdown + $...$ / $$...$$ formüller (KaTeX).
// Görüntüye tıklayınca ham metin düzenlenir, dışarı çıkınca yeniden işlenir.

export function markdownIsle(kaynak) {
  // Formülleri Markdown'dan önce ayır ki _ ve * gibi karakterler bozulmasın.
  const formuller = [];
  const sakla = (tex, blok) => {
    formuller.push({ tex, blok });
    return `\u0000F${formuller.length - 1}\u0000`;
  };
  let metin = kaynak
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, t) => sakla(t, true))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, t) => sakla(t, true))
    .replace(/(?<![\\$])\$([^$\n]+?)\$/g, (_, t) => sakla(t, false))
    .replace(/\\\((.+?)\\\)/g, (_, t) => sakla(t, false));
  let html = marked.parse(metin, { breaks: true });
  html = html.replace(/\u0000F(\d+)\u0000/g, (_, i) => {
    const f = formuller[i];
    return katex.renderToString(f.tex, { displayMode: f.blok, throwOnError: false, trust: false });
  });
  return html;
}

export function otoBoy(t) {
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 2 + 'px';
}

export default function metinBlogu(blok, { degisti }) {
  const el = document.createElement('div');
  const goruntu = document.createElement('div');
  goruntu.className = 'metin-goruntu';
  const duzen = document.createElement('textarea');
  duzen.className = 'metin-duzen';
  duzen.spellcheck = false;
  duzen.placeholder = 'Markdown; formül için $...$ veya $$...$$';

  const goster = () => {
    goruntu.innerHTML = blok.metin.trim() ? markdownIsle(blok.metin) : '';
    duzen.remove();
    el.append(goruntu);
  };
  const duzenle = () => {
    duzen.value = blok.metin;
    goruntu.remove();
    el.append(duzen);
    otoBoy(duzen);
    duzen.focus();
  };

  goruntu.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    duzenle();
  });
  duzen.addEventListener('input', () => {
    blok.metin = duzen.value;
    otoBoy(duzen);
    degisti();
  });
  duzen.addEventListener('blur', goster);
  duzen.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' || ((e.metaKey || e.ctrlKey || e.shiftKey) && e.key === 'Enter')) {
      e.preventDefault();
      duzen.blur();
    }
  });

  goster();
  return { el, odakla: duzenle };
}

// Denklem bloğu: MathLive görsel editörü, LaTeX olarak saklanır.

const { MathfieldElement } = window.MathLive;
MathfieldElement.fontsDirectory = '/vendor/mathlive/fonts';
MathfieldElement.soundsDirectory = null;

export default function denklemBlogu(blok, { degisti }) {
  const el = document.createElement('div');
  el.className = 'denklem';

  const mf = new MathfieldElement();
  mf.value = blok.latex || '';
  mf.smartFence = true;
  mf.addEventListener('input', () => {
    blok.latex = mf.value;
    degisti();
  });

  const not = document.createElement('input');
  not.className = 'denklem-not';
  not.placeholder = 'not / etiket';
  not.value = blok.not || '';
  not.addEventListener('input', () => {
    blok.not = not.value;
    degisti();
  });

  el.append(mf, not);
  return { el, odakla: () => mf.focus() };
}

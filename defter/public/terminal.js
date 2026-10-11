// Sayfanın altındaki terminal paneli (xterm.js ↔ WebSocket ↔ sunucudaki kabuk).

const anahtar = document.querySelector('meta[name=anahtar]').content;
const ekran = document.getElementById('terminal-ekran');
const tutamak = document.getElementById('terminal-tutamak');

const term = new Terminal({
  fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
  fontSize: 13,
  cursorBlink: true,
  scrollback: 5000,
  macOptionIsMeta: true,
  theme: { background: '#1d2330', foreground: '#e6e9ef', cursor: '#e6e9ef', selectionBackground: '#3b4a63' },
});
const sigdir = new FitAddon.FitAddon();
term.loadAddon(sigdir);
term.open(ekran);

let ws = null;
let bekleme = 500;

function gonder(m) {
  if (ws?.readyState === 1) ws.send(JSON.stringify(m));
}

function boyutGonder() {
  if (document.body.classList.contains('terminal-kapali')) return;
  try { sigdir.fit(); } catch {}
  gonder({ t: 'b', c: term.cols, r: term.rows });
}

function baglan() {
  ws = new WebSocket(`ws://${location.host}/api/terminal?anahtar=${anahtar}`);
  ws.onopen = () => {
    bekleme = 500;
    term.reset(); // sunucu geçmişi yeniden gönderir
    boyutGonder();
  };
  ws.onmessage = (e) => term.write(e.data);
  ws.onclose = () => {
    term.write('\r\n\x1b[2m[bağlantı koptu — yeniden bağlanılıyor…]\x1b[0m\r\n');
    setTimeout(baglan, bekleme);
    bekleme = Math.min(bekleme * 2, 10000);
  };
}

term.onData((d) => gonder({ t: 'g', d }));
new ResizeObserver(boyutGonder).observe(ekran);

// Ayarlar diskte (defter/ayarlar.json): yükseklik ve açık/kapalı durumu
const VARSAYILAN_H = 15;
let ayarlar = { terminalYukseklik: VARSAYILAN_H, terminalAcik: true };
let ayarZaman;
function ayarKaydet() {
  clearTimeout(ayarZaman);
  ayarZaman = setTimeout(() => fetch('/api/ayarlar', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ayarlar),
  }).catch(() => {}), 300);
}
function yukseklikUygula(oran) {
  oran = Math.min(85, Math.max(5, Math.round(oran * 10) / 10));
  ayarlar.terminalYukseklik = oran;
  document.body.style.setProperty('--terminal-h', oran + 'vh');
  tutamak.title = `Yükseklik: %${oran} — sürükle ya da çift tıkla (%${VARSAYILAN_H})`;
}
fetch('/api/ayarlar').then((y) => y.json()).then((a) => {
  ayarlar = { ...ayarlar, ...a };
  yukseklikUygula(ayarlar.terminalYukseklik);
  document.body.classList.toggle('terminal-kapali', !ayarlar.terminalAcik);
  requestAnimationFrame(boyutGonder);
}).catch(() => yukseklikUygula(VARSAYILAN_H));

// Aç / kapat
function degistir() {
  const kapali = document.body.classList.toggle('terminal-kapali');
  ayarlar.terminalAcik = !kapali;
  ayarKaydet();
  if (!kapali) requestAnimationFrame(() => { boyutGonder(); term.focus(); });
}
document.getElementById('terminal-dugme').onclick = degistir;
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key === '`') { e.preventDefault(); degistir(); }
}, true);

// Üst kenardaki tutamaktan sürükleyerek boyutlandır; çift tık varsayılana döndürür
tutamak.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  tutamak.setPointerCapture(e.pointerId);
  document.body.classList.add('boyutlaniyor');
  const hareket = (ev) => yukseklikUygula(((innerHeight - ev.clientY) / innerHeight) * 100);
  const birak = () => {
    tutamak.removeEventListener('pointermove', hareket);
    tutamak.removeEventListener('pointerup', birak);
    tutamak.removeEventListener('pointercancel', birak);
    document.body.classList.remove('boyutlaniyor');
    ayarKaydet();
  };
  tutamak.addEventListener('pointermove', hareket);
  tutamak.addEventListener('pointerup', birak);
  tutamak.addEventListener('pointercancel', birak);
});
tutamak.addEventListener('dblclick', () => { yukseklikUygula(VARSAYILAN_H); ayarKaydet(); });

baglan();

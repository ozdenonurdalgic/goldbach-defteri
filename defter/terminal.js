// Sayfanın altındaki terminal: node-pty ile gerçek kabuk, WebSocket ile tarayıcıya bağlanır.
// Kabuk sunucu açık kaldıkça yaşar; sayfa yenilense de içindeki iş (ör. claude) sürer.
// Yeniden bağlanan sayfaya son çıktı tekrar gönderilir.

const pty = require('node-pty');
const { WebSocketServer } = require('ws');

const AZAMI_GECMIS = 256 * 1024; // yeniden bağlanınca gösterilecek son çıktı (karakter)

// Sunucu bir Claude Code oturumundan başlatıldıysa onun oturum işaretlerini devralır;
// terminalde açılan claude kendini alt oturum sanıp konuşma kaydını kapatır. Bunları sil.
const OTURUM_DEGISKENLERI = [
  'CLAUDECODE', 'CLAUDE_PID', 'CLAUDE_EFFORT', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_EXECPATH',
  'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_CHILD_SESSION', 'CLAUDE_CODE_SESSION_ATTENDED',
  'CLAUDE_CODE_MESSAGING_SOCKET', 'CLAUDE_CODE_MESSAGING_TOKEN',
];

function temizOrtam() {
  const env = { ...process.env };
  for (const ad of OTURUM_DEGISKENLERI) delete env[ad];
  return env;
}

function bagla(sunucu, { yol, dogrula, cwd }) {
  const wss = new WebSocketServer({ noServer: true });
  const istemciler = new Set();
  let kabuk = null;
  let gecmis = '';
  let boyut = { cols: 120, rows: 12 };

  const yayinla = (veri) => {
    gecmis = (gecmis + veri).slice(-AZAMI_GECMIS);
    for (const ws of istemciler) if (ws.readyState === 1) ws.send(veri);
  };

  function baslat() {
    const sh = process.env.SHELL || '/bin/zsh';
    kabuk = pty.spawn(sh, ['-l'], {
      name: 'xterm-256color',
      cols: boyut.cols,
      rows: boyut.rows,
      cwd,
      env: { ...temizOrtam(), TERM: 'xterm-256color', COLORTERM: 'truecolor' },
    });
    kabuk.onData(yayinla);
    kabuk.onExit(({ exitCode }) => {
      kabuk = null;
      yayinla(`\r\n\x1b[2m[kabuk kapandı (${exitCode}) — yeniden başlatmak için bir tuşa bas]\x1b[0m\r\n`);
    });
  }

  sunucu.on('upgrade', (req, soket, bas) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== yol || !dogrula(req, url)) {
      soket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      soket.destroy();
      return;
    }
    wss.handleUpgrade(req, soket, bas, (ws) => {
      istemciler.add(ws);
      if (!kabuk) baslat();
      if (gecmis) ws.send(gecmis);
      ws.on('message', (ham) => {
        let m;
        try { m = JSON.parse(ham.toString()); } catch { return; }
        if (m.t === 'g' && typeof m.d === 'string') {
          if (!kabuk) baslat();
          else kabuk.write(m.d);
        } else if (m.t === 'b' && m.c > 0 && m.r > 0) {
          boyut = { cols: Math.min(m.c, 500), rows: Math.min(m.r, 200) };
          kabuk?.resize(boyut.cols, boyut.rows);
        }
      });
      ws.on('close', () => istemciler.delete(ws));
    });
  });

  process.on('exit', () => kabuk?.kill());
}

module.exports = { bagla };

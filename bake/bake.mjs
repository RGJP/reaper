// node bake/bake.mjs : after `vite build`, opens the game in a Chrome of its own, has it build the island the long way once, and keeps what it writes
// out in dist/isle (src/islebake.js). CHROME: where Chrome is, if not where it usually is.
import { spawn, spawnSync } from 'child_process'; import http from 'http'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '../dist'), out = path.join(dist, 'isle'), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a);
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp' }, profile = fs.mkdtempSync(path.join(os.tmpdir(), 'reaper-bake-'));
fs.rmSync(out, { recursive: true, force: true });
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (q.method === 'POST' && /^\/__bake\/[\w./]+$/.test(u) && !u.includes('..')) { const f = path.join(out, u.slice(8)); fs.mkdirSync(path.dirname(f), { recursive: true }); q.pipe(fs.createWriteStream(f)).on('finish', () => r.end()); return; }
  const f = path.join(dist, u.replace(/\/$/, '/index.html')); if (!f.startsWith(dist) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise((go) => srv.once('listening', go)); const { port } = srv.address();
const exe = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((f) => fs.existsSync(f));
const ch = spawn(exe, ['--headless=new', '--mute-audio', '--no-first-run', '--no-sandbox', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=320,200', '--js-flags=--max-old-space-size=6000', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
let over = false; const stop = (code) => { if (over) return; over = true; srv.close(); shut().finally(() => { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch { /* the system will */ } process.exit(code); }); };
// Its Chrome closed for certain: asked to, then whatever is still running with this profile stopped. (On Windows what was started here is only a
// starter that is gone at once: to kill that closed nothing, and each bake left a whole browser running.)
let ask = null; async function shut() {
  const nap = (ms) => new Promise((r) => setTimeout(r, ms)); if (ask) await Promise.race([ask('Browser.close').catch(() => {}), nap(3000)]); await nap(700); ch.kill();
  if (process.platform === 'win32') spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(profile)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: 'ignore' }); await nap(300);
}
setTimeout(() => { log('took too long'); stop(2); }, 6 * 60000);
try {
  const at = path.join(profile, 'DevToolsActivePort'); for (let i = 0; i < 120 && !fs.existsSync(at); i++) await new Promise((r) => setTimeout(r, 250)); await new Promise((r) => setTimeout(r, 200));
  const dev = fs.readFileSync(at, 'utf8').split('\n')[0], tab = (await (await fetch(`http://127.0.0.1:${dev}/json`)).json()).find((t) => t.type === 'page'), ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map(), send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); }); let end; const done = new Promise((r) => (end = r));
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') { log('failed:', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); end(1); }
    if (m.method === 'Runtime.consoleAPICalled') { const s = m.params.args.map((a) => a.value || a.description || '').join(' '); if (s.startsWith('BAKE')) log(s.slice(5)); else if (m.params.type === 'error') { log('error:', s); if (/^\w*Error\b/.test(s)) setTimeout(() => end(1), 3000); } if (s === 'BAKE done') end(0); if (s.startsWith('BAKE failed')) end(1); }
    if (m.method === 'Inspector.targetCrashed') { log('the page crashed'); end(1); }
  };
  ask = send; await send('Runtime.enable'); await send('Page.enable'); await send('Inspector.enable'); await send('Page.navigate', { url: `http://127.0.0.1:${port}/?bake` }); stop(await done);
} catch (e) { log(e.stack); stop(1); }
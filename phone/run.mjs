// node phone/run.mjs live|new : loads the game in Safari on a simulated iPhone, taps BEGIN, watches the opening, plays, and logs the memory all the way.
import { execFileSync, spawn } from 'child_process'; import fs from 'fs'; import http from 'http'; import path from 'path';
const what = process.argv[2], t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0).padStart(4) + 's', ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (c, ...a) => { try { return execFileSync(c, a, { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return (e.stdout || '') + (e.stderr || ''); } };
fs.mkdirSync('shots', { recursive: true });
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2' };
http.createServer((q, s) => { const f = path.join('dist', decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); s.end(); } else { s.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); s.end(b); } }); }).listen(4191);
const url = what === 'live' ? 'https://rgjp.github.io/reaper/' : 'http://127.0.0.1:4191/';
// the phone
const all = JSON.parse(sh('xcrun', 'simctl', 'list', 'devices', 'available', '-j')).devices, list = Object.entries(all).filter(([k]) => /iOS/.test(k)).flatMap(([k, v]) => v.map((d) => ({ ...d, os: k.split('iOS-')[1].replace('-', '.') })));
const dev = list.find((d) => d.name === 'iPhone 15 Pro Max') || list.find((d) => /iPhone 1\d Pro Max/.test(d.name)) || list.find((d) => /iPhone/.test(d.name)); log('phone:', dev.name, 'iOS', dev.os);
sh('xcrun', 'simctl', 'boot', dev.udid); sh('xcrun', 'simctl', 'bootstatus', dev.udid, '-b'); log('started');
sh('sudo', 'safaridriver', '--enable'); const drv = spawn('safaridriver', ['-p', '4444'], { stdio: 'inherit' }); await wait(2500);
const wd = async (m, p, b) => { const r = await fetch('http://127.0.0.1:4444' + p, { method: m, body: b ? JSON.stringify(b) : undefined, headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(60000) }); const j = await r.json(); if (j.value && j.value.error) throw new Error(j.value.error + ': ' + j.value.message); return j.value; };
let S = null; for (let i = 0; i < 4 && !S; i++) try { S = await wd('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari', platformName: 'iOS', 'safari:useSimulator': true, 'safari:deviceUDID': dev.udid } } }); } catch (e) { log('session:', e.message); await wait(6000); }
if (!S) process.exit(1); const s = '/session/' + S.sessionId, js = (c) => wd('POST', s + '/execute/sync', { script: c, args: [] });
await wd('POST', s + '/timeouts', { script: 20000, pageLoad: 120000 });
// what Apple's own tool says of the page and of the graphics process
const procs = () => sh('ps', '-axo', 'pid=,rss=,comm=').split('\n').map((l) => l.trim().match(/^(\d+)\s+(\d+)\s+(.*)$/)).filter((m) => m && /com\.apple\.WebKit\.(WebContent|GPU)/.test(m[3]) && /Simulator|simruntime|RuntimeRoot/i.test(m[3])).map((m) => ({ pid: m[1], rss: Math.round(m[2] / 1024), kind: /GPU/.test(m[3]) ? 'chip' : 'page' }));
const num = (t, k) => { const m = t.match(new RegExp(k + ':\\s*([\\d.]+)\\s*([KMG]?)B', 'i')); return m ? Math.round(+m[1] * ({ K: 1 / 1024, M: 1, G: 1024 }[m[2].toUpperCase()] || 1 / 1048576)) : NaN; };
const take = () => { const o = { page: 0, chip: 0, pagePeak: 0, chipPeak: 0, raw: {} }; for (const p of procs()) { const t = sh('sudo', 'footprint', p.pid), f = num(t, 'phys_footprint'), k = num(t, 'phys_footprint_peak'); if (!(f >= o[p.kind])) continue; o[p.kind] = f; o[p.kind + 'Peak'] = k; o.raw[p.kind] = t; } return o; };
const top = { page: 0, chip: 0, both: 0 }, at = {}; let phase = 'load';
const say = async () => { const o = take(); let q = ''; try { q = await js(`var g=window.__game,I=g&&g.world&&g.world.isle,L=document.getElementById('loadPart'); return (g?g.state:'')+' '+(g&&g.opening&&g.opening.on?'picture '+g.opening.i:'')+' land '+(I?[...I.cells.values()].filter(function(c){return c.on}).length:'-')+' | '+(localStorage.getItem('reaper-load')||'')+(window.__warm?' READY':'')+' | sounds '+(g&&g.audio&&g.audio.buf?Math.round(Object.values(g.audio.buf).flat().reduce(function(n,b){return n+(b.length||0)*(b.numberOfChannels||0)*4},0)/1048576)+' MB, '+(g.audio.ctx&&g.audio.ctx.state):'-')`); } catch (e) { q = 'NO ANSWER ' + e.message.slice(0, 140); }
  const A = at[phase] || (at[phase] = { page: 0, chip: 0, both: 0 }); for (const w of [top, A]) { w.page = Math.max(w.page, o.page); w.chip = Math.max(w.chip, o.chip); w.both = Math.max(w.both, o.page + o.chip); } A.pagePeak = o.pagePeak; A.chipPeak = o.chipPeak;
  log(phase.padEnd(6), `page ${o.page} (peak ${o.pagePeak})  chip ${o.chip} (peak ${o.chipPeak})  both ${o.page + o.chip} | ${q}`); return { ...o, q }; };
const parts = (o, k) => log(`--- ${phase}: what the ${k} is made of\n` + String(o.raw[k] || '').split('\n').filter((l) => /\d+ [KMG]B/.test(l)).slice(0, 26).join('\n'));
const shot = async (n) => { try { fs.writeFileSync(`shots/${what}-${n}.png`, Buffer.from(await wd('GET', s + '/screenshot'), 'base64')); } catch (e) { log('no picture', e.message.slice(0, 80)); } };
try {
  wd('POST', s + '/url', { url }).catch((e) => log('open:', e.message.slice(0, 120))); let o; const end = Date.now() + 420000;
  while (Date.now() < end) { await wait(700); o = await say(); if (/READY/.test(o.q)) break; } if (!/READY/.test(o.q)) throw new Error('never ready');
  phase = 'menu'; for (let i = 0; i < 6; i++) { await wait(900); o = await say(); } parts(o, 'page'); parts(o, 'chip'); await shot('menu');
  const el = await wd('POST', s + '/element', { using: 'css selector', value: '#playBtn' }); phase = 'film'; await wd('POST', `${s}/element/${Object.values(el)[0]}/click`, {}).catch(async (e) => { log('tap:', e.message.slice(0, 160)); await js("document.getElementById('playBtn').click()"); });
  for (let i = 0; i < 45; i++) { await wait(500); o = await say(); if (i === 8) await shot('film'); if (/^play/.test(o.q)) break; } parts(o, 'page'); parts(o, 'chip');
  phase = 'game'; await js("var g=__game; if(g.opening.on) g.opening.finish()"); for (let i = 0; i < 25; i++) { await wait(700); o = await say(); } parts(o, 'page'); parts(o, 'chip'); await shot('game');
} catch (e) { log('STOPPED', e.stack); process.exitCode = 1; }
log('SUMMARY', what, JSON.stringify({ at, top })); await wd('DELETE', s).catch(() => {}); drv.kill(); process.exit(process.exitCode || 0);
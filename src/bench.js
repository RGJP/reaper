// The measuring page: the game's address with ?bench after it. Nothing in the game leads here and nothing it does is kept. It stands
// at three places, plays each as it is played, then draws it over and over with one thing left out at a time and waits for the
// graphics chip each time, so that one screenshot tells where a frame's time goes on that very device.
import * as THREE from 'three';
import { DIRECT } from './look.js';
import { surfA } from './surface.js';
import { detail } from './perf.js';

const PLACES = [['Dustline', -20, 40, 0.5], ['BANDIT CP 1', 0, 20, 2], ['Amberleaf', -40, 40, -0.8]];
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), next = () => new Promise((r) => requestAnimationFrame(r)), mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];

export function bench(g) {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:#0d1114;color:#e8e6df;font:12px/1.45 ui-monospace,monospace;white-space:pre;overflow:auto;padding:12px';
  const button = (text, fn) => { const b = document.createElement('button'); b.textContent = text; b.style.cssText = 'font:600 16px sans-serif;padding:14px 22px;margin:8px;background:#e0a030;color:#111;border:0'; b.addEventListener('click', fn, { once: true }); return b; };
  box.append(button('Measure (about a minute)', async () => { if (g.touch) g.touch.fullscreen(); box.replaceChildren('Starting...'); try { await go(g, box, button); } catch (e) { box.style.display = 'flex'; box.replaceChildren(String(e && e.stack || e)); } }));
  document.body.append(box);
}

async function go(g, box, button) {
  const gl = g.renderer.getContext(), r = g.renderer, px = new Uint8Array(4), p = g.player, W = g.world;
  g.campaign.store = () => {}; g.save.told = true; p.god = true; g.audio.setPaused(true); g.settings.tod = 'day'; g.settings.weather = 'clear'; g.settings.fps = false; g.enter(); await wait(2500);
  for (let i = 0; i < 150 && !window.__warm; i++) { g.input.locked = true; await wait(200); }
  if (g.tutorial.finish) try { g.tutorial.finish(); } catch (e) { /* not running */ }
  g.perf.soft = false; g.perf.res = g.perf.work = 0; g.perf.put(); g.recon.combat = () => false; for (const b of g.bots) b.sees = () => false; g.perf.frame = () => {}; // (nothing given up while it is measured)
  const keep = setInterval(() => { g.input.locked = true; }, 50), info = gl.getExtension('WEBGL_debug_renderer_info'), rows = [];
  // as played: the time between frames, the longest one in twenty, and the game's own work
  const played = async (ms) => { const l = [], w = []; let was = await next(); const end = was + ms; for (;;) { const t = await next(); l.push(t - was); w.push(g.busy || 0); was = t; if (t > end) break; } l.sort((a, b) => a - b); return { fps: 1000 * l.length / l.reduce((a, b) => a + b, 0), slow: l[Math.floor(l.length * 0.95)], js: mid(w) }; };
  // one thing at a time: ms until the chip has the whole picture done
  const frame = g.frame, step = g.step;
  const time = async (n = 16) => { const l = []; for (let i = 0; i < n + 4; i++) { const t = performance.now(); g.draw(1 / 60, false); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i > 3) l.push(performance.now() - t); if (i % 5 === 4) await next(); } return mid(l); };
  const without = async (test) => { const off = []; g.scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && test(o)) { off.push([o, o.layers.mask]); o.layers.mask = 0; } }); const t = await time(); for (const [o, m] of off) o.layers.mask = m; return t; };
  const mats = (o) => [].concat(o.material), plain = new THREE.MeshBasicMaterial({ color: '#808070' });
  const TESTS = [
    ['as played', () => time()],
    ['half as sharp', async () => { const q = r.getPixelRatio(), fit = g.fit; g.fit = () => {}; r.setPixelRatio(q / 2); const t = await time(); r.setPixelRatio(q); g.fit = fit; return t; }],
    ['plain colours', async () => { g.scene.overrideMaterial = plain; const t = await time(); g.scene.overrideMaterial = null; return t; }],
    ['shadows left alone', async () => { const cur = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(g.perf), 'cur').get.call(g.perf); Object.defineProperty(g.perf, 'cur', { value: { ...cur, shadow: 1e9 }, configurable: true }); g.sun.shadow.needsUpdate = false; const t = await time(); delete g.perf.cur; return t; }],
    ['no plants or copies', () => without((o) => o.isInstancedMesh)],
    ['no sky', () => without((o) => o === W.sky)],
    ['nothing see-through', () => without((o) => mats(o).some((m) => m && m.transparent))],
    ['an empty scene', () => without(() => true)],
  ];
  const table = TESTS.map(([n]) => [n]), live = [];
  for (const [name, dx, dz, yaw] of PLACES) {
    const R = W.pois.find((q) => q.name.startsWith(name)); if (!R) continue;
    box.style.display = 'none'; p.pos.set(R.x + dx, W.floorAt(R.x + dx, R.z + dz), R.z + dz); p.vel.set(0, 0, 0); p.yaw = yaw; p.pitch = 0; await wait(2500); p.yaw = yaw; p.pitch = 0;
    const a = await played(4000), hud = [document.getElementById('hud'), document.getElementById('touch')].filter(Boolean); for (const e of hud) e.style.visibility = 'hidden'; const b = await played(2500); for (const e of hud) e.style.visibility = '';
    live.push(`${name.padEnd(12)} ${a.fps.toFixed(0)} fps, slowest 1 in 20: ${a.slow.toFixed(1)} ms, own work ${a.js.toFixed(1)} ms | no buttons: ${b.fps.toFixed(0)} fps`);
    g.frame = () => {}; g.step = () => {}; await next(); await next();
    for (let i = 0; i < TESTS.length; i++) table[i].push(await TESTS[i][1]());
    g.frame = frame; g.step = step;
  }
  clearInterval(keep); g.frame = () => {}; let gap = []; { let was = await next(); for (let i = 0; i < 40; i++) { const t = await next(); gap.push(t - was); was = t; } }
  const el = r.domElement, how = DIRECT ? 'straight to the screen' : 'through a buffer';
  rows.push(`REAPER measured, ${how}`, `${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}`, `picture ${el.width}x${el.height}, page ${innerWidth}x${innerHeight} x${devicePixelRatio.toFixed(2)}, screen asks every ${mid(gap).toFixed(1)} ms`,
    `textures ${surfA.value.isCompressedTexture ? 'native (ASTC)' : 'plain'}, ${r.info.programs.length} shaders, sharpness ${Math.round(detail.res * 100)}%, smoothing x${gl.getParameter(gl.SAMPLES)}`, '', ...live, '', 'ms for one picture'.padEnd(22) + PLACES.map((q) => q[0].padStart(12)).join(''), ...table.map(([n, ...t]) => n.padEnd(22) + t.map((v) => v.toFixed(1).padStart(12)).join('')));
  let was = ''; try { was = sessionStorage.getItem('reaper-bench') || ''; sessionStorage.setItem('reaper-bench', DIRECT ? rows.join('\n') : ''); } catch (e) { /* no matter */ }
  const text = document.createElement('div'); text.id = 'bench'; text.textContent = rows.join('\n'); const side = document.createElement('div'); if (!DIRECT && was) { side.textContent = was; side.style.marginRight = '16px'; }
  box.style.cssText += ';display:flex;align-items:flex-start;flex-wrap:nowrap;font-size:' + (!DIRECT && was ? 7.4 : 9) + 'px'; box.replaceChildren(side, text); if (DIRECT) text.append('\n', button('Now the old way, to compare', () => { location.search = '?bench&buffer'; }));
}

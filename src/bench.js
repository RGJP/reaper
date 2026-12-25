// The measuring page: the game's address with ?bench after it. Nothing in the game leads here and nothing it does is kept. It stands
// at three places, plays each as it is played, then draws it over and over with one thing left out at a time, so that one
// screenshot tells where a frame's time goes on that very device.
import * as THREE from 'three';
import { BENCH, DIRECT } from './look.js';
import { surfA } from './surface.js';
import { detail } from './perf.js';

const PLACES = [['Dustline', -20, 40, 0.5], ['BANDIT CP 1', 0, 20, 2], ['Amberleaf', -40, 40, -0.8]];
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), next = () => new Promise((r) => requestAnimationFrame(r)), mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const refresh = async (n = 40) => { const l = []; let was = await next(); for (let i = 0; i < n; i++) { const t = await next(); l.push(t - was); was = t; } return mid(l); };

export function bench(g) {
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:#0d1114;color:#e8e6df;font:12px/1.4 ui-monospace,monospace;white-space:pre;overflow:auto;padding:10px';
  const b = document.createElement('button'); b.textContent = 'Measure (about a minute)'; b.style.cssText = 'font:600 16px sans-serif;padding:14px 22px;background:#e0a030;color:#111;border:0';
  b.addEventListener('click', async () => { if (g.touch) g.touch.fullscreen(); box.replaceChildren('Starting...'); try { await go(g, box); } catch (e) { box.style.display = 'flex'; box.replaceChildren(String(e && e.stack || e)); } }, { once: true });
  box.append(b); document.body.append(box);
}

async function go(g, box) {
  const gl = g.renderer.getContext(), r = g.renderer, px = new Uint8Array(4), p = g.player, W = g.world, frame = g.frame, step = g.step;
  // how often the screen asks with nothing at all to draw, right after a touch
  g.frame = () => {}; const idle = await refresh(60); g.frame = frame;
  const probe = new Int32Array(4), buf = gl.createBuffer(), set = (n) => { probe[0] = n; gl.bindBuffer(gl.UNIFORM_BUFFER, buf); gl.bufferData(gl.UNIFORM_BUFFER, probe, gl.DYNAMIC_DRAW); if (BENCH) gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, buf); };
  set(0);
  g.campaign.store = () => {}; g.save.told = true; p.god = true; g.audio.setPaused(true); g.settings.tod = 'day'; g.settings.weather = 'clear'; g.settings.fps = false; g.enter(); await wait(2500);
  for (let i = 0; i < 150 && !window.__warm; i++) { g.input.locked = true; await wait(200); }
  if (g.tutorial.finish) try { g.tutorial.finish(); } catch (e) { /* not running */ }
  g.perf.soft = false; g.perf.res = g.perf.work = 0; g.perf.put(); g.recon.combat = () => false; for (const b of g.bots) b.sees = () => false; g.perf.frame = () => {}; // (nothing given up while it is measured)
  const keep = setInterval(() => { g.input.locked = true; }, 50), info = gl.getExtension('WEBGL_debug_renderer_info'), T = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  // as played: the time between frames, the slowest one in twenty, and the game's own work
  const played = async (ms) => { const l = [], w = []; let was = await next(); const end = was + ms; for (;;) { const t = await next(); l.push(t - was); w.push(g.busy || 0); was = t; if (t > end) break; } l.sort((a, b) => a - b); return { fps: 1000 * l.length / l.reduce((a, b) => a + b, 0), slow: l[Math.floor(l.length * 0.95)], js: mid(w) }; };
  // one thing at a time: pictures drawn one straight after another, as fast as the device can (it is the slowest part of the line that shows), and
  // the graphics chip's own clock, where it tells
  const N = 8, time = async () => {
    const all = [], chip = []; let q = null;
    for (let k = 0; k < 4; k++) {
      if (T && k) { q = gl.createQuery(); gl.beginQuery(T.TIME_ELAPSED_EXT, q); }
      const t = performance.now(); for (let i = 0; i < N; i++) g.draw(1 / 60, false);
      if (q) gl.endQuery(T.TIME_ELAPSED_EXT); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(1, 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (k) all.push((performance.now() - t) / N);
      if (q) { for (let i = 0; i < 30 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await next(); if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && !gl.getParameter(T.GPU_DISJOINT_EXT)) chip.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / N); gl.deleteQuery(q); q = null; }
      await next();
    }
    return [mid(all), chip.length ? mid(chip) : NaN];
  };
  const without = async (test) => { const off = []; g.scene.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && test(o)) { off.push([o, o.layers.mask]); o.layers.mask = 0; } }); const t = await time(); for (const [o, m] of off) o.layers.mask = m; return t; };
  const left = (n) => async () => { set(n); const t = await time(); set(0); return t; }, plain = new THREE.MeshBasicMaterial({ color: '#808070' });
  const TESTS = [
    ['as played', time],
    ['half as sharp', async () => { const q = r.getPixelRatio(), fit = g.fit; g.fit = () => {}; r.setPixelRatio(q / 2); const t = await time(); r.setPixelRatio(q); g.fit = fit; return t; }],
    ['flat pixels', left(1)], ['nothing past corners', left(2)], ['no shadows looked up', left(3)], ['no scans looked up', left(4)],
    ['one plain material', async () => { g.scene.overrideMaterial = plain; const t = await time(); g.scene.overrideMaterial = null; return t; }],
    ['shadow maps kept', async () => { const cur = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(g.perf), 'cur').get.call(g.perf); Object.defineProperty(g.perf, 'cur', { value: { ...cur, shadow: 1e9 }, configurable: true }); g.sun.shadow.needsUpdate = false; const t = await time(); delete g.perf.cur; return t; }],
    ['no glow pass', async () => { const f = g.post.pass; g.post.pass = () => {}; const t = await time(); g.post.pass = f; return t; }],
    ['no plants or copies', () => without((o) => o.isInstancedMesh)],
    ['no people', () => without((o) => o.isSkinnedMesh)],
    ['buttons and map still', async () => { const h = g.hud.update; g.hud.update = () => {}; const t = await time(); g.hud.update = h; return t; }],
    ['an empty scene', () => without(() => true)],
  ];
  const table = TESTS.map(([n]) => [n]), live = [];
  for (const [name, dx, dz, yaw] of PLACES) {
    const R = W.pois.find((q) => q.name.startsWith(name)); if (!R) continue;
    box.style.display = 'none'; p.pos.set(R.x + dx, W.floorAt(R.x + dx, R.z + dz), R.z + dz); p.vel.set(0, 0, 0); p.yaw = yaw; p.pitch = 0; await wait(2500); p.yaw = yaw; p.pitch = 0;
    const a = await played(4000);
    live.push(`${name.padEnd(12)} ${a.fps.toFixed(0)} fps, slowest 1 in 20: ${a.slow.toFixed(1)} ms, own work ${a.js.toFixed(1)} ms`);
    g.frame = () => {}; g.step = () => {}; await next(); await next();
    for (let i = 0; i < TESTS.length; i++) table[i].push(await TESTS[i][1]());
    g.frame = frame; g.step = step;
  }
  clearInterval(keep); g.frame = () => {}; const end = await refresh(), el = r.domElement, cell = ([a, c]) => `${a.toFixed(1)}${c >= 0 ? ' /' + c.toFixed(1).padStart(5) : ''}`.padStart(14);
  const rows = [`REAPER measured 2${DIRECT ? ', straight to the screen' : ''}`, `${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}`, `picture ${el.width}x${el.height} (${Math.round(detail.res * 100)}%), page x${devicePixelRatio.toFixed(2)}, screen asks every ${idle.toFixed(1)} ms idle, ${end.toFixed(1)} ms at the end`,
    `textures ${surfA.value.isCompressedTexture ? 'native (ASTC)' : 'plain'}, ${r.info.programs.length} shaders, chip's own clock: ${T ? 'yes' : 'no'}`, '', ...live, '', (T ? 'ms a picture / chip' : 'ms a picture').padEnd(22) + PLACES.map((q) => q[0].padStart(14)).join(''), ...table.map(([n, ...t]) => n.padEnd(22) + t.map(cell).join(''))];
  const text = document.createElement('div'); text.id = 'bench'; text.textContent = rows.join('\n');
  box.style.cssText += ';display:flex;align-items:flex-start;font-size:9.5px'; box.replaceChildren(text);
}

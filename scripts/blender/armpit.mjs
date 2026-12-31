// Step 5e: the hollow under the arm. node scripts/blender/armpit.mjs op.bin [more.bin ...]  (after pack.py; all.sh does it; done twice it does nothing)
// The shirt was sculpted with the arms nearly down, and sleeve and side run together some 19 cm below the shoulder, twice as low as a real armpit: with
// the arm raised that spot was left behind and the cloth between stood out like the web of a bat's wing. So it hangs on a bone of its own on each side
// (apL, apR in src/body.js), which draws it up into the hollow as the arm goes up (character.js pits). Here: how much of the cloth goes with that bone.
import fs from 'node:fs'; import { gunzipSync, gzipSync } from 'node:zlib';
const AP = { L: 19, R: 20 }, OUT = 17 * Math.PI / 180, SH = [0.191, 1.508], TORSO = 1, ARM = { L: [3, 4], R: [6, 7] }, ss = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
// t: down along the arm from the shoulder; u: out from the middle of the arm (his side is at -0.06 and further in, the further down)
const SHAPE = { top: [0.02, 0.13], low: [0.18, 0.35], out: [-0.045, 0.03], in: [-0.125, -0.07], most: 0.94, soft: 5 };
for (const file of process.argv.slice(2)) {
  const raw = gunzipSync(fs.readFileSync(file)), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), L = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, L)));
  let o = 4 + L; const take = (T, n) => { const a = new T(buf, o, n); o += a.byteLength; return a; }; take(Float32Array, h.lv * 3); const q = take(Uint16Array, h.nv * 4); take(Uint16Array, h.nv * 2); take(Int8Array, h.nv * 4); const si = take(Uint8Array, h.nv * 4), sw = take(Uint8Array, h.nv * 4), ix = take(Uint16Array, h.ni);
  if (si.some((b, i) => b >= AP.L && sw[i])) { console.log(file, 'has them already'); continue; }
  // corners at the same spot are one point; the shirt is the piece the shoulders hang most on
  const at = new Map(), id = new Int32Array(h.nv), P = [], W = []; for (let i = 0; i < h.nv; i++) { const k = [q[i * 4] >> 2, q[i * 4 + 1] >> 2, q[i * 4 + 2] >> 2].join(); let u = at.get(k); if (u === undefined) { at.set(k, (u = P.length)); P.push([0, 1, 2].map((j) => h.lo[j] + q[i * 4 + j] * h.size / 65535)); } id[i] = u; }
  const up = P.map((_, i) => i), find = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, near = P.map(() => new Set()); for (let t = 0; t < h.ni; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => id[ix[t + k]]); up[find(a)] = find(b); up[find(b)] = find(c); near[a].add(b).add(c); near[b].add(a).add(c); near[c].add(a).add(b); }
  const hung = new Map(); for (let i = 0; i < h.nv; i++) for (let j = 0; j < 4; j++) if (si[i * 4 + j] === 6 && sw[i * 4 + j]) hung.set(find(id[i]), (hung.get(find(id[i])) || 0) + 1); const shirt = [...hung].sort((a, b) => b[1] - a[1])[0][0];
  const S = SHAPE; let w = P.map(([x, y], i) => { if (find(i) !== shirt) return 0; const X = Math.abs(x) - SH[0], Y = y - SH[1], t = X * Math.sin(OUT) - Y * Math.cos(OUT), u = X * Math.cos(OUT) + Y * Math.sin(OUT); return S.most * ss(...S.top, t) * (1 - ss(...S.low, t)) * ss(...S.in, u) * (1 - ss(...S.out, u)); });
  for (let k = 0; k < S.soft; k++) w = w.map((v, i) => { if (find(i) !== shirt || !near[i].size) return v; let s = 0; for (const n of near[i]) s += w[n]; return v * 0.5 + s / near[i].size * 0.5; });
  let n = 0; for (let i = 0; i < h.nv; i++) { const k = w[id[i]]; if (k < 0.01) continue; const e = [0, 1, 2, 3].map((j) => [si[i * 4 + j], sw[i * 4 + j] / 255 * (1 - k)]).filter((a) => a[1] > 0); e.push([P[id[i]][0] > 0 ? AP.R : AP.L, k]); e.sort((a, b) => b[1] - a[1]); e.length = Math.min(4, e.length); const sum = e.reduce((s, a) => s + a[1], 0); const r = e.map((a) => Math.round(a[1] / sum * 255)); r[0] += 255 - r.reduce((s, a) => s + a, 0); for (let j = 0; j < 4; j++) { si[i * 4 + j] = e[j] ? e[j][0] : 0; sw[i * 4 + j] = e[j] ? r[j] : 0; } n++; }
  fs.writeFileSync(file, gzipSync(new Uint8Array(buf), { level: 9 })); console.log(file, n, 'corners of the shirt go with the armpits');
}

// Step 5b: thins every part to what can be seen from a few metres. node scripts/blender/thin.mjs OUT_FOLDER/light [strength]
import fs from 'node:fs'; import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier'; await S.ready;
const dir = process.argv[2], K = +(process.argv[3] || 1), L = JSON.parse(fs.readFileSync(dir + '/parts.json')); let sum = 0;
const ERR = { head: 0.35, Sphere: 0.4, gloves_0: 0.6, shirt: 1.1, pants: 1.1, gaiter: 1.0, body: 1.0, boots_2: 0.6, bungee: 0.7, helmet: 0.7, dark: 0.55, clear: 0.6, fur: 0.9, ears: 0.5, nose: 0.3, eye: 0.35, tongue: 0.6, teethUp: 0.35, teethLow: 0.35, claws: 0.4, molle: 0.6, buckle: 0.5, ring: 0.35, handle: 0.5, strobe: 0.4, lens: 0.3 }; // millimetres it may stray
if (process.env.WOLF) Object.assign(ERR, { fur: 0.6, ears: 0.35, nose: 0.2, lids: 0.18, eye: 0.25 }); // (he is looked in the face)
const rd = (f, T) => { const b = fs.readFileSync(f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
L.forEach((p, i) => { const v = rd(`${dir}/${i}.v`, Float32Array), f = rd(`${dir}/${i}.f`, Uint32Array); const [r] = S.simplify(f, v, 3, 0, (ERR[p.name.split('.')[0]] ?? 0.8) * K / 1000, ['ErrorAbsolute', 'Prune']); const m = new Map(), q = [], g = new Int32Array(r.length); r.forEach((a, k) => { let b = m.get(a); if (b === undefined) { m.set(a, (b = m.size)); q.push(v[a * 3], v[a * 3 + 1], v[a * 3 + 2]); } g[k] = b; });
  fs.writeFileSync(`${dir}/${i}.lv`, Buffer.from(new Float32Array(q).buffer)); fs.writeFileSync(`${dir}/${i}.lf`, Buffer.from(g.buffer)); p.low = r.length / 3; sum += p.low; });
fs.writeFileSync(dir + '/parts.json', JSON.stringify(L)); console.log('thinned to', sum, L.map((p) => p.name + ' ' + p.low).join(', '));

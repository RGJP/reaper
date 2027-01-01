// BANDIT CP 1 and 2: two small posts of the friendly forces, on lands of their own far from any of Corvane's sites. Veyra, the
// nearest country, has put two platoons ashore to take its island back (story.js); these are where they live meanwhile. A ring of
// earth-filled baskets with a gate, two towers, an operations room, sleeping tents, a mess hall, latrines, a mortar pit, a few
// vehicles that may be borrowed, and a fire to rest at. Who mans them, and what happens round them: bandit.js.
// Laid out once with the gate to the south (+z), metres from the middle, and turned by quarters to where the track comes in.
import * as THREE from 'three';
import * as K from './portparts.js';
import * as P from './props.js';

const { COL } = P, N = Math.PI, H = 26, GATE = 4;
const GREEN = '#2f7a4a', C = { basket: '#8f8058', basket2: '#847650', mesh: '#5f5a48', gravel: '#8a8678', earth: '#6e6248', ply: '#a3865c', net: '#59633f', net2: '#6c7049', white: '#dfe0d8' };
P.made({ canvas: [C.basket, C.basket2, C.net, C.net2, GREEN], gravel: [C.gravel], soil: [C.earth], planks: [C.ply] });
const look = (dx, dz) => Math.atan2(-dx, -dz);

// the board at the gate, and the plates over the doors
const signs = new Map();
export function sign(lines, w, h, bg = '#24583a') {
  const key = lines.join('|'); let m = signs.get(key);
  if (!m) {
    const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w); const x = c.getContext('2d');
    x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); x.strokeStyle = '#e8eade'; x.lineWidth = 8; x.strokeRect(12, 12, c.width - 24, c.height - 24); x.fillStyle = '#f0f1e8'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const row = (c.height - 48) / lines.length; let top = 120; lines.forEach((t, i) => { let s = Math.min(row * 0.8, top); /* (no line larger than the one above it) */ x.font = `bold ${s}px Arial, sans-serif`; while (x.measureText(t).width > 440 && s > 10) x.font = `bold ${(s -= 2)}px Arial, sans-serif`; top = s; x.fillText(t, 256, 24 + row * (i + 0.5)); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; signs.set(key, (m = new THREE.MeshLambertMaterial({ map: t })));
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); mesh.userData.loose = true; return mesh; // (loose: it goes with what it is on, wreckage.js)
}

export function buildOutpost(W, p) {
  const y0 = W.heightAt(p.x, p.z), gate = [...W.gatesOf(p)][0], q = [1, 3, 0, 2][gate], cos = [1, 0, -1, 0][q], sin = [0, 1, 0, -1][q], M = W.mats, f0 = { x: p.x, z: p.z, y: y0, rot: 0 };
  const at = (x, z) => [x * cos + z * sin, -x * sin + z * cos], turn = q * N / 2, wide = (w, d) => (q & 1 ? [d, w] : [w, d]);
  let s = Math.abs(Math.round(p.ox * 31 + p.oz * 17)) + 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const box = (c, lx, ly, lz, w, h, d, solid = true) => { const [x, z] = at(lx, lz), [a, b] = wide(w, d); W.fbox(f0, x, ly, z, a, h, b, P.paint(c), solid); };
  const solid = (lx, lz, w, h, d, ly = 0) => { const [x, z] = at(lx, lz), [a, b] = wide(w, d), c = { type: 'box', kind: 'static', minX: p.x + x - a / 2, maxX: p.x + x + a / 2, minY: y0 + ly - 0.3, maxY: y0 + ly + h, minZ: p.z + z - b / 2, maxZ: p.z + z + b / 2 }; W.physics.add(c); return c; };
  const round = (lx, lz, r, h) => { const [x, z] = at(lx, lz); W.physics.add({ type: 'cyl', kind: 'static', x: p.x + x, z: p.z + z, r, minY: y0 - 0.4, maxY: y0 + h }); };
  const put = (g, lx, lz, yaw = 0, ly = 0) => {
    if (W.isle) { W.tag(() => W.noted(g)); return; }
    const [x, z] = at(lx, lz); g.position.set(p.x + x, y0 + ly, p.z + z); g.rotation.y = yaw + turn; g.updateMatrixWorld(true);
    const parts = g.userData.vehicle ? P.twoParts(g) : [g]; W._dust = g.userData.vehicle ? y0 + ly : null;
    W.tag(() => parts.forEach((o, i) => { W._fine = i === 1; o.updateWorldMatrix(true, true); o.traverse((m) => { if (m.isMesh) W.part(m.geometry.clone().applyMatrix4(m.matrixWorld), m.material); }); })); W._dust = null; W._fine = false;
  };
  const mesh = (geo, lx, ly, lz, c, ry = 0) => { const [x, z] = at(lx, lz); W.fmesh(f0, geo, x, ly, z, P.paint(c), 0, ry + turn, 0); };
  const plate = (lines, w, h, lx, ly, lz, yaw) => { const m = sign(lines, w, h), [x, z] = at(lx, lz); m.position.set(p.x + x, y0 + ly, p.z + z); m.rotation.y = yaw + turn; W.scene.add(m); W.cull(m, p.x + x, p.z + z, w); };
  const bags = (lx, lz, len, across = false, rows = 4, ly = 0) => { put(P.sandbags(len, rows), lx, lz, across ? N / 2 : 0, ly); solid(lx, lz, across ? 0.5 : len, rows * 0.23 + 0.08, across ? len : 0.5, ly).surf = 'cloth'; };
  const lamp = (lx, lz, yaw, h) => { put(P.floodlight(h), lx, lz, yaw); round(lx, lz, 0.25, h); const a = yaw + turn, [x, z] = at(lx, lz); (W.lamps || (W.lamps = [])).push({ x: p.x + x - Math.sin(a) * 0.18, y: y0 + h + 0.12, z: p.z + z - Math.cos(a) * 0.18, yaw: a, poi: p }); };
  const own = () => { W.houses[W.houses.length - 1].poi = p; }, world = (lx, lz) => { const [x, z] = at(lx, lz); return { x: p.x + x, z: p.z + z }; };
  const cp = (p.cp = { posts: [], loop: [], vehicles: [], fire: null, gate: world(0, H + 3), out: at(0, 1), rows: [] });
  const post = (lx, lz, yaw, role, ly = 0, more = {}) => cp.posts.push({ ...world(lx, lz), y: y0 + ly, yaw: yaw + turn, role, ...more });

  // the same for somebody inside a building or a tent: (x, z) and the way he faces in the room's own frame, floor and all
  const spot = (f, x, z, dx, dz) => { const a = W.wpos(f, x, 0.2, z), b = W.wpos(f, x + dx, 0.2, z + dz); return { x: a.x, y: a.y, z: a.z, yaw: Math.atan2(a.x - b.x, a.z - b.z) }; };
  const chore = (job, at, more = {}) => cp.posts.push({ ...at, role: job, job, ...more });

  // ---- the ground inside: gravel in the middle and where vehicles stand, trodden earth round the tents ----
  box(C.gravel, 0, -0.28, 7, 8.5, 0.31, 40, false); box(C.gravel, -14, -0.28, 8.5, 18, 0.305, 17, false); box(C.earth, 14, -0.28, -11.5, 16, 0.3, 17, false); box(C.earth, -14, -0.28, -11.5, 18, 0.3, 21, false); box(C.gravel, 0, -0.28, -18.5, 13, 0.32, 12, false); box(C.gravel, 14.5, -0.28, 10, 17, 0.3, 24, false);

  // ---- the wall: earth-filled baskets, sandbagged firing steps on top, wire outside ----
  W.tag(() => {
    for (let side = 0; side < 4; side++) {
      const run = (a, b) => {
        const len = b - a, n = Math.round(len / 1.5), w = len / n, bx = (c, t, ly, along, h, thick) => { const v = [[t, H], [t, -H], [H, t], [-H, t]][side]; side < 2 ? box(c, v[0], ly, v[1], along, h, thick, false) : box(c, v[0], ly, v[1], thick, h, along, false); };
        for (let i = 0; i < n; i++) { const t = a + (i + 0.5) * w, k = rnd(); bx(k < 0.5 ? C.basket : C.basket2, t, -0.4, w - 0.05, 2.45 + k * 0.1, 1.15); bx(C.mesh, t - w / 2, -0.2, 0.06, 2.3, 1.2); for (const y of [0.55, 1.2, 1.85]) bx(C.mesh, t, y, w, 0.04, 1.18); if (k > 0.45) bx('#7d704c', t, 2.03, w * 0.6, 0.18, 0.7); }
        const m = (a + b) / 2, v = [[m, H], [m, -H], [H, m], [-H, m]][side]; side < 2 ? solid(v[0], v[1], len, 2.1, 1.15) : solid(v[0], v[1], 1.15, 2.1, len);
      };
      if (side) run(-H + (side > 1 ? 0.6 : -0.6), H - (side > 1 ? 0.6 : -0.6)); else { run(-H - 0.6, -GATE); run(GATE, H + 0.6); }
    }
  });
  for (const [x, z, a] of [[-14, -H, 0], [10, -H, 0], [H, 6, 1], [-H, 8, 1], [-H, -14, 1], [12, H, 0]]) put(P.sandbags(3, 2), x, z, a ? N / 2 : 0, 2.1);
  { // two rows of steel pickets and wire, three metres out
    const O = H + 3.4, picket = (x, z) => box(COL.greyDark, x, -0.3, z, 0.05, 1.4, 0.05, false), wire = (x0, z0, x1, z1) => { for (const y of [0.3, 0.65, 1.0]) { const len = Math.hypot(x1 - x0, z1 - z0); box(COL.steel, (x0 + x1) / 2, y, (z0 + z1) / 2, Math.abs(x1 - x0) > 0.1 ? len : 0.018, 0.018, Math.abs(z1 - z0) > 0.1 ? len : 0.018, false); } };
    W._fine = true; for (const [a, b, c, d] of [[-O, O, -7, O], [7, O, O, O], [-O, -O, O, -O], [-O, -O, -O, O], [O, -O, O, O]]) { const n = Math.round(Math.hypot(c - a, d - b) / 4); for (let i = 0; i <= n; i++) picket(a + (c - a) * i / n, b + (d - b) * i / n); wire(a, b, c, d); } W._fine = false;
  }

  // ---- the gate: a pole across half of it, raised; blocks to weave through; the board that says whose it is ----
  for (const e of [-1, 1]) { box(C.basket2, e * (GATE + 0.6), -0.4, H, 1.24, 3.1, 1.5); put(P.sandbags(1.4, 2), e * (GATE + 0.6), H, 0, 2.7); }
  { const g = new THREE.Group(); P.box(g, COL.greyDark, 0.3, 1.1, 0.3, 0, 0.55, 0); for (let i = 0; i < 7; i++) P.box(g, i % 2 ? COL.white : GREEN, 0.09, 0.8, 0.09, 0, 1.4 + i * 0.8, 0); P.box(g, COL.greyDark, 0.35, 0.5, 0.25, 0, 0.75, -0.3); put(g, GATE - 0.3, H + 1.3); round(GATE - 0.3, H + 1.3, 0.2, 1.2); }
  for (const [x, z] of [[-2.6, H + 7], [2.6, H + 12]]) { put(P.barrier(), x, z); solid(x, z, 2.4, 0.95, 0.6); }
  { for (const e of [-1, 1]) box(COL.wood, 7.4 + e * 1.5, -0.4, H + 1.1, 0.12, 3.3, 0.12); box(COL.wood, 7.4, 1.3, H + 1.2, 3.2, 1.5, 0.08, false); plate([`CAMP ${p.camp}`, 'V.S.F.'], 3.1, 1.4, 7.4, 2.05, H + 1.27, 0); }
  for (const e of [-1, 1]) { bags(e * 5.2, H - 2.4, 2.6); bags(e * 6.6, H - 1.5, 1.9, true); }

  // ---- two towers, at opposite corners ----
  for (const [x, z] of [[-20.3, -20.3], [20.3, 20.3]]) { const o = world(x, z); W.tower(o.x, o.z, { metal: true, H: 5.4 }); post(x, z, look(x, z), 'tower', 5.72); const [u, v] = at(x, z); for (const d of [-1, 1]) { W.fbox(f0, u + d * 2.485, 5.86, v, 0.05, 0.6, 1.0, P.paint('#3c6847'), false); W.fbox(f0, u + d * 2.487, 6.1, v, 0.075, 0.11, 1.03, P.paint(C.white), false); W.fbox(f0, u + d * 2.486, 5.845, v - 0.18, 0.066, 0.63, 0.11, P.paint(C.white), false); }; }

  // ---- the operations room: a plywood hut banked with sandbags, aerials on its roof ----
  {
    const o = world(-13, -12), f = W.house(o.x, o.z, (1 + q) % 4, 11, 8, { wall: P.paint('#8d7d5a'), roof: P.paint('#5f6250'), flat: true, base: true, H: 3.0, door: 1.6, use: 'cpops', chest: false, lit: 1 }); own(); const top = f.y - y0 + 3.75;
    box(GREEN, -13, top, -12, 3.0, 0.03, 3.0, false); box(C.white, -13, top + 0.02, -12, 0.5, 0.03, 3.0, false); // (a panel for whoever looks from above)
    for (const [x, z, len, a] of [[-17.6, -12, 11, 1], [-13, -18, 8, 0], [-13, -6, 8, 0], [-8.6, -15.6, 3.4, 1], [-8.6, -8.4, 3.4, 1]]) bags(x, z, len, !!a, 6);
    put(P.mast(9), -15, -15, 0.3, top); put(P.dish(), -11.4, -14.6, 2.6, top); plate(['OPS'], 0.9, 0.36, -8.66, 2.95, -12, N / 2);
    post(-12, -14.4, look(0, 1), 'ops', 0.2); post(-14.6, -10.2, look(1, -0.4), 'ops', 0.2);
  }
  put(P.mast(15), -20.6, -13.6, 0.4); round(-20.6, -13.6, 0.7, 14); put(P.generator(), -20.8, -9.6, N / 2); solid(-20.8, -9.6, 1.2, 1.3, 2.2); bags(-19.3, -9.6, 3, true, 4);

  // ---- where they sleep: two tents, bunks and lockers inside ----
  for (const [z, use] of [[-15.6, 'cptent'], [-7.4, 'cpstore']]) { const o = world(14, z), f = W.armyTent(o.x, o.z, (1 + q) % 4, 5.6, 10, '#59633f', use); own();
    if (use === 'cptent') chore('sleep', { ...spot(f, 2.2, 0.06, 0, 1), y: W.wpos(f, 0, 0.2, 0).y }, { off: spot(f, 1.1, 0.5, -1, 0) }); // one asleep in a lower bunk, till somebody shoots
    if (use === 'cpstore') { // one goes round the lockers with a clipboard: up to each, back into the aisle, on to the next
      const way = []; for (const [s, z1] of [[-1, -1.46], [-1, 2.12], [1, 2.12], [1, -1.46]]) way.push(spot(f, s * 0.95, z1, s, 0), { ...spot(f, s * 1.58, z1, s, -0.12), work: true }, spot(f, s * 0.95, z1, s, 0)); chore('count', way[1], { way }); }
    bags(14, z + 3.5, 8, false, 3); }
  { const g = new THREE.Group(); for (const e of [-2.4, 2.4]) P.box(g, COL.wood, 0.08, 2.0, 0.08, e, 1.0, 0); P.cyl(g, '#cfc9b0', 0.012, 0.012, 4.8, 0, 1.92, 0, 0, 0, N / 2, 5); for (const [x, c, w, h] of [[-1.8, '#5d6446', 0.5, 0.7], [-1.1, '#c9c5b6', 0.4, 0.55], [-0.4, '#5d6446', 0.34, 0.85], [0.6, '#6b7358', 0.55, 0.65], [1.6, '#c9c5b6', 0.5, 0.9]]) P.box(g, c, w, h, 0.02, x, 1.9 - h / 2, 0); put(g, 21, -11.5, N / 2); } // the washing

  // ---- the mess hall, a table outside it, the wash-stand ----
  { const o = world(14.5, 7), f = W.house(o.x, o.z, (3 + q) % 4, 11, 8, { wall: P.paint('#8d7d5a'), roof: P.paint('#5f6250'), flat: true, base: true, H: 3.0, door: 1.8, use: 'cpmess', chest: false, lit: 1 }); own(); const top = f.y - y0 + 3.75; { const g = new THREE.Group(); P.cyl(g, COL.greyDark, 0.14, 0.14, 1.2, 0, 0.6, 0, 0, 0, 0, 12); P.cyl(g, COL.greyDark, 0.24, 0.05, 0.16, 0, 1.28, 0, 0, 0, 0, 12); put(g, 16.6, 4.2, 0, top); } plate(['CHOW HALL'], 1.6, 0.42, 10.1, 2.95, 7, -N / 2);
    for (const s of [-1, 1]) chore('eat', spot(f, 0.6 + s * 0.74, -0.6, -s, 0), { off: spot(f, 0.6 + s * 1.42, -0.6, -s, 0) }); } // two at their dinner
  put(P.campTable(), 7.0, 4.2, 0.2); solid(7.0, 4.2, 1.9, 0.85, 1.8); put(P.campTable(), 7.0, 9.8, -0.15); solid(7.0, 9.8, 1.9, 0.85, 1.8);

  // ---- latrines ----
  for (let i = 0; i < 3; i++) {
    const z = -3.6 + i * 1.5, g = new THREE.Group(), c = ['#3f6f86', '#4a7a5c', '#3f6f86'][i]; P.box(g, '#3a3d3e', 1.16, 0.12, 1.2, 0, 0.06, 0); P.box(g, c, 1.08, 2.1, 1.12, 0, 1.17, 0); P.box(g, C.white, 1.18, 0.1, 1.22, 0, 2.27, 0); P.box(g, C.white, 0.9, 0.12, 0.95, 0, 2.37, 0); P.box(g, '#d5d8d2', 0.78, 1.9, 0.03, 0, 1.12, 0.575); P.box(g, c, 0.66, 1.76, 0.03, 0, 1.12, 0.585);
    for (let k = 0; k < 4; k++) P.box(g, '#2b3d46', 0.4, 0.025, 0.02, 0, 1.8 + k * 0.06, 0.6); P.box(g, COL.steel, 0.05, 0.14, 0.05, 0.27, 1.1, 0.61); P.cyl(g, '#2f3233', 0.05, 0.05, 2.5, 0.42, 1.25, -0.6, 0, 0, 0, 8); put(g, -23.4, z, N / 2); solid(-23.4, z, 1.2, 2.4, 1.16);
  }
  { const g = new THREE.Group(); P.box(g, '#6d7268', 0.9, 0.9, 0.5, 0, 0.45, 0); P.box(g, '#6d7268', 0.36, 0.26, 0.09, 0, 1.0, -0.2); P.cyl(g, '#c9cdc4', 0.16, 0.12, 0.12, 0, 0.92, 0.02, 0, 0, 0, 14); P.cyl(g, '#5d86a0', 0.2, 0.2, 0.5, 0, 1.3, -0.2, 0, 0, 0, 14); P.box(g, COL.steel, 0.05, 0.05, 0.22, 0, 1.06, -0.05); put(g, -23.3, 1.6, N / 2); solid(-23.3, 1.6, 0.55, 1, 0.9); }

  // ---- the mortar pit: three tubes in a ring of sandbags, rounds stacked ready. They fire the player's air support ----
  {
    const z = -19.4; for (const [x, dz, l, a] of [[0, -3.6, 9, 0], [-4.6, -0.6, 6.4, 1], [4.6, -0.6, 6.4, 1], [-3, 2.8, 3, 0], [3, 2.8, 3, 0]]) bags(x, z + dz, l, !!a, 4);
    for (const x of [-2.6, 0, 2.6]) { const g = new THREE.Group(); P.cyl(g, '#2c2f2d', 0.36, 0.4, 0.08, 0, 0.05, 0.25, 0, 0, 0, 18); P.cyl(g, '#33382f', 0.075, 0.085, 1.5, 0, 0.72, -0.05, -0.42, 0, 0, 14); P.cyl(g, '#1d1f1e', 0.088, 0.088, 0.1, 0, 1.36, -0.335, -0.42, 0, 0, 14); for (const e of [-1, 1]) P.cyl(g, '#3a3f36', 0.02, 0.02, 1.15, e * 0.24, 0.5, -0.5, 0.35, 0, e * 0.42, 6); P.box(g, '#2c2f2d', 0.12, 0.09, 0.14, 0.13, 0.95, -0.12); put(g, x, z - 0.6); round(x, z - 0.6, 0.3, 1.1); }
    for (const [x, dz] of [[-3.6, 1.5], [3.5, 1.4], [1.4, 1.7]]) { const g = new THREE.Group(); P.box(g, COL.olive, 1.0, 0.36, 0.5, 0, 0.2, 0); P.box(g, COL.olive, 1.0, 0.34, 0.5, 0.04, 0.56, 0.02); for (let i = 0; i < 4; i++) { P.cyl(g, '#56603f', 0.05, 0.05, 0.3, -0.33 + i * 0.2, 0.87, 0, 0, 0, 0, 10); P.cyl(g, '#c7a93a', 0.012, 0.05, 0.12, -0.33 + i * 0.2, 1.07, 0, 0, 0, 0, 10); } put(g, x, z + dz, rnd() * 0.3); solid(x, z + dz, 1.1, 0.8, 0.6); }
    post(-1.3, z + 0.9, look(0, -1), 'mortar'); post(1.5, z - 1.4, look(-1, 0.3), 'mortar');
  }

  // ---- the vehicles, under a net; tools and spare wheels beside them ----
  for (const [lx, lz, yaw, kind] of [[-18.6, 6.2, 0, 'car'], [-14, 6.2, 0, 'car'], [-9.2, 13.6, -N / 2, 'car']]) cp.vehicles.push({ ...world(lx, lz), yaw: yaw + N + turn, kind });
  {
    const X = [-21.4, -11.4], Z = [2.4, 10.2]; for (const x of [...X, -16.4]) for (const z of Z) { const o = world(x, z); W.fbox({ ...f0, x: o.x, z: o.z }, 0, -0.3, 0, 0.1, 3.6, 0.1, P.paint(COL.greyDark)); }
    const net = new THREE.PlaneGeometry(X[1] - X[0] + 1.6, Z[1] - Z[0] + 1.6, 10, 8).rotateX(-N / 2), a = net.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), u = Math.abs(((x + 5.8) / 5) % 1 - 0.16), edge = Math.max(Math.abs(x) / 5.8, Math.abs(z) / 4.7); a.setY(i, 3.35 - 0.22 * Math.sin(u * N) - 0.6 * Math.max(0, edge - 0.82) / 0.18 + 0.08 * Math.sin(x * 3 + z * 2)); } net.computeVertexNormals(); const back = net.clone(); back.index.array.reverse(); back.computeVertexNormals(); back.translate(0, -0.03, 0);
    mesh(net, -16.4, 0, 6.3, C.net); mesh(back, -16.4, 0, 6.3, C.net2);
    { const g = new THREE.Group(); for (let i = 0; i < 4; i++) g.add(new THREE.Mesh(K.tyre(0.48, 0.28).translate(0, 0.15 + i * 0.29, 0), P.paint('#1f2123'))); put(g, -23.4, 11.8); round(-23.4, 11.8, 0.5, 1.2); } put(P.barrels(4, COL.olive), -21, 13.4); solid(-21, 13.4, 1.3, 0.9, 1.3); put(K.bench(), -23.8, 6, N / 2); solid(-23.8, 6, 1.0, 0.95, 2.2);
    post(-16.3, 11.8, look(0, -1), 'yard');
  }

  // ---- the aid tent, stores, water ----
  { const o = world(-14.5, 20.6), f = W.armyTent(o.x, o.z, (1 + q) % 4, 4.6, 6.4, '#6b7050', 'cpaid'); own();
    chore('lie', { ...spot(f, 1.7, 0.6, 0, -1) }, { still: true }); const m = spot(f, 1.06, 0.36, 1, 0); chore('tend', m, { still: true }); W.interiors.clear(m.x, m.z, 0.5); // a man on the stretcher, and the one who sees to him
    box(C.white, -11.24, 2.25, 20.6, 0.04, 0.5, 0.5, false); box('#b8322a', -11.2, 2.44, 20.6, 0.04, 0.12, 0.36, false); box('#b8322a', -11.2, 2.32, 20.6, 0.04, 0.36, 0.12, false); }
  put(P.container('#5d6446'), 12.6, 21.8); solid(12.6, 21.8, 2.44, 2.6, 6.06); put(P.ammoPile(), 13.6, 17.4, 0.2); (W.trims ||= []).push([solid(13.6, 17.4, 2.6, 1.3, 2.4), 2.2, 2.2]); { const o = world(10.2, 17.2); W.crate(o.x, o.z, 1.1, 2); const c = world(7.0, 20.4); W.crate(c.x, c.z, 1.0, 1); }
  { const g = new THREE.Group(); P.box(g, COL.wood, 2.3, 0.14, 1.7, 0, 0.07, 0); P.cyl(g, '#6d7a55', 0.72, 0.72, 2.1, 0, 0.88, 0, 0, 0, N / 2, 22); for (const x of [-0.7, 0.7]) P.cyl(g, COL.greyDark, 0.735, 0.735, 0.06, x, 0.88, 0, 0, 0, N / 2, 22); P.cyl(g, COL.steel, 0.03, 0.03, 0.3, 1.12, 0.36, 0, 0, 0, N / 2, 8); put(g, 21.6, 1.2, N / 2); solid(21.6, 1.2, 1.7, 1.6, 2.4); }

  // ---- in the middle: the fire they sit round, their flag, the way to everything ----
  { const o = world(0, -3); W.tag(() => W.campfire(o.x, o.z)); cp.fire = o; cp.seats = W.seats.slice(-3); }
  { const g = new THREE.Group(); P.cyl(g, '#8d8d86', 0.05, 0.07, 9, 0, 4.5, 0, 0, 0, 0, 10); P.cyl(g, '#8d8d86', 0.4, 0.5, 0.2, 0, 0.1, 0, 0, 0, 0, 16); K.add(g, new THREE.SphereGeometry(0.1, 10, 8), '#c9b96a', 0, 9.05, 0); P.box(g, GREEN, 1.9, 1.2, 0.03, 1.02, 8.2, 0); P.box(g, C.white, 1.93, 0.22, 0.045, 1.02, 8.2, 0); P.box(g, C.white, 0.22, 1.23, 0.06, 0.62, 8.2, 0); put(g, -5.6, 1.4, N / 2 - turn + 0.3); round(-5.6, 1.4, 0.12, 8); }
  { const g = new THREE.Group(); P.cyl(g, COL.wood, 0.05, 0.05, 2.5, 0, 1.25, 0, 0, 0, 0, 8); for (const [y, r, c] of [[2.3, 0.5, GREEN], [2.0, -0.7, '#7a6a4c'], [1.7, 1.9, '#7a6a4c'], [1.4, 2.7, '#7a6a4c']]) { const b = P.box(g, c, 0.85, 0.2, 0.03, 0, y, 0); b.rotation.y = r; b.position.set(Math.cos(r) * 0.4, y, -Math.sin(r) * 0.4); } put(g, 5.2, -1.2); round(5.2, -1.2, 0.08, 2.4); }
  lamp(5.4, 14.5, look(-1, 0.2), 6); lamp(-7.6, 1.8, look(-1, 0.5), 6); lamp(7.2, -11.4, look(1, 0.1), 6);
  { const o = world(9.6, 19.0); W.chestSpots.push({ pos: new THREE.Vector3(o.x, y0, o.z), rot: turn + N, sure: true }); }

  cp.c4 = [world(11.3, 15.6), world(-22.6, 8.6)]; // (the boxes of it: by the ammunition, and by the bench in the vehicle yard)

  // ---- who stands where ----
  post(-2.9, H - 1.6, look(-0.15, 1), 'gate'); post(2.7, H + 2.6, look(0.3, 1), 'gate');
  cp.seats.slice(0, 2).forEach((e) => cp.posts.push({ x: e.x, z: e.z, y: y0, yaw: e.yaw, role: 'seat' }));
  cp.loop = [[-3, 20], [3, 18], [3, 1], [7.4, -3], [7.4, -11.4], [0, -12.5], [-6.6, -8], [-6.6, -3.2], [-20, -1.6], [-8, 1.2], [-3, 8]].map(([x, z]) => world(x, z));
  // the wall seen from inside: where to stand and shoot from when it starts, each with the way it faces
  cp.rows = [[-8, 22.8, 0, 1], [8.4, 23.8, 0, 1], [23.8, 13.5, 1, 0], [23.8, -4, 1, 0], [23.8, -20, 1, 0], [6.4, -24.2, 0, -1], [-6.4, -24.2, 0, -1], [-24.2, -15.6, -1, 0], [-24, 15.5, -1, 0]].map(([x, z, dx, dz]) => { const [u, v] = at(dx, dz); return { ...world(x, z), dx: u, dz: v }; });
}

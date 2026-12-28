// What a thermal sight shows as hot besides the men (body.js): vehicles with their engines running, a running generator's engine bay and its
// exhaust stack, the pump and the light carts at the pit, every lit floodlight head, ceiling tube and bulb. Each is a shape drawn over the thing,
// seen only through the thermal sight, white-hot while it runs and cooling off once it stops (power cut,
// shot out, blown up). Not tone-mapped, so it reads at full white whatever the exposure.
import * as THREE from 'three';
import { glow, hot } from './hulk.js';
import { vertexMat } from './merge.js';

const NONE = new THREE.Matrix4().makeScale(0, 0, 0), _c = new THREE.Color();
const BURNT = 240; // and for a burnt-out aircraft
const COOL = 75; // seconds for a stopped generator to fade to the warmth of the ground

// Anything with its engine running: white-hot all over, the engine most of all (uEng: where it is, and how far its warmth
// reaches), a shade less where the metal turns away, so that it still reads as what it is. In place of its paint, so nothing
// lies on anything. One material each, one shader for all.
const running = (base) => new THREE.ShaderMaterial({
  fog: true, vertexColors: true, toneMapped: false, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uK: { value: 1 }, uBase: { value: base }, uEng: { value: new THREE.Vector4() } },
  vertexShader: `varying vec3 vC, vN, vW;
    #include <fog_pars_vertex>
    void main() { vC = color; vN = normalMatrix * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: `varying vec3 vC, vN, vW; uniform float uK, uBase; uniform vec4 uEng;
    #include <fog_pars_fragment>
    void main() {
      vec3 d = vW - uEng.xyz; float e = exp(-dot(d, d) / (uEng.w * uEng.w)), q = mix(uBase, 1.15, e) * (0.74 + 0.26 * abs(normalize(vN).z)) * (0.86 + 0.14 * smoothstep(0.0, 0.25, dot(vC, vec3(0.333))));
      gl_FragColor = vec4(LENS(vec3(min(1.0, q * (0.26 + 0.74 * uK)))), 1.0);
      #include <fog_fragment>
    }`,
});
const ENGINES = { jeep: [0, 1.1, -1.7, 1.7, 0.88], truck: [0, 1.3, -2.6, 1.9, 0.84], bike: [0, 0.55, 0, 0.8, 0.88], heli: [0, 2.7, 0.6, 2.6, 0.86], boat: [0, 0.6, 2.2, 1.1, 0.78] }; // x, y, z, reach; and how hot the rest of it is

export class Heat {
  constructor(game) { this.g = game; this.group = null; this.items = []; this.t = 0; this.cars = new Map(); this.carT = 0; }
  // Every vehicle, and whether its engine runs. They warm up and cool down whether or not anyone is looking.
  engines(dt, on) {
    const g = this.g, C = g.campaign, all = this.cars;
    if ((this.carT -= dt) <= 0) {
      const step = 0.25 - this.carT, seen = new Set(); this.carT = 0.25;
      const see = (v, kind, runs, from) => {
        seen.add(v); let it = all.get(v); if (!it) { const f = from && all.get(from); all.set(v, (it = { v, kind, k: f ? f.k : runs ? 1 : 0, m: null, worn: false })); }
        it.k += ((runs ? 1 : 0) - it.k) * Math.min(1, step / (runs ? 1.5 : COOL / 3)); if (on) this.wear(it, it.k > 0.06);
      };
      const T = C.traffic ? C.traffic.list : [], pl = g.player;
      for (const v of T) if (v.state !== 'gone' && v.state !== 'wreck') see(v, v.kind, v.state === 'drive', null);
      for (const v of C.vehicles) if (!v.dead) see(v, v.heli ? 'heli' : v.boat ? 'boat' : v.car ? 'jeep' : 'bike', v.heli ? v.rpm > 0.03 : !!v.rider || Math.abs(v.speed || 0) > 0.6, T.find((q) => q.car === v || (q.visit && q.visit.lent === v)));
      for (const h of C.helis) if (!h.dead && !seen.has(h)) see(h, 'heli', h.rpm > 0.03, null);
      if (pl && pl.bike && !pl.bike.dead && !seen.has(pl.bike)) see(pl.bike, 'bike', !!pl.bike.rider, null);
      for (const [v, it] of all) if (!seen.has(v)) { this.wear(it, false); if (it.m) it.m.dispose(); all.delete(v); }
    }
    if (on) for (const it of all.values()) if (it.worn) { // (it moves: every frame)
      const E = ENGINES[it.kind], v = it.v, y = v.yaw, u = it.m.uniforms; u.uK.value = it.k; u.uEng.value.set(v.pos.x + E[2] * Math.sin(y) + E[0] * Math.cos(y), v.pos.y + E[1], v.pos.z + E[2] * Math.cos(y) - E[0] * Math.sin(y), E[3]);
    }
    if (!on && this.wasOn) for (const it of all.values()) this.wear(it, false);
    this.wasOn = on;
  }
  wear(it, hot) {
    if (!hot && !it.worn) return; if (!it.m) it.m = running(ENGINES[it.kind][4]); it.worn = hot;
    const M = it.v.mesh, root = M.root || M, cold = M.blades || [], from = hot ? vertexMat : it.m, to = hot ? it.m : vertexMat; // (a rotor is cold: the wind sees to that)
    const go = (o) => { if (cold.includes(o)) return; if (o.material === from) o.material = to; for (const c of o.children) go(c); }; go(root);
  }
  build() {
    const g = this.g, W = g.world, L = g.campaign.lights;
    this.group = new THREE.Group(); this.group.visible = false; g.scene.add(this.group);
    const mat = () => new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    // the generators: the engine half of the enclosure and the stack (see props.powerGen)
    for (const gn of W.gens || []) {
      const grp = new THREE.Group(), m = mat();
      const bay = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.5, 1.6), m); bay.position.set(-0.68, 1.2, 0); grp.add(bay);
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.16, 10), m); st.position.set(-1.25, 2.57, -0.4); grp.add(st);
      grp.position.set(gn.x, gn.y, gn.z); grp.rotation.y = gn.yaw || 0; this.group.add(grp);
      this.items.push({ kind: 'gen', gn, obj: grp, m, k: 1 });
    }
    // the pit's pump and the engines of its light carts: the block or the hood over it, and the exhaust (pitparts.js, pitworks.js)
    for (const mo of (W.mine && W.mine.motors) || []) {
      const grp = new THREE.Group(), m = mat(), [w, h, l, y, z, ex, ey, ez, eh] = mo.light ? [1.2, 0.9, 1.7, 0.23, 1.22, 0.35, 0.82, 1.8, 0.32] : [0.66, 0.59, 0.99, -0.05, 0.42, 0.2, 0.45, 0.25, 0.47];
      const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); block.position.set(0, y, z); const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, eh, 10), m); pipe.position.set(ex, ey, ez); grp.add(block, pipe);
      grp.position.set(mo.x, mo.y, mo.z); grp.rotation.y = mo.yaw || 0; this.group.add(grp); this.items.push({ kind: 'motor', mo, obj: grp, m, k: W.mine.turns(mo) ? 1 : 0 });
    }
    { const o = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), running(1)); o.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(72).fill(1), 3)); o.visible = false; this.group.add(o); } // (so that its shader is made while the game loads)
    // the lights: a floodlight's head, a ceiling tube, a bulb. There are hundreds on the island, so all the boxes are one
    // draw and all the bulbs another, each light with a place and a warmth of its own.
    const box = [], ball = [];
    for (const f of L ? L.fixed : []) {
      if (f.kind === 'flood') box.push([f, f.c, f.h.x * 2.1, f.h.y * 2.1, f.h.z * 2.1]);
      else if (f.kind === 'bulb') ball.push([f, f.at, f.br * 1.25, f.br * 1.25, f.br * 1.25]);
      else if (f.kind === 'tube') box.push([f, f.at, f.cover[0] * 1.05, 0.05, f.cover[2] * 1.05]);
    }
    for (const [list, geo] of [[box, new THREE.BoxGeometry(1, 1, 1)], [ball, new THREE.SphereGeometry(1, 10, 8)]]) {
      if (!list.length) continue; const all = new THREE.InstancedMesh(geo, mat(), list.length); all.frustumCulled = false; this.group.add(all);
      list.forEach(([f, at, x, y, z], i) => {
        const o = new THREE.Object3D(); o.position.copy(at); o.rotation.y = f.yaw || 0; o.scale.set(x, y, z); o.updateMatrix(); all.setMatrixAt(i, o.matrix); all.setColorAt(i, _c.setRGB(1, 1, 1));
        this.items.push({ kind: 'light', f, all, i, at: o.matrix, k: 1, said: 1 });
      });
    }
  }
  // the power of the base a light belongs to (a floodlight's from its lamp, the rest from their building)
  lit(f) {
    if (f.dead) return false;
    const p = f.kind === 'flood' ? f.lamp.poi : f.poi;
    if (f.kind === 'flood' && f.lamp.heads === 0) return false;
    return !p || p.power !== false;
  }
  // built while the game loads; and works out which base each light is in
  prime() { if (this.group) return; this.build(); const L = this.g.campaign.lights; if (L && L.power && !L.powerMap) L.power({}, true); }
  update(dt) {
    const g = this.g, on = g.optic === 'thermal'; this.engines(dt, on);
    if (!on) { if (this.group) this.group.visible = false; return; }
    this.prime();
    this.group.visible = true;
    if ((this.t -= dt) > 0) return;
    const step = 0.25 - this.t; this.t = 0.25;
    for (const h of hot) if (!h.glow && g.time - h.at < BURNT) { h.glow = glow(h); this.group.add(h.glow); this.items.push({ kind: 'hulk', h, obj: h.glow, m: h.glow.material, k: 1 }); }
    this.items = this.items.filter((it) => { if (it.kind !== 'hulk' || hot.has(it.h) && g.time - it.h.at < BURNT) return true; it.obj.removeFromParent(); it.obj.geometry.dispose(); it.m.dispose(); return false; });
    for (const it of this.items) {
      let want;
      if (it.kind === 'gen') {
        const gn = it.gn; if (gn.dead) { it.obj.visible = false; continue; }
        want = gn.poi.power === false ? 0 : 1;
        it.k += (want - it.k) * Math.min(1, step / (want ? 4 : COOL) * 3); // warms in seconds, cools over a minute or so
      } else if (it.kind === 'motor') { want = g.world.mine.turns(it.mo) ? 1 : 0; it.k += (want - it.k) * Math.min(1, step / (want ? 4 : COOL) * 3);
      } else if (it.kind === 'hulk') { const c = 0.12 + 0.88 * (1 - (g.time - it.h.at) / BURNT) ** 1.5; it.m.color.setRGB(c, c, c); continue; }
      else {
        want = this.lit(it.f) ? 1 : 0; it.k += (want - it.k) * Math.min(1, step * 0.6); if (Math.abs(it.k - want) < 0.002) it.k = want;
        if (it.k === it.said) continue; const shown = it.k > 0.06, c = 0.28 + 0.72 * it.k, A = it.all; if (shown !== it.said > 0.06) { A.setMatrixAt(it.i, shown ? it.at : NONE); A.instanceMatrix.needsUpdate = true; }
        A.setColorAt(it.i, _c.setRGB(c, c, c)); A.instanceColor.needsUpdate = true; it.said = it.k; continue;
      }
      it.obj.visible = it.k > 0.06;
      // white-hot running; through grey as it cools (the sight's palette is grey-scale)
      const c = 0.28 + 0.72 * it.k; it.m.color.setRGB(c, c, c);
    }
  }
}

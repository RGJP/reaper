// Getting everything onto the graphics card before it is wanted. A shader takes the card's driver long to make, but it
// makes many side by side if it is asked for them together: so all of them are asked for at once, and only then waited for.
// Each is made afresh for each kind of picture it is used in: `post`, the buffer that the finishing pass and a scope's
// eyepiece use, and the plain one (night vision, thermal, the Performance setting).
import * as THREE from 'three';
import { SLOTS } from './torch.js';

const LAYER = 30, sleep = (ms) => new Promise((go) => setTimeout(go, ms));
const drawable = (o) => o.isMesh || o.isSprite || o.isPoints || o.isLine;

const kindOf = (m, o) => m.uuid + (o.isInstancedMesh ? (o.instanceColor ? 'c' : 'i') : o.isSkinnedMesh ? 's' : '');

// A head start: while the island is still being built, the shaders of whatever is there already are asked for, lit by
// stand-ins for all the lights there will be. Only the shaders are kept: the materials are let go of again (done), to be
// set up properly once they are finished, and find theirs made.
export class HeadStart {
  constructor(renderer, post, on, scene, camera) {
    Object.assign(this, { r: renderer, post, on, camera, seen: new Set(), mats: new Set(), held: new Set() });
    const S = (this.lit = new THREE.Scene()); S.fog = scene.fog;
    const sun = new THREE.DirectionalLight(), own = new THREE.DirectionalLight(), wide = new THREE.DirectionalLight(), move = new THREE.DirectionalLight(); sun.castShadow = own.castShadow = wide.castShadow = move.castShadow = true; // (as many as there are in main.js: any other number, and every shader is made twice)
    S.add(new THREE.HemisphereLight(), sun, own, wide, move, new THREE.PointLight('#fff', 0, 0.001)); for (let i = 0; i < SLOTS; i++) S.add(new THREE.SpotLight('#fff', 0, 0.001));
  }
  // lit: another scene, with its own lights, that these belong to
  ask(from, lit = null) {
    const list = []; from.traverse((o) => {
      if (!drawable(o)) return; const L = [].concat(o.material); if (L.some((m) => m.isShaderMaterial)) return; // (small ones, and three.js would not know them again)
      const k = kindOf(L[0], o); if (this.seen.has(k)) return; this.seen.add(k); for (const m of L) this.mats.add(m); list.push(o);
    });
    if (!list.length) return; const P = this.post, was = P.on; P.on = this.on; P.begin();
    try { this.r.compile({ traverse: (f) => list.forEach(f), traverseVisible() {} }, this.camera, lit || this.lit); } finally { P.open = null; P.on = was; this.r.setRenderTarget(null); }
    for (const p of this.r.info.programs) if (!this.held.has(p)) { this.held.add(p); p.usedTimes++; }
  }
  done() { for (const m of this.mats) m.dispose(); this.mats.clear(); }
  letGo() { const P = this.r.info.programs; for (const p of this.held) if (p.usedTimes > 1) p.usedTimes--; this.held.clear(); return P.length; }
}

export class Warmer {
  // looks: [{ scene, camera, draw }], the world and what is held in the hands
  constructor(renderer, post, looks, isle = null) {
    this.isle = isle;
    this.r = renderer; this.post = post; this.gl = renderer.getContext(); this.px = new Uint8Array(4);
    this.looks = looks.map((l) => {
      const kinds = new Map(), all = [];
      const take = (o) => {
        if (o.isLight) o.layers.enable(LAYER); // (how many lights there are is part of every shader: they are in every picture)
        if (!drawable(o)) return; const k = [].concat(o.material)[0].uuid + !!o.receiveShadow + !!o.isInstancedMesh; if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push(o);
      };
      l.scene.traverse(take); if (isle && l.scene === looks[0].scene) for (const c of isle.cells.values()) for (const q of c.list) { const o = q.c.obj; let r = o; while (r && r.parent) r = r.parent; if (o && r !== l.scene) o.traverse(take); } // (and what is not in the world just now, as it is far off: the first snowy rock seen cost a third of a second)
      for (const q of kinds.values()) all.push(...q);
      return { ...l, all, few: [...kinds.values()].flatMap((q) => q.slice(0, isle ? 1 : 2)) };
    });
  }
  // speck: only a corner of the picture is filled in, as nobody will look at it
  in(post, fn, speck = false) {
    const was = this.post.on; this.post.on = post; this.post.begin(); const t = this.post.open;
    if (speck && t) { t.scissor.set(0, 0, 16, 16); t.scissorTest = true; this.r.setRenderTarget(t); }
    else if (speck) { this.r.setScissor(0, 0, 8, 8); this.r.setScissorTest(true); }
    try { fn(); } finally { if (t) t.scissorTest = false; else if (speck) this.r.setScissorTest(false); this.post.end(0); this.post.on = was; }
  }
  // Ask for the shaders of these (they are made in the background).
  // Nothing may be drawn after it: whatever is, waits for them all.
  ask(post, l, list) {
    const P = this.post, was = P.on; P.on = post; P.begin();
    try { this.r.compile({ traverse: (f) => list.forEach(f), traverseVisible() {} }, l.camera, l.scene); } finally { P.open = null; P.on = was; this.r.setRenderTarget(null); }
  }
  ready() { const P = this.r.info.programs; let n = 0; for (const p of P) if (p.isReady()) n++; return n / (P.length || 1); }
  // Draw these and nothing else, wherever they are and whether or not they are to be seen.
  draw(post, l, list, wait = true, shadows = false) {
    const undo = [], shown = (o) => { if (!o.visible) { o.visible = true; undo.push(() => { o.visible = false; }); } };
    for (const o of list) {
      const m = o.layers.mask, f = o.frustumCulled; o.layers.mask = 1 << LAYER | m; o.frustumCulled = false; undo.push(() => { o.layers.mask = m; o.frustumCulled = f; });
      let q = o; for (; q.parent; q = q.parent) shown(q);
      if (q !== l.scene) { shown(q); l.scene.add(q); undo.push(() => l.scene.remove(q)); } // (what is far off is out of the scene)
    }
    const c = l.camera.layers.mask, sh = this.r.shadowMap.autoUpdate; l.camera.layers.mask = 1 << LAYER; this.r.shadowMap.autoUpdate = shadows;
    try { this.in(post, l.draw, true); } finally { l.camera.layers.mask = c; this.r.shadowMap.autoUpdate = sh; for (const u of undo.reverse()) u(); }
    if (wait) this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, this.px); // (until the card has done it)
  }
  // Behind the loading screen.
  async now(post, pace) {
    const { isle } = this;
    await pace.step('shaders');
    for (const l of this.looks) this.ask(post, l, l.all);
    for (const end = performance.now() + 90000; performance.now() < end;) { const k = this.ready(); if (k === 1) break; await sleep(40); await pace.at(k); }
    await pace.step('upload');
    // one of each kind, a few at a time, and the chip let through in between: all at once is more than an iPhone will take. The rest goes over as he comes near it (isle.js)
    if (isle) {
      const FEW = 16, n = this.looks.reduce((s, l) => s + l.few.length, 0); let k = 0;
      for (const l of this.looks) for (let i = 0; i < l.few.length; i += FEW) { this.draw(post, l, l.few.slice(i, i + FEW), true, !k); k += FEW; pace.k = Math.min(1, k / n); pace.aim(); await sleep(8); }
      isle.spare(this.looks.flatMap((l) => l.all)); return;
    }
    this.draw(post, this.looks[0], this.looks[0].few, true, true); // the shadow maps, which all the rest looks into
    const total = this.looks.reduce((n, l) => n + l.all.length, 0); let done = 0;
    for (const l of this.looks) for (let i = 0, n = 20; i < l.all.length;) {
      const t = performance.now(), some = l.all.slice(i, i + n); this.draw(post, l, some); i += n; done += some.length;
      const ms = performance.now() - t; n = ms < 60 ? n * 2 : ms > 200 ? Math.max(4, n >> 1) : n; await pace.at(done / total);
    }
  }
  // What draws on the screen itself waits for the game's next frame, which calls take() first thing and then draws over it. Done
  // between two frames it would be seen: the screen goes black but for the speck, for as long as no new frame comes.
  turn(fn) {
    return new Promise((go) => { const run = () => { if (this.next !== run) return; this.next = null; clearTimeout(late); try { fn(); } finally { go(); } }, late = setTimeout(run, 1500); this.next = run; }); // (a hidden tab gets no frames)
  }
  take() { if (this.next) this.next(); }
  // The other kind of picture, a little at a time while the game runs; each piece of work is kept short.
  async later(post) {
    const pause = () => sleep(document.hidden ? 200 : 30);
    for (const l of this.looks) for (let i = 0; i < l.few.length; i += 6) { this.ask(post, l, l.few.slice(i, i + 6)); await pause(); }
    for (const end = performance.now() + 120000; this.ready() < 1 && performance.now() < end;) await sleep(150);
    for (const l of this.looks) for (let i = 0; i < l.few.length; i += 4) { await this.turn(() => this.draw(post, l, l.few.slice(i, i + 4), false)); await pause(); }
  }
}

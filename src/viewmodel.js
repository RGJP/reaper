// First-person view while aiming down sights: the gun and the player's arms, drawn over
// the world by their own small scene.
import * as THREE from 'three/webgpu';
import { uniform, uv, screenUV, texture, length, smoothstep, vec2, vec3, float, abs, min, max, step, mix } from 'three/tsl';
import { Gun, RETICLE_NV } from './guns.js';
import { WRIST, clothMaterial, handGeometry, sleeveGeometry } from './body.js';
import { clamp } from './util.js';
import { WEAPONS } from './weapons.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const FOV = 50;
const Y = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _sz = new THREE.Vector2();
const MAG = 3; // the MK18's magnifier

// What the magnifier's eyepiece shows: the world drawn again at three times the zoom, only inside the
// lens (gl_FragCoord picks the same spot of that picture as of the screen), with the holo's ring and dot
// magnified with it and the eyepiece's dark edge. Everything round the magnifier stays as it was.
function pipMaterial(map) {
  // box: the lens's square on screen as a share of it (x, y from the top left, width, height); res: the
  // screen in pixels; ring, px: the holo's magnified ring and a pixel, in pixels
  const u = { box: uniform(new THREE.Vector4(0, 0, 1, 1)), res: uniform(new THREE.Vector2(1, 1)), ring: uniform(30), px: uniform(1), gain: uniform(1), acog: uniform(0), retK: uniform(1) };
  const m = new THREE.MeshBasicNodeMaterial({ fog: false });
  const { box, res, ring, px, gain, acog, retK } = u, nv = RETICLE_NV;
  const vQ = uv().mul(2).sub(1);
  const local = screenUV.sub(box.xy).div(box.zw);
  let c = texture(map, local).rgb.mul(gain);
  const r = length(vQ);
  c = c.mul(smoothstep(0.8, 1.0, r).oneMinus()); // the edge of the eyepiece falls off into its dark rim
  c = c.add(vec3(0.0, 0.012, 0.03).mul(smoothstep(0.55, 0.92, r)).mul(smoothstep(0.92, 1.0, r).oneMinus())); // its blue coating
  // pixels from the centre, y up
  const d = screenUV.sub(box.xy.add(box.zw.mul(0.5))).mul(res).mul(vec2(1, -1)), dl = length(d), lw = px.mul(1.1);
  const line = smoothstep(lw, lw.add(px), abs(dl.sub(ring))).oneMinus();
  const tick = smoothstep(lw, lw.add(px), min(abs(d.x), abs(d.y))).oneMinus().mul(smoothstep(ring.sub(px), ring, dl)).mul(smoothstep(ring.mul(1.3), ring.mul(1.3).add(px), dl).oneMinus());
  const dotc = smoothstep(px.mul(1.6), px.mul(2.6), dl).oneMinus();
  let on = max(max(line, tick), dotc), ink = float(0);
  {
    // an ACOG-style reticle, sized to the eyepiece (R its radius): red bars out from a gap either side,
    // a red chevron at the centre, and below it a black post with the bullet-drop marks across it
    const R = box.z.mul(res.x).mul(0.5), ax = abs(d.x), th = max(px.mul(1.2), R.mul(0.007));
    const bars = smoothstep(th, th.add(px), abs(d.y)).oneMinus().mul(step(R.mul(0.06), ax)).mul(step(ax, R.mul(0.42)));
    const cv = abs(d.y.add(ax.mul(0.9)).add(R.mul(0.006)));
    const chev = smoothstep(th, th.add(px), cv).oneMinus().mul(step(ax, R.mul(0.035))).mul(step(R.mul(-0.035), d.y));
    const post = smoothstep(th, th.add(px), ax).oneMinus().mul(step(d.y, R.mul(-0.05)));
    let drop = float(0);
    for (let k = 1; k <= 4; k++) { const y = R.mul(-(0.07 + 0.11 * k)), w = R.mul(0.07 - 0.012 * k); drop = max(drop, smoothstep(th, th.add(px), abs(d.y.sub(y))).oneMinus().mul(step(ax, w))); }
    on = mix(on, max(bars, chev), acog); ink = mix(ink, max(post, drop), acog);
  }
  on = on.mul(retK); ink = ink.mul(retK); // the holo's ring only shows through the magnifier once the two line up
  // the reticle on top: lit red (bright enough to stay red through the tone mapping); the etched marks black
  c = mix(c, vec3(0.002), ink.mul(nv.oneMinus()));
  c = mix(c, mix(vec3(3.2, 0.3, 0.18), vec3(2.4, 2.25, 2.15), nv), on);
  m.colorNode = c;
  m.userData.u = u;
  return m;
}

export class ViewModel {
  constructor(game) {
    this.g = game;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(FOV, 1, 0.015, 10);
    this.hemi = new THREE.HemisphereLight('#d6ecff', '#7d8a68', 2.2); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1d6', 2.4); this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.DirectionalLight('#dfeaff', 1.1); this.fill.position.set(-0.4, 0.5, 1); this.scene.add(this.fill); // so the side facing us is never black
    this.day = { sky: this.hemi.color.clone(), ground: this.hemi.groundColor.clone(), sun: this.sun.color.clone() };
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.guns = new Map(); this.gun = null;

    const hm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }); // nylon and leather gloves
    const ag = sleeveGeometry(); // wrist at the origin, elbow at -1
    const cg = new THREE.CylinderGeometry(0.036, 0.04, 0.06, 14), cm = new THREE.MeshPhongMaterial({ color: '#2b2b26', shininess: 10 });
    this.pullGeo = handGeometry(true, true); // right hand, index finger on the trigger (pistol)
    this.hands = [0, 1].map((i) => {
      const hand = new THREE.Mesh(handGeometry(!!i), hm), arm = new THREE.Mesh(ag, clothMaterial()), cuff = new THREE.Mesh(cg, cm);
      this.scene.add(hand, arm, cuff);
      return { hand, arm, cuff, fresh: true, geo: hand.geometry };
    });

    // muzzle flame, on the end of the barrel only
    this.flame = new THREE.Group(); this.flame.visible = false; this.scene.add(this.flame);
    const fg = new THREE.LatheGeometry([[0, 0], [0.03, 0.03], [0.04, 0.07], [0.02, 0.14], [0, 0.22]].map(([x, y]) => new THREE.Vector2(x, y)), 7); fg.rotateX(-Math.PI / 2);
    for (const [color, opacity, s] of [[0xff9a3c, 0.5, 1], [0xffe9b0, 0.8, 0.55]]) {
      const m = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.scale.setScalar(s); this.flame.add(m);
    }
    this.flameT = 0;

    // ejected cases
    const casing = new THREE.CylinderGeometry(0.007, 0.007, 0.035, 8); casing.rotateX(Math.PI / 2);
    this.brass = new THREE.MeshPhongMaterial({ color: '#c9a253', specular: 0x998855, shininess: 60 });
    this.red = new THREE.MeshPhongMaterial({ color: '#b8322a', specular: 0x222222 });
    this.cases = [0, 1, 2, 3, 4].map(() => { const m = new THREE.Mesh(casing, this.brass); m.visible = false; this.scene.add(m); return { m, v: new THREE.Vector3(), t: 0 }; });
    this.ci = 0;

    this.kick = 0; this.kickV = 0; this.swayX = 0; this.swayY = 0; this.bob = 0; this.ejectIn = -1;
    // the magnifier's picture: a camera at three times the zoom, drawn into a small square behind the lens
    this.pipCam = new THREE.PerspectiveCamera(20, 1, 0.1, 3000);
    this.pipRT = new THREE.RenderTarget(16, 16, { type: THREE.HalfFloatType });
    this.pipMat = pipMaterial(this.pipRT.texture);
  }

  get active() { return this.g.player.fp && !this.g.player.scoped; }

  // Build every gun up front, so drawing one for the first time costs nothing.
  preload(ids, rarities) { for (const id of ids) for (let r = 0; r < rarities; r++) this.get(id, r); }
  get(id, rarity) {
    const k = id + rarity;
    let g = this.guns.get(k);
    if (!g) { g = new Gun(id, rarity); this.guns.set(k, g); this.root.add(g.group); g.group.visible = false; }
    return g;
  }

  fire(def, id) {
    this.kickV += 1.5 + def.recoil * 0.55;
    const quiet = this.g.player.suppressed;
    this.flameT = quiet ? 0.02 : 0.035; this.flame.rotation.z = Math.random() * 6; this.flame.scale.setScalar((def.pellets ? 2 : 1.5) * (0.85 + Math.random() * 0.3) * (quiet ? 0.45 : 1));
    this.ejectIn = id === 'shotgun' ? 0.36 : 0.02;
  }
  eject(gun, shotgun) {
    const c = this.cases[this.ci++ % this.cases.length];
    c.m.material = shotgun ? this.red : this.brass; c.m.scale.setScalar(shotgun ? 1.8 : 1);
    c.m.position.copy(gun.pivot.localToWorld(_a.set(...gun.spec.port)));
    c.v.set(1.5 + Math.random() * 0.6, 0.8 + Math.random() * 0.5, -0.15 - Math.random() * 0.25); c.t = 0.4; // out to the right and a little forward, never into the eye c.m.visible = true;
  }

  update(dt, input) {
    const pl = this.g.player, held = pl.held();
    // recoil spring (in small steps, so it is stable at any frame rate), mouse sway, walking bob
    for (let i = 0; i < 4; i++) { const h = dt / 4; this.kickV += (-this.kick * 420 - this.kickV * 30) * h; this.kick = clamp(this.kick + this.kickV * h, -0.05, 0.14); }
    this.swayX += (clamp(input.dx * 0.0009, -0.02, 0.02) - this.swayX) * (1 - Math.exp(-9 * dt));
    this.swayY += (clamp(input.dy * 0.0009, -0.02, 0.02) - this.swayY) * (1 - Math.exp(-9 * dt));
    const speed = pl.onGround ? Math.hypot(pl.vel.x, pl.vel.z) : 0;
    this.bob += dt * (1.2 + speed * 1.9);
    this.flameT -= dt;
    if (!this.active || !held || held.kind !== 'weapon') { this.ejectIn = -1; if (this.gun) this.gun.group.visible = false; this.gun = null; return; }

    const gun = this.get(held.id, held.rarity);
    if (gun !== this.gun) { if (this.gun) this.gun.group.visible = false; this.gun = gun; gun.group.visible = true; for (const h of this.hands) h.fresh = true; }
    const s = gun.spec, st = pl.gunState;
    gun.magState = pl.magState(); gun.pose(st.reload, st.shells, st.shot, st.empty);
    const def = WEAPONS[held.id];
    if ((s.flipEye || s.pipEye) && !gun.pipDisc) { // a disc in the eyepiece that shows the magnified world
      const e = s.flipEye || s.pipEye, d = (gun.pipDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), this.pipMat));
      d.position.set(e[0], e[1], e[2]); d.scale.setScalar(e[3]); d.renderOrder = 5; (s.flipEye ? gun.flipper : gun.pivot).add(d);
    }
    // the MK18's magnifier when it is swung in; a scope's eyepiece whenever it is up at the eye
    // (the magnifier's glass shows the zoomed world all the way through its swing, never a blank lens)
    if (gun.pipDisc) gun.pipDisc.visible = (def.pip || pl.magOn || pl.flip) && pl.adsT > 0.6 && st.reload < 0;
    this.pipZoom = def.pip || MAG; this.pipAcog = def.acog ? 1 : 0;
    this.pipRet = def.pip || !gun.flipper ? 1 : clamp(1 - Math.abs(gun.flipper.rotation.z) / 0.14, 0, 1);
    gun.setSuppressed(pl.suppressed);

    // The sight sits exactly on the view axis; sway only shifts it, so the dot stays true.
    const up = clamp((pl.adsT - 0.4) / 0.55, 0, 1), low = 1 - up * up * (3 - 2 * up);
    // aimed and standing still the gun is dead steady: no breathing bob and no lag from turning; walking
    // brings the sway back
    const still = up * clamp(1 - speed / 1.5, 0, 1), loose = 1 - still;
    const amp = (0.0012 * (1 - up) + Math.min(speed, 6) * 0.0007) * loose;
    // with the magnifier swung in the eye sits back from it, so its eyepiece fills the view as a scope's does
    const magTo = pl.flip ? pl.flip.to : pl.magOn; // eased from the moment it starts to swing
    this.magK = (this.magK || 0) + ((s.magRelief && magTo ? 1 : 0) - (this.magK || 0)) * (1 - Math.exp(-12 * dt));
    const relief = s.magRelief ? s.relief + (s.magRelief - s.relief) * this.magK : s.relief;
    const bx = Math.sin(this.bob) * amp, by = -Math.abs(Math.cos(this.bob)) * amp;
    // reloading drops the gun into the "workspace" below eye level, at arm's length
    const r = st.reload < 0 ? 0 : clamp(Math.min(st.reload / 0.12, (1 - st.reload) / 0.12), 0, 1), work = r * r * (3 - 2 * r);
    gun.group.position.set(-s.sight[0] - this.swayX * 0.5 * loose + bx + low * 0.07, -s.sight[1] + this.swayY * 0.4 * loose + by - low * 0.2 + work * 0.07, -s.sight[2] - relief + this.kick * 0.45 + low * 0.1 - work * 0.24);
    const ch = gun.charging || 0; // cocking: the rifle comes down and over to the right so the arm clears the eye
    gun.group.position.x += ch * 0.03; gun.group.position.y -= ch * 0.07; gun.group.position.z -= ch * 0.05;
    gun.group.rotation.set(this.kick * 0.22 + low * 0.35 + ch * 0.12, low * 0.25 + ch * 0.06, low * 0.2 + ch * 0.32);
    this.root.updateMatrixWorld(true);

    // arms
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i], anchor = i ? gun.right : gun.left;
      if (i) h.hand.geometry = s.pistol ? this.pullGeo : h.geo;
      anchor.getWorldPosition(h.hand.position); anchor.getWorldQuaternion(_q);
      if (h.fresh) { h.hand.quaternion.copy(_q); h.fresh = false; } else h.hand.quaternion.slerp(_q, 1 - Math.exp(-22 * dt));
      _a.set(i ? -WRIST[0] : WRIST[0], WRIST[1], WRIST[2]).applyQuaternion(h.hand.quaternion).add(h.hand.position); // wrist
      if (s.pistol) _b.set(i ? 0.13 : -0.15, -0.32, -0.17); // arms out nearly straight in front for a pistol
      else _b.set(i ? 0.27 : -0.3, -0.44, i ? 0.02 : -0.12); // elbows down and out, ahead of the eye: a forearm never sweeps through the view
      _c.copy(_a).sub(_b); const len = Math.max(0.28, _c.length()); _c.normalize();
      h.arm.position.copy(_a); h.arm.quaternion.setFromUnitVectors(Y, _c); h.arm.scale.set(1.15, len, 1.15); // loose sleeves, as on the body
      h.cuff.position.copy(_a).addScaledVector(_c, -0.012); h.cuff.quaternion.copy(h.arm.quaternion);
    }

    // muzzle flash and cases
    this.flame.visible = this.flameT > 0;
    if (this.flame.visible) gun.muzzle.getWorldPosition(this.flame.position);
    if (this.ejectIn >= 0) { this.ejectIn -= dt; if (this.ejectIn < 0) { this.ejectIn = -1; this.eject(gun, held.id === 'shotgun'); } }
    for (const c of this.cases) {
      if (c.t <= 0) { c.m.visible = false; continue; }
      c.t -= dt; c.v.y -= 6 * dt; c.m.position.addScaledVector(c.v, dt); c.m.rotation.x += dt * 14; c.m.rotation.y += dt * 9;
    }
  }

  // At night the gun sits in the dark with everything else: the studio light that shows it off by day is
  // turned down to moonlight and tinted with the night sky. Flares overhead, a floodlight's pool and the
  // gun's own muzzle flash bring it back up. Night vision and thermal keep the full light they were tuned with.
  light(optic) {
    const g = this.g, t = g.tod || {};
    const day = optic !== 'off' ? 1 : clamp(((t.light ?? 1) - 0.1) / 0.9, 0, 1), dark = 1 - day;
    let k = 0.16 + 0.84 * day; // moonlight is about a sixth of the daylight on the gun
    if (g.hemi && g.hemiBase !== undefined) k += Math.max(0, g.hemi.intensity - g.hemiBase) / 1.55 * dark; // parachute flares
    if (g.player.lit) k = Math.max(k, 0.16 + 0.4 * dark); // standing in a floodlight's pool
    if (this.flameT > 0) k += 0.5 * dark; // the muzzle flash lights it for an instant
    k = Math.min(k, 1);
    this.hemi.intensity = 2.2 * k; this.sun.intensity = 2.4 * k; this.fill.intensity = 1.1 * k;
    this.hemi.color.copy(this.day.sky); this.hemi.groundColor.copy(this.day.ground); this.sun.color.copy(this.day.sun);
    if (dark > 0 && g.hemi && g.sun) {
      this.hemi.color.lerp(g.hemi.color, dark); this.hemi.groundColor.lerp(g.hemi.groundColor, dark); this.sun.color.lerp(g.sun.color, dark);
    }
    // reflections on the metal follow the same light
    const env = clamp((g.hemiBase ?? 1) * 0.16, 0.02, 0.3);
    this.scene.environmentIntensity = env + (0.25 * k - env) * dark;
  }

  // Get the gun's scene ready: it is drawn by the post pass (gfx.js), over the world, with its own exposure.
  render() {
    const r = this.g.renderer, cam = this.g.camera;
    if (this.cam.aspect !== cam.aspect) { this.cam.aspect = cam.aspect; this.cam.updateProjectionMatrix(); }
    // light the gun from where the sun really is
    this.sun.position.copy(this.g.sunDir).applyQuaternion(_q.copy(cam.quaternion).invert());
    // reflections for the metal: a soft studio environment, as bright as the daylight around the player
    if (!this.scene.environment) {
      const pm = new THREE.PMREMGenerator(r);
      this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    }
    // through night vision the picture is amplified many times over, and the gun with it unless it is held
    // back: close, it shows dim, as it does through real tubes. Through thermal a gun is cool metal: dark.
    const optic = this.g.optic || 'off', ex = r.toneMappingExposure, base = this.g.exposure || 1;
    this.light(optic);
    RETICLE_NV.value = optic === 'off' ? 0 : 1;
    const mine = optic === 'nvg' ? base * 1.6 : optic === 'thermal' ? base * 0.35 : ex;
    this.g.post.u.vmGain.value = mine / ex;
    const disc = this.gun && this.gun.pipDisc;
    if (disc && disc.visible) this.renderPip(disc, ex, mine);
  }

  // Draw the world at the magnifier's zoom, only the square the lens covers on screen.
  renderPip(disc, exposure, mine) {
    const r = this.g.renderer, cam = this.g.camera, pc = this.pipCam, u = this.pipMat.userData.u;
    if (this.cam.aspect !== cam.aspect) { this.cam.aspect = cam.aspect; this.cam.updateProjectionMatrix(); }
    this.root.updateMatrixWorld(true); this.cam.updateMatrixWorld();
    r.getDrawingBufferSize(_sz); const W = _sz.x, H = _sz.y;
    disc.getWorldPosition(_a); disc.getWorldScale(_b);
    _c.set(1, 0, 0).applyQuaternion(this.cam.quaternion).multiplyScalar(_b.x).add(_a);
    _a.project(this.cam); _c.project(this.cam);
    const cx = (_a.x * 0.5 + 0.5) * W, cy = (_a.y * 0.5 + 0.5) * H, rad = Math.max(8, Math.abs(_c.x - _a.x) * 0.5 * W);
    // the picture's resolution: as sharp as the screen, within reason on a phone
    const n = Math.min(1024, Math.ceil(rad * 2 * Math.min(1, 900 / (rad * 2))));
    if (this.pipRT.width !== n) this.pipRT.setSize(n, n);
    const half = Math.tan(cam.fov * Math.PI / 360);
    pc.fov = Math.atan(half / this.pipZoom) * 360 / Math.PI; pc.aspect = W / H; pc.near = cam.near; pc.far = cam.far;
    pc.setViewOffset(W, H, cx - rad, H - cy - rad, rad * 2, rad * 2);
    pc.position.copy(cam.position); pc.quaternion.copy(cam.quaternion); pc.updateProjectionMatrix(); pc.updateMatrixWorld();
    pc.layers.mask = cam.layers.mask;
    const sh = this.g.sun.shadow.needsUpdate; this.g.sun.shadow.needsUpdate = false; // the shadows from this frame will do
    r.setRenderTarget(this.pipRT); r.clear(); r.render(this.g.scene, pc); r.setRenderTarget(null);
    this.g.sun.shadow.needsUpdate = sh;
    u.box.value.set((cx - rad) / W, (H - cy - rad) / H, rad * 2 / W, rad * 2 / H); u.res.value.set(W, H);
    u.ring.value = Math.tan(0.0115 * MAG) / half * H / 2; // the holo's ring, three times larger
    u.acog.value = this.pipAcog; u.retK.value = this.pipRet;
    u.px.value = Math.max(1, H / 900);
    u.gain.value = exposure / mine; // the picture keeps the world's exposure, not the gun's
  }
}

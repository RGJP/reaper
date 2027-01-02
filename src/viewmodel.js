// First-person view while aiming down sights: the gun and the player's arms, drawn over
// the world by their own small scene.
import { AMP, SHARED } from './shared.js';
import * as THREE from 'three';
import { watch } from './lod.js';
import { PHONE, detail } from './perf.js';
import { DIRECT, SHINE } from './look.js';
import { poolOff } from './poollight.js';
import { GLASS_LIGHT, Gun, HOLO_ON, RETICLE_NV } from './guns.js';
import { GLOVES, VIEW_HAND, WRIST, clothMaterial, handGeometry, liftFinger, openHand, sleeveGeometry, soldierMaterial, viewArms } from './body.js';
import { PLAYER_OUTFIT } from './character.js';
import { hasPart } from './sculpted.js';
import { clamp } from './util.js';
import { WEAPONS } from './weapons.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { dress } from './surface.js';

const FOV = 50;
const Y = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _sz = new THREE.Vector2();
const MAG = 3; // the MK18's magnifier

// What the magnifier's eyepiece shows: the world drawn again at three times the zoom, only inside the
// lens (gl_FragCoord picks the same spot of that picture as of the screen), with the holo's ring and dot
// magnified with it and the eyepiece's dark edge. Everything round the magnifier stays as it was.
// What nobody will see is not painted: a shape laid in the depth alone, right before the eye, ahead of everything else. One over what the
// eyepiece hides of the world (the lens itself, a hair smaller), one over the corners of its square picture that its round glass leaves out.
const blind = (geo, at) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ colorWrite: false, uniforms: { uAt: { value: new THREE.Matrix4() } }, vertexShader: `uniform mat4 uAt; void main() { ${at} }`, fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }' })); m.frustumCulled = m.visible = m.matrixAutoUpdate = false; m.renderOrder = -1e6; return m; };
function pipMaterial(map) {
  return new THREE.ShaderMaterial({
    defines: DIRECT ? { FINISHED: 1 } : {}, // (its picture has had its colours finished already)
    uniforms: { map: { value: map }, box: { value: new THREE.Vector4(0, 0, 1, 1) }, ring: { value: 30 }, px: { value: 1 }, part: { value: 1 }, gain: { value: 1 }, acog: { value: 0 }, retK: { value: 1 }, nv: RETICLE_NV, done: { value: 0 } },
    vertexShader: `varying vec2 vQ; void main() { vQ = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `#include <common>
      uniform sampler2D map; uniform vec4 box; uniform float ring, px, part, gain, acog, retK, nv, done; varying vec2 vQ;
      void main() {
        vec3 c = texture2D(map, (gl_FragCoord.xy - box.xy) / box.zw * part).rgb;
        #ifndef FINISHED
        if (done < 0.5) c *= gain;
        #endif
        float r = length(vQ);
        c *= 1.0 - smoothstep(0.8, 1.0, r); // the edge of the eyepiece falls off into its dark rim
        c *= mix(vec3(1.0), vec3(0.95, 0.98, 1.03), smoothstep(0.6, 0.95, r)); // its coating: a faint cool cast towards the edge, never light of its own (a dark night stays dark)
        vec2 d = gl_FragCoord.xy - (box.xy + box.zw * 0.5); float dl = length(d), lw = max(0.6 * px, ring * 0.042 - px * 0.5), tw = max(lw, ring * 0.05 - px * 0.5), dr = max(1.2 * px, ring * 0.085 - px * 0.5);
        float line = 1.0 - smoothstep(lw, lw + px, abs(dl - ring));
        float tick = (1.0 - smoothstep(tw, tw + px, min(abs(d.x), abs(d.y)))) * smoothstep(ring * 0.79 - px, ring * 0.79, dl) * (1.0 - smoothstep(ring * 1.25, ring * 1.25 + px, dl)); line *= smoothstep(tw + px, tw + 2.0 * px + ring * 0.03, min(abs(d.x), abs(d.y)));
        float dotc = 1.0 - smoothstep(dr, dr + px, dl);
        float on = max(max(line, tick), dotc), ink = 0.0;
        if (acog > 0.5) {
          // an ACOG-style reticle, sized to the eyepiece (R its radius): red bars out from a gap either side,
          // a red chevron at the centre, and below it a black post with the bullet-drop marks across it
          float R = box.z * 0.5, ax = abs(d.x), th = max(1.2 * px, R * 0.007);
          float bars = (1.0 - smoothstep(th, th + px, abs(d.y))) * step(R * 0.06, ax) * step(ax, R * 0.42);
          float cv = abs(d.y + ax * 0.9 + R * 0.006) ; // the chevron: an upside-down V, its tip on the aim point
          float chev = (1.0 - smoothstep(th, th + px, cv)) * step(ax, R * 0.035) * step(-R * 0.035, d.y);
          float post = (1.0 - smoothstep(th, th + px, ax)) * step(d.y, -R * 0.05);
          float drop = 0.0;
          for (int k = 1; k <= 4; k++) { float y = -R * (0.07 + 0.11 * float(k)), w = R * (0.07 - 0.012 * float(k));
            drop = max(drop, (1.0 - smoothstep(th, th + px, abs(d.y - y))) * step(ax, w)); }
          on = max(bars, chev); ink = max(post, drop);
        }
        on *= retK; ink *= retK; // the holo's ring only shows through the magnifier once the two line up
        gl_FragColor = vec4(c, 1.0);
        #ifndef FINISHED
        if (done < 0.5) { // (else its colours are the screen's own already: see pip)
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }
        #endif
        // the reticle on top, in the screen's own colours: lit red, never washed out; the etched marks black,
        // through night vision and thermal too (dark lines on a bright picture)
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.02), ink);
        #ifdef FINISHED
        const vec3 RED = vec3(0.933, 0.459, 0.357); // (what the finishing pass makes of the red below)
        #else
        const vec3 RED = vec3(1.0, 0.1, 0.06);
        #endif
        gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(RED, vec3(1.0, 0.94, 0.9), nv), on);
      }`,
  });
}

// The MK18's own ring, without the magnifier: the magnifier's to the same proportions and colour, only smaller. It is so
// small that the picture's own size, less than the screen's, would smear it: so once the sights are up it is drawn on the
// finished picture, in the screen's own pixels. R: the ring's radius in those.
const HOLO_R = 0.023;
function holoMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { mid: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2(1, 1) }, R: { value: 13 }, nv: RETICLE_NV },
    vertexShader: `uniform vec2 mid, size; uniform float R; void main() { gl_Position = vec4((mid + position.xy * ceil(R * 1.5 + 2.0)) / size * 2.0 - 1.0, 0.0, 1.0); }`,
    fragmentShader: `uniform vec2 mid; uniform float R, nv;
      float in_(float d) { return clamp(0.5 - d, 0.0, 1.0); } // how much of a pixel lies inside an edge d away
      void main() {
        vec2 d = abs(gl_FragCoord.xy - mid); float l = length(d), across = min(d.x, d.y), along = max(d.x, d.y);
        float hw = max(1.0, floor(R * 0.056 + 0.5)), ring = in_(abs(l - R) - max(R * 0.056, 0.75)) * in_(hw + max(1.0, R * 0.05) - across);
        float tick = in_(across - hw) * step(floor(R * 0.79), along) * in_(along - floor(R * 1.25 + 0.5)); // (edges on whole pixels)
        float on = max(max(ring, tick), in_(l - max(R * 0.07, 1.1)));
        gl_FragColor = vec4(mix(vec3(1.0, 0.43, 0.31), vec3(1.0, 0.94, 0.9), nv), on);
      }`,
  });
}

export class ViewModel {
  constructor(game) {
    this.g = game;
    this.scene = new THREE.Scene(); watch(this.scene);
    this.cam = new THREE.PerspectiveCamera(FOV, 1, 0.015, 10);
    this.hemi = new THREE.HemisphereLight('#d6ecff', '#7d8a68', 2.2); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1d6', 2.4); this.scene.add(this.sun, this.sun.target);
    this.fill = new THREE.DirectionalLight('#dfeaff', 1.1); this.fill.position.set(-0.4, 0.5, 1); this.scene.add(this.fill); // so the side facing us is never black
    this.day = { sky: this.hemi.color.clone(), ground: this.hemi.groundColor.clone(), sun: this.sun.color.clone() };
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.guns = new Map(); this.gun = null;

    // his own hands and arms, the very ones he is seen with from behind; put together from plain shapes only if his file did not come
    const own = hasPart('viewL') ? viewArms(PLAYER_OUTFIT.skin) : null, om = own && soldierMaterial('multicam');
    const hm = !own && dress(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }), 'leather', { tile: 0.2, depth: 2.2 }); // nylon and leather gloves
    const ag = !own && sleeveGeometry(); // wrist at the origin, elbow at -1
    const cg = new THREE.CylinderGeometry(0.036, 0.04, 0.06, 14), cm = new THREE.MeshPhongMaterial({ color: '#2b2b26', shininess: 10 });
    this.own = own; this.trig = 0; // (own.on: his hands closed on each gun: they go wherever the gun goes, to the hair)
    this.hands = [0, 1].map((i) => {
      if (own) { const hand = new THREE.Mesh(own.hands[i], om), arm = new THREE.Mesh(own.arms[i], om); hand.frustumCulled = arm.frustumCulled = false; this.scene.add(hand, arm); return { hand, arm, cuff: null, fresh: true, geo: hand.geometry }; }
      const hand = new THREE.Mesh(handGeometry(!!i), hm), arm = new THREE.Mesh(ag, clothMaterial()), cuff = new THREE.Mesh(cg, cm);
      this.scene.add(hand, arm, cuff);
      return { hand, arm, cuff, fresh: true, geo: hand.geometry };
    });

    // muzzle flame, on the end of the barrel only
    this.flame = new THREE.Group(); this.flame.visible = false; this.scene.add(this.flame);
    const fg = new THREE.LatheGeometry([[0, 0], [0.03, 0.03], [0.04, 0.07], [0.02, 0.14], [0, 0.22]].map(([x, y]) => new THREE.Vector2(x, y)), 7); fg.rotateX(-Math.PI / 2);
    for (const [color, opacity, s] of [[0xff9a3c, 0.5, 1], [0xffe9b0, 0.8, 0.55]]) {
      const m = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, ...SHINE, depthWrite: false }));
      m.scale.setScalar(s); this.flame.add(m);
    }
    this.flameT = 0;

    // ejected cases
    const casing = new THREE.CylinderGeometry(0.007, 0.007, 0.035, 8); casing.rotateX(Math.PI / 2);
    this.brass = new THREE.MeshPhongMaterial({ color: '#c9a253', specular: 0x998855, shininess: 60 });
    this.cases = [0, 1, 2, 3, 4].map(() => { const m = new THREE.Mesh(casing, this.brass); m.visible = false; this.scene.add(m); return { m, v: new THREE.Vector3(), t: 0 }; });
    this.ci = 0;

    this.kick = 0; this.kickV = 0; this.swayX = 0; this.swayY = 0; this.bob = 0; this.ejectIn = -1;
    // the magnifier's picture: a camera at three times the zoom, drawn into a small square behind the lens
    this.pipCam = new THREE.PerspectiveCamera(20, 1, 0.1, 3000);
    this.pipRT = this.g.post.glass(); // (a buffer of the world's own kind: for any other, a phone's driver makes everything ready all over again as it first comes into the lens)
    this.pipMat = pipMaterial(this.pipRT.texture);
    this.behind = blind(new THREE.CircleGeometry(0.98, 48), 'gl_Position = uAt * vec4(position, 1.0); gl_Position.z = -0.99999 * gl_Position.w;'); this.corners = blind(new THREE.RingGeometry(1.04, 1.6, 48, 1), 'gl_Position = vec4(position.xy, -0.99999, 1.0);'); this.g.scene.add(this.behind, this.corners);
    this.holo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), holoMaterial()); this.holo.frustumCulled = false; this.holoScene = new THREE.Scene(); this.holoScene.add(this.holo);
  }

  get active() { return this.g.player.fp && !this.g.player.scoped && !(this.g.film.down >= 1); }

  // Build every gun up front, so drawing one for the first time costs nothing.
  preload(ids, rarities) { for (const id of ids) for (let r = 0; r < rarities; r++) this.get(id, r); }
  get(id, rarity) {
    const k = id + rarity;
    let g = this.guns.get(k);
    if (!g) { g = new Gun(id, rarity); this.guns.set(k, g); this.root.add(g.group); g.group.visible = false; this.fit(id, g); }
    return g;
  }
  // What a gun has only in this view. Made with the gun, while the game loads: anything made at the moment the sights
  // first come up is built and compiled there and then, and the picture stalls.
  fit(id, gun) {
    const s = gun.spec;
    if (s.flipEye || s.pipEye) { // a disc in the eyepiece that shows the magnified world
      const e = s.flipEye || s.pipEye, d = (gun.pipDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), this.pipMat));
      d.position.set(e[0], e[1], e[2]); d.scale.setScalar(e[3]); d.renderOrder = 5; (s.flipEye ? gun.flipper : gun.pivot).add(d);
    }
  }
  // Everything this view will ever draw, drawn once for real (main.js warmUp): the reflections, every gun, hand and
  // flame, and the world through a scope's eyepiece.
  warm() {
    const keep = this.gun, z = this.pipZoom; this.pipZoom = this.pipZoom || 6;
    for (const g of this.guns.values()) if (g.pipDisc) { this.gun = g; g.pipDisc.visible = true; break; }
    this.pip(); this.render(); this.gun = keep; this.pipZoom = z;
  }
  // Is the holo's ring to go on the finished picture? Only with the sights fully up and nothing across the window.
  holoSharp() {
    const pl = this.g.player, gun = this.gun, on = !!(gun && gun.flipper && this.active && pl.adsT > 0.96 && pl.gunState.reload < 0 && !this.covered(gun) && !(this.g.post.dim > 0.05));
    HOLO_ON.value = on ? 0 : 1; if (gun && gun.holoLens) gun.holoLens.visible = !on && !pl.flip; return on; // (never the one for the other in the middle of a swing: they are not equally bright)
  }
  // Has the magnifier, swinging in or out, got as far as the ring?
  covered(gun) {
    const pl = this.g.player, d = gun.pipDisc; if (!d || !d.visible) return false; if (!pl.flip) return true;
    d.getWorldPosition(_a); _c.set(0, 0, -1).applyQuaternion(gun.pivot.getWorldQuaternion(_q)); return Math.hypot(_a.x / _a.z - _c.x / _c.z, _a.y / _a.z - _c.y / _c.z) < d.scale.x * 1.3 / -_a.z + HOLO_R * 1.3;
  }
  // (warm: only to have it made ready, wherever the gun is)
  drawHolo(warm = false) {
    const r = this.g.renderer, u = this.holo.material.uniforms, S = r.getDrawingBufferSize(u.size.value), k = S.y / 2 / Math.tan(FOV * Math.PI / 360);
    if (warm) _c.set(0, 0, -1); else _c.set(0, 0, -1).applyQuaternion(this.gun.pivot.getWorldQuaternion(_q)); // where the barrel points
    u.mid.value.set(Math.round(S.x / 2 - _c.x / _c.z * k), Math.round(S.y / 2 - _c.y / _c.z * k)); u.R.value = HOLO_R * k;
    const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.render(this.holoScene, this.cam); r.autoClear = ac;
  }

  fire(def, id) {
    if (def.tube) { this.kickV += 1.1; this.flameT = 0; return; } // (no brass; its fire is out in the world: at4.js)
    this.kickV += 1.5 + def.recoil * 0.55;
    const quiet = this.g.player.suppressed;
    this.flameT = quiet ? 0 : 0.035; // suppressed (all the player's guns): no flame at the muzzle
    this.flame.rotation.z = Math.random() * 6; this.flame.scale.setScalar(1.5 * (0.85 + Math.random() * 0.3) * (quiet ? 0.45 : 1));
    this.ejectIn = 0.02;
  }
  eject(gun) {
    if (this.g.player.under) return this.sink(gun);
    const c = this.cases[this.ci++ % this.cases.length];
    c.m.position.copy(gun.pivot.localToWorld(_a.set(...gun.spec.port)));
    c.v.set(1.5 + Math.random() * 0.6, 0.8 + Math.random() * 0.5, -0.15 - Math.random() * 0.25); c.t = 0.4; // out to the right and a little forward, never into the eye
    c.m.visible = true;
  }

  // Under water it does not fly out of the picture but hangs there and sinks: a real one, out in the world, from where the port is seen.
  sink(gun) {
    const g = this.g, cam = g.camera, c = g.effects.brass(), R = Math.random, p = gun.pivot.localToWorld(_a.set(...gun.spec.port)), k = Math.tan(cam.fov * Math.PI / 360) / Math.tan(this.cam.fov * Math.PI / 360);
    c.p.set(p.x * k, p.y * k, p.z).applyMatrix4(cam.matrixWorld);
    c.v.set(1.5 + R() * 0.6, 0.8 + R() * 0.5, -0.4 - R() * 0.3).applyQuaternion(cam.quaternion).addScaledVector(g.player.vel, 0.6); c.sea = g.player.level ?? 1e9;
  }

  update(dt, input) {
    const pl = this.g.player, held = pl.held();
    // recoil spring (in small steps, so it is stable at any frame rate), mouse sway, walking bob
    for (let i = 0; i < 4; i++) { const h = dt / 4; this.kickV += (-this.kick * 420 - this.kickV * 30) * h; this.kick = clamp(this.kick + this.kickV * h, -0.05, 0.14); }
    this.swayX += (clamp(input.dx * 0.0009, -0.02, 0.02) - this.swayX) * (1 - Math.exp(-9 * dt));
    this.swayY += (clamp(input.dy * 0.0009, -0.02, 0.02) - this.swayY) * (1 - Math.exp(-9 * dt));
    const speed = pl.riding ? 0 : pl.onGround ? Math.hypot(pl.vel.x, pl.vel.z) * (pl.wetArms ? 0.4 : 1) : 0; // (sat in a boat his hands are still, however fast it goes)
    this.bob += dt * (1.2 + speed * 1.9);
    this.flameT -= dt;
    if (!this.active || !held || held.kind !== 'weapon') { this.ejectIn = -1; if (this.gun) this.gun.group.visible = false; this.gun = null; return; }

    const gun = this.get(held.id, held.rarity);
    if (gun !== this.gun) { if (this.gun) this.gun.group.visible = false; this.gun = gun; gun.group.visible = true; for (const h of this.hands) h.fresh = true; }
    const s = gun.spec, st = pl.gunState;
    gun.magState = pl.magState(); gun.pose(st.reload, st.shot, st.empty);
    const def = WEAPONS[held.id];
    // the MK18's magnifier when it is swung in; a scope's eyepiece whenever it is up at the eye
    // (the magnifier's glass shows the zoomed world all the way through its swing, never a blank lens)
    if (gun.pipDisc) gun.pipDisc.visible = !!(def.pip || pl.magOn || pl.flip) && pl.adsT > 0.6 && st.reload < 0;
    this.pipZoom = def.pip || MAG; this.pipAcog = def.acog ? 1 : 0;
    this.pipRet = def.pip || !gun.flipper ? 1 : clamp(1 - Math.abs(gun.flipper.rotation.z) / 0.14, 0, 1);
    gun.setSuppressed(pl.suppressed);

    // The sight sits exactly on the view axis; sway only shifts it, so the dot stays true.
    const up = clamp((pl.adsT - 0.4) / 0.55, 0, 1), low = Math.max(1 - up * up * (3 - 2 * up), this.g.film.down);
    // aimed and standing still the gun is dead steady: no breathing bob and no lag from turning; walking
    // brings the sway back
    // with the magnifier swung in the eye sits back from it, so its eyepiece fills the view as a scope's does
    const magTo = pl.flip ? pl.flip.to : pl.magOn; // eased from the moment it starts to swing
    this.magK = (this.magK || 0) + ((s.magRelief && magTo ? 1 : 0) - (this.magK || 0)) * (1 - Math.exp(-12 * dt));
    // (through the magnifier every movement is twice the size: a trace of it is left. With time slowed, none at all)
    const calm = up * (1 - clamp((this.g.reflex.k - 0.1) / 0.9, 0, 1)), still = up * clamp(1 - speed / 1.5, 0, 1), loose = (1 - still) * (1 - calm) * (1 - 0.88 * this.magK * up);
    const amp = (0.0012 * (1 - up) + Math.min(speed, 6) * 0.0007) * loose;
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
    const H = this.own && !s.tube ? this.own.on(gun.id) : null; this.trig = clamp(this.trig + (st.shot < 0.25 ? dt / 0.05 : -dt / 0.2), 0, 1);
    for (let i = 0; i < 2; i++) {
      const h = this.hands[i], anchor = i ? gun.right : gun.left, first = h.fresh;
      const grip = H && H.W[i] && gun.home(i), wide = i && s.tube && this.own ? this.wide || (this.wide = openHand(GLOVES, 0.62)) : null; h.hand.geometry = grip ? H.shape(i ? 'right' : 'left', this.trig) : wide || h.geo; if (wide) liftFinger(wide, gun.lift || 0);
      anchor.getWorldPosition(h.hand.position); anchor.getWorldQuaternion(_q);
      if (h.fresh) { h.hand.quaternion.copy(_q); h.fresh = false; } else h.hand.quaternion.slerp(_q, 1 - Math.exp(-22 * dt));
      if (grip || s.tube) h.hand.quaternion.copy(_q);
      _a.set(i ? -WRIST[0] : WRIST[0], WRIST[1], WRIST[2]); if (this.own) _a.multiplyScalar(VIEW_HAND); if (wide) _a.copy(wide.userData.wrist); _a.applyQuaternion(h.hand.quaternion).add(h.hand.position); // wrist
      if (grip) { gun.pivot.getWorldPosition(h.hand.position); gun.pivot.getWorldQuaternion(h.hand.quaternion); _a.copy(H.W[i]).applyQuaternion(h.hand.quaternion).add(h.hand.position); }
      if (s.pistol) _b.set(i ? 0.15 : -0.17, -0.34, i ? -0.02 : -0.17); // the arm out in front for a pistol
      else _b.set(i ? 0.27 : -0.3, -0.44, i ? 0.02 : -0.12); // elbows down and out, ahead of the eye: a forearm never sweeps through the view
      if (s.pistol && !i && gun.racking) _b.lerp(_d.set(-0.52, -0.3, -0.24), gun.racking); // (and out to the side to work its slide, or it would hide the gun)
      if (s.tube && !i && gun.reloading) _b.lerp(_d.set(-0.3, -0.6, -0.42), work); // (reaching out to its mouth)
      _c.copy(_a).sub(_b); const len = Math.max(0.28, _c.length()); _c.normalize();
      if (!h.cuff) { // (never stretched: past the elbow the sleeve goes on, out of sight)
        // the back of the forearm goes round with the back of the hand, and never flips over where the two are nearly in line
        h.arm.position.copy(_a); _d.copy(_c).negate(); _e.set(grip && i ? 1 : 0, grip && i ? 0 : -1, 0).applyQuaternion(h.hand.quaternion); _e.addScaledVector(_d, -_e.dot(_d)); const k = _e.length();
        if (first) h.arm.quaternion.setFromUnitVectors(Y, _d); else h.arm.quaternion.premultiply(_q.setFromUnitVectors(_b.copy(Y).applyQuaternion(h.arm.quaternion), _d));
        if (k > 0.05) { _e.divideScalar(k); _q.setFromRotationMatrix(_m.makeBasis(_e, _d, _b.crossVectors(_e, _d))); h.arm.quaternion.slerp(_q, first ? 1 : (1 - Math.exp(-18 * dt)) * Math.min(1, k * 2)); }
        continue;
      }
      h.arm.position.copy(_a); h.arm.quaternion.setFromUnitVectors(Y, _c); h.arm.scale.set(1.15, len, 1.15); // loose sleeves, as on the body
      h.cuff.position.copy(_a).addScaledVector(_c, -0.012); h.cuff.quaternion.copy(h.arm.quaternion);
    }

    // muzzle flash and cases
    this.flame.visible = this.flameT > 0;
    if (this.flame.visible) gun.muzzle.getWorldPosition(this.flame.position);
    if (this.ejectIn >= 0) { this.ejectIn -= dt; if (this.ejectIn < 0) { this.ejectIn = -1; this.eject(gun); } }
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
    const day = optic !== 'off' ? 1 : clamp(((t.light ?? 1) - 0.1) / 0.9, 0, 1); let dark = 1 - day;
    let k = 0.16 + 0.84 * day; // moonlight is about a sixth of the daylight on the gun
    if (g.hemi && g.hemiBase !== undefined) k += Math.max(0, g.hemi.intensity - g.hemiBase) / 1.55 * dark; // parachute flares
    if (g.player.pool) k = Math.max(k, 0.16 + 0.4 * dark); // standing in a floodlight's pool
    if (dark > 0 && g.world.rooms) k = Math.max(k, 0.16 + 0.5 * dark * g.world.rooms.at(g.player.pos)); // in a lit room
    // down in the bunker there is no day, only its lamps while they burn and what comes in at its doors (in: how far he is out of the daylight, so that it does not change at a stroke)
    const p = g.player.pos, low = !!g.world.rooms && g.world.below(p); this.in = (this.in || 0) + ((low ? 1 : 0) - (this.in || 0)) * 0.07;
    if (low) { const l = Math.min(1, 0.75 * g.world.rooms.at(p) + 0.7 * g.world.rooms.spill(p) * (t.light ?? 1)); this.lamps = (this.lamps ?? l) + (l - (this.lamps ?? l)) * 0.12; }
    if (this.in > 0.01 && optic !== 'thermal') { k += ((optic === 'nvg' ? 0.2 + 0.5 * this.lamps : 0.05 + 0.6 * this.lamps) - k) * this.in; dark += (1 - dark) * this.in; }
    if (g.player.under && optic === 'off') { k *= 0.62; dark = Math.max(dark, 0.8); } // (the light down there, blue and dim)
    k = Math.min(k, 1); GLASS_LIGHT.value = k * k; // (what the sight's glass catches falls off faster still: the dark world is seen through it)
    if (this.flameT > 0) k = Math.min(1, k + 0.5 * dark); // the muzzle flash lights the gun for an instant
    this.hemi.intensity = 2.2 * k; this.sun.intensity = 2.4 * k; this.fill.intensity = 1.1 * k;
    this.hemi.color.copy(this.day.sky); this.hemi.groundColor.copy(this.day.ground); this.sun.color.copy(this.day.sun);
    if (dark > 0 && g.hemi && g.sun) {
      this.hemi.color.lerp(g.hemi.color, dark); this.hemi.groundColor.lerp(g.hemi.groundColor, dark); this.sun.color.lerp(g.sun.color, dark);
    }
    // reflections on the metal follow the same light
    const env = clamp((g.hemi ? g.hemi.intensity : 1) * 0.16, 0.02, 0.3);
    this.scene.environmentIntensity = env + (0.25 * k - env) * dark;
  }

  // reflections for the metal: a soft studio environment, as bright as the daylight around the player
  studio() {
    if (this.scene.environment) return; const pm = new THREE.PMREMGenerator(this.g.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
  }
  render() {
    const r = this.g.renderer, cam = this.g.camera;
    if (this.cam.aspect !== cam.aspect) { this.cam.aspect = cam.aspect; this.cam.updateProjectionMatrix(); }
    // light the gun from where the sun really is
    this.sun.position.copy(this.g.sunDir).applyQuaternion(_q.copy(cam.quaternion).invert());
    this.studio();
    // through night vision the picture is amplified many times over, and the gun with it unless it is held
    // back: close, it shows dim, as it does through real tubes. Through thermal a gun is cool metal: dark.
    const optic = this.g.optic || 'off', ex = r.toneMappingExposure, base = this.g.exposure || 1;
    this.light(optic);
    RETICLE_NV.value = optic === 'off' ? 0 : 1;
    { const b = optic === 'nvg' ? 0.09 : 1; if (this.brassK !== b) { this.brassK = b; this.brass.color.set('#c9a253').multiplyScalar(b); this.brass.specular.set(0x998855).multiplyScalar(b); } } // (as with the brass out in the world: main.js setOptic)
    const held = optic === 'nvg' ? 1.6 * Math.sqrt(this.g.gain || 1) : optic === 'thermal' ? 0.35 * Math.sqrt(this.g.gain || 1) : 1, amp = AMP.value;
    if (SHARED) { AMP.value = held; this.scene.environmentIntensity *= held; } else if (optic !== 'off') r.toneMappingExposure = base * held;
    this.pipMat.uniforms.gain.value = ex / r.toneMappingExposure; // the magnifier's picture keeps the world's exposure, not the gun's
    r.autoClear = false;
    r.clearDepth();
    poolOff(() => r.render(this.scene, this.cam));
    r.autoClear = true;
    r.toneMappingExposure = ex; AMP.value = amp;
  }

  // Draw the world at the magnifier's zoom, only the square the lens covers on screen. Before the frame itself is begun: in the
  // middle of it, a phone would have to put the whole half-made picture away in memory and fetch it back. True if there is one
  // (the shadows are then up to date: the frame need not see to them again).
  pip() {
    const disc = this.gun && this.gun.pipDisc; if (!disc || !disc.visible) return false;
    const r = this.g.renderer, cam = this.g.camera, pc = this.pipCam, u = this.pipMat.uniforms;
    if (this.cam.aspect !== cam.aspect) { this.cam.aspect = cam.aspect; this.cam.updateProjectionMatrix(); }
    this.root.updateMatrixWorld(true); this.cam.updateMatrixWorld();
    this.g.post.drawn(_sz); const W = _sz.x, H = _sz.y;
    disc.getWorldPosition(_a); disc.getWorldScale(_b);
    _c.set(1, 0, 0).applyQuaternion(this.cam.quaternion).multiplyScalar(_b.x).add(_a);
    _a.project(this.cam); _c.project(this.cam);
    const cx = (_a.x * 0.5 + 0.5) * W, cy = (_a.y * 0.5 + 0.5) * H, rad = Math.max(8, Math.abs(_c.x - _a.x) * 0.5 * W);
    // the picture's resolution: as sharp as the screen
    const n = Math.min(1024, Math.ceil(rad * 2 / 128) * 128), m = Math.min(n, Math.ceil(rad * 2)); // (in steps: a new size is a new buffer; and of that no more is drawn in than it takes)
    // Through goggles the world is drawn with its colours finished (post.js), so its picture in here is too, or the two would not match:
    // what is stone cold through a thermal sight came out grey in the lens.
    this.g.postOn(); const done = !DIRECT && !this.g.post.on /* (the Performance preset) */, rt = done ? this.pipFlat || (this.pipFlat = this.g.post.glass(true)) : this.pipRT; u.map.value = rt.texture; u.done.value = done ? 1 : 0;
    if (rt.width !== n) rt.setSize(n, n); rt.viewport.set(0, 0, m, m); u.part.value = m / n;
    const half = Math.tan(cam.fov * Math.PI / 360); this.pipAt = { x: _a.x, y: _a.y, r: rad * 2 / H, t: this.g.time }; // where on the screen, for what the HUD draws over it (recon.js)
    pc.fov = Math.atan(half / this.pipZoom) * 360 / Math.PI; pc.aspect = W / H; pc.near = cam.near; pc.far = cam.far;
    pc.setViewOffset(W, H, cx - rad, H - cy - rad, rad * 2, rad * 2);
    pc.position.copy(cam.position); pc.quaternion.copy(cam.quaternion); pc.updateProjectionMatrix(); pc.updateMatrixWorld();
    pc.layers.mask = cam.layers.mask;
    const prevRT = r.getRenderTarget(); this.g.post.tune(true, m, m); r.setRenderTarget(rt); r.clear(); this.corners.visible = true; r.render(this.g.scene, pc); this.corners.visible = false; r.setRenderTarget(prevRT);
    this.behind.material.uniforms.uAt.value.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse).multiply(disc.matrixWorld);
    u.box.value.set(cx - rad, cy - rad, rad * 2, rad * 2);
    u.ring.value = Math.tan(0.0115 * MAG) / half * H / 2; // the holo's ring, three times larger
    u.acog.value = this.pipAcog; u.retK.value = this.pipRet;
    u.px.value = Math.max(1, H / 900);
    return true;
  }
}

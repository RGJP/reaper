// Swimming. Over the waist in water a man lies forward onto it and swims, breaststroke; back in water below the waist his
// feet find the bottom and he stands up out of it. The change is one movement: his hips stay at about the height they were,
// while his legs come up behind him or go down under him. (How it looks is in character.js, swimPose.)
import * as THREE from 'three';
import { STEP } from './physics.js';
import { clamp, damp, lerp } from './util.js';

const FLOAT = 0.5; // how far under the surface the bottom of a man afloat is
const IN = 1.1, OUT = 0.93; // water over the waist to start, a little under it to stand: nothing flickers in between
const LOW = 1.1; // his feet at the start of it, below the surface
export const SWIM = { easy: 2.6, hard: 3.9, push: 5.5 }; // m/s, m/s, m/s each second
const smooth = (k) => k * k * (3 - 2 * k), bump = (x, a, b) => (x > a && x < b ? Math.sin((x - a) / (b - a) * Math.PI) ** 2 : 0);

// He surges on the pull and again, harder, on the kick, and slows in the glide.
export const surge = (p) => 0.8 + 0.42 * bump(p, 0.3, 0.62) + 0.62 * bump(p, 0.64, 0.98);

// how far into swimming he is, 0 on his feet to 1 afloat
export const afloat = (a) => (a.swimK > 0 ? smooth(a.swimK) : 0);
export function endSwim(a) { a.swimming = a.diving = a.under = false; a.swimK = a.tilt = 0; }

// Is he swimming? Asked every frame before he is moved; true for as long as the water has hold of him.
export function checkSwim(a, W, P) {
  const level = W.waterLevel(a.pos.x, a.pos.z, a.pos.y);
  if (level === -Infinity) { if (a.swimK > 0 || a.swimming) endSwim(a); return false; }
  if (!a.diving && roofed(a, W, level)) { a.swimming = a.diving = true; a.swimK = Math.max(a.swimK || 0, 0.6); a.duck = 0; a.sink = a.sinkV = 0; a.stroke = a.stroke || 0; a.swimGo = a.swimGo || 0; } // (the last of the air under a ceiling)
  const deep = (a.deep = level - P.groundAt(a.pos.x, a.pos.z, (a.diving ? a.pos.y : Math.max(a.pos.y, level - FLOAT)) + STEP * 0.5, 0.2)); a.level = level;
  if (a.diving) return true;
  if (a.swimming) { if (deep < OUT) a.swimming = false; } else if (deep > IN && a.pos.y < level - IN + 0.12) {
    a.swimming = true;
    if (!(a.swimK > 0)) { a.swimK = 0; a.stroke = 0.2; a.swimGo = 0; a.sink = level - LOW - a.pos.y; a.sinkV = clamp(-a.vel.y * 0.6, 0, 7); } // (jumped in: he goes under by as much as he fell, and comes up)
  }
  return a.swimming || a.swimK > 0;
}

// Lying along in the water he is a couple of metres long, and none of it goes into anything: his head and shoulders, his hands as far
// ahead as they are reaching, his feet. Each is a ball, and what pushes one of them back pushes all of him. e: how far down he is lying.
const _p = new THREE.Vector3(), _d = new THREE.Vector3();
const PARTS = [[0.4, 0.3], [0, 0.2], [-0.95, 0.24]]; // how far ahead of his hips, how big (the hands' reach goes by the stroke)
export function clearBody(a, dt, W, P, e = 1) {
  const f = a.bodyYaw ?? a.yaw, fx = -Math.sin(f), fz = -Math.cos(f), t = a.tilt || 0, c = Math.cos(t), s = Math.sin(t), dive = a.diving, low = dive ? -Infinity : a.pos.y + STEP;
  _d.set(0, 0, 0);
  for (let it = 0; it < 2; it++) for (let i = 0; i < 3; i++) {
    const l = (i === 1 ? lerp(0.6, 0.95, a.swimGo || 0) : PARTS[i][0]) * e, u = 0.42 * c + l * s, h = l * c - 0.42 * s, x = a.pos.x + _d.x + fx * h, y = a.pos.y + _d.y + u, z = a.pos.z + _d.z + fz * h;
    _p.set(x, y, z); P.clearBall(_p, PARTS[i][1], low); if (dive && W.berth && W.berth.near) W.berth.clearHulls(_p, PARTS[i][1]);
    _d.x += _p.x - x; _d.z += _p.z - z; if (dive) _d.y += _p.y - y;
  }
  const l = _d.length(); if (l < 1e-5) return;
  const k = Math.min(1, (6 * dt + 0.01) / l); a.pos.addScaledVector(_d, k); // (eased out of it, if he has turned into something: never a jump)
  _d.divideScalar(l); const into = a.vel.x * _d.x + a.vel.y * _d.y + a.vel.z * _d.z; if (into < 0) a.vel.addScaledVector(_d, -into); // and he slides along it
  P.resolveH(a);
}

// The same for a man lying on the ground: his head, his hands with the gun, his boots. What he can crawl over is not in the way.
const FLAT = [[0.5, 0.26, 0.32], [0.86, 0.16, 0.22], [-0.82, 0.16, 0.16]]; // how far ahead, how big, how high
export function clearFlat(a, dt, P) {
  const fx = -Math.sin(a.bodyYaw), fz = -Math.cos(a.bodyYaw); _d.set(0, 0, 0);
  for (const [l, r, h] of FLAT) { const x = a.pos.x + _d.x + fx * l, z = a.pos.z + _d.z + fz * l; _p.set(x, a.pos.y + h, z); P.clearBall(_p, r, Math.max(a.pos.y + STEP, P.world.brim(a.pos.x, a.pos.z, a.pos.y) + 0.35)); _d.x += _p.x - x; _d.z += _p.z - z; }
  const l = _d.length(); if (l < 1e-5) return;
  a.pos.addScaledVector(_d, Math.min(1, (3 * dt + 0.01) / l)); _d.divideScalar(l); const into = a.vel.x * _d.x + a.vel.z * _d.z; if (into < 0) { a.vel.x -= _d.x * into; a.vel.z -= _d.z * into; }
  P.resolveH(a);
}

// Move him through the water. going: he is asked to swim somewhere, hard: as fast as he can. Returns 'pull' or 'kick' on
// the frame one begins, for the sound of it.
export function moveSwim(a, dt, W, P, going, hard) {
  a.swimK = clamp(a.swimK + (a.swimming ? dt / 0.85 : -dt / 0.75), 0, 1);
  const e = smooth(a.swimK), was = a.stroke;
  a.swimGo = damp(a.swimGo, going ? 1 : 0, 3.2, dt);
  a.stroke = (a.stroke + dt * lerp(0.36, hard ? 1.12 : 0.8, a.swimGo)) % 1; a.tilt = damp(a.tilt || 0, 0, 5, dt);
  a.height = lerp(1.8, 0.75, e); a.vel.y = 0; a.onGround = true;
  P.moveCharacter(a, dt); if (e > 0.5) clearBody(a, dt, W, P, e);
  const level = W.waterLevel(a.pos.x, a.pos.z, a.pos.y); if (level === -Infinity) { endSwim(a); return null; }
  const ground = P.groundAt(a.pos.x, a.pos.z, Math.max(a.pos.y, level - FLOAT) + STEP * 0.5, 0.2);
  // under by how much he fell, and back up like a cork, slowly
  const h = Math.min(dt, 0.04); a.sinkV += (-10 * a.sink - 6.3 * a.sinkV) * h; a.sink += a.sinkV * h;
  const bob = Math.sin((W.time || 0) * 1.5 + a.pos.x * 0.36 + a.pos.z * 0.17) * 0.03 * smooth(clamp((level - ground - 1) / 1.5, 0, 1));
  a.pos.y = Math.max(ground, lerp(Math.max(ground, level - LOW), level - FLOAT + bob, e) - a.sink);
  a.onGround = true; // (nothing is falling)
  if (a.swimK <= 0 && !a.swimming) endSwim(a);
  if (a.swimGo > 0.4 && e > 0.6) { if (was < 0.32 && a.stroke >= 0.32) return 'pull'; if (was < 0.68 && a.stroke >= 0.68) return 'kick'; }
  return null;
}

// ---- Under water ----
// Down from the surface head first, and from then on he swims wherever he is looking. He stays at the depth he is at when he
// stops, keeps off the bottom, and is back on the surface when he swims up to it.
const DIVE = 1.7, SHALLOW = 1.45, OFF = 0.3; // water it takes to go under, less than this puts him back up, how far off the bottom he keeps
export const canDive = (a) => a.swimming && !a.diving && a.swimK > 0.5 && a.deep > DIVE;
export function startDive(a) { a.diving = true; a.duck = 0.75; a.vel.y = clamp(-(a.sinkV || 0), -3, 1); }
const roofed = (a, W, level) => !!W.lab && W.lab.roofed(a, level); // water up to the ceiling over him: there is no surface to come up to
function surface(a, top) { a.diving = a.under = false; a.sink = top - a.pos.y; a.sinkV = clamp(-a.vel.y, -2.5, 2.5); a.vel.y = 0; }

// dir: which way he wants to go, of length 1 or 0; down, up: the buttons held for straight down or up.
export function moveDive(a, dt, W, P, dir, hard, down, up) {
  const was = a.stroke, v = a.vel, busy = dir.lengthSq() > 0.01 || a.duck > 0 || down || up, speed = (hard ? SWIM.hard : SWIM.easy) * surge(a.stroke);
  a.swimK = clamp(a.swimK + dt / 0.85, 0, 1); a.swimGo = damp(a.swimGo, busy ? 1 : 0, 3.2, dt); a.stroke = (a.stroke + dt * lerp(0.36, hard ? 1.12 : 0.8, a.swimGo)) % 1;
  let ty = dir.y * speed; const ducking = a.duck > 0;
  if (ducking) { a.duck -= dt; ty = Math.min(ty, -2.4); }
  if (down) ty = Math.min(ty, -2.2); else if (up) ty = Math.max(ty, 2.2);
  const top = a.level - FLOAT, clear = a.pos.y - (a.level - a.deep) - OFF, below = top - a.pos.y;
  if (!ducking && ty < 0.25 && below < 0.65) ty = Math.min(ty, (below - 0.65) * 2); // under is under: he comes up only if he means to
  ty = Math.max(ty, -clear * 3); // and the bottom is eased up to
  const dx = dir.x * speed - v.x, dy = ty - v.y, dz = dir.z * speed - v.z, d = Math.hypot(dx, dy, dz), k = d > 1e-4 ? Math.min(1, SWIM.push * (ducking ? 1.6 : 1) * dt / d) : 0;
  v.x += dx * k; v.y += dy * k; v.z += dz * k;
  a.height = 0.75; a.onGround = false; P.moveCharacter(a, dt); clearBody(a, dt, W, P); a.onGround = true; // (nothing is falling)
  const hs = Math.hypot(v.x, v.z), sp = Math.hypot(hs, v.y);
  a.tilt = damp(a.tilt || 0, Math.atan2(v.y, Math.max(hs, 0.05)) * clamp((sp - 0.15) / 0.9, 0, 1) * 0.92, 5, dt);
  const level = W.waterLevel(a.pos.x, a.pos.z, a.pos.y); if (level === -Infinity) { endSwim(a); return null; }
  a.level = level; const now = level - FLOAT - a.pos.y;
  if ((a.duck <= 0 && now < 0.12) || (a.duck <= 0 && a.deep < SHALLOW)) if (!roofed(a, W, level)) { surface(a, level - FLOAT); return 'up'; }
  if (!a.under && now > 0.35) { a.under = true; return 'down'; }
  if (a.swimGo > 0.4) { if (was < 0.32 && a.stroke >= 0.32) return 'pull'; if (was < 0.68 && a.stroke >= 0.68) return 'kick'; }
  return null;
}

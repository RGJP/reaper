// Swimming. Over the waist in water a man lies forward onto it and swims, breaststroke; back in water below the waist his
// feet find the bottom and he stands up out of it. The change is one movement: his hips stay at about the height they were,
// while his legs come up behind him or go down under him. (How it looks is in character.js, swimPose.)
import { STEP } from './physics.js';
import { clamp, damp, lerp } from './util.js';

const FLOAT = 0.5; // how far under the surface the bottom of a man afloat is
const IN = 1.1, OUT = 0.93; // water over the waist to start, a little under it to stand: nothing flickers in between
const LOW = 1.1; // his feet at the start of it, below the surface
export const SWIM = { easy: 1.3, hard: 1.95, push: 3 }; // m/s, m/s, m/s each second
const smooth = (k) => k * k * (3 - 2 * k), bump = (x, a, b) => (x > a && x < b ? Math.sin((x - a) / (b - a) * Math.PI) ** 2 : 0);

// He surges on the pull and again, harder, on the kick, and slows in the glide.
export const surge = (p) => 0.8 + 0.42 * bump(p, 0.3, 0.62) + 0.62 * bump(p, 0.64, 0.98);

// how far into swimming he is, 0 on his feet to 1 afloat
export const afloat = (a) => (a.swimK > 0 ? smooth(a.swimK) : 0);
export function endSwim(a) { a.swimming = false; a.swimK = 0; }

// Is he swimming? Asked every frame before he is moved; true for as long as the water has hold of him.
export function checkSwim(a, W, P) {
  const level = W.waterLevel(a.pos.x, a.pos.z);
  if (level === -Infinity) { if (a.swimK > 0 || a.swimming) endSwim(a); return false; }
  const deep = (a.deep = level - P.groundAt(a.pos.x, a.pos.z, Math.max(a.pos.y, level - FLOAT) + STEP * 0.5, 0.2));
  if (a.swimming) { if (deep < OUT) a.swimming = false; } else if (deep > IN && a.pos.y < level - IN + 0.12) {
    a.swimming = true;
    if (!(a.swimK > 0)) { a.swimK = 0; a.stroke = 0.2; a.swimGo = 0; a.sink = level - LOW - a.pos.y; a.sinkV = clamp(-a.vel.y * 0.6, 0, 7); } // (jumped in: he goes under by as much as he fell, and comes up)
  }
  return a.swimming || a.swimK > 0;
}

// Move him through the water. going: he is asked to swim somewhere, hard: as fast as he can. Returns 'pull' or 'kick' on
// the frame one begins, for the sound of it.
export function moveSwim(a, dt, W, P, going, hard) {
  a.swimK = clamp(a.swimK + (a.swimming ? dt / 0.85 : -dt / 0.75), 0, 1);
  const e = smooth(a.swimK), was = a.stroke;
  a.swimGo = damp(a.swimGo, going ? 1 : 0, 3.2, dt);
  a.stroke = (a.stroke + dt * lerp(0.36, hard ? 0.74 : 0.52, a.swimGo)) % 1;
  a.height = lerp(1.8, 0.75, e); a.vel.y = 0; a.onGround = true;
  P.moveCharacter(a, dt);
  const level = W.waterLevel(a.pos.x, a.pos.z); if (level === -Infinity) { endSwim(a); return null; }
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

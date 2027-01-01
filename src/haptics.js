// Vibration, on phones that have it (Chrome on Android); nothing anywhere else. Short and sparing:
// a tick for each shot, a thump when hit, a rumble for a blast close by.
const ok = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
let on = true, busy = 0, busyPri = 0;
const lastBy = {};
// Each pulse is sent at its own length and ends by itself. (Never a long one to be stopped early: the Pixel 10 does not stop, it
// drones on. Where touch feedback is off in the phone's settings Android may drop pulses this short; that is for the phone's owner to set.)
// None is shorter than a phone's motor needs to be felt.
const LEAST = 24;
function play(p) {
  const l = (Array.isArray(p) ? p : [p]).map((ms, i) => (i % 2 ? ms : Math.max(LEAST, ms)));
  try { navigator.vibrate(l); } catch (e) { /* not allowed yet (no touch so far): never mind */ }
  return l.reduce((x, y) => x + y, 0);
}
export function setHaptics(v) { on = !!v; }
let pad = null; export function setRumble(p) { pad = p; } // a controller in use shakes instead (pad.js): on(), can() and play(pattern, kind, pri), which says how long
// p: milliseconds, or a pattern. gap: the least time (s) between two of the same kind, so nothing drones.
// pri: a stronger pulse (being hit, a blast) plays out; a weaker one (a shot's tick) doesn't cut it short.
export function buzz(p, { gap = 0, kind = 'x', pri = 1 } = {}) {
  const own = pad && pad.on() && (pad.can() || !ok); if (!on || !ok && !own) return;
  const now = performance.now();
  if (now - (lastBy[kind] ?? -1e9) < gap * 1000) return;
  if (now < busy && pri < busyPri) return;
  lastBy[kind] = now;
  busyPri = pri; busy = now + (own ? pad.play(p, kind, pri) : play(p));
}

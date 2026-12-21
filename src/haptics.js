// Vibration, on phones that have it (Chrome on Android); nothing anywhere else. Short and sparing:
// a tick for each shot, a thump when hit, a rumble for a blast close by.
const ok = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
let on = true, busy = 0, busyPri = 0;
const lastBy = {};
export function setHaptics(v) { on = !!v; }
// p: milliseconds, or a pattern. gap: the least time (s) between two of the same kind, so nothing drones.
// pri: a stronger pulse (being hit, a blast) plays out; a weaker one (a shot's tick) doesn't cut it short.
export function buzz(p, { gap = 0, kind = 'x', pri = 1 } = {}) {
  if (!ok || !on) return;
  const now = performance.now();
  if (now - (lastBy[kind] ?? -1e9) < gap * 1000) return;
  if (now < busy && pri < busyPri) return;
  lastBy[kind] = now;
  busy = now + (Array.isArray(p) ? p.reduce((a, b) => a + b, 0) : p); busyPri = pri;
  try { navigator.vibrate(p); } catch (e) { /* not allowed yet (no touch so far): never mind */ }
}

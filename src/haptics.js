// Vibration, on phones that have it (Chrome on Android); nothing anywhere else. Short and sparing:
// a tick for each shot, a thump when hit, a rumble for a blast close by.
const ok = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
let on = true, busy = 0, busyPri = 0;
const lastBy = {};
// Android takes a page's vibration of up to a second for touch feedback, and drops it where that is turned off in the phone's
// settings, whatever its media vibration is set to. A longer one it plays: so each pulse is begun as a long one and stopped
// when its time is up. And none shorter than a phone's motor needs to be felt at all.
const LONG = 1200, LEAST = 24; let due = [];
const send = (ms) => { try { navigator.vibrate(ms); } catch (e) { /* not allowed yet (no touch so far): never mind */ } };
function play(p) {
  for (const t of due) clearTimeout(t); due = []; let at = 0;
  (Array.isArray(p) ? p : [p]).forEach((ms, i) => {
    if (i % 2) { at += ms; return; } // (a pause)
    if (at) due.push(setTimeout(send, at, LONG)); else send(LONG);
    at += Math.max(LEAST, ms); due.push(setTimeout(send, at, 0));
  });
  return at;
}
export function setHaptics(v) { on = !!v; if (!on && due.length) { for (const t of due) clearTimeout(t); due = []; if (ok) send(0); } }
// p: milliseconds, or a pattern. gap: the least time (s) between two of the same kind, so nothing drones.
// pri: a stronger pulse (being hit, a blast) plays out; a weaker one (a shot's tick) doesn't cut it short.
export function buzz(p, { gap = 0, kind = 'x', pri = 1 } = {}) {
  if (!ok || !on) return;
  const now = performance.now();
  if (now - (lastBy[kind] ?? -1e9) < gap * 1000) return;
  if (now < busy && pri < busyPri) return;
  lastBy[kind] = now;
  busyPri = pri; busy = now + play(p);
}

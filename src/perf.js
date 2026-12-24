// The frame-rate guard: a locked 60 comes before the picture. Two things can be given up, a step at a time: sharpness
// (`res`, how much of the frame buffer is drawn in: takes effect at once, nothing is made anew) when the graphics chip is
// what is slow, and work (how far one sees, grass, small shapes, how often shadows move) when it is the processor.
export const PHONE = typeof document !== 'undefined' && document.documentElement.classList.contains('touch');

// What the drawing code reads: res, of each side of the picture; grass, share of the tufts; slop, how many times more a
// simpler shape may stray from the real one than it may at best (lod.js).
// top: the sharpest it has been so far, which is what the buffers are made for (post.js).
export const detail = { res: 1, top: 1, grass: 1, slop: 1 };

const RES = PHONE ? [1, 0.92, 0.84, 0.76, 0.69, 0.63, 0.57, 0.51, 0.45, 0.4] : [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52]; // (a phone begins part of the way down, and works its way up to all of its pixels if it can: see begin)
const WORK = PHONE ? [
  { view: 1, shadow: 2, grass: 0.75, slop: 1.8 },
  { view: 0.86, shadow: 3, grass: 0.6, slop: 2.4 },
  { view: 0.74, shadow: 4, grass: 0.45, slop: 3 },
  { view: 0.62, shadow: 6, grass: 0.3, slop: 4 },
] : [
  { view: 1, shadow: 2, grass: 1, slop: 1 },
  { view: 0.85, shadow: 3, grass: 0.75, slop: 1.6 },
  { view: 0.7, shadow: 5, grass: 0.5, slop: 2.4 },
  { view: 0.55, shadow: 8, grass: 0.3, slop: 3.5 },
];
const LESS = PHONE ? [0, 2, 3] : [0, 0, 0]; // (to begin with: what turns out not to be needed is given back)
const WINDOW = 45;   // frames looked back on
const MISSES = 3;    // late ones among them that mean it is too much (one or two are only hitches)
const WAIT = 45;     // smooth seconds before trying one step up again; four times as long each time that turns out too much, as finding out costs frames
const QUICK = 6;     // the same on a device not yet known, until the first step that is too much
const KEY = 'reaper-pace2';

export class Perf {
  constructor(onChange) { this.onChange = onChange; this.late = new Float32Array(WINDOW); this.mode = 0; this.begin = 0; this.reset(); }
  // What is being looked through: 0 the bare eye, 1 the sights, 2 a magnifier (the world drawn twice). Each is drawn so many
  // steps less sharp than the first, from its first frame on; and if that is not enough it is that number that grows.
  aim(mode) { if (mode === this.mode) return; this.mode = mode; this.late.fill(0); this.misses = 0; this.put(); }
  get sharp() { return Math.min(RES.length - 1, this.res + this.less[this.mode]); }
  // begin: the step an unknown device starts from. fresh: forget what this device was found to manage (the graphics setting has changed)
  reset(fresh = false, begin = this.begin) {
    this.begin = begin;
    let s = null; if (fresh) localStorage.removeItem(KEY); else try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* none kept */ }
    const at = (v, n) => (Number.isInteger(v) && v > 0 && v < n ? v - 1 : 0);
    // (one step above where it ended last time, which may have been a hot phone)
    this.res = s ? at(s.res, RES.length) : begin; this.work = at(s && s.work, WORK.length);
    this.less = LESS.map((n, i) => { const v = s && s.less && s.less[i]; return Number.isInteger(v) && v >= 0 && v < RES.length ? v : n; });
    this.wait = s && s.known ? WAIT : QUICK; this.known = !!(s && s.known); this.top = this.res; this.raisedAt = -99; this.clock = 0; this.cpu = 5; this.clear(60); this.put();
  }
  get cur() { return WORK[this.work]; }
  put() { this.top = Math.min(this.top, this.sharp); detail.top = PHONE ? RES[this.top] : 1; detail.res = RES[this.sharp]; detail.grass = this.cur.grass; detail.slop = this.cur.slop; }
  clear(hold) { this.late.fill(0); this.i = 0; this.misses = 0; this.smooth = 0; this.hold = hold; }

  // dt: seconds since the last frame; due: what it should have been, in ms; cpu: ms of our own work in the last one
  frame(dt, due, cpu) {
    if (dt > 0.25) { this.clear(20); return; } // away, or something loading
    this.clock += dt; this.cpu += (cpu - this.cpu) * 0.08;
    if (this.hold > 0) { this.hold--; return; } // settling after a change
    const j = this.i++ % WINDOW, l = dt * 1000 > due * 1.4 ? dt * 1000 / due : 0; this.misses += (l ? 1 : 0) - (this.late[j] ? 1 : 0); this.late[j] = l; // (late: by how many times)
    this.smooth = l ? 0 : this.smooth + dt;
    if (this.misses >= MISSES) this.lower(due);
    else if (this.smooth > this.wait) this.raise(due);
  }
  lower(due) {
    this.known = true; this.wait = Math.max(WAIT, this.wait);
    if (this.clock - this.raisedAt < 10) this.wait = Math.min(1800, this.wait * 4); // that step up was too much
    const mine = this.cpu > due * 0.6, by = this.late.reduce((a, b) => a + b, 0) / this.misses, n = by > 2.3 ? 3 : this.streak() ? 2 : 1, can = { res: this.sharp < RES.length - 1, work: this.work < WORK.length - 1 };
    const k = (mine ? can.work : !can.res) ? 'work' : 'res'; if (!can[k]) { this.clear(60); return; }
    if (k === 'work') this.work = Math.min(WORK.length - 1, this.work + 1);
    else { const to = Math.min(RES.length - 1, this.sharp + n); if (this.mode) this.less[this.mode] = to - this.res; else this.res = to; }
    this.changed();
  }
  // the last three frames all late: not a matter of a few pixels
  streak() { for (let q = 1; q <= 3; q++) if (!this.late[(this.i - q + WINDOW) % WINDOW]) return false; return true; }
  raise(due) {
    if (this.mode && this.less[this.mode] > 0) { this.less[this.mode]--; this.raisedAt = this.clock; this.changed(); return; }
    const k = this.work > 0 && (this.cpu < due * 0.45 || !this.res) ? 'work' : this.res > 0 ? 'res' : null;
    if (!k) { this.smooth = 0; return; }
    this[k]--; this.raisedAt = this.clock; this.changed();
  }
  changed() {
    this.clear(5); this.put(); try { localStorage.setItem(KEY, JSON.stringify({ res: this.res, work: this.work, less: this.less, known: this.known })); } catch (e) { /* not kept */ }
    this.onChange();
  }
}

// When to draw. A 120 Hz screen asks for a frame twice as often as the game means to make one: every other is let go by, so
// that they come evenly, and the phone stays cool enough to keep it up. (A 90 Hz screen gets its 90: 60 does not go into it.)
export class Beat {
  constructor() { this.gaps = new Float32Array(30).fill(1000 / 60); this.i = 0; this.at = this.last = 0; this.due = 1000 / 60; }
  // t: the time the browser gives the frame, in ms; rest: 2 for half the rate (paused). True if this one is to be drawn
  tick(t, rest = 1) {
    const g = t - this.at; this.at = t; if (g > 3) this.gaps[this.i++ % 30] = g;
    let m = 1000 / 60; for (const q of this.gaps) if (q < m) m = q; // from one refresh of the screen to the next
    this.due = Math.max(1, Math.floor(1000 / 60 / m + 0.15)) * m;
    if (t - this.last < this.due * rest - m * 0.5) return false;
    this.last = t; return true;
  }
}

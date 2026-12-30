// The frame-rate guard: 60 frames a second, whatever happens. Sharpness (`res`, how much of the frame buffer is drawn in) is all of it;
// a tenth less, which nobody sees on a phone, the moment 60 is missed (SMOOTH), and SOFT of it under SLOW: never anything lower. What else can be given up, a step at a time, is work: how far one sees, grass, how often shadows move.
export const PHONE = typeof document !== 'undefined' && document.documentElement.classList.contains('touch');

// What the drawing code reads: res, of each side of the picture; grass, share of the tufts; slop, how many times more a
// simpler shape may stray from the real one than it may at best (lod.js).
// top: the sharpest it has been so far, which is what the buffers are made for (post.js).
export const detail = { res: 1, top: 1, grass: 1, slop: 1 };

const RES = [1]; // (the guard's own steps: only the one. See pace for the other)
const SMOOTH = 57, SLOW = 40, KEEN = 0.9, SOFT = 0.8, FINE = 58.5; // under SMOOTH: KEEN; under SLOW: SOFT; at FINE or better for a while: back up, a step at a time
const SPAN = 0.5, BACK = 4; // seconds each count of frames takes; how long it has to run well first (twice as long each time that was too soon)
const WORK = PHONE ? [
  { view: 1, shadow: 2, grass: 0.56, slop: 1.8 },
  { view: 0.86, shadow: 3, grass: 0.46, slop: 1.8 },
  { view: 0.74, shadow: 4, grass: 0.36, slop: 1.8 },
  { view: 0.62, shadow: 6, grass: 0.26, slop: 1.8 },
] : [
  { view: 1, shadow: 2, grass: 0.75, slop: 1 },
  { view: 0.85, shadow: 3, grass: 0.6, slop: 1.6 },
  { view: 0.7, shadow: 5, grass: 0.42, slop: 2.4 },
  { view: 0.55, shadow: 8, grass: 0.3, slop: 3.5 },
];
const LESS = [0, 0, 0];
const WINDOW = 45;   // frames looked back on
const MISSES = 3;    // late ones among them that mean it is too much (one or two are only hitches)
const WAIT = 45;     // smooth seconds before trying one step up again; four times as long each time that turns out too much, as finding out costs frames
const QUICK = 6;     // the same on a device not yet known, until the first step that is too much
const KEY = 'reaper-pace4';

export class Perf {
  constructor(onChange) { this.onChange = onChange; this.late = new Float32Array(WINDOW); this.mode = 0; this.begin = 0; this.soft = 0; this.spanT = this.spanN = this.well = 0; this.back = BACK; this.sharpAt = -99; this.reset(); }
  // What is being looked through: 0 the bare eye, 1 the sights, 2 a magnifier (the world drawn twice). Each is drawn so many
  // steps less sharp than the first, from its first frame on; and if that is not enough it is that number that grows.
  aim(mode) { if (mode === this.mode) return; this.mode = mode; this.late.fill(0); this.misses = 0; this.put(); }
  get sharp() { return Math.min(RES.length - 1, this.res + this.less[this.mode]); }
  // begin: the step an unknown device starts from. fresh: forget what this device was found to manage (the graphics setting has changed)
  reset(fresh = false, begin = this.begin) {
    this.begin = begin;
    let s = null; try { if (fresh) localStorage.removeItem(KEY); else s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* none kept */ }
    const at = (v, n) => (Number.isInteger(v) && v > 0 && v < n ? v - 1 : 0);
    // (one step above where it ended last time, which may have been a hot phone)
    this.res = s ? at(s.res, RES.length) : begin; this.work = at(s && s.work, WORK.length);
    this.less = LESS.map((n, i) => { const v = s && s.less && s.less[i]; return Number.isInteger(v) && v >= 0 && v < RES.length ? v : n; });
    this.wait = s && s.known ? WAIT : QUICK; this.known = !!(s && s.known); this.top = this.res; this.raisedAt = -99; this.clock = 0; this.cpu = 5; this.clear(60); this.put();
  }
  get cur() { return WORK[this.work]; }
  put() { this.top = Math.min(this.top, this.sharp); detail.top = PHONE ? RES[this.top] : 1; detail.res = this.soft === 2 ? SOFT : this.soft ? KEEN : RES[this.sharp]; detail.grass = this.cur.grass; detail.slop = this.cur.slop; }
  // the frames of the last moment counted: full sharpness, or a little less while it is slow
  pace(dt) {
    this.spanT += dt; this.spanN++; if (this.spanT < SPAN) return; const fps = this.spanN / this.spanT, t = this.spanT; this.spanT = this.spanN = 0;
    const want = fps < SLOW ? 2 : fps < SMOOTH ? 1 : 0; // (desktops keep to all of it: there it is seen)
    if (want > this.soft && (PHONE || want === 2)) { if (!this.soft) this.back = this.clock - this.sharpAt < 10 ? Math.min(64, this.back * 2) : BACK; this.soft = want; this.well = 0; this.put(); return; }
    if (!this.soft) return; this.well = fps >= FINE ? this.well + t : 0; if (this.well >= this.back) { this.soft--; this.well = 0; this.sharpAt = this.clock; this.put(); }
  }
  clear(hold) { this.late.fill(0); this.i = 0; this.misses = 0; this.smooth = 0; this.hold = hold; }

  // dt: seconds since the last frame; due: what it should have been, in ms; cpu: ms of our own work in the last one
  frame(dt, due, cpu) {
    if (dt > 0.25) { this.clear(20); this.spanT = this.spanN = 0; return; } // away, or something loading
    this.clock += dt; this.pace(dt); this.cpu += (cpu - this.cpu) * 0.08;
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

// When to draw: every time the screen asks for a frame, 120 times a second on a 120 Hz one, for as long as the phone keeps that up.
// Where it does not, an even 60 is far smoother than anything that wanders about in between, and it leaves the chip air: cool, and
// with half its time to spare for when things get hot. After a while the full rate is tried again, more seldom each time it fails.
const LATE = 0.12, TRY = 20, WAKE = 1, BUSY = 0.8; // share of late frames that means it is too much; seconds before another try; seconds a chip that has been idling along at 60 gets to pick up speed before it is judged
export class Beat {
  constructor() { this.even = 1; this.n = this.lateN = this.t = this.calm = 0; this.wait = TRY; this.gaps = new Float32Array(30).fill(1000 / 60); this.i = 0; this.at = this.last = 0; this.due = 1000 / 60; }
  // an even 60 from the very first, and the full rate only once things have settled
  steady() { this.calmly = true; }
  // t: the time the browser gives the frame, in ms; rest: 2 for half the rate (paused). True if this one is to be drawn
  // how the last frame came out, while the game is played. dt: seconds since the one before
  // busy: ms of our own work in one. Where that alone fills most of the time there is at the full rate, it is not even tried: each try is a second or two of stumbling.
  judge(dt, busy = 0) {
    const k = Math.round(1000 / 60 / this.due); if (k < 2) { this.even = 1; return; } if (dt > 0.25) return; // (a screen of 60, or 90: every frame it asks for)
    if (this.calmly) { this.calmly = false; this.even = k; this.wait = TRY; this.t = this.n = this.lateN = 0; return; }
    this.t += dt; if (this.even > 1) { if (this.t > this.wait && busy < this.due * BUSY) { this.even = 1; this.t = -WAKE; this.n = this.lateN = 0; } return; }
    if (this.t < 0) return;
    this.n++; if (dt * 1000 > this.due * 1.4) this.lateN++; if (this.t < 1.5) return;
    if (this.lateN > this.n * LATE) { this.even = k; this.wait = this.tried && this.calm < 10 ? Math.min(900, this.wait * 2) : TRY; this.tried = true; this.calm = 0; } else this.calm += this.t;
    this.t = this.n = this.lateN = 0;
  }
  tick(t, rest = 1) {
    const g = t - this.at; this.at = t; if (g > 3) this.gaps[this.i++ % 30] = g;
    let m = 1000 / 60; for (const q of this.gaps) if (q < m) m = q; // from one refresh of the screen to the next
    this.due = m;
    if (t - this.last < this.due * Math.max(rest, this.even) - m * 0.5) return false;
    this.last = t; return true;
  }
}

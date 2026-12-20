// Frame-rate guard. The normal level already leaves headroom at 60 fps; whenever the game
// cannot hold it, this gives up view distance, shadow updates and then grass until it can.
// It only steps in once the resolution governor (gfx.js) has given up all the pixels it may.
const LEVELS = [
  { view: 1, shadow: 2, grass: true },
  { view: 0.7, shadow: 5, grass: true },
  { view: 0.6, shadow: 6, grass: false },
  { view: 0.5, shadow: 8, grass: false },
];
const WINDOW = 40;      // frames per measurement
const SLOW = 0.0178;    // average frame time that counts as missing 60 fps
const RECOVER = 20;     // smooth seconds before trying one level up again

export class Perf {
  constructor(onChange) {
    this.onChange = onChange;
    this.off = false;
    this.reset();
  }
  reset() { this.level = 0; this.best = 0; this.sum = 0; this.n = -60; this.good = 0; this.raisedAt = -1; this.clock = 0; }
  get cur() { return LEVELS[this.level]; }

  frame(dt) {
    if (this.off || dt > 0.08) return; // one-off hitches and tab switches do not count
    this.clock += dt;
    if (++this.n <= 0) return; // settling after a change
    this.sum += dt;
    if (this.n < WINDOW) return;
    const avg = this.sum / this.n;
    this.sum = 0; this.n = 0;
    if (avg > SLOW) {
      this.good = 0;
      if (this.level >= LEVELS.length - 1 || (this.canLower && !this.canLower())) return;
      // dropping back soon after a raise means that level is out of reach
      if (this.raisedAt >= 0 && this.clock - this.raisedAt < 10) this.best = this.level + 1;
      this.set(this.level + 1);
    } else {
      this.good += avg * WINDOW;
      if (this.good > RECOVER && this.level > this.best) { this.good = 0; this.raisedAt = this.clock; this.set(this.level - 1); }
    }
  }
  set(l) {
    this.level = Math.min(LEVELS.length - 1, l);
    this.n = -15;
    this.onChange();
  }
}

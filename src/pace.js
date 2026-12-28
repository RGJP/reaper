// The loading bar. Loading is a row of steps, each given a share of the bar by how long it takes: as it took on this very
// device the last time, or a fair guess the first. The long steps are cut into small pieces, with the screen let through
// between them (at), and the bar glides on at the pace the step is going. Its glide is a CSS one, which the browser
// carries on with even while a piece keeps the page busy.
import { LEFT, mark, played } from './lean.js';
import { flow } from './files.js';
const JUMPY = !!(window.CSS && CSS.supports && CSS.supports('-webkit-touch-callout', 'none')); // (Safari lets a glide that is replaced by another jump back to its beginning: there the bar goes in steps)
const STEPS = { // milliseconds, a guess: only how they compare matters
  start: 300, files: 1, ground: 4000, terrain: 1500, bases: 5000, rocks: 2500, trees: 5000, brush: 3000, litter: 800, join: 5000, supplies: 2500, gear: 1400, patrols: 2300, scans: 800, shaders: 9000, upload: 2500, finish: 2500, settle: 900,
};
const FINE = new Set(['files', 'ground', 'bases', 'join', 'shaders', 'upload']); // cut fine enough to tell how far along they are: the bar never runs far ahead of them
const KEY = 'reaper-boot', BREATH = 160; // ms of work between two looks at the screen
const now = () => performance.now();
const drawn = () => new Promise((go) => { let n = 0; const once = () => { if (!n++) go(); }; setTimeout(once, 250); requestAnimationFrame(() => setTimeout(once)); }); // (the timer is for hidden tabs, which never draw)

export class Pace {
  constructor() {
    this.bar = document.getElementById('loadBar'); this.num = document.getElementById('loadPart'); this.said = document.getElementById('loadStage');
    if (LEFT) { const d = document.createElement('div'); d.textContent = `Last try stopped at ${LEFT}`; d.style.cssText = 'margin-top:10px;font-size:12px;opacity:.6'; this.bar.parentElement.after(d); }
    let last = {}; try { last = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* none kept */ }
    const names = Object.keys(STEPS), known = names.every((n) => last[n] >= 0);
    const want = (this.want = { ...(known ? last : STEPS) }); this.took = {}; want.files = STEPS.files; // (its share goes by how much there is to come: fetching)
    // making the shaders takes long after an update and hardly any time once the browser has kept them: never more than half the bar, and the end never squeezed into its last few hundredths
    const rest = names.reduce((s, n) => s + want[n], 0) - want.shaders; want.shaders = Math.min(want.shaders, rest); want.finish = Math.max(want.finish, rest * 0.08); want.settle = Math.max(want.settle, rest * 0.05);
    this.share();
    // how much is still to come over the net is said, or a slow one looks like a game that hangs
    this.says = document.getElementById('loadSays'); this.talk = setInterval(() => this.net(), 300); let still = 0;
    this.net = () => { const left = flow.want - flow.got; still = left > 2e5 && now() - flow.at > 6000 ? still + 1 : 0; this.says.textContent = left <= 2e5 ? 'Loading' : still > 2 ? 'Waiting for the connection' : 'Downloading'; this.tell(); };
    this.a = this.b = 0; this.t0 = 0; this.ms = 1; this.began = this.breath = now(); this.is = null; this.speed = 1;
  }
  share() { const W = this.want; this.sum = Object.keys(STEPS).reduce((s, n) => s + W[n], 0) || 1; let at = 0; this.from = {}; for (const n in STEPS) { this.from[n] = at / this.sum; at += W[n]; } }
  // What the island cannot be begun without is on its way: the bar goes by the bytes, over a stretch as long as there is much to come (none, once the device has it all).
  async fetching(all) {
    let over = false; const end = () => { over = true; }; all.then(end, end); await this.step('files', 'Downloading'); const rest = this.sum - this.want.files, t0 = now();
    while (!over) { if (flow.want > 1e6) { this.want.files = rest * Math.min(0.9, flow.want / 4e7); this.share(); this.glide(this.from.files + this.want.files / this.sum * Math.min(1, flow.got / flow.want), 300); } await Promise.race([all.catch(() => {}), new Promise((go) => setTimeout(go, 250))]); }
    this.began += Math.max(0, now() - t0 - this.want.files * this.speed); // (how fast the net is says nothing of how fast this device is)
  }
  // How far along it all is, and beside it what has come over the net of what has to (nothing worth a word, once the device has it).
  tell(x = this.part || 0) {
    this.part = x; const mb = (n) => (n / 1e6).toFixed(1), s = `${Math.floor(x * 100)}%${flow.want > 1e6 ? ` (${mb(Math.min(flow.got, flow.want))} / ${mb(flow.want)} MB)` : ''}`;
    if (s !== this.told) this.num.textContent = this.told = s;
  }
  shown() { return this.a + (this.b - this.a) * Math.min(1, (now() - this.t0) / this.ms); }
  glide(to, ms) {
    const x = this.shown(); this.a = x; this.b = Math.max(x, Math.min(1, to)); this.t0 = now(); this.ms = Math.max(120, ms);
    if (JUMPY) { if (to >= 1) this.a = this.b; const x = this.a; this.bar.style.transition = 'none'; this.bar.style.transform = `scaleX(${x.toFixed(4)})`; this.tell(x); return; }
    this.bar.style.transition = `transform ${this.ms | 0}ms linear`; this.bar.style.transform = `scaleX(${this.b.toFixed(4)})`; this.tell(x);
  }
  // On to the next step; `text` is read out to those who cannot see the bar.
  async step(name, text) {
    this.close(); this.is = name; this.k = 0; this.t = now(); if (text) this.said.textContent = text;
    const done = this.from[name] * this.sum; if (done > 500) this.speed = Math.min(8, Math.max(0.1, (now() - this.began) / done));
    this.aim(); await drawn(); this.breath = now();
  }
  // This far (0 to 1) through the step. Waits for the screen, if it has been a while.
  async at(k) {
    if (now() - this.breath < BREATH) return;
    this.k = k; this.aim(); await drawn(); this.breath = now();
  }
  aim() {
    mark(`${Math.floor(this.shown() * 100)}% ${this.is}`); const n = this.is, k = this.k, spent = now() - this.t, guess = this.want[n] * this.speed;
    const left = k > 0.15 ? spent / k * (1 - k) : Math.max(guess * (1 - k), spent * 0.5);
    const to = FINE.has(n) ? Math.min(1, k + 0.07) : k + (1 - k) * 0.94;
    this.glide(this.from[n] + this.want[n] / this.sum * to, left * (to - k) / (1 - k || 1));
  }
  close() { if (this.is) this.took[this.is] = Math.round(now() - this.t); }
  async done(text) {
    this.close(); played(); clearInterval(this.talk); this.says.textContent = 'Loading'; this.said.textContent = text; try { localStorage.setItem(KEY, JSON.stringify(this.took)); } catch (e) { /* not kept */ }
    this.glide(1, 350); await new Promise((go) => setTimeout(go, 420)); this.tell(1);
  }
}

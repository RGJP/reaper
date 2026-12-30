// The opening: how the operation came to this, told once before it begins. One picture of the island for each thing there
// is to know (stage.js), a few lines over it (story.js OPENING), and at the end the word to go. It runs by itself at an easy
// reading pace; a tap, a click or a key goes on sooner, Skip goes straight in, and the last one waits for the player.
import { SOON } from './isle.js';
import { OPENING } from './story.js';
import { mark } from './lean.js';

const FADE = 650; // ms to black or back
const el = (id) => document.getElementById(id);

export class Opening {
  // shot(name) puts a picture on the stage; soon(name) has the land of the next one fetched meanwhile (none: where the game begins); done() starts the game (the screen is black by then)
  constructor(g, shot, soon) {
    this.g = g; this.shot = shot; this.soon = soon; this.on = false; this.timers = [];
    this.root = el('opening'); this.text = el('opText'); this.marks = el('opMarks'); this.go = el('opGo');
    this.marks.innerHTML = OPENING.map(() => '<i></i>').join('');
    el('opSkip').addEventListener('click', (e) => { e.stopPropagation(); this.finish(); });
    this.go.addEventListener('click', (e) => { e.stopPropagation(); this.finish(); });
    this.root.addEventListener('click', () => this.next());
    addEventListener('keydown', (e) => {
      if (!this.on || e.repeat) return;
      if (e.code === 'Escape') this.finish();
      else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') { e.preventDefault(); if (this.i === OPENING.length - 1) this.finish(); else this.next(); }
    });
  }
  after(ms, f) { this.timers.push(setTimeout(f, ms)); }
  clear() { for (const t of this.timers) clearTimeout(t); this.timers.length = 0; }
  play(done) {
    this.done = done; this.on = true; this.i = -1; this.busy = true;
    this.g.fadeBlack(true, FADE / 1000);
    this.text.innerHTML = ''; this.go.classList.add('hidden');
    this.root.classList.remove('hidden');
    this.after(FADE + 60, () => { el('menu').classList.add('hidden'); this.beat(0); });
  }
  beat(i) {
    const g = this.g, b = OPENING[i], last = i === OPENING.length - 1; this.i = i; mark(`intro ${i + 1}`); this.busy = false; this.clear(); g.audio.farFight(false);
    [...this.marks.children].forEach((m, k) => { m.className = k < i ? 'done' : k === i ? 'now' : ''; });
    this.text.className = b.shot ? 'z' : 'z dark'; this.go.classList.toggle('hidden', !last); el('opSkip').classList.toggle('hidden', last);
    this.text.innerHTML = (b.tag ? `<h5>${b.tag}</h5>` : '') + b.lines.map((t, k) => `<p style="animation-delay:${(0.5 + k * (b.pace || 1.5)).toFixed(2)}s">${t}</p>`).join('');
    // (a picture can take a moment to be drawn the first time: that is done while the screen is black)
    // (and all that is in it has to be here: isle.js)
    if (b.shot) { this.shot(b.shot); const isle = g.world.isle, c = g.camera.position, f = g.stage.focus, at = [c.clone(), f.clone()]; if (isle) isle.clear(at, SOON + 60); const here = isle ? isle.gather(g.renderer, at, SOON, 6000) : Promise.resolve(); this.after(120, () => here.then(() => { if (this.on && this.i === i && !this.busy) g.fadeBlack(false, 1.3); })); } else g.audio.farFight(true);
    const next = OPENING.slice(i + 1).find((o) => o.shot); this.soon(next && next.shot);
    const words = b.lines.join(' ').replace(/<[^>]*>/g, ' ').split(/\s+/).length;
    if (!last) this.after(3200 + words * 370, () => this.next());
  }
  next() {
    if (!this.on || this.busy || this.i >= OPENING.length - 1) return;
    this.busy = true; this.clear(); this.text.classList.add('out'); this.g.fadeBlack(true, FADE / 1000);
    this.after(FADE + 60, () => this.beat(this.i + 1));
  }
  finish() {
    if (!this.on) return;
    this.on = false; this.clear(); this.g.audio.farFight(false); this.root.classList.add('hidden'); this.done();
  }
}

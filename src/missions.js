// The missions, beside the open map: every Corvane site, in any order. Pick one here or on the map to read what there is to
// do there, and make it the active one. The list is shut when the map opens, so that the map is seen: a button shows and hides it. Things done at a site count whether it is the active one or not.
import { lines, site } from './story.js';
import { TOUCH } from './touch.js'; import { PAD, padName } from './padkeys.js';

const cap = (t) => t[0] + t.slice(1).toLowerCase();

export class Missions {
  constructor(g, host) { this.g = g; const box = (this.box = document.createElement('div')), add = (id) => { const e = document.createElement('div'); e.id = id; box.appendChild(e); return e; }; box.id = 'missionbox'; this.btn = add('missionbtn'); this.sup = add('supplybtn'); this.el = add('missions'); host.appendChild(box); this.sel = null; this.was = this.top = ''; this.show(false); }
  show(on) { this.shown = on; this.box.classList.toggle('open', on); }
  open() { // nearest first, what is done last
    const C = this.g.campaign, rank = (b) => (b === C.current() ? -1e6 : b.won ? 1e6 : 0) + C.dist(b);
    this.list = [...C.bases].sort((a, b) => rank(a) - rank(b)); this.show(false); this.select(null);
  }
  select(b) { this.sel = b; if (b) this.show(true); this.draw(); this.el.scrollTop = 0; }
  draw() {
    { const on = this.g.settings.supplies !== false, t = `<i></i>Supplies ${on ? 'shown' : 'hidden'}`; if (t !== this.supWas) { this.supWas = t; this.sup.innerHTML = t; this.sup.classList.toggle('off', !on); } }
    const C = this.g.campaign, cur = C.current(), b = this.sel, far = (q) => `${Math.round(C.dist(q) / 10) * 10} m`; let h = `<b>Missions</b><em>${C.bases.filter((q) => q.won).length} of ${C.bases.length} done</em><i></i>`;
    if (h !== this.top) { this.top = h; this.btn.innerHTML = h; } if (!this.shown) return;
    if (!b) {
      h = this.list.map((q) => {
        const L = lines(q.name, q.tasks), n = L.filter((l) => l.done).length, kind = q === cur ? 'on' : q.won ? 'won' : '';
        return `<div class="row ${kind}" data-m="${C.bases.indexOf(q)}"><i></i><b>${q.name}</b><span>${q === cur ? 'Active · ' : q.won ? 'Done · ' : ''}${far(q)}${q.won ? '' : ` · ${n}/${L.length} objectives`}</span></div>`;
      }).join('');
    } else {
      const s = site(b.name), go = b === cur ? `<div class="go off" data-m="drop">Active mission<small>${TOUCH ? 'Tap' : PAD.on ? padName('A') : 'Click'} to drop it</small></div>` : b.cleared && b.again ? '<div class="go none">Starts over once you are well away from it</div>' : b.cleared && !b.poi.sea && !b.poi.stays ? '<div class="go none">Site cleared</div>' : `<div class="go" data-m="go">${b.won ? 'Play it again' : 'Activate mission'}</div>`;
      const again = b !== cur || !C.begun(b) ? '' : C.save.redo.includes(b.name) ? '<div class="go none">Starts over once you have left it</div>' : `<div class="go" data-m="redo">Start it over<small>All ${b.group.members.length} guards back at their posts</small></div>`;
      h = `<div class="back" data-m="back">‹ All missions</div><h3>${b.name}</h3><p class="kind">${cap(s.tag.split(' // ')[0])} · ${far(b)}</p>${go}${again}${C.briefHTML(b)}${b.won ? `<h5>Debrief</h5>${C.debriefHTML(b)}` : ''}`;
    }
    if (h !== this.was) { this.was = h; this.el.innerHTML = h; }
  }
  on(e, x, y) { const r = e.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
  hit(x, y) { return this.on(this.btn, x, y) || this.on(this.sup, x, y) || this.on(this.el, x, y); }
  press(x, y) {
    if (this.on(this.sup, x, y)) { const g = this.g; g.audio.click(); g.settings.supplies = !g.settings.supplies; g.applySettings(); this.draw(); return; } // (where water, food and rest are to be had: shown or not)
    if (this.on(this.btn, x, y)) { this.g.audio.click(); this.show(!this.shown); this.select(null); return; }
    const C = this.g.campaign, e = [...this.el.querySelectorAll('[data-m]')].find((q) => { const r = q.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }), m = e && e.dataset.m; if (!m) return;
    if (m === 'back') this.select(null); else if (m === 'go') { C.activate(this.sel); this.draw(); } else if (m === 'redo') { C.startOver(this.sel); this.draw(); } else if (m === 'drop') { C.activate(null); this.draw(); } else this.select(C.bases[+m]);
  }
}

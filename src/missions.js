// The missions, beside the open map: every Corvane site, in any order. Pick one here or on the map to read what there is to
// do there, and make it the active one. Things done at a site count whether it is the active one or not.
import { lines, site } from './story.js';

const cap = (t) => t[0] + t.slice(1).toLowerCase();

export class Missions {
  constructor(g, host) { this.g = g; this.el = document.createElement('div'); this.el.id = 'missions'; host.appendChild(this.el); this.sel = null; this.was = ''; }
  open() { // nearest first, what is done last
    const C = this.g.campaign, rank = (b) => (b === C.current() ? -1e6 : b.won ? 1e6 : 0) + C.dist(b);
    this.list = [...C.bases].sort((a, b) => rank(a) - rank(b)); this.select(null);
  }
  select(b) { this.sel = b; this.draw(); this.el.scrollTop = 0; }
  draw() {
    const C = this.g.campaign, cur = C.current(), b = this.sel, far = (q) => `${Math.round(C.dist(q) / 10) * 10} m`; let h;
    if (!b) {
      h = `<h3>Missions <em>${C.bases.filter((q) => q.won).length} of ${C.bases.length} done</em></h3>` + this.list.map((q) => {
        const L = lines(q.name, q.tasks), n = L.filter((l) => l.done).length, kind = q === cur ? 'on' : q.won ? 'won' : '';
        return `<div class="row ${kind}" data-m="${C.bases.indexOf(q)}"><i></i><b>${q.name}</b><span>${q === cur ? 'Active · ' : q.won ? 'Done · ' : ''}${far(q)}${q.won ? '' : ` · ${n}/${L.length} objectives`}</span></div>`;
      }).join('');
    } else {
      const s = site(b.name), go = b === cur ? '<div class="go off" data-m="drop">Active mission<small>Tap to drop it</small></div>' : b.cleared && b.again ? '<div class="go none">Starts over once you are well away from it</div>' : b.cleared && !b.poi.sea ? '<div class="go none">Site cleared</div>' : `<div class="go" data-m="go">${b.won ? 'Play it again' : 'Activate mission'}</div>`;
      h = `<div class="back" data-m="back">‹ All missions</div><h3>${b.name}</h3><p class="kind">${cap(s.tag.split(' // ')[0])} · ${far(b)}</p>${go}${C.briefHTML(b)}${b.won ? `<h5>Debrief</h5>${C.debriefHTML(b)}` : ''}`;
    }
    if (h !== this.was) { this.was = h; this.el.innerHTML = h; }
  }
  hit(x, y) { const r = this.el.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }
  press(x, y) {
    const C = this.g.campaign, e = [...this.el.querySelectorAll('[data-m]')].find((q) => { const r = q.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }), m = e && e.dataset.m; if (!m) return;
    if (m === 'back') this.select(null); else if (m === 'go') { C.activate(this.sel); this.draw(); } else if (m === 'drop') { C.activate(null); this.draw(); } else this.select(C.bases[+m]);
  }
}

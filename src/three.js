// three.js as the game uses it ('three' leads here: vite.config.js). The one difference: a box, a cylinder and the like is only worked out when
// somebody looks at its corners. The island is built out of tens of thousands of them, and where it has been made ready beforehand (isle.js) nobody
// ever does: all that is wanted then is what it is made of and where it stands. Moved and turned before that, it does so once it is worked out,
// step by step as it was told: the numbers are the same.
import * as T from 'three-itself';
export * from 'three-itself';

const Plain = T.BufferGeometry, move = (g, m) => Plain.prototype.applyMatrix4.call(g, m);
class Late extends Plain {
  // make: gives the shape as three.js makes it
  constructor(type, make) { super(); this.type = type; this._make = make; this._moves = null; }
  _now() {
    const g = this._make(), M = this._moves; this._make = this._moves = null;
    this._a = g.attributes; this._i = g.index; this._g = g.groups; if (this._p === undefined) this._p = g.parameters; if (M) for (const m of M) move(this, m);
  }
  get attributes() { if (this._make) this._now(); return this._a; } set attributes(v) { this._a = v; }
  get index() { if (this._make) this._now(); return this._i; } set index(v) { if (this._make) this._now(); this._i = v; }
  get groups() { if (this._make) this._now(); return this._g; } set groups(v) { if (this._make) this._now(); this._g = v; }
  get parameters() { if (this._make) this._now(); return this._p; } set parameters(v) { if (this._make) this._now(); this._p = v; }
  applyMatrix4(m) { if (!this._make) return move(this, m); (this._moves || (this._moves = [])).push(m.clone()); return this; }
}
export const lately = (type, make) => new Late(type, make);
const late = (type) => { const Real = T[type]; return class extends Late { constructor(...a) { super(type, () => new Real(...a)); } }; };
export const BoxGeometry = late('BoxGeometry'), CylinderGeometry = late('CylinderGeometry'), ConeGeometry = late('ConeGeometry'), SphereGeometry = late('SphereGeometry'), CapsuleGeometry = late('CapsuleGeometry'), TorusGeometry = late('TorusGeometry'),
  PlaneGeometry = late('PlaneGeometry'), CircleGeometry = late('CircleGeometry'), LatheGeometry = late('LatheGeometry'), TubeGeometry = late('TubeGeometry'), ExtrudeGeometry = late('ExtrudeGeometry'), ShapeGeometry = late('ShapeGeometry');
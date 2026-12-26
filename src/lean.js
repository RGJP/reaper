// An iPhone gives a page far less memory than other phones do, however strong it is, and ends it without a word when it takes more.
// The island's shapes are some 300 MB, and once they are on the graphics chip hardly anyone asks for them again: a charge
// going off, a heap being simplified. So there the page lets go of its own copy as soon as the chip has it, and whoever does ask gets it read
// back from the chip, to the last bit the same. Nobody else need know: `array` is simply there when it is looked at.
export const LEAN = typeof document !== 'undefined' && (/[?&]lean\b/.test(location.search) || !!(window.CSS && CSS.supports && CSS.supports('-webkit-touch-callout', 'none'))); // (which only browsers on iPhones and iPads know)
const AWAKE = 3000; // ms a copy that was asked for is kept

export class Lean {
  constructor(renderer) {
    const gl = (this.gl = renderer.getContext()), me = this; this.bound = null; this.of = new Map(); this.up = new Set(); this.read = 0; this.slept = 0;
    const bind = gl.bindBuffer, del = gl.deleteBuffer;
    gl.bindBuffer = function (to, b) { me.bound = b; bind.call(gl, to, b); };
    gl.deleteBuffer = function (b) { const s = me.of.get(b); if (s) { s.wake(); s.buffer = null; me.of.delete(b); me.up.delete(s); } del.call(gl, b); }; // (the last chance to have it back)
    setInterval(() => { const now = performance.now(); for (const s of me.up) if (now - s.at > AWAKE && s.a.version === s.version) s.sleep(); }, 1000);
  }
  // a: a BufferAttribute, or the InterleavedBuffer that several share; not on the chip yet
  keep(a) {
    if (!a || a._lean || !a.array || a.array.byteLength < 2048) return; const me = this, { gl } = this, Kind = a.array.constructor, n = a.array.length; let own = a.array;
    const s = (a._lean = { a, buffer: null, version: -1, at: 0,
      sleep() { if (!s.buffer || !own) return; own = null; me.up.delete(s); me.slept += n * Kind.BYTES_PER_ELEMENT; },
      wake() { if (own || !s.buffer) return; own = new Kind(n); gl.bindBuffer(gl.COPY_READ_BUFFER, s.buffer); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, own); gl.bindBuffer(gl.COPY_READ_BUFFER, null); me.slept -= n * Kind.BYTES_PER_ELEMENT; me.read++; s.at = performance.now(); s.version = a.version; me.up.add(s); } });
    Object.defineProperty(a, 'array', { configurable: true, enumerable: true, get() { if (!own) s.wake(); return own; }, set(v) { own = v; } });
    const told = a.onUploadCallback; a.onUploadCallback = function () { told.call(a); if (s.buffer !== me.bound) { s.buffer = me.bound; me.of.set(s.buffer, s); } s.version = a.version; s.sleep(); }; // (called right after it has gone over, whole or in part)
  }
  // let go of for good, without reading any of it back first
  forget(g) { for (const a of [g.index, ...Object.values(g.attributes)]) { const s = a && (a.isInterleavedBufferAttribute ? a.data : a)._lean; if (s && s.buffer) { this.of.delete(s.buffer); this.up.delete(s); s.buffer = null; } } }
  shape(g) { if (g.index) this.keep(g.index); for (const k in g.attributes) { const a = g.attributes[k]; this.keep(a.isInterleavedBufferAttribute ? a.data : a); } }
}
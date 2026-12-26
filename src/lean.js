import * as THREE from 'three';

// One game for every device, and light enough for the one that gives a page the least memory (an iPhone ends it without a word when it takes more).
// The island's shapes are some 300 MB, and once they are on the graphics chip hardly anyone asks for them again: a charge
// going off, a heap being simplified. So the page lets go of its own copy as soon as the chip has it, and whoever does ask gets it read
// back from the chip, to the last bit the same. Nobody else need know: `array` is simply there when it is looked at.

// How far loading got, kept until it is done, and while it is played. A page that is closed, left or put away says so; one the device has ended does not:
// then the next time says how far the last one came, as there is nothing else to go by.
const KEEP = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) { /* not kept */ } return null; };
export const LEFT = KEEP('reaper-load'); let stage = null, lost = false, sent = 0, still = null; // sent: bytes handed to the graphics chip so far
export function mark(v) { stage = v; if (!lost) KEEP('reaper-load', v ? `${v} \u00b7 ${Math.round(sent / 1048576)} MB` : ''); }
export function chipLost() { mark((stage || 'playing') + ' (graphics)'); lost = true; }
if (typeof addEventListener === 'function') { addEventListener('pagehide', () => { if (!lost) KEEP('reaper-load', ''); }); document.addEventListener('visibilitychange', () => { if (document.hidden) { if (!lost) KEEP('reaper-load', ''); } else if (stage) mark(stage); }); }
// (counted while loading only: played() takes the counting out again)
export function meter(gl) {
  const own = []; still = () => { for (const k of own) delete gl[k]; still = null; };
  const on = (k, f) => { const was = gl[k]; own.push(k); gl[k] = function (...a) { sent += f(a) || 0; return was.apply(gl, a); }; };
  on('bufferData', ([, d]) => (typeof d === 'number' ? d : d ? d.byteLength : 0)); on('compressedTexSubImage3D', (a) => (a[9] && a[9].byteLength) || 0); on('compressedTexSubImage2D', (a) => (a[7] && a[7].byteLength) || 0);
  on('texStorage2D', ([, l, f, w, h]) => (f >= 0x93b0 ? 0 : w * h * 4 * (l > 1 ? 1.33 : 1))); on('texStorage3D', ([, l, f, w, h, d]) => (f >= 0x93b0 ? 0 : w * h * d * 4 * (l > 1 ? 1.33 : 1))); on('renderbufferStorageMultisample', ([, s, , w, h]) => w * h * 4 * s);
}
export function played() { mark('start screen'); if (still) still(); }// The same numbers, for whoever goes through them by the thousand: each look at a kept rray costs a little more than at a plain one.
export const bare = (a) => (a.isInterleavedBufferAttribute ? new THREE.InterleavedBufferAttribute({ array: a.data.array, stride: a.data.stride }, a.itemSize, a.offset, a.normalized) : new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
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
    const s = (a._lean = { a, buffer: null, version: -1, at: 0, get here() { return !!own; },
      // what is close by is kept (Isle.hold): v, its copy as it came out of the file, still good if nothing has been changed since
      give(v) { s.held = true; if (own || !s.buffer || a.version || s.version || v.length !== n || v.constructor !== Kind) return; own = v; me.slept -= n * Kind.BYTES_PER_ELEMENT; },
      free() { s.held = false; if (!own || !s.buffer) return; s.at = 0; me.up.add(s); },
      sleep() { if (!s.buffer || !own || s.held) return; own = null; me.up.delete(s); me.slept += n * Kind.BYTES_PER_ELEMENT; },
      wake() { if (own || !s.buffer) return; own = new Kind(n); gl.bindBuffer(gl.COPY_READ_BUFFER, s.buffer); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, own); gl.bindBuffer(gl.COPY_READ_BUFFER, null); me.slept -= n * Kind.BYTES_PER_ELEMENT; me.read++; s.at = performance.now(); s.version = a.version; me.up.add(s); } });
    Object.defineProperty(a, 'array', { configurable: true, enumerable: true, get() { if (!own) s.wake(); return own; }, set(v) { own = v; } });
    const told = a.onUploadCallback; a.onUploadCallback = function () { told.call(a); if (s.buffer !== me.bound) { s.buffer = me.bound; me.of.set(s.buffer, s); } s.version = a.version; s.sleep(); }; // (called right after it has gone over, whole or in part)
  }
  // let go of for good, without reading any of it back first
  forget(g) { for (const a of [g.index, ...Object.values(g.attributes)]) { const s = a && (a.isInterleavedBufferAttribute ? a.data : a)._lean; if (s && s.buffer) { this.of.delete(s.buffer); this.up.delete(s); s.buffer = null; } } }
  shape(g) { if (g.index) this.keep(g.index); for (const k in g.attributes) { const a = g.attributes[k]; this.keep(a.isInterleavedBufferAttribute ? a.data : a); } }
}
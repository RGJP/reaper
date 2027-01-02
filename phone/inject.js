(() => { const E = (window.__err = []), put = (t) => { if (E.length < 40) E.push(String(t).slice(0, 300)); }; addEventListener('error', (e) => put('error ' + (e.message || (e.target && e.target.src)))); addEventListener('unhandledrejection', (e) => put('rejected ' + (e.reason && e.reason.message || e.reason))); const o = console.error; console.error = function (...a) { put('console ' + a.join(' ')); o.apply(console, a); }; })();
(() => { const V = window.__variant || '', P = WebGL2RenderingContext.prototype, L = (window.__L = { buf: 0, idx: 0, tex: 0, rb: 0, prog: 0, sub: 0, sent: 0, draws: 0, nb: 0 }), size = new WeakMap(), tx = new WeakMap(), rs = new WeakMap(), bt = {}, tt = {}; let rb = null;
  const w = (k, h) => { const o = P[k]; P[k] = function (...a) { const r = o.apply(this, a); try { h.call(this, a); } catch (e) {} return r; }; };
  if (V === 'nomsaa') { P.renderbufferStorageMultisample = function (t, s, f, a, b) { return this.renderbufferStorage(t, f, a, b); }; }
  // noflat: nothing goes to the pixels unblended; menflat: only what the men are drawn with
  if (V === 'noflat' || V === 'menflat') { const o = P.shaderSource; P.shaderSource = function (s, t) { if (!(V === 'menflat' && /vHair/.test(t))) t = t.replace(/\bflat varying\b/g, 'varying'); return o.call(this, s, t); }; }
  addEventListener('webglcontextlost', () => { const k = 'lost'; localStorage.setItem(k, (+localStorage.getItem(k) || 0) + 1); }, true);
  const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { const c = get.call(this, k, ...a); if (c && k === 'webgl2' && !c.__seen) { c.__seen = 1; const e = c.getExtension('WEBGL_provoking_vertex'); L.pv = !!e; if (V === 'first' && e) e.provokingVertexWEBGL(e.FIRST_VERTEX_CONVENTION_WEBGL); } return c; };
  w('bindBuffer', ([t, b]) => { bt[t] = b; });
  const bva = P.bindVertexArray; P.bindVertexArray = function (v) { bva.call(this, v); bt[34963] = null; };
  w('bufferData', ([t, d]) => { let b = bt[t]; if (!b && t === 34963) b = this_(t); const n = typeof d === 'number' ? d : d ? d.byteLength : 0; L.sent += n; if (!b) return; if (!size.has(b)) L.nb++; const q = size.get(b) || [0, t]; L[q[1] === 34963 ? 'idx' : 'buf'] += n - q[0]; size.set(b, [n, q[1]]); });
  const this_ = () => null;
  w('bufferSubData', (a) => { L.sub += a[2] ? a[2].byteLength : 0; });
  w('deleteBuffer', ([b]) => { const q = b && size.get(b); if (q) { L[q[1] === 34963 ? 'idx' : 'buf'] -= q[0]; size.delete(b); L.nb--; } });
  const per = (f) => { if (f >= 0x93b0) { const [x, y] = [[4, 4], [5, 4], [5, 5], [6, 5], [6, 6], [8, 5], [8, 6], [8, 8], [10, 5], [10, 6], [10, 8], [10, 10], [12, 10], [12, 12]][(f - 0x93b0) % 32]; return 16 / (x * y); } return { 0x8229: 1, 0x822b: 2, 0x881a: 8, 0x81a5: 2, 0x8d62: 2, 0x822d: 2 }[f] || 4; };
  w('bindTexture', ([t, x]) => { tt[t] = x; }); const add = (t, n) => { const x = tt[t]; if (!x) return; L.tex += n - (tx.get(x) || 0); tx.set(x, n); };
  w('texStorage2D', ([t, l, f, a, b]) => add(t, a * b * per(f) * (l > 1 ? 1.33 : 1) * (t === 0x8513 ? 6 : 1))); w('texStorage3D', ([t, l, f, a, b, d]) => add(t, a * b * d * per(f) * (l > 1 ? 1.33 : 1))); w('deleteTexture', ([x]) => { if (x && tx.has(x)) { L.tex -= tx.get(x); tx.delete(x); } });
  w('bindRenderbuffer', ([, x]) => { rb = x; }); const rbs = (n) => { if (!rb) return; L.rb += n - (rs.get(rb) || 0); rs.set(rb, n); };
  if (V !== 'nomsaa') w('renderbufferStorageMultisample', ([, s, f, a, b]) => rbs(a * b * per(f) * Math.max(1, s))); w('renderbufferStorage', ([, f, a, b]) => rbs(a * b * per(f))); w('deleteRenderbuffer', ([x]) => { if (x && rs.has(x)) { L.rb -= rs.get(x); rs.delete(x); } });
  w('linkProgram', () => { L.prog++; }); for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) w(k, () => { L.draws++; });
})();
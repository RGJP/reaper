// Files had once are kept on the device, by what is in them. The server stamps every file anew each time the game is published, so the browser's
// own store takes all of them for new ones, sixty megabytes, though hardly any has changed: here a file is only fetched again once it is another one.
// An address ends in #hash.size (files.js, islebake.js); one without is simply fetched. Runs in the workers (isleload.js, unpack.js), never held up by the page.
const STORE = 'reaper-files', SILENT = 12000, NAP = [400, 1000, 2000, 4000]; // SILENT: ms without a byte after which a connection is dead (from wifi to the phone's own net it does not say so)
const sleep = (ms) => new Promise((go) => setTimeout(go, ms));
let box; const store = () => (box ||= (typeof caches === 'undefined' ? Promise.resolve(null) : caches.open(STORE)).catch(() => null)); // (none in some private windows: then it is fetched, as ever)
export const hashOf = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b)).subarray(0, 6)].map((x) => x.toString(16).padStart(2, '0')).join('');
const writing = new Set(); export const written = () => Promise.all(writing); // (before its worker is ended)

async function pull(url, size, fresh, first, tell) {
  const stop = new AbortController(); let t = 0; const alive = () => { clearTimeout(t); t = setTimeout(() => stop.abort(), SILENT); };
  try {
    alive(); const r = await fetch(url, { signal: stop.signal, priority: first ? 'high' : 'auto', cache: fresh ? 'reload' : 'default' });
    if (!r.ok) { const e = new Error(r.status + ' ' + url); e.gone = r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429; throw e; }
    let out = new Uint8Array(size || 65536), n = 0; const R = r.body.getReader();
    for (;;) { alive(); const { done, value } = await R.read(); if (done) break; if (n + value.length > out.length) { const more = new Uint8Array(Math.max(out.length * 2, n + value.length)); more.set(out.subarray(0, n)); out = more; } out.set(value, n); n += value.length; tell(value.length); }
    return n === out.length ? out : out.slice(0, n);
  } finally { clearTimeout(t); }
}
// All of a file. tell(wanted, got): the bytes that have to come over the net, and those that have.
export async function grab(href, { tries = 5, first = false, tell = () => {} } = {}) {
  const u = new URL(href), [hash, len] = u.hash.slice(1).split('.'), size = +len || 0; u.hash = '';
  const B = hash ? await store() : null, key = `${u.origin}${u.pathname.replace(/\/isle\/[0-9a-f]+\//, '/isle/')}?kept=${hash}`;
  if (B) try { const r = await B.match(key); if (r) { const b = new Uint8Array(await r.arrayBuffer()); if (b.length === size) return b; await B.delete(key); } } catch { /* had again */ }
  tell(size, 0);
  for (let go = 1; ; go++) {
    let n = 0; try {
      const b = await pull(u.href, size, go > 1, first, (d) => { n += d; tell(0, d); });
      if (size && b.length !== size && go === 1) throw new Error('not all of ' + u.href);
      if (B) { const copy = new Response(b), job = hashOf(b).then((h) => (h === hash ? B.put(key, copy) : null)).catch(() => {}).then(() => writing.delete(job)); writing.add(job); } // (another version of it is used, but not kept under this name)
      return b;
    } catch (e) { tell(0, -n); if (e.gone || go >= tries) { tell(-size, 0); throw e; } await sleep(NAP[Math.min(go, NAP.length) - 1]); }
  }
}
// What no part of the game asks for any more goes. now: the hashes of all there is.
export async function tidy(now) { const B = await store(); if (B) for (const k of await B.keys()) if (!now.has(new URL(k.url).searchParams.get('kept'))) await B.delete(k); }
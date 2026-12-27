// The page's side of all that is fetched while the game runs: a worker has it (isleload.js, keep.js), and here is what is known of how far along it is.
const FILES = __FILES__; // path -> hash.size of everything in public/surf and public/sfx (vite.config.js)
export const file = (base, path) => new URL(base + path + (FILES[path] ? '#' + FILES[path] : ''), document.baseURI).href;
export const hashes = () => Object.values(FILES).map((v) => v.split('.')[0]);

// bytes that have to come over the net, those that have, and when the last of them did
export const flow = { want: 0, got: 0, at: 0 };
export const count = ([want, got]) => { flow.want += want; flow.got += got; flow.at = performance.now(); };

let hand = null, calls = 0, quiet = 0, idle = 0, watch = 0; const waits = new Map(), SILENT = 90000; // SILENT: ms without one answer after which the worker is taken for dead (a phone may end it, or lose the net halfway, without a word); counted while the page runs, not while the phone is locked
const start = () => new Worker(new URL('./isleload.js', import.meta.url), { type: 'module' });
// (with nothing to do for a while it is ended too: Safari does not give back the room that all those files took for as long as it lives)
// All that was asked of it goes back to whoever asked (they ask again), and the next one to ask gets a new worker.
function lose(why) { if (hand) hand.terminate(); hand = null; const L = [...waits.values()]; waits.clear(); for (const [, no] of L) no(new Error(why)); }
function ask(q) {
  if (!hand) { hand = start(); hand.onmessage = ({ data }) => { quiet = 0; if (data.more) { count(data.more); return; } const w = waits.get(data.id); if (!w) return; waits.delete(data.id); if (data.err) w[1](new Error(data.err)); else w[0](data); }; hand.onerror = (e) => lose(e.message || 'worker'); }
  if (!waits.size) quiet = 0; idle = 0; if (!watch) watch = setInterval(() => { if (!waits.size) { if ((idle += 5000) >= 20000) { clearInterval(watch); watch = 0; lose('idle'); } } else if ((quiet += 5000) > SILENT) lose('no answer'); }, 5000);
  return new Promise((go, no) => { const id = ++calls; waits.set(id, [go, no]); hand.postMessage({ id, ...q, url: new URL(q.url, document.baseURI).href }); });
}
export const fetchPart = (url) => ask({ url }); // a square of the island, unpacked
export const fetchRaw = (url) => ask({ url, raw: true }).then((d) => d.bytes); // any file, as it is
export const fetchAhead = (url) => ask({ url, only: true }); // only so that it is there later
// (the core comes by a worker of its own, which goes when it is done, and with it all the room that unpacking took)
export const fetchCore = (url) => new Promise((go, no) => {
  const w = start(); w.onmessage = ({ data }) => { if (data.more) count(data.more); else if (data.kept) w.terminate(); else if (data.err) { w.terminate(); no(new Error(data.err)); } else go(data); };
  w.onerror = (e) => { w.terminate(); no(new Error(e.message || 'worker')); }; w.postMessage({ id: 0, url: new URL(url, document.baseURI).href, core: true });
});
export async function fetchImage(url) {
  const at = URL.createObjectURL(new Blob([await fetchRaw(url)], { type: 'image/webp' })), im = new Image();
  try { await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('picture ' + url)); im.src = at; }); return im; } finally { URL.revokeObjectURL(at); }
}
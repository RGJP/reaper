import { defineConfig } from 'vite';
import { fileURLToPath } from 'url';
import { createHash } from 'crypto'; import { readdirSync, readFileSync } from 'fs';
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
// what is in each of the large files, so that a device that has one already need not fetch it again (src/keep.js)
const files = Object.fromEntries(['surf', 'sfx'].flatMap((d) => readdirSync(at(`./public/${d}`)).map((f) => { const b = readFileSync(at(`./public/${d}/${f}`)); return [`${d}/${f}`, `${createHash('sha256').update(b).digest('hex').slice(0, 12)}.${b.length}`]; })));
export default defineConfig({
  define: { __FILES__: JSON.stringify(files) },
  base: './', server: { open: true }, preview: { open: false },
  resolve: { alias: [{ find: /^three$/, replacement: at('./src/three.js') }, { find: /^three-itself$/, replacement: at('./node_modules/three/build/three.module.js') }] }, // (src/three.js)
});
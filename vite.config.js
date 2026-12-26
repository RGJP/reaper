import { defineConfig } from 'vite';
import { fileURLToPath } from 'url';
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  base: './', server: { open: true }, preview: { open: false },
  resolve: { alias: [{ find: /^three$/, replacement: at('./src/three.js') }, { find: /^three-itself$/, replacement: at('./node_modules/three/build/three.module.js') }] }, // (src/three.js)
});
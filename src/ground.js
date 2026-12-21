// The ground's close-up surfaces: four seamless grey pictures, drawn once at load, that the terrain shader
// blends by what the ground is (grass, bare soil, rock, snow) and also reads as height, so the sun picks
// out every tuft, pebble and ledge (world.js buildTerrain). Grey round a middle value, so the terrain's own
// colours stay as they are and only gain texture.
import * as THREE from 'three';
import { mulberry32 } from './util.js';

const S = 512;
// a seamless picture: whatever is drawn near an edge is drawn again on the far side
function tile(draw, seed) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d'), r = mulberry32(seed);
  const wrap = (f) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { x.save(); x.translate(ox, oy); f(); x.restore(); } };
  draw(x, r, wrap);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  return t;
}
const g = (v, a = 1) => { const k = Math.round(Math.min(1, Math.max(0, v)) * 255); return `rgba(${k},${k},${k},${a})`; };
// soft blotches first, so no picture is a flat field under its detail
function base(x, r, wrap, v, n, rad, spread) {
  x.fillStyle = g(v); x.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++) {
    const px = r() * S, py = r() * S, R = rad * (0.5 + r()), k = v + (r() - 0.5) * spread;
    wrap(() => { const gr = x.createRadialGradient(px, py, 0, px, py, R); gr.addColorStop(0, g(k, 0.5)); gr.addColorStop(1, g(k, 0)); x.fillStyle = gr; x.fillRect(px - R, py - R, R * 2, R * 2); });
  }
}

export function groundTextures() {
  // grass: thousands of short blades leaning every way, dark at the root, light at the tip
  const grass = tile((x, r, wrap) => {
    base(x, r, wrap, 0.45, 40, 60, 0.18);
    x.lineCap = 'round';
    for (let i = 0; i < 5200; i++) {
      const px = r() * S, py = r() * S, a = r() * 6.28, l = 5 + r() * 9, k = 0.3 + r() * 0.55;
      wrap(() => { const gr = x.createLinearGradient(px, py, px + Math.cos(a) * l, py + Math.sin(a) * l); gr.addColorStop(0, g(k * 0.55)); gr.addColorStop(1, g(k)); x.strokeStyle = gr; x.lineWidth = 1 + r() * 1.2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); });
    }
  }, 31);
  // soil: grit, pebbles with a lit top and a shadow under, and a few cracks
  const dirt = tile((x, r, wrap) => {
    base(x, r, wrap, 0.5, 50, 70, 0.22);
    for (let i = 0; i < 9000; i++) { const px = r() * S, py = r() * S; x.fillStyle = g(0.3 + r() * 0.45, 0.7); x.fillRect(px, py, 1.4, 1.4); }
    for (let i = 0; i < 260; i++) {
      const px = r() * S, py = r() * S, R = 2 + r() * 6, k = 0.45 + r() * 0.3;
      wrap(() => {
        x.fillStyle = g(0.18, 0.55); x.beginPath(); x.ellipse(px + 1.2, py + 1.6, R, R * 0.75, 0, 0, 6.3); x.fill();
        const gr = x.createRadialGradient(px - R * 0.3, py - R * 0.35, 0, px, py, R); gr.addColorStop(0, g(k + 0.25)); gr.addColorStop(1, g(k - 0.1));
        x.fillStyle = gr; x.beginPath(); x.ellipse(px, py, R, R * 0.75, r() * 3, 0, 6.3); x.fill();
      });
    }
    x.lineWidth = 1.2;
    for (let i = 0; i < 26; i++) { let px = r() * S, py = r() * S; const pts = [[px, py]]; for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 34; py += (r() - 0.5) * 34; pts.push([px, py]); } wrap(() => { x.strokeStyle = g(0.2, 0.6); x.beginPath(); pts.forEach(([a, b], k) => (k ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); }); }
  }, 47);
  // rock: bands of strata (along x), broken by joints, with lichen-pale flecks
  const rock = tile((x, r, wrap) => {
    base(x, r, wrap, 0.5, 30, 90, 0.25);
    for (let y = 0; y < S; y += 8 + r() * 22) {
      const k = 0.35 + r() * 0.35, h = 3 + r() * 10;
      x.fillStyle = g(k, 0.55); x.fillRect(0, y, S, h);
      x.fillStyle = g(0.15, 0.7); x.fillRect(0, y + h, S, 1.6); // the shadowed seam under each band
      x.fillStyle = g(0.85, 0.35); x.fillRect(0, y, S, 1); // its lit top edge
    }
    for (let i = 0; i < 90; i++) { const px = r() * S, py = r() * S, l = 10 + r() * 30; wrap(() => { x.strokeStyle = g(0.14, 0.75); x.lineWidth = 1.4; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 8, py + l); x.stroke(); }); }
    for (let i = 0; i < 1600; i++) { x.fillStyle = g(0.6 + r() * 0.35, 0.5); x.fillRect(r() * S, r() * S, 2, 2); }
  }, 59);
  // snow: wind-packed, smooth ripples and a faint sparkle
  const snow = tile((x, r, wrap) => {
    base(x, r, wrap, 0.55, 40, 80, 0.12);
    for (let i = 0; i < 70; i++) {
      const py = r() * S, amp = 4 + r() * 8, f = (1 + (r() * 3 | 0)) * Math.PI * 2 / S, ph = r() * 6.28;
      x.strokeStyle = g(0.42, 0.35); x.lineWidth = 2 + r() * 3; x.beginPath();
      for (let px = 0; px <= S; px += 8) { const yy = py + Math.sin(px * f + ph) * amp; px ? x.lineTo(px, yy) : x.moveTo(px, yy); } x.stroke();
    }
    for (let i = 0; i < 700; i++) { x.fillStyle = g(0.95, 0.6); x.fillRect(r() * S, r() * S, 1, 1); }
  }, 71);
  return { grass, dirt, rock, snow };
}

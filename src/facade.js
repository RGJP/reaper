// What turns a box with a roof into a building: how its walls are made (logs, boards, battens, render that has come away
// in places, cast concrete in its panels), what frames its windows and doors, and all that is fixed to the outside and
// stands on the roof. Each kind of building has its own. None of it is solid, and it all goes into the island's shared
// meshes, so it adds triangles but no draw calls. Laid out in the house's own space: door in the +z wall, floor at FY.
import * as THREE from 'three';
import { mulberry32 } from './util.js';
import { COL, paint } from './props.js';

const FY = 0.2, SILL = 1.0, WW = 1.3;
const PI = Math.PI;

// kind: home (render), log, board, barn, adobe, shed (sheet metal), base (concrete)
export function dressHouse(W, f, { w, d, H, door, lintel, front, flat, pitch, wallM, roofM, kind, hangar, blind }) {
  const M = W.mats, [ox, oz] = W.old(f.x, f.z), rnd = mulberry32((Math.round(ox * 131) ^ Math.round(oz * 7177) ^ 0x51f15e) >>> 0), WH = Math.min(1.2, H - SILL - 0.35);
  const iron = paint('#3b3f42'), zinc = paint('#7c8286'), dark = paint('#2a2c2e'), timber = kind === 'board' ? M.bogWood : M.woodDark;
  const B = (x, y, z, bw, bh, bd, m) => W.fbox(f, x, y, z, bw, bh, bd, m, false);
  const G = (geo, x, y, z, m, rx = 0, ry = 0, rz = 0) => W.fmesh(f, geo, x, y, z, m, rx, ry, rz);
  const rod = (r, len, x, y, z, m, rx = 0, rz = 0, seg = 8) => G(new THREE.CylinderGeometry(r, r, len, seg), x, y, z, m, rx, 0, rz);

  // The four faces, each with its own way along (u) and out (o), so the same thing can be put on any of them.
  const faces = [
    { n: 'F', len: w, at: (u, o) => [u, d / 2 + o], x: true, wins: front.flatMap((c) => [c, -c]), door: true },
    { n: 'B', len: w, at: (u, o) => [-u, -d / 2 - o], x: true, wins: blind ? [] : [0] },
    { n: 'L', len: d, at: (u, o) => [-w / 2 - o, u], x: false, wins: [0] },
    { n: 'R', len: d, at: (u, o) => [w / 2 + o, -u], x: false, wins: [0] },
  ];
  // a box on a face: u along it, y up from the floor, `o` how far its middle stands off the wall
  const on = (F, u, y, bu, bh, bo, m, o = bo / 2) => { const [x, z] = F.at(u, o); B(x, FY + y, z, F.x ? bu : bo, bh, F.x ? bo : bu, m); };
  // a round bar lying along a face, or standing up against it
  const along = (F, u, y, o, r, len, m, seg = 8) => { const [x, z] = F.at(u, o); G(new THREE.CylinderGeometry(r, r, len, seg), x, FY + y, z, m, F.x ? 0 : PI / 2, 0, F.x ? PI / 2 : 0); };
  const up = (F, u, y0, y1, o, r, m, seg = 8) => { const [x, z] = F.at(u, o); rod(r, y1 - y0, x, FY + (y0 + y1) / 2, z, m, 0, 0, seg); };
  // what is left of a face between y0 and y1 once the windows and the doorway are taken out of it, `pad` round each
  const spans = (F, y0, y1, pad = 0.1, ends = 0) => {
    const holes = []; if (y1 > SILL - pad && y0 < SILL + WH + pad) for (const c of F.wins) holes.push([c - WW / 2 - pad, c + WW / 2 + pad]);
    if (F.door && y0 < lintel + pad) holes.push([-door / 2 - pad, door / 2 + pad]);
    holes.sort((a, b) => a[0] - b[0]); const out = []; let at = -F.len / 2 - ends;
    for (const [a, b] of holes) { if (a - at > 0.06) out.push([at, a]); at = Math.max(at, b); } if (F.len / 2 + ends - at > 0.06) out.push([at, F.len / 2 + ends]); return out;
  };
  const clear = (F, u, half, y0, y1) => spans(F, y0, y1, 0.12).some(([a, b]) => u - half >= a && u + half <= b);

  // ---- the walls ----
  if (kind === 'log') { // round logs, their ends crossing at the corners, chinked between
    const r = 0.145, n = Math.floor((H - 0.05) / (r * 1.86));
    for (const F of faces) for (let i = 0; i < n; i++) {
      const y = r + i * r * 1.86 + (F.x ? 0 : r * 0.93); if (y + r * 0.6 > H) continue;
      for (const [a, b] of spans(F, y - r, y + r, 0.1, 0.24)) { const [x, z] = F.at((a + b) / 2, 0.015); G(new THREE.CylinderGeometry(r * (0.95 + rnd() * 0.1), r * (0.95 + rnd() * 0.1), b - a, 9), x, FY + y, z, wallM, F.x ? 0 : PI / 2, 0, F.x ? PI / 2 : 0); }
    }
  } else if (kind === 'board') { // weatherboards, each lapping the one below
    const h = 0.21, n = Math.floor(H / h);
    for (const F of faces) for (let i = 0; i < n; i++) for (const [a, b] of spans(F, i * h, (i + 1) * h, 0.08)) {
      const [x, z] = F.at((a + b) / 2, 0.028); G(new THREE.BoxGeometry(b - a, h + 0.03, 0.026), x, FY + (i + 0.5) * h, z, i % 5 === 2 ? M.bogWood2 : wallM, F.n === 'B' ? 0.1 : -0.1, // (the sides too: hung upright, they lay in one plane and shimmered)
        F.x ? 0 : F.n === 'L' ? -PI / 2 : PI / 2, 0);
    }
  } else if (kind === 'barn') { // battens over the joints of the boards
    for (const F of faces) for (let u = -F.len / 2 + 0.3; u < F.len / 2 - 0.1; u += 0.46) {
      const cut = F.wins.some((c) => Math.abs(u - c) < WW / 2 + 0.12); if (F.door && Math.abs(u) < door / 2 + 0.12) { on(F, u, lintel + 0.05, 0.06, H - lintel - 0.05, 0.035, wallM); continue; }
      if (cut) { on(F, u, 0.35, 0.06, SILL - 0.5, 0.035, wallM); on(F, u, SILL + WH + 0.16, 0.06, H - SILL - WH - 0.16, 0.035, wallM); } else on(F, u, 0.35, 0.06, H - 0.35, 0.035, wallM);
    }
  } else if (kind === 'home' || kind === 'adobe') { // render fallen away in patches, low down and at the corners, the stone or brick showing
    const under = kind === 'adobe' ? M.adobeDark : paint('#8d8273');
    for (const F of faces) for (let k = 0, n = 2 + Math.floor(rnd() * 3); k < n; k++) {
      const s = 0.22 + rnd() * 0.42, u = (rnd() < 0.5 ? -1 : 1) * (F.len / 2 - 0.25 - rnd() * F.len * 0.32), y = rnd() < 0.7 ? 0.42 + rnd() * 0.3 : H - 0.5 - rnd() * 0.5; if (!clear(F, u, s, y - s * 0.6, y + s * 0.6)) continue;
      const P = []; for (let i = 0; i < 11; i++) { const a = i / 11 * PI * 2, q = s * (0.55 + rnd() * 0.45); P.push(new THREE.Vector2(Math.cos(a) * q, Math.max(0.37 - y, Math.sin(a) * q * 0.72))); }
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(P), { depth: 0.008 + k * 0.007, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.006, bevelSegments: 1 }), [x, z] = F.at(u, 0.001); // (each a little thicker than the last: where two of them meet they lay in one plane, and shimmered)
      G(g, x, FY + y, z, under, 0, F.n === 'F' ? 0 : F.n === 'B' ? PI : F.n === 'L' ? -PI / 2 : PI / 2);
    }
  } else if (kind === 'base') { // cast in panels: the joints between, the tie holes, a bumper at each corner
    const joint = paint('#45463f');
    for (const F of faces) {
      const n = Math.max(2, Math.round(F.len / 2.3));
      for (let i = 1; i < n; i++) { const u = -F.len / 2 + i / n * F.len; if (clear(F, u, 0.05, 0.4, H)) on(F, u, 0.36, 0.022, H - 0.36, 0.006, joint); else if (!(F.door && Math.abs(u) < door / 2)) { on(F, u, 0.36, 0.022, SILL - 0.45, 0.006, joint); on(F, u, SILL + WH + 0.14, 0.022, H - SILL - WH - 0.14, 0.006, joint); } }
      for (const [a, b] of spans(F, H - 0.62, H - 0.6)) on(F, (a + b) / 2, H - 0.62, b - a, 0.02, 0.006, joint);
      for (let i = 0; i < n; i++) for (const y of [0.75, H - 0.95]) for (const e of [-0.6, 0.6]) { const u = -F.len / 2 + (i + 0.5) / n * F.len + e; if (clear(F, u, 0.04, y - 0.04, y + 0.04)) { const [x, z] = F.at(u, 0.004); G(new THREE.CylinderGeometry(0.022, 0.022, 0.008, 8), x, FY + y, z, joint, F.x ? PI / 2 : 0, 0, F.x ? 0 : PI / 2); } }
    }
  } else if (kind === 'shed') { // sheeting on a frame: girts, corner and eaves flashing, rows of fixings
    for (const F of faces) {
      for (const y of [H * 0.36, H * 0.7]) for (const [a, b] of spans(F, y - 0.05, y + 0.05)) for (let u = a + 0.2; u < b; u += 0.62) on(F, u, y, 0.035, 0.035, 0.02, zinc);
      on(F, 0, H - 0.16, F.len + 0.1, 0.2, 0.05, iron);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { B(sx * (w / 2 + 0.03), FY, sz * (d / 2 - 0.1), 0.05, H, 0.24, iron); B(sx * (w / 2 - 0.1), FY, sz * (d / 2 + 0.03), 0.24, H, 0.05, iron); }
  }

  // a kerb round the foot of the walls, over the edge of the slab the house stands on
  for (const s of [-1, 1]) { B(0, FY - 0.1, s * (d / 2 + 0.085), w + 0.34, 0.115, 0.17, M.stone); B(s * (w / 2 + 0.085), FY - 0.1, 0, 0.17, 0.115, d, M.stone); }

  // ---- windows ----
  const casing = kind === 'base' || kind === 'shed' ? paint('#4b5053') : kind === 'adobe' || kind === 'log' || kind === 'barn' ? timber : M.trim, off = kind === 'log' ? 0.13 : 0.04, shutter = ['#4a5a4c', '#54616b', '#6a4a38', '#7a6a4e'][Math.floor(rnd() * 4)], shut = kind === 'home' && rnd() < 0.75;
  for (const F of faces) for (const c of F.wins) {
    const y1 = SILL + WH;
    for (const s of [-1, 1]) on(F, c + s * (WW / 2 + 0.05), SILL - 0.06, 0.12, WH + 0.12, off + 0.03, casing);
    on(F, c, y1 - 0.01, WW + 0.32, kind === 'adobe' ? 0.18 : 0.13, off + 0.04, casing); if (kind !== 'adobe') on(F, c, y1 + 0.12, WW + 0.4, 0.035, off + 0.1, casing); // head, and the drip over it
    on(F, c, SILL - 0.09, WW + 0.3, 0.07, off + 0.12, kind === 'home' || kind === 'base' ? M.stone : casing); on(F, c, SILL - 0.2, WW + 0.1, 0.11, off, casing);
    if (shut) for (const s of [-1, 1]) { // louvred shutters, folded back against the wall
      const u = c + s * (WW / 2 + 0.41), P = paint(shutter); if (Math.abs(u) + 0.32 > F.len / 2 || (F.door && Math.abs(u) - 0.32 < door / 2 + 0.1)) continue;
      for (const e of [-1, 1]) on(F, u + e * 0.245, SILL - 0.04, 0.06, WH + 0.04, 0.045, P, 0.045); for (const y of [SILL - 0.04, SILL + WH * 0.5, y1 - 0.07]) on(F, u, y, 0.46, 0.07, 0.045, P, 0.045);
      for (let i = 0; i < 12; i++) { const y = SILL + 0.06 + i / 12 * (WH - 0.12), [x, z] = F.at(u, 0.042); if (Math.abs(y + 0.03 - SILL - WH * 0.5) < 0.06) continue; G(new THREE.BoxGeometry(0.44, 0.075, 0.01), x, FY + y + 0.04, z, P, F.n === 'B' ? -0.55 : 0.55, F.x ? 0 : F.n === 'L' ? -PI / 2 : PI / 2, 0); }
      for (const y of [SILL + 0.12, y1 - 0.16]) on(F, c + s * (WW / 2 + 0.13), y, 0.08, 0.05, 0.03, iron, 0.07);
    }
    if (kind === 'base' || kind === 'shed') { // bars, and a steel hood against the rain
      for (let i = 0; i < 7; i++) up(F, c - WW / 2 + (i + 0.5) / 7 * WW, SILL - 0.02, y1 + 0.02, 0.085, 0.0095, iron, 6);
      for (const y of [SILL + 0.18, y1 - 0.22]) on(F, c, y, WW + 0.16, 0.035, 0.012, iron, 0.085);
      const [x, z] = F.at(c, 0.19); G(new THREE.BoxGeometry(WW + 0.42, 0.02, 0.36), x, FY + y1 + 0.24, z, zinc, F.n === 'B' ? -0.35 : 0.35, F.x ? 0 : F.n === 'L' ? -PI / 2 : PI / 2, 0); for (const s of [-1, 1]) on(F, c + s * (WW / 2 + 0.196), y1 + 0.114, 0.02, 0.186, 0.28, zinc, 0.15); // (its cheeks just outside the drip, not level with its ends)
    }
  }

  // ---- the doorway ----
  const Fr = faces[0], big = door > 3;
  if (!big) {
    on(Fr, 0, lintel - 0.02, door + 0.42, 0.17, off + 0.05, casing); on(Fr, 0, lintel + 0.15, door + 0.5, 0.04, off + 0.12, casing); // the head of the frame
    B(0, FY - 0.005, d / 2 - 0.1, door, 0.025, 0.34, kind === 'base' ? zinc : timber); // threshold
    { // the leaf, standing open: rails, panels, hinges, a handle and a closer
      const lx = 0.04 - door / 2, z1 = d / 2 - 0.25 - 0.02, L = door - 0.12, zc = d / 2 - 0.25 - door / 2 + 0.05, h = lintel - 0.04, lm = kind === 'base' || kind === 'shed' ? paint('#4d5a50') : timber;
      for (const s of [-1, 1]) {
        const x = lx + s * 0.037; for (const e of [-1, 1]) B(x, FY, zc + e * (L / 2 - 0.07), 0.022, h, 0.14, lm); for (const y of [0, h * 0.46, h - 0.16]) B(x, FY + y, zc, 0.022, 0.16, L, lm);
        if (kind !== 'base') for (const [y, q] of [[0.24, h * 0.46 - 0.32], [h * 0.46 + 0.24, h * 0.54 - 0.48]]) B(lx + s * 0.03, FY + y, zc, 0.018, q, L - 0.42, lm);
        B(lx + s * 0.055, FY + 1.0, zc - L / 2 + 0.09, 0.03, 0.16, 0.05, zinc); B(lx + s * 0.085, FY + 1.06, zc - L / 2 + 0.14, 0.02, 0.022, 0.14, zinc);
      }
      for (const y of [0.25, h * 0.5, h - 0.3]) B(lx, FY + y, z1, 0.085, 0.12, 0.03, iron);
      if (kind === 'base') { B(lx + 0.05, FY + 0.02, zc, 0.008, 0.3, L - 0.1, zinc); B(lx + 0.07, FY + h - 0.12, zc + 0.2, 0.06, 0.07, 0.24, zinc); }
    }
    // over it: a tiled canopy on brackets, a timber awning, or a concrete slab hung on rods
    const cw = door + 0.9, cy = lintel + 0.42, room = H - cy;
    if (room > 0.12) {
      if (kind === 'base' || kind === 'shed') {
        B(0, FY + cy - 0.06, d / 2 + 0.5, cw, 0.1, 1.0, kind === 'base' ? M.stone : zinc); B(0, FY + cy - 0.09, d / 2 + 0.98, cw + 0.03, 0.15, 0.05, iron);
        for (const s of [-1, 1]) G(new THREE.CylinderGeometry(0.014, 0.014, Math.hypot(0.8, Math.min(0.55, room)), 6), s * (cw / 2 - 0.15), FY + cy + Math.min(0.55, room) / 2, d / 2 + 0.42, iron, -Math.atan2(0.8, Math.min(0.55, room)), 0, 0);
      } else {
        const rm = kind === 'adobe' ? timber : roofM; G(new THREE.BoxGeometry(cw, 0.07, 1.05), 0, FY + cy + 0.02, d / 2 + 0.47, rm, 0.32, 0, 0); G(new THREE.BoxGeometry(cw + 0.06, 0.12, 0.05), 0, FY + cy - 0.15, d / 2 + 0.97, casing, 0.32, 0, 0);
        for (const s of [-1, 1]) { const x = s * (cw / 2 - 0.12); B(x, FY + cy - 0.62, d / 2 + 0.06 + off, 0.09, 0.7, 0.09, timber); B(x, FY + cy - 0.13, d / 2 + 0.45, 0.08, 0.09, 0.8, timber); G(new THREE.BoxGeometry(0.075, 0.075, 0.82), x, FY + cy - 0.34, d / 2 + 0.38, timber, -0.78, 0, 0); }
      }
    }
    { // a lamp beside the door, a bell or a card reader under it
      const u = -door / 2 - 0.42; if (Math.abs(u) + 0.1 < w / 2) { on(Fr, u, 2.02, 0.1, 0.16, 0.03, iron, off); on(Fr, u, 2.13, 0.03, 0.03, 0.18, iron, off + 0.1); const [x, z] = Fr.at(u, off + 0.17); G(new THREE.CylinderGeometry(0.045, 0.06, 0.15, 8), x, FY + 2.03, z, paint(COL.lamp)); G(new THREE.ConeGeometry(0.1, 0.07, 10), x, FY + 2.14, z, iron); on(Fr, u, 1.25, 0.075, 0.12, 0.025, dark, off); }
    }
    B(0, FY - 0.52, d / 2 + 0.95, door + 1.0, 0.32, 0.5, M.stone); // a second, lower step
    for (let i = 0; i < 5; i++) B(-0.32 + i * 0.16, FY + 0.001, d / 2 + 0.42, 0.13, 0.018, 0.46, dark); // mat
  } else {
    on(Fr, 0, lintel, door + 0.5, 0.26, 0.1, casing); for (const s of [-1, 1]) on(Fr, s * (door / 2 + 0.14), 0, 0.28, lintel, 0.096, casing);
    if (kind === 'barn') { // the rail its doors slid along, one leaf hung back as far as the window lets it, and the hoist for the loft
      on(Fr, 0, lintel + 0.3, Math.min(w - 0.3, door * 2), 0.07, 0.08, iron, 0.1); for (let u = -door; u <= door; u += door / 4) if (Math.abs(u) < w / 2 - 0.2) on(Fr, u, lintel + 0.24, 0.05, 0.2, 0.05, iron, 0.06);
    }
    if (kind === 'shed' && !hangar) { // the roller door wound up in its box, its guides, and a striped edge to each side
      on(Fr, 0, lintel + 0.02, door + 0.44, Math.min(0.5, H - lintel - 0.05), 0.42, zinc, 0.24); for (const s of [-1, 1]) { on(Fr, s * (door / 2 + 0.07), 0, 0.1, lintel, 0.12, iron, 0.08); for (let i = 0; i < 6; i++) on(Fr, s * (door / 2 + 0.23), 0.02 + i * 0.2, 0.13, 0.2, 0.02, paint(i % 2 ? '#1f2021' : COL.yellow), 0.105); }
      for (let i = 0; i < 9; i++) on(Fr, 0, lintel - 0.06 - i * 0.055, door, 0.045, 0.03, zinc, -0.06);
    }
  }

  // ---- roofs with a pitch ----
  if (!flat) {
    const half = d / 2 + 0.5, rise = half * Math.tan(pitch), L = half / Math.cos(pitch), y0 = FY + H + 0.3, over = w / 2 + 0.4, snow = roofM === M.roofSnow;
    const slope = (s, k, up0) => [s * half * (1 - k), y0 + rise * k + up0 / Math.cos(pitch)]; // a point k of the way up a side: [z, y]
    for (const s of [-1, 1]) {
      // gutter on its brackets, and a downpipe at one corner, swan-necked back to the wall
      const gz = s * (half + 0.07), gy = FY + H + 0.27; G(new THREE.CylinderGeometry(0.075, 0.075, w + 0.86, 8, 1, true, PI / 2, PI), 0, gy, gz, zinc, 0, 0, PI / 2); G(new THREE.CylinderGeometry(0.066, 0.066, w + 0.84, 8, 1, true, PI / 2, PI).scale(-1, 1, 1), 0, gy + 0.004, gz, dark, 0, 0, PI / 2);
      const px = s * (w / 2 - 0.16), wz = s * (d / 2 + 0.09 + off * 0.8), dz = gz - wz; rod(0.036, 0.16, px, gy - 0.13, gz, zinc); G(new THREE.CylinderGeometry(0.036, 0.036, Math.hypot(dz, 0.34), 8), px, gy - 0.36, (gz + wz) / 2, zinc, Math.atan2(dz, 0.34), 0, 0);
      rod(0.036, gy - 0.5 - FY + 0.1, px, (gy - 0.5 + FY - 0.1) / 2, wz, zinc); for (const y of [0.6, H * 0.5, H - 0.5]) B(px, FY + y, wz, 0.11, 0.035, 0.09, iron); G(new THREE.CylinderGeometry(0.036, 0.04, 0.2, 8), px, FY - 0.08, wz + s * 0.07, zinc, s * -0.9, 0, 0);
      // rafter ends under the eaves
      for (let x = -over + 0.25; x < over - 0.1; x += 0.62) { const [z, y] = slope(s, 0.13, -0.15); G(new THREE.BoxGeometry(0.075, 0.12, 0.62), x, y, z, timber, s * pitch, 0, 0); }
      // bargeboards up both gables, with the roof's edge turned over them
      for (const e of [-1, 1]) { const [z, y] = slope(s, 0.5, -0.02); G(new THREE.BoxGeometry(0.05, 0.26, L + 0.06), e * (over + 0.02), y - 0.02, z, kind === 'log' || kind === 'board' || kind === 'barn' ? timber : M.trim, s * pitch, 0, 0); G(new THREE.BoxGeometry(0.16, 0.05, L + 0.1), e * (over - 0.02), y + 0.13, z, roofM, s * pitch, 0, 0); }
      if (snow) for (let x = -over + 0.1; x < over; x += 0.13 + rnd() * 0.16) { const h = 0.1 + rnd() * rnd() * 0.5; G(new THREE.ConeGeometry(0.018 + h * 0.03, h, 5), x, gy - 0.07 - h / 2, gz, paint('#c9dbe6'), PI, 0, 0); } // icicles
      if (snow) G(new THREE.CapsuleGeometry(0.13, w + 0.55, 3, 8), 0, y0 + 0.06, s * (half - 0.02), M.roofSnow, 0, 0, PI / 2); // the snow curling over the eaves
    }
    // ridge tiles, each lapping the next
    const ry = y0 + rise; for (let x = -over; x < over - 0.05; x += 0.36) G(new THREE.CylinderGeometry(0.15, 0.165, 0.42, 9, 1, false, 0, PI), x + 0.2, ry + 0.0, 0, roofM, PI / 2, PI / 2, 0);
    // the gables: a louvred vent, or in a barn the loft door under its hoist
    const gh = (d / 2) * Math.tan(pitch), gb = FY + H + 0.22;
    for (const e of [-1, 1]) {
      const X = (o) => e * (w / 2 + o); B(X(0.03), gb - 0.1, 0, 0.07, 0.16, d + 0.1, kind === 'home' ? M.trim : timber);
      if (kind === 'barn') {
        B(X(0.02), gb + 0.12, 0, 0.05, 1.5, 1.3, timber); for (const y of [0.2, 0.82, 1.44]) B(X(0.06), gb + 0.12 + y - 0.06, 0, 0.04, 0.13, 1.3, M.trim); for (const z of [-0.6, 0.6]) B(X(0.06), gb + 0.12, z, 0.04, 1.5, 0.12, M.trim);
        for (const s of [-1, 1]) G(new THREE.BoxGeometry(0.03, 0.1, 1.25), X(0.065), gb + 0.56 + (s > 0 ? 0 : 0.62), 0, M.trim, s * 0.42, 0, 0); if (e > 0) { B(X(0.5), gb + 2.0, 0, 1.1, 0.16, 0.14, timber); G(new THREE.TorusGeometry(0.1, 0.03, 6, 12), X(0.85), gb + 1.86, 0, iron); rod(0.012, 1.5, X(0.85), gb + 1.05, 0.1, paint('#8f7d58')); }
      } else if (gh > 0.9) { const y = gb + gh * 0.36; B(X(0.02), y - 0.05, 0, 0.05, 0.6, 0.6, casing); for (let i = 0; i < 6; i++) G(new THREE.BoxGeometry(0.075, 0.012, 0.46), X(0.05), y + 0.06 + i * 0.075, 0, dark, 0, 0, -e * 0.6); }
      if (kind === 'log') for (let i = 0; i < Math.floor(gh / 0.27) - 1; i++) { const y = 0.15 + i * 0.27, l = d * (1 - (y + 0.12) / gh); if (l > 0.3) G(new THREE.CylinderGeometry(0.14, 0.14, l, 9), X(-0.02), gb + y, 0, wallM, PI / 2, 0, 0); }
      if (kind === 'board') for (let i = 0; i < Math.floor(gh / 0.21); i++) { const y = i * 0.21, l = d * (1 - (y + 0.2) / gh); if (l > 0.2) B(X(0.0), gb + y, 0, 0.05 + (i % 2) * 0.012, 0.2, l, wallM); }
    }
    // on the slopes: a rooflight, a soil pipe in its lead collar, a dish
    if (kind !== 'barn') {
      const s = rnd() < 0.5 ? 1 : -1, x = -w * (0.16 + rnd() * 0.1); let [z, y] = slope(s, 0.52, 0.12); G(new THREE.BoxGeometry(0.86, 0.09, 1.1), x, y, z, iron, s * pitch, 0, 0); [z, y] = slope(s, 0.52, 0.17); G(new THREE.BoxGeometry(0.72, 0.03, 0.96), x, y, z, paint('#2c3a42'), s * pitch, 0, 0);
      [z, y] = slope(-s, 0.6, 0.12); rod(0.055, 0.75, -x * 0.7, y + 0.25, z, iron); G(new THREE.CylinderGeometry(0.075, 0.16, 0.12, 10), -x * 0.7, y + 0.02, z, zinc); G(new THREE.ConeGeometry(0.1, 0.07, 10), -x * 0.7, y + 0.66, z, iron);
      if (kind === 'home' && rnd() < 0.7) { const X = w / 2 + 0.08, Y = FY + H - 0.35; B(X, Y, d / 2 - 0.7, 0.1, 0.1, 0.1, iron); B(X + 0.12, Y + 0.02, d / 2 - 0.7, 0.24, 0.04, 0.04, iron); G(new THREE.SphereGeometry(0.34, 14, 6, 0, PI * 2, 0, 0.75), X + 0.12, Y + 0.12, d / 2 - 0.7, paint('#a9adac'), 0, 0, PI - 0.6 + PI); }
    }
  }

  // ---- flat roofs ----
  const roofY = FY + H + 0.52, Q = { x: w / 2 - 0.4, z: d / 2 - 0.4 };
  if (flat && !hangar) {
    if (kind === 'adobe') { // the ends of the roof beams, the soft top of the wall, spouts to throw the rain clear
      for (let x = -w / 2 + 0.45; x < w / 2 - 0.3; x += 0.85) for (const s of [-1, 1]) G(new THREE.CylinderGeometry(0.085 + rnd() * 0.015, 0.085, 0.62, 9), x, FY + H - 0.18, s * (d / 2 + 0.2), timber, PI / 2, 0, 0);
      for (const s of [-1, 1]) { G(new THREE.CapsuleGeometry(0.17, w + 0.36, 3, 9), 0, roofY + 0.14, s * (d / 2 + 0.2), wallM, 0, 0, PI / 2); G(new THREE.CapsuleGeometry(0.17, d + 0.36, 3, 9), s * (w / 2 + 0.2), roofY + 0.14, 0, wallM, PI / 2, 0, 0); G(new THREE.CylinderGeometry(0.09, 0.07, 0.75, 8, 1, true, 0, PI).rotateY(0), s * (w / 2 + 0.5), roofY - 0.02, -d * 0.28, paint('#8a5a3c'), 0, 0, PI / 2); }
      B(-w * 0.22, roofY - 0.05, -d * 0.18, 0.75, 1.0, 0.75, wallM); B(-w * 0.22, roofY + 0.95, -d * 0.18, 0.85, 0.07, 0.85, M.adobeDark); for (const e of [-1, 1]) B(-w * 0.22 + e * 0.32, roofY + 1.02, -d * 0.18, 0.1, 0.2, 0.7, wallM); B(-w * 0.22, roofY + 1.22, -d * 0.18, 0.95, 0.06, 0.95, M.adobeDark); // the hood of a chimney
      rod(0.28, 0.85, w * 0.25, roofY + 0.55, d * 0.12, paint('#3f5d74'), 0, 0, 16); rod(0.29, 0.03, w * 0.25, roofY + 0.98, d * 0.12, dark, 0, 0, 16); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B(w * 0.25 + a * 0.2, roofY - 0.05, d * 0.12 + b * 0.2, 0.05, 0.2, 0.05, iron); // a water tank
    } else {
      B(0, roofY - 0.004, 0, w + 0.2, 0.02, d + 0.2, paint(COL.asphalt)); for (let x = -w / 2 + 1; x < w / 2; x += 1.05) B(x, roofY + 0.014, 0, 0.07, 0.008, d + 0.1, paint('#48494c')); // felt in lapped strips
      const n = w * d > 60 ? 3 : 2; for (let i = 0; i < n; i++) { const x = -Q.x * 0.8 + rnd() * Q.x * 1.6, z = (i % 2 ? 1 : -1) * Q.z * (0.45 + rnd() * 0.35); rod(0.1, 0.42, x, roofY + 0.2, z, zinc, 0, 0, 12); G(new THREE.SphereGeometry(0.2, 14, 8, 0, PI * 2, 0, PI * 0.62), x, roofY + 0.46, z, zinc); for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2; G(new THREE.BoxGeometry(0.012, 0.2, 0.05), x + Math.cos(a) * 0.17, roofY + 0.44, z + Math.sin(a) * 0.17, iron, 0, -a, 0); } } // turning vents
      if (kind === 'base') {
        // the plant that stands there already (bases.js): its fan, its slats, its feet, the ducts and pipes that serve it
        const ax = w / 4, az = -d / 5, ay = FY + H + 0.5; G(new THREE.TorusGeometry(0.34, 0.03, 6, 20), ax, ay + 0.98, az, iron, PI / 2, 0, 0); for (let k = 0; k < 5; k++) G(new THREE.BoxGeometry(0.62, 0.012, 0.09), ax, ay + 0.965, az, zinc, 0.35, k * PI / 5, 0); G(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10), ax, ay + 0.99, az, iron);
        for (let i = 0; i < 9; i++) { B(ax, ay + 0.12 + i * 0.08, az + 0.56, 1.3, 0.03, 0.03, iron); B(ax + 0.76, ay + 0.12 + i * 0.08, az, 0.03, 0.03, 0.9, iron); }
        const L2 = Math.min(ax + w / 2 - 1.2, 3.2); B(ax - 0.75 - L2 / 2, ay + 0.16, az, L2, 0.34, 0.42, zinc); for (let x = 0.5; x < L2; x += 0.8) { B(ax - 0.75 - x, ay + 0.14, az, 0.05, 0.38, 0.46, iron); B(ax - 0.75 - x, ay, az, 0.05, 0.16, 0.36, iron); } B(ax - 0.75 - L2, ay, az, 0.5, 0.5, 0.5, zinc);
        for (const e of [0, 0.09]) { G(new THREE.CylinderGeometry(0.024, 0.024, d * 0.42, 7), ax + 0.35 + e, ay + 0.1, az + 0.55 + d * 0.2, paint(e ? '#a06a3e' : '#2f3133'), PI / 2, 0, 0); }
        rod(0.02, 2.2, -Q.x, ay + 1.1, -Q.z, iron); for (const [y, l] of [[1.5, 0.7], [1.8, 0.5], [2.05, 0.35]]) B(-Q.x, ay + y, -Q.z, l, 0.018, 0.018, zinc); // an aerial
      } else for (let i = 0; i < 2; i++) { const x = (i ? 0.25 : -0.25) * w; B(x, roofY, 0, 1.3, 0.14, Math.min(3.2, d * 0.5), iron); G(new THREE.BoxGeometry(1.16, 0.05, Math.min(3.05, d * 0.5 - 0.15)), x, roofY + 0.18, 0, paint('#5d6d72')); }
      for (const s of [-1, 1]) { // rainwater: a hopper under the parapet and a pipe down
        const F = faces[1], u = s * (w / 2 - 0.45); on(F, u, H - 0.05, 0.26, 0.24, 0.2, zinc, 0.14); up(F, u, 0.1, H, 0.1, 0.045, zinc); for (const y of [0.5, H * 0.5, H - 0.5]) on(F, u, y, 0.15, 0.04, 0.06, iron, 0.06);
      }
    }
  }

  // ---- fixed to the walls ----
  if (kind === 'base' || kind === 'shed') {
    const F = faces[2], y = Math.min(H - 0.45, 2.75), L = F.len - 0.7; // conduit along the side, dropping to its boxes; a tray of cables over it
    along(F, 0, y, 0.05, 0.018, L, zinc, 6); along(F, 0, y - 0.07, 0.05, 0.018, L, zinc, 6); for (let u = -L / 2; u <= L / 2; u += 0.9) on(F, u, y - 0.12, 0.04, 0.17, 0.03, iron);
    for (const u of [-L / 2 + 0.25, L / 2 - 0.3]) if (clear(F, u, 0.25, 0.9, y - 0.1)) { up(F, u, 1.55, y, 0.05, 0.016, zinc, 6); on(F, u, 1.0, 0.42, 0.58, 0.18, paint('#868b86')); on(F, u, 1.05, 0.34, 0.48, 0.02, paint('#767b77'), 0.19); on(F, u + 0.13, 1.24, 0.03, 0.08, 0.03, dark, 0.205); on(F, u - 0.06, 1.36, 0.12, 0.1, 0.006, paint(COL.yellow), 0.203); }
    const V = faces[3], vu = V.len / 2 - 0.95; if (clear(V, vu, 0.42, H - 1.2, H - 0.45)) { on(V, vu, H - 1.15, 0.8, 0.62, 0.06, iron); for (let i = 0; i < 7; i++) { const [x, z] = V.at(vu, 0.08); G(new THREE.BoxGeometry(0.09, 0.012, 0.7), x, FY + H - 1.07 + i * 0.075, z, zinc, 0, 0, -0.6); } } // a louvred vent
    if (kind === 'base') { // the unit by the door (bases.js): its fan and grille
      const x = w / 2 - 1.2, z = d / 2 + 0.56, yy = 1.95; G(new THREE.TorusGeometry(0.25, 0.018, 6, 18), x - 0.12, yy, z, iron); for (let k = 0; k < 4; k++) G(new THREE.TorusGeometry(0.05 + k * 0.05, 0.005, 4, 16), x - 0.12, yy, z + 0.006, iron); for (let k = 0; k < 3; k++) G(new THREE.BoxGeometry(0.46, 0.07, 0.008), x - 0.12, yy, z - 0.004, dark, 0, 0, k * PI / 3);
      for (const e of [-1, 1]) B(x + e * 0.32, 1.42, d / 2 + 0.25, 0.04, 0.2, 0.5, iron); G(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), x + 0.5, 1.7, d / 2 + 0.08, dark);
    }
  } else {
    const F = faces[3], u = F.len / 2 - 0.55; if (clear(F, u, 0.2, 1.2, 1.9)) { on(F, u, 1.25, 0.3, 0.44, 0.14, paint('#7f847f'), 0.07 + off); up(F, u, 1.69, H, 0.05 + off, 0.013, iron, 6); } // the meter
    if (kind !== 'adobe' && rnd() < 0.8) { // firewood stacked under the eaves
      const S = faces[2], c = -S.len / 2 + 1.0; if (S.len > 4) for (let r = 0; r < 6; r++) for (let i = 0; i < 8 - (r % 2); i++) { const [x, z] = S.at(c - 0.55 + i * 0.15 + (r % 2) * 0.075, 0.2 + off); G(new THREE.CylinderGeometry(0.064 + rnd() * 0.012, 0.066, 0.36 + rnd() * 0.05, 7), x, FY - 0.1 + 0.07 + r * 0.128, z, rnd() < 0.5 ? M.wood : timber, F.x ? PI / 2 : 0, 0, PI / 2); }
    }
  }
}

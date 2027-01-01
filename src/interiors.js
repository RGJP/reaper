// Furniture. Every building gets the inside its use calls for: desks with computers switched on
// in a headquarters, bunks and lockers in a barracks, racking in a warehouse, benches and tool
// chests in a hangar, a kitchen and a bed in a village house. Pieces stand against the walls,
// clear of the doorway, the windows, loot, chests and whatever a base has already put inside
// (consoles, vehicles, the commander's spot), and go into the world's merged geometry; screens
// share one glowing texture atlas, one mesh per building.
import * as THREE from 'three';
import { boxGeo } from './quick.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, made } from './props.js';
import { AT, cellAt } from './shrike.js';
import * as Q from './softgoods.js';

const T = 0.25, FY = 0.2; // wall thickness and floor height in a house's own frame (see World.house)
const C = {
  desk: '#6b6f6a', deskTop: '#8a8c84', wood: '#7a5a3c', woodDark: '#4e3826', woodLight: '#a07c55', steel: '#7c8389', steelDark: '#50565b',
  black: '#1c1d1f', plastic: '#2a2c2e', beige: '#bdb6a0', paper: '#e6e2d4', olive: '#5d6446', oliveDark: '#454b34', mattress: '#6a6e5a',
  blanket: '#4a5238', pillow: '#c9c5b6', red: '#8e2f28', orange: '#c4692a', blue: '#3e5a78', fabric: '#6b5a4a', sofa: '#5b4c42', rug: '#7a3f34',
  white: '#d8d8d2', cream: '#d9cfb4', tile: '#9da3a0', crate: '#8d7350', hay: '#b89d55', screenOff: '#0d1012', led: '#59d16a',
};
// what the furniture is made of (surface.js)
made({
  paint: [C.desk, C.steel, C.steelDark, C.beige, C.olive, C.oliveDark, C.red, C.orange, C.blue, C.white, C.cream], table: [C.deskTop, C.wood, C.woodDark, C.woodLight], rubber: [C.black, C.plastic],
  cloth: [C.mattress, C.pillow], knit: [C.blanket, C.sofa], canvas: [C.fabric], carpet: [C.rug], tiles: [C.tile], planks: [C.crate], grass: [C.hay],
});
// bedding, upholstery, clothes, bags
const BED = ['#5f4c58', '#475a70', '#71593f'], PILLOWS = ['#8a5a3c', '#4c685b', '#c6c1b1'], SEATS = ['#5b4c43', '#58665a', '#66493a', '#4b5362'], COATS = ['#4b5239', '#303b4b', '#695b4b', '#5c6347'], BAGS = ['#5c6446', '#464c35', '#3b3b39', '#6a5b4a', '#3f5a77'], HIDE = '#2b231d', SOLE = '#171615', SHEET = '#cfcabb', BURLAP = '#c5b58b';
made({ knit: SEATS, canvas: [...COATS, ...BAGS], cloth: [...BED, ...PILLOWS, SHEET, '#a99c7c', '#b8ab88', '#c8b88e'], burlap: [BURLAP], leather: [HIDE], rubber: [SOLE] });
const mat = (c) => paint(c);
export const GLOW = new THREE.MeshBasicMaterial({ color: '#fff3d2' }); // a lit tube or bulb: the same in every building, so it merges

// ---------------- screens: one atlas of desktops, maps and camera feeds ----------------
const TW = 256, TH = 160, COLS = 4, AW = TW * COLS, AH = 512;
const SCR = { desktop: 0, map: 1, cctv: 2, terminal: 3, mail: 4, news: 5, radar: 6, lock: 7, stock: 8, folder: 9, sat: 10, graphs: 11 };
let atlas = null;
function screenMaterial() {
  if (atlas) return atlas;
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
  const x = cv.getContext('2d');
  let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const tile = (i, fn) => { x.save(); x.translate((i % COLS) * TW, Math.floor(i / COLS) * TH); x.beginPath(); x.rect(0, 0, TW, TH); x.clip(); fn(); x.restore(); };
  const rect = (c, a, b, w, h) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
  const text = (t, a, b, c = '#222', size = 8, bold = false) => { x.fillStyle = c; x.font = `${bold ? 'bold ' : ''}${size}px Arial, sans-serif`; x.fillText(t, a, b); };
  const wallpaper = (c1, c2) => {
    const g = x.createLinearGradient(0, 0, TW, TH); g.addColorStop(0, c1); g.addColorStop(1, c2); rect(g, 0, 0, TW, TH);
    x.fillStyle = 'rgba(255,255,255,0.07)'; x.beginPath(); x.moveTo(0, 120); x.quadraticCurveTo(90, 70, 256, 110); x.lineTo(256, 160); x.lineTo(0, 160); x.fill();
    for (let i = 0; i < 4; i++) { rect('rgba(255,255,255,0.75)', 8, 8 + i * 26, 14, 12); rect('rgba(255,255,255,0.5)', 6, 22 + i * 26, 18, 2); } // icons down the left
  };
  const taskbar = (clock = '14:32') => {
    rect('rgba(20,24,30,0.92)', 0, TH - 14, TW, 14);
    x.fillStyle = '#4aa3df'; x.beginPath(); x.arc(9, TH - 7, 4.5, 0, Math.PI * 2); x.fill(); // the start button
    rect('#3a3f47', 18, TH - 11, 60, 8); text('Search', 21, TH - 4.5, '#9aa3ad', 6);
    for (let i = 0; i < 5; i++) rect(['#e8b84a', '#4a8fe8', '#56b45a', '#d8573e', '#9a6ad8'][i], 86 + i * 13, TH - 11, 9, 8);
    rect('#7fb0e0', 86, TH - 2, 9, 1.5);
    text(clock, TW - 30, TH - 4.5, '#e6e9ee', 7);
  };
  const win = (a, b, w, h, title, active = true) => {
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(a + 2, b + 3, w, h);
    rect('#f3f4f6', a, b, w, h); rect(active ? '#dfe4ea' : '#eceef0', a, b, w, 12);
    text(title, a + 5, b + 8.5, '#30343a', 7);
    rect('#30343a', a + w - 30, b + 6, 5, 1); x.strokeStyle = '#30343a'; x.lineWidth = 1; x.strokeRect(a + w - 20.5, b + 3.5, 5, 5);
    rect('#d8443a', a + w - 11, b, 11, 12); text('x', a + w - 7.5, b + 8.5, '#fff', 7);
  };
  tile(SCR.desktop, () => { // a spreadsheet open on the desktop
    wallpaper('#1d4e89', '#2a8f9e'); win(34, 12, 200, 128, 'Fuel_Allocation_Q3.xlsx');
    rect('#1f7244', 34, 24, 200, 9); for (let i = 0; i < 6; i++) text(['File', 'Home', 'Insert', 'Data', 'View', 'Help'][i], 38 + i * 26, 31, '#fff', 6);
    for (let r = 0; r < 11; r++) for (let c = 0; c < 6; c++) {
      x.strokeStyle = '#d0d4d8'; x.strokeRect(40 + c * 31.5, 37 + r * 9, 31.5, 9);
      if (r === 0) rect('#e7ebef', 40.5 + c * 31.5, 37.5, 30.5, 8);
      if (c === 0 && r) text(['DEPOT A', 'DEPOT B', 'FOB 2', 'RADAR', 'AIRSTRIP', 'FUEL 1', 'FUEL 2', 'HQ', 'MOTOR', 'TOTAL'][r - 1], 42, 44 + r * 9, '#333', 5.5);
      else if (r) text(String(Math.round(R() * 9000 + 200)), 43 + c * 31.5, 44 + r * 9, r === 10 ? '#1f7244' : '#333', 5.5);
    }
    taskbar('09:41');
  });
  tile(SCR.map, () => { // tactical map with overlays
    rect('#0f1418', 0, 0, TW, TH); win(4, 4, 248, 140, 'TACMAP - SECTOR 4');
    rect('#c9c6a6', 6, 17, 244, 125);
    x.fillStyle = '#9fb07a'; for (let i = 0; i < 9; i++) { x.beginPath(); x.ellipse(20 + R() * 220, 25 + R() * 110, 12 + R() * 30, 8 + R() * 20, R() * 3, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#7fa3c0'; x.beginPath(); x.ellipse(190, 110, 40, 22, 0.4, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(110,80,40,0.45)'; for (let i = 0; i < 7; i++) { x.beginPath(); x.ellipse(90, 70, 15 + i * 9, 10 + i * 6, 0.3, 0, Math.PI * 2); x.stroke(); }
    x.strokeStyle = 'rgba(0,0,0,0.18)'; for (let i = 0; i < 12; i++) { x.beginPath(); x.moveTo(6 + i * 21, 17); x.lineTo(6 + i * 21, 142); x.moveTo(6, 17 + i * 11); x.lineTo(250, 17 + i * 11); x.stroke(); }
    x.strokeStyle = '#5a5a5a'; x.lineWidth = 2; x.beginPath(); x.moveTo(6, 100); x.bezierCurveTo(80, 90, 120, 40, 250, 50); x.stroke(); x.lineWidth = 1;
    for (const [a, b] of [[70, 60], [150, 45], [200, 80], [120, 115]]) { rect('#c0302a', a - 4, b - 4, 8, 8); text('X', a - 2.5, b + 3, '#fff', 7, true); }
    for (const [a, b] of [[40, 110], [100, 85]]) { x.fillStyle = '#2a5fc0'; x.beginPath(); x.arc(a, b, 4.5, 0, Math.PI * 2); x.fill(); }
    x.strokeStyle = '#c0302a'; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(40, 110); x.lineTo(100, 85); x.lineTo(150, 45); x.stroke(); x.setLineDash([]);
  });
  tile(SCR.cctv, () => { // four camera feeds
    rect('#050607', 0, 0, TW, TH);
    for (let i = 0; i < 4; i++) {
      const a = (i % 2) * 128, b = Math.floor(i / 2) * 80, g = x.createLinearGradient(0, b, 0, b + 80);
      g.addColorStop(0, '#4f5a5c'); g.addColorStop(1, '#2b3132'); rect(g, a + 1, b + 1, 126, 78);
      rect('#596364', a + 10 + R() * 30, b + 30, 40 + R() * 30, 40); rect('#3c4445', a + 70, b + 20 + R() * 10, 30, 60);
      rect('#77807f', a + 1, b + 62, 126, 17);
      for (let k = 0; k < 160; k++) rect(`rgba(255,255,255,${R() * 0.12})`, a + R() * 126, b + R() * 78, 1, 1);
      text(`CAM 0${i + 1}`, a + 5, b + 11, '#e8e8e8', 7, true); text('2026-12-12  03:14:0' + i, a + 50, b + 75, '#e8e8e8', 6);
      x.fillStyle = '#e02a20'; x.beginPath(); x.arc(a + 118, b + 8, 3, 0, Math.PI * 2); x.fill();
    }
  });
  tile(SCR.terminal, () => { // a console window of network checks
    wallpaper('#2b2f3a', '#3b4352'); win(20, 8, 226, 132, 'Command Prompt'); rect('#0c0c0c', 21, 20, 224, 119);
    const L = ['> ping relay-02.net', 'Reply from 10.4.0.12: time=31ms', 'Reply from 10.4.0.12: time=29ms', '> tracert uplink', '  1  <1 ms  gw.base', '  2  14 ms  sat-link', '> net view', 'HQ-PC01   OPS-PC02   ARMORY', 'STORE-01  RADAR-CTL', '> encrypt --key ***** log.dat', 'Done. 4 files.', '> _'];
    L.forEach((l, i) => text(l, 25, 30 + i * 9, i % 3 === 0 ? '#e8e8e8' : '#b8b8b8', 6.5));
    taskbar('23:07');
  });
  tile(SCR.mail, () => { // an inbox
    wallpaper('#3b2f5c', '#7a4f8a'); win(14, 8, 232, 132, 'Inbox - Secure Mail');
    rect('#e9edf2', 15, 20, 56, 119); for (let i = 0; i < 6; i++) text(['Inbox (4)', 'Sent', 'Drafts', 'Orders', 'Logistics', 'Archive'][i], 19, 32 + i * 12, i ? '#444' : '#1a5fb4', 6.5, !i);
    for (let i = 0; i < 9; i++) {
      if (i === 1) rect('#cfe1f7', 72, 21 + i * 13, 173, 13);
      text(['Cmdr. Varga', 'Logistics', 'Motor pool', 'HQ Ops', 'Supply', 'Cmdr. Varga', 'Radar', 'Payroll', 'Medical'][i], 76, 30 + i * 13, '#222', 6.5, i < 3);
      text(['Buyer arrives - no log', 'Fuel convoy delayed', 'Truck 3 brake parts', 'Night watch roster', 'Lot 4 seal numbers', 'RE: the two bodies', 'Uplink outage 02:00', 'November', 'Vaccines'][i], 130, 30 + i * 13, '#555', 6.5);
    }
    taskbar('16:58');
  });
  tile(SCR.news, () => { // a TV: a broadcast with a ticker
    const g = x.createLinearGradient(0, 0, 0, TH); g.addColorStop(0, '#2d4d6e'); g.addColorStop(1, '#0e1b2a'); rect(g, 0, 0, TW, TH);
    rect('#3a5a7a', 150, 20, 90, 70); rect('#567a98', 158, 28, 74, 54);
    x.fillStyle = '#c69a77'; x.beginPath(); x.arc(80, 62, 17, 0, Math.PI * 2); x.fill(); rect('#1d2a3a', 52, 80, 56, 50); rect('#d8d8d8', 74, 80, 12, 14);
    rect('#a51f1f', 0, 112, TW, 20); text('BREAKING', 6, 126, '#fff', 10, true); rect('#f2f2f2', 0, 132, TW, 16); text('Storm warning for the island tonight  -  Roads closed north of the lake  -  ', 4, 143, '#111', 8);
    rect('#a51f1f', 214, 6, 36, 13); text('LIVE', 220, 16, '#fff', 9, true);
  });
  tile(SCR.radar, () => { // a scope
    rect('#020a04', 0, 0, TW, TH);
    x.strokeStyle = '#1e7a32'; for (let i = 1; i <= 4; i++) { x.beginPath(); x.arc(80, 80, i * 17, 0, Math.PI * 2); x.stroke(); }
    x.beginPath(); x.moveTo(80, 10); x.lineTo(80, 150); x.moveTo(10, 80); x.lineTo(150, 80); x.stroke();
    const g = x.createRadialGradient(80, 80, 0, 80, 80, 70); g.addColorStop(0, 'rgba(80,255,120,0.5)'); g.addColorStop(1, 'rgba(80,255,120,0.05)');
    x.fillStyle = g; x.beginPath(); x.moveTo(80, 80); x.arc(80, 80, 68, -0.9, -0.3); x.fill();
    for (const [a, b] of [[110, 50], [60, 105], [125, 92]]) { x.fillStyle = '#8dff9e'; x.fillRect(a, b, 3, 3); }
    for (let i = 0; i < 10; i++) text(['TRK 01  BRG 041  12km', 'TRK 02  BRG 197  31km', 'TRK 03  BRG 112   7km', 'ALT  1200 m', 'SPD   210 kt', 'MODE  SEARCH', 'GAIN  +3 dB', 'PRF   1200', 'IFF   --', 'STATUS  OK'][i], 160, 20 + i * 13, '#5fe07a', 7);
  });
  tile(SCR.lock, () => { // a locked screen
    const g = x.createLinearGradient(0, 0, TW, TH); g.addColorStop(0, '#0f3d5e'); g.addColorStop(0.6, '#1e6a7a'); g.addColorStop(1, '#3d8f7a'); rect(g, 0, 0, TW, TH);
    x.fillStyle = 'rgba(255,255,255,0.08)'; x.beginPath(); x.moveTo(0, 100); x.quadraticCurveTo(130, 60, 256, 120); x.lineTo(256, 160); x.lineTo(0, 160); x.fill();
    text('06:15', 14, 112, '#fff', 34); text('Saturday, December 12', 16, 130, '#e8eef2', 10);
  });
  tile(SCR.stock, () => { // an inventory system
    wallpaper('#24453a', '#3f6f52'); win(10, 6, 238, 136, 'STOCKCTRL - Warehouse 2');
    rect('#2d5d9c', 11, 18, 236, 10); text('ITEM              QTY     BIN      STATUS', 14, 25.5, '#fff', 6.5);
    for (let i = 0; i < 12; i++) {
      if (i % 2) rect('#eef1f4', 11, 28 + i * 9, 236, 9);
      text(['7.62 BALL x1000', 'RATIONS MRE', 'DIESEL 20L', 'BATTERY BA-5590', 'TENT 6P', 'MEDKIT IFAK', '5.56 BALL x800', 'TYRE 395/85', 'SANDBAG x100', 'NVG GEN3', 'RADIO PRC-152', 'GRENADE M67'][i], 14, 35 + i * 9, '#333', 6);
      text(String(Math.round(R() * 400)), 104, 35 + i * 9, '#333', 6); text(`R${1 + (i % 4)}-${10 + i}`, 140, 35 + i * 9, '#333', 6);
      text(i % 5 === 3 ? 'LOW' : 'OK', 180, 35 + i * 9, i % 5 === 3 ? '#c0302a' : '#1f7244', 6, true);
    }
    taskbar('11:20');
  });
  tile(SCR.folder, () => { // file explorer
    wallpaper('#1d4e89', '#5a86c4'); win(30, 14, 206, 124, 'Documents > Operations');
    rect('#eef1f4', 31, 26, 46, 111); for (let i = 0; i < 6; i++) text(['Desktop', 'Documents', 'Pictures', 'Ops', 'Shared', 'USB (E:)'][i], 34, 37 + i * 11, '#333', 6);
    for (let i = 0; i < 12; i++) {
      const a = 84 + (i % 4) * 37, b = 32 + Math.floor(i / 4) * 35;
      rect(i < 5 ? '#e8b84a' : i < 9 ? '#d9dde3' : '#4a8fe8', a, b, 24, 18); if (i < 5) rect('#d9a43a', a, b - 3, 10, 4);
      text(['Orders', 'Maps', 'Roster', 'Intel', 'Photos', 'brief.doc', 'fuel.xls', 'patrol.pdf', 'codes.txt', 'IMG_201', 'IMG_202', 'IMG_203'][i], a - 1, b + 27, '#333', 5.5);
    }
    taskbar('13:05');
  });
  tile(SCR.sat, () => { // satellite photo with grid
    rect('#3d4a33', 0, 0, TW, TH);
    for (let i = 0; i < 260; i++) rect(['#4d5a3c', '#5f6a48', '#36412c', '#6b6c52'][Math.floor(R() * 4)], R() * TW, R() * TH, 4 + R() * 14, 3 + R() * 10);
    rect('#8b8678', 0, 70, TW, 7); rect('#8b8678', 120, 0, 6, TH);
    for (let i = 0; i < 6; i++) rect('#b9b2a2', 140 + (i % 3) * 22, 20 + Math.floor(i / 3) * 22, 14, 10);
    x.strokeStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 8; i++) { x.beginPath(); x.moveTo(i * 32, 0); x.lineTo(i * 32, TH); x.moveTo(0, i * 22); x.lineTo(TW, i * 22); x.stroke(); }
    x.strokeStyle = '#ffd23a'; x.lineWidth = 2; x.strokeRect(134, 14, 72, 50); x.lineWidth = 1; text('OBJ BRAVO', 136, 74, '#ffd23a', 8, true);
    rect('rgba(0,0,0,0.55)', 0, 0, TW, 12); text('SAT PASS 0412Z   38.21N 21.66E   RES 0.5m', 4, 9, '#e8e8e8', 7);
  });
  tile(SCR.graphs, () => { // engine diagnostics
    rect('#14181d', 0, 0, TW, TH); win(6, 6, 244, 136, 'Vehicle Diagnostics - APC-07');
    rect('#1b2026', 7, 18, 242, 123);
    for (let k = 0; k < 3; k++) {
      x.strokeStyle = ['#4ad0e0', '#e0b84a', '#7ae05a'][k]; x.lineWidth = 1.5; x.beginPath();
      for (let i = 0; i <= 60; i++) { const a = 12 + i * 2.2, b = 40 + k * 32 + Math.sin(i * 0.35 + k) * 8 + (R() - 0.5) * 6; i ? x.lineTo(a, b) : x.moveTo(a, b); } x.stroke();
      text(['RPM', 'OIL TEMP', 'BATT V'][k], 12, 28 + k * 32, '#9aa', 6);
    }
    x.lineWidth = 1;
    for (let i = 0; i < 6; i++) { text(['ENGINE', 'TRANS', 'BRAKES', 'FUEL', 'ELEC', 'HYD'][i], 160, 32 + i * 16, '#ccc', 7); rect(i === 2 ? '#d8443a' : '#3cbf5a', 215, 25 + i * 16, 26, 9); text(i === 2 ? 'FAULT' : 'OK', 218, 32 + i * 16, '#fff', 6, true); }
  });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  atlas = new THREE.MeshBasicMaterial({ map: t });
  return atlas;
}
const tileUV = (i) => { const c = i % COLS, r = Math.floor(i / COLS); return [c * TW / AW, 1 - (r + 1) * TH / AH, (c + 1) * TW / AW, 1 - r * TH / AH]; };

// ---------------- what goes in each kind of building ----------------
// A piece: w along the wall, d out into the room, h tall. `tall` keeps it from under windows;
// `centre` puts it out in the room instead. build(p) draws it in its own frame: a along the wall
// (0 in the middle), b out from the wall face, y up from the floor.
const desk = (screen, opts = {}) => ({
  w: 1.5, d: 1.45, h: 0.78, build(p) {
    const r = p.rnd, top = 0.75;
    p.box(0, top - 0.04, 0.37, 1.5, 0.04, 0.74, opts.wood ? C.woodLight : C.deskTop, true, 0.78);
    for (const s of [-1, 1]) p.box(s * 0.72, 0, 0.37, 0.04, top - 0.04, 0.7, opts.wood ? C.wood : C.desk);
    p.box(0.45, 0.06, 0.37, 0.5, 0.62, 0.68, opts.wood ? C.wood : C.desk); // drawers
    for (let i = 0; i < 3; i++) p.box(0.45, 0.14 + i * 0.2, 0.72, 0.36, 0.02, 0.02, C.steel);
    if (opts.laptop) { // open laptop
      p.box(-0.15, top, 0.42, 0.36, 0.02, 0.25, C.plastic); p.box(-0.15, top + 0.02, 0.3, 0.36, 0.24, 0.015, C.plastic, false, 0, -0.25);
      p.screen(-0.15, top + 0.136, 0.28, 0.32, 0.2, screen, -0.25);
    } else { // monitor, keyboard, mouse, tower under the desk
      p.box(-0.1, top, 0.2, 0.22, 0.015, 0.16, C.plastic); p.box(-0.1, top, 0.2, 0.05, 0.16, 0.04, C.plastic);
      p.box(-0.1, top + 0.12, 0.17, 0.6, 0.38, 0.04, C.black); p.screen(-0.1, top + 0.31, 0.195, 0.55, 0.33, screen);
      p.box(-0.1, top, 0.5, 0.44, 0.02, 0.14, C.plastic); p.box(0.22, top, 0.52, 0.06, 0.02, 0.09, C.plastic);
      p.box(-0.5, 0, 0.35, 0.2, 0.44, 0.44, C.plastic); p.box(-0.5, 0.36, 0.575, 0.12, 0.02, 0.01, C.led);
    }
    // the clutter of someone's working day
    if (r() < 0.8) p.box(0.45, top, 0.35, 0.22, 0.03 + r() * 0.05, 0.3, C.paper);
    if (r() < 0.7) p.cyl(0.25, top + 0.05, 0.62, 0.04, 0.1, r() < 0.5 ? C.white : C.red);
    if (r() < 0.5) p.box(0.6, top, 0.15, 0.08, 0.2, 0.08, C.olive); // a radio handset on charge
    chair(p, -0.05, 1.05, opts.wood);
  },
});
function chair(p, a, b, wooden = false, turn = 0) { // an office chair pulled up, or a plain wooden one
  if (wooden) {
    const k = turn || 1; p.soft(a, 0.43, b, 0.43, 0.04, 0.42, C.wood, 0.015); for (const i of [-1, 1]) { p.form(() => new THREE.CylinderGeometry(0.02, 0.014, 0.43, 6).translate(0, 0.215, 0), a + i * 0.185, 0, b - k * 0.175, C.woodDark); p.box(a + i * 0.185, 0, b + k * 0.19, 0.035, 0.95, 0.032, C.woodDark); p.box(a + i * 0.185, 0.2, b, 0.02, 0.025, 0.35, C.woodDark); }
    for (const [y, h] of [[0.6, 0.05], [0.72, 0.05], [0.85, 0.09]]) p.box(a, y, b + k * 0.19, 0.34, h, 0.018, C.wood); return;
  }
  p.soft(a, 0.43, b, 0.48, 0.08, 0.47, C.plastic, 0.035); p.soft(a, 0.58, b + 0.24, 0.44, 0.46, 0.07, C.plastic, 0.03, 0.1); p.box(a, 0.4, b + 0.25, 0.06, 0.3, 0.03, C.black, false, 0, 0.06); p.cyl(a, 0.08, b, 0.028, 0.35, C.steelDark);
  for (let i = 0; i < 5; i++) { const t = i / 5 * Math.PI * 2 + 0.3, x = Math.sin(t), z = Math.cos(t); p.form(() => new THREE.BoxGeometry(0.035, 0.03, 0.27).translate(0, 0.075, 0.135), a, 0, b, C.black, t); p.cyl(a + x * 0.26, 0, b + z * 0.26, 0.025, 0.055, C.black); } for (const i of [-1, 1]) { p.box(a + i * 0.25, 0.45, b + 0.06, 0.025, 0.2, 0.04, C.black); p.soft(a + i * 0.25, 0.65, b + 0.02, 0.05, 0.03, 0.25, C.plastic, 0.012); }
}
const filing = { w: 0.48, d: 0.66, h: 1.32, tall: true, build(p) {
  p.box(0, 0, 0.32, 0.47, 1.32, 0.62, C.steel, true);
  for (let i = 0; i < 4; i++) { p.box(0, 0.05 + i * 0.32, 0.635, 0.43, 0.28, 0.01, '#8b9399'); p.box(0, 0.24 + i * 0.32, 0.645, 0.12, 0.02, 0.02, C.steelDark); }
  if (p.rnd() < 0.6) p.box(0, 1.32, 0.3, 0.3, 0.08, 0.24, C.paper);
} };
const serverRack = { w: 0.65, d: 0.85, h: 1.95, tall: true, build(p) {
  p.box(0, 0, 0.42, 0.62, 1.95, 0.8, C.black, true);
  for (let i = 0; i < 9; i++) { p.box(0, 0.12 + i * 0.19, 0.825, 0.54, 0.15, 0.01, i % 3 ? '#2b2e31' : '#34383b'); for (let k = 0; k < 4; k++) p.box(-0.2 + k * 0.05, 0.17 + i * 0.19, 0.833, 0.015, 0.015, 0.005, k === 3 && i % 4 === 1 ? '#e0a030' : C.led); }
} };
const radioDesk = { w: 1.6, d: 1.3, h: 0.78, build(p) {
  p.box(0, 0.72, 0.4, 1.6, 0.05, 0.8, C.olive, true, 0.78); for (const s of [-1, 1]) p.box(s * 0.75, 0, 0.4, 0.05, 0.72, 0.75, C.oliveDark);
  p.box(-0.4, 0.77, 0.3, 0.5, 0.26, 0.4, C.oliveDark); p.box(-0.4, 0.82, 0.505, 0.44, 0.16, 0.01, C.black); p.box(-0.55, 0.86, 0.52, 0.08, 0.04, 0.005, C.led);
  p.box(0.25, 0.77, 0.3, 0.42, 0.2, 0.35, C.olive); for (let i = 0; i < 4; i++) p.cyl(0.1 + i * 0.1, 0.87, 0.48, 0.02, 0.03, C.black, Math.PI / 2);
  p.cyl(0.6, 0.77, 0.25, 0.012, 0.8, C.black); // the whip antenna
  p.box(0.25, 0.97, 0.15, 0.36, 0.24, 0.03, C.black); p.screen(0.25, 1.09, 0.17, 0.32, 0.2, SCR.radar);
  p.box(-0.1, 0.77, 0.6, 0.16, 0.05, 0.08, C.black); // handset
  chair(p, 0, 1.0);
} };
const board = (kind) => ({ w: 1.5, d: 0.1, h: 2.0, tall: true, flat: true, build(p) { // a map or a whiteboard on the wall
  const map = kind === 'map';
  p.box(0, 1.0, 0.03, 1.5, 1.0, 0.04, map ? '#7a5a3c' : '#c8ccce');
  p.box(0, 1.05, 0.055, 1.4, 0.9, 0.01, map ? '#c9c6a6' : C.white);
  if (map) { p.box(-0.3, 1.25, 0.062, 0.5, 0.3, 0.005, '#9fb07a'); p.box(0.35, 1.5, 0.062, 0.4, 0.25, 0.005, '#7fa3c0'); for (let i = 0; i < 5; i++) p.box(-0.55 + p.rnd() * 1.1, 1.1 + p.rnd() * 0.75, 0.065, 0.04, 0.04, 0.008, C.red); }
  else { for (let i = 0; i < 5; i++) p.box(-0.45 + p.rnd() * 0.3, 1.2 + i * 0.13, 0.062, 0.4 + p.rnd() * 0.5, 0.015, 0.004, i % 2 ? '#2a5fc0' : '#222'); p.box(0, 1.0, 0.09, 1.3, 0.03, 0.06, C.steel); }
} });
const cooler = { w: 0.4, d: 0.45, h: 1.35, tall: true, build(p) {
  p.box(0, 0, 0.22, 0.36, 0.95, 0.36, C.white, true); p.cyl(0, 0.95, 0.22, 0.14, 0.4, '#7ab4d8'); p.box(-0.06, 0.7, 0.41, 0.04, 0.05, 0.04, C.blue); p.box(0.06, 0.7, 0.41, 0.04, 0.05, 0.04, C.red);
} };
const meeting = { w: 2.4, d: 2.2, h: 0.78, centre: true, build(p) {
  p.box(0, 0.72, 0, 2.2, 0.05, 1.0, C.woodLight, true, 0.78); for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(i * 1.0, 0, j * 0.42, 0.06, 0.72, 0.06, C.woodDark);
  p.box(-0.3, 0.77, 0, 0.9, 0.008, 0.6, '#c9c6a6'); p.box(-0.1, 0.778, 0.05, 0.25, 0.006, 0.18, '#9fb07a'); // a map spread out
  p.box(0.65, 0.77, -0.15, 0.34, 0.02, 0.24, C.plastic); p.box(0.65, 0.79, -0.03, 0.34, 0.22, 0.015, C.plastic, false, 0, 0.25); p.screen(0.65, 0.897, -0.015, 0.3, 0.19, SCR.sat, -0.25, true);
  for (const a of [-0.6, 0.6]) for (const s of [-1, 1]) chairOut(p, a, s * 0.85, s);
} };
function chairOut(p, a, b, s) { // a chair at a table, its back away from it: a moulded seat and back on steel legs
  p.soft(a, 0.43, b, 0.44, 0.045, 0.42, C.plastic, 0.02); for (const i of [-1, 1]) { p.form(() => new THREE.CylinderGeometry(0.012, 0.012, 0.44, 6).translate(0, 0.22, 0), a + i * 0.19, 0, b - s * 0.18, C.steelDark); p.form(() => new THREE.CylinderGeometry(0.012, 0.012, 0.8, 6).translate(0, 0.4, 0), a + i * 0.19, 0, b + s * 0.19, C.steelDark); }
  p.soft(a, 0.58, b + s * 0.2, 0.43, 0.3, 0.035, C.plastic, 0.016, s * 0.1);
}
const bunkOf = (slept) => ({ w: 0.98, d: 2.6, h: 1.65, tall: true, build(p) { // slept: somebody is in the lower one, under a blanket of his own
  for (const i of [-1, 1]) for (const j of [0.05, 2.0]) p.box(i * 0.45, 0, j, 0.05, 1.65, 0.05, C.oliveDark);
  p.box(0, 0, 1.02, 0.95, 1.6, 2.0, C.oliveDark, true, 0, 0, true); // collider only
  for (const y of [0.3, 1.2]) {
    p.box(0, y, 1.02, 0.92, 0.06, 1.98, C.steelDark); p.soft(0, y + 0.06, 1.02, 0.86, 0.13, 1.92, C.mattress, 0.035);
    p.form(() => Q.pillow(0.56, 0.36, 0.11), 0, y + 0.185, 0.27, C.pillow);
    const made = p.rnd() < 0.7; if (slept && y < 1) continue; if (made) { p.form(() => Q.drape(0.89, 1.3, 0.12, { foot: 0.1, seed: y * 7 }), 0, y + 0.19, 1.31, C.blanket); p.soft(0, y + 0.2, 0.7, 0.9, 0.025, 0.2, SHEET, 0.012); } else { p.soft(0, y + 0.19, 1.83, 0.6, 0.06, 0.32, C.blanket, 0.028); p.soft(0.01, y + 0.25, 1.83, 0.58, 0.06, 0.31, C.blanket, 0.028); } // made up, or folded at the foot
  }
  p.box(0.47, 0.5, 1.9, 0.03, 0.03, 0.03, C.oliveDark); for (let i = 0; i < 3; i++) p.box(0.47, 0.5 + i * 0.3, 1.97, 0.03, 0.03, 0.12, C.steel); // ladder rungs
  p.box(0, 0, 2.3, 0.8, 0.42, 0.45, C.olive, true); p.box(0, 0.42, 2.3, 0.82, 0.03, 0.47, C.oliveDark); p.box(0, 0.3, 2.53, 0.12, 0.06, 0.02, C.steel); // footlocker
} }), bunk = bunkOf(false), bunkSlept = bunkOf(true);
// ---- in the army tents: everything low, along the canvas ----
const cot = { w: 2.0, d: 0.78, h: 0.55, build(p) { // a folding cot, side on to the wall
  for (const i of [-0.8, 0, 0.8]) { p.box(i, 0, 0.12, 0.035, 0.4, 0.035, C.steelDark); p.box(i, 0, 0.68, 0.035, 0.4, 0.035, C.steelDark); }
  p.box(0, 0.4, 0.4, 1.95, 0.04, 0.68, C.fabric, true, 0.46); p.box(0, 0.38, 0.08, 1.98, 0.05, 0.05, C.woodLight); p.box(0, 0.38, 0.72, 1.98, 0.05, 0.05, C.woodLight);
  const s = p.rnd() < 0.5 ? 1 : -1; p.form(() => Q.pillow(0.34, 0.52, 0.11, 4, 6), s * 0.76, 0.435, 0.4, C.pillow);
  const r = p.rnd(); if (r < 0.45) p.form(() => Q.drape(0.68, 1.35, 0.07, { foot: 0.06, seed: 3 }), -s * 0.24, 0.44, 0.4, C.blanket, -s * Math.PI / 2); // made up
  else if (r < 0.75) { p.form(() => Q.laid(1.25, 0.56, 0.15), -s * 0.26, 0.44, 0.38, BAGS[1]); p.form(() => Q.laid(0.5, 0.56, 0.17), s * 0.25, 0.44, 0.43, BAGS[0], 0.25); } // a sleeping bag thrown back
  else for (const k of [0, 1]) p.soft(-s * (0.72 + k * 0.01), 0.44 + k * 0.075, 0.4, 0.34, 0.075, 0.5, C.blanket, 0.033); // folded at the foot
  p.form(() => Q.laid(0.56, 0.32, 0.25), -s * 0.55, 0, 0.42, BAGS[0]); // his bag under it
} };
const footlocker = { w: 0.9, d: 0.5, h: 0.6, build(p) {
  p.box(0, 0, 0.25, 0.84, 0.4, 0.44, C.olive, true); p.box(0, 0.4, 0.25, 0.86, 0.04, 0.46, C.oliveDark); p.box(0, 0.26, 0.48, 0.1, 0.08, 0.02, C.steel);
  if (p.rnd() < 0.6) { p.cyl(0.26, 0.44, 0.25, 0.04, 0.09, C.steel); p.box(-0.12, 0.44, 0.26, 0.24, 0.03, 0.17, ['#7a2f28', '#2f4a6a', C.paper][Math.floor(p.rnd() * 3)]); } else p.ball(0.1, 0.44, 0.24, 0.14, '#5d6446', 0.75);
} };
const fieldTable = { w: 1.3, d: 0.68, h: 1.1, build(p) { // a folding table with a field radio, a map and a mug
  p.box(0, 0.72, 0.36, 1.25, 0.04, 0.62, C.wood, true, 0.76); for (const i of [-0.55, 0.55]) for (const j of [0.1, 0.62]) p.box(i, 0, j, 0.035, 0.72, 0.035, C.steelDark);
  p.box(-0.36, 0.76, 0.27, 0.36, 0.26, 0.28, C.oliveDark); for (let k = 0; k < 3; k++) p.cyl(-0.47 + k * 0.1, 0.9, 0.42, 0.018, 0.02, C.black, Math.PI / 2); p.box(-0.22, 1.02, 0.2, 0.012, 0.34, 0.012, C.black); p.box(-0.36, 0.76, 0.52, 0.16, 0.05, 0.07, C.black);
  p.box(0.2, 0.76, 0.36, 0.56, 0.006, 0.42, C.paper); p.box(0.28, 0.766, 0.34, 0.2, 0.004, 0.26, '#9fb07a'); p.cyl(0.54, 0.76, 0.2, 0.04, 0.1, C.olive);
  p.box(0.1, 0, 0.9, 0.4, 0.42, 0.36, C.olive, false);
} };
const kitCrates = { w: 0.95, d: 0.6, h: 1.0, build(p) {
  p.box(0, 0, 0.3, 0.9, 0.44, 0.52, C.crate, true); p.box(0, 0.44, 0.3, 0.92, 0.03, 0.54, C.woodDark); p.box(-0.12, 0.47, 0.29, 0.56, 0.32, 0.4, C.olive, true); p.box(-0.12, 0.79, 0.29, 0.2, 0.02, 0.05, C.black);
  for (let i = 0; i < 3; i++) p.cyl(0.32, 0.47 + i * 0.001, 0.14 + i * 0.13, 0.045, 0.2, [C.steel, C.olive, C.white][i]);
} };
const stretcher = { w: 2.0, d: 0.8, h: 0.8, build(p) { // a stretcher on trestles, with a sheet and a drip beside it
  for (const i of [-0.65, 0.65]) { p.box(i, 0, 0.14, 0.04, 0.6, 0.04, C.steel); p.box(i, 0, 0.66, 0.04, 0.6, 0.04, C.steel); p.box(i, 0.3, 0.4, 0.03, 0.03, 0.5, C.steel); }
  p.box(0, 0.6, 0.1, 1.98, 0.045, 0.045, C.steelDark); p.box(0, 0.6, 0.7, 1.98, 0.045, 0.045, C.steelDark); p.box(0, 0.61, 0.4, 1.8, 0.03, 0.56, C.oliveDark, true, 0.66); p.box(-0.1, 0.64, 0.4, 1.5, 0.05, 0.54, C.white); p.box(0.72, 0.64, 0.4, 0.3, 0.09, 0.44, C.white);
  p.cyl(0.92, 0, 0.12, 0.014, 1.55, C.steel); p.box(0.92, 1.32, 0.12, 0.09, 0.17, 0.03, '#c9d8d6'); p.cyl(0.92, 0, 0.12, 0.1, 0.025, C.steelDark);
} };
const medTable = { w: 1.3, d: 0.62, h: 1.0, build(p) { // dressings, bottles, a tray of instruments
  p.box(0, 0.78, 0.32, 1.25, 0.03, 0.56, C.steel, true, 0.81); for (const i of [-0.56, 0.56]) for (const j of [0.08, 0.56]) p.box(i, 0, j, 0.03, 0.78, 0.03, C.steelDark); p.box(0, 0.25, 0.32, 1.2, 0.025, 0.52, C.steel);
  p.box(-0.38, 0.81, 0.3, 0.36, 0.22, 0.26, C.white); p.box(-0.38, 0.87, 0.434, 0.14, 0.04, 0.004, '#b52a24'); p.box(-0.38, 0.82, 0.434, 0.04, 0.14, 0.004, '#b52a24');
  p.box(0.12, 0.81, 0.36, 0.34, 0.02, 0.24, '#aab3b5'); for (let k = 0; k < 4; k++) p.box(0.02 + k * 0.06, 0.83, 0.36, 0.012, 0.008, 0.17, C.steelDark);
  for (let k = 0; k < 4; k++) p.cyl(0.4 + (k % 2) * 0.1, 0.81, 0.18 + (k >> 1) * 0.12, 0.028, 0.12, ['#6a4a2a', C.white, '#3a6a3a', '#c9d8d6'][k]);
  p.box(-0.3, 0.275, 0.32, 0.45, 0.24, 0.36, C.olive); p.box(0.3, 0.275, 0.32, 0.4, 0.2, 0.34, C.white);
} };
const lockers = { w: 1.25, d: 0.55, h: 1.85, tall: true, build(p) {
  p.box(0, 0, 0.26, 1.2, 1.85, 0.5, '#5f6a62', true);
  for (let i = 0; i < 3; i++) { const a = -0.4 + i * 0.4; p.box(a, 0.03, 0.515, 0.37, 1.78, 0.01, '#6c776f'); for (let k = 0; k < 4; k++) p.box(a, 1.45 + k * 0.06, 0.522, 0.2, 0.02, 0.005, '#3a403b'); p.box(a + 0.14, 0.95, 0.525, 0.03, 0.1, 0.02, C.steel); }
  if (p.rnd() < 0.6) p.box(0.1, 1.85, 0.25, 0.5, 0.25, 0.4, C.olive); // a kit bag up top
} };
// the same with the middle one open: its door open, and what is kept on the shelves (one of the friendly posts' men goes round them, bandit.js)
const lockersOpen = { w: 1.25, d: 0.55, h: 1.85, tall: true, build(p) {
  const G = '#5f6a62', I = '#525c55'; p.box(0, 0, 0.26, 1.2, 1.85, 0.5, G, true, 0, 0, true);
  for (const s of [-1, 1]) { const a = s * 0.4; p.box(a, 0, 0.26, 0.4, 1.85, 0.5, G); p.box(a, 0.03, 0.515, 0.37, 1.78, 0.01, '#6c776f'); for (let k = 0; k < 4; k++) p.box(a, 1.45 + k * 0.06, 0.522, 0.2, 0.02, 0.005, '#3a403b'); p.box(a + 0.14, 0.95, 0.525, 0.03, 0.1, 0.02, C.steel); }
  p.box(0, 0.004, 0.035, 0.394, 1.84, 0.03, I); p.box(0, 0.006, 0.27, 0.392, 0.05, 0.43, G); p.box(0, 1.79, 0.27, 0.392, 0.052, 0.43, G);
  for (const y of [0.5, 0.94, 1.36]) p.box(0, y, 0.265, 0.39, 0.02, 0.41, I);
  p.box(-0.395, 0.035, 0.55, 0.36, 1.77, 0.014, '#6c776f'); p.box(-0.54, 0.95, 0.566, 0.03, 0.1, 0.02, C.steel); // the door, folded right back on its neighbour
  p.box(-0.09, 0.058, 0.3, 0.11, 0.2, 0.27, '#3b3228'); p.box(0.05, 0.058, 0.3, 0.11, 0.19, 0.26, '#3b3228'); // boots
  p.box(-0.07, 0.522, 0.27, 0.2, 0.07, 0.3, C.blanket); p.box(-0.068, 0.594, 0.268, 0.19, 0.06, 0.29, C.olive); p.box(0.115, 0.522, 0.29, 0.1, 0.17, 0.26, C.oliveDark); // blankets, an ammunition can
  p.box(-0.1, 0.962, 0.3, 0.15, 0.12, 0.24, C.crate); p.box(0.075, 0.962, 0.31, 0.15, 0.09, 0.2, C.white); p.box(0.075, 0.99, 0.4125, 0.06, 0.02, 0.003, '#b52a24'); p.box(0.075, 0.97, 0.4125, 0.02, 0.06, 0.003, '#b52a24'); // rations, dressings
  p.ball(-0.08, 1.382, 0.28, 0.12, '#5d6446', 0.75); for (let i = 0; i < 3; i++) p.box(0.06 + i * 0.045, 1.382, 0.33, 0.028, 0.16, 0.07, C.black); // his helmet, magazines
  if (p.rnd() < 0.6) p.box(0.1, 1.85, 0.25, 0.5, 0.25, 0.4, C.olive);
} };
const rifleRack = { w: 1.2, d: 0.35, h: 1.4, tall: true, build(p) {
  p.box(0, 0, 0.15, 1.2, 0.1, 0.3, C.woodDark, true, 1.4); p.box(0, 1.1, 0.05, 1.2, 0.08, 0.08, C.woodDark);
  p.box(0, 0.7, 0.04, 1.2, 0.06, 0.06, C.woodDark); for (let i = 0; i < 5; i++) p.box(-0.6 + i * 0.3, 1.1, 0.13, 0.03, 0.08, 0.1, C.woodDark); for (let i = 0; i < 4; i++) p.form(Q.rifle, -0.45 + i * 0.3, 0.1, 0.15, C.black);
} };
const messTable = { w: 2.2, d: 2.0, h: 0.78, centre: true, build(p) {
  p.box(0, 0.72, 0, 1.9, 0.05, 0.85, C.woodLight, true, 0.78); for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(i * 0.85, 0, j * 0.36, 0.05, 0.72, 0.05, C.steelDark);
  for (let i = 0; i < 4; i++) p.box(-0.5 + p.rnd(), 0.77, -0.2 + p.rnd() * 0.4, 0.06, 0.007, 0.09, C.white); // cards
  for (let i = 0; i < 3; i++) p.cyl(-0.6 + i * 0.55, 0.82, (i % 2 ? 0.2 : -0.25), 0.04, 0.1, i === 1 ? C.olive : C.white);
  for (const a of [-0.5, 0.5]) for (const s of [-1, 1]) chairOut(p, a, s * 0.75, s);
} };
// one laid for two, who sit across from each other at it (bandit.js): bowls of stew, bread, a jug, salt
const mealTable = { w: 2.2, d: 2.0, h: 0.78, centre: true, build(p) {
  p.box(0, 0.72, 0, 1.9, 0.05, 0.85, C.woodLight, true, 0.78); for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(i * 0.85, 0, j * 0.36, 0.05, 0.72, 0.05, C.steelDark);
  for (const s of [-1, 1]) {
    p.cyl(-0.5, 0.771, s * 0.25, 0.05, 0.006, C.cream); p.shade(-0.5, 0.774, s * 0.25, 0.076, 0.052, 0.018, C.cream); p.shade(-0.5, 0.792, s * 0.25, 0.09, 0.076, 0.036, C.cream); p.shade(-0.5, 0.8, s * 0.25, 0.0875, 0.078, 0.028, C.cream, true); p.ball(-0.5, 0.806, s * 0.25, 0.082, '#5c301a', 0.1); // the bowl, and what is in it
    for (const [a, b, c, r] of [[-0.035, 0.02, '#c2702a', 0.014], [0.03, 0.035, '#d2b069', 0.017], [0.01, -0.04, '#4f2c18', 0.018], [-0.04, -0.028, '#d2b069', 0.015], [0.045, -0.012, '#c2702a', 0.013]]) p.ball(-0.5 + a, 0.816, s * 0.25 + b, r, c, 0.7);
  }
  p.box(-0.1, 0.771, 0, 0.3, 0.014, 0.2, C.wood); p.box(-0.13, 0.786, 0, 0.17, 0.075, 0.1, '#a8743c'); for (let i = 0; i < 2; i++) p.box(-0.005 + i * 0.03, 0.786, 0.005 * i, 0.016, 0.07, 0.095, '#d8b581'); // bread
  p.cyl(0.24, 0.771, 0.1, 0.055, 0.2, C.steel); p.cyl(0.24, 0.972, 0.1, 0.03, 0.02, C.steelDark); p.cyl(0.36, 0.771, -0.08, 0.018, 0.06, C.white); p.cyl(0.41, 0.771, -0.05, 0.018, 0.06, '#5b4a3a');
  for (const a of [-0.5, 0.5]) for (const s of [-1, 1]) chairOut(p, a, s * 0.75, s);
} };
const tvStand = { w: 1.2, d: 0.55, h: 1.25, tall: true, build(p) {
  p.solid(0, 0, 0.25, 1.1, 0.5, 0.45, C.woodDark); for (const s of [-0.5, 0.5]) for (const j of [0.07, 0.42]) p.box(s, 0, j, 0.04, 0.1, 0.04, C.woodDark); p.box(0, 0.09, 0.245, 1.08, 0.38, 0.42, C.woodDark); p.soft(0, 0.465, 0.25, 1.12, 0.035, 0.46, C.woodDark, 0.01); for (const s of [-1, 1]) { p.soft(s * 0.36, 0.11, 0.455, 0.34, 0.33, 0.02, C.wood, 0.008); p.cyl(s * 0.22, 0.28, 0.472, 0.013, 0.02, C.steel, Math.PI / 2); } p.box(0, 0.11, 0.457, 0.34, 0.33, 0.006, C.black); p.box(0, 0.27, 0.46, 0.34, 0.015, 0.012, C.wood); p.box(0, 0.285, 0.462, 0.27, 0.05, 0.012, C.steelDark); p.box(0, 0.5, 0.2, 0.25, 0.03, 0.18, C.black); p.box(0, 0.5, 0.2, 0.05, 0.12, 0.04, C.black);
  p.box(0, 0.6, 0.18, 0.95, 0.58, 0.05, C.black); p.screen(0, 0.89, 0.207, 0.89, 0.52, SCR.news);
} };
const rack = { w: 2.5, d: 1.05, h: 2.7, tall: true, build(p) {
  for (const i of [-1, 1]) for (const j of [0.05, 0.95]) p.box(i * 1.2, 0, j, 0.08, 2.7, 0.08, C.blue);
  p.box(0, 0, 0.5, 2.48, 2.7, 1.0, C.blue, true, 0, 0, true);
  for (const y of [0.15, 1.05, 1.95]) {
    p.box(0, y, 0.05, 2.4, 0.1, 0.06, C.orange); p.box(0, y, 0.95, 2.4, 0.1, 0.06, C.orange); p.box(0, y + 0.06, 0.5, 2.36, 0.03, 0.9, '#7a6a50');
    for (let k = 0; k < 3; k++) {
      const a = -0.8 + k * 0.8, r = p.rnd();
      if (r < 0.45) { p.box(a, y + 0.09, 0.5, 0.7, 0.55, 0.8, C.crate); p.box(a, y + 0.38, 0.5, 0.72, 0.05, 0.82, C.woodDark); }
      else if (r < 0.75) for (let m = 0; m < 2; m++) p.box(a, y + 0.09 + m * 0.3, 0.5, 0.65, 0.28, 0.75, m ? C.olive : C.oliveDark); // ammo cans
      else if (r < 0.9) for (let m = 0; m < 3; m++) p.box(a - 0.2 + m * 0.2, y + 0.09, 0.5, 0.18, 0.4, 0.3, '#a99c7c'); // cartons
    }
  }
} };
const crateStack = { w: 1.4, d: 1.4, h: 1.9, tall: true, build(p) {
  const n = 1 + Math.floor(p.rnd() * 3);
  for (let i = 0; i < n; i++) { const s = 1.2 - i * 0.12, x = (p.rnd() - 0.5) * 0.08; p.box(x, i * 0.6, 0.7, s, 0.6, s * 0.9, i % 2 ? C.oliveDark : C.crate, true); p.box(x, i * 0.6 + 0.27, 0.7, s + 0.02, 0.06, s * 0.9 + 0.02, C.woodDark); p.box(x, i * 0.6 + 0.2, 0.7 + s * 0.45 + 0.012, 0.3, 0.12, 0.005, C.yellow || '#c79a2c'); }
} };
const pallet = { w: 1.3, d: 1.2, h: 1.0, build(p) {
  p.box(0, 0, 0.6, 1.2, 0.14, 1.0, C.woodLight, true, 1.0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) p.box(-0.38 + i * 0.38, 0.14 + k * 0.22, 0.35 + j * 0.5, 0.36, 0.2, 0.46, k ? '#b8ab88' : '#a99c7c');
} };
const drums = { w: 1.4, d: 1.4, h: 0.9, build(p) {
  for (let i = 0; i < 4; i++) { const a = (i % 2) * 0.66 - 0.33, b = 0.37 + (i >> 1) * 0.66; p.cyl(a, 0, b, 0.3, 0.9, [C.olive, C.red, '#2f4f6f', C.olive][i]); p.cyl(a, 0.3, b, 0.31, 0.03, C.black); p.cyl(a, 0.6, b, 0.31, 0.03, C.black); }
  p.box(0, 0, 0.7, 1.3, 0.9, 1.3, C.olive, true, 0, 0, true);
} };
const workbench = { w: 2.0, d: 0.9, h: 2.0, tall: true, build(p) {
  p.box(0, 0.86, 0.38, 2.0, 0.06, 0.75, C.wood, true, 0.92); for (const s of [-1, 1]) for (const j of [0.08, 0.68]) p.box(s * 0.93, 0, j, 0.07, 0.86, 0.07, C.steelDark);
  p.box(0, 0.2, 0.38, 1.9, 0.03, 0.65, C.wood); // shelf under
  p.box(0, 1.05, 0.02, 1.9, 0.9, 0.03, '#a8946c'); // pegboard
  for (let i = 0; i < 9; i++) p.box(-0.8 + i * 0.2, 1.2 + (i % 3) * 0.25, 0.045, 0.04, 0.18 + (i % 2) * 0.08, 0.02, [C.red, C.black, C.steel][i % 3]);
  p.box(0.75, 0.92, 0.25, 0.18, 0.12, 0.22, C.blue); // vice
  for (let i = 0; i < 3; i++) p.box(-0.6 + i * 0.25, 0.92, 0.45, 0.18, 0.05 + p.rnd() * 0.1, 0.12, [C.red, C.orange, C.steel][i]);
} };
const toolChest = { w: 0.8, d: 0.6, h: 1.1, build(p) {
  p.box(0, 0.08, 0.28, 0.76, 1.0, 0.5, C.red, true, 1.1); for (let i = 0; i < 6; i++) p.box(0, 0.15 + i * 0.15, 0.535, 0.7, 0.12, 0.01, '#a33a30'); for (let i = 0; i < 6; i++) p.box(0, 0.2 + i * 0.15, 0.545, 0.4, 0.015, 0.015, C.steel);
  for (const i of [-1, 1]) p.cyl(i * 0.3, 0, 0.28, 0.04, 0.08, C.black);
} };
const tyres = { w: 1.1, d: 1.1, h: 1.3, build(p) {
  for (let i = 0; i < 4; i++) p.form(() => Q.tyre(0.48, 0.28), (i % 2) * 0.03, i * 0.28, 0.55 - (i % 3) * 0.015, C.black);
  p.box(0, 0, 0.55, 1.0, 1.2, 1.0, C.black, true, 0, 0, true);
} };
// homes
const bed = { w: 1.5, d: 2.15, h: 0.95, build(p) {
  p.solid(0, 0, 1.05, 1.45, 0.35, 2.0, C.wood, 0.6); for (const s of [-1, 1]) { p.box(s * 0.7, 0.14, 1.06, 0.045, 0.2, 1.94, C.wood); p.box(s * 0.71, 0, 0.045, 0.07, 1.0, 0.07, C.woodDark); p.box(s * 0.69, 0, 2.02, 0.07, 0.46, 0.06, C.woodDark); } // posts and rails
  p.soft(0, 0.42, 0.04, 1.36, 0.46, 0.035, C.wood, 0.012); p.soft(0, 0.86, 0.045, 1.42, 0.08, 0.06, C.woodDark, 0.02); p.soft(0, 0.14, 2.03, 1.34, 0.26, 0.04, C.wood, 0.012); p.box(0, 0.26, 1.05, 1.36, 0.05, 1.9, C.woodDark);
  p.soft(0, 0.31, 1.02, 1.37, 0.235, 1.86, C.cream, 0.05); for (const s of [-0.34, 0.34]) p.form(() => Q.pillow(0.62, 0.42, 0.15), s, 0.54, 0.34, SHEET, s * 0.12);
  p.form(() => Q.drape(1.4, 1.37, 0.22, { foot: 0.16, seed: 2 }), 0, 0.555, 1.29, BED[Math.floor(p.rnd() * 3)]); p.form(() => Q.drape(1.405, 0.24, 0.17, { foot: 0, rows: 3, thick: 0.034 }), 0, 0.55, 0.67, SHEET); // the sheet, turned back over the blanket
  p.solid(1.05, 0, 0.25, 0.45, 0.55, 0.4, C.wood); for (const i of [-1, 1]) for (const j of [0.08, 0.42]) p.box(1.05 + i * 0.19, 0, j, 0.035, 0.12, 0.035, C.woodDark); p.box(1.05, 0.12, 0.25, 0.43, 0.4, 0.38, C.wood); p.soft(1.05, 0.52, 0.25, 0.47, 0.03, 0.42, C.woodDark, 0.01); // night stand and lamp
  for (const y of [0.15, 0.33]) { p.soft(1.05, y, 0.443, 0.38, 0.16, 0.016, C.woodLight, 0.006); p.cyl(1.05, y + 0.08, 0.46, 0.014, 0.025, C.steel, Math.PI / 2); } p.cyl(1.05, 0.55, 0.22, 0.06, 0.02, C.beige); p.cyl(1.05, 0.57, 0.22, 0.016, 0.14, C.beige); p.shade(1.05, 0.68, 0.22, 0.07, 0.11, 0.14, C.cream); p.shade(1.05, 0.68, 0.22, 0.068, 0.108, 0.14, C.cream, true);
} };
const wardrobe = { w: 1.2, d: 0.62, h: 2.0, tall: true, build(p) {
  p.solid(0, 0, 0.3, 1.2, 2.0, 0.6, C.woodDark); p.box(0, 0.08, 0.3, 1.14, 1.86, 0.55, C.woodDark); p.box(0, 0, 0.28, 1.1, 0.08, 0.5, C.woodDark); p.soft(0, 1.93, 0.305, 1.2, 0.07, 0.6, C.woodDark, 0.025);
  for (const s of [-1, 1]) { p.box(s * 0.285, 0.11, 0.583, 0.56, 1.8, 0.022, C.wood); for (const [y, h] of [[0.2, 0.62], [0.92, 0.9]]) p.soft(s * 0.285, y, 0.592, 0.42, h, 0.022, C.wood, 0.011); p.cyl(s * 0.045, 0.98, 0.615, 0.018, 0.03, C.steel, Math.PI / 2); }
} };
const kitchen = { w: 2.4, d: 0.65, h: 2.1, tall: true, build(p) {
  const door = '#e4dcc4'; p.solid(0, 0, 0.3, 2.4, 0.88, 0.6, C.cream, 0.92); p.box(0, 0, 0.26, 2.36, 0.1, 0.5, C.black); p.box(0, 0.1, 0.29, 2.4, 0.78, 0.57, C.cream); p.soft(0, 0.88, 0.315, 2.42, 0.04, 0.64, '#4a4a48', 0.012); p.box(0, 0.92, 0.012, 2.4, 0.1, 0.02, '#4a4a48');
  for (let i = 0; i < 4; i++) { const a = -0.9 + i * 0.6; p.soft(a, 0.13, 0.583, 0.57, 0.56, 0.02, door, 0.008); p.soft(a, 0.71, 0.583, 0.57, 0.15, 0.02, door, 0.008); for (const y of [0.64, 0.8]) p.box(a, y, 0.605, 0.14, 0.014, 0.018, C.steel); }
  p.box(-0.6, 0.915, 0.32, 0.56, 0.012, 0.44, '#9aa0a2'); p.box(-0.6, 0.922, 0.34, 0.46, 0.008, 0.32, '#4f5557'); p.cyl(-0.6, 0.925, 0.1, 0.024, 0.04, C.steel); p.form(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.2, 0], [0, 0.27, 0.05], [0, 0.26, 0.13], [0, 0.21, 0.15]].map((q) => new THREE.Vector3(...q))), 8, 0.011, 5), -0.6, 0.93, 0.1, C.steel); // sink and tap
  p.box(0.6, 0.92, 0.32, 0.56, 0.02, 0.5, C.black); for (const i of [-1, 1]) for (const j of [-1, 1]) p.cyl(0.6 + i * 0.14, 0.935, 0.32 + j * 0.12, 0.08, 0.02, '#333');
  p.box(0, 1.45, 0.16, 2.4, 0.65, 0.31, C.cream); p.soft(0, 2.08, 0.17, 2.42, 0.04, 0.35, door, 0.012); for (let i = 0; i < 4; i++) { const a = -0.9 + i * 0.6; p.soft(a, 1.47, 0.322, 0.57, 0.6, 0.02, door, 0.008); p.box(a + (i % 2 ? -0.22 : 0.22), 1.51, 0.343, 0.014, 0.14, 0.018, C.steel); } // wall cupboards
  p.cyl(1.0, 0.92, 0.3, 0.085, 0.17, C.red); p.form(() => new THREE.SphereGeometry(0.085, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.5, 1), 1.0, 1.09, 0.3, C.red); p.cyl(1.0, 1.13, 0.3, 0.012, 0.03, C.black); p.soft(-0.1, 0.92, 0.45, 0.32, 0.022, 0.22, C.woodLight, 0.01);
} };
const fridge = { w: 0.7, d: 0.72, h: 1.8, tall: true, build(p) {
  p.solid(0, 0, 0.35, 0.68, 1.8, 0.68, C.white); p.box(0, 0, 0.32, 0.6, 0.06, 0.56, C.black); p.soft(0, 0.05, 0.32, 0.68, 1.75, 0.6, C.white, 0.03); p.soft(0, 0.09, 0.655, 0.67, 1.07, 0.07, C.white, 0.028); p.soft(0, 1.175, 0.655, 0.67, 0.615, 0.07, C.white, 0.028);
  for (const [y, h] of [[0.74, 0.36], [1.22, 0.28]]) { p.soft(0.27, y, 0.728, 0.028, h, 0.02, C.steel, 0.009); for (const e of [0.02, h - 0.05]) p.box(0.27, y + e, 0.705, 0.02, 0.03, 0.04, C.steel); }
} };
const dining = { w: 1.9, d: 2.0, h: 0.78, centre: true, build(p) {
  p.box(0, 0.72, 0, 1.4, 0.05, 0.85, C.wood, true, 0.78); for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(i * 0.62, 0, j * 0.36, 0.06, 0.72, 0.06, C.woodDark);
  p.box(0, 0.77, 0, 0.9, 0.007, 0.5, C.white); p.cyl(0, 0.77, 0, 0.1, 0.06, C.cream); p.cyl(-0.35, 0.77, 0.1, 0.12, 0.015, C.white); p.cyl(0.35, 0.77, -0.1, 0.12, 0.015, C.white);
  for (const a of [-0.4, 0.4]) for (const s of [-1, 1]) chair(p, a, s * 0.72, true, s);
  p.box(0, 0, 0, 1.85, 0.01, 1.7, C.rug);
} };
const settee = (p, w, c, n) => { // on wooden feet: a base, two arms, a back leaning a little, n cushions to sit on and n to lean against
  const i = w - 0.38; for (const s of [-1, 1]) { for (const b of [0.1, 0.8]) p.form(() => new THREE.CylinderGeometry(0.026, 0.018, 0.1, 6).translate(0, 0.05, 0), s * (w / 2 - 0.1), 0, b, C.woodDark); p.soft(s * (w / 2 - 0.1), 0.1, 0.47, 0.2, 0.52, 0.86, c, 0.065); }
  p.soft(0, 0.1, 0.46, i + 0.04, 0.24, 0.8, c, 0.03); p.soft(0, 0.3, 0.13, i + 0.02, 0.54, 0.19, c, 0.07, -0.07);
  for (let k = 0; k < n; k++) { const a = (k - (n - 1) / 2) * i / n; p.soft(a, 0.33, 0.54, i / n - 0.012, 0.15, 0.68, c, 0.05); p.soft(a, 0.47, 0.265, i / n - 0.02, 0.38, 0.15, c, 0.06, -0.14); }
};
const sofa = { w: 2.0, d: 0.95, h: 0.85, build(p) {
  p.solid(0, 0, 0.45, 2.0, 0.42, 0.85, C.sofa, 0.85); settee(p, 2.0, SEATS[0], 2);
  if (p.rnd() < 0.7) p.soft(0.58, 0.5, 0.41, 0.38, 0.34, 0.12, PILLOWS[Math.floor(p.rnd() * 2)], 0.055, -0.3, 0.12);
} };
const bookshelf = { w: 1.0, d: 0.36, h: 1.9, tall: true, build(p) { // open in front: sides, a back, shelves, and what stands on them
  p.solid(0, 0, 0.17, 1.0, 1.9, 0.34, C.woodDark); for (const s of [-1, 1]) p.box(s * 0.485, 0, 0.17, 0.03, 1.88, 0.33, C.woodDark); p.box(0, 0, 0.015, 0.95, 1.88, 0.02, C.woodDark); p.soft(0, 1.87, 0.175, 1.02, 0.035, 0.35, C.woodDark, 0.01); p.box(0, 0, 0.3, 0.94, 0.09, 0.02, C.woodDark);
  for (let i = 0; i < 4; i++) { p.box(0, 0.1 + i * 0.45, 0.175, 0.94, 0.025, 0.3, C.wood); let a = -0.42; while (a < 0.38) { const bw = 0.03 + p.rnd() * 0.05, bh = 0.22 + p.rnd() * 0.15; p.box(a + bw / 2, 0.125 + i * 0.45, 0.17 + bh * 0.1, bw, bh, 0.2, ['#7a2f28', '#2f4a6a', '#4a5a2f', '#8a7a4a', '#5a3a5a'][Math.floor(p.rnd() * 5)]); a += bw + 0.005; } }
} };
const homeDesk = desk(SCR.folder, { wood: true });
// barns and sheds
const hayBales = { w: 1.4, d: 2.6, h: 1.6, build(p) { // small square ones, tied twice round, side by side
  for (let i = 0; i < 3; i++) { const y = i < 2 ? 0 : 0.5, b = 0.5 + (i % 2) * 1.2 + (i === 2 ? 0.6 : 0); if (i < 2) p.solid(0, y, b, 1.1, 0.5, 1.1, C.hay); for (const s of [-1, 1]) { p.soft(s * 0.275, y, b + s * 0.012, 0.54, 0.49, 1.08 - (s + i) % 2 * 0.03, C.hay, 0.045); for (const e of [-0.27, 0.27]) p.soft(s * 0.275, y - 0.002, b + e, 0.546, 0.496, 0.014, '#6d5c34', 0.006); } }
} };
const sacks = { w: 1.3, d: 1.1, h: 0.75, build(p) {
  p.solid(-0.35, 0, 0.5, 0.32, 0.3, 0.55, BURLAP, 0.7); for (let i = 0; i < 5; i++) p.form(() => Q.laid(0.66, 0.4, 0.27), -0.35 + (i % 3) * 0.37 + (i < 3 ? 0 : 0.17), i < 3 ? 0 : 0.235, 0.5 + (i % 2) * 0.1, BURLAP, Math.PI / 2 + (i % 2 ? 0.1 : -0.06));
} };

// ---- more furniture ----
const armchair = { w: 0.95, d: 0.95, h: 0.9, build(p) {
  const c = SEATS[Math.floor(p.rnd() * 4)]; p.solid(0, 0, 0.5, 0.88, 0.42, 0.82, c, 0.9); settee(p, 0.93, c, 1);
  if (p.rnd() < 0.5) p.soft(0.1, 0.5, 0.4, 0.34, 0.3, 0.11, PILLOWS[Math.floor(p.rnd() * 2) * 2], 0.05, -0.28, -0.14);
} };
const coffeeTable = { w: 1.2, d: 0.7, h: 0.45, centre: true, build(p) {
  p.box(0, 0.4, 0, 1.1, 0.04, 0.6, C.woodLight, true, 0.45); for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(i * 0.5, 0, j * 0.25, 0.05, 0.4, 0.05, C.woodDark);
  p.box(0, 0.1, 0, 1.0, 0.02, 0.5, C.wood); p.box(-0.25, 0.44, 0.05, 0.3, 0.015, 0.22, ['#a33a30', '#3e5a78', '#c4692a'][Math.floor(p.rnd() * 3)]); // a magazine
  p.cyl(0.3, 0.44, -0.1, 0.04, 0.09, C.white); p.box(0.05, 0.12, 0.1, 0.3, 0.06, 0.2, C.paper);
  p.box(0, 0, 0, 2.0, 0.008, 1.5, ['#7a3f34', '#4a5f6a', '#8a7a5a'][Math.floor(p.rnd() * 3)]); // the rug it stands on
} };
const dresser = { w: 1.1, d: 0.52, h: 0.9, top: 1.95, tall: true, build(p) {
  p.solid(0, 0, 0.25, 1.05, 0.85, 0.48, C.wood); for (const i of [-1, 1]) for (const j of [0.05, 0.45]) p.box(i * 0.49, 0, j, 0.045, 0.1, 0.045, C.woodDark); p.box(0, 0.08, 0.25, 1.05, 0.77, 0.46, C.wood);
  for (let r = 0; r < 3; r++) for (const s of [-1, 1]) { p.soft(s * 0.257, 0.105 + r * 0.25, 0.485, 0.49, 0.225, 0.022, C.woodLight, 0.01); p.cyl(s * 0.257, 0.217 + r * 0.25, 0.505, 0.017, 0.03, C.steel, Math.PI / 2); }
  p.soft(0, 0.85, 0.25, 1.09, 0.03, 0.51, C.woodDark, 0.01);
  p.cyl(-0.38, 0.88, 0.22, 0.06, 0.3, C.beige); p.cyl(-0.38, 1.18, 0.22, 0.13, 0.16, C.cream); // a lamp
  p.box(0.1, 0.88, 0.12, 0.16, 0.2, 0.02, C.woodDark, false, 0, -0.2); p.box(0.1, 0.9, 0.13, 0.12, 0.15, 0.005, ['#7fa3c0', '#9fb07a'][Math.floor(p.rnd() * 2)], false, 0, -0.2); // a photo
  p.box(0.38, 0.88, 0.25, 0.18, 0.08, 0.14, C.woodLight); // a jewellery box
  p.soft(0, 1.15, 0.025, 0.62, 0.75, 0.05, C.woodDark, 0.02); p.box(0, 1.2, 0.056, 0.53, 0.65, 0.005, '#a9bcc4'); // the mirror over it
} };
const shelfUnit = { w: 1.0, d: 0.46, h: 1.9, tall: true, build(p) {
  for (const i of [-1, 1]) for (const j of [0.03, 0.42]) p.box(i * 0.48, 0, j, 0.035, 1.9, 0.035, C.steelDark);
  p.box(0, 0, 0.22, 0.98, 1.9, 0.44, C.steel, true, 0, 0, true);
  for (let k = 0; k < 5; k++) {
    const y = 0.08 + k * 0.44; p.box(0, y, 0.22, 0.96, 0.025, 0.42, C.steel);
    if (k === 4) break;
    let a = -0.42;
    while (a < 0.36) {
      const r = p.rnd(), y1 = y + 0.025;
      if (r < 0.3) { const bw = 0.2 + p.rnd() * 0.15; p.box(a + bw / 2, y1, 0.22, bw, 0.14 + p.rnd() * 0.15, 0.3, ['#a99c7c', '#c8b88e', '#8d7350'][Math.floor(p.rnd() * 3)]); a += bw + 0.03; }
      else if (r < 0.55) { for (let m = 0; m < 4; m++) p.box(a + 0.03 + m * 0.055, y1, 0.22, 0.05, 0.3, 0.26, ['#2f4a6a', '#7a2f28', '#2a2c2e', '#5d6446'][m]); a += 0.25; } // binders
      else if (r < 0.75) { for (let m = 0; m < 3; m++) p.cyl(a + 0.05 + m * 0.09, y1, 0.2, 0.04, 0.12, [C.olive, C.red, C.white][m]); a += 0.3; } // tins
      else a += 0.15 + p.rnd() * 0.2;
    }
  }
} };
const gunSafe = { w: 0.75, d: 0.62, h: 1.6, tall: true, build(p) {
  p.box(0, 0, 0.3, 0.72, 1.6, 0.58, '#2c3330', true); p.box(0, 0.05, 0.595, 0.66, 1.5, 0.01, '#3a433f');
  p.cyl(0.18, 0.85, 0.6, 0.08, 0.04, C.steel, Math.PI / 2); p.box(-0.15, 1.1, 0.605, 0.12, 0.16, 0.02, C.black); p.box(-0.15, 1.15, 0.626, 0.08, 0.04, 0.005, C.led);
} };
const washer = { w: 0.65, d: 0.65, h: 0.9, build(p) {
  p.solid(0, 0, 0.32, 0.6, 0.88, 0.6, C.white); p.soft(0, 0.03, 0.32, 0.6, 0.83, 0.59, C.white, 0.02); p.soft(0, 0.85, 0.32, 0.61, 0.03, 0.61, C.white, 0.012); p.box(0, 0, 0.3, 0.54, 0.04, 0.5, C.black); p.box(0, 0.745, 0.618, 0.57, 0.095, 0.01, '#c8c8c2'); p.box(-0.19, 0.76, 0.625, 0.16, 0.065, 0.01, C.white); p.box(0.05, 0.775, 0.625, 0.11, 0.035, 0.01, C.black);
  p.form(() => new THREE.TorusGeometry(0.165, 0.028, 6, 18), 0, 0.4, 0.62, '#9aa4a8'); p.form(() => new THREE.SphereGeometry(0.16, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1, 0.3), 0, 0.4, 0.612, '#2a3238'); p.cyl(0.2, 0.792, 0.63, 0.032, 0.03, C.steel, Math.PI / 2);
  if (p.rnd() < 0.6) { const c = ['#c9b48a', '#8aa0b0'][Math.floor(p.rnd() * 2)]; p.shade(0, 0.88, 0.3, 0.2, 0.16, 0.22, c); p.shade(0, 0.89, 0.3, 0.19, 0.15, 0.21, c, true); p.form(() => Q.pillow(0.25, 0.25, 0.09, 4, 4), 0, 1.02, 0.3, SHEET, 0.6); } // a laundry basket on top
} };
const stove = { w: 0.65, d: 0.65, h: 0.95, build(p) {
  p.solid(0, 0, 0.32, 0.6, 0.9, 0.6, C.cream); p.box(0, 0, 0.3, 0.56, 0.07, 0.52, C.black); p.soft(0, 0.06, 0.315, 0.6, 0.84, 0.59, C.cream, 0.015); p.soft(0, 0.9, 0.32, 0.61, 0.022, 0.61, C.black, 0.009); p.box(0, 0.92, 0.025, 0.6, 0.08, 0.03, C.cream);
  for (const i of [-1, 1]) for (const j of [-1, 1]) p.cyl(i * 0.14, 0.915, 0.32 + j * 0.13, 0.08, 0.02, '#333');
  p.soft(0, 0.2, 0.615, 0.55, 0.5, 0.03, '#3a3a38', 0.01); p.box(0, 0.27, 0.632, 0.4, 0.27, 0.005, '#161614'); p.soft(0, 0.63, 0.66, 0.44, 0.022, 0.022, C.steel, 0.008); for (const s of [-0.2, 0.2]) p.box(s, 0.632, 0.642, 0.02, 0.018, 0.03, C.steel); p.soft(0, 0.085, 0.615, 0.55, 0.1, 0.022, C.cream, 0.008);
  for (let i = 0; i < 5; i++) p.cyl(-0.2 + i * 0.1, 0.79, 0.622, 0.02, 0.03, C.black, Math.PI / 2);
  p.cyl(0.14, 0.935, 0.45, 0.1, 0.12, C.steel); p.cyl(0.14, 1.055, 0.45, 0.104, 0.01, C.steel); p.cyl(0.14, 1.06, 0.45, 0.014, 0.03, C.black); for (const s of [-1, 1]) p.box(0.14 + s * 0.115, 1.0, 0.45, 0.04, 0.015, 0.06, C.black); p.shade(-0.14, 0.935, 0.2, 0.135, 0.1, 0.045, C.black); p.cyl(-0.14, 0.935, 0.2, 0.1, 0.008, C.black); p.box(-0.14, 0.965, 0.4, 0.03, 0.016, 0.2, C.black); // a pot and a pan
} };
const ammoStack = { w: 0.95, d: 0.62, h: 0.75, build(p) {
  for (let i = 0; i < 6; i++) { const a = -0.3 + (i % 3) * 0.3, y = i < 3 ? 0 : 0.2, b = 0.3; if (i >= 3 && p.rnd() < 0.3) continue; p.box(a, y, b, 0.28, 0.19, 0.48, C.olive, i < 3, 0.4); p.box(a, y + 0.19, b, 0.12, 0.015, 0.04, C.oliveDark); p.box(a, y + 0.08, b + 0.245, 0.15, 0.05, 0.005, '#c9b96a'); }
} };
function jerry(p, a, b, c) { p.soft(a, 0, b, 0.165, 0.43, 0.34, c, 0.03); for (const s of [-1, 1]) for (const e of [-1, 1]) p.form(() => new THREE.BoxGeometry(0.008, 0.34, 0.02).rotateX(e * 0.68), a + s * 0.083, 0.2, b, c); for (const s of [-0.05, 0, 0.05]) { p.soft(a + s, 0.47, b - 0.04, 0.018, 0.018, 0.17, c, 0.006); p.box(a + s, 0.42, b - 0.115, 0.016, 0.06, 0.016, c); p.box(a + s, 0.42, b + 0.035, 0.016, 0.06, 0.016, c); } p.cyl(a, 0.42, b + 0.12, 0.03, 0.06, C.black); }
const jerrycans = { w: 0.75, d: 0.45, h: 0.5, build(p) { for (let i = 0; i < 3; i++) jerry(p, -0.22 + i * 0.22, 0.22, [C.olive, C.oliveDark, C.red][Math.floor(p.rnd() * 3)]); p.box(0, 0, 0.22, 0.7, 0.45, 0.36, C.olive, true, 0, 0, true); } };
const generator = { w: 1.05, d: 0.75, h: 0.85, build(p) { // a portable set in its tube frame: tank on top, engine with its starter cord, alternator, panel
  const Y = '#c9a227', K = '#3a3a38', tube = (pts) => p.form(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.12), 14, 0.018, 6), 0, 0, 0.37, C.steelDark); p.solid(0, 0.08, 0.37, 0.95, 0.06, 0.65, C.steelDark, 0.85);
  for (const s of [-1, 1]) { tube([[-0.46, 0.14, s * 0.3], [-0.46, 0.76, s * 0.3], [-0.4, 0.82, s * 0.3], [0.4, 0.82, s * 0.3], [0.46, 0.76, s * 0.3], [0.46, 0.14, s * 0.3], [0.4, 0.1, s * 0.3], [-0.4, 0.1, s * 0.3], [-0.46, 0.14, s * 0.3]]); for (const y of [0.1, 0.72]) p.box(s * 0.46, y, 0.37, 0.03, 0.03, 0.6, C.steelDark); p.form(() => Q.tyre(0.11, 0.07, 14).rotateZ(Math.PI / 2), 0.34 + 0.035, 0.11, 0.37 + s * 0.38, C.black, Math.PI / 2); } p.box(0, 0.1, 0.37, 0.9, 0.025, 0.56, C.steelDark);
  p.soft(0, 0.6, 0.37, 0.82, 0.19, 0.54, Y, 0.07); p.cyl(-0.12, 0.78, 0.37, 0.05, 0.035, C.black); p.cyl(0.2, 0.785, 0.37, 0.026, 0.012, C.white); p.soft(-0.2, 0.13, 0.37, 0.4, 0.3, 0.4, K, 0.04); for (let i = 0; i < 5; i++) p.soft(-0.2, 0.42 + i * 0.03, 0.34, 0.26, 0.012, 0.26, C.steel, 0.005); p.cyl(-0.2, 0.3, 0.585, 0.13, 0.05, Y, Math.PI / 2); p.cyl(-0.2, 0.3, 0.615, 0.06, 0.02, C.black, Math.PI / 2); p.box(-0.2, 0.425, 0.61, 0.07, 0.022, 0.025, C.black);
  p.form(() => new THREE.CylinderGeometry(0.15, 0.15, 0.34, 16).rotateZ(Math.PI / 2), 0.18, 0.31, 0.35, C.steel); p.form(() => new THREE.CylinderGeometry(0.158, 0.158, 0.05, 16).rotateZ(Math.PI / 2), 0.35, 0.31, 0.35, K); p.soft(0.23, 0.32, 0.62, 0.36, 0.24, 0.07, K, 0.015); for (const a of [0.14, 0.27]) p.cyl(a, 0.4, 0.66, 0.035, 0.02, C.black, Math.PI / 2); p.cyl(0.36, 0.48, 0.66, 0.018, 0.015, C.red, Math.PI / 2); p.form(() => new THREE.CylinderGeometry(0.055, 0.055, 0.34, 12).rotateZ(Math.PI / 2), -0.18, 0.5, 0.14, C.steelDark);
} };
const coatStand = { w: 0.55, d: 0.55, h: 1.85, tall: true, build(p) {
  p.cyl(0, 0, 0.27, 0.19, 0.03, C.woodDark); p.cyl(0, 0.03, 0.27, 0.022, 1.74, C.woodDark); p.ball(0, 1.76, 0.27, 0.035, C.woodDark); for (let i = 0; i < 4; i++) p.form(() => new THREE.CylinderGeometry(0.009, 0.011, 0.17, 5).translate(0, 0.085, 0).rotateX(0.95), 0, 1.58, 0.27, C.woodDark, i * Math.PI / 2);
  p.form(() => Q.coat(0.95, 0.38), 0, 0.68, 0.3, COATS[Math.floor(p.rnd() * 3)]); // a coat hung on it
  if (p.rnd() < 0.5) { p.ball(-0.02, 1.76, 0.27, 0.1, C.olive, 0.6); p.cyl(-0.02, 1.765, 0.28, 0.135, 0.012, C.olive); }
} };
const printerTable = { w: 0.9, d: 0.65, h: 1.1, build(p) {
  p.box(0, 0.68, 0.32, 0.85, 0.04, 0.6, C.deskTop, true, 0.72); for (const i of [-1, 1]) p.box(i * 0.4, 0, 0.32, 0.04, 0.68, 0.56, C.desk);
  p.box(0, 0.72, 0.3, 0.5, 0.3, 0.42, C.beige); p.box(0, 0.88, 0.48, 0.4, 0.02, 0.12, C.paper); p.box(0.18, 0.98, 0.18, 0.08, 0.02, 0.04, C.led);
  p.box(0, 0.2, 0.32, 0.5, 0.25, 0.35, C.paper); // reams of paper
} };
const trough = { w: 1.7, d: 0.65, h: 0.55, build(p) {
  p.box(0, 0, 0.32, 1.6, 0.5, 0.55, C.woodDark, true); p.form(() => Q.pillow(1.5, 0.46, 0.14), 0, 0.46, 0.32, C.hay);
} };
const wheelbarrow = { w: 0.75, d: 1.4, h: 0.75, build(p) {
  for (const inside of [false, true]) p.form(() => { const g = new THREE.CylinderGeometry(0.47, 0.32, 0.27, 4, 1, true).rotateY(Math.PI / 4).scale(0.9, 1, 1.12).translate(0, 0.135, 0).toNonIndexed(); if (inside) { const A = g.attributes.position.array; for (let i = 0; i < A.length; i += 9) for (let k = 0; k < 3; k++) { const t = A[i + k]; A[i + k] = A[i + 3 + k]; A[i + 3 + k] = t; } } g.computeVertexNormals(); return g; }, 0, 0.36, 0.72, '#5d6446', 0, 0.06); p.box(0, 0.36, 0.72, 0.4, 0.012, 0.5, '#5d6446', false, 0, 0.06);
  p.form(() => new THREE.TorusGeometry(0.155, 0.045, 6, 16).rotateY(Math.PI / 2), 0, 0.2, 1.2, C.black); p.form(() => new THREE.CylinderGeometry(0.11, 0.11, 0.03, 12).rotateZ(Math.PI / 2), 0, 0.2, 1.2, C.steel);
  for (const s of [-1, 1]) { p.box(s * 0.2, 0.32, 0.68, 0.035, 0.035, 1.3, C.wood, false, 0, 0.1); p.box(s * 0.25, 0, 0.5, 0.025, 0.36, 0.025, C.steelDark); p.soft(s * 0.2, 0.37, 0.1, 0.045, 0.045, 0.14, C.black, 0.015, 0.1); } p.box(0, 0.02, 0.5, 0.5, 0.025, 0.025, C.steelDark);
} };

// ---- on the walls (decor: drawn on the wall face, from y0 up; nothing taller than y0 may stand in front) ----
const picture = { w: 0.8, h: 0.6, y0: 1.35, decor: true, build(p) {
  const w = 0.5 + p.rnd() * 0.35, h = 0.4 + p.rnd() * 0.25;
  p.box(0, 0, 0.02, w, h, 0.03, [C.woodDark, C.black, '#b89a5a'][Math.floor(p.rnd() * 3)]);
  const sky = ['#9db8cc', '#d9b88a', '#a8b4b8'][Math.floor(p.rnd() * 3)], land = ['#6a8a4a', '#8a7a4a', '#4a6a7a'][Math.floor(p.rnd() * 3)];
  p.box(0, 0.04 + (h - 0.08) * 0.45, 0.045, w - 0.08, (h - 0.08) * 0.55, 0.004, sky); p.box(0, 0.04, 0.045, w - 0.08, (h - 0.08) * 0.45, 0.004, land);
  if (p.rnd() < 0.6) p.box((p.rnd() - 0.5) * w * 0.4, 0.04 + (h - 0.08) * 0.45, 0.056, w * 0.25, h * 0.22, 0.004, '#5a5048'); // a hill, a house
} };
const clock = { w: 0.36, h: 0.36, y0: 1.85, decor: true, build(p) {
  // (every layer of a wall decal stands at least a centimetre in front of the one under it: closer than
  // that and the two flicker against each other, a checkered shimmer, on a phone's depth buffer)
  p.cyl(0, 0.18, 0.02, 0.17, 0.04, C.black, Math.PI / 2); p.cyl(0, 0.18, 0.045, 0.15, 0.014, C.white, Math.PI / 2);
  p.box(0, 0.18, 0.064, 0.012, 0.1, 0.012, C.black); p.box(0.03, 0.17, 0.064, 0.07, 0.012, 0.012, C.black);
} };
const calendar = { w: 0.36, h: 0.5, y0: 1.4, decor: true, build(p) {
  p.box(0, 0, 0.012, 0.32, 0.48, 0.01, C.paper); p.box(0, 0.38, 0.03, 0.32, 0.1, 0.012, C.red); p.box(0, 0.24, 0.03, 0.26, 0.11, 0.012, ['#7fa3c0', '#9fb07a'][Math.floor(p.rnd() * 2)]);
  for (let r = 0; r < 4; r++) p.box(0, 0.04 + r * 0.045, 0.03, 0.26, 0.006, 0.012, '#999');
} };
const poster = { w: 0.7, h: 0.95, y0: 1.15, decor: true, build(p) {
  const c = [['#e6c84a', '#222'], ['#2a5fc0', '#e6e2d4'], ['#a33a30', '#e6e2d4'], ['#5d6446', '#e6e2d4']][Math.floor(p.rnd() * 4)];
  p.box(0, 0, 0.01, 0.6, 0.85, 0.008, c[0]); p.box(0, 0.62, 0.026, 0.5, 0.12, 0.012, c[1]); p.box(0, 0.2, 0.026, 0.4, 0.35, 0.012, c[1]);
  for (let r = 0; r < 3; r++) p.box(0, 0.07 + r * 0.04, 0.026, 0.46, 0.012, 0.012, c[1]);
} };
const noticeBoard = { w: 1.2, h: 0.8, y0: 1.2, decor: true, build(p) {
  p.box(0, 0, 0.02, 1.15, 0.78, 0.03, C.woodDark); p.box(0, 0.03, 0.046, 1.07, 0.72, 0.012, '#a5794e');
  for (let i = 0; i < 7; i++) { const w = 0.14 + p.rnd() * 0.12, h = 0.12 + p.rnd() * 0.16; p.box(-0.45 + p.rnd() * 0.9, 0.06 + p.rnd() * (0.66 - h), 0.058 + i * 0.004, w, h, 0.012, [C.paper, C.white, '#e6d87a', '#f0c8b0'][i % 4]); } // (each note a little proud of the last: they overlap)
} };
const wallShelf = { w: 1.0, h: 0.4, y0: 1.5, decor: true, build(p) {
  p.box(0, 0, 0.12, 0.95, 0.03, 0.24, C.wood); for (const s of [-1, 1]) p.box(s * 0.38, -0.15, 0.03, 0.03, 0.15, 0.04, C.steelDark);
  let a = -0.42;
  while (a < 0.35) {
    const r = p.rnd();
    if (r < 0.4) { const n = 3 + Math.floor(p.rnd() * 5); for (let m = 0; m < n; m++) p.box(a + m * 0.045, 0.03, 0.12, 0.04, 0.17 + p.rnd() * 0.07, 0.17, ['#7a2f28', '#2f4a6a', '#5d6446', '#c8b88e', '#3a3a38'][Math.floor(p.rnd() * 5)]); a += n * 0.045 + 0.05; }
    else if (r < 0.7) { p.cyl(a + 0.05, 0.03, 0.12, 0.045, 0.14, [C.white, '#8aa0b0', C.olive][Math.floor(p.rnd() * 3)]); a += 0.13; }
    else { p.box(a + 0.07, 0.03, 0.12, 0.14, 0.1, 0.14, C.crate); a += 0.2; }
  }
} };
const firstAid = { w: 0.42, h: 0.4, y0: 1.3, decor: true, build(p) {
  p.box(0, 0, 0.07, 0.4, 0.4, 0.14, C.white); p.box(0, 0.16, 0.152, 0.06, 0.18, 0.012, '#c0302a'); p.box(0, 0.22, 0.152, 0.18, 0.06, 0.012, '#c0302a');
} };
const acUnit = { w: 0.95, h: 0.32, y0: 2.3, decor: true, high: true, build(p) {
  p.box(0, 0, 0.11, 0.9, 0.3, 0.22, '#e8e6de'); p.box(0, 0.03, 0.23, 0.8, 0.05, 0.012, '#8a8a84'); p.box(0.38, 0.24, 0.23, 0.04, 0.02, 0.012, C.led);
} };
const flag = { w: 1.0, h: 0.6, y0: 1.55, decor: true, build(p) {
  const st = [['#5d6446', '#c9b96a', '#5d6446'], ['#2a3a5a', '#a33a30', '#e6e2d4'], ['#3a3a38', '#8a8a84', '#3a3a38']][Math.floor(p.rnd() * 3)];
  for (let i = 0; i < 3; i++) p.box(0, i * 0.18, 0.01, 0.9, 0.18, 0.006, st[i]);
  p.box(-0.3, 0.2, 0.026, 0.18, 0.18, 0.012, '#e6c84a');
} };
const coatHooks = { w: 1.0, h: 0.9, y0: 0.95, decor: true, build(p) {
  p.box(0, 0.75, 0.02, 0.95, 0.08, 0.03, C.woodDark);
  for (let i = 0; i < 4; i++) {
    const a = -0.36 + i * 0.24; p.box(a, 0.78, 0.06, 0.02, 0.02, 0.06, C.steel);
    const r = p.rnd(); if (r < 0.45) p.form(() => Q.coat(0.84 - (i % 2) * 0.08, 0.27), a, -0.04 + (i % 2) * 0.08, 0.012 + i * 0.004, COATS[i]); else if (r < 0.7) { p.soft(a, 0.32, 0.085, 0.24, 0.3, 0.12, BAGS[0], 0.035); p.box(a, 0.6, 0.06, 0.03, 0.2, 0.01, BAGS[1]); p.soft(a, 0.47, 0.14, 0.23, 0.14, 0.03, BAGS[1], 0.012); } // a coat, a bag
  }
} };

// ---- on the floor: small things, along the walls in whatever gaps are left (no collision) ----
const clutter = {
  duffel: { w: 0.85, d: 0.42, build(p) { const c = BAGS[Math.floor(p.rnd() * 3)]; p.form(() => Q.along([[-0.4, 0.1, 0.11, -0.16], [-0.38, 0.15, 0.16, -0.155], [-0.15, 0.155, 0.175, -0.15], [0.15, 0.152, 0.17, -0.15], [0.38, 0.15, 0.16, -0.155], [0.4, 0.1, 0.11, -0.16]], 12), 0, 0, 0.21, c); for (const s of [-0.2, 0.2]) p.form(() => new THREE.TorusGeometry(0.166, 0.01, 4, 14, Math.PI).scale(1.06, 0.98, 2).rotateY(Math.PI / 2), s, 0.15, 0.21, C.black); p.box(0, 0.302, 0.21, 0.5, 0.008, 0.016, C.black); } },
  boots: { w: 0.4, d: 0.36, build(p) { for (const s of [-1, 1]) { p.form(() => Q.boot()[0], s * 0.08, 0, 0.18, HIDE, s * 0.12); p.form(() => Q.boot()[1], s * 0.08, 0, 0.18, SOLE, s * 0.12); } } },
  bin: { w: 0.4, d: 0.4, build(p) { const c = ['#4a4a48', '#3e5a78', '#5d6446'][Math.floor(p.rnd() * 3)]; p.shade(0, 0, 0.2, 0.15, 0.115, 0.38, c); p.shade(0, 0.01, 0.2, 0.145, 0.11, 0.37, c, true); p.cyl(0, 0, 0.2, 0.112, 0.014, c); p.form(() => new THREE.TorusGeometry(0.15, 0.008, 4, 14).rotateX(Math.PI / 2), 0, 0.38, 0.2, c); if (p.rnd() < 0.6) { p.ball(0.03, 0.26, 0.2, 0.075, C.paper); p.ball(-0.05, 0.23, 0.17, 0.065, C.white); } } },
  boxes: { w: 0.7, d: 0.6, build(p) { const n = 1 + Math.floor(p.rnd() * 3); for (let i = 0; i < n; i++) { const s = 0.5 - i * 0.07, a = (p.rnd() - 0.5) * 0.08, y = [0, 0.4, 0.74][i], h = 0.4 - i * 0.06, c = ['#a99c7c', '#b8ab88', '#8d7350'][i]; p.soft(a, y, 0.3, s, h, s * 0.9, c, 0.008); p.box(a, y + h - 0.07, 0.3, 0.05, 0.072, s * 0.9 + 0.006, '#cdbb8c'); p.box(a + s * 0.24, y + 0.06, 0.3 + s * 0.45 + 0.001, s * 0.3, 0.07, 0.004, C.paper); } } }, // (taped shut, a label on each)
  bottles: { w: 0.35, d: 0.3, build(p) { for (let i = 0; i < 3; i++) { const c = ['#3a6a3a', '#6a4a2a', '#c9c5b6'][Math.floor(p.rnd() * 3)]; p.form(() => new THREE.LatheGeometry([[0, 0], [0.034, 0], [0.036, 0.15], [0.033, 0.18], [0.014, 0.225], [0.013, 0.285], [0, 0.285]].map((q) => new THREE.Vector2(...q)), 10), -0.1 + i * 0.1, 0, 0.15 + (i % 2) * 0.03, c); } } },
  extinguisher: { w: 0.3, d: 0.25, build(p) { const c = '#b8261e'; p.cyl(0, 0, 0.12, 0.08, 0.4, c); p.form(() => new THREE.SphereGeometry(0.08, 16, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1), 0, 0.4, 0.12, c); p.cyl(0, 0.45, 0.12, 0.022, 0.05, C.steel); p.box(0, 0.5, 0.15, 0.02, 0.014, 0.12, C.black); p.box(0, 0.525, 0.15, 0.02, 0.012, 0.13, C.black, false, 0, -0.12); p.box(0, 0.2, 0.2, 0.09, 0.12, 0.004, C.paper); p.form(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.48, 0], [0.07, 0.48, 0.01], [0.1, 0.38, 0.02], [0.092, 0.12, 0.02]].map((q) => new THREE.Vector3(...q))), 8, 0.01, 5), 0, 0, 0.12, C.black); } },
  jerry: { w: 0.3, d: 0.42, build(p) { jerry(p, 0, 0.2, [C.olive, C.red][Math.floor(p.rnd() * 2)]); } },
  ammoCan: { w: 0.45, d: 0.3, build(p) { p.soft(0, 0, 0.15, 0.29, 0.16, 0.16, C.olive, 0.01); p.soft(0, 0.155, 0.15, 0.3, 0.035, 0.175, C.olive, 0.01); p.box(0, 0.19, 0.15, 0.12, 0.015, 0.03, C.oliveDark); p.box(0.155, 0.08, 0.15, 0.012, 0.1, 0.06, C.oliveDark); p.box(0, 0.06, 0.232, 0.16, 0.045, 0.004, '#c9b96a'); } },
  backpack: { w: 0.45, d: 0.35, build(p) { const c = [BAGS[0], BAGS[3], BAGS[4]][Math.floor(p.rnd() * 3)]; p.soft(0, 0, 0.16, 0.34, 0.46, 0.22, c, 0.06); p.soft(0, 0.38, 0.17, 0.35, 0.12, 0.25, c, 0.05); p.soft(0, 0.05, 0.29, 0.26, 0.22, 0.09, c, 0.035); for (const s of [-1, 1]) { p.soft(s * 0.19, 0.06, 0.16, 0.07, 0.2, 0.15, c, 0.03); p.box(s * 0.09, 0.26, 0.286, 0.022, 0.2, 0.01, C.black); } p.form(() => new THREE.TorusGeometry(0.04, 0.008, 4, 8, Math.PI), 0, 0.49, 0.1, C.black); } },
  helmet: { w: 0.35, d: 0.35, build(p) { p.form(() => Q.rings([[0, 0.118, 0.145, 0, 0], [0.012, 0.126, 0.153, 0, 0], [0.07, 0.124, 0.15, 0, -0.002], [0.125, 0.1, 0.122, 0, -0.005], [0.158, 0.052, 0.066, 0, -0.008], [0.166, 0.01, 0.012, 0, -0.008]], 14), 0, 0, 0.17, '#5d6446', 0.4); p.form(() => Q.soft(0.055, 0.045, 0.02, 0.008), 0.062, 0.07, 0.31, C.black, 0.4); for (const e of [-1, 1]) p.form(() => Q.soft(0.016, 0.022, 0.11, 0.006).translate(e * 0.126, 0.03, 0), 0, 0, 0.17, C.black, 0.4); } },
  bucket: { w: 0.4, d: 0.35, build(p) { const c = ['#8a8a84', '#3e5a78', '#c4692a'][Math.floor(p.rnd() * 3)]; p.shade(0, 0, 0.17, 0.14, 0.105, 0.28, c); p.shade(0, 0.01, 0.17, 0.136, 0.1, 0.27, c, true); p.cyl(0, 0, 0.17, 0.103, 0.012, c); p.form(() => new THREE.TorusGeometry(0.14, 0.007, 4, 14).rotateX(Math.PI / 2), 0, 0.28, 0.17, c); p.form(() => new THREE.TorusGeometry(0.14, 0.004, 3, 10, Math.PI).rotateX(1.25), 0, 0.27, 0.17, C.steelDark); p.form(() => new THREE.CylinderGeometry(0.013, 0.013, 1.25, 6).translate(0, 0.625, 0), 0.03, 0.02, 0.2, C.wood, 0, -0.13); } }, // (a mop's handle standing in it, leaning on the wall)
  shoes: { w: 0.35, d: 0.32, build(p) { for (const s of [-1, 1]) { const c = ['#3a2a1c', '#6a6a6a', '#8e2f28'][Math.floor(p.rnd() * 3)]; p.form(() => Q.boot(0.12)[0], s * 0.07, 0, 0.16, c, s * 0.1); p.form(() => Q.boot(0.12)[1], s * 0.07, 0, 0.16, SOLE, s * 0.1); } } },
  papers: { w: 0.5, d: 0.45, build(p) { for (let i = 0; i < 3; i++) p.box((p.rnd() - 0.5) * 0.2, i * 0.006, 0.2 + (p.rnd() - 0.5) * 0.15, 0.22, 0.006, 0.3, i % 2 ? C.paper : C.white); } },
  sack: { w: 0.5, d: 0.4, build(p) { p.form(() => Q.sack(0.62, 0.21), 0, 0, 0.2, BURLAP); p.cyl(0, 0.525, 0.2, 0.066, 0.022, '#6d5c34'); } },
};
const L = (...names) => names.map((n) => clutter[n]);

// ---- an operations room: a wall of screens, rows of consoles facing it, and the plot table in the middle ----
const videoWall = { w: 9.6, d: 0.5, h: 2.65, build(p) {
  p.box(0, 0, 0.2, 9.5, 2.65, 0.4, C.black, true, 0, 0, true); p.box(0, 0, 0.2, 9.5, 0.5, 0.4, '#33393c'); p.box(0, 0.5, 0.06, 9.5, 2.12, 0.1, C.black);
  p.screen(0, 1.58, 0.125, 3.1, 1.94, SCR.map); [[-4.0, SCR.cctv, SCR.terminal], [-2.42, SCR.radar, SCR.sat], [2.42, SCR.sat, SCR.radar], [4.0, SCR.graphs, SCR.cctv]].forEach(([a, u, v]) => { p.screen(a, 2.07, 0.125, 1.5, 0.94, u); p.screen(a, 1.09, 0.125, 1.5, 0.94, v); });
  for (let i = 0; i < 5; i++) p.box(-3.8 + i * 1.9, 0.12, 0.405, 1.5, 0.26, 0.01, '#262b2d'); for (let i = 0; i < 9; i++) p.box(-4.2 + i * 0.16, 0.42, 0.41, 0.03, 0.03, 0.01, i % 4 ? C.led : '#e0a030');
} };
const consoleRow = (tiles) => ({ w: 4.4, d: 1.6, h: 1.25, build(p) {
  p.box(0, 0.72, 0.42, 4.4, 0.05, 0.84, '#3a4043', true, 0.8); p.box(0, 0, 0.04, 4.4, 0.95, 0.06, '#2c3133'); for (const s of [-2.17, -0.73, 0.73, 2.17]) p.box(s, 0, 0.42, 0.05, 0.72, 0.8, '#2c3133');
  [-1.45, 0, 1.45].forEach((a, i) => {
    for (const s of [-1, 1]) { p.box(a + s * 0.3, 0.77, 0.2, 0.05, 0.14, 0.05, C.black); p.box(a + s * 0.3, 0.88, 0.19, 0.57, 0.37, 0.04, C.black); p.screen(a + s * 0.3, 1.065, 0.215, 0.53, 0.33, tiles[(i * 2 + (s > 0 ? 1 : 0)) % tiles.length]); }
    p.box(a, 0.77, 0.55, 0.44, 0.02, 0.14, C.plastic); p.box(a + 0.34, 0.77, 0.56, 0.06, 0.02, 0.09, C.plastic); p.box(a - 0.52, 0.77, 0.5, 0.17, 0.05, 0.2, C.black); p.box(a - 0.52, 0.82, 0.5, 0.05, 0.03, 0.2, C.plastic); // a telephone
    if (p.rnd() < 0.7) p.cyl(a + 0.55, 0.77, 0.62, 0.04, 0.1, [C.white, C.red, C.olive][Math.floor(p.rnd() * 3)]); if (p.rnd() < 0.6) p.box(a + 0.5, 0.77, 0.4, 0.22, 0.02, 0.3, C.paper); chair(p, a + (p.rnd() - 0.5) * 0.3, 1.15);
  });
} });
const plotTable = { w: 2.8, d: 1.7, h: 0.92, centre: true, build(p) {
  p.box(0, 0, 0, 2.3, 0.8, 1.2, '#2c3133', true, 0.92); p.box(0, 0.8, 0, 2.8, 0.1, 1.7, '#3a4043', true, 0.92); p.screen(0, 0.905, 0, 2.5, 1.45, SCR.map, -Math.PI / 2);
  for (let i = 0; i < 7; i++) p.box(-1 + p.rnd() * 2, 0.905, -0.55 + p.rnd() * 1.1, 0.07, 0.035, 0.07, i % 2 ? C.red : C.blue); p.box(0.95, 0.905, 0.5, 0.3, 0.012, 0.22, C.paper); for (const s of [-1, 1]) p.box(s * 1.0, 0.3, 0.605, 0.18, 0.05, 0.01, C.led);
} };

// ---- aboard the ship ----
// a mess table bolted to the deck, a bench along either side, and what the last watch left on it
const benchTable = { w: 5.2, d: 2.1, h: 0.78, centre: true, build(p) {
  p.box(0, 0.735, 0, 5.0, 0.045, 0.82, '#9aa3a2', true, 0.78); p.box(0, 0.715, 0, 5.04, 0.05, 0.86, C.steelDark); for (const a of [-1.8, 0, 1.8]) { p.box(a, 0.03, 0, 0.09, 0.69, 0.09, C.steelDark); p.box(a, 0, 0, 0.5, 0.03, 0.5, C.steelDark); }
  for (const s of [-1, 1]) { p.box(0, 0.42, s * 0.84, 4.8, 0.06, 0.34, '#3d4a55', true, 0.66); for (const a of [-1.8, 0, 1.8]) p.box(a, 0, s * 0.84, 0.07, 0.42, 0.26, C.steelDark); }
  for (let i = 0; i < 4; i++) { const a = -1.9 + i * 1.25 + p.rnd() * 0.3, b = (i % 2 ? 1 : -1) * 0.2; p.box(a, 0.78, b, 0.42, 0.014, 0.3, '#6f7c84'); p.cyl(a - 0.08, 0.794, b, 0.1, 0.02, C.cream); p.cyl(a + 0.14, 0.794, b + 0.06, 0.038, 0.09, C.white); }
  for (const a of [-0.7, 1.4]) { p.cyl(a, 0.78, 0, 0.035, 0.17, C.red); p.cyl(a + 0.09, 0.78, 0.02, 0.032, 0.14, '#d2b069'); p.box(a + 0.2, 0.78, 0, 0.12, 0.1, 0.09, C.steel); }
} };
// the counter food is handed over: a rail for the trays, the wells it is kept hot in, a shelf with its lamps
const servery = { w: 6.6, d: 1.05, h: 1.35, build(p) {
  p.box(0, 0.1, 0.4, 6.5, 0.8, 0.78, '#a3aaaa', true, 0.94); p.box(0, 0, 0.36, 6.4, 0.1, 0.66, C.black); p.box(0, 0.9, 0.4, 6.56, 0.04, 0.84, C.steel); for (let i = 0; i < 6; i++) p.box(-2.72 + i * 1.09, 0.17, 0.795, 1.03, 0.66, 0.012, i % 2 ? '#8f9898' : '#969f9f');
  for (const b of [0.88, 0.95, 1.02]) p.box(0, 0.84, b, 6.4, 0.022, 0.025, C.steel); for (const a of [-3, -1, 1, 3]) p.box(a, 0.8, 0.92, 0.04, 0.05, 0.24, C.steelDark);
  for (let i = 0; i < 5; i++) { const a = -2.0 + i * 0.86; p.box(a, 0.938, 0.38, 0.74, 0.008, 0.5, C.black); p.box(a, 0.942, 0.38, 0.66, 0.012, 0.42, ['#7a4a28', '#b59a5c', '#6c7a3e', '#8e3b24', '#c9b27e'][i]); }
  for (const a of [-2.5, 0, 2.5]) p.box(a, 0.94, 0.2, 0.04, 0.5, 0.04, C.steel); p.box(0, 1.42, 0.36, 5.4, 0.03, 0.42, C.steel); for (const a of [-1.3, 1.3]) p.box(a, 1.38, 0.36, 1.9, 0.04, 0.12, C.steelDark);
  p.box(2.85, 0.94, 0.4, 0.46, 0.24, 0.34, '#6f7c84'); for (let i = 0; i < 3; i++) p.cyl(-2.95 + (i % 2) * 0.24, 0.94, 0.3 + (i >> 1) * 0.24, 0.1, 0.16 + i * 0.03, C.cream);
} };
// shells in their stowage, base out: brass in steel frames, five high
const shellRack = { w: 2.6, d: 0.95, h: 2.15, tall: true, build(p) {
  p.box(0, 0, 0.45, 2.56, 2.15, 0.88, C.black, true, 0, 0, true); p.box(0, 0.12, 0.4, 2.44, 1.96, 0.7, '#23282a'); for (const a of [-1.25, 0, 1.25]) for (const b of [0.06, 0.86]) p.box(a, 0, b, 0.07, 2.15, 0.07, '#7b8488'); p.box(0, 2.09, 0.46, 2.57, 0.06, 0.88, '#7b8488'); p.box(0, 0.05, 0.46, 2.5, 0.08, 0.86, '#6a7377');
  for (let j = 0; j < 5; j++) { const y = 0.33 + j * 0.375; p.box(0, y - 0.19, 0.83, 2.44, 0.05, 0.05, '#7b8488'); for (let i = 0; i < 8; i++) { const a = -1.08 + i * 0.295 + (i > 3 ? 0.1 : 0); if (p.rnd() < 0.09) continue; p.cyl(a, y, 0.8, 0.108, 0.12, '#a08240', Math.PI / 2); p.cyl(a, y, 0.862, 0.03, 0.01, '#5d4a24', Math.PI / 2); } }
  p.box(-0.6, 2.02, 0.905, 0.5, 0.1, 0.008, C.yellow || '#c79a2c');
} };
// missiles in their launching boxes, two wide and three high on their cradles
const canisters = { w: 5.0, d: 1.6, h: 2.2, tall: true, build(p) {
  p.box(0, 0, 0.8, 4.9, 2.1, 1.5, C.black, true, 0, 0, true); for (const a of [-1.75, 0, 1.75]) { for (const b of [0.06, 0.8, 1.54]) p.box(a, 0, b, 0.09, 2.14, 0.07, '#7b8488'); for (const y of [0.1, 0.78, 1.46]) p.box(a, y, 0.8, 0.12, 0.07, 1.5, '#7b8488'); }
  for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) { const y = 0.17 + j * 0.68, b = 0.43 + i * 0.74; p.box(0, y, b, 4.7, 0.56, 0.58, '#8b9384'); for (const s of [-1, 1]) { p.box(s * 2.37, y - 0.01, b, 0.07, 0.58, 0.6, '#5a6156'); p.box(s * 1.2, y - 0.006, b, 0.16, 0.572, 0.592, '#b08f33'); p.box(s * 2.41, y + 0.2, b, 0.02, 0.16, 0.16, '#2b2f30'); } if (i) p.box(-0.45, y + 0.2, b + 0.294, 1.0, 0.13, 0.004, '#2f3430'); }
} };
// berths three high in one steel frame, each with its lamp and its curtain, drawers under the lowest
const berths = { w: 2.12, d: 0.95, h: 2.3, tall: true, build(p) {
  const G = '#8d9793'; p.box(0, 0, 0.46, 2.1, 2.28, 0.9, G, true, 0, 0, true); for (const s of [-1, 1]) p.box(s * 1.03, 0, 0.46, 0.05, 2.28, 0.9, G); p.box(0, 0, 0.03, 2.02, 2.28, 0.05, '#7d8783'); p.box(0, 2.24, 0.46, 2.1, 0.05, 0.9, G);
  p.box(0, 0.05, 0.46, 2.01, 0.34, 0.84, G); for (const s of [-1, 1]) { p.box(s * 0.5, 0.09, 0.885, 0.94, 0.26, 0.012, '#9aa4a0'); p.box(s * 0.5, 0.21, 0.898, 0.2, 0.03, 0.016, C.steelDark); }
  for (let j = 0; j < 3; j++) { const y = 0.42 + j * 0.62, s = p.rnd() < 0.5 ? -1 : 1, r = p.rnd(); p.box(0, y - 0.05, 0.46, 2.01, 0.05, 0.86, '#7d8783'); p.box(0, y, 0.47, 1.98, 0.11, 0.78, C.mattress); p.box(0.76, y + 0.11, 0.47, 0.36, 0.08, 0.5, C.pillow);
    if (r < 0.7) p.box(-0.25, y + 0.11, 0.47, 1.4, 0.035, 0.8, ['#46505a', '#4a5548', '#5a4a3e'][Math.floor(p.rnd() * 3)]); else p.box(-0.75, y + 0.11, 0.47, 0.36, 0.13, 0.56, '#3e4c5c'); p.box(0, y + 0.06, 0.875, 1.98, 0.09, 0.02, G);
    const w = 0.35 + p.rnd() * 0.75; for (let k = 0, n = Math.round(w / 0.11); k < n; k++) p.box(s * (0.98 - (k + 0.5) * 0.11), y + 0.02, 0.905 + (k % 2) * 0.018, 0.112, 0.5, 0.02, '#4c565a'); }
} };
// rifles upright in a steel rack, helmets along the top of it
const armsRack = { w: 2.3, d: 0.5, h: 1.95, tall: true, build(p) {
  const G = '#59635c'; p.box(0, 0, 0.24, 2.26, 1.9, 0.46, G, true, 0, 0, true); for (const s of [-1, 1]) p.box(s * 1.12, 0, 0.24, 0.05, 1.68, 0.46, G); p.box(0, 0, 0.24, 2.2, 0.14, 0.44, G); p.box(0, 0, 0.02, 2.2, 1.68, 0.03, '#4b544e'); p.box(0, 0.98, 0.16, 2.2, 0.05, 0.1, C.steelDark); p.box(0, 1.66, 0.24, 2.3, 0.04, 0.48, G);
  for (let i = 0; i < 9; i++) { const a = -0.96 + i * 0.24; if (p.rnd() < 0.12) continue; p.box(a, 0.14, 0.24, 0.045, 0.3, 0.13, C.black); p.box(a, 0.44, 0.22, 0.045, 0.28, 0.08, '#26292b'); p.box(a, 0.52, 0.31, 0.03, 0.18, 0.05, C.black); p.box(a, 0.72, 0.22, 0.05, 0.28, 0.06, i % 3 ? C.black : '#5b5442'); p.cyl(a, 1.0, 0.22, 0.012, 0.3, C.black); p.box(a, 0.56, 0.155, 0.035, 0.1, 0.04, C.black); }
  for (let i = 0; i < 4; i++) if (p.rnd() < 0.8) p.ball(-0.8 + i * 0.53, 1.7, 0.24, 0.14, '#4b5046', 0.8);
} };
// four chairs bolted side by side, for a briefing
const seatRow = { w: 2.7, d: 0.72, h: 0.9, build(p) {
  p.box(0, 0.3, 0.38, 2.5, 0.05, 0.06, C.steelDark, false); for (const s of [-1, 1]) { p.box(s * 0.95, 0, 0.38, 0.05, 0.3, 0.05, C.steelDark); p.box(s * 0.95, 0, 0.38, 0.08, 0.02, 0.5, C.steelDark); } p.box(0, 0, 0.36, 2.6, 0.9, 0.6, C.black, true, 0, 0, true);
  for (let i = 0; i < 4; i++) { const a = -0.96 + i * 0.64; p.box(a, 0.42, 0.4, 0.52, 0.06, 0.46, '#39434b'); p.box(a, 0.35, 0.38, 0.1, 0.08, 0.1, C.steelDark); p.box(a, 0.5, 0.14, 0.5, 0.42, 0.05, '#39434b'); }
} };

// ---- a warehouse: two double rows of racking down the middle, and what has come in standing on its pallets ----
const DEPOT_ROWS = [-18.4, -15.9, -13.4, -10.9, 8.6, 11.1, 13.6].flatMap((x) => [[rack, x, 0.02, 0], [rack, x, -0.02, Math.PI]]);
const tallPallet = { w: 1.3, d: 1.25, h: 1.5, build(p) { p.box(0, 0, 0.6, 1.2, 0.14, 1.1, C.woodDark, true, 1.5); p.box(0, 0.14, 0.6, 1.12, 1.3, 1.02, '#a39a80'); for (const y of [0.5, 0.95]) p.box(0, y, 0.6, 1.14, 0.03, 1.04, C.black); for (const a of [-0.3, 0.3]) p.box(a, 0.14, 0.6, 0.03, 1.32, 1.04, C.black); } };

// ---- the station under the sea (lab.js) ----
// a low screen between desks that stand back to back
const deskScreen = { w: 3.3, d: 0.08, h: 1.4, centre: true, build(p) { p.box(0, 0.12, 0, 3.2, 1.26, 0.045, '#66727a', true); p.box(0, 1.37, 0, 3.24, 0.03, 0.06, C.steelDark); for (const a of [-1.6, 0, 1.6]) p.box(a, 0, 0, 0.05, 1.38, 0.06, C.steelDark); } };
const flask = (p, a, y, b, c, s = 1) => { p.cyl(a, y, b, 0.055 * s, 0.1 * s, c); p.cyl(a, y + 0.1 * s, b, 0.02 * s, 0.08 * s, C.white); };
const LIQ = ['#c9d3d0', '#a9824a', '#7a2f28', '#8fa3aa', '#d8d8d2'], dish = (p, a, y, b) => { p.cyl(a, y, b, 0.05, 0.015, C.white); p.cyl(a, y + 0.015, b, 0.042, 0.004, LIQ[Math.floor(p.rnd() * 4)]); };
const scope = (p, a, y, b) => { p.box(a, y, b, 0.16, 0.03, 0.22, C.black); p.box(a, y + 0.03, b - 0.08, 0.05, 0.28, 0.05, C.white); p.box(a, y + 0.13, b + 0.01, 0.11, 0.015, 0.11, C.black); p.box(a, y + 0.24, b - 0.01, 0.06, 0.07, 0.16, C.white); p.cyl(a, y + 0.16, b + 0.02, 0.018, 0.09, C.steelDark); p.box(a, y + 0.31, b + 0.05, 0.05, 0.07, 0.05, C.black, false, 0, 0.5); };
const fumeHood = { w: 1.8, d: 0.9, h: 2.4, tall: true, build(p) { // a cupboard one works in through a gap under its sash
  p.box(0, 0, 0.44, 1.76, 0.85, 0.84, '#c4ccca', true); p.box(0, 0.85, 0.44, 1.8, 0.05, 0.88, '#2c3133'); for (const s of [-1, 1]) p.box(s * 0.86, 0.9, 0.44, 0.08, 1.5, 0.86, '#c4ccca', true); p.box(0, 0.9, 0.05, 1.64, 1.5, 0.06, '#dfe4e2'); p.box(0, 2.05, 0.44, 1.64, 0.35, 0.86, '#c4ccca', true); p.glow(0, 2.03, 0.4, 1.3, 0.02, 0.08);
  for (const y of [1.42, 1.98]) p.box(0, y, 0.84, 1.64, 0.05, 0.04, C.steel); for (const a of [-0.8, 0, 0.8]) p.box(a, 1.45, 0.84, 0.03, 0.55, 0.03, C.steel); for (let i = 0; i < 5; i++) flask(p, -0.62 + i * 0.3 + p.rnd() * 0.08, 0.9, 0.3 + p.rnd() * 0.25, LIQ[Math.floor(p.rnd() * 5)], 1 + p.rnd() * 0.5); for (const s of [-0.44, 0.44]) { p.box(s, 0.08, 0.87, 0.82, 0.7, 0.015, '#b3bcb9'); p.box(s * 0.3, 0.42, 0.89, 0.02, 0.16, 0.02, C.steelDark); }
} };
const labTable = { w: 3.4, d: 1.5, h: 0.92, centre: true, build(p) { // work on both sides of it, a shelf of bottles down the middle
  p.box(0, 0, 0, 3.2, 0.86, 1.3, '#c4ccca', true, 0.92); p.box(0, 0.86, 0, 3.4, 0.06, 1.5, '#30383a', true, 0.92); for (const a of [-1.55, 0, 1.55]) p.box(a, 0.92, 0, 0.05, 0.62, 0.05, C.steel); for (const y of [1.18, 1.5]) p.box(0, y, 0, 3.2, 0.025, 0.28, '#dfe4e2');
  for (const y of [1.205, 1.525]) for (let i = 0; i < 11; i++) if (p.rnd() < 0.8) { const a = -1.45 + i * 0.29, r = 0.035 + p.rnd() * 0.025; p.cyl(a, y, (p.rnd() - 0.5) * 0.1, r, 0.12 + p.rnd() * 0.08, LIQ[Math.floor(p.rnd() * 5)]); }
  for (const s of [-1, 1]) { scope(p, s * 1.1, 0.92, s * 0.42); for (let i = 0; i < 4; i++) dish(p, -s * 0.35 + i * 0.13, 0.92, s * (0.4 + p.rnd() * 0.15)); flask(p, -s * 1.2, 0.92, s * 0.45, LIQ[Math.floor(p.rnd() * 4)], 1.5); p.box(s * 0.45, 0.92, s * 0.5, 0.3, 0.015, 0.22, C.paper); for (const a of [-0.7, 0.8]) { p.cyl(a * s, 0, s * 1.02, 0.03, 0.55, C.steelDark); p.cyl(a * s, 0.55, s * 1.02, 0.17, 0.06, C.black); p.cyl(a * s, 0, s * 1.02, 0.2, 0.04, C.steelDark); } }
} };
const incubator = { w: 1.0, d: 0.8, h: 2.0, tall: true, build(p) { // a warm cupboard full of dishes, lit
  p.box(0, 0, 0.38, 0.98, 2.0, 0.74, '#c4ccca', true); p.box(0, 0.3, 0.755, 0.8, 1.45, 0.012, '#1a2426'); for (let i = 0; i < 5; i++) { p.box(0, 0.42 + i * 0.27, 0.765, 0.76, 0.015, 0.01, C.steel); for (let k = 0; k < 5; k++) p.box(-0.3 + k * 0.15, 0.435 + i * 0.27, 0.766, 0.11, 0.05 + p.rnd() * 0.05, 0.008, p.rnd() < 0.6 ? '#b99a72' : '#8a3a30'); } p.box(0, 1.8, 0.76, 0.5, 0.12, 0.02, C.black); p.box(-0.1, 1.83, 0.772, 0.2, 0.05, 0.005, C.led); p.box(0.44, 0.9, 0.78, 0.03, 0.4, 0.03, C.steelDark);
} };
const bottles = { w: 1.6, d: 0.5, h: 1.65, tall: true, build(p) { // gas in tall bottles, chained to the wall
  p.box(0, 0, 0.25, 1.55, 0.06, 0.46, C.steelDark); p.box(0, 0.8, 0.44, 1.55, 0.04, 0.02, C.steelDark); p.box(0, 0, 0.24, 1.5, 1.5, 0.34, C.steel, true, 0, 0, true); for (let i = 0; i < 5; i++) { const a = -0.6 + i * 0.3, c = ['#3e5a78', '#5d6446', '#8e2f28', '#7c8389', '#b9a13a'][Math.floor(p.rnd() * 5)]; p.cyl(a, 0.06, 0.24, 0.12, 1.25, c); p.ball(a, 1.28, 0.24, 0.12, c, 0.8); p.cyl(a, 1.38, 0.24, 0.03, 0.14, C.steel); p.box(a, 1.48, 0.24, 0.1, 0.03, 0.03, C.red); }
} };
const suitRack = { w: 2.4, d: 0.75, h: 2.15, tall: true, build(p) { // sealed suits hung up by the neck, their helmets over them
  p.box(0, 2.02, 0.35, 2.4, 0.05, 0.05, C.steelDark); for (const s of [-1.18, 1.18]) p.box(s, 0, 0.35, 0.05, 2.05, 0.3, C.steelDark, true); for (const a of [-0.8, 0, 0.8]) { const c = p.rnd() < 0.6 ? '#aab8be' : '#c9cfc9'; p.cyl(a, 1.88, 0.35, 0.012, 0.15, C.steel); p.box(a, 0.95, 0.35, 0.44, 0.68, 0.24, c, true); for (const s of [-1, 1]) { p.box(a + s * 0.12, 0.2, 0.35, 0.19, 0.76, 0.2, c); p.box(a + s * 0.12, 0.08, 0.39, 0.17, 0.13, 0.3, C.black); p.box(a + s * 0.28, 0.92, 0.35, 0.13, 0.66, 0.15, c); p.box(a + s * 0.28, 0.8, 0.35, 0.11, 0.13, 0.12, '#2b2f31'); } p.ball(a, 1.63, 0.35, 0.17, c); p.box(a, 1.66, 0.51, 0.24, 0.13, 0.03, C.black); p.box(a, 1.2, 0.485, 0.2, 0.14, 0.05, C.black); }
} };
const diveRack = { w: 2.2, d: 0.6, h: 1.7, tall: true, build(p) { // cylinders in pairs, fins and hoses over them
  p.box(0, 0, 0.3, 2.2, 0.25, 0.56, C.steelDark, true); p.box(0, 0.85, 0.08, 2.2, 0.06, 0.08, C.steelDark); p.box(0, 0.25, 0.28, 2.0, 0.75, 0.3, C.steel, true, 0, 0, true); for (let i = 0; i < 4; i++) { const a = -0.8 + i * 0.53, c = i % 2 ? '#c4a12c' : '#d8d8d2'; for (const s of [-0.1, 0.1]) { p.cyl(a + s, 0.25, 0.28, 0.09, 0.62, c); p.ball(a + s, 0.84, 0.28, 0.09, c, 0.9); } p.box(a, 0.9, 0.28, 0.26, 0.04, 0.04, C.black); p.box(a, 0.45, 0.39, 0.32, 0.05, 0.02, C.black); for (const s of [-0.08, 0.08]) { p.box(a + s, 1.15, 0.06, 0.13, 0.5, 0.03, i % 2 ? '#1f2c3a' : '#2c2f2e'); p.box(a + s, 1.05, 0.1, 0.1, 0.14, 0.1, C.black); } }
} };
// ---- at the mine (quarry.js): the pit drawn out on a table, its section on the wall, and what the men change into ----
const VEST = ['#a85f2c', '#9c9a34', '#35465a'], HATS = ['#c2a43a', '#c9c9c2', '#a8552c'];
const hat = (p, a, y, b, c) => { p.cyl(a, y, b, 0.142, 0.012, c); p.ball(a, y - 0.03, b, 0.118, c, 0.95); };
const planTable = { w: 2.0, d: 1.2, h: 0.86, centre: true, build(p) {
  p.box(0, 0.8, 0, 1.9, 0.045, 1.1, C.woodLight, true, 0.86); for (const i of [-1, 1]) { p.box(i * 0.8, 0, 0, 0.06, 0.8, 0.07, C.woodDark); p.box(i * 0.8, 0.02, 0, 0.07, 0.05, 0.9, C.woodDark); p.box(i * 0.8, 0.74, 0, 0.07, 0.06, 1.0, C.woodDark); } p.box(0, 0.25, 0, 1.6, 0.07, 0.03, C.woodDark);
  p.box(0.05, 0.845, 0, 1.3, 0.003, 0.95, C.paper); let y = 0.848; [0.4, 0.375, 0.3, 0.275, 0.2, 0.175, 0.1].forEach((r) => { p.cyl(-0.12, y, 0, r, 0.0016, '#4a4640'); y += 0.0016; p.cyl(-0.12, y, 0, r - 0.006, 0.0016, r > 0.35 ? '#dcd2b4' : r > 0.25 ? '#d6c49c' : r > 0.15 ? '#cdb288' : '#c49f76'); y += 0.0016; }); // (the steps, as rings)
  p.box(-0.1, y, 0.13, 0.016, 0.002, 0.5, '#7a2f28'); p.box(0.49, 0.848, 0.28, 0.3, 0.002, 0.26, '#cfc9b4'); for (let i = 0; i < 4; i++) p.box(0.49, 0.85, 0.2 + i * 0.05, 0.25, 0.001, 0.008, '#4a4640'); // the belt; the words in the corner
  p.box(0.42, 0.848, -0.2, 0.3, 0.004, 0.035, C.steel); p.cyl(-0.72, 0.845, -0.3, 0.04, 0.1, C.white); p.box(-0.74, 0.845, 0.2, 0.2, 0.05, 0.28, '#3e5a78'); p.box(0.8, 0.845, 0.33, 0.13, 0.09, 0.1, '#8a6a4e'); p.box(-0.5, 0.85, 0.4, 0.09, 0.06, 0.07, '#6f7a5a'); hat(p, 0.8, 0.85, -0.25, C.white); // a rule, a mug, the log, two stones for weights, a hat
} };
const pitBoard = { w: 1.9, d: 0.1, h: 2.1, tall: true, flat: true, build(p) { // the pit cut through the middle, step by step, the beds of rock behind it
  p.box(0, 1.0, 0.03, 1.8, 1.0, 0.04, C.woodDark); p.box(0, 1.04, 0.055, 1.72, 0.92, 0.01, C.paper); ['#b98f63', '#a8734c', '#7f8a72', '#97604a'].forEach((c, k) => { const y = 1.62 - k * 0.13, half = 0.62 - k * 0.15; for (const s of [-1, 1]) { const a0 = half, a1 = 0.8; p.box(s * (a0 + a1) / 2, y, 0.062, a1 - a0, 0.13, 0.004, c); p.box(s * a0, y, 0.0665, 0.008, 0.13, 0.004, '#38332e'); p.box(s * (a0 - 0.071), y, 0.0665, 0.142, 0.008, 0.004, '#38332e'); } });
  p.box(0, 1.1, 0.062, 1.6, 0.13, 0.004, '#8a5846'); p.box(0.45, 1.86, 0.062, 0.7, 0.02, 0.004, '#38332e'); p.box(0.45, 1.81, 0.062, 0.5, 0.012, 0.004, '#38332e'); for (const [a, y] of [[-0.35, 1.45], [0.1, 1.34], [0.22, 1.3]]) p.box(a, y, 0.071, 0.03, 0.03, 0.008, C.red);
} };
const gearRail = { w: 1.7, d: 0.5, h: 2.05, tall: true, build(p) { // a bench under the hooks: overalls and vests, a shelf of hard hats, boots
  p.box(0, 0.42, 0.24, 1.65, 0.04, 0.34, C.woodLight, true, 0.46); for (const s of [-0.75, 0, 0.75]) p.box(s, 0, 0.24, 0.05, 0.42, 0.3, C.steelDark); p.box(0, 1.62, 0.02, 1.65, 0.1, 0.03, C.woodDark); p.box(0, 1.8, 0.15, 1.65, 0.025, 0.3, C.woodDark); for (const s of [-0.7, 0.7]) p.box(s, 1.68, 0.08, 0.03, 0.12, 0.12, C.steelDark);
  for (let i = 0; i < 5; i++) { const a = -0.66 + i * 0.33, r = p.rnd(); p.box(a, 1.65, 0.06, 0.02, 0.02, 0.07, C.steel); if (r < 0.42) { const c = VEST[i % 2]; p.box(a, 1.02, 0.085, 0.27, 0.6, 0.07, c); for (const y of [1.14, 1.28]) p.box(a, y, 0.1215, 0.272, 0.04, 0.004, '#b9bcb6'); } else if (r < 0.8) { p.box(a, 1.02, 0.09, 0.28, 0.6, 0.09, VEST[2]); for (const s of [-1, 1]) p.box(a + s * 0.07, 0.5, 0.085, 0.12, 0.54, 0.075, VEST[2]); }
    if (p.rnd() < 0.8) hat(p, a, 1.827, 0.16, HATS[Math.floor(p.rnd() * 3)]); if (p.rnd() < 0.75) for (const s of [-1, 1]) { const b = 0.24 + p.rnd() * 0.05; p.box(a + s * 0.055, 0, b, 0.09, 0.07, 0.27, '#2b2622'); p.box(a + s * 0.055, 0.07, b - 0.08, 0.09, 0.2, 0.11, '#3b3228'); } }
} };
const changeBench = { w: 1.9, d: 0.5, h: 0.46, centre: true, build(p) { p.box(0, 0.42, 0, 1.8, 0.04, 0.36, C.woodLight, true, 0.46); for (const s of [-0.7, 0.7]) p.box(s, 0, 0, 0.05, 0.42, 0.32, C.steelDark); hat(p, -0.5, 0.465, 0.02, HATS[0]); p.box(0.45, 0.46, 0, 0.34, 0.07, 0.28, VEST[2]); } };
const basins = { w: 1.5, d: 0.5, h: 1.0, build(p) { p.box(0, 0.62, 0.24, 1.45, 0.2, 0.42, C.steel, true, 0.84); p.box(0, 0.822, 0.26, 1.35, 0.004, 0.32, C.steelDark); for (const s of [-0.68, 0.68]) p.box(s, 0, 0.24, 0.05, 0.62, 0.36, C.steelDark); p.box(0, 0.98, 0.03, 1.4, 0.03, 0.03, C.steel); for (const a of [-0.45, 0, 0.45]) { p.box(a, 0.94, 0.08, 0.03, 0.03, 0.12, C.steel); p.box(a, 0.9, 0.13, 0.025, 0.05, 0.025, C.steel); } p.box(0.62, 0.84, 0.2, 0.08, 0.04, 0.05, '#c9b98a'); } };
// (every kind of piece and room by name, so that a model can be looked at by itself: tools/rig/view)
export const PIECES = { bed, sofa, armchair, wardrobe, dresser, kitchen, fridge, stove, washer, bookshelf, dining, coffeeTable, homeDesk, tvStand, shelfUnit, coatStand, coatHooks, bunk, cot, rifleRack, tyres, jerrycans, hayBales, sacks, trough, wheelbarrow, messTable, meeting, toolChest, generator, lockers, crateStack, workbench, footlocker, kitCrates, drums, ...clutter };
export const KITS = {
  pitoffice: { fixed: [[planTable, -3.35, 0.75, 0]], wall: [pitBoard, desk(SCR.map), filing, desk(SCR.graphs), radioDesk, filing, desk(SCR.mail, { laptop: true }), printerTable, cooler, board('map'), shelfUnit, coatStand, gunSafe, armchair], centre: [], decor: [clock, calendar, noticeBoard, acUnit, firstAid, wallShelf, poster], clutter: L('bin', 'boxes', 'boots', 'extinguisher', 'papers', 'helmet', 'boxes', 'bottles', 'backpack') },
  changing: { wall: [gearRail, gearRail, lockers, basins, gearRail, lockers, gearRail, lockers, desk(SCR.stock), rack, washer, cooler, crateStack, shelfUnit], centre: [changeBench, changeBench, changeBench], decor: [clock, noticeBoard, firstAid, poster, acUnit, calendar], clutter: L('boots', 'bucket', 'boots', 'duffel', 'bin', 'boots', 'extinguisher', 'sack', 'backpack') },
  labgear: { fixed: [[diveRack, 0, 0.02, 0], [diveRack, 0, -0.02, Math.PI]], wall: [diveRack, suitRack, lockers, diveRack, bottles, workbench, diveRack, lockers, suitRack, drums, footlocker, bottles], centre: [], decor: [clock, noticeBoard, firstAid, acUnit], clutter: L('duffel', 'boots', 'bucket', 'boxes', 'jerry', 'extinguisher') },
  labcrew: { fixed: [-5.05, -3.78, 3.78, 5.05].flatMap((x) => [[lockers, x, 0.02, 0], [lockers, x, -0.02, Math.PI]]), wall: [bunk, bunk, lockers, bunk, tvStand, bunk, lockers, bookshelf, fridge, bunk, armchair, lockers, shelfUnit], centre: [mealTable], decor: [poster, clock, picture, coatHooks, acUnit, calendar], clutter: L('boots', 'shoes', 'duffel', 'bin', 'backpack', 'papers') },
  labdepot: { fixed: [-4.85, -2.3, 2.3, 4.85].flatMap((x) => [[rack, x, 0.02, 0], [rack, x, -0.02, Math.PI]]), wall: [tallPallet, bottles, rack, crateStack, tallPallet, drums, rack, toolChest, bottles, crateStack], centre: [], decor: [clock, firstAid], clutter: L('boxes', 'extinguisher', 'bucket', 'boxes') },
  labstore: { wall: [rack, bottles, tallPallet, rack, crateStack, rack, bottles, tallPallet, drums, rack, crateStack, toolChest], centre: [], decor: [clock, firstAid], clutter: L('boxes', 'extinguisher', 'bucket', 'boxes') },
  labcontrol: { fixed: [[videoWall, -4.4, 'back', 0], [consoleRow([SCR.graphs, SCR.cctv, SCR.terminal, SCR.radar]), -6.7, -1.7, 0], [consoleRow([SCR.cctv, SCR.graphs, SCR.mail, SCR.sat]), -2.1, -1.7, 0], [plotTable, 3.2, -0.4, 0]], wall: [serverRack, serverRack, serverRack, serverRack, desk(SCR.graphs), filing], centre: [], decor: [clock, acUnit, noticeBoard], clutter: L('bin', 'papers', 'extinguisher') },
  laboffice: { fixed: [-5.2, 5.2].flatMap((x) => [[deskScreen, x, 0, 0], [desk(SCR.graphs), x - 0.78, 0.05, 0], [desk(SCR.mail), x + 0.78, 0.05, 0], [desk(SCR.stock), x - 0.78, -0.05, Math.PI], [desk(SCR.terminal), x + 0.78, -0.05, Math.PI]]), wall: [desk(SCR.graphs), desk(SCR.mail), board('white'), filing, desk(SCR.desktop), bookshelf, filing, printerTable, desk(SCR.stock), cooler, bookshelf, coatStand, serverRack], centre: [meeting], decor: [clock, noticeBoard, calendar, acUnit, picture], clutter: L('bin', 'papers', 'boxes', 'papers') },
  labbench: { fixed: [-4.7, 0, 4.7].map((x) => [labTable, x, 0, 0]), wall: [fumeHood, fumeHood, incubator, bottles, fumeHood, incubator, desk(SCR.graphs), board('white'), incubator, fumeHood, shelfUnit, serverRack], centre: [], decor: [clock, firstAid, acUnit, noticeBoard], clutter: L('bin', 'extinguisher', 'papers', 'bucket') },
  labplant: { fixed: [-1.05, 1.05].flatMap((x) => [[workbench, x, 0.02, 0], [workbench, x, -0.02, Math.PI]]), wall: [workbench, toolChest, drums, serverRack, bottles, rack, generator, toolChest, workbench, drums, serverRack], centre: [], decor: [clock, noticeBoard, firstAid], clutter: L('bucket', 'jerry', 'extinguisher', 'boxes') },
  depot: { fixed: DEPOT_ROWS, wall: [rack, rack, rack, desk(SCR.stock), rack, rack, crateStack, tallPallet, tallPallet, drums, rack, rack, crateStack, tallPallet, pallet, rack, crateStack, filing, ammoStack, pallet, drums, tallPallet, jerrycans, shelfUnit, crateStack, rack, rack, tallPallet],
    centre: [pallet, crateStack], decor: [noticeBoard, clock, firstAid, poster, acUnit, calendar], clutter: L('boxes', 'jerry', 'extinguisher', 'ammoCan', 'boxes', 'bin', 'sack', 'boxes', 'ammoCan', 'boxes', 'extinguisher') },
  toc: { fixed: [[videoWall, 0, 'back', 0], [consoleRow([SCR.terminal, SCR.radar, SCR.cctv, SCR.map]), -3.0, -3.7, 0], [consoleRow([SCR.sat, SCR.mail, SCR.graphs, SCR.terminal, SCR.radar]), 3.0, -3.7, 0], [consoleRow([SCR.cctv, SCR.desktop, SCR.sat]), -5.6, -0.9, 0], [consoleRow([SCR.radar, SCR.terminal, SCR.folder, SCR.map]), 5.6, -0.9, 0], [plotTable, 0, 0.9, 0]],
    wall: [serverRack, serverRack, serverRack, serverRack, serverRack, serverRack, radioDesk, radioDesk, board('white'), filing, cooler, printerTable, gunSafe, coatStand, filing], centre: [], decor: [clock, clock, flag, noticeBoard, acUnit, firstAid, clock], clutter: L('bin', 'boxes', 'extinguisher', 'papers', 'bin', 'backpack') },
  // under Hollow Point (bunker.js): a second operations room, all listening posts; the arms; the engines; and what gathers along its tunnels
  signals: { fixed: [[consoleRow([SCR.graphs, SCR.sat, SCR.terminal, SCR.radar]), -5.6, -3.4, 0], [consoleRow([SCR.map, SCR.radar, SCR.cctv]), 0, -3.4, 0], [consoleRow([SCR.terminal, SCR.graphs, SCR.folder, SCR.sat]), 5.6, -3.4, 0], [plotTable, 0, 0.6, 0]],
    wall: [serverRack, serverRack, serverRack, serverRack, serverRack, serverRack, serverRack, radioDesk, radioDesk, board('map'), radioDesk, desk(SCR.cctv), filing, cooler, gunSafe, serverRack, coatStand], centre: [], decor: [clock, clock, flag, noticeBoard, acUnit, clock, firstAid], clutter: L('bin', 'papers', 'extinguisher', 'boxes', 'backpack') },
  command: { fixed: [[meeting, 1.6, 2.6, 0]], wall: [desk(SCR.map), radioDesk, board('map'), gunSafe, bunkSlept, desk(SCR.cctv), filing, armchair, cooler, coatStand, filing, shelfUnit, armchair], centre: [], decor: [flag, clock, picture, noticeBoard, poster, wallShelf, picture, firstAid], clutter: L('bin', 'bottles', 'papers', 'boots', 'backpack') },
  armoury: { fixed: [-1, 1].flatMap((s) => [...[-4.6, -3.3, -2.0, -0.7].map((z) => [rifleRack, s * 2.5, z, -s * Math.PI / 2]), [ammoStack, s * 2.2, 1.0, -s * Math.PI / 2]]), wall: [rifleRack, rifleRack, gunSafe, rifleRack, ammoStack, rifleRack, workbench, ammoStack, gunSafe, crateStack, rifleRack, ammoStack, lockers, kitCrates, ammoStack], centre: [], decor: [noticeBoard, clock, firstAid, poster, wallShelf], clutter: L('ammoCan', 'ammoCan', 'boxes', 'ammoCan', 'helmet', 'duffel', 'extinguisher') },
  plant: { fixed: [...[2.0, 3.0, 4.0].map((z) => [serverRack, 3.0, z, -Math.PI / 2]), [generator, 3.0, -3.6, -Math.PI / 2]], wall: [generator, serverRack, serverRack, serverRack, serverRack, toolChest, workbench, drums, jerrycans, generator, shelfUnit], centre: [], decor: [clock, noticeBoard, firstAid, poster], clutter: L('extinguisher', 'jerry', 'bucket', 'boxes', 'jerry') },
  stores: { wall: [rack, crateStack, tallPallet, ammoStack, rack, tallPallet, crateStack, toolChest, workbench, drums, tallPallet, pallet, rack], centre: [], decor: [noticeBoard, clock, firstAid, poster, calendar], clutter: L('boxes', 'extinguisher', 'ammoCan', 'boxes', 'jerry', 'ammoCan', 'bin') },
  bay: { wall: [crateStack, tallPallet, drums, pallet, crateStack, lockers, tyres, jerrycans], centre: [], decor: [noticeBoard, clock, firstAid], clutter: L('jerry', 'boxes', 'extinguisher', 'ammoCan', 'bin') },
  vault: { fixed: [-1, 1].flatMap((s) => [-4.7, -2.1, 0.5].map((z) => [rack, s * 3.05, z, -s * Math.PI / 2])), wall: [rack, desk(SCR.stock), crateStack, tallPallet, rack, drums, tallPallet, filing, rack, crateStack, pallet, jerrycans, ammoStack, shelfUnit, tallPallet], centre: [], decor: [noticeBoard, clock, firstAid, calendar], clutter: L('boxes', 'extinguisher', 'boxes', 'jerry', 'bin', 'sack') },
  canteen: { wall: [kitchen, stove, fridge, kitchen, cooler, shelfUnit, fridge, sacks, shelfUnit, drums, tvStand], fixed: [-1, 1].flatMap((s) => [-2.2, 0.8, 3.8].map((z) => [messTable, s * 2.4, z, 0])), centre: [], decor: [noticeBoard, clock, calendar, poster, firstAid], clutter: L('bin', 'boxes', 'sack', 'bucket', 'extinguisher') },
  berths: { fixed: [-1, 1].flatMap((s) => [-5.6, -2.9, -0.2, 2.5].map((z) => [bunk, s * 2.1, z, 0])), wall: [lockers, bunk, lockers, bunk, rifleRack, tvStand, bunk, lockers, bunk, fridge, armchair, shelfUnit, lockers, gunSafe], centre: [], decor: [clock, noticeBoard, poster, firstAid, calendar, poster], clutter: L('boots', 'duffel', 'boots', 'helmet', 'backpack', 'duffel', 'bin') },
  sickbay: { fixed: [-1, 1].flatMap((s) => [0.4, 2.4, 4.4].map((z) => [stretcher, s * 2.9, z, 0])), wall: [medTable, kitCrates, stretcher, medTable, footlocker, shelfUnit, cooler, lockers, desk(SCR.folder), kitCrates], centre: [], decor: [clock, firstAid, firstAid, noticeBoard], clutter: L('bin', 'boxes', 'bucket', 'backpack', 'extinguisher') },
  tunnel: { wall: [], centre: [], decor: [], clutter: L('extinguisher', 'ammoCan', 'boxes', 'jerry') },
  passage: { wall: [], centre: [], clutter: [] },
  // aboard the ship (warship.js): three rooms to a deck, 21 m from side to side. Forward 10.6 m deep, the middle one 12.3 by 6.4, aft 12.8. What stands
  // where is laid out by hand: the way through down the middle stays open, and there is something to get behind on either side of it (dim: her own lamps)
  shmess: { dim: true, fixed: [...[-3.9, -1.0, 1.9].map((z) => [benchTable, -6.9, z, 0]), [benchTable, 7.3, -4.4, 0], [servery, 7.7, 1.3, -Math.PI / 2], [kitchen, 10.5, -1.2, -Math.PI / 2], [stove, 10.5, 0.4, -Math.PI / 2], [stove, 10.5, 1.1, -Math.PI / 2], [kitchen, 10.5, 2.7, -Math.PI / 2], [fridge, 10.5, 4.35, -Math.PI / 2], [fridge, 10.5, 5.1, -Math.PI / 2], [sofa, -5.2, 6.1, Math.PI], [tvStand, -10.5, 5.0, Math.PI / 2]], wall: [cooler, sacks, shelfUnit, cooler], centre: [], decor: [flag, noticeBoard, clock, poster, calendar, picture, poster], clutter: L('bin', 'sack', 'boxes', 'bin', 'extinguisher') },
  shdamage: { dim: true, fixed: [[plotTable, 0.75, 0, Math.PI / 2], [consoleRow([SCR.graphs, SCR.cctv, SCR.terminal]), -6.05, 0, Math.PI / 2]], wall: [toolChest, bottles, shelfUnit, lockersOpen, lockers], centre: [], decor: [firstAid, noticeBoard, clock], clutter: L('extinguisher', 'extinguisher', 'helmet', 'bucket', 'boots', 'helmet') },
  shmag: { dim: true, fixed: [[canisters, -6.9, -3.0, 0], [canisters, -6.9, 0.2, 0], ...[-4.6, -1.9].map((z) => [shellRack, 4.0, z, -Math.PI / 2]), ...[-4.6, -1.9].map((z) => [shellRack, 4.02, z, Math.PI / 2]), ...[-3.6, -0.9, 1.8].map((z) => [shellRack, 10.5, z, -Math.PI / 2]), [tallPallet, -4.4, 2.2, 0], [tallPallet, 5.2, 2.0, 0], [tallPallet, 6.7, 2.1, 0]], wall: [ammoStack, ammoStack, kitCrates, ammoStack], centre: [], decor: [noticeBoard, clock, firstAid], clutter: L('ammoCan', 'extinguisher', 'ammoCan', 'ammoCan', 'extinguisher') },
  sharms: { dim: true, fixed: [...[-8.6, -6.1, -3.6].flatMap((x) => [[armsRack, x, -1.2, 0], [armsRack, x, -1.22, Math.PI]]), [workbench, -10.5, 2.6, Math.PI / 2], [workbench, -10.5, 0.2, Math.PI / 2], [gunSafe, -10.5, 4.4, Math.PI / 2], [gunSafe, -10.5, 5.2, Math.PI / 2], ...[-4.9, -3.6, -2.3].map((z) => [lockers, 10.5, z, -Math.PI / 2]), ...[-3.9, -2.0].map((z) => [changeBench, 8.2, z, Math.PI / 2]), [board('map'), 10.5, 3.2, -Math.PI / 2], [board('white'), 10.5, 1.4, -Math.PI / 2], ...[8.0, 6.7, 5.4].map((x) => [seatRow, x, 2.4, -Math.PI / 2])], wall: [ammoStack, kitCrates, ammoStack, lockersOpen, crateStack, ammoStack, suitRack], centre: [], decor: [flag, noticeBoard, clock, firstAid, poster], clutter: L('ammoCan', 'helmet', 'duffel', 'backpack', 'ammoCan', 'extinguisher', 'boots', 'backpack') },
  shsick: { dim: true, fixed: [], wall: [medTable, basins, medTable, lockers, desk(SCR.folder), fridge], centre: [], decor: [firstAid, clock, noticeBoard], clutter: L('bin', 'bucket', 'extinguisher') },
  shberth: { dim: true, fixed: [...[-1, 1].flatMap((s) => [-4.2, -2.05, 0.1].map((z) => [berths, s * 10.5, z, -s * Math.PI / 2])), ...[-1, 1].flatMap((s) => [-4.2, -2.05].flatMap((z) => [[berths, s * 5.65, z, Math.PI / 2], [berths, s * 5.65, z, -Math.PI / 2]])), [mealTable, 6.2, 2.4, 0], [tvStand, 10.5, 3.2, -Math.PI / 2], [lockers, -5.0, 'back', 0], [lockers, 3.0, 'back', 0]], wall: [lockers, lockersOpen, lockers, lockers], centre: [], decor: [poster, clock, noticeBoard, picture, coatHooks, calendar, poster], clutter: L('boots', 'duffel', 'boots', 'backpack', 'duffel', 'bin', 'shoes', 'boots') },
  // (this one is turned about: its back is the after bulkhead, where the wall of screens is)
  shcic: { dim: true, fixed: [[videoWall, 0, 'back', 0], ...[-1, 1].flatMap((s) => [[consoleRow(s < 0 ? [SCR.radar, SCR.map, SCR.cctv] : [SCR.sat, SCR.radar, SCR.terminal]), s * 3.4, -3.6, 0], [consoleRow(s < 0 ? [SCR.graphs, SCR.radar, SCR.map] : [SCR.radar, SCR.cctv, SCR.graphs]), s * 3.4, -0.7, 0]]), ...[-3.6, -2.9, -2.2, -1.5].flatMap((z) => [-1, 1].map((s) => [serverRack, s * 10.5, z, -s * Math.PI / 2])), [plotTable, -5.2, 3.6, 0]], wall: [radioDesk, desk(SCR.radar), radioDesk, filing, filing], centre: [], decor: [clock, clock, acUnit, noticeBoard], clutter: L('bin', 'papers', 'extinguisher', 'bin', 'backpack') },
  shbrief: { dim: true, fixed: [[meeting, 0.7, 0, Math.PI / 2], [desk(SCR.map), -6.05, 1.2, Math.PI / 2], [gunSafe, -6.05, -0.4, Math.PI / 2]], wall: [board('map'), bookshelf, board('white'), armchair, filing, coatStand], centre: [], decor: [flag, clock, picture, calendar], clutter: L('papers', 'bin', 'bottles', 'extinguisher') },
  shcomms: { dim: true, fixed: [...[-7.3, -6.62, -5.94, -5.26].flatMap((x) => [[serverRack, x, -1.3, 0], [serverRack, x, -1.32, Math.PI]]), ...[-3.6, -1.7, 0.2].map((z) => [radioDesk, -10.5, z, Math.PI / 2]), [consoleRow([SCR.sat, SCR.terminal, SCR.radar]), 5.9, -1.5, 0], [consoleRow([SCR.graphs, SCR.sat, SCR.mail]), 5.9, 1.7, 0], ...[-3.4, -2.7, -2.0, -1.3].map((z) => [serverRack, 10.5, z, -Math.PI / 2])], wall: [radioDesk, serverRack, gunSafe, filing, shelfUnit, serverRack, coatStand, serverRack], centre: [], decor: [clock, clock, acUnit, noticeBoard], clutter: L('bin', 'papers', 'extinguisher', 'boxes') },
  tent: { wall: [cot, cot, fieldTable, cot, cot, footlocker, kitCrates, footlocker, footlocker], centre: [], clutter: L('boots', 'duffel', 'boots', 'helmet', 'backpack', 'ammoCan', 'boots') },
  // the friendly posts' (outpost.js): the operations room round its map table, bunks and lockers under canvas, the mess hall
  cpops: { fixed: [[plotTable, 0, -0.5, 0]], wall: [radioDesk, desk(SCR.map), radioDesk, desk(SCR.sat), board('map'), desk(SCR.radar, { laptop: true }), board('white'), rifleRack, filing, cooler, serverRack], centre: [], decor: [clock, clock, noticeBoard, firstAid, calendar], clutter: L('bin', 'papers', 'backpack', 'ammoCan', 'extinguisher', 'boxes') },
  cptent: { fixed: [-1, 1].flatMap((s) => [[bunk, s * 2.2, -4.5, 0], [lockers, s * 2.72, -1.6, -s * Math.PI / 2], [s > 0 ? bunkSlept : bunk, s * 2.2, -0.85, 0], [lockers, s * 2.72, 1.98, -s * Math.PI / 2], [bunk, s * 2.2, 2.7, 0]]), wall: [], centre: [], clutter: L('boots', 'duffel', 'boots', 'helmet', 'backpack', 'boots', 'duffel') },
  cpstore: { fixed: [-1, 1].flatMap((s) => [[bunk, s * 2.2, -4.5, 0], [lockersOpen, s * 2.72, -1.6, -s * Math.PI / 2], [bunk, s * 2.2, -0.85, 0], [lockersOpen, s * 2.72, 1.98, -s * Math.PI / 2], [bunk, s * 2.2, 2.7, 0]]), wall: [], centre: [], clutter: L('duffel', 'boots', 'helmet', 'boots') },
  cpaid: { fixed: [[stretcher, 2.1, 0.6, -Math.PI / 2], [medTable, 2.2, -1.4, -Math.PI / 2]], wall: [stretcher, stretcher, kitCrates, footlocker], centre: [], clutter: L('bin', 'boxes', 'backpack') },
  // the air base's own: a dormitory with its bunks in a row, a mess hall that seats the garrison
  abbunks: { fixed: [-5.9, -4.1, -2.3, 2.3, 4.1, 5.9].map((x) => [bunk, x, -3.42, 0]), wall: [lockers, lockers, rifleRack, lockers, tvStand, lockers, lockers, shelfUnit], centre: [], decor: [clock, noticeBoard, poster, firstAid, calendar], clutter: L('boots', 'duffel', 'boots', 'helmet', 'backpack', 'duffel', 'bin') },
  abmess: { wall: [kitchen, stove, fridge, kitchen, cooler, shelfUnit, fridge, sacks, shelfUnit, drums], fixed: [-4.3, 0, 4.3].flatMap((x) => [[messTable, x, 1.7, 0], [messTable, x, -1.1, 0]]), centre: [], decor: [noticeBoard, clock, calendar, poster, firstAid], clutter: L('bin', 'boxes', 'sack', 'bucket', 'extinguisher') },
  cpmess: { wall: [kitchen, stove, fridge, cooler, shelfUnit, fridge, sacks, shelfUnit], fixed: [[messTable, 4.0, 1.4, 0], [messTable, -3.4, 1.4, 0], [mealTable, 0.6, -1.1, Math.PI / 2]], centre: [], decor: [noticeBoard, clock, calendar, poster, firstAid], clutter: L('bin', 'boxes', 'sack', 'bucket', 'extinguisher') },
  aid: { wall: [stretcher, stretcher, medTable, stretcher, kitCrates, footlocker], centre: [], clutter: L('bin', 'boxes', 'bucket', 'backpack') },
  office: { wall: [desk(SCR.desktop), desk(SCR.map), serverRack, radioDesk, desk(SCR.cctv), filing, filing, board('map'), board('white'), desk(SCR.mail, { laptop: true }), cooler, printerTable, shelfUnit, coatStand, filing, gunSafe, armchair, shelfUnit],
    centre: [meeting], decor: [clock, flag, noticeBoard, calendar, poster, acUnit, firstAid, picture, wallShelf, poster, calendar, picture], clutter: L('bin', 'boxes', 'extinguisher', 'papers', 'bin', 'boxes', 'bottles', 'backpack') },
  barracks: { wall: [bunk, bunk, bunk, bunk, lockers, bunk, lockers, tvStand, bunk, rifleRack, lockers, bunk, gunSafe, fridge, armchair, ammoStack, shelfUnit, lockers],
    centre: [messTable], decor: [noticeBoard, clock, flag, poster, coatHooks, firstAid, acUnit, calendar, coatHooks, wallShelf, poster, picture], clutter: L('duffel', 'boots', 'boots', 'duffel', 'helmet', 'bin', 'ammoCan', 'backpack', 'boots', 'bottles', 'duffel', 'extinguisher') },
  storage: { wall: [rack, rack, rack, desk(SCR.stock), rack, crateStack, pallet, drums, crateStack, pallet, rack, filing, crateStack, ammoStack, jerrycans, shelfUnit, ammoStack, generator, shelfUnit],
    centre: [pallet, crateStack], decor: [noticeBoard, clock, firstAid, poster, acUnit, calendar], clutter: L('boxes', 'jerry', 'extinguisher', 'ammoCan', 'boxes', 'bin', 'sack', 'boxes', 'ammoCan') },
  hangar: { wall: [workbench, toolChest, desk(SCR.graphs), workbench, tyres, rack, drums, toolChest, workbench, crateStack, tyres, generator, jerrycans, shelfUnit, ammoStack, jerrycans],
    centre: [], decor: [poster, clock, noticeBoard, firstAid, wallShelf, poster, flag], clutter: L('jerry', 'bucket', 'boxes', 'extinguisher', 'jerry', 'bin', 'boxes', 'ammoCan') },
  mess: { wall: [kitchen, fridge, stove, kitchen, cooler, shelfUnit, fridge, tvStand, shelfUnit, stove, cooler, drums, sacks, shelfUnit],
    centre: [messTable, messTable, messTable], decor: [noticeBoard, clock, poster, calendar, acUnit, firstAid, flag, wallShelf, poster], clutter: L('bin', 'boxes', 'sack', 'bin', 'extinguisher', 'bucket', 'boxes') },
  home: { wall: [kitchen, bed, fridge, sofa, wardrobe, bookshelf, homeDesk, tvStand, stove, dresser, armchair, washer, shelfUnit, armchair],
    centre: [dining, coffeeTable], decor: [picture, clock, picture, wallShelf, calendar, coatHooks, picture, wallShelf, picture], clutter: L('shoes', 'boxes', 'bin', 'bottles', 'backpack', 'bucket', 'papers', 'shoes') },
  workshop: { wall: [workbench, toolChest, workbench, tyres, rack, drums, desk(SCR.lock), crateStack, toolChest, generator, jerrycans, shelfUnit, wheelbarrow],
    centre: [pallet], decor: [poster, wallShelf, clock, noticeBoard, calendar], clutter: L('jerry', 'bucket', 'boxes', 'bin', 'extinguisher', 'sack', 'boxes') },
  barn: { wall: [hayBales, hayBales, workbench, sacks, crateStack, hayBales, drums, sacks, trough, wheelbarrow, jerrycans, generator, hayBales, trough, toolChest, sacks, hayBales, pallet, crateStack, tyres],
    centre: [hayBales, pallet], decor: [wallShelf, coatHooks, calendar, wallShelf, poster, coatHooks], clutter: L('bucket', 'sack', 'sack', 'boxes', 'jerry', 'bucket', 'sack', 'boots', 'bin', 'bucket') },
};

// ---------------- placing it ----------------
export class Interiors {
  constructor(world) { this.W = world; this.jobs = []; this.keep = []; this.rooms = []; }
  // World.house hands each building over; it is furnished once the place around it is built.
  add(f, w, d, H, door, front, use) { this.jobs.push({ f, w, d, H, door, front, use }); }
  // somewhere that must stay clear: x, z, radius (y: the floor it is on, where there are several)
  clear(x, z, r, y) { this.keep.push({ x, z, r, y }); }

  furnishAll() {
    const W = this.W;
    for (const s of W.lootSpots) this.clear(s.x, s.z, 1.5);
    for (const c of W.chestSpots) this.clear(c.pos.x, c.pos.z, 1.0);
    for (const p of W.pois) if (p.base) {
      const b = p.base;
      for (const t of b.tasks) if (t.pos) this.clear(t.pos.x, t.pos.z, 1.3);
      if (b.boss) this.clear(b.boss.x, b.boss.z, 1.3);
      for (const q of b.posts) this.clear(q.x, q.z, 1.0);
    }
    for (const j of this.jobs) this.furnish(j);
    this.jobs = [];
  }

  furnish({ f, w, d, H, door, front, use }) {
    const W = this.W, kit = KITS[use] || KITS.home;
    this.rooms.push({ x: f.x, y: f.y, z: f.z, rot: f.rot, w, d, H, use }); // (where each furnished room is)
    const [ox, oz] = W.old(f.x, f.z); let seed = (Math.abs(Math.round(ox * 73 + oz * 151)) + (/^(lab|sh[a-z])/.test(use) ? Math.round(Math.abs(f.y) * 977) : 0)) % 2147483646 + 1; // (in the station the same rooms stand over one another: no two alike)
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const iw = w / 2 - T - 0.03, id = d / 2 - T - 0.03; // inner half sizes, with a hair of gap
    const floor = f.y + FY, placed = [], screens = [];
    // rectangles of the room, in its own frame, that stay free: the way in from the door
    const doorway = { x0: -door / 2 - 0.55, x1: door / 2 + 0.55, z0: Math.min(0, id - 2.2), z1: d / 2 + 1 };
    // the windows: tall pieces keep out from under them
    const wins = [{ axis: 'z', at: -id, c: 0 }, { axis: 'x', at: -iw, c: 0 }, { axis: 'x', at: iw, c: 0 }, ...front.flatMap((c) => [{ axis: 'z', at: id, c }, { axis: 'z', at: id, c: -c }])];
    const walls = [ // origin on the wall face, the way into the room (phi), the usable run along it
      { phi: 0, ox: 0, oz: -id, len: iw * 2 }, { phi: Math.PI / 2, ox: -iw, oz: 0, len: id * 2 },
      { phi: -Math.PI / 2, ox: iw, oz: 0, len: id * 2 }, { phi: Math.PI, ox: 0, oz: id, len: iw * 2 },
    ];
    if (rnd() < 0.5) [walls[1], walls[2]] = [walls[2], walls[1]];
    const frame = (ox, oz, phi) => { const c = Math.round(Math.cos(phi)), s = Math.round(Math.sin(phi)); return { ox, oz, ux: c, uz: -s, nx: s, nz: c, phi }; };
    const toRoom = (F, a, b) => [F.ox + F.ux * a + F.nx * b, F.oz + F.uz * a + F.nz * b];
    const rectOf = (F, a0, a1, b0, b1) => { const [x0, z0] = toRoom(F, a0, b0), [x1, z1] = toRoom(F, a1, b1); return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }; };
    const hit = (A, B) => A.x0 < B.x1 && A.x1 > B.x0 && A.z0 < B.z1 && A.z1 > B.z0;
    const worldBox = (R) => { // room frame -> world AABB
      const pts = [W.wpos(f, R.x0, 0, R.z0), W.wpos(f, R.x1, 0, R.z1)];
      return { minX: Math.min(pts[0].x, pts[1].x), maxX: Math.max(pts[0].x, pts[1].x), minZ: Math.min(pts[0].z, pts[1].z), maxZ: Math.max(pts[0].z, pts[1].z) };
    };
    const fits = (R, h, tall) => {
      if (R.x0 < -iw - 0.01 || R.x1 > iw + 0.01 || R.z0 < -id - 0.01 || R.z1 > id + 0.01) return false;
      if (hit(R, doorway)) return false;
      if (tall) for (const wn of wins) {
        const band = wn.axis === 'z' ? { x0: wn.c - 0.85, x1: wn.c + 0.85, z0: wn.at - 0.7, z1: wn.at + 0.7 } : { x0: wn.at - 0.7, x1: wn.at + 0.7, z0: wn.c - 0.85, z1: wn.c + 0.85 };
        if (hit(R, band)) return false;
      }
      for (const q of placed) if (hit(R, q)) return false;
      const B = worldBox(R);
      for (const k of this.keep) if ((k.y === undefined || Math.abs(k.y - floor) < 2.5) && k.x + k.r > B.minX && k.x - k.r < B.maxX && k.z + k.r > B.minZ && k.z - k.r < B.maxZ) return false;
      for (const c of W.physics.query(B.minX, B.minZ, B.maxX, B.maxZ)) {
        if (!c.alive || c.earth || c.maxY <= floor + 0.05 || c.minY >= floor + Math.max(h, 1.0)) continue;
        if (c.minX < B.maxX - 0.02 && c.maxX > B.minX + 0.02 && c.minZ < B.maxZ - 0.02 && c.maxZ > B.minZ + 0.02) return false;
      }
      return true;
    };
    // what throws a shadow on the floor (rooms.js)
    const occlude = (x, z, hw, hd, y0, y1) => { const R = worldBox({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd }); (W.occ || (W.occ = [])).push({ ...R, y0: f.y + FY + y0, y1: f.y + FY + y1 }); };
    const put = (item, F, yoff = 0) => {
      const p = {
        rnd,
        // a round thing (sy squashes it): a helmet
        ball: (a, y, b, r, color, sy = 1) => { const [x, z] = toRoom(F, a, b); W.fmesh(f, new THREE.SphereGeometry(r, r > 0.06 && sy < 0.3 ? 22 : r > 0.1 ? 12 : 8, r > 0.1 ? 7 : 5).scale(1, sy, 1), x, FY + y + yoff + r * sy * 0.5, z, mat(color), 0, F.phi, 0); },
        // rounded things (softgoods.js). soft: a box with its edges off; form: any shape standing on y; solid: what is bumped into, by itself (colH: from the floor up to that)
        soft: (a, y, b, wa, h, wb, color, r = 0.03, rx = 0, rz = 0) => { y += yoff; const [x, z] = toRoom(F, a, b), ax = F.ux !== 0; if (Math.max(wa, wb) > 0.12 && y < H - 0.7) occlude(x, z, (ax ? wa : wb) / 2, (ax ? wb : wa) / 2, y, y + h); W.fmesh(f, W.isle ? null : Q.soft(wa, h, wb, r), x, FY + y, z, mat(color), rx, F.phi, rz); },
        form: (make, a, y, b, color, ry = 0, rx = 0, rz = 0) => { const [x, z] = toRoom(F, a, b); if (W.isle) { W.fmesh(f, null, x, 0, z, mat(color)); return; } for (const g of [make()].flat()) W.fmesh(f, g, x, FY + y + yoff, z, mat(color), rx, F.phi + ry, rz); },
        solid: (a, y, b, wa, h, wb, color, colH = 0) => { const [x, z] = toRoom(F, a, b), ax = F.ux !== 0; W.fsolid(f, x, FY + (colH ? 0 : y + yoff), z, ax ? wa : wb, colH || h, ax ? wb : wa, mat(color)); },
        glow: (a, y, b, wa, h, wb) => { const [x, z] = toRoom(F, a, b), alongX = F.ux !== 0; W.fbox(f, x, FY + y + yoff, z, alongX ? wa : wb, h, alongX ? wb : wa, GLOW, false); },
        shade: (a, y, b, r0, r1, h, color, inside = false) => { const [x, z] = toRoom(F, a, b), g = new THREE.CylinderGeometry(r0, r1, h, r0 < 0.095 ? 22 : 10, 1, true).translate(0, h / 2, 0); if (inside) { const n = g.attributes.normal, i = g.index; for (let k = 0; k < n.array.length; k++) n.array[k] *= -1; for (let k = 0; k < i.count; k += 3) { const t = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, t); } } W.fmesh(f, g, x, FY + y + yoff, z, mat(color), 0, 0, 0); },
        box: (a, y, b, wa, h, wb, color, collide = false, colH = 0, tiltX = 0, hidden = false) => {
          y += yoff;
          const [x, z] = toRoom(F, a, b), alongX = F.ux !== 0;
          if (!hidden && Math.max(wa, wb) > 0.12 && y < H - 0.7) occlude(x, z, (alongX ? wa : wb) / 2, (alongX ? wb : wa) / 2, y, y + h);
          if (tiltX || hidden) { // leaning panels go in as meshes; a hidden box is only there to be bumped into
            if (!hidden) W.fmesh(f, boxGeo(wa, h, wb).translate(0, h / 2, 0), x, FY + y, z, mat(color), tiltX, F.phi, 0);
            if (collide) { const R = worldBox({ x0: x - (alongX ? wa : wb) / 2, x1: x + (alongX ? wa : wb) / 2, z0: z - (alongX ? wb : wa) / 2, z1: z + (alongX ? wb : wa) / 2 }); W.physics.add({ type: 'box', kind: 'static', minX: R.minX, maxX: R.maxX, minZ: R.minZ, maxZ: R.maxZ, minY: floor + y, maxY: floor + y + (colH || h) }); }
            return;
          }
          if (collide && colH) { // a table: drawn as is, bumped into as a block up to its top
            W.fbox(f, x, FY + y, z, alongX ? wa : wb, h, alongX ? wb : wa, mat(color), false);
            const R = worldBox({ x0: x - (alongX ? wa : wb) / 2, x1: x + (alongX ? wa : wb) / 2, z0: z - (alongX ? wb : wa) / 2, z1: z + (alongX ? wb : wa) / 2 });
            W.physics.add({ type: 'box', kind: 'static', minX: R.minX, maxX: R.maxX, minZ: R.minZ, maxZ: R.maxZ, minY: floor, maxY: floor + colH });
          } else W.fbox(f, x, FY + y, z, alongX ? wa : wb, h, alongX ? wb : wa, mat(color), collide);
        },
        cyl: (a, y, b, r, h, color, rx = 0) => {
          y += yoff;
          const [x, z] = toRoom(F, a, b); if (r > 0.1 && y < H - 0.9) occlude(x, z, r * 0.88, r * 0.88, y, y + (rx ? r : h));
          W.fmesh(f, new THREE.CylinderGeometry(r, r, h, r < 0.03 ? 7 : r < 0.09 ? 12 : 16).translate(0, rx ? 0 : h / 2, 0), x, FY + y, z, mat(color), rx, F.phi, 0);
        },
        screen: (a, y, b, sw, sh, tile, tilt = 0, back = false) => {
          y += yoff;
          const [x, z] = toRoom(F, a, b), g = new THREE.PlaneGeometry(sw, sh), [u0, v0, u1, v1] = tileUV(tile), uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, F.phi + (back ? Math.PI : 0) + f.rot * Math.PI / 2, 0, 'YXZ'));
          g.applyMatrix4(new THREE.Matrix4().compose(W.wpos(f, x, FY + y, z), q, new THREE.Vector3(1, 1, 1)));
          g.userData.thing = W._thing; screens.push(g);
        },
      };
      W.tag(() => item.build(p));
    };
    // pieces with a place of their own (x, z in the room's frame, and the way they face)
    for (const [item, x, z, phi] of kit.fixed || []) { const F = frame(x, z === 'back' ? -id : z, phi), R = rectOf(F, -item.w / 2, item.w / 2, item.centre ? -item.d / 2 : 0, item.centre ? item.d / 2 : item.d); put(item, F); R.h = item.h; R.top = item.top; placed.push(R); }
    // along the walls, each piece at the first spot it fits
    let tries = 0;
    for (const item of kit.wall) {
      if (++tries > 40) break;
      let done = false;
      for (const wl of walls) {
        if (done) break;
        const F = frame(wl.ox, wl.oz, wl.phi), half = wl.len / 2 - item.w / 2;
        if (half < 0) continue;
        const start = rnd() < 0.5 ? -1 : 1;
        for (let a = -half; a <= half + 1e-6; a += 0.25) {
          const at = start * a;
          const R = rectOf(F, at - item.w / 2, at + item.w / 2, 0, item.d);
          if (!fits(R, item.h, item.tall)) continue;
          put(item, frame(...toRoom(F, at, 0), wl.phi)); R.h = item.h; R.top = item.top; placed.push(R); done = true; break;
        }
      }
    }
    // out in the room: only with a walkway all round
    for (const item of kit.centre) {
      for (const [cx, cz] of [[0, -id * 0.25], [-iw * 0.35, -id * 0.2], [iw * 0.35, -id * 0.2], [0, 0], [-iw * 0.4, id * 0.15], [iw * 0.4, id * 0.15]]) {
        const R = { x0: cx - item.w / 2, x1: cx + item.w / 2, z0: cz - item.d / 2, z1: cz + item.d / 2 };
        const pad = { x0: R.x0 - 0.75, x1: R.x1 + 0.75, z0: R.z0 - 0.75, z1: R.z1 + 0.75 };
        if (pad.x0 < -iw || pad.x1 > iw || pad.z0 < -id || pad.z1 > id || placed.some((q) => hit(pad, q)) || !fits(R, item.h, false)) continue;
        const F = frame(cx, cz, 0); put(item, F); R.h = item.h; R.top = item.top; placed.push(R); break;
      }
    }
    // each wall in a random order, and along it from a random end: so small things spread round the room
    const along = (item, step, test) => {
      const order = walls.map((wl) => [rnd(), wl]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
      for (const wl of order) {
        const F = frame(wl.ox, wl.oz, wl.phi), half = wl.len / 2 - item.w / 2;
        if (half < 0) continue;
        const n = Math.floor(half * 2 / step), k0 = Math.floor(rnd() * (n + 1));
        for (let k = 0; k <= n; k++) {
          const at = -half + ((k + k0) % (n + 1)) * step, R = test(F, at);
          if (R) return [F, at, R];
        }
      }
      return null;
    };
    // on the walls: pictures, clocks, notice boards, shelves... above whatever is lower than them, off the windows
    const hung = [];
    for (const item of kit.decor || []) {
      const y0 = item.y0, y1 = item.y0 + item.h;
      const got = along(item, 0.2, (F, at) => {
        const R = rectOf(F, at - item.w / 2, at + item.w / 2, 0, 0.14);
        if (R.x0 < -iw - 0.01 || R.x1 > iw + 0.01 || R.z0 < -id - 0.01 || R.z1 > id + 0.01) return null;
        if (!item.high) {
          if (hit(R, doorway)) return null;
          for (const wn of wins) { const band = wn.axis === 'z' ? { x0: wn.c - 0.8, x1: wn.c + 0.8, z0: wn.at - 0.3, z1: wn.at + 0.3 } : { x0: wn.at - 0.3, x1: wn.at + 0.3, z0: wn.c - 0.8, z1: wn.c + 0.8 }; if (hit(R, band)) return null; }
        }
        if (y1 > H - 0.05) return null;
        for (const q of placed) if (hit(R, q) && (q.top || q.h) > y0 - 0.05) return null; // (top: with the mirror that hangs over it)
        const M = { x0: R.x0 - 0.22, x1: R.x1 + 0.22, z0: R.z0 - 0.22, z1: R.z1 + 0.22 }; // (a hand's width of bare wall between two of them)
        for (const q of hung) if (hit(M, q) && q.y0 < y1 + 0.05 && q.y1 > y0 - 0.05) return null;
        const B = worldBox(R);
        for (const c of W.physics.query(B.minX, B.minZ, B.maxX, B.maxZ)) {
          if (!c.alive || c.maxY <= floor + y0 || c.minY >= floor + y1) continue;
          if (c.minX < B.maxX - 0.02 && c.maxX > B.minX + 0.02 && c.minZ < B.maxZ - 0.02 && c.maxZ > B.minZ + 0.02) return null;
        }
        // and wall behind the whole of it: not over a doorway, nor half past the edge of one
        for (const a of [at - item.w / 2 - 0.1, at, at + item.w / 2 + 0.1]) for (const y of [y0 + 0.02, y1 + 0.02]) { const [rx, rz] = toRoom(F, a, -0.13), q = W.wpos(f, rx, 0, rz); let is = false; for (const c of W.physics.query(q.x, q.z, q.x, q.z)) if (c.alive && c.type === 'box' && q.x > c.minX && q.x < c.maxX && q.z > c.minZ && q.z < c.maxZ && c.minY < floor + y && c.maxY > floor + y) { is = true; break; } if (!is) return null; }
        return R;
      });
      if (got) { const [F, at, R] = got; put(item, frame(...toRoom(F, at, 0), F.phi), y0); R.y0 = y0; R.y1 = y1; hung.push(R); }
    }
    // on the floor along the walls, in the gaps: bags, boots, bins, boxes...
    for (const item of kit.clutter || []) {
      const got = along(item, 0.3, (F, at) => { const R = rectOf(F, at - item.w / 2, at + item.w / 2, 0.02, item.d + 0.02); return fits(R, 0.6, false) ? R : null; });
      if (got) { const [F, at, R] = got; put(item, frame(...toRoom(F, at, 0), F.phi)); R.h = 0.6; placed.push(R); }
    }
    // lights on the ceiling: tubes in a base's buildings, a lamp with a shade in a house, a bare bulb in a barn
    if (!kit.dim) {
      const longX = iw >= id, L = (longX ? iw : id) * 2, n = Math.max(1, Math.round(L / 4.5));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n * L - L / 2, F = frame(longX ? t : 0, longX ? 0 : t, longX ? 0 : Math.PI / 2);
        const P = (item) => put({ build: item }, F);
        // where it is, for shooting it out (see lights.js): world centre, half sizes, and its cover
        const lit = W.lights || (W.lights = []), odd = f.rot & 1, [lx, lz] = toRoom(F, 0, 0);
        const ax = (a, c) => (longX !== !!odd ? [a, c] : [c, a]); // a size along the light, one across: in world x, z
        if (use === 'home' || use === 'barn') {
          const br = use === 'home' ? 0.06 : 0.05, at = W.wpos(f, lx, FY + H - 0.78 + br / 2, lz);
          lit.push({ kind: 'bulb', yaw: 0, at, br, c: at.clone().setY(at.y + 0.03), h: new THREE.Vector3(0.09, 0.09, 0.09), r: 0.16 });
        } else {
          const [hx, hz] = ax(0.65, 0.12), [cx, cz] = ax(1.21, 0.09);
          lit.push({ kind: 'tube', yaw: 0, at: W.wpos(f, lx, FY + H - 0.515, lz), cover: [cx, 0.034, cz], c: W.wpos(f, lx, FY + H - 0.485, lz), h: new THREE.Vector3(hx, 0.05, hz), r: 0.68 });
        }
        if (use === 'home') P((q) => { q.cyl(0, H - 0.55, 0, 0.008, 0.55, C.black); q.shade(0, H - 0.75, 0, 0.07, 0.24, 0.2, ['#d9cfb4', '#8e5a3a', '#4a6a5a'][Math.floor(rnd() * 3)]); q.ball(0, H - 0.78, 0, 0.06, C.cream); });
        else if (use === 'barn') P((q) => { q.cyl(0, H - 0.7, 0, 0.008, 0.7, C.black); q.ball(0, H - 0.78, 0, 0.05, C.cream); });
        else P((q) => { for (const s of [-1, 1]) q.cyl(s * 0.5, H - 0.45, 0, 0.006, 0.45, C.steelDark); q.box(0, H - 0.5, 0, 1.3, 0.06, 0.24, C.steel); q.glow(0, H - 0.53, 0, 1.2, 0.03, 0.08); });
      }
    }
    if (screens.length) {
      const m = new THREE.Mesh(mergeGeometries(screens), screenMaterial()); m.geometry.userData.cut = { size: Float32Array.from(screens, () => 1), upto: Uint32Array.from(screens, (_, i) => (i + 1) * 6), thing: Int32Array.from(screens, (q) => q.userData.thing) };
      W.scene.add(m); const e = W.cull(m, f.x, f.z, Math.max(w, d), 90); if (W.below(f)) e.deep = true; { const a = W.apartAt(f.x, f.y + 1, f.z); if (a) { const A = W.aparts[a - 1]; A.list.push(e); if (A.ship) { e.ship = e.inner = true; e.nook = cellAt(f.x - AT.x, f.y + 1, f.z - AT.z); m.castShadow = false; } } } // (the harbour's command centre and the ship can be blown up)
    }
  }
}

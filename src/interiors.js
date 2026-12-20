// Furniture. Every building gets the inside its use calls for: desks with computers switched on
// in a headquarters, bunks and lockers in a barracks, racking in a warehouse, benches and tool
// chests in a hangar, a kitchen and a bed in a village house. Pieces stand against the walls,
// clear of the doorway, the windows, loot, chests and whatever a base has already put inside
// (consoles, vehicles, the commander's spot), and go into the world's merged geometry; screens
// share one glowing texture atlas, one mesh per building.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint } from './props.js';

const T = 0.25, FY = 0.2; // wall thickness and floor height in a house's own frame (see World.house)
const C = {
  desk: '#6b6f6a', deskTop: '#8a8c84', wood: '#7a5a3c', woodDark: '#4e3826', woodLight: '#a07c55', steel: '#7c8389', steelDark: '#50565b',
  black: '#1c1d1f', plastic: '#2a2c2e', beige: '#bdb6a0', paper: '#e6e2d4', olive: '#5d6446', oliveDark: '#454b34', mattress: '#6a6e5a',
  blanket: '#4a5238', pillow: '#c9c5b6', red: '#8e2f28', orange: '#c4692a', blue: '#3e5a78', fabric: '#6b5a4a', sofa: '#5b4c42', rug: '#7a3f34',
  white: '#d8d8d2', cream: '#d9cfb4', tile: '#9da3a0', crate: '#8d7350', hay: '#b89d55', screenOff: '#0d1012', led: '#59d16a',
};
const mat = (c) => paint(c);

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
      text(['RE: perimeter patrols', 'Fuel convoy delayed', 'Truck 3 brake parts', 'Night watch roster', 'Ammo count wrong', 'Visitors - none', 'Uplink outage 02:00', 'November', 'Vaccines'][i], 130, 30 + i * 13, '#555', 6.5);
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
    p.box(a, 0.44, b, 0.44, 0.04, 0.42, C.wood); for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(a + i * 0.19, 0, b + j * 0.18, 0.035, 0.44, 0.035, C.woodDark);
    p.box(a, 0.48, b + 0.19 * (turn || 1), 0.42, 0.45, 0.035, C.wood);
    return;
  }
  p.box(a, 0.42, b, 0.48, 0.07, 0.46, C.plastic); p.box(a, 0.5, b + 0.24, 0.44, 0.5, 0.06, C.plastic); p.box(a, 0.08, b, 0.05, 0.34, 0.05, C.steelDark);
  p.box(a, 0.04, b, 0.56, 0.04, 0.05, C.black); p.box(a, 0.04, b, 0.05, 0.04, 0.56, C.black);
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
  p.box(-0.4, 0.77, 0.3, 0.5, 0.26, 0.4, C.oliveDark); p.box(-0.4, 0.82, 0.505, 0.44, 0.16, 0.01, C.black); p.box(-0.55, 0.86, 0.51, 0.08, 0.04, 0.005, C.led);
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
  p.box(-0.3, 0.77, 0, 0.9, 0.005, 0.6, '#c9c6a6'); p.box(-0.1, 0.775, 0.05, 0.25, 0.005, 0.18, '#9fb07a'); // a map spread out
  p.box(0.65, 0.77, -0.15, 0.34, 0.02, 0.24, C.plastic); p.box(0.65, 0.79, -0.03, 0.34, 0.22, 0.015, C.plastic, false, 0, 0.25); p.screen(0.65, 0.897, -0.015, 0.3, 0.19, SCR.sat, -0.25, true);
  for (const a of [-0.6, 0.6]) for (const s of [-1, 1]) chairOut(p, a, s * 0.85, s);
} };
function chairOut(p, a, b, s) { // a chair at a table, its back away from it
  p.box(a, 0.44, b, 0.44, 0.04, 0.42, C.plastic); for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(a + i * 0.19, 0, b + j * 0.18, 0.03, 0.44, 0.03, C.steelDark);
  p.box(a, 0.48, b + s * 0.2, 0.42, 0.42, 0.03, C.plastic);
}
const bunk = { w: 0.98, d: 2.6, h: 1.65, tall: true, build(p) {
  for (const i of [-1, 1]) for (const j of [0.05, 2.0]) p.box(i * 0.45, 0, j, 0.05, 1.65, 0.05, C.oliveDark);
  p.box(0, 0, 1.02, 0.95, 1.6, 2.0, C.oliveDark, true, 0, 0, true); // collider only
  for (const y of [0.3, 1.2]) {
    p.box(0, y, 1.02, 0.92, 0.06, 1.98, C.steelDark); p.box(0, y + 0.06, 1.02, 0.86, 0.13, 1.92, C.mattress);
    p.box(0, y + 0.19, 0.25, 0.5, 0.1, 0.32, C.pillow);
    if (p.rnd() < 0.7) p.box(0, y + 0.19, 1.35, 0.88, 0.05, 1.2, C.blanket); else p.box(0, y + 0.19, 1.85, 0.6, 0.14, 0.3, C.blanket); // made up, or folded at the foot
  }
  p.box(0.47, 0.5, 1.9, 0.03, 0.03, 0.03, C.oliveDark); for (let i = 0; i < 3; i++) p.box(0.47, 0.5 + i * 0.3, 1.97, 0.03, 0.03, 0.12, C.steel); // ladder rungs
  p.box(0, 0, 2.3, 0.8, 0.42, 0.45, C.olive, true); p.box(0, 0.42, 2.3, 0.82, 0.03, 0.47, C.oliveDark); p.box(0, 0.3, 2.53, 0.12, 0.06, 0.02, C.steel); // footlocker
} };
const lockers = { w: 1.25, d: 0.55, h: 1.85, tall: true, build(p) {
  p.box(0, 0, 0.26, 1.2, 1.85, 0.5, '#5f6a62', true);
  for (let i = 0; i < 3; i++) { const a = -0.4 + i * 0.4; p.box(a, 0.03, 0.515, 0.37, 1.78, 0.01, '#6c776f'); for (let k = 0; k < 4; k++) p.box(a, 1.45 + k * 0.06, 0.522, 0.2, 0.02, 0.005, '#3a403b'); p.box(a + 0.14, 0.95, 0.525, 0.03, 0.1, 0.02, C.steel); }
  if (p.rnd() < 0.6) p.box(0.1, 1.85, 0.25, 0.5, 0.25, 0.4, C.olive); // a kit bag up top
} };
const rifleRack = { w: 1.2, d: 0.35, h: 1.4, tall: true, build(p) {
  p.box(0, 0, 0.15, 1.2, 0.1, 0.3, C.woodDark, true, 1.4); p.box(0, 1.1, 0.05, 1.2, 0.08, 0.08, C.woodDark);
  for (let i = 0; i < 4; i++) { const a = -0.45 + i * 0.3; p.box(a, 0.1, 0.13, 0.06, 1.0, 0.04, C.black); p.box(a, 0.3, 0.17, 0.05, 0.2, 0.05, C.black); }
} };
const messTable = { w: 2.2, d: 2.0, h: 0.78, centre: true, build(p) {
  p.box(0, 0.72, 0, 1.9, 0.05, 0.85, C.woodLight, true, 0.78); for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(i * 0.85, 0, j * 0.36, 0.05, 0.72, 0.05, C.steelDark);
  for (let i = 0; i < 4; i++) p.box(-0.5 + p.rnd(), 0.77, -0.2 + p.rnd() * 0.4, 0.06, 0.002, 0.09, C.white); // cards
  for (let i = 0; i < 3; i++) p.cyl(-0.6 + i * 0.55, 0.82, (i % 2 ? 0.2 : -0.25), 0.04, 0.1, i === 1 ? C.olive : C.white);
  for (const a of [-0.5, 0.5]) for (const s of [-1, 1]) chairOut(p, a, s * 0.75, s);
} };
const tvStand = { w: 1.2, d: 0.55, h: 1.25, tall: true, build(p) {
  p.box(0, 0, 0.25, 1.1, 0.5, 0.45, C.woodDark, true); p.box(0, 0.5, 0.2, 0.25, 0.03, 0.18, C.black); p.box(0, 0.5, 0.2, 0.05, 0.12, 0.04, C.black);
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
  for (let i = 0; i < n; i++) { const s = 1.2 - i * 0.12; p.box((p.rnd() - 0.5) * 0.08, i * 0.6, 0.7, s, 0.6, s * 0.9, i % 2 ? C.oliveDark : C.crate, true); p.box(0, i * 0.6 + 0.27, 0.7, s + 0.02, 0.06, s * 0.9 + 0.02, C.woodDark); p.box(0, i * 0.6 + 0.2, 0.7 + s * 0.45 + 0.012, 0.3, 0.12, 0.005, C.yellow || '#c79a2c'); }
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
  for (let i = 0; i < 4; i++) p.cyl(0, i * 0.3, 0.55, 0.48, 0.28, C.black);
  p.box(0, 0, 0.55, 1.0, 1.2, 1.0, C.black, true, 0, 0, true);
} };
// homes
const bed = { w: 1.5, d: 2.15, h: 0.95, build(p) {
  p.box(0, 0, 1.05, 1.45, 0.35, 2.0, C.wood, true, 0.6); p.box(0, 0, 0.04, 1.5, 0.95, 0.08, C.woodDark); // frame, headboard
  p.box(0, 0.35, 1.07, 1.38, 0.2, 1.94, C.cream); for (const s of [-0.35, 0.35]) p.box(s, 0.55, 0.32, 0.55, 0.12, 0.32, C.pillow);
  p.box(0, 0.55, 1.35, 1.42, 0.06, 1.4, ['#6a4a6a', '#4a5f7a', '#7a5a3a'][Math.floor(p.rnd() * 3)]);
  p.box(1.05, 0, 0.25, 0.45, 0.55, 0.4, C.wood, true); p.box(1.05, 0.55, 0.25, 0.12, 0.2, 0.12, C.beige); // night stand and lamp
} };
const wardrobe = { w: 1.2, d: 0.62, h: 2.0, tall: true, build(p) {
  p.box(0, 0, 0.3, 1.2, 2.0, 0.6, C.woodDark, true); for (const s of [-1, 1]) { p.box(s * 0.3, 0.05, 0.605, 0.57, 1.9, 0.01, C.wood); p.box(s * 0.05, 1.0, 0.62, 0.02, 0.15, 0.02, C.steel); }
} };
const kitchen = { w: 2.4, d: 0.65, h: 2.1, tall: true, build(p) {
  p.box(0, 0, 0.3, 2.4, 0.88, 0.6, C.cream, true, 0.92); p.box(0, 0.88, 0.31, 2.42, 0.04, 0.62, '#4a4a48');
  for (let i = 0; i < 4; i++) { p.box(-0.9 + i * 0.6, 0.08, 0.605, 0.56, 0.76, 0.01, '#e4dcc4'); p.box(-0.9 + i * 0.6 + 0.2, 0.7, 0.615, 0.12, 0.02, 0.02, C.steel); }
  p.box(-0.6, 0.9, 0.32, 0.55, 0.02, 0.4, '#9aa0a2'); p.cyl(-0.6, 0.92, 0.1, 0.02, 0.25, C.steel); // sink and tap
  p.box(0.6, 0.92, 0.32, 0.56, 0.02, 0.5, C.black); for (const i of [-1, 1]) for (const j of [-1, 1]) p.cyl(0.6 + i * 0.14, 0.93, 0.32 + j * 0.12, 0.08, 0.01, '#333');
  p.box(0, 1.45, 0.17, 2.4, 0.65, 0.34, C.cream); for (let i = 0; i < 4; i++) p.box(-0.9 + i * 0.6, 1.48, 0.345, 0.56, 0.6, 0.01, '#e4dcc4'); // wall cupboards
  p.cyl(1.0, 0.92, 0.3, 0.09, 0.22, C.red); p.box(-0.1, 0.92, 0.45, 0.3, 0.02, 0.22, C.woodLight);
} };
const fridge = { w: 0.7, d: 0.72, h: 1.8, tall: true, build(p) {
  p.box(0, 0, 0.35, 0.68, 1.8, 0.68, C.white, true); p.box(0, 1.15, 0.695, 0.64, 0.01, 0.01, '#b8b8b0'); p.box(0.25, 0.7, 0.71, 0.03, 0.35, 0.03, C.steel); p.box(0.25, 1.3, 0.71, 0.03, 0.3, 0.03, C.steel);
} };
const dining = { w: 1.9, d: 2.0, h: 0.78, centre: true, build(p) {
  p.box(0, 0.72, 0, 1.4, 0.05, 0.85, C.wood, true, 0.78); for (const i of [-1, 1]) for (const j of [-1, 1]) p.box(i * 0.62, 0, j * 0.36, 0.06, 0.72, 0.06, C.woodDark);
  p.box(0, 0.77, 0, 0.9, 0.003, 0.5, C.white); p.cyl(0, 0.77, 0, 0.1, 0.06, C.cream); p.cyl(-0.35, 0.77, 0.1, 0.12, 0.015, C.white); p.cyl(0.35, 0.77, -0.1, 0.12, 0.015, C.white);
  for (const a of [-0.4, 0.4]) for (const s of [-1, 1]) chair(p, a, s * 0.72, true, s);
  p.box(0, 0, 0, 1.85, 0.01, 1.7, C.rug);
} };
const sofa = { w: 2.0, d: 0.95, h: 0.85, build(p) {
  p.box(0, 0, 0.45, 2.0, 0.42, 0.85, C.sofa, true, 0.85); p.box(0, 0.42, 0.12, 2.0, 0.43, 0.22, C.sofa);
  for (const s of [-1, 1]) p.box(s * 0.92, 0.42, 0.45, 0.18, 0.2, 0.85, C.sofa);
  for (const s of [-0.45, 0.45]) p.box(s, 0.42, 0.5, 0.82, 0.1, 0.62, '#6b5a4e');
  if (p.rnd() < 0.7) p.box(0.6, 0.52, 0.3, 0.35, 0.3, 0.12, ['#8e5a3a', '#4a6a5a'][Math.floor(p.rnd() * 2)]);
} };
const bookshelf = { w: 1.0, d: 0.36, h: 1.9, tall: true, build(p) {
  p.box(0, 0, 0.17, 1.0, 1.9, 0.34, C.woodDark, true);
  for (let i = 0; i < 4; i++) { p.box(0, 0.1 + i * 0.45, 0.2, 0.92, 0.03, 0.3, C.wood); let a = -0.42; while (a < 0.38) { const bw = 0.03 + p.rnd() * 0.05, bh = 0.22 + p.rnd() * 0.15; p.box(a + bw / 2, 0.13 + i * 0.45, 0.22, bw, bh, 0.22, ['#7a2f28', '#2f4a6a', '#4a5a2f', '#8a7a4a', '#5a3a5a'][Math.floor(p.rnd() * 5)]); a += bw + 0.005; } }
} };
const homeDesk = desk(SCR.folder, { wood: true });
// barns and sheds
const hayBales = { w: 1.4, d: 2.6, h: 1.6, build(p) {
  for (let i = 0; i < 3; i++) p.box(0, i < 2 ? 0 : 0.5, 0.5 + (i % 2) * 1.2 + (i === 2 ? 0.6 : 0), 1.1, 0.5, 1.1, C.hay, i < 2);
} };
const sacks = { w: 1.3, d: 1.1, h: 0.75, build(p) {
  for (let i = 0; i < 5; i++) p.box(-0.35 + (i % 3) * 0.35, i < 3 ? 0 : 0.3, 0.5 + (i % 2) * 0.1, 0.32, 0.3, 0.55, '#c8b88e', i === 0, 0.7);
} };

const KITS = {
  office: { wall: [desk(SCR.desktop), desk(SCR.map), serverRack, radioDesk, desk(SCR.cctv), filing, filing, board('map'), board('white'), desk(SCR.mail, { laptop: true }), cooler, filing], centre: [meeting] },
  barracks: { wall: [bunk, bunk, bunk, bunk, lockers, bunk, lockers, tvStand, bunk, rifleRack, lockers, bunk], centre: [messTable] },
  storage: { wall: [rack, rack, rack, desk(SCR.stock), rack, crateStack, pallet, drums, crateStack, pallet, rack, filing, crateStack], centre: [pallet, crateStack] },
  hangar: { wall: [workbench, toolChest, desk(SCR.graphs), workbench, tyres, rack, drums, toolChest, workbench, crateStack, tyres], centre: [] },
  home: { wall: [kitchen, bed, fridge, sofa, wardrobe, bookshelf, homeDesk, tvStand], centre: [dining] },
  workshop: { wall: [workbench, toolChest, workbench, tyres, rack, drums, desk(SCR.lock), crateStack, toolChest], centre: [pallet] },
  barn: { wall: [hayBales, hayBales, workbench, sacks, crateStack, hayBales, drums, sacks], centre: [hayBales] },
};

// ---------------- placing it ----------------
export class Interiors {
  constructor(world) { this.W = world; this.jobs = []; this.keep = []; }
  // World.house hands each building over; it is furnished once the place around it is built.
  add(f, w, d, H, door, front, use) { this.jobs.push({ f, w, d, H, door, front, use }); }
  // somewhere that must stay clear: x, z, radius
  clear(x, z, r) { this.keep.push({ x, z, r }); }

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
    let seed = (Math.abs(Math.round(f.x * 73 + f.z * 151)) % 2147483646) + 1;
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
      for (const k of this.keep) if (k.x + k.r > B.minX && k.x - k.r < B.maxX && k.z + k.r > B.minZ && k.z - k.r < B.maxZ) return false;
      for (const c of W.physics.query(B.minX, B.minZ, B.maxX, B.maxZ)) {
        if (!c.alive || c.maxY <= floor + 0.05 || c.minY >= floor + Math.max(h, 1.0)) continue;
        if (c.minX < B.maxX - 0.02 && c.maxX > B.minX + 0.02 && c.minZ < B.maxZ - 0.02 && c.maxZ > B.minZ + 0.02) return false;
      }
      return true;
    };
    const put = (item, F) => {
      const p = {
        rnd,
        box: (a, y, b, wa, h, wb, color, collide = false, colH = 0, tiltX = 0, hidden = false) => {
          const [x, z] = toRoom(F, a, b), alongX = F.ux !== 0;
          if (tiltX || hidden) { // leaning panels go in as meshes; a hidden box is only there to be bumped into
            if (!hidden) W.fmesh(f, new THREE.BoxGeometry(wa, h, wb).translate(0, h / 2, 0), x, FY + y, z, mat(color), tiltX, F.phi, 0);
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
          const [x, z] = toRoom(F, a, b);
          W.fmesh(f, new THREE.CylinderGeometry(r, r, h, 10).translate(0, rx ? 0 : h / 2, 0), x, FY + y, z, mat(color), rx, F.phi, 0);
        },
        screen: (a, y, b, sw, sh, tile, tilt = 0, back = false) => {
          const [x, z] = toRoom(F, a, b), g = new THREE.PlaneGeometry(sw, sh), [u0, v0, u1, v1] = tileUV(tile), uv = g.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, F.phi + (back ? Math.PI : 0) + f.rot * Math.PI / 2, 0, 'YXZ'));
          g.applyMatrix4(new THREE.Matrix4().compose(W.wpos(f, x, FY + y, z), q, new THREE.Vector3(1, 1, 1)));
          screens.push(g);
        },
      };
      item.build(p);
    };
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
          put(item, frame(...toRoom(F, at, 0), wl.phi)); placed.push(R); done = true; break;
        }
      }
    }
    // out in the room: only with a walkway all round
    for (const item of kit.centre) {
      for (const [cx, cz] of [[0, -id * 0.25], [-iw * 0.35, -id * 0.2], [iw * 0.35, -id * 0.2], [0, 0], [-iw * 0.4, id * 0.15], [iw * 0.4, id * 0.15]]) {
        const R = { x0: cx - item.w / 2, x1: cx + item.w / 2, z0: cz - item.d / 2, z1: cz + item.d / 2 };
        const pad = { x0: R.x0 - 0.75, x1: R.x1 + 0.75, z0: R.z0 - 0.75, z1: R.z1 + 0.75 };
        if (pad.x0 < -iw || pad.x1 > iw || pad.z0 < -id || pad.z1 > id || placed.some((q) => hit(pad, q)) || !fits(R, item.h, false)) continue;
        const F = frame(cx, cz, 0); put(item, F); placed.push(R); break;
      }
    }
    if (screens.length) {
      const m = new THREE.Mesh(mergeGeometries(screens), screenMaterial());
      W.scene.add(m); W.cull(m, f.x, f.z, Math.max(w, d), 90);
    }
  }
}

// Tracker beacons: small, flat, magnetic, pressed onto a thing that is to be found again. An objective of this kind (track) is done once
// every lot of it carries one; BANDIT comes for the cargo afterwards.
import * as THREE from 'three';
import * as P from './props.js';

let lit = null, dark = null;
export function makeBeacon() { // its base at y = 0. Returns { group, blink(on) }
  if (!lit) { lit = new THREE.MeshBasicMaterial({ color: '#ff9a2e' }); dark = new THREE.MeshLambertMaterial({ color: '#4a2a08' }); }
  const g = new THREE.Group();
  P.cyl(g, '#23272a', 0.062, 0.07, 0.022, 0, 0.011, 0, 0, 0, 0, 24); P.cyl(g, '#3b4144', 0.05, 0.058, 0.016, 0, 0.03, 0, 0, 0, 0, 24); P.cyl(g, '#d97a1c', 0.0505, 0.0535, 0.004, 0, 0.0265, 0, 0, 0, 0, 24);
  P.box(g, '#8b8f8e', 0.03, 0.004, 0.018, 0.012, 0.039, 0.02); P.cyl(g, '#15171a', 0.004, 0.006, 0.1, -0.034, 0.085, -0.02, 0, 0, 0.12, 8); P.cyl(g, '#15171a', 0.007, 0.007, 0.012, -0.04, 0.136, -0.02, 0, 0, 0.12, 8);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 8), dark); led.position.set(0.008, 0.04, -0.012); g.add(led); g.traverse((o) => { if (o.isMesh) o.castShadow = o !== led; });
  return { group: g, blink(on) { led.material = on ? lit : dark; } };
}

// The objective: parts, each with the foot of the thing (pos) and the spot on it where the beacon goes (top)
export function tagging(W, label, parts) {
  const t = { kind: 'track', label, pos: parts[0].pos, reach: 1.95, done: false, parts, note: '',
    todo() { return parts.filter((q) => !q.gone); },
    place(q) { if (q.gone) return; q.gone = true; q.tag = makeBeacon(); q.tag.group.position.copy(q.top); q.tag.group.scale.setScalar(1.25); q.tag.group.rotation.y = q.top.x * 7; W.scene.add(q.tag.group); t.say(); },
    say() { const n = parts.length - t.todo().length; t.note = n && n < parts.length ? `${n} of ${parts.length} tagged` : ''; },
    tick(time) { for (const [i, q] of parts.entries()) if (q.tag) q.tag.blink((time + i * 0.37) % 1.5 < 0.16); },
    wreck() { for (const q of parts) t.place(q); }, // (all of them: also when it was done before a break)
    restore() { for (const q of parts) { if (q.tag) q.tag.group.removeFromParent(); q.tag = null; q.gone = false; } t.say(); } };
  return t;
}
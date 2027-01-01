// Which of the six camouflages (operator.js CAMOS) fits the place the player is in. Wearing it, he is noticed a second later (soldier.js perceive).
const LAND = ['tropic', 'alpine', 'aor1', 'aor2', 'multicam']; // forest, snow, desert, swamp, autumn: as world.js counts them
const STEEL = new Set(['Ironwake Oil Field', 'Saltreach Harbour', 'CGV Shrike', 'Nereid Station']); // steel and concrete, whatever grows around it
export function camoFor(g) {
  const W = g.world, p = g.player.pos;
  if (p.y < W.heightAt(p.x, p.z) - 2.5) return 'ranger'; // (under the ground)
  for (const q of W.pois) if (STEEL.has(q.name) && Math.abs(p.x - q.x) < (q.half || 30) + 6 && Math.abs(p.z - q.z) < (q.half || 30) + 6) return 'ranger';
  return LAND[W.dominantBiome(p.x, p.z)] || 'multicam';
}
// (asked by every guard who looks at him, several times a second: worked out twice a second)
let at = -1, fits = false, on = '';
export function blends(g) { if (!(Math.abs(g.time - at) < 0.5) || on !== g.settings.camo) { at = g.time; on = g.settings.camo; fits = camoFor(g) === on; } return fits; }

// Written by scripts/bake_surfaces.py: the scanned surfaces, in the order of their layers. Scans: Poly Haven (CC0).
// size: metres one repeat covers; mean: average colour (linear)
export const SURF_MEAN = 0.3;
export const SURF = [
  { name: 'grass', scan: 'forrest_ground_01', size: 2.0, mean: [0.1677, 0.141, 0.0707] },
  { name: 'litter', scan: 'leaves_forest_ground', size: 1.26, mean: [0.153, 0.0915, 0.0357] },
  { name: 'soil', scan: 'forest_ground_04', size: 3.15, mean: [0.1359, 0.097, 0.0572] },
  { name: 'sand', scan: 'coast_sand_01', size: 15.0, mean: [0.2172, 0.1663, 0.105] },
  { name: 'rock', scan: 'rock_face_03', size: 2.7, mean: [0.218, 0.1365, 0.0786] },
  { name: 'snow', scan: 'snow_02', size: 2.0, mean: [0.379, 0.3786, 0.3886] },
  { name: 'concrete', scan: 'concrete_floor_worn_001', size: 3.0, mean: [0.0899, 0.091, 0.0859] },
  { name: 'plaster', scan: 'grey_plaster', size: 1.0, mean: [0.2574, 0.2353, 0.1761] },
  { name: 'corrugated', scan: 'corrugated_iron_02', size: 2.7, mean: [0.0887, 0.0872, 0.0739] },
  { name: 'paint', scan: 'green_metal_rust', size: 1.0, mean: [0.0449, 0.0665, 0.0308] },
  { name: 'planks', scan: 'weathered_planks', size: 2.0, mean: [0.0758, 0.0538, 0.0409] },
  { name: 'bark', scan: 'pine_bark', size: 2.0, mean: [0.1237, 0.0791, 0.0482] },
  { name: 'moss', scan: 'mossy_rock', size: 3.0, mean: [0.1454, 0.1392, 0.0909] },
];

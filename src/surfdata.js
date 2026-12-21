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
export const FINE = [
  { name: 'cloth', scan: 'denim_fabric_05', size: 0.27, mean: [0.1275, 0.1234, 0.1221] },
  { name: 'nylon', scan: 'hessian_380', size: 0.27, mean: [0.4212, 0.2725, 0.1431] },
  { name: 'knit', scan: 'knitted_fleece', size: 0.27, mean: [0.0855, 0.0674, 0.0469] },
  { name: 'leather', scan: 'brown_leather', size: 0.4, mean: [0.0744, 0.0243, 0.0048] },
  { name: 'rubber', scan: 'rubberized_track', size: 2.0, mean: [0.1576, 0.0421, 0.0328] },
  { name: 'tread', scan: 'metal_plate', size: 0.5, mean: [0.0443, 0.0305, 0.0112] },
  { name: 'chipped', scan: 'rusty_metal_04', size: 2.0, mean: [0.1049, 0.0728, 0.0556] },
  { name: 'burlap', scan: 'hessian_230', size: 0.27, mean: [0.259, 0.1834, 0.0985] },
  { name: 'canvas', scan: 'denmin_fabric_02', size: 0.1, mean: [0.0292, 0.073, 0.1029] },
  { name: 'ceiling', scan: 'ceiling_interior', size: 2.0, mean: [0.183, 0.1444, 0.1196] },
  { name: 'table', scan: 'wood_table_001', size: 1.5, mean: [0.0473, 0.0099, 0.0031] },
  { name: 'carpet', scan: 'dirty_carpet', size: 0.6, mean: [0.0229, 0.0182, 0.0118] },
  { name: 'tiles', scan: 'floor_tiles_06', size: 3.0, mean: [0.1943, 0.1614, 0.1477] },
  { name: 'claytiles', scan: 'clay_roof_tiles_02', size: 2.5, mean: [0.2659, 0.0737, 0.0229] },
  { name: 'slates', scan: 'roof_slates_02', size: 3.0, mean: [0.2273, 0.1945, 0.1499] },
  { name: 'asphalt', scan: 'asphalt_02', size: 3.0, mean: [0.0835, 0.0822, 0.073] },
];

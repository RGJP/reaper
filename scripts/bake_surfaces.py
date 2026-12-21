"""Bakes the scanned surfaces the game is made of (public/surf, src/surfdata.js).

Every scan is from Poly Haven (polyhaven.com), published as CC0. For each one:
  <n>.webp   colour, as a ratio to its own average (so the game's palette tints it), with the scan's
             ambient occlusion in it and its broad stains flattened so it does not show as it repeats
  <n>n.webp  red, green: the normal map; blue: height
Run from the repository: python scripts/bake_surfaces.py <cache folder>
"""
import io, json, os, sys, urllib.request
import numpy as np
from PIL import Image, ImageFilter

LAYERS = [ # name, scan, how much of its own colour variety to keep
    ('grass', 'forrest_ground_01', 1.0), ('litter', 'leaves_forest_ground', 1.0), ('soil', 'forest_ground_04', 1.0), ('sand', 'coast_sand_01', 1.0),
    ('rock', 'rock_face_03', 0.35), ('snow', 'snow_02', 0.25), ('concrete', 'concrete_floor_worn_001', 0.6), ('plaster', 'grey_plaster', 0.6),
    ('corrugated', 'corrugated_iron_02', 0.6), ('paint', 'green_metal_rust', 0.35), ('planks', 'weathered_planks', 0.6), ('bark', 'pine_bark', 0.5),
    ('moss', 'mossy_rock', 0.9),
]
# the finer things, kept at half the size: what is worn, carried, driven and furnished
FINE = [
    ('cloth', 'denim_fabric_05', 0.2), ('nylon', 'hessian_380', 0.3), ('knit', 'knitted_fleece', 0.3), ('leather', 'brown_leather', 0.5), ('rubber', 'rubberized_track', 0.2),
    ('tread', 'metal_plate', 0.4), ('chipped', 'rusty_metal_04', 0.25), ('burlap', 'hessian_230', 0.5), ('canvas', 'denmin_fabric_02', 0.0), ('ceiling', 'ceiling_interior', 0.4),
    ('table', 'wood_table_001', 0.3), ('carpet', 'dirty_carpet', 0.6), ('tiles', 'floor_tiles_06', 0.6), ('claytiles', 'clay_roof_tiles_02', 0.7), ('slates', 'roof_slates_02', 0.7), ('asphalt', 'asphalt_02', 0.6),
]
SIZE, NSIZE, MEAN = 1024, 512, 0.30
cache = sys.argv[1]; os.makedirs(cache, exist_ok=True); os.makedirs('public/surf', exist_ok=True)

def fetch(url, name):
    p = os.path.join(cache, name)
    if not os.path.exists(p):
        data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=120).read()
        with open(p, 'wb') as f: f.write(data)
    return p
lin = lambda a: np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
srgb = lambda a: np.where(a <= 0.0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - 0.055)
def blur(ch, r): # wraps round, as the texture does
    f = np.fft.rfft2(ch); h, w = ch.shape; fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(w)[None]
    return np.fft.irfft2(f * np.exp(-2 * (np.pi * r) ** 2 * (fx * fx + fy * fy)), s=ch.shape)
def image(path, size, mode='RGB'):
    im = Image.open(path)
    if im.mode.startswith('I'): a = np.asarray(im, dtype=np.float32) / 65535; im = Image.fromarray((a * 255).astype(np.uint8))
    return np.asarray(im.convert(mode).resize((size, size), Image.LANCZOS), dtype=np.float64) / 255

def bake(i, name, scan, own, SIZE, NSIZE, tag=''):
    files = json.load(open(fetch(f'https://api.polyhaven.com/files/{scan}', f'{scan}.json')))
    info = json.load(open(fetch(f'https://api.polyhaven.com/info/{scan}', f'{scan}_info.json')))
    get = lambda k: fetch(files[k]['1k']['jpg']['url'], f'{scan}_{k}.jpg') if k in files else None
    a = lin(image(get('Diffuse'), SIZE)); ao = get('AO')
    if ao and name != 'snow': a *= (image(ao, SIZE, 'L') ** 0.8)[..., None]
    mean = a.reshape(-1, 3).mean(0); lum = a @ [0.2126, 0.7152, 0.0722]
    broad = blur(lum, SIZE / 9); a *= ((lum.mean() / np.maximum(broad, 1e-3)) ** 0.75)[..., None]
    r = a / a.reshape(-1, 3).mean(0); g = (r @ [0.2126, 0.7152, 0.0722])[..., None]
    r = np.clip(g + (r - g) * own, 0, 1 / MEAN)
    if name == 'snow': r = np.clip(r, 0.95, 1.12) # (its few deep cracks would show as it repeats)
    Image.fromarray((srgb(r * MEAN) * 255 + 0.5).clip(0, 255).astype(np.uint8)).save(f'public/surf/{tag}{i}.webp', quality=80, method=6)
    n = image(get('nor_gl'), NSIZE); h = image(get('Displacement'), NSIZE, 'L'); h = h - blur(h, NSIZE / 6); lo, hi = np.percentile(h, [1, 99]); h = ((h - lo) / (hi - lo)).clip(0, 1)
    Image.fromarray((np.dstack([n[..., 0], n[..., 1], h]) * 255 + 0.5).astype(np.uint8)).save(f'public/surf/{tag}{i}n.webp', quality=88, method=6)
    dim = info.get('dimensions') or [2000, 2000]
    m = (name, scan, round(dim[0] / 1000, 2), [round(float(v), 4) for v in mean])
    print(tag, i, name, dim, m[3], os.path.getsize(f'public/surf/{tag}{i}.webp') // 1024, os.path.getsize(f'public/surf/{tag}{i}n.webp') // 1024)
    return m
meta = [bake(i, *l, SIZE, NSIZE) for i, l in enumerate(LAYERS)]
fine = [bake(i, *l, 512, 512, 'f') for i, l in enumerate(FINE)]
with open('src/surfdata.js', 'w', newline='\n') as f:
    f.write('// Written by scripts/bake_surfaces.py: the scanned surfaces, in the order of their layers. Scans: Poly Haven (CC0).\n// size: metres one repeat covers; mean: average colour (linear)\n')
    f.write(f'export const SURF_MEAN = {MEAN};\nexport const SURF = [\n' + ''.join(f"  {{ name: '{n}', scan: '{s}', size: {d}, mean: {m} }},\n" for n, s, d, m in meta) + '];\nexport const FINE = [\n' + ''.join(f"  {{ name: '{n}', scan: '{s}', size: {d}, mean: {m} }},\n" for n, s, d, m in fine) + '];\n')

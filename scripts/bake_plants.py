"""Puts together the sheet of plants every tree, bush, fern and tuft is cut from (public/surf/plants.webp).

From scans by Poly Haven (polyhaven.com), CC0: fir_tree_01 (twigs), shrub_01 (leaves), fern_02 (fronds),
weed_plant_02 (broad leaves), grass_medium_01 (tufts). 1024 x 1024, four cells of 512:
  0 a fir bough, from the trunk (left) to its tip   1 a spray of leaves
  2 a fern frond | a broad leaf, both growing up    3 two grass tufts, one over the other
The colour is kept as a ratio to its average, so each plant's own colour (biome, season) tints it.
Run from the repository: python scripts/bake_plants.py <cache folder>
"""
import io, json, math, os, random, sys, urllib.request
import numpy as np
from PIL import Image, ImageFilter, ImageChops
cache = sys.argv[1]; os.makedirs(cache, exist_ok=True); random.seed(4)
def raw(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=300).read()
def scan(asset, diff, alpha, res='2k'):
    p = os.path.join(cache, f'{asset}_{diff}_{res}.png')
    if not os.path.exists(p):
        f = json.loads(raw(f'https://api.polyhaven.com/files/{asset}'))
        d = Image.open(io.BytesIO(raw(f[diff][res]['png' if 'png' in f[diff][res] else 'jpg']['url']))).convert('RGB')
        e = f[alpha][res]; a = Image.open(io.BytesIO(raw(e['png' if 'png' in e else 'jpg']['url'])))
        if a.mode.startswith('I'): a = Image.fromarray((np.asarray(a, dtype=np.float32) / 257).astype(np.uint8))
        d.putalpha(a.convert('L').resize(d.size)); d.save(p)
    return Image.open(p).convert('RGBA')
def piece(im, box, seed=None):
    """one plant part out of a scan: box in 256ths of the picture, and of what is in it only the largest connected part"""
    s = im.size[0] / 256; c = im.crop([int(v * s) for v in box]); a = np.asarray(c)[..., 3] > 100
    small = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).resize((c.width // 3, c.height // 3), Image.BOX)) > 40
    lab = np.zeros(small.shape, int); n = 0; best = (0, 0)
    for y, x in zip(*np.nonzero(small)):
        if lab[y, x]: continue
        n += 1; st = [(y, x)]; lab[y, x] = n; k = 0
        while st:
            j, i = st.pop(); k += 1
            for u in (-1, 0, 1):
                for v in (-1, 0, 1):
                    q, r = j + u, i + v
                    if 0 <= q < small.shape[0] and 0 <= r < small.shape[1] and small[q, r] and not lab[q, r]: lab[q, r] = n; st.append((q, r))
        best = max(best, (k, n))
    keep = Image.fromarray(((lab == best[1]) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).resize(c.size)
    c.putalpha(ImageChops.multiply(c.getchannel('A'), keep.point(lambda v: 255 if v > 60 else 0))); return c.crop(c.getbbox())
def shade(im, k):
    a = np.asarray(im).astype(np.float32); a[..., :3] *= k; return Image.fromarray(a.clip(0, 255).astype(np.uint8), 'RGBA')
def stamp(dst, im, foot, at, ang, length, k=1.0, shadow=0.35):
    """a part laid on the sheet: its foot (u, v in it) at a point, growing along ang (0 = right), so long"""
    s = length / im.height; im = im.resize((max(2, int(im.width * s)), max(2, int(im.height * s))), Image.LANCZOS)
    r = int(math.hypot(*im.size)) + 4; big = Image.new('RGBA', (r * 2, r * 2)); big.paste(im, (int(r - foot[0] * im.width), int(r - foot[1] * im.height)))
    big = shade(big.rotate(math.degrees(-ang) - 90, Image.BICUBIC), k); p = (int(at[0] - r), int(at[1] - r))
    if shadow: # what lies over another part darkens it a little
        m = big.getchannel('A').filter(ImageFilter.GaussianBlur(5)).point(lambda v: int(v * shadow)); base = dst.getchannel('A')
        dark = Image.new('RGBA', dst.size); dark.paste((0, 0, 0, 255), (p[0] + 3, p[1] + 5), m); dark.putalpha(ImageChops.multiply(dark.getchannel('A'), base)); dst.alpha_composite(dark)
    layer = Image.new('RGBA', dst.size); layer.paste(big, p); dst.alpha_composite(layer)
def cell(im, mean=0.37, own=0.8):
    """colour as a ratio to the average, and the colour run out past the edges so no fringe shows in the distance"""
    a = np.asarray(im).astype(np.float64) / 255; al = a[..., 3:]; c = np.where(a[..., :3] <= 0.04045, a[..., :3] / 12.92, ((a[..., :3] + 0.055) / 1.055) ** 2.4)
    m = (c * al).sum((0, 1)) / al.sum(); r = c / m; g = (r @ [0.2126, 0.7152, 0.0722])[..., None]; r = (g + (r - g) * own) * mean
    r = np.clip(r, 0, 1); s = np.where(r <= 0.0031308, r * 12.92, 1.055 * np.maximum(r, 1e-9) ** (1 / 2.4) - 0.055)
    rgb = Image.fromarray((s * 255).astype(np.uint8)); A = im.getchannel('A'); out = rgb.copy(); acc = Image.new('RGB', im.size, tuple(int(v) for v in (s * al).sum((0, 1)) / al.sum() * 255))
    for rad in (24, 12, 6, 3, 1):
        pre = Image.composite(rgb, Image.new('RGB', im.size), A).filter(ImageFilter.GaussianBlur(rad)); w = A.filter(ImageFilter.GaussianBlur(rad))
        pa, wa = np.asarray(pre).astype(np.float32), np.asarray(w).astype(np.float32)[..., None] / 255
        acc = Image.fromarray(np.where(wa > 0.02, np.clip(pa / np.maximum(wa, 0.02), 0, 255), np.asarray(acc)).astype(np.uint8))
    solid = A.point(lambda v: 255 if v > 200 else 0); out = Image.composite(rgb, acc, solid); out.putalpha(A); return out
S = 1024 # each cell is put together at twice its size
sheet = Image.new('RGBA', (1024, 1024))

fir = scan('fir_tree_01', 'twig_diff', 'twig_alpha')
T = [piece(fir, b) for b in [(50, 8, 112, 84), (168, 8, 250, 99), (78, 99, 165, 201), (163, 113, 250, 215)]]
c = Image.new('RGBA', (S, S)); mid = S // 2
for lap in range(2):
    n = 13
    for i in range(n):
        t = i / (n - 1); x = 30 + t * 760
        for side in (-1, 1):
            L = (1 - abs(t - 0.34) * 0.95) * 420 * (0.86 + random.random() * 0.28) * (0.82 if lap else 1)
            stamp(c, random.choice(T[1:]), (0.5, 0.97), (x, mid + side * 4), side * (1.02 - t * 0.5 + random.uniform(-0.14, 0.14) - lap * 0.28), L, (0.62 if not lap else 0.95) * (0.72 + 0.4 * t))
for q, L in ((0.0, 330), (0.16, 260), (-0.16, 260)): stamp(c, T[2], (0.5, 0.97), (700, mid), q, L, 1.1)
sheet.paste(cell(c).resize((512, 512), Image.LANCZOS), (0, 0))

shr = scan('shrub_01', 'Diffuse', 'Alpha')
L3 = [piece(shr, b) for b in [(112, 0, 178, 92), (50, 98, 122, 190), (180, 96, 238, 180)]]
c = Image.new('RGBA', (S, S)); tw = []
from PIL import ImageDraw
d = ImageDraw.Draw(c)
for i in range(34): # short twigs from all over the middle, pointing roughly outward
    a = i * 2.4; o = 260 * math.sqrt(random.random()); x, y = mid + math.cos(a) * o, mid + math.sin(a) * o
    a += random.uniform(-0.8, 0.8); l = min(random.uniform(140, 240), (490 - math.hypot(x + math.cos(a) * 200 - mid, y + math.sin(a) * 200 - mid)) + 200)
    if l > 60: tw.append((x, y, a, l)); d.line([(x, y), (x + math.cos(a) * l, y + math.sin(a) * l)], fill=(62, 52, 38, 255), width=4)
for lap in range(3):
    for x, y, a, l in random.sample(tw, len(tw)):
        if random.random() < 0.3: continue
        for t in [0.1 + 0.2 * j + random.uniform(-0.05, 0.05) for j in range(5)]:
            for side in (-1, 1):
                if random.random() < 0.5: continue
                stamp(c, random.choice(L3), (0.5, 0.98), (x + math.cos(a) * l * t, y + math.sin(a) * l * t), a + side * random.uniform(0.4, 1.15), random.uniform(50, 78), [0.5, 0.78, 1.08][lap] * random.uniform(0.85, 1.15), 0.4)
for x, y, a, l in tw: stamp(c, random.choice(L3), (0.5, 0.98), (x + math.cos(a) * l * 0.94, y + math.sin(a) * l * 0.94), a + random.uniform(-0.3, 0.3), 74, 1.12, 0.4)
sheet.paste(cell(c).resize((512, 512), Image.LANCZOS), (512, 0))

c = Image.new('RGBA', (S, S)); f = piece(scan('fern_02', 'Diffuse', 'Alpha'), (80, 4, 118, 198)); f = f.resize((int(f.width * 990 / f.height * 1.9), 990), Image.LANCZOS); c.alpha_composite(f, (256 - f.width // 2, 20))
b = piece(scan('weed_plant_02', 'Diffuse', 'Alpha'), (30, 118, 170, 200)).rotate(-68, Image.BICUBIC, expand=True); b = b.crop(b.getbbox()); k = min(990 / b.height, 480 / b.width); b = b.resize((int(b.width * k), int(b.height * k)), Image.LANCZOS)
half = Image.new('RGBA', (S, S)); half.alpha_composite(b, (768 - b.width // 2, 1010 - b.height))
o = cell(c); o.paste(cell(half).crop((512, 0, S, S)), (512, 0)); sheet.paste(o.resize((512, 512), Image.LANCZOS), (0, 512))

g = scan('grass_medium_01', 'Diffuse', 'Alpha', '4k')
for j, box in enumerate([(48, 192, 130, 232), (148, 192, 214, 226)]):
    q = g.crop([int(v * 16) for v in box]); q = q.crop(q.getbbox()); q = q.crop((0, 0, q.width, int(q.height * (0.80, 0.76)[j]))); q = q.resize((1000, 500), Image.LANCZOS); h = Image.new('RGBA', (S, 512)); h.alpha_composite(q, (12, 10))
    sheet.paste(cell(h).resize((512, 256), Image.LANCZOS), (512, 512 + j * 256))
sheet.save('public/surf/plants.webp', quality=86, method=6, exact=True); print(os.path.getsize('public/surf/plants.webp') // 1024, 'KB')
bg = Image.new('RGBA', sheet.size, (190, 60, 190, 255)); bg.alpha_composite(sheet); bg.convert('RGB').save(os.path.join(cache, 'plants_preview.png'))

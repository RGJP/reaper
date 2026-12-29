"""The camouflage, drawn from scratch: one square metre of cloth that tiles. blender --background --factory-startup --python camo.py -- OUT_FOLDER   (writes camo.npy, camoblack.npy and a picture of each)"""
import sys, os, time, numpy as np
N = 2048
SHARE = 1.0      # how much of the metre one tile shows
def noise(fx, fy, seed, warp=None):
    fx, fy = max(1, round(fx * SHARE)), max(1, round(fy * SHARE))
    r = np.random.default_rng(seed).random((fy, fx)).astype(np.float32); y, x = np.meshgrid(np.arange(N, dtype=np.float32) / N, np.arange(N, dtype=np.float32) / N, indexing='ij')
    if warp is not None: x, y = x + warp[0], y + warp[1]
    x, y = x * fx, y * fy; i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = x - i, y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); g = lambda a, b: r[(j + b) % fy, (i + a) % fx]
    return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v
def fbm(fx, fy, seed, warp=None, k=0.45): return (noise(fx, fy, seed, warp) + k * noise(fx * 2, fy * 2, seed + 1, warp) + k * k * noise(fx * 4, fy * 4, seed + 2, warp)) / (1 + k + k * k)
def edge(a, t, w=0.012): return np.clip((a - t) / w + 0.5, 0, 1)[..., None]
def top(a, share): return np.quantile(a[::8, ::8], 1 - share)
def make(P):
    c = {k: np.array(v, np.float32) / 255 for k, v in P.items()}; w = [(noise(26, 40, 90 + i) - 0.5) * 0.013 + (noise(70, 90, 94 + i) - 0.5) * 0.005 for i in (0, 1)]
    a, b = fbm(4, 7, 1), fbm(4, 7, 11); s = lambda x, lo, hi: np.clip((x - np.quantile(x, lo)) / (np.quantile(x, hi) - np.quantile(x, lo)), 0, 1)[..., None]
    img = c['tan'] * (1 - s(a, 0.35, 0.90)) + c['brown'] * s(a, 0.35, 0.90); g = s(b, 0.45, 0.95); img = img * (1 - g) + c['green'] * g                      # soft ground, one colour running into the next
    q = fbm(10, 26, 21, w); m = edge(q, top(q, 0.36)); f = s(fbm(5, 8, 25), 0.1, 0.9) * 0.45; img = img * (1 - m) + (c['olive'] * (1 - f) + img * f) * m
    q = fbm(12, 32, 31, w); m = edge(q, top(q, 0.15)); f = s(fbm(6, 9, 35), 0.2, 0.9) * 0.55; img = img * (1 - m) + (c['forest'] * (1 - f) + img * f) * m
    q = fbm(10, 25, 41, w); m = edge(q, top(q, 0.12)); f = s(fbm(6, 9, 45), 0.2, 0.9) * 0.55; img = img * (1 - m) + (c['earth'] * (1 - f) + img * f) * m
    q = fbm(22, 66, 51, w, 0.35) + 0.30 * noise(7, 13, 55); m = edge(q, top(q, 0.095)); img = img * (1 - m) + c['bark'] * m
    q = fbm(28, 74, 61, w, 0.30) + 0.38 * noise(6, 12, 65); m = edge(q, top(q, 0.080)); img = img * (1 - m) + c['cream'] * m
    q = fbm(52, 96, 71, w, 0.3) + 0.35 * noise(6, 12, 65); m = edge(q, top(q, 0.018)); return img * (1 - m) + c['cream'] * m
MULTI = dict(tan=(160, 146, 118), brown=(120, 101, 82), green=(110, 113, 84), olive=(134, 129, 92), forest=(88, 94, 68), earth=(104, 86, 68), bark=(66, 54, 46), cream=(192, 185, 158))
BLACK = dict(tan=(58, 58, 60), brown=(44, 44, 47), green=(40, 43, 44), olive=(64, 65, 66), forest=(33, 35, 37), earth=(50, 49, 50), bark=(18, 18, 20), cream=(92, 93, 94))
if __name__ == '__main__':
    import bpy; OUT = sys.argv[sys.argv.index('--') + 1]
    for n, p in (('camo', MULTI), ('camoblack', BLACK)):
        a = make(p).astype(np.float32); np.save(os.path.join(OUT, n + '.npy'), a); i = bpy.data.images.new(n, N, N); i.colorspace_settings.name = 'sRGB'; i.pixels.foreach_set(np.concatenate([a, np.ones_like(a[..., :1])], -1).ravel()); i.filepath_raw = os.path.join(OUT, n + '.png'); i.file_format = 'PNG'; i.save()

    # the same cloth for what the game still colours by itself (sleeves in the first person, the other friendly men): a tile of 1 / 1.9 m, as src/body.js lays it
    if len(sys.argv) > sys.argv.index('--') + 2: SHARE = 1 / 1.9; N = 1024; a = make(MULTI).astype(np.float32); i = bpy.data.images.new('g', N, N); i.pixels.foreach_set(np.concatenate([a, np.ones((N, N, 1), np.float32)], 2).ravel()); i.file_format = 'WEBP'; i.save(filepath=os.path.join(sys.argv[-1], 'surf', 'camo.webp'), quality=90)

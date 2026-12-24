"""The full moon in the night sky (public/surf/moon.webp), from NASA's map of it: the CGI Moon Kit of the Scientific
Visualization Studio, from photographs by the Lunar Reconnaissance Orbiter (public domain, svs.gsfc.nasa.gov/4720).

The side turned toward the earth, seen from far off with the sun right behind: a flat bright disc, hardly darker at its edge.
Get lroc_color_2k.jpg from there, then run from the repository: python scripts/bake_moon.py <that file>
"""
import sys
import numpy as np
from PIL import Image
N = 512; R = 0.985 # (pixels across, how much of that the disc takes up: the game knows it too, world.js)
m = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32) / 255; H, W = m.shape[:2]
S = N * 3; y, x = np.mgrid[0:S, 0:S]; x = ((x + 0.5) / S * 2 - 1) / R; y = (1 - (y + 0.5) / S * 2) / R; q = x * x + y * y; z = np.sqrt(np.clip(1 - q, 0, 1))
lat, lon = np.arcsin(np.clip(y / np.maximum(1, np.sqrt(q)), -1, 1)), np.arctan2(x, np.maximum(z, 1e-4))
u = (lon / (2 * np.pi) + 0.5) * W - 0.5; v = (0.5 - lat / np.pi) * H - 0.5
u0, v0 = np.floor(u).astype(int), np.clip(np.floor(v).astype(int), 0, H - 2); a, b = (u - u0)[..., None], np.clip(v - v0, 0, 1)[..., None]; P = lambda i, j: m[np.clip(j, 0, H - 1), i % W]
c = (P(u0, v0) * (1 - a) + P(u0 + 1, v0) * a) * (1 - b) + (P(u0, v0 + 1) * (1 - a) + P(u0 + 1, v0 + 1) * a) * b
g = c.mean(2); d = q < 1; lo, hi = np.percentile(g[d], [2, 99]); print('levels', lo, hi)
t = np.clip((g - lo) / (hi - lo), 0, 1.12)[..., None] # the seas grey, the highlands near white, as the eye has it
col = (0.40 + 0.56 * t) * (np.array([0.985, 0.99, 1.0]) * (1 - t) + np.array([1.0, 0.975, 0.93]) * t) * (0.86 + 0.14 * np.clip(z, 0, 1) ** 0.5)[..., None]
im = np.where(d[..., None], col, col[S // 2, S // 2] * 0 + 0.8)
Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).resize((N, N), Image.LANCZOS).save('public/surf/moon.webp', quality=88); print('ok')

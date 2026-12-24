"""Photographed clouds for the sky (public/surf/sky.webp), from two CC0 skies by Poly Haven (polyhaven.com).

The upper half of the sky, all the way round. Red: how much cloud (kloofendal_48d_partly_cloudy_puresky); green: how
brightly lit that cloud is; blue: a heavy overcast deck (overcast_soil_puresky). The sky's own colours, the sun and the
hour are the game's: only the shapes and shading of the clouds are taken.
Run from the repository: python scripts/bake_sky.py <cache folder>
"""
import io, json, os, sys, urllib.request
import numpy as np
from PIL import Image, ImageFilter
Image.MAX_IMAGE_PIXELS = None
cache = sys.argv[1]; W, H = 3072, 768
raw = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=300).read()
def sky(k):
    p = os.path.join(cache, k + '.jpg')
    if not os.path.exists(p):
        with open(p, 'wb') as f: f.write(raw(json.loads(raw(f'https://api.polyhaven.com/files/{k}'))['tonemapped']['url']))
    im = Image.open(p).convert('RGB'); return np.asarray(im.crop((0, 0, im.width, im.height // 2)).resize((W, H), Image.LANCZOS)).astype(np.float32) / 255
ss = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1))
a = sky('kloofendal_48d_partly_cloudy_puresky'); r, g, b = a[..., 0], a[..., 1], a[..., 2]
grey = 1 - (b - r) / np.maximum(b, 0.02); lum = a @ [0.2126, 0.7152, 0.0722]
# the sun itself is white too: take away the glare round the brightest point
soft = np.asarray(Image.fromarray((lum * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(30))); sy, sx = np.unravel_index(soft.argmax(), soft.shape)
y, x = np.mgrid[0:H, 0:W]; el, es = (1 - y / H) * np.pi / 2, (1 - sy / H) * np.pi / 2; da = (x - sx) / W * 2 * np.pi
ang = np.degrees(np.arccos(np.clip(np.sin(el) * np.sin(es) + np.cos(el) * np.cos(es) * np.cos(da), -1, 1)))
floor = 0.44 + 0.34 * np.exp(-(ang / 16) ** 2) + 0.16 * ss(0.12, 0.0, 1 - y / H) # clear sky is whiter there, and low down
cover = ss(floor, floor + 0.3, grey) * (1 - 0.95 * np.exp(-(ang / 7) ** 4))
lit = np.clip((lum - 0.35) / 0.62, 0, 1)
d = sky('overcast_soil_puresky') @ [0.2126, 0.7152, 0.0722]; bl = np.asarray(Image.fromarray((np.clip(d, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(90))).astype(np.float32) / 255
d = np.asarray(Image.fromarray((np.clip(d, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3.5))).astype(np.float32) / 255 # (its finest folds are the picture's own compression)
deck = np.clip(0.5 + (d - bl) * 1.7, 0, 1)
im = Image.fromarray((np.dstack([cover, lit, deck]) * 255 + 0.5).astype(np.uint8)); im.save('public/surf/sky.webp', quality=82, method=6); im.resize((1536, 384)).save(os.path.join(cache, 'sky_preview.png'))
# the deck again, small and alone (public/surf/deck.webp): packed with the other two, their edges come through in it
Image.fromarray((deck * 255 + 0.5).astype(np.uint8)).resize((1024, 256), Image.LANCZOS).convert('RGB').save('public/surf/deck.webp', quality=90, method=6)
print(os.path.getsize('public/surf/sky.webp') // 1024, 'KB; sun at', round(sx / W, 3), round(1 - sy / H, 3))

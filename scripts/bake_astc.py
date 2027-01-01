# The scanned surfaces and the plants' sheets once more, in the form a phone's graphics chip reads directly (ASTC, 6x6 or 5x5
# pixels to every 16 bytes): about a ninth of the memory, and of the traffic to it, of plain pixels, and nothing to unpack on
# loading. Run after bake_surfaces.py, bake_plants.py or bake_desert.py: it reads public/surf/*.webp.
#   pip install astc-encoder-py pillow numpy ; python scripts/bake_astc.py
# Each .astc file: its mip levels, the largest first; in each level all the layers, one after another. No header: how large
# and how many is known to the game (src/surface.js, src/flora.js).
import os, re, sys
import numpy as np
from PIL import Image
import astc_encoder as A

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); DIR = os.path.join(ROOT, 'public', 'surf')
src = open(os.path.join(ROOT, 'src', 'surfdata.js'), encoding='utf8').read()
count = lambda name: len(re.findall(r"\{ name:", src.split('export const %s = [' % name)[1].split('];')[0]))

def to_lin(v): v = v / 255; return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)
def to_srgb(v): return np.clip(np.where(v <= 0.0031308, v * 12.92, 1.055 * np.maximum(v, 0) ** (1 / 2.4) - 0.055), 0, 1) * 255

def levels(px, srgb): # halved in light, not in code values, as the graphics card would
    f = px.astype(np.float64); c = to_lin(f[..., :3]) if srgb else f[..., :3] / 255; f = np.concatenate([c, f[..., 3:] / 255], 2); out = []
    while True:
        out.append(np.round(np.concatenate([to_srgb(f[..., :3]) if srgb else f[..., :3] * 255, f[..., 3:] * 255], 2)).clip(0, 255).astype(np.uint8))
        h, w = f.shape[:2]
        if h == 1 and w == 1: return out
        if h > 1: f = (f[0:h // 2 * 2:2] + f[1:h // 2 * 2:2]) / 2
        if w > 1: f = (f[:, 0:w // 2 * 2:2] + f[:, 1:w // 2 * 2:2]) / 2

def bake(files, out, block, srgb):
    ctx = A.ASTCContext(A.ASTCConfig(A.ASTCProfile.LDR_SRGB if srgb else A.ASTCProfile.LDR, block, block, 1, 80), threads=2)
    sw = A.ASTCSwizzle.from_str('RGBA'); all_ = None; err = 0
    for f in files:
        px = np.asarray(Image.open(os.path.join(DIR, f)).convert('RGBA'))[::-1] # (upside down: a texture's rows run upward)
        L = levels(px, srgb); all_ = all_ or [[] for _ in L]
        for i, m in enumerate(L):
            im = A.ASTCImage(A.ASTCType.U8, m.shape[1], m.shape[0], 1, m.tobytes()); b = ctx.compress(im, sw); all_[i].append(b)
            if i == 0:
                back = A.ASTCImage(A.ASTCType.U8, m.shape[1], m.shape[0]); ctx.decompress(b, back, sw)
                err = max(err, float(np.sqrt(np.mean((np.frombuffer(back.data, np.uint8).reshape(m.shape).astype(float) - m)[..., :3] ** 2))))
    data = b''.join(b''.join(l) for l in all_); open(os.path.join(DIR, out), 'wb').write(data); print(out, len(files), 'layers', len(data), 'bytes, off by at most', round(err, 2), 'of 255', flush=True)

S, F = count('SURF'), count('FINE')
JOBS = {'s': ([f'{i}.webp' for i in range(S)], 's.astc', 6, True), 'sn': ([f'{i}n.webp' for i in range(S)], 'sn.astc', 5, False),
        'f': ([f'f{i}.webp' for i in range(F)], 'f.astc', 6, True), 'fn': ([f'f{i}n.webp' for i in range(F)], 'fn.astc', 5, False),
        'plants': (['plants.webp'], 'plants.astc', 5, True), 'desert': (['desert.webp'], 'desert.astc', 5, True),
        'op': (['op.webp'], 'op.astc', 6, True), 'opn': (['opn.webp'], 'opn.astc', 5, False), 'opb': (['opb.webp'], 'opb.astc', 6, True), 'opbn': (['opbn.webp'], 'opbn.astc', 5, False), **{'op_' + k: (['op_' + k + '.webp'], 'op_' + k + '.astc', 6, True) for k in ('tropic', 'aor2', 'aor1', 'alpine', 'ranger')}, 'dog': (['dog.webp'], 'dog.astc', 6, True), 'wolf': (['wolf.webp'], 'wolf.astc', 6, True)} # (the soldiers: scripts/blender/all.sh)
for k in sys.argv[1:] or JOBS: bake(*JOBS[k])

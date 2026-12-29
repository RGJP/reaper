"""Step 5d: the light man hung on the game's bones. blender --background --factory-startup --python pack.py -- OUT_FOLDER GAME_FOLDER
Writes surf/op.bin, op.webp (colour with the shade in the creases) and opn.webp (the fine relief). Bound as he was modelled, arms a little out: src/operator.js."""
import bpy, sys, os, json, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; OUT, TO = os.path.join(A[0], 'light'), os.path.join(A[1], 'surf'); Z = np.load(os.path.join(OUT, 'man.npz')); L = json.load(open(os.path.join(OUT, 'parts.json'))); names = [p['name'] for p in L]
B = dict(hips=0, torso=1, head=2, shL=3, elL=4, haL=5, shR=6, elR=7, haR=8, hpL=9, knL=10, anL=11, hpR=12, knR=13, anR=14, fiR=15)
ss = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1)); game = lambda v: np.c_[-v[:, 1], v[:, 2], -v[:, 0]]
def weights(v, i):
    """v in the game's axes: his right +x, up y, back +z"""
    W = np.zeros((len(v), 16)); x, y, z = v.T; a, R = np.abs(x), x > 0; n = i; put = lambda b, w: W.__setitem__((slice(None), B[b]), W[:, B[b]] + w); two = lambda b, w: (put(b + 'R', w * R), put(b + 'L', w * ~R))
    def legs(k):    # k: how much of it is leg; the knee and the ankle within that
        kn = ss(0.555, 0.425, y); an = ss(0.170, 0.095, y); two('hp', k * (1 - kn)); two('kn', k * kn * (1 - an)); two('an', k * kn * an)
    if n in HEAD: put('head', 1.0)
    elif names[n] == 'head': h = ss(1.575, 1.650, y); put('head', h); put('torso', 1 - h)
    elif names[n] == 'gaiter': h = ss(1.560, 1.665, y); put('head', h); put('torso', 1 - h)
    elif n == 38: h = ss(1.500, 1.660, y); put('head', h); put('torso', 1 - h)
    elif names[n] in ('shirt', 'cuffs_0', 'body'):
        wide = 0.012 + 0.045 * ss(1.36, 1.50, y); line = 0.182 + np.maximum(1.30 - y, 0) * 0.10; k = ss(-wide, wide, a - line); t = (a - 0.191) * np.sin(np.radians(17)) + (1.508 - y) * np.cos(np.radians(17)); e = ss(0.265, 0.395, t); hip = ss(1.150, 1.010, y)
        two('sh', k * (1 - e)); two('el', k * e); put('hips', (1 - k) * hip); put('torso', (1 - k) * (1 - hip))
    elif n in (15, 16): two('el', 1.0)
    elif n in (30, 31): two('hp', 1.0)
    elif n == 29: k = ss(1.000, 0.880, y); put('hips', 1 - k); two('hp', k)
    elif names[n] == 'pants': k = ss(0.990, 0.830, y); put('hips', 1 - k); legs(k)
    elif names[n].startswith(('boots', 'pads')): legs(1.0)
    elif 9 <= n <= 14: put('hips', 1.0)
    else: put('torso', 1.0)
    return W
HEAD = {i for i, m in enumerate(names) if i in (17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 28, 53, 54)}
v, f, nn, uv, part = game(Z['v']), Z['f'], game(Z['n']), Z['uv'].reshape(-1, 3, 2), Z['part']
use = ~np.isin(part, [i for i, m in enumerate(names) if m.startswith('gloves')]); f, uv, part = f[use], uv[use], part[use]     # (his hands stay those of the game for now: they are made round the grip of a gun)
key = np.c_[f.reshape(-1), np.repeat(part, 3), np.round(uv.reshape(-1, 2) * 65535)].astype(np.int64); _, first, idx = np.unique(key, axis=0, return_index=True, return_inverse=True); idx = idx.reshape(-1)
at = f.reshape(-1)[first]; pv, pn, pu, pp = v[at], nn[at], uv.reshape(-1, 2)[first], np.repeat(part, 3)[first]; W = np.zeros((len(at), 16))
for i in np.unique(pp): m = pp == i; W[m] = weights(pv[m], int(i))
o = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); assert q.min() >= 0
lens = game(Z['lv']); head = json.dumps(dict(nv=len(at), ni=len(idx), lv=len(lens), li=Z['lf'].size)).encode(); head += b' ' * (-len(head) % 4)
with open(os.path.join(TO, 'op.bin'), 'wb') as h:
    h.write(np.uint32(len(head)).tobytes() + head)
    for a, t in ((pv, 'f4'), (pn, 'f4'), (np.c_[pu[:, 0], pu[:, 1]], 'f4'), (o, 'u1'), (q, 'u1'), (idx, 'u4'), (lens, 'f4'), (Z['lf'], 'u4')): h.write(a.astype(t).tobytes())
def grow(a, m):   # colours carried out past the edge of each piece, so that none of the ground shows in the seams
    P = [(a * m[..., None], m.astype(np.float32))]
    while P[-1][0].shape[0] > 1: c, k = P[-1]; s = c.shape[0] // 2; P.append((c.reshape(s, 2, s, 2, 3).sum((1, 3)), k.reshape(s, 2, s, 2).sum((1, 3))))
    r = P[-1][0] / np.maximum(P[-1][1], 1e-6)[..., None]
    for c, k in P[-2::-1]: r = r.repeat(2, 0).repeat(2, 1); r = np.where(k[..., None] > 0, c / np.maximum(k, 1e-6)[..., None], r)
    return r
def save(a, name, q): N = a.shape[0]; im = bpy.data.images.new(name, N, N, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(np.dstack([a, np.ones((N, N))]).astype(np.float32).ravel()); im.file_format = 'WEBP'; im.save(filepath=os.path.join(TO, name + '.webp'), quality=q)
C, M, S = (np.load(os.path.join(OUT, k + '.npy')) for k in ('colour', 'normal', 'shade')); mask = (S[..., 3] > 0.5) & (C[..., 3] > 0.5)
c = C[..., :3] * (0.30 + 0.70 * np.clip(S[..., :1] * 1.12, 0, 1)); c = np.where(c > 0.0031308, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055, c * 12.92); save(np.clip(grow(c, mask), 0, 1), 'op', 92); save(np.clip(grow(M[..., :3], mask), 0, 1), 'opn', 92)
print('packed', len(idx) // 3, 'triangles', len(at), 'corners; picture used', round(float(mask.mean()), 2), {n: os.path.getsize(os.path.join(TO, n)) // 1024 for n in ('op.bin', 'op.webp', 'opn.webp')})

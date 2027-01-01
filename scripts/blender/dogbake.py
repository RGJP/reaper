"""The thinned dog coloured, given bones and packed for the game. blender --background --factory-startup --python dogbake.py -- OUT_FOLDER GAME_PUBLIC [size]
Writes surf/dog.bin and surf/dog.webp. The coat is worked out for each point of the picture from where it is on him, hair by hair along the way it grows, so it has no seams."""
import bpy, sys, os, json, gzip, math, time, numpy as np
from mathutils import Vector; from mathutils.bvhtree import BVHTree
A = sys.argv[sys.argv.index('--') + 1:]; WOLF = bool(os.environ.get('WOLF')); NAME = 'wolf' if WOLF else 'dog'; OUT = os.path.join(A[0], 'dogparts'); TO = os.path.join(A[1], 'surf'); N = int(A[2]) if len(A) > 2 else 2048; T0 = time.time(); say = lambda *a: print('dogbake', *a, round(time.time() - T0, 1), flush=True)
L = json.load(open(os.path.join(OUT, 'parts.json'))); names = [p['name'] for p in L]; V, F, Q, n = [], [], [], 0
for i in range(len(L)):
    v, f = np.fromfile(f'{OUT}/{i}.lv', np.float32).reshape(-1, 3), np.fromfile(f'{OUT}/{i}.lf', np.int32).reshape(-1, 3); V.append(v); F.append(f + n); Q.append(np.full(len(f), i)); n += len(v)
V, F, Q = map(np.concatenate, (V, F, Q)); tree = BVHTree.FromPolygons([Vector(q) for q in V.tolist()], F.tolist())
VP = np.zeros(len(V), int); VP[F.ravel()] = np.repeat(Q, 3)
fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); VN = np.zeros_like(V)
for k in range(3): np.add.at(VN, F[:, k], fn)
VN /= np.maximum(np.linalg.norm(VN, axis=1), 1e-12)[:, None]
if WOLF:      # the lie of the skin as it was before it was thinned: with fewer corners he still looks round
    nb = 0
    for i in range(len(L)):
        a_, n_, b_ = (np.fromfile(f'{OUT}/{i}.{e_}', np.float32).reshape(-1, 3) for e_ in ('v', 'n', 'lv')); d_ = {q.tobytes(): j for j, q in enumerate(a_)}; VN[nb:nb + len(b_)] = n_[[d_[q.tobytes()] for q in b_]]; nb += len(b_)
# the coat under the harness is never seen: out with it, but for a margin
saddle = names.index('saddle') if not WOLF else -1; solid = np.isin(Q, [saddle]); st = BVHTree.FromPolygons([Vector(q) for q in V.tolist()], F[solid].tolist())
hid = np.zeros(len(V), bool)
for i in [] if WOLF else np.where(VP == names.index('fur'))[0]:
    if -0.18 < V[i, 1] < 0.07 and V[i, 2] > 0.45: hid[i] = st.ray_cast(Vector(V[i] + VN[i] * 0.0002), Vector(VN[i]), 0.02)[0] is not None
# the inner side of the saddle too
keep = ~hid[F].all(1); mid = V[F].mean(1); u = fn / np.maximum(np.linalg.norm(fn, axis=1), 1e-12)[:, None]
for t in np.where(np.isin(Q, [names.index(k) for k in ('breast', 'girth', 'breastWeb', 'bind', 'molle', 'patch', 'buckle') if k in names]))[0]:
    if all(tree.ray_cast(Vector(V[c] * 0.92 + mid[t] * 0.08 + u[t] * 0.0003), Vector(u[t]), 0.004)[0] is not None for c in F[t]) and tree.ray_cast(Vector(mid[t] + u[t] * 0.0003), Vector(u[t]), 0.004)[0] is not None: keep[t] = False
F, Q = F[keep], Q[keep]; say('kept', len(F), 'of', len(keep))
# shade in the hollows, for each corner
g = np.random.default_rng(1); D = g.normal(size=(56, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; AO = np.ones(len(V)); used = np.unique(F)
for i in used:
    d = D * np.sign(D @ VN[i])[:, None]; w = d @ VN[i]; o = Vector(V[i] + VN[i] * 0.0015); hit = 0.0
    for q, c in zip(d, w):
        if c < 0.06: continue
        h = tree.ray_cast(o, Vector(q), 0.20)
        if h[0] is not None: hit += c * (1 - h[3] / 0.20) ** 0.5
    AO[i] = 1 - hit / max(w.sum(), 1e-6) if np.isfinite(hit) else 1
say('shade')
me = bpy.data.meshes.new('low'); me.from_pydata(V.tolist(), [], F.tolist()); me.update(); o = bpy.data.objects.new('low', me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=0.0, area_weight=0.3); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.object.mode_set(mode='OBJECT')
uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
head = (Q != saddle) & ((-V[F].mean(1)[:, 1] > 0.40) & (V[F].mean(1)[:, 2] > 0.58)); say('span', np.ptp(uv.reshape(-1, 2), axis=0).round(2))
lab = np.arange(len(F)); link = {}      # pieces: triangles that share an edge in the picture
def root(i):
    while lab[i] != i: lab[i] = lab[lab[i]]; i = lab[i]
    return i
kv = np.round(uv * 40000).astype(np.int64)
for t in range(len(F)):
    for j in range(3): k = (F[t, j], *kv[t, j]); (link.__setitem__(k, t) if k not in link else lab.__setitem__(root(t), root(link[k])))
lab = np.array([root(i) for i in range(len(F))]); ids, lab = np.unique(lab, return_inverse=True); area3 = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); e1, e2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; area2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]); a3, a2 = np.bincount(lab, area3), np.bincount(lab, area2)
hd_ = np.bincount(lab, head * area3) > 0.5 * a3; k = np.sqrt(a3 / np.maximum(a2, 1e-12)) * np.where(hd_, 2.3 if WOLF else 1.8, 1.0); eye_ = np.bincount(lab, (Q == names.index('eye')) * 1.0) > 0; k = np.where(a3 < 1e-9, 0, np.minimum(k, np.median(k[a3 > 1e-7]) * 3)); k = np.where(eye_ & WOLF, k * 2.2, k); uv *= k[lab][:, None, None]; tiny = np.bincount(lab) * 0
# each piece turned to lie flat, then set in rows, tallest first
box_ = []
for i in range(len(ids)):
    m = lab == i; q = uv[m].reshape(-1, 2); best = None
    for a_ in np.radians(np.arange(0, 90, 6)): c_, s_ = np.cos(a_), np.sin(a_); w_ = q @ np.array([[c_, -s_], [s_, c_]]); d_ = np.ptp(w_, axis=0); best = (d_[0] * d_[1], w_, d_) if best is None or d_[0] * d_[1] < best[0] else best
    w_, d_ = best[1], best[2]; w_ = w_[:, ::-1] if d_[1] > d_[0] else w_; w_ = w_ - w_.min(0); uv[m] = w_.reshape(-1, 3, 2); box_.append(np.ptp(w_, axis=0))
box_ = np.array(box_); order = np.argsort(-box_[:, 1])
def rows_(sc):      # a skyline: each piece goes where it can lie lowest
    g_ = 3.0 / N; M = 512; sky = np.zeros(M); at_ = np.zeros((len(ids), 2)); 
    for i in order:
        w_, h_ = box_[i] * sc + g_; n_ = max(1, int(np.ceil(w_ * M)))
        if n_ > M: return None
        y = np.lib.stride_tricks.sliding_window_view(sky, n_).max(1); j = int(np.argmin(y))
        if y[j] + h_ > 1: return None
        at_[i] = (j / M + g_ / 2, y[j] + g_ / 2); sky[j:j + n_] = y[j] + h_
    return at_
lo_, hi_ = 0.0, 1 / np.sqrt((box_[:, 0] * box_[:, 1]).sum())
for _ in range(12): md = (lo_ + hi_) / 2; ok = rows_(md) is not None; lo_, hi_ = (md, hi_) if ok else (lo_, md)
uv = uv * lo_ + rows_(lo_)[lab][:, None, :]; say('pieces', len(ids))
uv = np.clip(uv, 0, 1).astype(np.float32)
# which place on him each point of the picture shows
TI = np.full((N, N), -1, np.int32); BA = np.zeros((N, N, 3), np.float32)
for t, q in enumerate(uv * N):
    a, b, c = q; lo = np.maximum(np.floor(q.min(0) - 1), 0).astype(int); hi = np.minimum(np.ceil(q.max(0) + 1), N).astype(int); d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if abs(d) < 1e-9: continue
    x, y = np.arange(lo[0], hi[0]) + 0.5, (np.arange(lo[1], hi[1]) + 0.5)[:, None]; w1 = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d; w2 = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; w0 = 1 - w1 - w2; L1, L2, L0 = (np.linalg.norm(e_) / abs(d) for e_ in (c - a, b - a, c - b)); m = (w0 > -1.0 * L0) & (w1 > -1.0 * L1) & (w2 > -1.0 * L2)      # (out to one point past its edges, so that slivers are painted too)
    s = np.s_[lo[1]:hi[1], lo[0]:hi[0]]; inside = (w0 >= 0) & (w1 >= 0) & (w2 >= 0); m &= inside | (TI[s] < 0); TI[s][m] = t; W_ = np.clip(np.stack(np.broadcast_arrays(w0, w1, w2), -1), 0, 1); BA[s][m] = (W_ / W_.sum(-1, keepdims=True))[m]
on = TI >= 0; ti = TI[on]; ba = BA[on]; P = (V[F[ti]] * ba[..., None]).sum(1); NN = (VN[F[ti]] * ba[..., None]).sum(1); NN /= np.maximum(np.linalg.norm(NN, axis=1), 1e-9)[:, None]; ao = (AO[F[ti]] * ba).sum(1); part = Q[ti]; say('points', len(P), 'picture filled', round(on.mean(), 2))
R3 = g.random((64, 64, 64)).astype(np.float32)
def noise(p, cell, seed=0):
    q = p / cell + 1000.37 + seed * 7.31; i = np.floor(q).astype(np.int32); f = (q - i).astype(np.float32); f = f * f * (3 - 2 * f); i &= 63; j = (i + 1) & 63; r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + R3[(j if a else i)[:, 0], (j if b else i)[:, 1], (j if c else i)[:, 2]] * (f[:, 0] if a else 1 - f[:, 0]) * (f[:, 1] if b else 1 - f[:, 1]) * (f[:, 2] if c else 1 - f[:, 2])
    return r
if WOLF:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shapes import almond, eye_frame
    EYE = np.array(json.load(open(os.path.join(OUT, 'eye.json'))))
    def eye_at(v):
        """where each point is as seen from the middle of the eye on its side: degrees out and up, and how far"""
        a, u, w = eye_frame(); q = np.c_[np.abs(v[:, 0]), v[:, 1], v[:, 2]] - EYE; d = np.linalg.norm(q, axis=1); q = q / np.maximum(d, 1e-6)[:, None]; return a, u, w, np.degrees(np.arctan2(q @ u, q @ a)), np.degrees(np.arcsin(np.clip(q @ w, -1, 1))), d
ss = lambda a, b, x: (lambda k: k * k * (3 - 2 * k))(np.clip((x - a) / (b - a), 0, 1)); C = np.zeros((len(P), 3), np.float32); col = lambda *c: np.array(c, np.float32) / 255; mix = lambda a, b, k: a + (b - a) * k[:, None]; is_ = lambda *k: np.isin(part, [names.index(q) for q in k if q in names])
hair = is_('fur', 'ears', 'tail', 'lids'); p, m = P[hair], NN[hair]; x, f, z = np.abs(p[:, 0]), -p[:, 1], p[:, 2]; ear = is_('ears')[hair]
# which way it grows
neck = ss(0.22, 0.32, f) * ss(0.44, 0.50, z); hd = ss(0.36, 0.41, f) * ss(0.60, 0.66, z); leg = ss(0.40, 0.30, z); tail = is_('tail')[hair] * 1.0
d = np.stack([0 * f, -1.0 + 0.4 * neck, -0.28 - 0.5 * neck], -1); d = mix(d, np.array([0, -1, 0.30]), hd); d = mix(d, np.array([0, -0.18, -1.0]), leg); d = mix(d, np.array([0, -0.3, -1.0]), tail); d[ear] = (0, -0.1, 1.0); d = d @ np.diag([1, 1, 1.0]); d = np.stack([d[:, 0], -d[:, 1], d[:, 2]], -1)
d += 0.55 * (np.stack([noise(p, 0.035, k) for k in (1, 2, 3)], -1) - 0.5); d -= m * (d * m).sum(1)[:, None]; d /= np.maximum(np.linalg.norm(d, axis=1), 1e-6)[:, None]
long_ = 0.0045 + 0.0065 * (1 - hd) * (1 - 0.5 * leg) + 0.006 * tail; long_ = long_ * (1 + 0.9 * WOLF * (1 - hd)); st = sum(noise(p + d * (long_ * k)[:, None], 0.00095, 4) for k in np.linspace(-1, 1, 9)) / 9; st = np.clip((st - 0.5) * 4.6 + 0.5, 0, 1)
lock = sum(noise(p + d * (long_ * 2.2 * k)[:, None], 0.0050, 9) for k in np.linspace(-1, 1, 5)) / 5; lock = np.clip((lock - 0.5) * 3.0 + 0.5, 0, 1)
if WOLF:
    lock = sum(noise(p + d * 0.050 * k, 0.0046, 9) for k in np.linspace(-1, 1, 45)) / 45; lock = np.clip((lock - 0.5) * 5.6 + 0.5, 0, 1); st = sum(noise(p + d * (long_ * k)[:, None], 0.00095, 4) for k in np.linspace(-1, 1, 61)) / 61; st = np.clip((st - 0.5) / max(float(st.std()), 1e-6) * 0.25 + 0.5, 0, 1)      # (long locks, drawn out along the way they lie)
big = noise(p, 0.06, 5) * 0.6 + noise(p, 0.025, 6) * 0.4; say('hairs')
FAWN, DEEP, CREAM, BLACK = col(170, 122, 76), col(134, 88, 52), col(204, 174, 132), col(32, 28, 26)
c = mix(np.broadcast_to(FAWN, p.shape), DEEP, np.clip(ss(0.36, 0.60, z) * 0.75 + (big - 0.5) * 0.7, 0, 1) * (1 - leg)); torso = (f > -0.34) & (f < 0.36)
pale = np.maximum.reduce([ss(0.395, 0.340, z) * ss(0.080, 0.045, x) * (z > 0.27) * (f < 0.25), 0.75 * leg * ss(0.075, 0.055, x) * (1 - tail), 0.8 * ss(0.30, 0.345, f) * ss(0.50, 0.44, z) * ss(0.06, 0.02, x), 0.75 * ss(-0.285, -0.315, f) * ss(0.30, 0.38, z) * ss(0.02, 0.045, x)]); c = mix(c, CREAM, np.clip(pale + (lock - 0.5) * 0.3 * (pale > 0.05), 0, 1))
# black: the tips of the hair along the back and shoulders, the mask, the ears, the end of the tail, pencil strokes on the toes
zz = z + 0.10 * (big - 0.5) + 0.03 * (lock - 0.5); over = 0.62 * ss(0.44, 0.61, zz) * (1 - hd) + 0.35 * ss(0.40, 0.52, z) * ss(0.02, 0.20, f) * (1 - hd); over = over * (0.88 - 0.50 * neck) + 0.06 * neck; over = over * (0.72 + 0.9 * (big - 0.25)); over = np.maximum(over, tail * (0.30 + 0.25 * ss(0.012, -0.012, f + 0.300 + 0.6 * (0.545 - z)) + 0.62 * ss(0.30, 0.19, z + 0.02 * (big - 0.5))))
rag = 0.030 * (lock - 0.5) + 0.022 * (st - 0.5) + 0.030 * (big - 0.5); mask = np.maximum.reduce([ss(0.462, 0.492, f + (0.735 - z) * 0.35 + rag), 0.95 * np.exp(-(((f - 0.487) / 0.026) ** 2 + ((z - 0.755) / 0.020) ** 2)), 0.85 * ss(0.682, 0.655, z + rag) * ss(0.38, 0.43, f), 0.55 * ss(0.030, 0.008, x) * ss(0.755, 0.775, z) * ss(0.42, 0.46, f)]) * hd
toe = ss(0.050, 0.030, z) * 0.75 * np.exp(-(((x * 1000 - np.where(f > 0, 73, 64)) % 12.6 - 6.3) / 1.6) ** 2); k = np.clip(np.maximum(over, 0) + (st - 0.5) * 0.9 * (over > 0.02) + (lock - 0.5) * 0.6 * (over > 0.02), 0, 0.92); k = np.maximum.reduce([k * (1 - mask), np.clip(mask * 1.15 + (st - 0.5) * 0.35 * (mask > 0.03), 0, 1), toe])
inner = ear & ((m * np.stack([0.55 * np.sign(p[:, 0]), np.full(len(p), -0.83), 0 * z], -1)).sum(1) > 0.25); k[ear] = np.clip(0.80 + 0.2 * st[ear] - 0.35 * ss(0.84, 0.78, z[ear]), 0, 1); c = mix(c, BLACK, k); c[inner] = mix(c[inner], col(120, 92, 78), 0.62 * ss(0.885, 0.84, z[inner]))
sock = np.sqrt((x - 0.0325) ** 2 + (f - 0.4885) ** 2 + (z - 0.7560) ** 2); c = mix(c, col(12, 10, 10), ss(0.0165, 0.0130, sock) * hd * (not WOLF))
crown = hd * ss(0.45, 0.40, f) * (1 - mask); c = mix(c, c * 0.62, np.clip(crown * (0.15 + 0.9 * (0.6 - st) + 0.5 * ss(0.03, 0.0, x)), 0, 1)); c = c * (0.62 + 0.56 * st + 0.22 * (lock - 0.5))[:, None]
if WOLF:      # grey: each long hair banded pale and black, the pale under-coat showing between the locks; cream below; rust on ears, nose and legs
    PALE, GREY, TAN, RUST, DARK = col(214, 203, 184), col(146, 138, 126), col(178, 152, 118), col(162, 112, 72), col(44, 40, 38); body_ = (1 - hd) * (1 - tail)
    zz = z + 0.07 * (big - 0.5) + 0.05 * (lock - 0.5); c = mix(np.broadcast_to(PALE, p.shape), TAN, 0.62 * ss(0.30, 0.46, zz) * (1 - 0.7 * neck) + 0.30 * leg * ss(0.045, 0.085, x + 0.02 * (big - 0.5))); c = mix(c, GREY, 0.85 * ss(0.44, 0.56, zz) * body_)
    # the dark tips: a saddle from the shoulders back, in ragged bars down behind the shoulder and round the mane
    bars = 0.5 + 0.5 * np.sin((f * 0.8 + z * 0.9) * 62 + 6 * (big - 0.5) + 3 * (lock - 0.5)); over = ss(0.47, 0.62, zz) * (0.62 + 0.30 * ss(0.25, 0.05, f)) + 0.42 * bars * ss(0.40, 0.52, zz) * ss(0.02, 0.12, f) * ss(0.44, 0.34, f); nape = ss(0.24, 0.37, f) * ss(0.50, 0.58, z); over = over * (1 - 0.62 * nape) * (1 - 0.8 * ss(0.30, 0.36, f + (0.60 - z) * 0.55)); c = mix(c, mix(np.broadcast_to(GREY, p.shape), PALE, 0.25 + 0.55 * ss(0.66, 0.60, z)), 0.8 * nape * body_)      # (greyer towards the head, pale at the throat)
    k = np.clip(over * (0.30 + 1.0 * (1 - lock)) * (0.72 + 0.56 * (1 - st)), 0, 0.86) * body_; c = mix(c, DARK, k); c = mix(c, PALE, 0.35 * body_ * ss(0.62, 0.9, lock) * ss(0.40, 0.50, zz))
    c = mix(c, DARK, 0.45 * leg * (f > 0) * ss(0.018, 0.0, np.abs(f - 0.192 - 0.04 * (z - 0.2))) * ss(0.10, 0.16, z) * (0.4 + 0.8 * st))      # the faint line down the front of the forelegs
    # the tail: grey-tan over pale, a dark patch on top near its root, the last quarter black
    t_ = np.clip((0.560 - z) / 0.39, 0, 1); c = mix(c, mix(np.broadcast_to(TAN, p.shape), GREY, 0.6 * np.ones(len(p))), 0.75 * tail); c = mix(c, DARK, tail * np.clip(0.95 * ss(0.70, 0.86, t_ + 0.10 * (big - 0.5) + 0.06 * (lock - 0.5)) + 0.5 * np.exp(-((t_ - 0.22) / 0.07) ** 2) + 0.42 * (1 - lock) * (0.4 + st), 0, 0.95))
    # the head: grizzled crown and brow, rust down the bridge, white cheeks, lips and chin, a dark line from the corner of the eye
    roof_ = 0.735 + 0.40 * (0.47 - f); up_ = ss(0.000, 0.030, z - roof_ + 0.012 * (big - 0.5)); crown = ss(0.505, 0.470, f); h_ = mix(mix(np.broadcast_to(col(222, 212, 196), p.shape), GREY, 0.55 * ss(0.420, 0.375, f) + 0.25 * (1 - lock)), RUST, 0.62 * up_ * (1 - crown) * ss(0.030, 0.014, x)); h_ = mix(h_, GREY * 0.93, np.clip(up_ * crown + 0.5 * up_ * (1 - crown) * ss(0.012, 0.022, x), 0, 1)); h_ = mix(h_, DARK, np.clip(up_ * crown * (0.18 + 0.55 * (1 - st)) + 0.18 * np.exp(-(((f - 0.455) / 0.018) ** 2 + ((z - 0.752) / 0.006) ** 2)) + 0.5 * np.exp(-(((f - 0.398) / 0.016) ** 2 + ((z - 0.690) / 0.05) ** 2)) * (1 - lock), 0, 0.85))
    h_ = mix(h_, col(236, 228, 214), 0.7 * np.exp(-(((f - 0.497) / 0.010) ** 2 + ((z - 0.772) / 0.006) ** 2 + ((x - 0.030) / 0.010) ** 2))); c = mix(c, h_, hd)
    c[ear] = mix(np.broadcast_to(mix(RUST[None], GREY[None], np.array([0.45]))[0], p[ear].shape), DARK, np.clip(0.9 * ss(0.858, 0.885, z[ear]) + 0.35 * (1 - st[ear]), 0, 0.8)); c[inner] = mix(np.broadcast_to(col(246, 238, 224), p[inner].shape), col(120, 96, 84), 0.45 * ss(0.825, 0.800, z[inner]) * (0.5 + 0.5 * st[inner]))
    c = mix(c, col(26, 23, 23), hd * np.maximum(0.45 * ss(0.0045, 0.0015, np.abs(z - (0.690 - (f - 0.572) * 0.35))) * ss(0.515, 0.555, f), 0.95 * ss(0.595, 0.600, f + 0.002 * (st - 0.5)) * ss(0.697, 0.701, z))); c = mix(c, DARK, 0.6 * toe); c = c * (0.66 + 0.50 * st + 0.24 * (lock - 0.5))[:, None]
    # round the eye: a thin black edge above, a slate one below, the inner corner drawn out dark towards the nose; pale fur over it
    a_, u_, w_, t, ph, rr = eye_at(p); hi, lo = almond(t); near = hd * ss(0.021, 0.015, rr) * ss(88, 66, np.abs(t)); over_ = np.maximum(ph - hi, lo - ph); low_ = ph < (hi + lo) / 2; corner = np.exp(-(np.maximum(np.abs(t + 60 - 0.25 * (ph + 12)) - 2, 0) / 4) ** 2) * ss(-46, -36, ph) * ss(0, -10, ph)
    c = mix(c, col(206, 192, 170), 0.30 * near * ss(6, 14, over_) * ~low_ * ss(50, 30, over_)); c = mix(c, col(64, 58, 64), 0.8 * near * low_ * ss(13, 7, over_)); c = mix(c, col(15, 13, 13), near * np.maximum(ss(5.0, 3.0, over_), 0.6 * corner))
# the inside of his mouth, his lips and pads
roof = 0.6605 - (f - 0.572) * 0.445; mouth = hd * (x < 0.036) * (f > 0.455) * (np.abs(z - roof) < 0.0165) * (np.abs(m[:, 2]) > 0.55) * ss(0.030, 0.022, x); c = mix(c, col(96, 40, 40), np.clip(mouth, 0, 1)); pad = (z < 0.006) & (m[:, 2] < -0.4); c[pad] = col(34, 30, 29)
lum = c.mean(1); C[hair] = c * (1 + 0.24 * ss(0.10, 0.30, lum))[:, None]      # (sunlit in the game he came out too dark)
im = bpy.data.images.load(os.path.join(A[1], 'surf', 'camo.webp')); im.colorspace_settings.name = 'Non-Color'; W = im.size[0]; cam = np.empty(W * W * 4, np.float32); im.pixels.foreach_get(cam); cam = cam.reshape(W, W, 4)[..., :3]
def cloth(q, m, add):
    a = np.where(np.abs(m[:, 2]) > 0.75, np.abs(q[:, 0]) + 0.62 - q[:, 2] * 0, q[:, 2]) ; s = np.where(q[:, 0] > 0, 0.0, 0.43); i = ((-q[:, 1] + s + add) * 1.45 * W).astype(int) % W; j = ((a + s) * 1.45 * W).astype(int) % W; return cam[j, i]
weave = lambda q, w=0.0016: 0.90 + 0.10 * np.sign(np.sin(q[:, 1] / w * 6.283)) * np.sign(np.sin((q[:, 2] + q[:, 0]) / w * 6.283)); dirt = lambda q: 0.86 + 0.28 * noise(q, 0.03, 11)
for ks, fnc in ((('saddle', 'breast'), lambda q, m: cloth(q, m, 0) * 0.96), (('molle',), lambda q, m: cloth(q, m, 0.31) * 0.90), (('bind',), lambda q, m: np.broadcast_to(col(92, 80, 58), q.shape)), (('patch',), lambda q, m: col(74, 66, 50) * (0.75 + 0.5 * noise(q, 0.0016, 3))[:, None]), (('girth', 'breastWeb'), lambda q, m: np.broadcast_to(col(44, 42, 38), q.shape)), (('handle',), lambda q, m: np.broadcast_to(col(46, 44, 40), q.shape))):
    w = is_(*ks); C[w] = fnc(P[w], NN[w]) * (weave(P[w]) * dirt(P[w]))[:, None]
for ks, v in ((('buckle',), (33, 33, 33)), (('ring',), (112, 112, 110)), (('strobe',), (62, 58, 46)), (('lens',), (24, 26, 30)), (('claws',), (30, 27, 25)), (('teethUp', 'teethLow'), (214, 204, 178))): w = is_(*ks); C[w] = col(*v) * dirt(P[w])[:, None]
w = is_('nose'); C[w] = (col(40, 37, 38) * (1 + WOLF * 0.9 * ss(0.1, 0.9, NN[w][:, 2]))[:, None]) * (0.7 + 0.6 * noise(P[w], 0.0011, 2))[:, None]; w = is_('tongue'); C[w] = col(186, 104, 108) * (0.86 + 0.2 * noise(P[w], 0.0012, 2) - 0.16 * np.exp(-(P[w][:, 0] / 0.0016) ** 2))[:, None]
if WOLF:      # the iris fills the opening: olive under the upper lid, amber below, fine threads running out from the pupil, a dark ring round it, and the light of the sky in it
    w = is_('eye'); _, _, _, t, ph, _ = eye_at(P[w]); r = np.degrees(np.arccos(np.clip(np.cos(np.radians(t)) * np.cos(np.radians(ph)), -1, 1))); an = np.arctan2(ph, t); N3 = lambda s_, k: noise(np.stack([np.cos(an) * s_, np.sin(an) * s_, r * k], -1), 1.0, 3)
    e = mix(np.broadcast_to(col(150, 134, 76), P[w].shape), col(222, 158, 66), ss(10, -16, ph + 8 * (N3(3, 0.1) - 0.5))); e = e * (0.72 + 0.56 * (0.6 * N3(16, 0.06) + 0.4 * N3(7, 0.12)))[:, None]; e = mix(e, col(120, 82, 36), 0.45 * ss(19, 12, r)); e = mix(e, col(24, 19, 14), ss(31, 37, r)); e = mix(e, col(7, 6, 6), ss(12.6, 10.8, r)); e = e * (1 - 0.50 * ss(8, 27, ph))[:, None]
    sd_ = np.sign(P[w][:, 0]); e = mix(e, col(232, 238, 246), 0.92 * ss(4.6, 2.9, np.hypot(t * sd_ - 5, (ph - 11) * 1.15))); e = mix(e, col(170, 186, 205), 0.20 * ss(13, 7, np.hypot((t * sd_ + 4) * 0.6, ph - 14)))
else: w = is_('eye'); q = P[w]; ax = np.stack([np.sign(q[:, 0]) * (0.55 if WOLF else 0.62), np.full(len(q), -0.83 if WOLF else -0.76), np.full(len(q), 0.04 if WOLF else 0.10)], -1); ax /= np.linalg.norm(ax, axis=1)[:, None]; rel = q - np.stack([np.sign(q[:, 0]) * 0.0318, np.full(len(q), -0.4875), np.full(len(q), 0.7556)], -1); rel /= np.maximum(np.linalg.norm(rel, axis=1), 1e-6)[:, None]; r = np.degrees(np.arccos(np.clip((rel * ax).sum(1), -1, 1))); e = mix(np.broadcast_to(col(204, 156, 64) if WOLF else col(66, 38, 20), q.shape), col(8, 7, 7), np.maximum(ss(14, 12, r), 0.9 * ss(38, 45, r)) if WOLF else np.maximum(ss(27, 21, r), ss(42, 49, r))); hl = np.stack([0 * r, 0 * r - 0.0, 0 * r], -1); C[w] = e
if WOLF: h_i = np.where(hair)[0][inner]; ao[h_i] = 1.0      # (the pale fur in his ears catches the light)
if WOLF: h_i = np.where(hair)[0][near > 0.3]; ao[h_i] = np.maximum(ao[h_i], 0.72 * ss(0.3, 0.8, near[near > 0.3]))
C *= (0.34 + 0.66 * np.clip(ao * 1.15, 0, 1))[:, None]; C[is_('eye')] = e
pic = np.zeros((N, N, 3), np.float32); pic[on] = np.clip(C, 0, 1)
P2 = [(pic * on[..., None], on.astype(np.float32))]
while P2[-1][0].shape[0] > 1: a, b = P2[-1]; s = a.shape[0] // 2; P2.append((a.reshape(s, 2, s, 2, 3).sum((1, 3)), b.reshape(s, 2, s, 2).sum((1, 3))))
r = P2[-1][0] / P2[-1][1][..., None]
for a, b in P2[-2::-1]: r = r.repeat(2, 0).repeat(2, 1); r = np.where(b[..., None] > 0, a / np.maximum(b, 1e-6)[..., None], r)
i = bpy.data.images.new(NAME, N, N, alpha=False); i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.dstack([r, np.ones((N, N))]).astype(np.float32).ravel()); i.file_format = 'WEBP'; i.save(filepath=os.path.join(TO, NAME + '.webp'), quality=88); say('coloured')
# ---------------- bones ---------------- (name, hangs on, x out, f forward, z up; those of a leg once for each side: L his left)
B = [('loin', None, 0, -0.040, 0.545), ('pelvis', 'loin', 0, -0.130, 0.545), ('chest', 'loin', 0, 0.030, 0.545), ('neck', 'chest', 0, 0.235, 0.545), ('neck2', 'neck', 0, 0.310, 0.640), ('head', 'neck2', 0, 0.385, 0.715), ('jaw', 'head', 0, 0.430, 0.695), ('tongue', 'jaw', 0, 0.500, 0.655),
     ('tail1', 'pelvis', 0, -0.295, 0.548), ('tail2', 'tail1', 0, -0.355, 0.445), ('tail3', 'tail2', 0, -0.385, 0.340), ('tail4', 'tail3', 0, -0.405, 0.245)]
for s in 'LR':
    k = 1 if s == 'L' else -1
    B += [('ear' + s, 'head', 0.040 * k, 0.390, 0.775), ('sc' + s, 'chest', 0.050 * k, 0.185, 0.575), ('hu' + s, 'sc' + s, 0.070 * k, 0.285, 0.445), ('fo' + s, 'hu' + s, 0.080 * k, 0.155, 0.338), ('ca' + s, 'fo' + s, 0.075 * k, 0.174, 0.128), ('tf' + s, 'ca' + s, 0.073 * k, 0.200, 0.040),
          ('fe' + s, 'pelvis', 0.062 * k, -0.235, 0.490), ('ti' + s, 'fe' + s, 0.074 * k, -0.172, 0.315), ('me' + s, 'ti' + s, 0.066 * k, -0.302, 0.170), ('th' + s, 'me' + s, 0.064 * k, -0.287, 0.042)]
I = {b[0]: i for i, b in enumerate(B)}; J = {b[0]: np.array(b[2:]) for b in B}
def weights(v, pn):
    W = np.zeros((len(v), len(B))); x, f, z = v[:, 0], -v[:, 1], v[:, 2]; a = np.abs(x); lft = x > 0
    def put(b, w, m=slice(None)): W[m, I[b]] += w
    def split(lo, mid, hi, wide):      # how far past joint `mid` along lo > mid > hi, by the plane that halves the bend
        A_, M_, H_ = (J[k] + 0 if isinstance(k, str) else np.array(k) for k in (lo, mid, hi)); n1 = (M_ - A_)[1:]; n2 = (H_ - M_)[1:]; q = n1 / np.linalg.norm(n1) + n2 / np.linalg.norm(n2); q /= np.linalg.norm(q); t = (f - M_[1]) * q[0] + (z - M_[2]) * q[1]; return ss(-wide, wide, t)
    if pn in ('eye', 'nose', 'teethUp', 'lids'): put('head', 1.0); return W
    if pn == 'teethLow': put('jaw', 1.0); return W
    if pn == 'tongue': k = ss(0.50, 0.57, f); put('jaw', 1 - k); put('tongue', k); return W
    if pn == 'ears': k = ss(0.755, 0.785, z); put('earL', k * lft); put('earR', k * ~lft); put('head', 1 - k); return W
    if pn == 'tail': k1, k2, k3, k4 = ss(0.558, 0.515, z), ss(0.470, 0.420, z), ss(0.365, 0.315, z), ss(0.265, 0.225, z); put('pelvis', 1 - k1); put('tail1', k1 * (1 - k2)); put('tail2', k1 * k2 * (1 - k3)); put('tail3', k1 * k3 * (1 - k4)); put('tail4', k1 * k4); return W
    if pn not in ('fur', 'claws'): put('chest', 1.0) if pn not in ('saddle', 'bind') else (lambda k: (put('chest', 1 - k), put('loin', k)))(0.35 * ss(0.0, -0.09, f)); return W
    pel, che = ss(-0.07, -0.19, f), ss(-0.05, 0.07, f); t = (f - 0.235) * 0.62 + (z - 0.545) * 0.78; n1 = ss(-0.035, 0.065, t) * ss(0.40, 0.47, z + (f - 0.25) * 0.0) * ss(0.16, 0.24, f + (z - 0.545) * 0.35); t2 = (f - 0.310) * 0.62 + (z - 0.640) * 0.78; n2 = ss(-0.05, 0.05, t2); t3 = (f - 0.385) * 0.80 + (z - 0.700) * 0.45; h = ss(-0.045, 0.035, t3)
    fl = ss(0.470, 0.350, z) * ss(0.030, 0.060, a) * ss(0.055, 0.110, f) * ss(0.33, 0.29, f); fl = np.where((z < 0.325) & (f > 0.05) & (a > 0.030), 1.0, fl); fl = np.where(z < 0.29, (f > 0) * 1.0, fl)
    sc = 0.60 * ss(0.10, 0.15, f) * ss(0.30, 0.25, f) * ss(0.02, 0.05, a) * ss(0.60, 0.50, z) * (1 - fl)
    axis = -0.235 + 0.0 * z; hl = ss(0.540, 0.400, z) * ss(0.012, 0.045, a) * ss(-0.085, -0.150, f + 0.35 * np.maximum(0.40 - z, 0) * 0 ); hl = np.where((z < 0.36) & (f < -0.10) & (a > 0.02), np.maximum(hl, ss(0.40, 0.345, z)), hl); hl = np.where((z < 0.31) & (f < 0), 1.0, hl); tail = np.zeros(len(v))
    hl *= 1 - tail; body = np.clip(1 - fl - sc - hl - tail, 0, 1)
    nk = n1 * (1 - h); H = n1 * h; put('head', body * H); put('neck2', body * nk * n2); put('neck', body * nk * (1 - n2)); r = body * (1 - n1); put('pelvis', r * pel); put('chest', r * che * (1 - pel)); put('loin', r * (1 - che) * (1 - pel))
    jaw = W[:, I['head']] * ss(0.006, -0.006, z - (0.6605 - (f - 0.572) * 0.445) - 0.0 ) * ss(0.415, 0.470, f); W[:, I['jaw']] += jaw; W[:, I['head']] -= jaw
    k2, k3, k4 = ss(0.470, 0.420, z), ss(0.365, 0.315, z), ss(0.265, 0.225, z); put('tail1', tail * (1 - k2)); put('tail2', tail * k2 * (1 - k3)); put('tail3', tail * k3 * (1 - k4)); put('tail4', tail * k4)
    e = split('huL', 'foL', 'caL', 0.035); w1 = split('foL', 'caL', 'tfL', 0.018); w2 = split('caL', 'tfL', (0.073, 0.245, 0.012), 0.012); kn = split('feL', 'tiL', 'meL', 0.040); hk = split('tiL', 'meL', 'thL', 0.020); w3 = split('meL', 'thL', (0.064, -0.235, 0.012), 0.012); low = z < 0.26; hk = np.where(low, hk, 0); e = np.where(z < 0.25, 1, e); kn = np.where(z < 0.24, 1, kn); w1 = np.where(z < 0.2, w1, 0); w2 = np.where(z < 0.09, w2, 0); w3 = np.where(z < 0.09, w3, 0)
    for s, m in (('L', lft), ('R', ~lft)):
        put('sc' + s, sc * m); put('hu' + s, fl * (1 - e) * m); put('fo' + s, fl * e * (1 - w1) * m); put('ca' + s, fl * e * w1 * (1 - w2) * m); put('tf' + s, fl * e * w1 * w2 * m)
        put('fe' + s, hl * (1 - kn) * m); put('ti' + s, hl * kn * (1 - hk) * m); put('me' + s, hl * kn * hk * (1 - w3) * m); put('th' + s, hl * kn * hk * w3 * m)
    return W
key = np.c_[F.reshape(-1), np.round(uv.reshape(-1, 2) * 65535)].astype(np.int64); _, first, idx = np.unique(key, axis=0, return_index=True, return_inverse=True); idx = idx.reshape(-1); at = F.reshape(-1)[first]; pv, pn, pu, pp = V[at], VN[at], uv.reshape(-1, 2)[first], VP[at]; W = np.zeros((len(at), len(B)))
for i in np.unique(pp): m = pp == i; W[m] = weights(pv[m], names[i])
o = np.argsort(-W, axis=1)[:, :4]; w = np.take_along_axis(W, o, 1); w /= w.sum(1, keepdims=True); q = np.round(w * 255).astype(int); q[:, 0] += 255 - q.sum(1); assert q.min() >= 0
if WOLF:      # Tufts: slim three-sided blades of hair standing off the coat where it is long, so that his outline is fur and not skin. They take the colour and the light of the skin they grow from
    fi = np.where(np.isin(Q, [names.index(k) for k in ('fur', 'tail', 'ears')]))[0]; tri = V[F[fi]]; ar = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1); m_ = tri.mean(1); x_, f_, z_ = np.abs(m_[:, 0]), -m_[:, 1], m_[:, 2]; ear_, tl_ = Q[fi] == names.index('ears'), Q[fi] == names.index('tail')
    face = ss(0.400, 0.425, f_) * ss(0.56, 0.62, z_); ruff = ss(0.30, 0.34, f_) * (1 - face) * ss(0.54, 0.58, z_); mane = ss(0.05, 0.18, f_) * ss(0.48, 0.55, z_) * (1 - face); under = ss(0.45, 0.38, z_) * ss(0.30, 0.34, z_) * ss(0.075, 0.05, x_ * (f_ > -0.16)); seat = ss(-0.20, -0.27, f_) * ss(0.34, 0.40, z_)
    want = np.where(ear_, 1.3, np.where(tl_, 1.5, np.maximum.reduce([2.6 * ruff, 1.4 * mane, 1.5 * under, 1.3 * seat, 0.35 * np.ones(len(fi))]) * (1 - face) * ss(0.30, 0.34, z_))); size_ = np.where(ear_, 0.014, np.where(tl_, 0.040, 0.024 + 0.020 * np.maximum(ruff, 0.8 * mane) + 0.016 * np.maximum(under, seat)))
    n_t = 3000; pick = g.choice(len(fi), n_t, p=ar * want / (ar * want).sum()); r_ = g.random((n_t, 2)); r_[r_.sum(1) > 1] = 1 - r_[r_.sum(1) > 1]; b_ = np.c_[1 - r_.sum(1), r_]; t_i = fi[pick]; o_ = (V[F[t_i]] * b_[..., None]).sum(1); nn = (VN[F[t_i]] * b_[..., None]).sum(1); nn /= np.linalg.norm(nn, axis=1)[:, None]; uvt = (uv[t_i] * b_[..., None]).sum(1)
    X_, F_, Z_ = np.abs(o_[:, 0]), -o_[:, 1], o_[:, 2]; hr = ss(0.30, 0.34, F_) * ss(0.54, 0.58, Z_); way_ = np.stack([0.35 * np.sign(o_[:, 0]) * hr, 1.0 - 0.5 * hr, -0.35 - 0.9 * hr], -1); top_ = ss(0.765, 0.79, Z_) * hr; way_ = way_ * (1 - top_)[:, None] + top_[:, None] * np.array([0.0, 1.0, 0.10]); way_[ear_[pick]] = np.stack([0.2 * np.sign(o_[ear_[pick], 0]), 0 * X_[ear_[pick]], 1 + 0 * X_[ear_[pick]]], -1); way_[tl_[pick]] = (0, 0.25, -1); way_ += 0.35 * (g.random((n_t, 3)) - 0.5); way_ -= nn * (way_ * nn).sum(1)[:, None]; way_ /= np.linalg.norm(way_, axis=1)[:, None]
    sd = np.cross(nn, way_); ln = size_[pick] * (0.7 + 0.6 * g.random(n_t)); wd = ln * 0.038 + 0.0005; off_ = np.where(ear_[pick], 0.10, 0.26)
    A0, A1, A2, T_ = o_ - sd * wd[:, None] - nn * 0.0012, o_ + sd * wd[:, None] - nn * 0.0012, o_ + nn * (wd * 0.55)[:, None] - way_ * (wd * 0.8)[:, None], o_ + way_ * ln[:, None] + nn * (ln * off_)[:, None]
    k_ = len(at); tv = np.stack([A0, A1, A2, T_], 1).reshape(-1, 3); q4 = np.arange(n_t)[:, None] * 4 + k_; ti_ = np.concatenate([q4 + [0, 2, 3], q4 + [2, 1, 3]], 1).reshape(-1, 3)
    fl_ = (np.cross(tv[ti_[:, 1] - k_] - tv[ti_[:, 0] - k_], tv[ti_[:, 2] - k_] - tv[ti_[:, 0] - k_]) * nn[(ti_[:, 0] - k_) // 4]).sum(1) < 0; ti_[fl_] = ti_[fl_][:, ::-1]; bk = (q4 + [1, 0, 3]).reshape(-1, 3); fb = (np.cross(tv[bk[:, 1] - k_] - tv[bk[:, 0] - k_], tv[bk[:, 2] - k_] - tv[bk[:, 0] - k_]) * nn[(bk[:, 0] - k_) // 4]).sum(1) > 0; bk[fb] = bk[fb][:, ::-1]
    wt = np.zeros((n_t, len(B))); 
    for nm in ('fur', 'tail', 'ears'): m = Q[t_i] == names.index(nm); wt[m] = weights(o_[m], nm)
    wt = wt.repeat(4, 0); o2 = np.argsort(-wt, axis=1)[:, :4]; w2 = np.take_along_axis(wt, o2, 1); w2 /= w2.sum(1, keepdims=True); q2 = np.round(w2 * 255).astype(int); q2[:, 0] += 255 - q2.sum(1)
    pv, pn, pu, pp, o, q = np.r_[pv, tv], np.r_[pn, nn.repeat(4, 0)], np.r_[pu, uvt.repeat(4, 0)], np.r_[pp, Q[t_i].repeat(4)], np.r_[o, o2], np.r_[q, q2]; idx = np.r_[idx, ti_.reshape(-1), bk.reshape(-1)]; at = np.r_[at, np.zeros(len(tv), int)]; say('tufts', n_t, 'inside of the ears', (C[np.where(hair)[0][inner]].mean(0) * 255).round())
G = lambda v: np.c_[-v[:, 0], v[:, 2], v[:, 1]]; pv, pn = G(pv), G(pn); lo = pv.min(0); size = float((pv.max(0) - lo).max()); assert len(at) < 65536; bare = np.isin(pp, [names.index(k) for k in ('fur', 'ears', 'tail', 'nose', 'eye', 'tongue', 'teethUp', 'teethLow', 'claws')])
head = json.dumps(dict(nv=len(at), ni=len(idx), lo=lo.tolist(), size=size, bones=[[b[0], b[1], -b[2], b[4], -b[3]] for b in B])).encode(); head += b' ' * (-len(head) % 4); raw = np.uint32(len(head)).tobytes() + head
for a, t in ((np.c_[np.round((pv - lo) / size * 65535), bare * 65535], 'u2'), (np.round(np.c_[pu[:, 0], pu[:, 1]] * 65535), 'u2'), (np.c_[np.round(pn * 127), np.zeros(len(at))], 'i1'), (o, 'u1'), (q, 'u1'), (idx, 'u2')): raw += a.astype(t).tobytes()
open(os.path.join(TO, NAME + '.bin'), 'wb').write(gzip.compress(raw, 9, mtime=0)); say('packed', len(idx) // 3, 'triangles', len(at), 'corners', os.path.getsize(os.path.join(TO, NAME + '.bin')) // 1024, os.path.getsize(os.path.join(TO, NAME + '.webp')) // 1024, 'KB')

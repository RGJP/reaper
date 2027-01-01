"""Solid shapes as distance fields on a grid, joined softly, and turned into meshes. Used by the soldier's scripts.
Blender's axes: z up, his front towards -y, his LEFT at +x. Metres. Only his left half is worked out; the right is its mirror."""
import numpy as np, openvdb as vdb, bpy

class Field:
    def __init__(s, lo, hi, h):
        s.h, s.lo = h, np.array([0.0, lo[1], lo[2]]); n = [int(np.ceil((hi[i] - s.lo[i]) / h)) + 1 for i in range(3)]
        s.ax = [((np.arange(n[i]) + (0.5 if i == 0 else 0)) * h + s.lo[i]).astype(np.float32) for i in range(3)]
        s.d = np.full(n, 0.05, np.float32)
    def part(s, lo, hi, m):
        i = [slice(max(0, np.searchsorted(s.ax[a], lo[a] - m)), np.searchsorted(s.ax[a], hi[a] + m)) for a in range(3)]
        if any(q.stop <= q.start for q in i): return None, None
        return tuple(i), (s.ax[0][i[0]][:, None, None], s.ax[1][i[1]][None, :, None], s.ax[2][i[2]][None, None, :])
    def put(s, shape, k, cut=False):
        f, lo, hi = shape; i, p = s.part(lo, hi, 3 * k + 4 * s.h)
        if i is None: return
        a = s.d[i]; b = np.broadcast_to(f(*p), a.shape)
        if cut: a, b = -a, b
        q = np.maximum(k - np.abs(a - b), 0) / max(k, 1e-6); r = np.minimum(a, b) - q * q * k * 0.25
        s.d[i] = -r if cut else r
    def soften(s, n=1):
        """rounds off what is smaller than a grid step, and lets the two halves run into each other over the middle"""
        for _ in range(n):
            for a in range(3):
                q = np.pad(s.d, [(1, 1) if i == a else (0, 0) for i in range(3)], mode='symmetric' if a == 0 else 'edge'); t = lambda i, j: q[tuple(slice(i, j) if b == a else slice(None) for b in range(3))]
                s.d = 0.25 * t(0, -2) + 0.5 * t(1, -1) + 0.25 * t(2, None)
        w = max(4, int(0.022 / s.h)); m = s.d[:2 * w].copy()
        for _ in range(int((0.006 / s.h) ** 2 * 2)): m[:-1] = 0.25 * np.concatenate([m[:1], m[:-2]]) + 0.5 * m[:-1] + 0.25 * m[1:]
        k = np.exp(-(s.ax[0][:2 * w] / 0.011) ** 2)[:, None, None]; s.d[:2 * w] = s.d[:2 * w] * (1 - k) + m * k
    def far(s, reach=0.10):
        """true distances outside the solid, also well away from it (put() only works them out close by)"""
        n = max(1, int(round(0.003 / s.h))); a = np.pad(np.concatenate([s.d[::-1], s.d])[::n, ::n, ::n], 1, constant_values=0.05); H = s.h * n; g = vdb.FloatGrid(0.05); g.copyFromArray(np.ascontiguousarray(np.clip(a, -0.05, 0.05))); v, t, q = g.convertToPolygons(0.0, 0.0)
        L = vdb.FloatGrid.createLevelSetFromPolygons(v.astype(np.float32), triangles=t, quads=q, transform=vdb.createLinearTransform(1.0), halfWidth=reach / H); b = np.full(a.shape, reach, np.float32); L.copyToArray(b); b = b[1:-1, 1:-1, 1:-1] * (H if b.max() > 1 else 1)
        N = s.d.shape; at = [(np.arange(N[0]) + N[0]) / n, np.arange(N[1]) / n, np.arange(N[2]) / n]
        for k in range(3):      # back onto the fine grid
            i = np.clip(np.floor(at[k]).astype(int), 0, b.shape[k] - 2); w = np.clip(at[k] - i, 0, 1).astype(np.float32).reshape([-1 if j == k else 1 for j in range(3)]); b = np.take(b, i, k) * (1 - w) + np.take(b, i + 1, k) * w
        m = np.clip(s.d / 0.004, 0, 1); s.d = (s.d * (1 - m) + np.maximum(b, 0) * m).astype(np.float32); return s
    def mesh(s, name, d=None, side=0):
        """side: 0 both halves, 1 only his left, -1 the same thing on his right"""
        d = s.d if d is None else d; full = np.concatenate([d[::-1], d]) if not side else np.maximum(d, (s.h * 1.5 - s.ax[0])[:, None, None])[::side]; g = vdb.FloatGrid(0.05); g.copyFromArray(np.ascontiguousarray(np.clip(full, -0.05, 0.05)))
        v, t, q = g.convertToPolygons(0.0, 0.0); v = v * s.h; v[:, 0] += -(d.shape[0] - 0.5) * s.h if side < 1 else 0.5 * s.h; v[:, 1:] += s.lo[1:]
        me = bpy.data.meshes.new(name); me.from_pydata(v, [], [tuple(x) for x in t.tolist()] + [tuple(x) for x in q.tolist()]); me.update(); me.validate()
        n = np.zeros(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('normal', n); c = np.zeros(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('center', c)
        n, c = n.reshape(-1, 3), c.reshape(-1, 3)
        if (n * (c - c.mean(0))).sum() < 0: me.flip_normals()
        me.shade_smooth(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o

A = lambda *v: np.array(v, np.float32)
def cap(a, b, r1, r2=None):
    r2 = r1 if r2 is None else r2; a, b = A(*a), A(*b); e = b - a; L = float(e @ e) + 1e-9; m = max(r1, r2)
    def f(x, y, z):
        t = np.clip(((x - a[0]) * e[0] + (y - a[1]) * e[1] + (z - a[2]) * e[2]) / L, 0, 1)
        return np.sqrt((x - a[0] - t * e[0]) ** 2 + (y - a[1] - t * e[1]) ** 2 + (z - a[2] - t * e[2]) ** 2) - (r1 + (r2 - r1) * t)
    return f, np.minimum(a, b) - m, np.maximum(a, b) + m
def ell(c, r, rx=0, ry=0, rz=0):
    c = A(*c); r = A(*r); cx, sx, cy, sy, cz, sz = [g(np.radians(v)) for v in (rx, ry, rz) for g in (np.cos, np.sin)]
    M = (np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])).T.astype(np.float32)
    def f(x, y, z):
        x, y, z = x - c[0], y - c[1], z - c[2]; q = [M[i, 0] * x + M[i, 1] * y + M[i, 2] * z for i in range(3)]
        k0 = np.sqrt(sum((q[i] / r[i]) ** 2 for i in range(3))); k1 = np.sqrt(sum((q[i] / r[i] ** 2) ** 2 for i in range(3))); return k0 * (k0 - 1) / np.maximum(k1, 1e-5)
    m = np.sqrt(((M.T * r) ** 2).sum(1)); return f, c - m, c + m
def muscle(a, b, r, flat=None):
    """a belly from a to b, r thick; flat: its thickness front to back when that differs"""
    a, b = np.array(a, float), np.array(b, float); e = b - a; L = np.linalg.norm(e); ry = np.degrees(np.arctan2(e[0], e[2])); rx = -np.degrees(np.arcsin(e[1] / L)); return ell((a + b) / 2, (r, flat or r, L / 2), rx, ry)
def place(shape, R=np.eye(3), at=(0, 0, 0), size=(1, 1, 1), move=(0, 0, 0)):
    """the shape made larger and turned about `at`, then moved"""
    f, lo, hi = shape; R = np.array(R, np.float32); at, size, move = A(*at), A(*size), A(*move); m = float(size.min())
    def g(x, y, z):
        x, y, z = x - at[0] - move[0], y - at[1] - move[1], z - at[2] - move[2]; q = [(R[0, i] * x + R[1, i] * y + R[2, i] * z) / size[i] + at[i] for i in range(3)]; return f(*q) * m
    c = np.array([[(lo, hi)[i][0], (lo, hi)[j][1], (lo, hi)[k][2]] for i in (0, 1) for j in (0, 1) for k in (0, 1)]); c = ((c - at) * size) @ R.T + at + move; return g, c.min(0), c.max(0)
class Placed:
    """a field whose shapes are all placed the same way"""
    def __init__(s, F, **k): s.F, s.k = F, k
    def put(s, shape, k, cut=False): s.F.put(place(shape, **s.k), k, cut)
def out(deg): c, n = np.cos(np.radians(deg)), np.sin(np.radians(deg)); return [[c, 0, -n], [0, 1, 0], [n, 0, c]]   # a limb swung out to the side
# ---- a wolf's eye, from a photograph ---- (his left one: x out, y back, z up)
EYE_R = 0.0115
def eye_frame():
    """which way it looks, towards its outer corner (the higher one), and up"""
    a = np.array([0.46, -0.88, 0.05]); a /= np.linalg.norm(a); u = np.array([0.86, 0.46, 0.27]); u -= a * (a @ u); u /= np.linalg.norm(u); w = np.cross(a, u); return a, u, w * np.sign(w[2])
def almond(t):
    """the edges of the upper and the lower lid, in degrees over and under the middle, t degrees out from it (-58 at the inner corner, 54 at the outer)"""
    k = np.clip(1 - np.abs(np.where(t < 0, t / 58.0, t / 54.0)) ** 2.1, 0, 1); d = -7 * np.clip((-t - 30) / 28, 0, 1.4); return 27 * k ** 0.9 + d, -34 * k ** 0.9 + d

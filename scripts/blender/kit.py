"""Step 2b: what is sewn and moulded on the uniform. Heights are metres outwards from the cloth, colours are plain until step 4."""
import numpy as np, man
from shapes import Field, cap, ell
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rect = lambda u, v, a, b, r=0.008: np.hypot(np.maximum(np.abs(u) - a + r, 0), np.maximum(np.abs(v) - b + r, 0)) + np.minimum(np.maximum(np.abs(u) - a + r, np.abs(v) - b + r), 0) - r
raised = lambda d, h, e=0.003: h * ss(0, e, -d)
line = lambda d, w=0.0013: np.exp(-(d / w) ** 2)
SEW = []      # rows of stitches: how far each point is from them
def stitched(d, h, e=0.003): SEW.append(d + 0.0030); return raised(d, h, e) + 0.0008 * line(d + 0.0030, 0.0016) - 0.0009 * line(d + 0.0065, 0.0011)      # a patch with a row of stitching inside its edge
def noise(p, f, seed=0):
    q = p * f + seed * 17.3; i = np.floor(q).astype(np.int64); t = q - i; t = t * t * (3 - 2 * t); o = 0
    for c in range(8):
        k = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); j = i + k; h = (j[..., 0] * 374761393 + j[..., 1] * 668265263 + j[..., 2] * 1274126177) & 0x7fffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0x7fffffff; o = o + ((h ^ (h >> 16)) & 0xffff) / 65535 * np.prod(np.where(k, t, 1 - t), -1)
    return o * 2 - 1
CAMO, TAN, PANEL, PAD, CUFF = [np.array(c) for c in ((0.205, 0.180, 0.115), (0.222, 0.186, 0.122), (0.165, 0.130, 0.082), (0.170, 0.128, 0.084), (0.330, 0.295, 0.215))]

CLOTH = [None]      # the camouflage in use (camo.py), one metre square
def camo(u, z):
    a = CLOTH[0]; n = a.shape[0]; x, y = (u % 1) * n, (z % 1) * n; i, j = x.astype(int), y.astype(int); fx, fy = (x - i)[:, None], (y - j)[:, None]; g = lambda p, q: a[(j + q) % n, (i + p) % n]
    return ((g(0, 0) * (1 - fx) + g(1, 0) * fx) * (1 - fy) + (g(0, 1) * (1 - fx) + g(1, 1) * fx) * fy) ** 2.2      # (as light, not as numbers on a screen)
_camo = camo
def camo(u, z): return np.c_[_camo(u, z), u, z, np.ones(len(u))]      # colour, where on the cloth, and that it is camouflage
def plain(c, n): return np.tile(np.r_[c, 0, 0, 0], (n, 1))
def over(c, col, m): c = c.copy(); c[:, :3] = c[:, :3] * (1 - m[:, None]) + np.array(col) * m[:, None]; c[:, 5] *= 1 - m; return c

def pants(v):
    k = man.leg_local(v); x, y, z = k.T; a = np.arctan2(x - 0.100, -(y - 0.008)); r = 0.088 - 0.02 * ss(0.75, 0.45, z); u = a * r; h = np.zeros(len(v)); X = np.abs(v[:, 0]); leg = z < 0.86; cu = np.mod(a + 1.55, 2 * np.pi) * 0.092 + 0.43 * (v[:, 0] > 0); c = camo(cu, z)
    side = (a - 1.62) * r
    # the pocket on the thigh: bellows, a pleat down the middle, a flap
    d = rect(side, z - 0.690, 0.076, 0.088, 0.012); h += stitched(d, 0.0070, 0.005) - raised(d, 0.0022) * line(np.abs(side) - 0.012, 0.0025) * (z < 0.735); f = rect(side, z - 0.766, 0.080, 0.026, 0.006); h = np.where(f < 0, np.maximum(h, stitched(f, 0.0105)), h)
    d = rect(side - 0.004, z - 0.285, 0.050, 0.060, 0.010); h += stitched(d, 0.0045, 0.004); f = rect(side - 0.004, z - 0.335, 0.053, 0.018, 0.005); h = np.where(f < 0, np.maximum(h, stitched(f, 0.0070)), h)
    for q, du, dz in ((rect(side, z - 0.690, 0.076, 0.088, 0.012), 0.21, 0.13), (rect(side, z - 0.766, 0.080, 0.026, 0.006), 0.55, 0.37), (rect(side - 0.004, z - 0.285, 0.050, 0.060, 0.010), 0.34, 0.61), (rect(side - 0.004, z - 0.335, 0.053, 0.018, 0.005), 0.72, 0.18)): i = q < 0; c[i] = camo(cu[i] + du, z[i] + dz)      # each piece cut from another place in the cloth
    # stretch cloth over and behind the knee
    p = np.maximum(np.abs(z - 0.612 - 0.016 * np.cos(a)) - 0.032, np.abs(a) - 1.32); on = ss(0.001, -0.001, p) * leg; h -= 0.0012 * line(p); h += on * 0.0009 * np.sin(z * 2 * np.pi / 0.0085); c = over(c, PANEL, on)
    ku = a * 0.078; kz = z - 0.488; d = rect(ku, kz, 0.068, 0.094, 0.030)     # (where the knee pad lies the cloth is smooth: pads())
    # seams, hem, waistband, slanted pockets, fly
    clear = 1 - ss(0.002, -0.002, d); h += leg * clear * (-0.0012 * line((a + 1.55) * r) ); h -= 0.0012 * line((a - 1.62) * r) * (np.abs(z - 0.695) > 0.102) * leg * (np.abs(z - 0.290) > 0.070)
    h += raised(v[:, 2] - 0.094, 0.0014) - 0.0006 * line(v[:, 2] - 0.090); h += raised(1.000 - v[:, 2], 0.0026) - 0.0008 * line(v[:, 2] - 1.008)
    front = v[:, 1] < 0; s = (X - 0.108) * 0.83 + (v[:, 2] - 1.0) * 0.55; h += front * ss(0.86, 0.875, v[:, 2]) * ss(1.0, 0.995, v[:, 2]) * (0.0022 * ss(-0.001, 0.001, s) - 0.0010 * line(s + 0.007)); h += front * ss(0.88, 0.90, v[:, 2]) * (raised(np.abs(v[:, 0] - 0.018) - 0.018, 0.0016) )
    SEW.append(np.where(leg, (a - 1.62) * r - 0.0050, 1.0)); SEW.append(v[:, 2] - 0.103); SEW.append(v[:, 2] - 1.0035); SEW.append(np.where(front & (v[:, 2] > 0.87) & (v[:, 2] < 0.998), s + 0.0035, 1.0))
    b = (~front) * raised(rect(X - 0.078, v[:, 2] - 0.955, 0.052, 0.020, 0.005), 0.0035); return h + b, c, np.maximum.reduce([ss(0.004, -0.012, d), 0.75 * ss(0.010, -0.010, rect(side - 0.004, z - 0.295, 0.055, 0.070)), 0.4 * ss(0.010, -0.010, rect(side, z - 0.695, 0.080, 0.095))])

def shirt(v):
    k = man.arm_local(v); x, y, z = k.T; X = np.abs(v[:, 0]); a = np.arctan2(x - 0.215, -(y - 0.010)); h = np.zeros(len(v)); edge = X - np.interp(v[:, 2], [0.90, 1.20, 1.38, 1.47, 1.56], [0.225, 0.198, 0.166, 0.118, 0.058]); sl = edge > 0
    cu = np.mod(a + 1.5, 2 * np.pi) * 0.064 + 0.51 * (v[:, 0] > 0) + 0.12; c = np.where(sl[:, None], camo(cu, z), plain(TAN, len(v))); h -= 0.0013 * line(edge); h -= 0.0006 * line(edge - 0.006); out = sl & (a > 0)
    # the pocket on the upper arm, with its flap and the loop patch; elbow patch; seam under the arm
    s = (a - 1.50) * 0.066; d = rect(s, z - 1.408, 0.050, 0.066, 0.010); d = np.where(out, d, 1.0); h += out * stitched(d, 0.0045, 0.004); f = np.where(out, rect(s, z - 1.458, 0.053, 0.020, 0.005), 1.0); h = np.where(out & (f < 0), np.maximum(h, stitched(f, 0.0075)), h); i = out & (np.minimum(d, f) < 0); c[i] = camo(cu[i] + 0.31, z[i] + 0.27 + 0.2 * (f[i] < 0)); p = rect(s, z - 1.396, 0.036, 0.030, 0.004); h += out * raised(p, 0.0015, 0.0015); c = over(c, TAN * 0.72, (out & (p < 0)) * 1.0)
    b = (np.abs(a) - np.pi) * 0.055; b = np.where(a < 0, -b, b); d = rect(b, z - 1.205, 0.044, 0.075, 0.030); d = np.where(sl & (y > 0), d, 1.0); SEW.append(edge - 0.0060); SEW.append(np.where((v[:, 1] < 0) & (v[:, 2] > 1.362), np.abs(v[:, 0]) - 0.0095, 1.0)); h += sl * (y > 0.0) * stitched(d, 0.0022); h -= sl * 0.0011 * line((a + 1.5) * 0.06)
    g = v[:, 1] < 0; h += g * ss(1.36, 1.365, v[:, 2]) * (raised(np.abs(v[:, 0]) - 0.012, 0.0014) + 0.0018 * line(v[:, 0], 0.0022)); return h, c, np.zeros(len(v))

def grid(F): return F.ax[0][:, None, None], F.ax[1][None, :, None], F.ax[2][None, None, :]
def points(F): X, Y, Z = np.meshgrid(*F.ax, indexing='ij'); return np.stack([X, Y, Z], -1)

def smax(a, b, k): return np.maximum(a, b) + np.maximum(k - np.abs(a - b), 0) ** 2 / k * 0.25
def smin(a, b, k): return -smax(-a, -b, k)
def local(F, fn): p = points(F).astype(np.float32); q = fn(p.reshape(-1, 3)).reshape(p.shape).astype(np.float32); return p, q[..., 0], q[..., 1], q[..., 2]

BLO, BHI = (0, -0.25, -0.012), (0.19, 0.11, 0.215)
def rocker(y): return 0.015 * ss(-0.105, -0.195, y) + 0.005 * ss(0.055, 0.095, y)
def randline(y): return 0.037 + 0.017 * ss(-0.095, -0.150, y) + 0.030 * ss(0.020, 0.062, y)
def boots():
    """low brown hiking boots: sole, upper and laces"""
    U = Field(BLO, BHI, 0.0013); L = man.on_leg(U); P = L.put
    P(cap((0.100, 0.019, 0.180), (0.100, 0.015, 0.085), 0.0440, 0.0415), 0.01); P(ell((0.100, 0.036, 0.055), (0.0370, 0.0450, 0.0600)), 0.030); P(cap((0.100, 0.000, 0.094), (0.103, -0.078, 0.057), 0.0365, 0.0340), 0.045); P(ell((0.105, -0.104, 0.038), (0.0480, 0.0600, 0.0330), 0, 0, 10), 0.035); P(ell((0.101, -0.143, 0.036), (0.0390, 0.0410, 0.0295)), 0.030)
    p, x, y, z = local(U, man.leg_local)
    def seg(ax, ay, bx, by, r1, r2): ex, ey = bx - ax, by - ay; t = np.clip(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1); return np.hypot(x - ax - t * ex, y - ay - t * ey) - (r1 + (r2 - r1) * t)
    plan = smin(smin(seg(0.100, 0.042, 0.101, -0.010, 0.0400, 0.0345), seg(0.102, -0.010, 0.106, -0.100, 0.0345, 0.0480), 0.035), seg(0.106, -0.100, 0.100, -0.146, 0.0480, 0.0400), 0.025)
    rock = rocker(y); h = z - rock; mid = 0.0245 + 0.009 * ss(0.0, 0.055, y) + 0.010 * ss(-0.150, -0.185, y)
    # the sole: a dark outsole with lugs, a paler midsole flared over it with two grooves
    pitch = np.sin((y + 0.25 * np.abs(x - 0.102)) * 2 * np.pi / 0.0140); side = plan + 0.0005 - 0.0030 * ss(0.022, 0.004, h) + 0.0022 * (pitch > 0.35) * ss(0.0115, 0.0095, h) + 0.0011 * line(h - 0.0125, 0.0011) + 0.0008 * line(h - 0.0195, 0.0011); tread = 0.0042 * ((pitch > 0.35) & (plan < -0.006))
    sole = smax(smax(side, h - mid, 0.003), tread + 0.0012 - h, 0.002)
    n = noise(p, 26.0).astype(np.float32); up = smax(U.d + 0.0009 * n, plan + 0.0035 + 0.14 * np.clip(h - 0.026, 0, 0.05), 0.014); up = np.maximum(up, 0.012 - h); lace = np.abs(x - 0.102 - 0.02 * np.clip(-y - 0.06, 0, 1)); sm = lambda d, e=0.0014: ss(e, -e, d)
    ang = np.arctan2(x - 0.101, -(y - 0.018)); ring = np.abs(ang)
    # overlays, one on another: the rand round toe and heel, the eyestay, two straps down to the sole, the heel cup
    a = 0.0022 * sm(h - randline(y)) + 0.0010 * sm(np.maximum(h - 0.062, y + 0.130)); stay = np.maximum(np.maximum(0.0165 - lace, lace - 0.0325), np.maximum(y + 0.006, -0.109 - y)); a = np.maximum(a, 0.0019 * sm(stay) * (z > 0.045))
    for y0 in (-0.078, -0.044): a = np.maximum(a, 0.0018 * sm(np.abs(y - y0 - 0.55 * (z - 0.07)) - 0.0060 - 0.05 * np.clip(0.08 - z, 0, 1)) * (lace > 0.024) * (z < 0.105))
    a = np.maximum(a, 0.0018 * sm(np.maximum(np.maximum(0.026 - y + 0.5 * (0.10 - z), z - 0.118), -h)) ); a -= 0.0007 * line(h - randline(y) + 0.0035, 0.0010)
    tong = ss(0.0165, 0.0145, lace) * ss(0.012, 0.004, y) * ss(-0.112, -0.107, y) * (z > 0.045); a = a - 0.0026 * tong + tong * 0.0012 * np.cos((y + z) * 2 * np.pi / 0.0230)
    a += (1 - tong) * (0.0050 * np.exp(-((z - 0.163) / 0.0095) ** 2) + 0.0036 * np.exp(-((z - 0.143) / 0.0075) ** 2)) * (ring > 0.35); up = up - a
    up = smax(up, z - 0.177 - 0.018 * tong - 0.004 * ss(2.4, 3.0, ring), 0.006); up = np.maximum(up, -np.maximum(np.hypot(x - 0.100, y - 0.018) - 0.0360, 0.125 - z)); pull = np.maximum(np.maximum(np.abs(np.hypot(y - 0.064, z - 0.170) - 0.0110) - 0.0011, np.abs(x - 0.100) - 0.0060), -(y - 0.050)); up = np.minimum(up, pull)
    U.d = np.maximum(up, -(sole + 0.0004)).astype(np.float32)
    flat = np.stack([x[..., 0], y[..., 0]], -1); col = up.reshape(up.shape[0], up.shape[1], -1)
    def surf(xx, yy): d = ((flat - (xx, yy)) ** 2).sum(-1); i = np.unravel_index(np.argmin(d), d.shape); j = np.nonzero(col[i] < 0)[0]; return float(z[i][j.max()]) if len(j) else 0.06
    C = Field(BLO, BHI, 0.0011); Q = man.on_leg(C); ey = [-0.103, -0.089, -0.075, -0.061, -0.048]; cx = lambda yy: 0.102 + 0.02 * max(0, -yy - 0.06)
    at = lambda s, yy, l=0.0010: (cx(yy) + s * 0.0205, yy, surf(cx(yy) + s * 0.0205, yy) + l); over = lambda yy, l: (cx(yy), yy, surf(cx(yy), yy) + l)
    for i, yy in enumerate(ey):
        for s in (-1, 1):
            q = at(s, yy); Q.put(cap((q[0] + s * 0.004, yy, q[2] - 0.0012), (q[0] - s * 0.003, yy, q[2] + 0.0010), 0.0030, 0.0024), 0.0010)          # the webbing loop
            if i + 1 < len(ey):
                m = over((yy + ey[i + 1]) / 2, 0.0034 + 0.0022 * (s > 0)); e = at(-s, ey[i + 1], 0.0016); b = at(s, yy, 0.0016)
                for u, v in ((b, m), (m, e)): Q.put(cap(u, v, 0.0019), 0.0008)
        if i == 0: Q.put(cap(at(-1, yy, 0.0016), over(yy, 0.0030), 0.0019), 0.0008); Q.put(cap(over(yy, 0.0030), at(1, yy, 0.0016), 0.0019), 0.0008)
    k = over(-0.040, 0.0040); Q.put(ell(k, (0.0060, 0.0042, 0.0042)), 0.001)
    So = Field(BLO, BHI, 0.0013); So.d = sole.astype(np.float32); U.soften(); So.soften(); return [(U.mesh('boots'), boot_tint, 'leather'), (So.mesh('soles'), sole_tint, 'rubber'), (C.mesh('laces'), lambda v: np.tile([0.075, 0.058, 0.042], (len(v), 1)), 'cloth')]
def mixc(c, d, m): return c * (1 - m[:, None]) + np.array(d) * m[:, None]
def sole_tint(v): k = man.leg_local(v); return mixc(np.tile([0.150, 0.122, 0.088], (len(v), 1)), (0.030, 0.027, 0.024), ss(0.0135, 0.0120, k[:, 2] - rocker(k[:, 1])))
def boot_tint(v):
    x, y, z = man.leg_local(v).T; h = z - rocker(y); lace = np.abs(x - 0.102 - 0.02 * np.clip(-y - 0.06, 0, 1)); c = np.tile(np.array([0.190, 0.135, 0.088]), (len(v), 1)); c = mixc(c, (0.105, 0.076, 0.052), ss(0.0008, -0.0008, h - randline(y))); c = mixc(c, (0.125, 0.090, 0.060), ss(0.0008, -0.0008, np.maximum(np.maximum(0.0165 - lace, lace - 0.0325), np.maximum(y + 0.006, -0.109 - y))) * (z > 0.045))
    c = mixc(c, (0.080, 0.062, 0.046), ss(0.0165, 0.0155, lace) * (y < 0.008) * (y > -0.110) * (z > 0.045)); return mixc(c, (0.085, 0.066, 0.048), ss(0.132, 0.134, z))

def pads():
    """knee pads: a padded frame of cloth, and on it a moulded cap with flexing ribs"""
    K = Field((0, -0.135, 0.360), (0.215, 0.030, 0.625), 0.0012); L = man.on_leg(K); L.put(cap((0.099, 0.002, 0.930), (0.100, 0.000, 0.500), 0.094, 0.073), 0.03); L.put(cap((0.100, 0.006, 0.520), (0.100, 0.018, 0.020), 0.073, 0.060), 0.03)
    p, x, y, z = local(K, man.leg_local); a = np.arctan2(x - 0.100, -(y - 0.008)); s = K.d - 0.0035; u = np.abs(a * 0.078); k = z - 0.488
    wide = 0.0590 + 0.0050 * ss(-0.02, 0.05, k) - 0.0120 * ss(-0.015, -0.085, k); q = smax(u - wide, np.abs(k) - 0.0870 + 0.006 * (u / 0.06) ** 2, 0.034); r = q + 0.0095
    frame = 0.0055 * np.sqrt(np.clip(-q / 0.0060, 0, 1)) - 0.0009 * line(q + 0.0062, 0.0010); dome = 0.0050 + 0.0110 * np.clip(-r / 0.026, 0, 1) ** 0.55 + 0.0030 * np.clip(-r / 0.05, 0, 1)
    arch = k - 0.004 - 2.2 * u ** 2; band = ss(0.012, 0.018, arch) * ss(0.074, 0.068, arch) * ss(-0.006, -0.010, r); rib = np.clip(np.abs(np.mod((arch - 0.015) / 0.0140, 1) - 0.5) * 2, 0, 1); dome = dome - band * 0.0042 * ss(0.62, 0.95, rib)
    plate = smax(u - 0.0330 - 0.10 * (k + 0.036), np.abs(k + 0.034) - 0.0330, 0.018); dome = dome + 0.0024 * ss(0.0010, -0.0014, plate) - 0.0012 * line(plate - 0.0035, 0.0012)
    for i in range(3): dome = dome - 0.0020 * ss(0.0010, -0.0010, smax(np.abs(k + 0.022 + i * 0.0125) - 0.0022, u - 0.0200 + i * 0.003, 0.003)) * (plate < 0)
    for sg in (1, -1): dome = dome - 0.0022 * ss(0.001, -0.001, rect(u - 0.046, k + 0.010, 0.0032, 0.0120, 0.003))
    cloth = np.maximum(np.maximum(s - frame, q), -s - 0.004); hard = np.maximum(np.maximum(s - dome, r), -s); O = np.minimum(cloth, hard); K.d = O.astype(np.float32); K.soften()
    def tone(v):
        x, y, z = man.leg_local(v).T; a = np.arctan2(x - 0.100, -(y - 0.008)); u = np.abs(a * 0.078); k = z - 0.488; w = 0.0590 + 0.0050 * ss(-0.02, 0.05, k) - 0.0120 * ss(-0.015, -0.085, k); q = smax(u - w, np.abs(k) - 0.0870 + 0.006 * (u / 0.06) ** 2, 0.034); return mixc(np.tile(CAMO * 0.92, (len(v), 1)), PAD, ss(-0.0085, -0.0100, q))
    return [(K.mesh('pads'), tone, 'rubber')]

def gloves():
    lo, hi = (0, -0.11, 0.66), (0.54, 0.12, 1.00); g = Field(lo, hi, 0.0013); man.hand(man.on_arm(g)); A = man.on_arm(g); A.put(ell((0.215, 0.002, 0.950), (0.0195, 0.0280, 0.060)), 0.02); A.put(cap((0.214, 0.003, 1.02), (0.215, 0.002, 0.945), 0.0255, 0.0235), 0.02)
    p, x, y, z = local(g, man.arm_local); back = ss(0.212, 0.219, x); d = g.d - 0.0020; n, n2 = noise(p, 60.0).astype(np.float32), noise(p, 130.0, 4).astype(np.float32); d += 0.0008 * n + 0.0003 * n2
    d -= 0.0011 * np.sin(z * 560 + 3 * n + y * 70) * ss(0.908, 0.925, z) * ss(0.943, 0.935, z); d += 0.0011 * line(x - 0.2115, 0.0011) * (z < 0.90)                               # creased at the wrist; the seam along the edge of the hand
    d -= 0.0024 * ss(0.001, -0.001, np.abs(z - 0.954) - 0.0110) + 0.0018 * back * ss(0.001, -0.001, rect(y + 0.006, z - 0.954, 0.021, 0.0085, 0.003)) + 0.0014 * back * ss(0.001, -0.001, rect(y + 0.031, z - 0.954, 0.0055, 0.0060, 0.002)); d -= 0.0016 * ss(0.001, -0.001, np.abs(z - 0.982) - 0.0030); d -= 0.0012 * back * ss(0.001, -0.001, rect(y + 0.001, z - 0.905, 0.026, 0.0170, 0.008))
    for yy in (-0.018, 0.0, 0.018): d += back * 0.0010 * line(y - yy, 0.0012) * (z > 0.888) * (z < 0.922)
    g.d = d.astype(np.float32); H = man.on_arm(g); X = 0.213
    # a guard over the knuckles, and pads down the backs of the fingers
    for yy, zz, Ln, r, c in ((-0.0310, 0.853, 0.080, 0.0092, 0.9), (-0.0095, 0.850, 0.090, 0.0095, 1.05), (0.0110, 0.853, 0.083, 0.0090, 1.2), (0.0290, 0.862, 0.064, 0.0080, 1.35)):
        H.put(ell((X + 0.0105, yy, zz + 0.004), (0.0052, 0.0092, 0.0125)), 0.0030); H.put(ell((X + 0.0050, yy, zz + 0.021), (0.0085, 0.0070, 0.0085)), 0.0030); b = np.array([X + 0.0015, yy, zz]); t = 0.10 * c
        for part, turn in ((0.45, 0.24), (0.31, 0.22), (0.24, 0)):
            e = b + Ln * part * np.array([-np.sin(t), 0.02 * np.sign(yy + 0.005), -np.cos(t)]); m = (b + e) / 2 + (r + 0.0012) * np.array([np.cos(t), 0, -np.sin(t)]); H.put(ell(m, (0.0018, r * 0.70, Ln * part * 0.36), 0, np.degrees(t)), 0.0016); H.put(cap(e + [r * 0.95, -r * 1.1, 0], e + [r * 0.95, r * 1.1, 0], 0.0006), 0.0024, True); b, r, t = e, r * 0.92, t + turn * c
    g.d = np.maximum(g.d, z - 0.985); g.soften(); return [(g.mesh('gloves'), glove_tint, 'leather')]
def glove_tint(v):
    x, y, z = man.arm_local(v).T; c = np.tile(np.array([0.215, 0.165, 0.108]), (len(v), 1)); c = mixc(c, (0.140, 0.104, 0.068), ss(0.2125, 0.2105, x) * ss(0.940, 0.930, z)); c = mixc(c, (0.125, 0.096, 0.064), ss(0.2215, 0.2235, x) * ss(0.880, 0.876, z) * ss(0.842, 0.846, z)); return mixc(c, (0.125, 0.096, 0.064), ss(0.0118, 0.0108, np.abs(z - 0.954)))

def cuffs():
    """the sleeve turned back on itself twice: soft layers with a thin edge, pulled askew"""
    C = Field((0, -0.11, 0.96), (0.46, 0.12, 1.20), 0.0013); man.arm(C); p, x, y, z = local(C, man.arm_local); a = np.arctan2(y - 0.004, x - 0.214); n, n2 = noise(p, 20.0, 3).astype(np.float32), noise(p, 48.0, 8).astype(np.float32); k = z - 1.072 - 0.006 * np.sin(a + 0.8) - 0.005 * n
    ridge = 1 - np.abs(np.sin(a * 3.5 + k * 95 + 2.6 * n)); wave = 0.0020 * ridge ** 2 * ss(0.030, 0.0, np.abs(k)) + 0.0009 * n2 + 0.0026 * n; s = C.d - 0.0085 - wave
    band = lambda lo, hi, at, t: np.hypot(np.maximum(np.abs(s - at) - t * 0.35, 0), np.maximum(np.maximum(lo - k, k - hi), 0)) - t * 0.65
    e = smin(band(-0.0240, 0.0260, 0.0005, 0.0042), band(-0.0225, 0.0150 + 0.004 * n, 0.0050, 0.0034), 0.0012); e = smin(e, band(-0.0215, 0.0030 + 0.005 * n2, 0.0086, 0.0030), 0.0012); e += 0.0007 * line(k + 0.0165, 0.0010); C.d = e.astype(np.float32); C.soften(); return [(C.mesh('cuffs'), lambda v: np.tile(CUFF, (len(v), 1)), 'cloth')]

def gaiter(v): lift = v[:, 2] - 0.42 * v[:, 1]; return 0.0012 * ss(1.604, 1.606, lift) + 0.0012 * ss(1.530, 1.528, lift), np.tile([0.190, 0.148, 0.100], (len(v), 1)), np.zeros(len(v))

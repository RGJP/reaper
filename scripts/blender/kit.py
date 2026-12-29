"""Step 2b: what is sewn and moulded on the uniform. Heights are metres outwards from the cloth, colours are plain until step 4."""
import numpy as np, man
from shapes import Field, cap, ell
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
rect = lambda u, v, a, b, r=0.008: np.hypot(np.maximum(np.abs(u) - a + r, 0), np.maximum(np.abs(v) - b + r, 0)) + np.minimum(np.maximum(np.abs(u) - a + r, np.abs(v) - b + r), 0) - r
raised = lambda d, h, e=0.003: h * ss(0, e, -d)
line = lambda d, w=0.0013: np.exp(-(d / w) ** 2)
def stitched(d, h, e=0.003): return raised(d, h, e) - 0.0008 * line(d + 0.0065, 0.0011)      # a patch with a row of stitching inside its edge
def noise(p, f, seed=0):
    q = p * f + seed * 17.3; i = np.floor(q).astype(np.int64); t = q - i; t = t * t * (3 - 2 * t); o = 0
    for c in range(8):
        k = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); j = i + k; h = (j[..., 0] * 374761393 + j[..., 1] * 668265263 + j[..., 2] * 1274126177) & 0x7fffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0x7fffffff; o = o + ((h ^ (h >> 16)) & 0xffff) / 65535 * np.prod(np.where(k, t, 1 - t), -1)
    return o * 2 - 1
CAMO, TAN, PANEL, PAD, CUFF = [np.array(c) for c in ((0.205, 0.180, 0.115), (0.300, 0.235, 0.155), (0.150, 0.105, 0.062), (0.170, 0.125, 0.080), (0.42, 0.385, 0.31))]

def pants(v):
    k = man.leg_local(v); x, y, z = k.T; a = np.arctan2(x - 0.100, -(y - 0.008)); r = 0.088 - 0.02 * ss(0.75, 0.45, z); u = a * r; h = np.zeros(len(v)); c = np.tile(CAMO, (len(v), 1)); X = np.abs(v[:, 0]); leg = z < 0.86
    side = (a - 1.62) * r
    # the pocket on the thigh: bellows, a pleat down the middle, a flap
    d = rect(side, z - 0.690, 0.076, 0.088, 0.012); h += stitched(d, 0.0070, 0.005) - raised(d, 0.0022) * line(np.abs(side) - 0.012, 0.0025) * (z < 0.735); f = rect(side, z - 0.766, 0.080, 0.026, 0.006); h = np.where(f < 0, np.maximum(h, stitched(f, 0.0105)), h)
    d = rect(side - 0.004, z - 0.285, 0.050, 0.060, 0.010); h += stitched(d, 0.0045, 0.004); f = rect(side - 0.004, z - 0.335, 0.053, 0.018, 0.005); h = np.where(f < 0, np.maximum(h, stitched(f, 0.0070)), h)
    # stretch cloth over and behind the knee
    p = rect(u * 0.8, z - 0.605 - 0.018 * np.cos(a * 2), 0.092, 0.034, 0.020); on = ss(0.001, -0.001, p) * leg; h -= 0.0012 * line(p); h += on * 0.0008 * np.sin(z * 900); c = c * (1 - on[:, None]) + PANEL * on[:, None]
    # the knee pad: a frame of cloth and a moulded cap with ribs across its top
    ku = a * 0.076; kz = z - 0.488; d = rect(ku, kz, 0.066, 0.092, 0.026); h += stitched(d, 0.0040, 0.004); q = rect(ku * (1 + 0.9 * np.clip(-kz, 0, 1)), kz - 0.002, 0.054, 0.076, 0.024); e = raised(q, 0.0105, 0.010) + 0.0035 * ss(0, 0.045, -q)
    rib = ss(0.018, 0.024, kz) * ss(0.066, 0.060, kz) * ss(0.046, 0.038, np.abs(ku)); e -= rib * 0.0028 * (0.5 + 0.5 * np.cos(kz * 2 * np.pi / 0.0115)); inner = rect(ku, kz + 0.026, 0.034, 0.036, 0.012); e -= 0.0018 * line(inner, 0.0018) * (q < 0); h += e
    m = ss(0.0005, -0.0008, q)[:, None]; c = c * (1 - m) + PAD * m; m = (ss(0.0005, -0.0008, d) * (1 - m[:, 0]))[:, None]; c = c * (1 - m) + CAMO * 0.9 * m
    # seams, hem, waistband, slanted pockets, fly
    clear = 1 - ss(0.002, -0.002, d); h += leg * clear * (-0.0012 * line((a + 1.55) * r) ); h -= 0.0012 * line((a - 1.62) * r) * (np.abs(z - 0.695) > 0.102) * leg * (np.abs(z - 0.290) > 0.070)
    h += raised(v[:, 2] - 0.094, 0.0014) - 0.0006 * line(v[:, 2] - 0.090); h += raised(1.000 - v[:, 2], 0.0026) - 0.0008 * line(v[:, 2] - 1.008)
    front = v[:, 1] < 0; s = (X - 0.108) * 0.83 + (v[:, 2] - 1.0) * 0.55; h += front * ss(0.86, 0.875, v[:, 2]) * ss(1.0, 0.995, v[:, 2]) * (0.0022 * ss(-0.001, 0.001, s) - 0.0010 * line(s + 0.007)); h += front * ss(0.88, 0.90, v[:, 2]) * (raised(np.abs(v[:, 0] - 0.018) - 0.018, 0.0016) )
    b = (~front) * raised(rect(X - 0.078, v[:, 2] - 0.955, 0.052, 0.020, 0.005), 0.0035); return h + b, c, np.maximum.reduce([ss(0.004, -0.012, d), 0.75 * ss(0.010, -0.010, rect(side - 0.004, z - 0.295, 0.055, 0.070)), 0.4 * ss(0.010, -0.010, rect(side, z - 0.695, 0.080, 0.095))])

def shirt(v):
    k = man.arm_local(v); x, y, z = k.T; X = np.abs(v[:, 0]); a = np.arctan2(x - 0.215, -(y - 0.010)); h = np.zeros(len(v)); edge = X - np.interp(v[:, 2], [0.90, 1.20, 1.38, 1.47, 1.56], [0.225, 0.198, 0.166, 0.118, 0.058]); sl = edge > 0
    c = np.where(sl[:, None], CAMO, TAN); h -= 0.0013 * line(edge); h -= 0.0006 * line(edge - 0.006); out = sl & (a > 0)
    # the pocket on the upper arm, with its flap and the loop patch; elbow patch; seam under the arm
    s = (a - 1.50) * 0.066; d = rect(s, z - 1.408, 0.050, 0.066, 0.010); h += out * stitched(d, 0.0045, 0.004); f = rect(s, z - 1.458, 0.053, 0.020, 0.005); h = np.where(out & (f < 0), np.maximum(h, stitched(f, 0.0075)), h); p = rect(s, z - 1.396, 0.036, 0.030, 0.004); h += out * raised(p, 0.0015, 0.0015); c = np.where((out & (p < 0))[:, None], TAN * 0.72, c)
    b = (np.abs(a) - np.pi) * 0.055; b = np.where(a < 0, -b, b); d = rect(b, z - 1.205, 0.044, 0.075, 0.030); h += sl * (y > 0.0) * stitched(d, 0.0022); h -= sl * 0.0011 * line((a + 1.5) * 0.06)
    g = v[:, 1] < 0; h += g * ss(1.36, 1.365, v[:, 2]) * (raised(np.abs(v[:, 0]) - 0.012, 0.0014) + 0.0018 * line(v[:, 0], 0.0022)); return h, c, np.zeros(len(v))

def grid(F): return F.ax[0][:, None, None], F.ax[1][None, :, None], F.ax[2][None, None, :]
def points(F): X, Y, Z = np.meshgrid(*F.ax, indexing='ij'); return np.stack([X, Y, Z], -1)

def boots():
    """low brown hiking boots; returns the sole and the upper as two meshes"""
    U = Field((0, -0.26, -0.012), (0.20, 0.12, 0.215), 0.0015); L = man.on_leg(U); P = L.put
    P(cap((0.100, 0.017, 0.170), (0.100, 0.014, 0.080), 0.0450, 0.0425), 0.01); P(ell((0.100, 0.034, 0.052), (0.0385, 0.0480, 0.0560)), 0.025); P(cap((0.100, -0.004, 0.088), (0.103, -0.080, 0.056), 0.0380, 0.0350), 0.035); P(ell((0.105, -0.108, 0.036), (0.0490, 0.0560, 0.0330), 0, 0, 10), 0.030); P(ell((0.101, -0.142, 0.034), (0.0400, 0.0420, 0.0300)), 0.022)
    p = points(U); q = man.leg_local(p.reshape(-1, 3)).reshape(p.shape); x, y, z = [q[..., i].astype(np.float32) for i in range(3)]; up = U.d.copy()
    # the outline of the sole, seen from above
    def seg(ax, ay, bx, by, r1, r2): ex, ey = bx - ax, by - ay; t = np.clip(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey), 0, 1); return np.hypot(x - ax - t * ex, y - ay - t * ey) - (r1 + (r2 - r1) * t)
    sm = lambda a, b, k: np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / k * 0.25
    plan = sm(sm(seg(0.100, 0.044, 0.101, -0.010, 0.0400, 0.0350), seg(0.102, -0.010, 0.106, -0.100, 0.0350, 0.0485), 0.03), seg(0.106, -0.100, 0.100, -0.146, 0.0480, 0.0400), 0.02)
    rock = 0.016 * ss(-0.10, -0.19, y) + 0.006 * ss(0.050, 0.095, y); top = 0.025 + 0.6 * rock + 0.010 * ss(0.0, 0.06, y); Z = p[..., 2]
    lug = 0.0030 * (np.sin(y * 2 * np.pi / 0.0185) > 0.1) * ss(0.013, 0.010, z - rock); sole = np.maximum(np.maximum(plan - 0.0008 + 0.0018 * line(z - rock - 0.018, 0.0016) + lug * (plan > -0.012), z - top), rock + 0.0005 - z); tread = 0.0055 * ((np.sin((y + 0.4 * np.abs(x - 0.102)) * 2 * np.pi / 0.0185) > 0.1) & (plan < -0.010)); sole = np.maximum(sole, rock + 0.0055 - tread - z)
    n = noise(p, 30.0).astype(np.float32); up = np.maximum(up + 0.0012 * n, plan + 0.0022 + 0.10 * (z - 0.02) * (z > 0.02) * (z < 0.09)); up = np.maximum(up, 0.012 + rock - z)
    # panels: toe cap and rand, heel counter, side straps, padded collar, tongue
    ang = np.arctan2(x - 0.102, -(y - 0.02)); add = 0.0024 * ss(0.002, -0.002, np.maximum(z - rock - 0.050 - 0.012 * ss(-0.12, -0.17, y), y + 0.108 + 0.25 * (z - 0.03))); add = np.maximum(add, 0.0020 * ss(0.002, -0.002, z - rock - 0.043)); add = np.maximum(add, 0.0024 * ss(0.002, -0.002, np.maximum(0.028 - y + 0.25 * (z - 0.03), z - 0.105)))
    lace = np.abs(x - 0.102); inst = (y < 0.0) & (y > -0.098)
    for i in range(3): t = y + 0.022 + i * 0.026 + 0.35 * (z - 0.06); add = np.maximum(add, 0.0021 * ss(0.0015, -0.0015, np.abs(t) - 0.0068) * (lace > 0.018) * (z > 0.03) * (z < 0.125))
    add += 0.0040 * np.exp(-((z - 0.158) / 0.011) ** 2) - 0.0022 * line(z - 0.140, 0.0022); tong = ss(0.0205, 0.0185, lace) * (y < 0.01) * (y > -0.092) * (z > 0.055); add -= 0.0022 * tong; up = up - add
    up = np.maximum(up, z - 0.176 - 0.016 * tong); inside = np.hypot(x - 0.100, (y - 0.016)) - 0.0375; up = np.maximum(up, -np.maximum(inside, 0.130 - z)); U.d = np.maximum(up, -(sole + 0.0005)).astype(np.float32); 
    # laces over the tongue: found by going up from the foot at each eyelet
    def surf(xx, yy):
        i = np.argmin(((np.stack([x[..., 0], y[..., 0]], -1) - (xx, yy)) ** 2).sum(-1)); col = up.reshape(-1, up.shape[2])[i]; j = np.nonzero(col < 0)[0]; return float(z.reshape(-1, up.shape[2])[i][j.max()]) if len(j) else 0.06
    C = Field((0, -0.26, -0.012), (0.20, 0.12, 0.215), 0.0015); Q = man.on_leg(C); ey = [-0.099, -0.082, -0.065, -0.049]
    pt = lambda s, yy: (0.102 + s * 0.0205, yy, surf(0.102 + s * 0.0205, yy) + 0.0012); mid = lambda yy, l: (0.102, yy, surf(0.102, yy) + l)
    for i, yy in enumerate(ey):
        for s in (-1, 1):
            Q.put(ell(pt(s, yy), (0.0042, 0.0034, 0.0030)), 0.0005)
            if i + 1 < len(ey): m = mid((yy + ey[i + 1]) / 2, 0.0030 + 0.0016 * (s > 0)); Q.put(cap(pt(s, yy), m, 0.0016), 0.001); Q.put(cap(m, pt(-s, ey[i + 1]), 0.0016), 0.001)
    b = mid(-0.048, 0.0050); Q.put(ell(b, (0.0052, 0.0045, 0.0040)), 0.001)
    So = Field((0, -0.26, -0.012), (0.20, 0.12, 0.215), 0.0015); So.d = sole.astype(np.float32); U.soften(); So.soften(); return U.mesh('boots'), So.mesh('soles'), C.mesh('laces')
def boot_tint(v):
    k = man.leg_local(v); x, y, z = k.T; rock = 0.016 * ss(-0.10, -0.19, y); c = np.tile(np.array([0.135, 0.092, 0.060]), (len(v), 1)); dark = (z - rock < 0.043) | ((y < -0.112) & (z < 0.07)) | ((y > 0.030) & (z < 0.105)); c = np.where(dark[:, None], np.array([0.085, 0.060, 0.042]), c); c = np.where(((np.abs(x - 0.102) < 0.0195) & (y < 0.01) & (y > -0.092) & (z > 0.055) | (z > 0.146))[:, None], np.array([0.060, 0.047, 0.037]), c); return c

def gloves_and_cuffs():
    lo, hi = (0, -0.11, 0.66), (0.54, 0.12, 1.16); G = Field(lo, hi, 0.0015); man.hand(man.on_arm(G)); A = man.on_arm(G); A.put(ell((0.215, 0.002, 0.950), (0.0200, 0.0285, 0.060)), 0.02); A.put(cap((0.214, 0.003, 1.02), (0.215, 0.002, 0.945), 0.0255, 0.0235), 0.02)
    p = points(G); q = man.arm_local(p.reshape(-1, 3)).reshape(p.shape).astype(np.float32); x, y, z = q[..., 0], q[..., 1], q[..., 2]; back = ss(0.212, 0.219, x); d = G.d - 0.0021
    n = noise(p, 55.0).astype(np.float32); d += 0.0007 * n; d -= 0.0009 * np.sin(z * 520 + 3 * n + y * 60) * ss(0.905, 0.93, z) * ss(0.985, 0.96, z)     # creased at the wrist
    d -= back * 0.0042 * ss(0.002, -0.002, rect(y + 0.001, z - 0.857, 0.041, 0.0125, 0.008)) * (0.72 + 0.28 * np.cos((y + 0.031) * 2 * np.pi / 0.0203)); d -= back * 0.0014 * ss(0.001, -0.001, rect(y + 0.001, z - 0.898, 0.031, 0.022, 0.008))
    for zz in (0.822, 0.797): d -= back * 0.0016 * ss(0.001, -0.001, np.abs(z - zz) - 0.0075) * (np.abs(y) < 0.05)
    d -= 0.0022 * ss(0.001, -0.001, np.abs(z - 0.952) - 0.0115) + 0.0016 * back * ss(0.001, -0.001, rect(y - 0.004, z - 0.952, 0.018, 0.0085, 0.003)); d -= 0.0014 * ss(0.0, -0.002, np.abs(z - 0.9815) - 0.0035)
    G.d = np.maximum(d, z - 0.985).astype(np.float32); G.soften()
    C = Field(lo, hi, 0.0015); man.arm(C); a = np.arctan2(y - 0.004, x - 0.214); nn = noise(p, 22.0, 3).astype(np.float32); zz = z - 1.070 - 0.005 * np.sin(a + 0.8) - 0.004 * nn; s = C.d - 0.0125 - 0.0030 * nn - 0.0022 * np.sin(a * 9 + zz * 160 + 4 * nn)
    roll = lambda c, h, t: np.hypot(np.maximum(np.abs(s) - t * 0.4, 0), np.maximum(np.abs(zz - c) - h, 0)) - t * 0.6
    e = np.minimum(roll(0, 0.0235, 0.0085), roll(0.003, 0.0165, 0.0120)); e -= 0.0008 * line(zz + 0.017, 0.0012); C.d = e.astype(np.float32); C.soften(); return G.mesh('gloves'), C.mesh('cuffs')
def glove_tint(v):
    k = man.arm_local(v); x, y, z = k.T; c = np.tile(np.array([0.215, 0.165, 0.105]), (len(v), 1)); bk = x > 0.215; c = np.where((x < 0.206)[:, None] & (z < 0.93)[:, None], np.array([0.150, 0.108, 0.068]), c); pad = bk & ((rect(y + 0.001, z - 0.857, 0.041, 0.0125, 0.008) < 0)); c = np.where(pad[:, None], np.array([0.120, 0.090, 0.060]), c); return np.where((np.abs(z - 0.952) < 0.012)[:, None], np.array([0.140, 0.104, 0.068]), c)

def gaiter():
    """a tube of soft knit pushed down round the neck, resting on the collar and the top of the chest"""
    N = Field((0, -0.17, 1.42), (0.19, 0.17, 1.70), 0.0014); man.neck(N); p = points(N); x, y, z = p[..., 0], p[..., 1], p[..., 2]; a = np.arctan2(x, -(y - 0.01)); lift = z - 0.42 * y; w, w2 = noise(p, 13.0, 5).astype(np.float32), noise(p, 28.0, 9).astype(np.float32)
    t = (lift - 0.010 * np.cos(a * 2) + 0.0090 * w) / 0.0225; f = np.abs(np.sin(np.pi * t + 0.7 * w2)); body = N.d.copy(); low = ss(1.592, 1.552, lift)
    d = body - 0.0085 - (0.0070 + 0.0030 * w) * f ** 0.8 - 0.0190 * low; d = np.maximum(np.maximum(d, lift - 1.612 + 0.005 * w), 1.533 + 0.005 * w - lift); N.d = np.maximum(d, -(body - 0.0025)).astype(np.float32); N.soften(2); return N.mesh('gaiter')

"""Step 3: what he carries. Each function builds one group and returns (mesh, key, kind of surface); tone() gives the colours by key.
t: how far out from what a thing lies on. u: along it. Things on one side only are modelled on his left and may be flipped."""
import numpy as np, man, kit
from shapes import Field, cap, ell
from kit import ss, rect, line, noise, smax, smin, camo, over, plain, points
def grid(F): return F.ax[0][:, None, None], F.ax[1][None, :, None], F.ax[2][None, None, :]
def box(x, y, z, h, r): q = [np.abs(a) - b + r for a, b in zip((x, y, z), h)]; return np.sqrt(np.maximum(q[0], 0) ** 2 + np.maximum(q[1], 0) ** 2 + np.maximum(q[2], 0) ** 2) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def turn(a, b, deg): c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg)); return a * c + b * s, b * c - a * s
def rows(u, v, on, pitch=0.0385): k = np.abs(np.mod(v, pitch) - pitch / 2) - 0.0122; return on * (0.0019 * ss(0.0007, -0.0007, k) - 0.0014 * line(np.mod(u, 0.0380) - 0.019, 0.0014) * (k < 0))      # webbing sewn on in rows
def give(F, d, key, stuff, side=0, soft=1): G = Field((0, F.lo[1], F.lo[2]), (0.01, F.lo[1] + 0.01, F.lo[2] + 0.01), F.h); G.ax = F.ax; G.d = np.broadcast_to(d, F.d.shape).astype(np.float32).copy(); G.soften(soft) if not side else None; return G.mesh(key, side=side), key, stuff
def tubes(F, chains, side=0, key='cord', stuff='rubber'):
    G = Field((0, F.lo[1], F.lo[2]), (F.ax[0][-1], F.ax[1][-1], F.ax[2][-1]), F.h)
    for pts, r in chains:
        p = np.array(pts, float); n = len(p); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); c = []      # a smooth line through the points
        for i in range(n - 1):
            for t in np.linspace(0, 1, 7)[:-1]: a, b, e, f = q[i:i + 4]; c.append(0.5 * (2 * b + (e - a) * t + (2 * a - 5 * b + 4 * e - f) * t * t + (3 * b - a - 3 * e + f) * t ** 3))
        c.append(p[-1])
        for a, b in zip(c, c[1:]): G.put(cap(a, b, r), 0.0004)
    return G.mesh(key, side=side), key, stuff

# ---------------- plate carrier ----------------
FRONT = lambda x, z: -0.153 + 0.9 * x * x + 0.050 * (1.42 - z) * (z < 1.42)      # the face of the front plate
BACK = lambda x, z: 0.166 - 0.9 * x * x
def outline(x, z): return smax(rect(x, z - 1.320, 0.135, 0.180, 0.030), (x + (z - 1.335) - 0.225) * 0.7071, 0.020)
def vest():
    F = Field((0, -0.200, 1.090), (0.235, 0.210, 1.650), 0.0016); man.trunk(F); F.soften(8); F.far(); X, Y, Z = grid(F); s = F.d; ang = np.arctan2(X, -Y); q = outline(X, Z)
    t = FRONT(X, Z) - Y; b = Y - BACK(X, Z); fr = smax(q, np.abs(t + 0.0165) - 0.0165 - 0.0012 * line(q + 0.006, 0.0022) - rows(X, Z - 1.150, (Z < 1.300) * (q < -0.012)), 0.012); vel = rect(X, Z - 1.425, 0.082, 0.040, 0.004); fr = fr - 0.0012 * ss(0.001, -0.001, vel) * (t > -0.01)
    ba = smax(q, np.abs(b + 0.0165) - 0.0165 - 0.0012 * line(q + 0.006, 0.0022) - rows(X, Z - 1.150, (q < -0.012) * (Z < 1.45)), 0.012)
    cu = smax(np.abs(s - 0.0200) - 0.0068 - rows(ang * 0.155, Z - 1.1515, np.abs(Z - 1.218) < 0.065), np.abs(Z - 1.218) - 0.080, 0.006)
    sh = smax(np.abs(s - 0.0230) - 0.0075 - 0.0010 * line(np.abs(X - 0.090) - 0.026, 0.0016), np.abs(X - 0.090) - 0.0310, 0.007); sh = smax(sh, 1.440 - Z, 0.01)
    d = smin(smin(fr, ba, 0.004), cu, 0.004); d = smin(d, sh, 0.012); hd = np.maximum(np.abs(np.hypot(X * 0.42, Z - 1.495) - 0.0230) - 0.0032, np.abs(b - 0.0) - 0.0110); d = np.minimum(d, np.maximum(hd, 1.495 - Z)); out = [give(F, d, 'vest', 'cloth')]
    # quick-release buckles on the straps
    bk = box(X - 0.090, Y + 0.108, Z - 1.488, (0.0200, 0.0075, 0.0160), 0.003); bk = np.maximum(bk, -box(X - 0.090, Y + 0.115, Z - 1.488, (0.0110, 0.0050, 0.0080), 0.002)); out.append(give(F, bk, 'dark', 'hard')); return out

def torso_field(lo, hi, h, legs=False):
    F = Field(lo, hi, h); man.trunk(F)
    if legs: L = man.on_leg(F); L.put(cap((0.099, 0.002, 0.930), (0.100, 0.000, 0.500), 0.094, 0.073), 0.03)
    F.soften(6); return F.far()

def pouches():
    F = Field((0, -0.225, 1.140), (0.150, -0.090, 1.500), 0.0012); X, Y, Z = grid(F); t = FRONT(X, Z) - Y; out = []
    # four rifle magazines in open pouches
    x = np.abs(X - 0.066) - 0.033; po = box(x, t - 0.0145, Z - 1.232, (0.0312, 0.0145, 0.0560), 0.006); lip = 1.286 - 0.010 * (1 - np.clip(np.abs(x) / 0.030, 0, 1) ** 2); po = smax(po, Z - lip, 0.003); po = po - rows(X, Z - 1.1785, (t > 0.02) * (np.abs(x) < 0.027) * (Z < 1.262)) - 0.0010 * line(Z - lip + 0.004, 0.0016) * (np.abs(x) < 0.031); out.append(give(F, po, 'pouch', 'cloth'))
    m = box(x, t - 0.0150, Z - 1.305, (0.0268, 0.0100, 0.0560), 0.0030); m = m + 0.0012 * (np.abs(np.mod(Z, 0.0100) - 0.005) < 0.0018) * (np.abs(x) < 0.021) * (Z < 1.352); m = np.minimum(m, box(x, t - 0.0150, Z - 1.3610, (0.0285, 0.0118, 0.0050), 0.0025)); out.append(give(F, m, 'mag', 'hard'))
    cords = []
    for c in (0.033, 0.099):
        for e in (-0.011, 0.011):
            w = lambda tt, z: (c + e, FRONT(c + e, z) - tt, z); cords.append(([w(0.0305, 1.268), w(0.0290, 1.310), w(0.0285, 1.352), w(0.0240, 1.3690), w(0.0150, 1.3700)], 0.0017))
        cords.append(([(c - 0.011, FRONT(c, 1.37) - 0.0150, 1.3705), (c, FRONT(c, 1.37) - 0.0170, 1.3750), (c + 0.011, FRONT(c, 1.37) - 0.0150, 1.3705)], 0.0026))
    out.append(tubes(F, cords, key='bungee', stuff='cloth'))
    # the panel over them: loop cloth, a folded map pouch, a light and a marker
    ad = box(X, t - 0.0085, Z - 1.420, (0.0740, 0.0085, 0.0360), 0.005) - 0.0011 * line(Z - 1.4415, 0.0016) * (np.abs(X) < 0.07) - 0.0012 * ss(0.001, -0.001, rect(X, Z - 1.4120, 0.040, 0.0190, 0.003)); out.append(give(F, ad, 'admin', 'cloth')); return out

def belly():
    """a pouch hanging under the vest"""
    F = Field((0, -0.235, 1.040), (0.120, -0.080, 1.190), 0.0013); X, Y, Z = grid(F); t = -0.128 + 0.9 * X * X - Y; d = box(X, t - 0.0180, Z - 1.1050, (0.0900 - 0.12 * np.clip(1.09 - Z, 0, 1), 0.0180, 0.0440), 0.012); d = np.minimum(d, box(X, t - 0.0200, Z - 1.1330, (0.0920, 0.0180, 0.0180), 0.007)) - 0.0014 * line(Z - 1.0920, 0.0018) * (t > 0.02); return [give(F, d, 'pouch', 'cloth')]

def closed():
    """the enemies' chest: three pouches with flaps, a panel over them"""
    F = Field((0, -0.235, 1.140), (0.150, -0.090, 1.500), 0.0012); X, Y, Z = grid(F); t = FRONT(X, Z) - Y; x = np.where(X < 0.0435, X, X - 0.0870); out = []
    p = box(x, t - 0.0190, Z - 1.250, (0.0410, 0.0190, 0.0760), 0.007) - rows(X, Z - 1.1785, (t > 0.03) * (np.abs(x) < 0.035) * (Z < 1.255)); f = box(x, t - 0.0205, Z - 1.306, (0.0425, 0.0205, 0.0290), 0.007) - 0.0010 * line(rect(x, Z - 1.306, 0.0370, 0.0240, 0.004), 0.0016) * (t > 0.03); tab = box(x, t - 0.0420, Z - 1.272, (0.0110, 0.0022, 0.0200), 0.0015); out += [give(F, np.minimum(p, f), 'pouch', 'cloth'), give(F, tab, 'strap', 'cloth', soft=0)]
    ad = box(X, t - 0.0070, Z - 1.418, (0.0800, 0.0070, 0.0340), 0.005) - 0.0012 * ss(0.001, -0.001, rect(X, Z - 1.4180, 0.046, 0.0200, 0.003)); out.append(give(F, ad, 'admin', 'cloth')); return out

def side():
    """on his left the radio with its cable and switch; on his right a pouch for dressings; behind, a flat pack"""
    F = torso_field((0, -0.200, 1.130), (0.280, 0.110, 1.420), 0.0014); k = int(np.argmin(np.abs(F.ax[2] - 1.285))); F.d[:, :, k:] = F.d[:, :, k:k + 1]; X, Y, Z = grid(F); u = np.arctan2(X, -Y) * 0.155 - 0.165; t = F.d - 0.0270; out = []
    p = box(u, t - 0.0190, Z - 1.225, (0.0350, 0.0190, 0.0600), 0.006); p = smax(p, Z - 1.279 + 0.25 * np.abs(u), 0.003) - rows(u, Z - 1.1715, (t > 0.03) * (np.abs(u) < 0.03) * (Z < 1.262)); out.append(give(F, p, 'pouch', 'cloth', 1))
    r = box(u, t - 0.0190, Z - 1.295, (0.0290, 0.0145, 0.0640), 0.005); r = np.maximum(r, -box(u, t - 0.0350, Z - 1.330, (0.0190, 0.0030, 0.0140), 0.002)); r = np.minimum(r, np.maximum(np.hypot(u + 0.012, t - 0.0190) - 0.0070 + 0.0006 * np.cos(np.arctan2(t - 0.019, u + 0.012) * 12), np.abs(Z - 1.364) - 0.0090)); r = np.minimum(r, np.maximum(np.hypot(u - 0.014, t - 0.0190) - 0.0062, np.abs(Z - 1.364) - 0.0100)); st = np.maximum(np.abs(t - 0.0355) - 0.0022, rect(u, Z - 1.290, 0.0085, 0.055, 0.003)); out += [give(F, r, 'radio', 'hard', 1), give(F, st, 'strap', 'cloth', 1, 0)]
    g = box(u, t - 0.0230, Z - 1.232, (0.0420, 0.0230, 0.0640), 0.010) - rows(u, Z - 1.1785, (t > 0.035) * (np.abs(u) < 0.035) * (Z < 1.245)); fl = box(u, t - 0.0250, Z - 1.272, (0.0445, 0.0245, 0.0260), 0.008); g = np.minimum(g, fl) - 0.0016 * ss(0.001, -0.001, rect(u, Z - 1.262, 0.010, 0.030, 0.003)) * (t > 0.03); out.append(give(F, g, 'pouch', 'cloth', -1))
    # a second small pouch behind each
    u2 = np.arctan2(X, -Y) * 0.155 - 0.262; k = box(u2, t - 0.0150, Z - 1.225, (0.0370, 0.0150, 0.0520), 0.008); k = np.minimum(k, box(u2, t - 0.0165, Z - 1.258, (0.0390, 0.0160, 0.0200), 0.006)) - 0.0014 * ss(0.001, -0.001, rect(u2, Z - 1.250, 0.0090, 0.026, 0.003)) * (t > 0.02); out.append(give(F, k, 'pouch', 'cloth')); return out

def flat():
    """the enemies: a thin panel on the back plate"""
    F = Field((0, 0.100, 1.150), (0.150, 0.275, 1.560), 0.0015); X, Y, Z = grid(F); t = Y - BACK(X, Z); w = 0.108 + 0.004 * np.sin(Z * 40)
    b = box(X, t - 0.0230, Z - 1.325, (w, 0.0230, 0.1300), 0.016); b = b + 0.0022 * line(np.maximum(np.abs(X) - 0.094, np.abs(Z - 1.335) - 0.108), 0.0020) * (t > 0.0) - rows(X, Z - 1.200, (t > 0.030) * (np.abs(X) < 0.080) * (Z < 1.345)); pk = box(X, t - 0.0500, Z - 1.405, (0.0780, 0.0090, 0.0380), 0.007) - 0.0014 * line(Z - 1.432, 0.0018); b = smin(b, pk, 0.002) - 0.0014 * ss(0.001, -0.001, rect(X, Z - 1.402, 0.0420, 0.0190, 0.003)) * (t > 0.055)
    st = np.abs(X - 0.062) - 0.0095; tt = np.where(np.abs(Z - 1.405) < 0.040, 0.0600, 0.0475); s = np.maximum(np.maximum(st, np.abs(t - tt) - 0.0014), np.abs(Z - 1.325) - 0.126); bk = np.minimum(box(np.abs(X - 0.062), t - 0.0520, Z - 1.250, (0.0135, 0.0045, 0.0130), 0.003), 9); out = [give(F, b, 'pack', 'cloth'), give(F, s, 'strap', 'cloth', soft=0), give(F, bk, 'dark', 'hard')]
    # the radio's aerial folded over his left shoulder, and tubes for water
    return out + [tubes(F, [([(0.098, 0.190, 1.430), (0.102, 0.186, 1.500), (0.098, 0.150, 1.548)], 0.0050)], 1, 'dark')]

# ---------------- the backpack, after the user's photo: Crye Precision AVS pack ----------------
ZIPS = (1.268, 1.424)      # the two long zips across its face
def arch(x, z, i=0.0): a = np.abs(x); q = ((a / 0.126) ** 2.4 + (np.maximum(z - 1.452, 0) / 0.120) ** 2.4) ** (1 / 2.4) - 1; return np.where(z > 1.452, q * 0.122, rect(x, z - 1.380, 0.126, 0.252, 0.034)) + i      # its outline from behind: straight sides, a round top
def deep(z): return 0.146 - 0.044 * ss(1.38, 1.57, z) + 0.014 * np.exp(-((z - 1.255) / 0.085) ** 2)      # (packed full: it hangs heaviest low down)
def topzip(x): return 1.500 - 1.6 * x * x
def crye():
    F = Field((0, 0.090, 1.095), (0.180, 0.400, 1.615), 0.0016); X, Y, Z = grid(F); t = Y - BACK(X, Z); q = arch(X, Z); T = deep(Z); n = noise(points(F), 17.0).astype(np.float32); m = noise(points(F) + 5, 38.0).astype(np.float32); out = []
    full = 0.0100 * np.clip(1 - ((t - T / 2) / (T / 2)) ** 2, 0, 1) * (0.55 + 0.45 * ss(1.46, 1.30, Z)); q = q - full; b = smax(q - 0.0032 * n - 0.0012 * m, np.abs(t - T / 2) - T / 2 - 0.0026 * n, 0.036); b = b + 0.0020 * line(t - 0.60 * T, 0.0024) * (np.abs(q) < 0.02) - 0.0016 * line(t - 0.56 * T, 0.0014) * (np.abs(q) < 0.02)      # the zip of the main bag runs round its side
    lo, hi = ZIPS; up = 0.019 + 0.0110 * ss(lo + 0.002, lo - 0.006, Z) * ss(1.128, 1.170, Z) - 0.0085 * ss(hi - 0.002, hi + 0.006, Z) + 0.0075 * np.exp(-((Z - 1.345) / 0.045) ** 2) * (1 - (X / 0.11) ** 2) + 0.0070 * np.exp(-((Z - 1.200) / 0.045) ** 2) * (1 - (X / 0.11) ** 2)
    f = smax(q + full + 0.0150, t - (T + up + 0.0030 * n + 0.0014 * m), 0.018); f = np.maximum(f, 0.05 - t); f = f - 0.0012 * line(q + full + 0.0180, 0.0020) * (t > T)      # the pockets on its face, piped round the edge
    for z0 in ZIPS: e = Z - z0; f = f - (0.0016 * ss(0.0062, 0.0052, np.abs(e)) + 0.0014 * line(e, 0.0016) - 0.0016 * line(np.abs(e) - 0.0066, 0.0010)) * (t > T) * (np.abs(X) < 0.106)
    e = Z - topzip(X); f = f - (0.0014 * line(e, 0.0016) - 0.0014 * line(np.abs(e) - 0.0050, 0.0012)) * (t > T - 0.005) * (np.abs(X) < 0.066); b = smin(b, f, 0.003)
    top = 1.330 - 0.45 * (t - 0.020); w = smax(np.maximum(q - 0.0130 - 0.0035 * n - 0.0060 * np.exp(-((Z - 1.21) / 0.05) ** 2), 0.090 - X), np.abs(t - 0.0740) - 0.0560, 0.016); w = smax(w, Z - top, 0.004); w = smax(w, 1.142 - Z, 0.012) - 0.0012 * line(Z - top + 0.010, 0.0016) * (q > 0.004); b = smin(b, w, 0.003); out.append(give(F, b, 'pack', 'cloth'))      # a pocket on each side
    # a strap with a buckle over each side, its end hanging; the carrying loop
    z = Z - 1.372; s = np.maximum(np.maximum(np.abs(smax(q, t - T - 0.004, 0.034) - 0.0030) - 0.0013, np.abs(z) - 0.0105), np.maximum(0.010 - t, 0.092 - X)); s = np.minimum(s, np.maximum(np.maximum(np.abs(X - 0.0990) - 0.0095, np.abs(t - T - 0.0305) - 0.0013), np.abs(Z - 1.3300) - 0.0330)); s = np.minimum(s, np.maximum(np.maximum(np.abs(X - 0.0) - 0.0110, np.abs(np.hypot((Z - 1.566) * 0.8, t - 0.0300) - 0.0220) - 0.0016), 1.566 - Z) + 0.0)
    out.append(give(F, s, 'strap', 'cloth', soft=0)); k = box(X - 0.1020, t - T - 0.0265, z, (0.0180, 0.0058, 0.0145), 0.003); k = np.maximum(k, -box(X - 0.0980, t - T - 0.0325, z, (0.0050, 0.0030, 0.0085), 0.002)); out.append(give(F, k, 'fitting', 'hard'))
    # cords on the zips, with moulded ends
    def at(x, z, o): return x, float(BACK(x, z) + deep(z) + o), z
    for sd, L in ((1, [(0.098, ZIPS[0], 0.036), (0.030, 1.499, 0.015)]), (-1, [(0.098, ZIPS[1], 0.029), (0.036, 1.498, 0.015)])):
        c = [([at(x, z, o), at(x + 0.002, z - 0.014, o + 0.003), at(x + 0.001, z - 0.030, o + 0.001)], 0.0019) for x, z, o in L] + [([at(x + 0.001, z - 0.028, o + 0.001), at(x + 0.001, z - 0.044, o + 0.001)], 0.0050) for x, z, o in L]; out.append(tubes(F, c, sd, 'strap', 'cloth'))
    return out
def carry():
    """its shoulder straps, over those of the vest: padded to the chest, then webbing under the arm and back to the foot of the pack"""
    F = Field((0, -0.215, 1.150), (0.240, 0.215, 1.660), 0.0018); man.trunk(F); F.soften(8); F.far(); X, Y, Z = grid(F); s = F.d; a = np.arctan2(X, -Y); out = []
    c = 0.1120; p = smax(np.abs(s - 0.0385) - 0.0060, np.abs(X - c) - 0.0220, 0.005); p = smax(p, Z - 1.606, 0.004); p = np.maximum(p, 1.418 - Z); p = np.maximum(p, np.where(Y > 0.03, 1.500 - Z, -1)); out.append(give(F, p, 'pad', 'cloth'))
    zz = np.interp(a, [0.55, 0.95, 1.60, 2.20, 2.60], [1.430, 1.398, 1.372, 1.300, 1.190]).astype(np.float32); w = np.maximum(np.maximum(np.abs(s - 0.0345) - 0.0013, np.abs(Z - zz) - 0.0095), np.maximum(0.72 - a, a - 2.28)); out.append(give(F, w, 'strap', 'cloth', soft=0)); bk = box(X - 0.1120, s - 0.0370, Z - 1.4130, (0.0150, 0.0050, 0.0120), 0.003); out.append(give(F, np.maximum(bk, Y), 'fitting', 'hard')); return out

def wires():
    F = Field((0, -0.200, 1.330), (0.200, 0.090, 1.720), 0.0012); X, Y, Z = grid(F); t = FRONT(X, Z) - Y
    sw = box(X - 0.052, t - 0.0260, Z - 1.4350, (0.0165, 0.0095, 0.0210), 0.004); sw = np.minimum(sw, np.maximum(np.hypot(X - 0.052, Z - 1.4390) - 0.0105, np.abs(t - 0.0365) - 0.0025)); li = box(X - 0.045, t - 0.0250, Z - 1.4330, (0.0230, 0.0085, 0.0110), 0.0045); li = np.minimum(li, np.maximum(np.hypot(t - 0.0250, Z - 1.4330) - 0.0095, np.abs(X - 0.072) - 0.0070))
    a = [(0.152, -0.112, 1.366), (0.146, -0.135, 1.405), (0.112, -0.160, 1.420), (0.080, -0.176, 1.418), (0.060, -0.180, 1.412)]; b = [(0.052, -0.178, 1.456), (0.066, -0.150, 1.500), (0.092, -0.098, 1.555), (0.104, -0.030, 1.610), (0.106, 0.018, 1.665), (0.103, 0.030, 1.690)]; an = [(0.170, -0.092, 1.366), (0.164, -0.106, 1.392), (0.156, -0.116, 1.412)]      # (short: a longer one comes out through the sleeve when his arms are up)
    return [give(F, sw, 'dark', 'hard', 1), give(F, li, 'dark', 'hard', -1), tubes(F, [(a, 0.0024), (b, 0.0024), (an, 0.0042)], 1, 'dark')]

# ---------------- belt ----------------
def belt():
    F = torso_field((0, -0.200, 0.840), (0.260, 0.215, 1.075), 0.0015, True); X, Y, Z = grid(F); s = F.d; u = np.arctan2(X, -Y + 0.01) * 0.165; out = []
    w = np.abs(Z - 1.020); b = smax(np.abs(s - 0.0185) - 0.0060 - rows(u, Z - 1.0008, w < 0.018), w - 0.0240, 0.005); out.append(give(F, b, 'belt', 'cloth')); bk = np.maximum(box(X, s - 0.0290, Z - 1.020, (0.0300, 0.0060, 0.0190), 0.004), -box(X - 0.012, s - 0.0350, Z - 1.020, (0.0045, 0.0030, 0.0110), 0.002)); out.append(give(F, bk, 'dark', 'hard'))
    x = np.abs(u - 0.132) - 0.0205; p = box(x, s - 0.0390, Z - 0.995, (0.0180, 0.0125, 0.0400), 0.004) - 0.0013 * line(Z - 1.004, 0.0060) * (s > 0.045); m = np.minimum(box(x, s - 0.0390, Z - 1.030, (0.0130, 0.0085, 0.0360), 0.003), box(x, s - 0.0390, Z - 1.0655, (0.0145, 0.0100, 0.0035), 0.002)); out += [give(F, p, 'pouch', 'cloth', 1), give(F, m, 'mag', 'hard', 1)]
    n = noise(points(F), 24.0).astype(np.float32); v = u - 0.315; d = box(v, s - 0.0440, Z - 0.940, (0.0560 + 0.004 * n, 0.0200 + 0.004 * n, 0.0720), 0.018); d = np.minimum(d, smax(np.abs(s - 0.0440) - 0.0215, rect(v, Z - 1.003, 0.0590, 0.0120, 0.006), 0.005)) + 0.0012 * line(Z - 0.960, 0.0018); out.append(give(F, d, 'pouch', 'cloth', 1))
    k = np.pi * 0.165 - u; a = box(k, s - 0.0450, Z - 0.998, (0.0720, 0.0200, 0.0400), 0.012) - rows(u, Z - 0.9560, (s > 0.055) * (k < 0.062) * (Z < 1.03)) + 0.0014 * line(Z - 1.0300, 0.0018) * (s > 0.05); out.append(give(F, a, 'pouch', 'cloth')); return out

def holster():
    """on his right thigh, hung from the belt"""
    F = Field((0, -0.170, 0.650), (0.290, 0.150, 1.020), 0.0014); man.trunk(F); F.d += 0.004; L = man.on_leg(F); L.put(cap((0.099, 0.002, 0.930), (0.100, 0.000, 0.500), 0.094, 0.073), 0.03); F.soften(5); F.far(); p = points(F).astype(np.float32); q = man.leg_local(p.reshape(-1, 3)).reshape(p.shape).astype(np.float32); x, y, z = q[..., 0], q[..., 1], q[..., 2]; u = (np.arctan2(x - 0.100, -(y - 0.004)) - 1.50) * 0.104; t = F.d; out = []
    st = np.maximum(np.abs(t - 0.0085) - 0.0016, np.abs(z - 0.735) - 0.0130); st = np.minimum(st, np.maximum(np.abs(t - 0.0085) - 0.0016, np.abs(z - 0.835) - 0.0130) + 0.0); hg = np.maximum(np.abs(t - 0.0110) - 0.0018, rect(u, z - 0.935, 0.0190, 0.0850, 0.004)); out.append(give(F, np.minimum(st, hg), 'strap', 'cloth', -1))
    pl = box(u, t - 0.0155, z - 0.785, (0.0500 - 0.10 * np.clip(0.785 - z, 0, 1), 0.0042, 0.0780), 0.004); h = z - 0.790; bd = box(u + 0.002, t - 0.0350, h, (0.0235 + 0.07 * np.clip(h, 0, 0.08), 0.0150, 0.0780), 0.006); bd = np.maximum(bd, h - 0.060 - 0.5 * u); bd = bd - 0.0014 * ss(0.001, -0.001, rect(u + 0.002, h + 0.008, 0.012, 0.045, 0.004)) * (t > 0.045); out.append(give(F, np.minimum(pl, bd), 'shell', 'rubber', -1))
    a, c = turn(u - 0.020, h - 0.098, -16); gr = box(a, t - 0.0350, c, (0.0190, 0.0125, 0.0480), 0.005) + 0.0007 * np.cos(c * 900) * np.cos(a * 900) * (np.abs(a) < 0.014); sl = box(u + 0.012, t - 0.0350, h - 0.050, (0.0140, 0.0110, 0.0420), 0.003); mg = box(a, t - 0.0350, c - 0.0500, (0.0200, 0.0135, 0.0040), 0.002); out.append(give(F, np.minimum(np.minimum(gr, sl), mg), 'mag', 'hard', -1)); return out

def watch():
    F = Field((0, -0.060, 0.940), (0.440, 0.080, 1.060), 0.0011); man.arm(F); p = points(F).astype(np.float32); q = man.arm_local(p.reshape(-1, 3)).reshape(p.shape).astype(np.float32); x, y, z = q[..., 0], q[..., 1], q[..., 2]; s = F.d; v = z - 1.014
    b = np.maximum(np.abs(s - 0.0014) - 0.0016, np.abs(v) - 0.0105); a = np.hypot(y - 0.004, v); e = x - 0.2460; c = smax(a - 0.0195 - 0.0008 * np.cos(np.arctan2(v, y - 0.004) * 12), np.abs(e) - 0.0060, 0.003); c = np.maximum(c, -np.maximum(a - 0.0145, 0.0042 - e)); c = np.minimum(c, box(y - 0.024, v - 0.006, e, (0.003, 0.0025, 0.0025), 0.001)); return [give(F, np.minimum(b, c), 'dark', 'rubber', 1), give(F, np.maximum(a - 0.0143, np.abs(e - 0.0034) - 0.0012), 'lens', 'hard', 1)]

# ---------------- head: measured as the head is modelled, then made as large as it is ----------------
def headfield(lo, hi, h):
    at, k = np.array(man.HEAD_AT), man.HEAD_SIZE; F = Field((np.array(lo) - at) * k + at, (np.array(hi) - at) * k + at, h); X, Y, Z = grid(F); return F, X / k, (Y - at[1]) / k + at[1], (Z - at[2]) / k + at[2]
def placed(p): at, k = np.array(man.HEAD_AT), man.HEAD_SIZE; return [tuple((np.array(q) - at) * k + at) for q in p]
def brim(y): return np.interp(y, [-0.110, -0.075, -0.045, -0.015, 0.040, 0.066, 0.090, 0.140], [1.7700, 1.7680, 1.7600, 1.7570, 1.7580, 1.7330, 1.7160, 1.7120]).astype(np.float32)
def shell(x, y, z, o=0.0): a, b, c = x / (0.0985 + o), (y - 0.020) / (0.1215 + o), (z - 1.7600) / (0.1080 + o); r = (np.abs(a) ** 2.25 + np.abs(b) ** 2.25 + np.abs(c) ** 2.25) ** (1 / 2.25); return (r - 1) * 0.105
def helmet():
    F, x, y, z = headfield((0, -0.150, 1.690), (0.130, 0.180, 1.900), 0.0013); s = shell(x, y, z); e = brim(y) - z; out = []; a = np.arctan2(x, -(y - 0.020)); up = np.arctan2(z - 1.760, np.hypot(x, y - 0.020))
    d = smax(np.abs(s + 0.0045) - 0.0045, e, 0.004); d -= 0.0016 * line(e + 0.004, 0.0032) * (s > -0.006); d += 0.0010 * line(x - 0.036 - 0.018 * np.cos((y - 0.02) * 12), 0.0012) * (up > 0.5)      # the cover's seams
    d = np.minimum(d, d - 0.0013 * ss(0.001, -0.001, rect(a - 1.95, up - 0.72, 0.36, 0.17, 0.05) * 0.1) * (s > -0.002)); d -= 0.0013 * ss(0.001, -0.001, np.maximum(x - 0.030, np.abs(y - 0.035) - 0.040)) * (z > 1.84); out.append(give(F, d, 'helmet', 'cloth'))
    # pads inside, seen at the edge
    out.append(give(F, np.maximum(np.maximum(np.abs(s + 0.0145) - 0.0055, e + 0.002), z - 1.800), 'dark', 'cloth'))
    # rails along the sides
    rz = z - 1.7790 - 0.10 * (y - 0.01); r = smax(np.abs(s - 0.0035) - 0.0042, rect(y - 0.008, rz, 0.0600, 0.0110, 0.005), 0.0015); r = r + 0.0022 * ss(0.0008, -0.0008, rect(y - 0.008, rz, 0.0520, 0.0032, 0.002)) * (s > 0.003); r = np.maximum(r, 0.05 - x)
    for yy in (-0.044, 0.060): r = np.minimum(r, np.maximum(np.hypot(y - yy, rz) - 0.0040, np.abs(s - 0.0070) - 0.0022))
    # the mount for night glasses on the brow, with its arm folded up
    m = smax(np.abs(s - 0.0030) - 0.0040, smax(rect(x, z - 1.8080, 0.0215 - 0.12 * np.clip(z - 1.812, 0, 1), 0.0260, 0.006), y + 0.02, 0.002), 0.0015); m = np.maximum(m, -np.maximum(rect(x, z - 1.8080, 0.0095, 0.0150, 0.002), 0.004 - s)); m = np.minimum(m, np.maximum(rect(x, z - 1.8100, 0.0075, 0.0130, 0.002), np.maximum(np.abs(s - 0.0080) - 0.0060, y))); m = np.minimum(m, np.maximum(box(x, 0, z - 1.8310, (0.0165, 1, 0.0055), 0.002), np.maximum(np.abs(s - 0.0100) - 0.0060, y))); out.append(give(F, np.minimum(r, m), 'fitting', 'hard'))
    # a marker light on top, a weight in a pouch behind, elastic cords along the sides
    lt = smax(np.abs(s - 0.0030) - 0.0055, np.maximum(rect(x, y - 0.074, 0.0130, 0.0210, 0.004), 1.80 - z), 0.004); out.append(give(F, lt, 'dark', 'hard')); w = smax(np.abs(s - 0.0080) - 0.0085, smax(rect(x, z - 1.7680, 0.0420, 0.0270, 0.007), 0.06 - y, 0.002), 0.004) - 0.0010 * line(z - 1.782, 0.0016); out.append(give(F, w, 'pouch', 'cloth')); return out

def skin(F): H = Field((0, 0, 0), (0.01, 0.01, 0.01), F.h); H.ax, H.lo, H.d = F.ax, F.lo, np.full(F.d.shape, 0.05, np.float32); man.head(H); man.neck(H); return H
def headset():
    F, x, y, z = headfield((0, -0.125, 1.585), (0.128, 0.110, 1.815), 0.0011); H = skin(F); hd = H.d.copy(); H.soften(80); tight = smin(hd, H.d, 0.010); full = man.beard(x, man.modelled(y, z), z)[1]; tight = tight - 0.80 * full; hd = hd - 0.95 * full; out = []      # tight: a strap under tension runs straight over the hollows of the face
    r = np.sqrt(((y - 0.0385) / 0.0300) ** 2 + ((z - 1.7110) / 0.0365) ** 2); q = (r - 1) * 0.032; cu = smax(q, np.abs(x - 0.0960) - 0.0085, 0.006); cu = np.minimum(cu, smax(q + 0.0080, np.abs(x - 0.1050) - 0.0035, 0.002)) + 0.0010 * line(q + 0.0135, 0.0012); arm = np.maximum(np.abs(x - 0.1035 + 0.10 * (z - 1.74)) - 0.0024, rect(y - 0.030, z - 1.7550, 0.0060, 0.0270, 0.003)); arm = np.minimum(arm, np.maximum(np.abs(x - 0.102) - 0.0050, rect(y - 0.030, z - 1.7810, 0.0100, 0.0080, 0.003))); out.append(give(F, np.minimum(cu, arm), 'cup', 'rubber')); out.append(give(F, smax(q - 0.0015, np.abs(x - 0.0810) - 0.0080, 0.005), 'dark', 'leather'))
    # straps to the chin: cloth lying on the skin
    def along(P): p = np.array(P); d = np.full(np.broadcast(y, z).shape, 9.0, np.float32); return np.minimum.reduce([np.hypot(y - a[0] - t * (b[0] - a[0]), z - a[1] - t * (b[1] - a[1])) for a, b in zip(p, p[1:]) for t in [np.clip(((y - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / ((b - a) @ (b - a)), 0, 1)]])
    g = np.minimum(along([(-0.030, 1.765), (-0.006, 1.690), (-0.030, 1.632), (-0.052, 1.604)]) - 0.0078, along([(0.072, 1.735), (0.040, 1.672), (-0.006, 1.645), (-0.030, 1.630)]) - 0.0070); g = np.maximum(g, np.abs(tight - 0.0022) - 0.0014); g = np.maximum(g, z - 1.766); c = np.maximum(np.maximum(np.abs(hd - 0.0026) - 0.0024, np.hypot((y + 0.058) * 0.9, z - 1.6020) - 0.0135), x - 0.019); out += [give(F, g, 'strap', 'cloth', soft=0), give(F, c, 'cup', 'cloth')]
    out.append(tubes(F, [(placed([(0.1035, 0.018, 1.694), (0.1010, -0.012, 1.676), (0.0850, -0.052, 1.659), (0.0600, -0.086, 1.652), (0.0380, -0.1000, 1.6510)]), 0.0021), (placed([(0.0380, -0.1000, 1.6510), (0.0250, -0.1035, 1.6515)]), 0.0072)], 1, 'dark')); return out

def helmet2():
    """the enemies': cut full over the ears, with a plain cover"""
    F, x, y, z = headfield((0, -0.160, 1.670), (0.135, 0.180, 1.900), 0.0013); zz = np.where(z < 1.760, 1.760 + (z - 1.760) * 0.85, z); s = shell(x, y, zz, 0.002); e = np.interp(y, [-0.110, -0.075, -0.050, -0.028, -0.008, 0.060, 0.090, 0.140], [1.7680, 1.7660, 1.7590, 1.7330, 1.7030, 1.6980, 1.7000, 1.7020]).astype(np.float32) - z; a = np.arctan2(x, -(y - 0.020)); out = []
    d = smax(np.abs(s + 0.0045) - 0.0045, e, 0.004); d -= 0.0018 * line(e + 0.004, 0.0036) * (s > -0.006); d += 0.0010 * line(x - 0.040, 0.0012) * (z > 1.80); d -= 0.0010 * line(x, 0.0030) * (y > 0.03) * (s > -0.004); out.append(give(F, d, 'helmet', 'cloth')); out.append(give(F, np.maximum(np.maximum(np.abs(s + 0.0130) - 0.0045, e + 0.002), z - 1.800), 'dark', 'cloth'))
    return out
def balaclava():
    F, x, y, z = headfield((0, -0.130, 1.560), (0.110, 0.130, 1.780), 0.0012); H = skin(F); hd = H.d.copy(); H.soften(40); d = smin(hd, H.d, 0.012) - 0.0024; o = rect(x, z - 1.7340, 0.0560, 0.0150, 0.012); d = smax(d, -(hd + 0.004), 0.001); d = smax(d, -np.maximum(o, y + 0.02), 0.003); d = np.maximum(d, z - 1.775); d -= 0.0010 * line(o - 0.004, 0.0025) * (y < -0.02); return [give(F, d, 'mask', 'cloth')]
_u = np.linspace(-0.09, 0.09, 721); EDGE = (_u, np.convolve(np.pad(np.interp(np.abs(_u), [0, 0.008, 0.014, 0.020, 0.030, 0.042, 0.055, 0.066, 0.076], [1.7270, 1.7240, 1.7130, 1.7035, 1.6985, 1.7000, 1.7060, 1.7150, 1.7260]), 14, 'edge'), np.hanning(29) / np.hanning(29).sum(), 'valid'))      # the lower edge of the lens
def glasses():
    """shooting glasses after the user's photo: one clear lens hung from a thin black brow bar, hinge blocks at the temples, a rubber nose piece"""
    F, x, y, z = headfield((0, -0.125, 1.680), (0.105, 0.060, 1.775), 0.0008); hd = skin(F).d; r = (np.abs(x / 0.0765) ** 2.5 + np.abs((y - 0.018) / 0.1135) ** 2.5) ** 0.4; s = (r - 1) * 0.085 - 0.10 * (z - 1.730) * (z < 1.730)
    top = 1.7490 + 0.0012 * ss(0.010, 0.020, x) - 0.0030 * ss(-0.075, -0.025, y); low = np.interp(x, *EDGE).astype(np.float32)
    ln = smax(np.abs(s) - 0.0011, np.maximum(np.maximum(low - z, z - top), y + 0.022), 0.0012); ln = np.maximum(ln, 0.0015 - hd)
    half = 0.0019 + 0.0010 * ss(0.016, 0.011, x) + 0.0016 * ss(-0.060, -0.028, y); fr = smax(np.abs(s) - 0.0026, np.maximum(np.abs(z - top) - half, y + 0.018), 0.0016); fr = np.minimum(fr, np.maximum(rect(x, z - top, 0.0085, 0.0016, 0.0012), np.abs(s - 0.0010) - 0.0024))
    ax = 0.0790 + 0.030 * (y + 0.02); hg = box(x - ax + 0.0010, y + 0.0170, z - 1.7435, (0.0030, 0.0085, 0.0058), 0.0018) + 0.0006 * line(y + 0.0150, 0.0008); ar = smax(np.abs(x - ax) - 0.0018, rect(y - 0.012, z - 1.7425 + 0.05 * (y - 0.006), 0.0320, 0.0034, 0.0025), 0.001)
    # the nose piece: two soft pads lying on the sides of the nose, joined under the bar
    a, b = np.array([0.0032, 1.7355]), np.array([0.0165, 1.7120]); e = b - a; t = np.clip(((x - a[0]) * e[0] + (z - a[1]) * e[1]) / (e @ e), 0, 1); v = np.hypot(x - a[0] - t * e[0], z - a[1] - t * e[1]) - 0.0034 - 0.0016 * t
    no = smax(np.maximum(v, y + 0.055), np.abs(hd - 0.0020) - 0.0021, 0.0015); no = smin(no, np.maximum(np.maximum(rect(x, z - 1.7375, 0.0055, 0.0040, 0.002), s - 0.0014), -hd), 0.002)
    def on(px): pz = float(np.interp(px, *EDGE)); q = 1 + 0.10 * (pz - 1.730) * (pz < 1.730) / 0.085; return px, 0.018 - 0.1135 * max(q ** 2.5 - (px / 0.0765) ** 2.5, 0) ** 0.4, pz
    rim = tubes(F, [(placed([on(p) for p in np.linspace(0.0, 0.0735, 26)]), 0.0008)], 0, 'edge', 'edge')
    return [rim, give(F, ln, 'clear', 'clear', soft=0), give(F, np.minimum(np.minimum(fr, hg), np.minimum(ar, no)), 'dark', 'rubber', soft=0)]

# ---------------- colours ----------------
SHIFT = dict(vest=(0.10, 0.20), pouch=(0.47, 0.63), admin=(0.80, 0.33), pack=(0.25, 0.71), pad=(0.12, 0.36), belt=(0.60, 0.05), helmet=(0.33, 0.44))
FLAT = dict(edge=(0.55, 0.58, 0.58), clear=(0.80, 0.82, 0.82), mask=(0.070, 0.066, 0.060), mag=(0.022, 0.022, 0.023), dark=(0.020, 0.020, 0.021), radio=(0.040, 0.050, 0.034), strap=(0.170, 0.132, 0.085), bungee=(0.185, 0.145, 0.095), shell=(0.190, 0.142, 0.092), fitting=(0.175, 0.130, 0.085), cup=(0.150, 0.118, 0.078), lens=(0.006, 0.006, 0.007), cord=(0.02, 0.02, 0.02))
def tone(key, v):
    if key in FLAT: return plain(FLAT[key], len(v))
    x, y, z = v.T; behind = y.min() > 0.02 and x.min() * x.max() < 0; du, dz = SHIFT[key]
    if key == 'helmet': c = camo(np.arctan2(x, -(y - 0.02)) * 0.115 + du, np.arctan2(z - 1.76, np.hypot(x, y - 0.02)) * 0.115 + dz)
    elif key == 'pack' and y.max() > 0.24: face = y > 0.166 - 0.9 * x * x + deep(z) + 0.002; c = camo(x + np.sign(x) * np.maximum(0.166 - 0.9 * x * x + deep(z) - 0.004 - y, 0) + du, z + dz + face * (0.31 + 0.23 * (z > ZIPS[0]) + 0.19 * (z > ZIPS[1])))
    elif key == 'pad': c = camo(x + du, z + y + dz)
    elif key == 'pack': c = camo(x + du, z + dz + (y > 0.225) * 0.31)
    else: c = camo((x if behind else np.arctan2(x, -y) * 0.165) + du, z + dz)
    if key == 'vest': c = over(c, (0.185, 0.145, 0.095), (rect(x, z - 1.425, 0.082, 0.040, 0.004) < 0) * (y < 0) * 1.0)
    if key == 'admin': c = over(c, (0.175, 0.138, 0.090), (rect(x, z - 1.4120, 0.040, 0.0190, 0.003) < 0) * 1.0)
    if key == 'pack' and y.max() > 0.24:
        for z0 in ZIPS: c = over(c, (0.440, 0.360, 0.245), face * (np.abs(x) < 0.107) * (np.abs(z - z0) < 0.0062)); c = over(c, (0.170, 0.130, 0.080), face * (np.abs(x) < 0.105) * (np.abs(z - z0) < 0.0015))
        c = over(c, (0.120, 0.095, 0.060), (np.abs(x) < 0.066) * (np.abs(z - topzip(x)) < 0.0022) * (y > 0.20))
    elif key == 'pack': c = over(c, (0.175, 0.138, 0.090), (rect(x, z - 1.402, 0.0420, 0.0190, 0.003) < 0) * (y > 0.20) * 1.0)
    return c
def sew(key, v):
    """how far each point is from a row of stitches"""
    x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; e = np.ones(len(v))
    if key == 'vest': return np.where(z > 1.505, np.abs(x - 0.090) - 0.0260, np.where(np.abs(y) > 0.10, outline(x, z) + 0.0060, 1.0))
    if key == 'admin': return rect(x, z - 1.420, 0.0740, 0.0360, 0.005) + 0.0045
    if key == 'pack' and y.max() > 0.24: return np.where(y > 0.166 - 0.9 * x * x + deep(z), np.minimum.reduce([np.abs(arch(x, z) + 0.0230)] + [np.abs(np.abs(z - q) - 0.0100) + (x > 0.103) for q in ZIPS]), 1.0)
    if key == 'pack': return rect(x, z - 1.325, 0.1080, 0.1300, 0.016) + 0.0100
    if key == 'belt': return np.abs(z - 1.020) - 0.0200
    return e
GROUPS = dict(vest=[vest], pouches=[pouches, wires, belly], side=[side], pack=[crye, carry], flat=[flat], belt=[belt, watch], holster=[holster], helmet=[helmet, glasses], headset=[headset], black_chest=[closed, wires, belly], black_head=[helmet2, balaclava])
# what each of them wears
WEARS = dict(camo=['vest', 'pouches', 'side', 'pack', 'belt', 'holster', 'helmet', 'headset'], camoblack=['vest', 'black_chest', 'side', 'flat', 'belt', 'holster', 'black_head'])

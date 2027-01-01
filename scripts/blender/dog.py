"""The dog: a Belgian Malinois, 62 cm at the shoulder, sculpted as distance fields (shapes.py). blender --background --factory-startup --python dog.py -- OUT_FOLDER [grid in mm]
Writes OUT/dog.npz: fur (body, corners and triangles) and what is apart from it (eyes, teeth, tongue, claws). Blender's axes: z up, nose towards -y, his left +x."""
import bpy, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shapes import Field, cap, ell, muscle, almond, eye_frame, EYE_R
WOLF = bool(os.environ.get('WOLF'))      # the same bones in a grey wolf's skin: no harness, a heavy winter coat, big feet (wolfall.sh)
A = sys.argv[sys.argv.index('--') + 1:]; OUT = A[0]; H = float(A[1]) / 1000 if len(A) > 1 else 0.003; os.makedirs(OUT, exist_ok=True)
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
# measured along him: f forward, x out, z up -> Blender (x, -f, z)
P = lambda x, f, z: (x, -f, z)
def body(F):
    c = lambda a, b, r, s=None, k=0.03: F.put(cap(P(*a), P(*b), r, s), k)
    e = lambda p, r, rx=0, ry=0, rz=0, k=0.03, cut=False: F.put(ell(P(*p), r, rx, ry, rz), k, cut)       # r: half its width, length, height; rx: nose up is negative
    m = lambda a, b, r, flat=None, k=0.02: F.put(muscle(P(*a), P(*b), r, flat), k)
    # ribcage: deep and narrow, down to the elbows; loin; croup
    e((0, 0.130, 0.462), (0.094, 0.190, 0.142), -3, k=0.02); e((0, 0.210, 0.448), (0.078, 0.115, 0.112), -10, k=0.05); e((0, 0.01, 0.478), (0.092, 0.18, 0.118), 6, k=0.05)
    e((0, -0.10, 0.500), (0.074, 0.17, 0.095), 6, k=0.06); e((0, -0.215, 0.500), (0.078, 0.108, 0.090), -10, k=0.05)
    c((0, 0.17, 0.580), (0, -0.17, 0.562), 0.036, 0.038, 0.06); e((0, 0.185, 0.592), (0.036, 0.085, 0.034), -8, k=0.05)      # back line, withers
    e((0, 0.292, 0.452), (0.046, 0.045, 0.078), -14, k=0.05)            # breastbone
    # neck: strong, with the ruff, deepest at the throat
    c((0, 0.215, 0.525), (0, 0.375, 0.705), 0.086, 0.062, 0.06); c((0, 0.28, 0.47), (0, 0.385, 0.665), 0.074, 0.056, 0.05); c((0, 0.15, 0.565), (0, 0.345, 0.742), 0.044, 0.044, 0.05)
    # shoulder blade and upper arm, only just to be made out under the coat
    e((0.060, 0.215, 0.495), (0.032, 0.066, 0.110), 24, k=0.05); m((0.068, 0.285, 0.450), (0.078, 0.155, 0.335), 0.036, 0.050, 0.05); m((0.070, 0.12, 0.44), (0.080, 0.145, 0.320), 0.030, 0.050, 0.04)
    # foreleg: straight, flat bone, a knot at the wrist, a slightly sloping pastern
    c((0.080, 0.158, 0.340), (0.077, 0.172, 0.215), 0.0320, 0.0225, 0.030); m((0.080, 0.178, 0.345), (0.077, 0.180, 0.190), 0.0255, 0.030, 0.02); c((0.077, 0.172, 0.23), (0.074, 0.174, 0.130), 0.0205, 0.0175, 0.015)
    e((0.080, 0.124, 0.342), (0.013, 0.018, 0.022), 20, k=0.025); e((0.074, 0.176, 0.128), (0.0190, 0.0205, 0.024), k=0.014); c((0.074, 0.174, 0.125), (0.073, 0.196, 0.050), 0.0172, 0.0182, 0.015); e((0.074, 0.158, 0.108), (0.008, 0.009, 0.011), k=0.008)
    # thigh, second thigh, hock and its tendon
    e((0.060, -0.220, 0.425), (0.042, 0.088, 0.130), -10, k=0.05); m((0.066, -0.235, 0.50), (0.074, -0.165, 0.305), 0.044, 0.072, 0.04); m((0.062, -0.270, 0.47), (0.068, -0.245, 0.26), 0.036, 0.050, 0.04)
    e((0.074, -0.168, 0.322), (0.028, 0.032, 0.044), k=0.045); c((0.073, -0.172, 0.305), (0.066, -0.290, 0.180), 0.038, 0.0180, 0.03); m((0.070, -0.205, 0.315), (0.066, -0.280, 0.195), 0.027, 0.036, 0.02); c((0.066, -0.250, 0.255), (0.065, -0.322, 0.178), 0.014, 0.0095, 0.018)
    e((0.065, -0.303, 0.168), (0.0165, 0.0210, 0.0225), -20, k=0.012); e((0.065, -0.322, 0.178), (0.0095, 0.0100, 0.013), k=0.012); c((0.065, -0.300, 0.160), (0.064, -0.289, 0.050), 0.0172, 0.0165, 0.012)
    e((0.046, -0.115, 0.390), (0.024, 0.080, 0.042), 26, k=0.06)       # the fold of skin at the flank
    # paws: arched, tight toes, a pad under them
    for x0, f0, s in PAWS:
        e((x0, f0 - 0.004, 0.034), (0.0240 * s, 0.030 * s, 0.024), -12, k=0.018)
        for dx, df in TOES:
            c((x0 + dx * s * 0.8, f0 + (df - 0.006) * s, 0.031), (x0 + dx * s, f0 + (df + 0.013) * s, 0.0170), 0.0105 * s, 0.0102 * s, 0.005); e((x0 + dx * s, f0 + (df + 0.008) * s, 0.009), (0.0078 * s, 0.0105 * s, 0.008), k=0.004)
        e((x0, f0 - 0.010, 0.011), (0.0150 * s, 0.0125 * s, 0.010), k=0.005)
PAWS = ((0.073, 0.219, 1.24), (0.064, -0.266, 1.14)) if WOLF else ((0.073, 0.217, 1.06), (0.064, -0.268, 0.98)); TOES = ((-0.0170, 0.004), (-0.0062, 0.018), (0.0062, 0.018), (0.0170, 0.004))
def wolf(F):
    """what a wolf has that a Malinois has not, from photographs: a mane over neck and shoulders, whiskers of fur from ear to throat that make the
    face wide, a shaggy brisket and belly, trousers behind, a heavier muzzle"""
    c = lambda a, b, r, s=None, k=0.03: F.put(cap(P(*a), P(*b), r, s), k)
    e = lambda p, r, rx=0, ry=0, rz=0, k=0.03: F.put(ell(P(*p), r, rx, ry, rz), k)
    c((0, 0.190, 0.545), (0, 0.345, 0.690), 0.108, 0.086, 0.05); c((0, 0.265, 0.455), (0, 0.355, 0.640), 0.084, 0.078, 0.05); c((0, 0.06, 0.575), (0, 0.300, 0.728), 0.050, 0.060, 0.05)
    e((0, 0.275, 0.430), (0.066, 0.070, 0.100), -16, k=0.05); e((0, 0.10, 0.385), (0.066, 0.190, 0.082), -4, k=0.05); e((0, -0.09, 0.448), (0.064, 0.16, 0.075), 10, k=0.05)
    c((0, 0.12, 0.588), (0, -0.20, 0.570), 0.042, 0.044, 0.06); e((0, -0.235, 0.515), (0.082, 0.100, 0.088), -14, k=0.05); e((0.052, -0.275, 0.420), (0.040, 0.070, 0.120), -12, k=0.05)
    # the head, by a photograph taken from straight in front, its eyes 64 mm apart: 165 mm across the ears, 210 across the whiskers below them, the crown 7 cm over the eyes
    e((0, 0.392, 0.772), (0.064, 0.064, 0.046), 16, k=0.03); e((0.036, 0.396, 0.748), (0.042, 0.050, 0.050), 14, k=0.03); e((0, 0.450, 0.772), (0.034, 0.050, 0.024), 20, k=0.02)
    e((0.060, 0.378, 0.692), (0.043, 0.036, 0.066), 20, 8, -16, k=0.022); e((0.048, 0.366, 0.628), (0.046, 0.046, 0.062), 24, 14, 0, k=0.035); e((0, 0.380, 0.632), (0.058, 0.052, 0.056), 30, k=0.04)
    e((0.038, 0.446, 0.712), (0.026, 0.050, 0.030), 16, 0, -14, k=0.02)      # cheekbone and the muscle under it
    # the muzzle: broad at its root, its top flat, the whisker beds full, the lips hanging a little over the jaw
    c((0.010, 0.470, 0.744), (0.0070, 0.584, 0.7165), 0.0270, 0.0170, 0.014); c((0.0165, 0.470, 0.713), (0.0135, 0.578, 0.6915), 0.0290, 0.0180, 0.012); e((0.0150, 0.566, 0.7010), (0.0170, 0.030, 0.0155), 14, 0, -8, k=0.008)
    # a low brow, and the eye: set where its front stands just proud of the skin, with nothing of the muzzle before it
    c((0.021, 0.505, 0.7690), (0.044, 0.476, 0.7755), 0.0050, 0.0055, 0.028); a_, u_, w_ = eye_frame(); c0 = np.array(P(0.0318, 0.4875, 0.7556)); out_ = 0
    for t in np.arange(0, 0.03, 0.0005):
        i = [int(np.argmin(np.abs(F.ax[j] - (c0 + a_ * t)[j]))) for j in range(3)]; out_ = t if F.d[i[0], i[1], i[2]] < 0 else out_
    EYE[:] = list(c0 + a_ * (out_ + 0.0004 - EYE_R)); print('eye: skin', round(out_ * 1000, 1), 'mm out'); at = np.array(EYE)
    for t_, ph_ in ((72, -22), (76, 0), (66, -40)):      # the cheek comes up to the outer corner, level with the lid
        t_, ph_ = np.radians(t_), np.radians(ph_); q_ = np.array(EYE) + 0.0067 * (a_ * np.cos(t_) * np.cos(ph_) + u_ * np.sin(t_) * np.cos(ph_) + w_ * np.sin(ph_)); F.put((lambda x, y, z, q=q_: np.sqrt((x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2) - 0.0052, q_ - 0.0055, q_ + 0.0055), 0.008)
    for k_, i_, r_ in ((0.0190, 0.005, 0.0100), (0.0225, 0.012, 0.0105), (0.0290, 0.018, 0.0110)):      # the hollow from the inner corner down the side of the muzzle, so that he sees past it
        q_ = np.array(EYE) + a_ * k_ - u_ * i_; F.put((lambda x, y, z, q=q_, r=r_: np.sqrt((x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2) - r, q_ - r_, q_ + r_), 0.009, True)
    def slit(x, y, z):      # the opening: an almond seen from the middle of the eye, and nothing cut away round it
        q = [v - c_ for v, c_ in zip((x, y, z), EYE)]; d = np.sqrt(q[0] ** 2 + q[1] ** 2 + q[2] ** 2) + 1e-6; dot = lambda n: q[0] * n[0] + q[1] * n[1] + q[2] * n[2]
        t, ph = np.degrees(np.arctan2(dot(u_), dot(a_))), np.degrees(np.arcsin(np.clip(dot(w_) / d, -1, 1))); hi, lo = almond(t); return np.maximum(np.maximum(np.maximum(ph - hi, lo - ph) - 5, np.abs(t) - 62) * np.radians(1) * d, d - 0.0150)
    F.put((slit, np.array(EYE) - 0.022, np.array(EYE) + 0.022), 0.0015, True)
EYE = [0.0318, -0.4875, 0.7556]
def lids():
    """the skin round the eye: thin at its edge, thicker where it runs out into the fur"""
    c0 = np.array(EYE); a, u, w = eye_frame(); S = []
    def at(t, ph, r): t, ph = np.radians(t), np.radians(ph); return c0 + r * (a * np.cos(t) * np.cos(ph) + u * np.sin(t) * np.cos(ph) + w * np.sin(ph))
    T = np.linspace(-62, 52, 26); E = almond(T)
    for up, e in ((1, E[0]), (-1, E[1])):
        for o in range(7):
            q = [at(t * (1 + 0.05 * o), p + up * (4 + o * 7), EYE_R + 0.0007 + 0.0009 * np.sin(min(o, 3) / 3 * np.pi / 2) - 0.0008 * max(0, o - 3) - 0.0022 * np.clip((t - 30) / 22, 0, 1)) for t, p in zip(T, e)]; S += [cap(x, y, 0.0010 + 0.00028 * o) for x, y in zip(q, q[1:])]
    return S
def shag(F):
    """locks of the coat, standing off where it is long: along the way the hair lies, a few millimetres high"""
    X, Y, Z_ = F.ax[0][:, None, None], F.ax[1][None, :, None], F.ax[2][None, None, :]; f = -Y; S = np.sin
    u = f * 0.94 + Z_ * 0.34; w = Z_ * 0.94 - f * 0.34      # along the hair, and across it
    n = S(w * 210 + 2.2 * S(u * 31) + X * 95) * 0.5 + S(w * 133 - 1.7 * S(u * 47 + 1) - X * 150 + 2) * 0.5; n = n * (0.65 + 0.35 * S(u * 90 + w * 40))
    q = lambda a, b, v: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1)); long_ = q(0.30, 0.38, Z_) * (1 - 0.9 * q(0.40, 0.44, f) * q(0.60, 0.66, Z_)) * (0.45 + 0.55 * np.maximum(q(0.10, 0.22, f), np.maximum(q(0.44, 0.37, Z_), q(-0.20, -0.27, f))))
    F.d -= (0.0017 * n * long_).astype(np.float32)
def head(F):
    c = lambda a, b, r, s=None, k=0.01: F.put(cap(P(*a), P(*b), r, s), k)
    e = lambda p, r, rx=0, ry=0, rz=0, k=0.012, cut=False: F.put(ell(P(*p), r, rx, ry, rz), k, cut)
    # skull: flat on top, long; the muzzle as long as it and in line, a small step at the eyes. The head slopes 16 degrees down
    e((0, 0.415, 0.742), (0.061, 0.076, 0.054), 12, k=0.03); e((0, 0.370, 0.750), (0.046, 0.052, 0.048), 12, k=0.04); e((0.036, 0.425, 0.718), (0.034, 0.062, 0.044), 14, k=0.03); e((0.020, 0.455, 0.768), (0.024, 0.036, 0.014), 14, k=0.02)
    # the muzzle, blunt and deep, with the lips over the teeth
    c((0, 0.470, 0.735), (0, 0.582, 0.7085), 0.0340, 0.0225, 0.025); c((0, 0.475, 0.756), (0, 0.592, 0.7235), 0.0165, 0.0115, 0.018)
    c((0.0165, 0.470, 0.713), (0.0125, 0.580, 0.6900), 0.0265, 0.0165, 0.012); c((0.006, 0.585, 0.697), (0.004, 0.594, 0.7040), 0.0120, 0.0100, 0.012)
    e((0.036, 0.462, 0.728), (0.017, 0.042, 0.022), 16, k=0.018)       # cheekbone
    # the sockets, with a brow over them
    e((0.0385, 0.494, 0.7565), (0.0100, 0.0135, 0.0088), 10, 0, -28, k=0.006, cut=True); c((0.026, 0.502, 0.7670), (0.045, 0.476, 0.7655), 0.0052, 0.0058, 0.016); c((0.030, 0.508, 0.7455), (0.045, 0.482, 0.7450), 0.0050, 0.0050, 0.008)
    # lower jaw, hanging open as he pants; then the mouth cut in between them
    c((0.034, 0.425, 0.692), (0.0140, 0.545, 0.6320), 0.0220, 0.0120, 0.014); c((0.0, 0.46, 0.667), (0, 0.557, 0.6310), 0.0190, 0.0125, 0.014); e((0, 0.415, 0.688), (0.044, 0.066, 0.038), 26, k=0.04)
def mouth(F):
    e = lambda p, r, rx=0, ry=0, rz=0, k=0.003: F.put(ell(P(*p), r, rx, ry, rz), k, True)
    e((0, 0.572, 0.6605), (0.050, 0.098, 0.0135), 24, k=0.004); e((0, 0.520, 0.682), (0.050, 0.050, 0.0060), 22, k=0.004)
def nose(cut):
    e = lambda p, r, rx=0, ry=0, rz=0: ell(P(*p), r, rx, ry, rz)
    return [e((0.0070, 0.6135, 0.7180), (0.0034, 0.0050, 0.0040), 0, 0, 25), e((0.0135, 0.6075, 0.7135), (0.0050, 0.0065, 0.0016), 0, 20, 40), e((0, 0.616, 0.707), (0.0008, 0.007, 0.007))] if cut else [e((0, 0.6010, 0.7180), (0.0175, 0.0125, 0.0130), 8), e((0.0075, 0.6060, 0.7170), (0.0085, 0.0070, 0.0085)), e((0, 0.603, 0.7060), (0.0085, 0.0080, 0.0085))]
def leaf():
    """an ear: 11 cm tall, 6 wide at its foot, a shell with its hollow to the front and a little outwards"""
    a = np.array([0.040, -0.390, 0.772], np.float32); t = np.array([0.064, -0.398, 0.888], np.float32)
    if WOLF: a, t = np.array([0.054, -0.372, 0.790], np.float32), np.array([0.070, -0.370, 0.886], np.float32)      # (shorter, wider apart and rounder than a shepherd's)
    L = float(np.linalg.norm(t - a)); u = (t - a) / L; n = np.array([0.55, -0.83, 0.0], np.float32); n -= u * (n @ u); n /= np.linalg.norm(n); w = np.cross(u, n)
    def g(x, y, z):
        p = [x - a[0], y - a[1], z - a[2]]; s = sum(p[i] * u[i] for i in range(3)) / L; d = sum(p[i] * n[i] for i in range(3)); q = sum(p[i] * w[i] for i in range(3)); k = np.clip(s, 0, 1)
        wide = (0.0355 if WOLF else 0.0335) * np.clip(1 - k ** (1.65 if WOLF else 1.75), 0, 1) ** 0.72 + 0.0012; bend = 0.022 * (1 - 0.75 * k); r = np.clip(np.abs(q) / wide, 0, 1.4); mid = -bend * (1 - r * r) + 0.004
        return np.maximum(np.maximum(np.abs(d - mid) * 0.72 - 0.0025, (np.abs(q) - wide) * 0.8), np.maximum(-0.26 - s, s - 1.0) * L)
    return g, np.array([0.0, -0.45, 0.735]), np.array([0.12, -0.33, 0.895])
F = Field((0, -0.68, -0.005), (0.17, 0.49, 0.90), H); F.d[:] = 0.05; body(F); head(F); WOLF and (wolf(F), shag(F)); F.soften(1); mouth(F)
F.d[..., F.ax[2] < 0.0012] = 0.05
o = F.mesh('fur'); print('fur', len(o.data.vertices))
parts = {}
def keep(name, *shapes, h=0.0008, k=0.001, side=0, cut=(), soft=0):
    lo = np.min([s[1] for s in shapes], 0) - 0.004; hi = np.max([s[2] for s in shapes], 0) + 0.004; G = Field((0, lo[1], lo[2]), (hi[0], hi[1], hi[2]), h)
    for s in shapes: G.put(s, k)
    for s in cut: G.put(s, k, True)
    if soft: G.soften(soft)
    parts[name] = G.mesh(name)
# tail: hangs to the hock with a slight curve, bushiest in the middle. A piece of its own, its root inside the croup: grown together with it, the skin between them would stretch when he lifts it
at_ = lambda t: (0, -0.268 - 0.150 * t ** 0.7 - 0.045 * t ** 5, 0.560 - 0.390 * t + 0.02 * t ** 4); th_ = lambda t: (0.030 + 0.020 * np.sin(np.pi * min(1, t * 1.12) ** 1.2) - 0.020 * t ** 5 + 0.0022 * np.sin(t * 61)) if WOLF else 0.024 + 0.010 * np.sin(np.pi * min(1, t * 1.25) ** 1.2) - 0.015 * t ** 4
keep('tail', *[cap(P(*at_(i / 23)), P(*at_(min(1, (i + 1) / 23))), th_(i / 23), th_(min(1, (i + 1) / 23))) for i in range(24)], h=0.0018, k=0.012)
keep('ears', leaf(), h=0.0007, soft=4)
keep('nose', *nose(False), cut=nose(True), h=0.0006, k=0.006)
keep('eye', ell(EYE, (EYE_R,) * 3) if WOLF else ell(P(0.0318, 0.4875, 0.7556), (0.0118, 0.0118, 0.0118)))
if WOLF: keep('lids', *lids(), h=0.0005, k=0.0016, soft=1)
def gap(x, f):
    """where the roof and the floor of the mouth are, at x out and f forward"""
    i, j = np.searchsorted(F.ax[0], x), np.searchsorted(F.ax[1], -f); d = F.d[i, j]; z = F.ax[2]; m = np.where((z > 0.58) & (z < 0.75) & (d < 0))[0]; q = np.where(np.diff(m) > 2)[0]
    return (z[m[q[-1] + 1]], z[m[q[-1]]]) if len(q) else (z[m[0]], z[m[0]] - 0.05)
def row(R, up): return [cap(P(x, f, gap(x, f)[0] + 0.004), P(x, f - 0.001, gap(x, f)[0] - l), r, r * 0.35) if up else cap(P(x, f, gap(x, f)[1] - 0.004), P(x, f + 0.001, gap(x, f)[1] + l), r, r * 0.35) for x, f, l, r in R]
keep('teethUp', *row(((0.0150, 0.570, 0.0125, 0.0036), (0.0030, 0.583, 0.0030, 0.0024), (0.0085, 0.580, 0.0036, 0.0025), (0.0185, 0.556, 0.004, 0.0032), (0.0215, 0.540, 0.005, 0.0038), (0.0245, 0.521, 0.007, 0.0050)), True), h=0.0006)
keep('teethLow', *row(((0.0145, 0.549, 0.0130, 0.0036), (0.0025, 0.558, 0.0042, 0.0022), (0.0072, 0.556, 0.0046, 0.0023), (0.0145, 0.536, 0.0055, 0.0030), (0.0170, 0.520, 0.0065, 0.0036), (0.0205, 0.500, 0.0080, 0.0050)), False), h=0.0006)
# the tongue lies on the floor of his mouth, goes over the small teeth in front and between the two fangs, and only then hangs, wide, over the edge
z0, z1 = gap(0.001, 0.553)[1], gap(0.001, 0.530)[1]; way = [(0.480, z1 + 0.0265, 0.0130), (0.505, z1 + 0.0185, 0.0130), (0.530, gap(0.001, 0.530)[1] + 0.0095, 0.0100), (0.550, z0 + 0.0125, 0.0082), (0.566, z0 + 0.0075, 0.0098), (0.577, z0 - 0.0050, 0.0135), (0.584, z0 - 0.0215, 0.0160), (0.587, z0 - 0.0330, 0.0155), (0.588, z0 - 0.0430, 0.0100)]
u = np.linspace(0, len(way) - 1, 61); w = np.array(way); q = np.stack([np.interp(u, range(len(w)), w[:, i]) for i in range(3)], -1)
for _ in range(6): q[1:-1] = 0.25 * q[:-2] + 0.5 * q[1:-1] + 0.25 * q[2:]
keep('tongue', *[ell(P(0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ((a[2] + b[2]) / 2, 0.0042, 0.0026), float(np.degrees(np.arctan2(a[1] - b[1], b[0] - a[0])))) for a, b in zip(q[:-1], q[1:])], k=0.003, h=0.0007)
# ---------------- the harness ----------------
# Everything lies on the coat at a set height, so it is made from the distance to his trunk (without legs or head): a padded saddle over
# back and ribs, a breast strap, two girth straps behind the elbows, webbing to hang things on, a handle, a lead ring, a strobe.
trunk = Field((0, -0.44, 0.27), (0.17, 0.27, 0.70), 0.0016)
c = lambda a, b, r, q=None, k=0.03: trunk.put(cap(P(*a), P(*b), r, q), k); e = lambda p, r, rx=0, k=0.03: trunk.put(ell(P(*p), r, rx), k)
e((0, 0.130, 0.462), (0.094, 0.190, 0.142), -3, 0.02); e((0, 0.210, 0.448), (0.078, 0.115, 0.112), -10, 0.05); e((0, 0.01, 0.478), (0.092, 0.18, 0.118), 6, 0.05); e((0, -0.10, 0.500), (0.074, 0.17, 0.095), 6, 0.06)
c((0, 0.17, 0.580), (0, -0.17, 0.562), 0.036, 0.038, 0.06); e((0, 0.185, 0.592), (0.036, 0.085, 0.034), -8, 0.05); e((0, 0.292, 0.452), (0.046, 0.045, 0.078), -14, 0.05); c((0, 0.215, 0.525), (0, 0.375, 0.705), 0.086, 0.062, 0.06); c((0, 0.28, 0.47), (0, 0.385, 0.665), 0.074, 0.056, 0.05); c((0, 0.15, 0.565), (0, 0.345, 0.742), 0.044, 0.044, 0.05); e((0.060, 0.215, 0.495), (0.032, 0.066, 0.110), 24, 0.05); trunk.put(muscle(P(0.068, 0.285, 0.450), P(0.078, 0.155, 0.335), 0.036, 0.050), 0.05)
trunk.soften(2); trunk.far(0.06); D = trunk.d; X, Y, Zz = trunk.ax[0][:, None, None], trunk.ax[1][None, :, None], trunk.ax[2][None, None, :]; Fo = -Y
box = lambda *q: np.maximum.reduce(np.broadcast_arrays(*q)); smin = lambda a, b, k: np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k); shell = lambda lo, hi: np.maximum(lo - D, D - hi)
round_ = lambda a, b, r: np.minimum(np.maximum(a, b), -0.0) + np.sqrt(np.maximum(a + r, 0) ** 2 + np.maximum(b + r, 0) ** 2) - r      # two edges meeting in a rounded corner
low = 0.440 + 0.00 * Fo; front = 0.205 - 0.55 * np.maximum(0.545 - Zz, 0) * 0.35; rear = -0.085 + 0.18 * np.maximum(0.50 - Zz, 0)
sad = round_(round_(low - Zz, Fo - front, 0.030), rear - Fo, 0.030)      # the outline of the saddle: less than nothing inside it
kit = {}
kit['saddle'] = box(shell(0.0015, 0.0100), sad)
kit['bind'] = box(shell(0.0030, 0.0122), np.abs(sad + 0.0045) - 0.0050)
rows = [0.470, 0.500, 0.530]; web = np.full(D.shape, 0.05, np.float32)
for z0 in rows:
    seg = np.abs((Fo + 0.005) % 0.0380 - 0.0190)      # sewn down every 38 mm, standing off a little in between
    web = np.minimum(web, box(shell(0.0092, 0.0118 + 0.0022 * np.clip(seg / 0.006, 0, 1) * 0 + np.where(seg < 0.016, 0.0016, 0)), np.abs(Zz - z0) - 0.0115, -0.062 - Fo, Fo - 0.158))
kit['molle'] = web
kit['patch'] = box(shell(0.0110, 0.0160), round_(np.abs(Zz - 0.572) - 0.017, np.abs(Fo - 0.055) - 0.040, 0.004))       # a loop panel, left bare
ring = lambda f0, wide, lo, hi, tilt=0.0: box(shell(lo, hi), np.abs(Fo - f0 - tilt * (0.45 - Zz)) - wide)
kit['girth'] = np.minimum(box(ring(0.072, 0.0190, 0.0010, 0.0048), Zz - 0.462), box(ring(0.004, 0.0190, 0.0010, 0.0048), Zz - 0.462))
kit['girth'] = np.minimum(kit['girth'], box(shell(0.0010, 0.0052), X - 0.022, Zz - 0.42, -0.015 - Fo, Fo - 0.330))       # along the breastbone, joining them
band = 0.432 + 0.20 * (0.30 - Fo)      # the breast strap, padded, level across the point of the shoulder
kit['breast'] = box(shell(0.0015, 0.0085), np.abs(Zz - band) - 0.0225, 0.165 - Fo)
kit['breastWeb'] = box(shell(0.0080, 0.0108), np.abs(Zz - band) - 0.0120, 0.160 - Fo)
buck = np.full(D.shape, 0.05, np.float32)
for f0 in (0.072, 0.004):
    buck = np.minimum(buck, box(shell(0.0035, 0.0125), round_(np.abs(Fo - f0) - 0.0225, np.abs(Zz - 0.424) - 0.024, 0.006))); buck = np.maximum(buck, -box(shell(0.0088, 0.02), np.abs(Fo - f0) - 0.0110, np.abs(np.abs(Zz - 0.424) - 0.0125) - 0.0045))
kit['buckle'] = buck
def kitmesh(n, d): d = d.astype(np.float32); parts[n] = trunk.mesh(n, d)
for n, d in kit.items(): kitmesh(n, d)
def top(f):      # how high the top of the back is there
    j = np.searchsorted(trunk.ax[1], -f); return float(trunk.ax[2][np.where(trunk.d[0, j] < 0)[0][-1]])
g = [(0.069 + 0.062 * np.cos(v), 0.006 + 0.034 * np.sin(v) ** 0.6) for v in np.linspace(0, np.pi, 15)]; pts = [(0, f, top(f) + h) for f, h in g]
keep('handle', *[cap(P(*a), P(*b), 0.0062 + 0.0026 * (3 < i < 10)) for i, (a, b) in enumerate(zip(pts, pts[1:]))], k=0.003)
t = top(-0.060); keep('ring', *[cap(P(0.015 * np.sin(a), -0.062 - 0.004 * np.cos(a), t + 0.024 + 0.015 * np.cos(a)), P(0.015 * np.sin(a + 0.4), -0.062 - 0.004 * np.cos(a + 0.4), t + 0.024 + 0.015 * np.cos(a + 0.4)), 0.0026) for a in np.arange(0, 3.2, 0.4)], h=0.0007, k=0.001)
def slab(c, h, r):
    c, h = np.array(P(*c), np.float32), np.array((h[0], h[1], h[2]), np.float32)
    def f(x, y, z): q = [np.abs(v - c[i]) - (h[i] - r) for i, v in enumerate((x, y, z))]; return np.sqrt(sum(np.maximum(v, 0) ** 2 for v in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
    return f, c - h, c + h
t = top(-0.022); keep('strobe', slab((0, -0.022, t + 0.016), (0.014, 0.022, 0.0095), 0.004), slab((0, -0.022, t + 0.010), (0.021, 0.0265, 0.003), 0.002), h=0.0008); keep('lens', ell(P(0, -0.018, t + 0.0255), (0.0085, 0.0085, 0.0055)), h=0.0008)
if WOLF:      # (nobody has harnessed him)
    for n_ in [*kit, 'handle', 'ring', 'strobe', 'lens']: bpy.data.objects.remove(parts.pop(n_))
claws = []
for x0, f0, s in PAWS:
    for dx, df in TOES: claws.append(cap(P(x0 + dx * s, f0 + (df + 0.018) * s, 0.0165), P(x0 + dx * s * 1.05, f0 + (df + 0.030) * s, 0.0065), 0.0036, 0.0012))
parts['claws'] = None
G = Field((0, -0.27, 0), (0.11, 0.28, 0.03), 0.001)
for s in claws: G.put(s, 0.001)
parts['claws'] = G.mesh('claws')
Z = {}
for n, q in [('fur', o), *parts.items()]:
    me = q.data; me.calc_loop_triangles(); v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); m = np.empty(len(v), np.float32); me.vertices.foreach_get('normal', m)
    Z[n + '_v'], Z[n + '_f'], Z[n + '_n'] = v.reshape(-1, 3), t.reshape(-1, 3), m.reshape(-1, 3)
import json
T = os.path.join(OUT, 'dogparts'); os.makedirs(T, exist_ok=True); json.dump([float(v) for v in EYE] if WOLF else [], open(f'{T}/eye.json', 'w')); names = [k[:-2] for k in Z if k.endswith('_v')]
for i, n in enumerate(names): Z[n + '_v'].astype(np.float32).tofile(f'{T}/{i}.v'); Z[n + '_n'].astype(np.float32).tofile(f'{T}/{i}.n'); Z[n + '_f'].astype(np.uint32).tofile(f'{T}/{i}.f')
json.dump([dict(name=n) for n in names], open(f'{T}/parts.json', 'w'))
np.savez(os.path.join(OUT, 'dog.npz'), **Z); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'dog.blend')); print('done', {k: len(v) for k, v in Z.items() if k.endswith('_f')})

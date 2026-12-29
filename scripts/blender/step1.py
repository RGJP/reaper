"""blender --background --factory-startup --python scripts/blender/step1.py -- OUT_FOLDER [head|body|both]"""
import bpy, sys, os, time, math, numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import man; from shapes import Field; from kit import noise
OUT, WHAT = (sys.argv[sys.argv.index('--') + 1:] + ['both'])[:2]; T = time.time()
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
CUT = lambda y: 1.595 + 0.45 * y
def tint(o, f):
    n = len(o.data.vertices); v = np.zeros(n * 3, np.float32); o.data.vertices.foreach_get('co', v); a = o.data.attributes.new('tint', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', f(v.reshape(-1, 3)).astype(np.float32).ravel())
g = lambda p, c, r: np.exp(-(((p - np.array(c)) / np.array(r)) ** 2).sum(1))
BEARD = []; HAIR = []      # stubble, hair, lashes: drawn hair by hair in surface.py
def skin(v):
    p = v.copy(); p[:, 0] = np.abs(p[:, 0]); at = np.array(man.HEAD_AT); p = np.where(p[:, 2:] > 1.52, (p - at) / man.HEAD_SIZE + at, p); up = p[:, 2] > 1.56; p[up, 1] = man.modelled(p[up, 1], p[up, 2]); c = np.tile(np.array([0.50, 0.285, 0.190]), (len(p), 1)); red = np.zeros(len(p))
    for q, r, w in (((0.045, -0.075, 1.695), (0.022, 0.03, 0.018), 0.12), ((0, -0.115, 1.692), (0.016, 0.016, 0.012), 0.28), ((0.083, 0.04, 1.712), (0.012, 0.03, 0.04), 0.5), ((0.42, 0, 0.76), (0.09, 0.09, 0.06), 0.3), ((0.28, 0.045, 1.185), (0.03, 0.02, 0.03), 0.3), ((0.12, -0.05, 0.5), (0.04, 0.03, 0.04), 0.3), ((0.090, -0.106, 1.368), (0.0085, 0.02, 0.0085), 0.55), ((0.032, -0.09, 1.728), (0.02, 0.02, 0.012), 0.35)): red += w * g(p, q, r)
    c *= (1 - red[:, None] * np.array([0.06, 0.42, 0.42])); lips = g(p, (0, -0.1, 1.6555), (0.021, 0.014, 0.0072)); lips = np.clip(lips * 1.7 - 0.5, 0, 1)[:, None] * (np.abs(p[:, 1:2] + 0.1) < 0.02); c = c * (1 - lips) + np.array([0.335, 0.165, 0.125]) * lips
    c = c * (1 - man.deep(v)[:, None] * np.array([0.88, 0.94, 0.95]))      # dark inside the nostrils
    x, y, z = p.T; rough = np.random.default_rng(3).normal(0, 0.0035, len(p))
    line = np.interp(y, [-0.1, -0.075, -0.052, -0.030, -0.010, 0.008, 0.018, 0.024, 0.055, 0.075, 0.11], [1.801, 1.797, 1.780, 1.768, 1.752, 1.708, 1.712, 1.746, 1.742, 1.668, 1.652]) + rough
    hair = np.clip((z - line) / 0.012 + 0.3, 0, 1) * (z > 1.64); ear = g(p, (0.083, 0.040, 1.712), (0.012, 0.022, 0.036)) > 0.3; hair[ear & (z < 1.744)] = 0
    jaw = np.interp(y, [-0.12, -0.09, -0.05, 0.0, 0.022], [1.672, 1.672, 1.655, 1.688, 1.715]); st = np.clip((jaw - z) / 0.018, 0, 1) * np.clip((z - 1.585) / 0.02, 0, 1) * np.clip((0.030 - y) / 0.022, 0, 1) * (1 - lips[:, 0]) * 0.75
    st = np.maximum(st, 0.4 * np.clip(g(p, (0, -0.1, 1.6695), (0.026, 0.02, 0.0055)) * 1.5 - 0.2, 0, 1)); brow = np.zeros(len(p)); u = np.clip((x - 0.010) / 0.042, 0, 1); bz = 1.7432 + 0.0034 * np.sin(u * 2.4); brow = np.clip(1.4 - np.abs(z - bz) / (0.0056 - 0.0026 * u), 0, 1) * (x > 0.0095) * (x < 0.053) * (y < -0.05) * 0.88
    ex, _, ez = man.EYE; w = (x - ex - 0.0003) / 0.0146; lid = ez + 0.0004 + 0.0012 * w + 0.0037 * np.clip(1 - np.abs(w + 0.12) ** 2.3, -1, 1); lash = np.exp(-((z - lid - 0.0002) / 0.0008) ** 2) * (np.abs(w) < 1.02) * (y < -0.06) * 0.85      # the lashes darken the edge of the upper lid
    bm, bt = man.beard(x, y, z); bm = np.where(z > 1.56, bm, 0) * (z < 1.76); own = np.clip(bm * 1.7 - 0.45 + (1 - bm) * (0.75 * noise(p * np.array([1, 1, 0.4]), 520.0) + 0.30 * noise(p, 150.0)), 0, 1) * (bm > 0.02); BEARD.append(np.where(bm > 0.01, bt, 0)); st = st * (1 - own); st = np.maximum(st, 0.7 * np.clip(bm * 4, 0, 1) * (1 - own))
    tone = np.array([0.040, 0.026, 0.018]) * (0.80 + 0.55 * np.clip(0.5 + noise(p * np.array([1, 1, 0.25]), 420.0), 0, 1))[:, None]; c = c * (1 - own[:, None]) + tone * own[:, None]
    HAIR.append(np.c_[st, np.maximum(hair, np.maximum(np.minimum(brow * 1.25, 1.1), own * 0.80)), lash]); return np.c_[c, np.ones(len(p))]
def mat(name, col=None, rough=0.5, sss=0.0, bump=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = 0.4
    if col: b.inputs['Base Color'].default_value = (*col, 1)
    else:
        a = n.new('ShaderNodeAttribute'); a.attribute_name = 'tint'; no = n.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 60; no.inputs['Detail'].default_value = 6; r = n.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = 0.84; r.inputs['To Max'].default_value = 1.16
        x = n.new('ShaderNodeVectorMath'); x.operation = 'SCALE'; co = n.new('ShaderNodeTexCoord'); l.new(co.outputs['Object'], no.inputs['Vector']); l.new(no.outputs['Fac'], r.inputs['Value']); l.new(a.outputs['Color'], x.inputs[0]); l.new(r.outputs['Result'], x.inputs['Scale']); l.new(x.outputs[0], b.inputs['Base Color'])
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (1, 0.35, 0.2); b.inputs['Subsurface Scale'].default_value = 0.004
    if bump:
        co = n.new('ShaderNodeTexCoord'); v = n.new('ShaderNodeTexNoise'); v.inputs['Scale'].default_value = bump[0]; v.inputs['Detail'].default_value = 4; u = n.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump[1]; u.inputs['Distance'].default_value = 0.001; l.new(co.outputs['Object'], v.inputs['Vector']); l.new(v.outputs['Fac'], u.inputs['Height']); l.new(u.outputs['Normal'], b.inputs['Normal'])
    return m
SKIN, CLOTH = mat('skin', None, 0.60, 0.12, (900, 0.45)), mat('shorts', (0.055, 0.058, 0.064), 0.85, 0, (1500, 0.6))
B = Field((0, -0.22, -0.01), (0.52, 0.20, 1.70), 0.0024); man.head(B); man.body(B); man.neck(B); B.soften()
# where the neck runs into the shoulders the head's finer grid needs the shoulders too
HB = Field((0, -0.14, 1.52), (0.17, 0.13, 1.86), 0.0010); man.head(HB); man.body(HB); man.neck(HB); H = HB; H.soften()
def keep(F, up): c = CUT(F.ax[1][None, :, None]) - F.ax[2][None, None, :]; return np.maximum(F.d, c / 1.1 if up else -c / 1.1 - 0.0050)
hd, bd = H.mesh('head', keep(H, True)), B.mesh('body', keep(B, False))
import bmesh
for o in (hd, bd): # the lids where the two were cut are inside him: taken out
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); L = []
    for f in bm.faces:
        m = f.calc_center_median()
        if abs(m.x) < 0.10 and abs(m.z - CUT(m.y)) < (0.0012 if o is hd else 0.0080) and abs(f.normal.y * -0.41 + f.normal.z * 0.912) > 0.97: L.append(f)
    bmesh.ops.delete(bm, geom=L, context='FACES'); bm.to_mesh(o.data); bm.free(); o.data.shade_smooth(); o.data.materials.append(SKIN); tint(o, skin); o.data.attributes.new('hair', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', HAIR[-1].astype(np.float32).ravel())
# the beard stands off the skin, in locks that run downwards
n = len(hd.data.vertices); v = np.zeros(n * 3, np.float32); hd.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3); N = np.zeros(n * 3, np.float32); hd.data.vertices.foreach_get('normal', N); N = N.reshape(-1, 3); t = BEARD[0]; q = v * np.array([1, 1, 0.24]) + 0.0012 * np.sin(v[:, 2:] * 420)
up = np.clip(t + np.clip(t / 0.004, 0, 1) * (0.0006 * noise(q, 620.0) + 0.0005 * noise(q, 330.0, 2)), 0, 0.02)[:, None] * (N + np.array([0, 0, -0.28])); hd.data.vertices.foreach_set('co', (v + up).astype(np.float32).ravel()); hd.data.update(); hd.data.attributes.new('beard', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', up.astype(np.float32).ravel()); print('beard', round(float(up.max()) * 1000, 1), 'mm at its thickest', int((t > 0.001).sum()), 'points')
X, Y, Z = B.ax[0][:, None, None], B.ax[1][None, :, None], B.ax[2][None, None, :]; S = Field((0, -0.22, -0.01), (0.52, 0.20, 1.70), 0.0024); man.trunk(S); man.leg(S); S.soften()
from shapes import cap, ell, muscle
S.put(ell((0, -0.050, 0.930), (0.070, 0.062, 0.070)), 0.05); S.put(ell((0, 0.030, 0.925), (0.075, 0.075, 0.060)), 0.05); S.soften(4)
LEG = 0.800 + 0.05 * X; band = np.clip((Z - 1.018) / 0.002, 0, 1); hem = np.clip((LEG + 0.014 - Z) / 0.002, 0, 1); a = np.arctan2(Z - 0.862, X); far = np.hypot(X, Z - 0.862)
fold = 0.0011 * np.cos(a * 9 + 0.8 * np.sin(far * 60)) * np.exp(-((far - 0.075) / 0.045) ** 2) + 0.0013 * np.sin(Z * 230 + X * 40 + Y * 35) * np.exp(-((Z - 0.850) / 0.030) ** 2) + 0.0012 * np.sin(X * 330 + Y * 210) * np.exp(-((Z - 1.005) / 0.016) ** 2)
sh = S.d - 0.0050 - 0.0016 * band - 0.0010 * hem - 0.0005 * band * np.sin(X * 1500 + Y * 900) - fold * (1 - band) * (1 - hem); sh = np.maximum(np.maximum(sh, Z - 1.045), LEG - Z)
so = S.mesh('shorts', sh); so.data.materials.append(CLOTH)
for s in (1, -1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=96, radius=man.BALL * man.HEAD_SIZE, location=(s * man.EYE[0] * man.HEAD_SIZE, man.HEAD_AT[1] + (man.EYE[1] - man.HEAD_AT[1]) * man.HEAD_SIZE, man.HEAD_AT[2] + (man.EYE[2] - man.HEAD_AT[2]) * man.HEAD_SIZE), rotation=(math.pi / 2, 0, 0)); e = bpy.context.object; bpy.ops.object.shade_smooth(); m = mat('eye', None, 0.08); e.data.materials.append(m)
    bpy.context.view_layer.update(); w = np.array([e.matrix_world @ q.co for q in e.data.vertices]); at = np.array(man.HEAD_AT); q = (w - at) / man.HEAD_SIZE + at; q[:, 1] = man.finished(q[:, 1], q[:, 2]); inv = e.matrix_world.inverted()
    def eye(v): r = np.hypot(v[:, 0], v[:, 1]) + (v[:, 2] < 0) * 9; t = np.arctan2(v[:, 1], v[:, 0]); f = 0.75 + 0.30 * np.sin(t * 23 + 2 * np.sin(t * 5)) * np.sin(t * 9 + 1); iris = np.array([0.105, 0.078, 0.046]) * (f * (1.25 - 0.9 * np.clip((r - 0.0044) / 0.0014, 0, 1)))[:, None]; k = lambda a, b: np.clip((r - a) / (b - a), 0, 1)[:, None]; white = np.array([0.40, 0.355, 0.33]) * (1 - np.array([0.10, 0.32, 0.34]) * k(0.0070, 0.0105)); c = np.array([0.004] * 3) * (1 - k(0.0018, 0.0023)) + iris * k(0.0018, 0.0023); c = c * (1 - k(0.0055, 0.0061)) + white * k(0.0055, 0.0061); return np.c_[c, np.ones(len(v))]
    tint(e, eye); e.data.vertices.foreach_set('co', np.array([inv @ Vector(x) for x in (q - at) * man.HEAD_SIZE + at], np.float32).ravel()); e.data.update()
print('triangles', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (hd, bd)), 'built in', round(time.time() - T, 1))
# ---------------- the pictures ----------------
sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 16; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.43, 0.45, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
def lamp(at, to, e, size, col=(1, 1, 1)):
    from mathutils import Vector; L = bpy.data.lights.new('l', 'AREA'); L.energy = e; L.size = size; L.color = col; o = bpy.data.objects.new('l', L); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
lamp((-2.2, -2.6, 3.0), (0, 0, 1.2), 130, 1.0, (1, 0.95, 0.88)); lamp((2.8, -1.4, 1.8), (0, 0, 1.1), 35, 1.8, (0.85, 0.92, 1)); lamp((1.4, 2.8, 2.8), (0, 0, 1.3), 120, 0.9); lamp((-2.4, 2.2, 2.0), (0, 0, 1.1), 60, 1.0)
root = bpy.data.objects.new('man', None); sc.collection.objects.link(root)
for o in list(sc.objects):
    if o.type == 'MESH': o.parent = root
bpy.ops.mesh.primitive_plane_add(size=30); f = bpy.context.object; f.data.materials.append(mat('floor', (0.42, 0.43, 0.44), 0.9))
c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); sc.collection.objects.link(cam); sc.camera = cam
def shot(name, turn, z, dist, lens, W, Hh):
    root.rotation_euler.z = math.radians(turn); cam.location = (0, -dist, z); cam.rotation_euler = (math.pi / 2, 0, 0); c.lens = lens; sc.render.resolution_x, sc.render.resolution_y = W, Hh; sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)
if WHAT != 'head':
    for n, t in (('b0', 0), ('b1', 28), ('b2', 90), ('b3', 200)): shot(n, t, 0.93, 6.0, 100, 560, 1000)
if WHAT != 'body':
    for n, t in (('h0', 0), ('h1', 38), ('h2', 90)): shot(n, t, 1.70, 1.5, 135, 620, 760)
def sheet(out, names):
    ims = []
    for n in names:
        i = bpy.data.images.load(os.path.join(OUT, n + '.png')); a = np.empty(len(i.pixels), np.float32); i.pixels.foreach_get(a); ims.append(a.reshape(i.size[1], i.size[0], 4))
    a = np.concatenate(ims, 1); i = bpy.data.images.new(out, a.shape[1], a.shape[0]); i.pixels.foreach_set(a.ravel()); i.filepath_raw = os.path.join(OUT, out + '.png'); i.file_format = 'PNG'; i.save()
if WHAT != 'head': sheet('body', ['b0', 'b1', 'b2', 'b3'])
if WHAT != 'body': sheet('head', ['h0', 'h1', 'h2'])
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'step1.blend')); print('done', round(time.time() - T, 1))

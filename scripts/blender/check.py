"""Is it a real man's head? Measured against real men, and in clay beside photos, from the same sides. Run after every change to the face, BEFORE showing it.
blender --background --factory-startup --python check.py -- OUT_FOLDER [photo ...]      (prints the table; with photos also writes OUT_FOLDER/check.png)"""
import bpy, sys, os, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import man; from shapes import Field; from mathutils import Vector
OUT, *PHOTOS = sys.argv[sys.argv.index('--') + 1:]; S, A = man.HEAD_SIZE, man.HEAD_AT
F = Field((0, -0.14, 1.50), (0.12, 0.14, 1.87), 0.0015); man.head(F); X, Y, Z = F.ax; ins = F.d < 0
zf = lambda z: (z - A[2]) * S + A[2]; yf = lambda y: (y - A[1]) * S + A[1]; row = lambda z: np.argmin(abs(Z - zf(z)))
def width(z, y0, y1): q = np.where(ins[:, (Y >= yf(y0)) & (Y <= yf(y1)), row(z)].any(1))[0]; return 2000 * X[q.max()] if len(q) else 0
zz = Z[np.where(ins[:3].any((0, 1)))[0]]; yy = Y[np.where(ins.any((0, 2)))[0]]; front = lambda z: Y[np.where(ins[0, :, row(z)])[0].min()]; chin = zf(1.606)
wing = float(man.finished(np.float32(-0.1000), np.float32(1.687)))
# outside the skin, soft tissue included; jaw: a broad-jawed man may be at the top of the range
for n, v, a, b in [('chin to crown', 1000 * (zz.max() - chin), 218, 247), ('head width above the ears', width(1.775, -.05, .06), 145, 162), ('head length', 1000 * (yy.max() - front(1.750)), 187, 207), ('cheekbones', width(1.712, -.06, -.005), 132, 150),
    ('jaw corners', width(1.660, -.03, .03), 105, 134), ('across the mouth corners', width(1.656, -.12, -.045), 80, 112), ('chin, 12 mm up', width(1.618, -.12, -.045), 36, 64), ('nose', width(1.687, -.13, wing), 31, 42), ('mouth', 2000 * 0.0265 * S, 47, 58), ('between the pupils', 2000 * man.EYE[0] * S, 58, 70), ('eyes to chin', 1000 * (zf(1.728) - chin), 108, 132)]:
    print(f'{n:28s}{v:5.0f} mm   real men {a}-{b}   ' + ('ok' if a <= v <= b else 'OFF'))
if PHOTOS:
    man.neck(F); F.soften(); sc = bpy.context.scene
    for o in list(sc.objects): bpy.data.objects.remove(o)
    o = F.mesh('n'); m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.5, 0.36, 0.28, 1); b.inputs['Roughness'].default_value = 0.6; o.data.materials.append(m); o.data.shade_smooth()
    sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 16; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    def aim(o, at, to): o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    for at, e in (((-0.9, -1.0, 2.5), 22), ((1.1, -0.8, 1.7), 5)): L = bpy.data.lights.new('l', 'AREA'); L.energy = e; L.size = 0.4; q = bpy.data.objects.new('l', L); sc.collection.objects.link(q); aim(q, at, (0, 0, 1.7))
    c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); sc.collection.objects.link(cam); sc.camera = cam; c.lens = 110; H = 520; sc.render.resolution_x = sc.render.resolution_y = H; row1 = []
    def load(f): p = bpy.data.images.load(f); a = np.empty(len(p.pixels), np.float32); p.pixels.foreach_get(a); return a.reshape(p.size[1], p.size[0], 4)
    for i, (t, up) in enumerate(((0, 0), (35, 0), (-35, 0), (90, 0), (25, -30))):
        t, up = math.radians(t), math.radians(up); d = 1.15; to = (0, 0, 1.700); aim(cam, (-d * math.sin(t) * math.cos(up), -d * math.cos(t) * math.cos(up), to[2] + d * math.sin(up)), to); f = sc.render.filepath = os.path.join(OUT, f'ck{i}.png'); bpy.ops.render.render(write_still=True); row1.append(load(f))
    top = np.concatenate(row1, 1); low = np.zeros_like(top); x = 0
    for f in PHOTOS:
        a = load(f); k = max(a.shape[0], a.shape[1]) / H; h, wd = int(a.shape[0] / k), int(a.shape[1] / k); a = a[(np.arange(h) * k).astype(int)][:, (np.arange(wd) * k).astype(int)]; wd = min(wd, low.shape[1] - x); low[:h, x:x + wd] = a[:, :wd]; x += wd
    a = np.concatenate([low, top], 0); p = bpy.data.images.new('s', a.shape[1], a.shape[0]); p.pixels.foreach_set(a.ravel()); p.filepath_raw = os.path.join(OUT, 'check.png'); p.file_format = 'PNG'; p.save()

"""Step 2: the man dressed. blender --background OUT/step1.blend --python step2.py -- OUT_FOLDER [views, e.g. u0,u1,c0]   (after step1.py and drape.py)"""
import bpy, bmesh, sys, os, time, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import man, kit
A = sys.argv[sys.argv.index('--') + 1:]; OUT = A[0]; ONLY = A[1].split(',') if len(A) > 1 else None; T = time.time(); D = bpy.data; root = D.objects['man']; sc = bpy.context.scene
def co(me, key='co'): v = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get(key, v); return v.reshape(-1, 3)
def tint(o, c):
    a = o.data.attributes.get('tint') or o.data.attributes.new('tint', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[c, np.ones(len(c))].astype(np.float32).ravel())
def cloth(name, rough, weave, strength):
    m = D.materials['skin'].copy(); m.name = name; n = m.node_tree.nodes; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Subsurface Weight'].default_value = 0; b.inputs['Specular IOR Level'].default_value = 0.25; b.inputs['Sheen Weight'].default_value = 0.15 if rough > 0.8 else 0
    for q in n:
        if q.type == 'BUMP': q.inputs['Strength'].default_value = strength; q.inputs['Normal'].links[0].from_node if q.inputs['Normal'].links else None
        if q.type == 'TEX_NOISE' and q.inputs['Scale'].default_value > 500: q.inputs['Scale'].default_value = weave
    return m
CLOTH, LEATHER, RUBBER = cloth('cloth', 0.92, 1500, 0.55), cloth('leather', 0.68, 700, 0.5), cloth('rubber', 0.6, 400, 0.25)
D.objects.remove(D.objects['shorts'])
def garment(name, fn):
    q = np.load(os.path.join(OUT, name + '.npz')); f = [tuple(i for i in p if i >= 0) for p in q['f'].tolist()]; o = []
    for v in (q['rest'], q['v']):
        me = D.meshes.new(name); me.from_pydata(v, [], f); ob = D.objects.new(name, me); sc.collection.objects.link(ob); m = ob.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 3; o.append(ob)
    dg = bpy.context.evaluated_depsgraph_get(); r, w = [D.meshes.new_from_object(x.evaluated_get(dg)) for x in o]; [D.objects.remove(x) for x in o]
    rest = co(r); v = co(w); h, c, flat = fn(rest); v = v * (1 - flat[:, None]) + (rest + co(r, 'normal') * 0.004) * flat[:, None]; w.vertices.foreach_set('co', v.ravel()); w.update(); v = v + co(w, 'normal') * h[:, None]; w.vertices.foreach_set('co', v.ravel()); w.update(); w.shade_smooth()
    ob = D.objects.new(name, w); sc.collection.objects.link(ob); ob.parent = root; tint(ob, c); w.materials.append(CLOTH); s = ob.modifiers.new('t', 'SOLIDIFY'); s.thickness = 0.0022; s.offset = -1; return ob
garment('pants', kit.pants); garment('shirt', kit.shirt); print('cloth', round(time.time() - T, 1))
def solid(o, c, m): o.parent = root; tint(o, c); o.data.materials.append(m)
b, s, l = kit.boots(); solid(b, kit.boot_tint(co(b.data)), LEATHER); solid(s, np.tile([0.050, 0.043, 0.037], (len(s.data.vertices), 1)), RUBBER); solid(l, np.tile([0.045, 0.036, 0.028], (len(l.data.vertices), 1)), CLOTH)
g, c = kit.gloves_and_cuffs(); solid(g, kit.glove_tint(co(g.data)), LEATHER); solid(c, np.tile(kit.CUFF, (len(c.data.vertices), 1)), CLOTH); n = kit.gaiter(); solid(n, np.tile([0.185, 0.140, 0.095], (len(n.data.vertices), 1)), CLOTH)
# of the man himself only what shows is kept
bd = D.objects['body']; k = man.arm_local(co(bd.data)); X = np.abs(co(bd.data)[:, 0]); keep = (X > 0.24) & (k[:, 2] < 1.10) & (k[:, 2] > 0.955); bm = bmesh.new(); bm.from_mesh(bd.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[int(i)] for i in np.nonzero(~keep)[0]], context='VERTS'); bm.to_mesh(bd.data); bm.free()
count = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in sc.objects if o.type == 'MESH'}; print('triangles', sum(count.values()), count, 'built in', round(time.time() - T, 1))
cam = sc.camera; c = cam.data; sc.eevee.taa_render_samples = 16
def shot(name, turn, z, dist, lens, W, H, x=0):
    if ONLY and name not in ONLY: return
    root.rotation_euler.z = math.radians(turn); cam.location = (x, -dist, z); cam.rotation_euler = (math.pi / 2, 0, 0); c.lens = lens; sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)
def sheet(out, names):
    if ONLY and not all(n in ONLY for n in names): return
    l = []
    for n in names: i = D.images.load(os.path.join(OUT, n + '.png')); a = np.empty(len(i.pixels), np.float32); i.pixels.foreach_get(a); l.append(a.reshape(i.size[1], i.size[0], 4))
    a = np.concatenate(l, 1); i = D.images.new(out, a.shape[1], a.shape[0]); i.pixels.foreach_set(a.ravel()); i.filepath_raw = os.path.join(OUT, out + '.png'); i.file_format = 'PNG'; i.save()
for n, t in (('u0', 0), ('u1', 32), ('u2', 90), ('u3', 205)): shot(n, t, 0.93, 6.0, 100, 560, 1000)
sheet('uniform', ['u0', 'u1', 'u2', 'u3'])
shot('c0', 25, 1.45, 2.4, 130, 640, 760); shot('c1', 25, 0.55, 2.4, 130, 640, 760, 0.02); shot('c2', 35, 0.13, 2.0, 150, 640, 760); shot('c3', 62, 0.86, 2.0, 150, 640, 760, 0.0)
sheet('details', ['c0', 'c1', 'c2', 'c3'])
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'step2.blend')); print('done', round(time.time() - T, 1))

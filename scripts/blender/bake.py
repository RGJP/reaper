"""Step 5c: the thinned man gets the fine one's looks as pictures. blender --background OUT/step2.blend --python bake.py -- OUT_FOLDER [size]
Writes OUT/light/{colour,normal,shade}.npy, man.npz (corners, normals, uv, triangles, and the lens apart)."""
import bpy, sys, os, json, time, math, numpy as np
from mathutils import Vector; from mathutils.bvhtree import BVHTree
A = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.join(A[0], 'light'); N = int(A[1]) if len(A) > 1 else 2048; T = time.time(); D = bpy.data; sc = bpy.context.scene; L = json.load(open(os.path.join(OUT, 'parts.json')))
say = lambda *a: print('bake', *a, round(time.time() - T, 1), flush=True)
rd = lambda i, e, t: np.fromfile(os.path.join(OUT, f'{i}.{e}'), t).reshape(-1, 3)
V, F, P, n = [], [], [], 0; lens = None
for i, p in enumerate(L):
    v, f = rd(i, 'lv', np.float32), rd(i, 'lf', np.int32)
    if p['name'].startswith('clear'): lens = (v, f); continue
    V.append(v); F.append(f + n); P.append(np.full(len(f), i)); n += len(v)
V, F, P = np.concatenate(V), np.concatenate(F), np.concatenate(P)
# what no eye can reach is taken out: rays from each triangle towards all sides
tree = BVHTree.FromPolygons([Vector(q) for q in V.tolist()], F.tolist()); a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; nr = np.cross(b - a, c - a); area = np.linalg.norm(nr, axis=1); nr /= np.maximum(area, 1e-12)[:, None]; g = np.random.default_rng(1); dirs = g.normal(size=(24, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]; keep = np.zeros(len(F), bool)
W = g.dirichlet((1, 1, 1), 24)
for k in range(len(F)):
    m = nr[k]
    for d, w in zip(dirs, W):
        if d @ m < 0: d = -d
        if d @ m < 0.08: continue
        o = a[k] * w[0] + b[k] * w[1] + c[k] * w[2] + m * 0.0004
        if tree.ray_cast(Vector(o), Vector(d), 1.2)[0] is None: keep[k] = True; break
F, P = F[keep], P[keep]; say('kept', len(F), 'of', len(keep), 'triangles')
me = D.meshes.new('low'); me.from_pydata(V.tolist(), [], F.tolist()); me.polygons.foreach_set('material_index', np.searchsorted(np.unique(P), P).astype(np.int32)); ids = np.unique(P)
for i in ids: me.materials.append(D.materials.new(f'part{i}'))
me.update(); me.shade_smooth(); low = D.objects.new('low', me); sc.collection.objects.link(low); vl = bpy.context.view_layer
def only(*o):
    for q in list(vl.objects.selected): q.select_set(False)
    for q in o: q.select_set(True)
    vl.objects.active = o[-1]
only(low); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.delete_loose(); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.0, area_weight=0.3); bpy.ops.uv.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin_method='ADD', margin=1.5 / N, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); me = low.data
uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); q = uv.reshape(-1, 3, 2); e1, e2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]; say('unwrapped, the picture is filled to', round(float(np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2), 2))
# what the game gets
v = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); f = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', f); nn = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', nn); part = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', part); np.savez(os.path.join(OUT, 'man.npz'), v=v.reshape(-1, 3), f=f.reshape(-1, 3), n=nn.reshape(-1, 3), uv=uv.reshape(-1, 2), part=ids[part], lv=lens[0], lf=lens[1])
# baking
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; bk = sc.render.bake; bk.margin = 0; bk.use_clear = False
img = {k: D.images.new(k, N, N, alpha=True, float_buffer=True) for k in ('colour', 'normal', 'shade')}
for k, i in img.items(): i.colorspace_settings.name = 'Non-Color'; i.pixels.foreach_set(np.zeros(N * N * 4, np.float32))
nodes = []
for m in me.materials: m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = t; nodes.append(t)
def into(k):
    for t in nodes: t.image = img[k]
high = {o.name: o for o in sc.objects if o.type == 'MESH' and o is not low}
for o in high.values(): o.hide_render = True
into('shade'); sc.cycles.samples = 48; sc.world.light_settings.distance = 0.22; only(low); bpy.ops.object.bake(type='AO'); say('shade')
only(low); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT'); lows = [o for o in sc.objects if o.type == 'MESH' and o.name not in high]
for m in D.materials:      # a weave finer than the picture's grain would only make noise
    if m.use_nodes:
        for t in m.node_tree.nodes:
            if t.type == 'BUMP': t.inputs['Distance'].default_value *= 0.35
bk.use_selected_to_active = True; bk.cage_extrusion = 0.004; bk.max_ray_distance = 0.012; bk.use_pass_direct = bk.use_pass_indirect = False; bk.use_pass_color = True
for o in lows: o.hide_render = True
for o in lows:
    m = next(s.material for s in o.material_slots if s.material and any(True for p in o.data.polygons if o.material_slots[p.material_index].material is s.material)); h = high[L[int(m.name[4:])]['name']]; h.hide_render = o.hide_render = False
    for q in h.modifiers: q.show_render = False
    only(h, o); sc.cycles.samples = 4; into('colour'); bpy.ops.object.bake(type='DIFFUSE'); into('normal'); bpy.ops.object.bake(type='NORMAL'); h.hide_render = o.hide_render = True
say('looks')
for k, i in img.items(): a = np.empty(N * N * 4, np.float32); i.pixels.foreach_get(a); np.save(os.path.join(OUT, k + '.npy'), a.reshape(N, N, 4)); print(k, a.reshape(-1, 4).mean(0).round(3), flush=True)
say('done')

"""Step 2: the man dressed. blender --background OUT/step1.blend --python step2.py -- OUT_FOLDER [views, e.g. u0,u1,c0]   (after step1.py and drape.py)"""
import bpy, bmesh, sys, os, time, math, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import man, kit, gear, glob, surface
A = sys.argv[sys.argv.index('--') + 1:]; OUT = A[0]; ONLY = A[1].split(',') if len(A) > 1 and A[1] != 'all' else None; T = time.time(); D = bpy.data; root = D.objects['man']; sc = bpy.context.scene
def co(me, key='co'): v = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get(key, v); return v.reshape(-1, 3)
def tint(o, c, sewn=None, stuff='cloth'):
    # creases are darker and worn edges paler: how hollow the surface is, over a few millimetres
    me = o.data; v = co(me); n = co(me, 'normal'); e = np.zeros(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', e); e = e.reshape(-1, 2); deg = np.maximum(np.bincount(e.ravel(), minlength=len(v)), 1)[:, None]
    def near(q): return np.stack([np.bincount(e[:, 0], q[e[:, 1], i], len(v)) + np.bincount(e[:, 1], q[e[:, 0], i], len(v)) for i in range(q.shape[1])], 1) / deg
    s = v.astype(np.float64); hollow = np.zeros(len(v))
    for i in range(24):
        s = near(s)
        if i in (3, 23): hollow += np.clip(((s - v) * n).sum(1) / (0.0009 if i == 3 else 0.0045), -1, 1) * (0.5 if i == 3 else 0.6)
    dim = 1 - np.where(hollow > 0, 0.40 * hollow, 0.14 * hollow); w = np.c_[c[:, 3:6]] if c.shape[1] > 3 else np.zeros((len(c), 3)); c = c[:, :3]
    if SUIT == 'camoblack': g = c @ np.array([0.3, 0.5, 0.2]); c = (0.012 + 0.16 * g)[:, None] * np.array([0.97, 1.0, 1.05])
    face = np.argmax(np.abs(n), 1); uv = np.where(w[:, 2:] > 0.5, w[:, :2], np.c_[np.where(face == 0, v[:, 1], v[:, 0]), np.where(face == 2, v[:, 1], v[:, 2])]); uv = np.c_[uv, np.clip(sewn, -0.02, 0.02) if sewn is not None else np.full(len(v), 0.02)]; up = np.clip((np.abs(n[:, 2]) - 0.72) / 0.16, 0, 1); up = up * up * (3 - 2 * up)
    for k, q in (('wv', uv), ('soil', np.c_[surface.soil(v, n, stuff), np.clip(-hollow * 1.6, 0, 1), up])): me.attributes.new(k, 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', q.astype(np.float32).ravel())
    me.attributes.new('cam', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', w.astype(np.float32).ravel()); me.attributes.new('dim', 'FLOAT', 'POINT').data.foreach_set('value', dim.astype(np.float32)); c = np.clip(c * dim[:, None], 0, 1)
    a = o.data.attributes.get('tint') or o.data.attributes.new('tint', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[c, np.ones(len(c))].astype(np.float32).ravel())
SUIT = sys.argv[-1] if sys.argv[-1] in ('camo', 'camoblack') else 'camo'; kit.CLOTH[0] = np.load(os.path.join(OUT, SUIT + '.npy')); PIC = D.images.load(os.path.join(OUT, SUIT + '.png'))
dark = SUIT == 'camoblack'; S = lambda *a, **k: surface.surface(a[0], OUT, *a[1:], **k); DUST = dict(dusty=0.55, dust=(0.110, 0.094, 0.074)) if dark else {}
CLOTH = S('cloth', 'ripstop', 0.93, PIC=PIC, plain='knit', sheen=0.12, **DUST); NYLON = S('nylon', 'nylon', 0.86, PIC=PIC, depth=0.00030, var=0.6, **DUST); LEATHER = S('leather', 'leather', 0.74, box=True, depth=0.00028, var=0.7, worn=(0.085, 0.080, 0.075) if dark else (0.330, 0.262, 0.180), **DUST); RUBBER = S('rubber', 'grain', 0.62, PIC=PIC, box=True, depth=0.00010, var=0.35, worn=(0.090, 0.088, 0.085) if dark else (0.270, 0.215, 0.150), **DUST)
HARD = S('hard', 'grain', 0.46, box=True, depth=0.00008, var=0.35, worn=(0.075, 0.074, 0.073) if dark else (0.120, 0.117, 0.112), spec=0.4, dusty=0.45, dust=(0.150, 0.125, 0.095)); SKIN = S('face', 'pores', 0.52, box=True, depth=0.00028, spec=0.32, skin=True)
BLACKRUBBER = S('blackrubber', 'grain', 0.58, box=True, depth=0.00008, var=0.3, dusty=0.30, dust=(0.120, 0.100, 0.078))      # cables, frames, straps: too thin for worn edges
for k in ('head', 'body'): D.objects[k].data.materials.clear(); D.objects[k].data.materials.append(SKIN)
D.objects.remove(D.objects['shorts'])
if SUIT == 'camoblack':      # (under a balaclava: no beard to push through it)
    me = D.objects['head'].data; q = np.zeros(len(me.vertices) * 3, np.float32); me.attributes['beard'].data.foreach_get('vector', q); me.vertices.foreach_set('co', (co(me) - q.reshape(-1, 3)).ravel()); me.update()
def calm(name, rest, v, f):
    # small lumps are ironed out and broad folds stay: nearly flat on chest, back and thighs, a little livelier where a limb bends
    e = np.unique(np.sort(np.array([(p[i], p[(i + 1) % len(p)]) for p in f for i in range(len(p))]), 1), axis=0); deg = np.bincount(e.ravel(), minlength=len(v))[:, None]; d = (v - rest).astype(np.float64); keep = {}
    for i in range(1, 61):
        d = 0.35 * d + 0.65 * np.stack([np.bincount(e[:, 0], d[e[:, 1], k], len(v)) + np.bincount(e[:, 1], d[e[:, 0], k], len(v)) for k in range(3)], 1) / deg
        if i in (6, 9, 30): keep[i] = d.copy()
    if name == 'gaiter': return (rest + 0.4 * keep[6] + 0.6 * keep[9]).astype(np.float32)
    if name == 'pants': z = man.leg_local(rest)[:, 2]; m = np.exp(-((z - 0.13) / 0.08) ** 2) + 0.55 * np.exp(-((z - 0.47) / 0.07) ** 2)
    else: k = man.arm_local(rest); arm = np.abs(rest[:, 0]) > np.interp(rest[:, 2], [0.90, 1.20, 1.38, 1.47, 1.56], [0.225, 0.198, 0.166, 0.118, 0.058]); m = arm * 0.75 * np.exp(-((k[:, 2] - 1.19) / 0.09) ** 2)
    m = np.clip(m, 0.08, 0.80)[:, None]; d = keep[30] * (1 - m) + keep[9] * m
    if name == 'shirt': m = (0.85 * (~arm) * np.exp(-((rest[:, 2] - 1.09) / 0.055) ** 4))[:, None]; d = d * (1 - m) + (0.5 * keep[6] + 0.5 * (v - rest)) * m      # it is tucked in: loose cloth gathers over the belt
    return (rest + d).astype(np.float32)
def garment(name, fn):
    q = np.load(os.path.join(OUT, name + '.npz')); f = [tuple(i for i in p if i >= 0) for p in q['f'].tolist()]; o = []
    for v in (q['rest'], calm(name, q['rest'], q['v'], f)):
        me = D.meshes.new(name); me.from_pydata(v, [], f); ob = D.objects.new(name, me); sc.collection.objects.link(ob); m = ob.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 2; o.append(ob)
    dg = bpy.context.evaluated_depsgraph_get(); r, w = [D.meshes.new_from_object(x.evaluated_get(dg)) for x in o]; [D.objects.remove(x) for x in o]
    rest = co(r); v = co(w); kit.SEW.clear(); h, c, flat = fn(rest); q = np.stack(kit.SEW) if kit.SEW else np.ones((1, len(rest))); sewn = np.take_along_axis(q, np.abs(q).argmin(0)[None], 0)[0]; v = v * (1 - flat[:, None]) + (rest + co(r, 'normal') * 0.004) * flat[:, None]; w.vertices.foreach_set('co', v.ravel()); w.update(); v = v + co(w, 'normal') * h[:, None]; w.vertices.foreach_set('co', v.ravel()); w.update(); w.shade_smooth()
    ob = D.objects.new(name, w); sc.collection.objects.link(ob); ob.parent = root; tint(ob, c, sewn); w.materials.append(CLOTH); s = ob.modifiers.new('t', 'SOLIDIFY'); s.thickness = 0.0022; s.offset = -1; return ob
for n in ('pants', 'shirt', 'gaiter'): garment(n, getattr(kit, n))
CLEAR = D.materials.new('clear'); CLEAR.use_nodes = True; CLEAR.surface_render_method = 'BLENDED'; n, l = CLEAR.node_tree.nodes, CLEAR.node_tree.links; n.clear()      # a pure clear lens: no shine at all, only its edges show faintly
o, x, a, b, w, p = [n.new('ShaderNode' + k) for k in ('OutputMaterial', 'MixShader', 'BsdfTransparent', 'BsdfDiffuse', 'LayerWeight', 'Math')]; w.inputs['Blend'].default_value = 0.5; p.operation = 'MULTIPLY_ADD'; p.inputs[1].default_value = 0.16; p.inputs[2].default_value = 0.0; q = n.new('ShaderNodeMath'); q.operation = 'POWER'; q.inputs[1].default_value = 5
l.new(w.outputs['Facing'], q.inputs[0]); l.new(q.outputs[0], p.inputs[0]); l.new(p.outputs[0], x.inputs[0]); l.new(a.outputs[0], x.inputs[1]); l.new(b.outputs[0], x.inputs[2]); l.new(x.outputs[0], o.inputs[0])
EDGE = CLEAR.copy(); [setattr(k.inputs[1], 'default_value', 0.0) or setattr(k.inputs[2], 'default_value', 0.045) for k in EDGE.node_tree.nodes if k.type == 'MATH' and k.operation == 'MULTIPLY_ADD']
GLASS = RUBBER.copy(); [GLASS.node_tree.links.remove(k) for k in list(GLASS.node_tree.nodes['Principled BSDF'].inputs['Normal'].links)]; [GLASS.node_tree.links.remove(k) for k in list(GLASS.node_tree.nodes['Principled BSDF'].inputs['Roughness'].links)]; GLASS.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.12
MAT = dict(cloth=CLOTH, leather=LEATHER, rubber=RUBBER, clear=CLEAR, edge=EDGE, glass=GLASS, hard=HARD)
for n in ('boots_0', 'boots_1', 'boots_2', 'pads_0', 'gloves_0', 'cuffs_0'):
    q = np.load(os.path.join(OUT, n + '.npz')); v, f, c = q['v'], q['f'], q['c'].astype(float); me = D.meshes.new(n); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32)); me.update(); me.validate(); me.shade_smooth()
    if n == 'pads_0': k = man.leg_local(v); m = np.clip((c[:, 1] - kit.PAD[1]) / (kit.CAMO[1] * 0.92 - kit.PAD[1]), 0, 1)[:, None]; c = kit.over(kit.camo((np.arctan2(k[:, 0] - 0.1, 0.008 - k[:, 1])) * 0.08 + 0.3 * (v[:, 0] > 0), k[:, 2] + 0.45), kit.PAD, 1 - m[:, 0])
    ob = D.objects.new(n, me); sc.collection.objects.link(ob); ob.parent = root; me.materials.append(BLACKRUBBER if n == 'boots_1' else MAT[str(q['stuff'])]); tint(ob, c, None, str(q['stuff']))
print('dressed', round(time.time() - T, 1))
def model(name, v, f, c, stuff):
    me = D.meshes.new(name); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32)); me.update(); me.validate(); me.shade_smooth(); ob = D.objects.new(name, me); sc.collection.objects.link(ob); ob.parent = root; me.materials.append(NYLON if stuff == 'cloth' and name not in ('mask', 'bungee') else BLACKRUBBER if stuff in ('rubber', 'leather') and name == 'dark' else MAT[stuff]); tint(ob, c, gear.sew(name, v), stuff); ob.visible_shadow = stuff not in ('clear', 'edge')
for p in sorted(p for g in gear.WEARS[SUIT] for p in glob.glob(os.path.join(OUT, f'gear_{g}_[0-9][0-9].npz'))): q = np.load(p); model(str(q['key']), q['v'], q['f'], gear.tone(str(q['key']), q['v']), str(q['stuff'])); sc.collection.objects[-1]['group'] = os.path.basename(p)[5:-7]
# of the man himself only what shows is kept
bd = D.objects['body']; k = man.arm_local(co(bd.data)); X = np.abs(co(bd.data)[:, 0]); keep = (X > 0.24) & (k[:, 2] < 1.10) & (k[:, 2] > 0.955); bm = bmesh.new(); bm.from_mesh(bd.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[int(i)] for i in np.nonzero(~keep)[0]], context='VERTS'); bm.to_mesh(bd.data); bm.free(); bd.data.materials.clear(); bd.data.materials.append(LEATHER); tint(bd, kit.plain((0.150, 0.112, 0.070), len(bd.data.vertices)), None, 'leather')      # (his gloves reach up under the cuffs)
count = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in sc.objects if o.type == 'MESH'}; print('triangles', sum(count.values()), count, 'built in', round(time.time() - T, 1))
cam = sc.camera; c = cam.data; sc.eevee.taa_render_samples = 40
# light like an overcast morning: a broad key, soft fill, an edge from behind
for o in [o for o in sc.objects if o.type == 'LIGHT']: D.objects.remove(o)
from mathutils import Vector
def lamp(at, e, size, col): L = D.lights.new('l', 'AREA'); L.energy = e; L.size = size; L.color = col; o = D.objects.new('l', L); o.location = at; o.rotation_euler = (Vector((0, 0, 1.0)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
lamp((-2.4, -2.2, 3.2), 150, 0.7, (1, 0.96, 0.90)); lamp((3.0, -2.0, 1.6), 22, 2.0, (0.86, 0.92, 1)); lamp((2.0, 2.6, 2.8), 130, 0.7, (1, 0.98, 0.95)); lamp((-2.6, 1.8, 1.4), 55, 0.8, (0.9, 0.95, 1))
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.55
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'step2.blend' if SUIT == 'camo' else 'step2black.blend')); print('saved', round(time.time() - T, 1))

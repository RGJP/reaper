"""Hands on guns in clay, close up from several sides. blender --background --factory-startup --python handview.py -- OUT gunR,gunL,... [clay|plain]"""
import bpy, sys, os, json, math, numpy as np
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; OUT, IDS = A[:2]; ZOOM = float(A[2]) if len(A) > 2 else 0.42; J = json.load(open(os.path.join(OUT, 'guns.json'))); H = {k: v for i in IDS.split(',') for k, v in json.load(open(os.path.join(OUT, 'hands-%s.json' % i))).items()}; sc = bpy.context.scene
for o in list(sc.objects): bpy.data.objects.remove(o)
def mat(c, r=0.6): m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; return m
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 8; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 1.6
to = lambda v: [(x, -z, y) for x, y, z in np.array(v).reshape(-1, 3)]
def aim(o, at, t): o.location = at; o.rotation_euler = (Vector(t) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
S = 460 if ZOOM == 0.42 else 700; c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); sc.collection.objects.link(cam); sc.camera = cam; c.type = 'ORTHO'; c.ortho_scale = ZOOM; sc.render.resolution_x = sc.render.resolution_y = S; rows = []
for at, e in (((-1.0, 0.8, 1.6), 60), ((1.4, 0.6, 1.2), 50), ((0, -1.6, -0.4), 25)): L = bpy.data.lights.new('l', 'AREA'); L.energy = e; L.size = 0.5; q = bpy.data.objects.new('l', L); sc.collection.objects.link(q); aim(q, at, (0, 0, 0))
G, C, T = mat((0.05, 0.055, 0.06)), mat((0.32, 0.23, 0.13), 0.8), mat((0.1, 0.085, 0.06), 0.5)
def add(k, m): me = bpy.data.meshes.new('x'); me.from_pydata(to(k['v']), [], np.array(k['f']).reshape(-1, 3).tolist()); me.shade_smooth() if m is not G else None; me.materials.append(m); o = bpy.data.objects.new('x', me); sc.collection.objects.link(o); return o
for k in IDS.split(','):
    g, s = k[:-1], k[-1]; made = [add(J[g][q], G) for q in ('main', 'mag', 'bolt') if J.get(g, {}).get(q)] + [add(H[k]['glove'], C), add(H[k]['trim'], T)]
    v = np.array(to(H[k]['glove']['v'])); m = Vector(((v.min(0) + v.max(0)) / 2).tolist()); l = []
    if ZOOM != 0.42: m = Vector((0, -J[g]['R'][2] + 0.075, J[g]['R'][1] + 0.03))
    for d in ((-1, 0, 0), (-1, 0.6, -0.5), (0.2, 0.5, -1), (1, 0.4, -0.3)) if ZOOM != 0.42 else ((1, 0, 0), (0.1, 1, 0.25), (-1, 0, 0), (-0.75, 0.75, 0.25), (-0.6, -0.8, 0.3)):
        aim(cam, m + Vector(d).normalized() * 2, m); f = sc.render.filepath = os.path.join(OUT, 'v%d.png' % os.getpid()); bpy.ops.render.render(write_still=True); p = bpy.data.images.load(f, check_existing=False); a = np.empty(len(p.pixels), np.float32); p.pixels.foreach_get(a); l.append(a.reshape(S, S, 4))
    rows.append(np.concatenate(l, 1))
    for o in made: bpy.data.objects.remove(o)
a = np.concatenate(rows[::-1], 0); p = bpy.data.images.new('s', a.shape[1], a.shape[0]); p.pixels.foreach_set(a.ravel()); p.filepath_raw = os.path.join(OUT, 'h-%s.png' % IDS); p.file_format = 'PNG'; p.save()

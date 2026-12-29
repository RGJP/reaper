"""Guns from the game (OUT/guns.json, rig job gundump) in clay, with a hand if there is one. blender --background --factory-startup --python gunview.py -- OUT gun[,gun]"""
import bpy, sys, os, json, math, numpy as np
from mathutils import Vector
OUT, IDS = sys.argv[sys.argv.index('--') + 1:][:2]; J = json.load(open(os.path.join(OUT, 'guns.json'))); sc = bpy.context.scene
for o in list(sc.objects): bpy.data.objects.remove(o)
def mat(c, r=0.6): m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = r; return m
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 8; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0.7
to = lambda v: [(x, -z, y) for x, y, z in np.array(v).reshape(-1, 3)]      # game (y up, muzzle -z) to Blender (z up, muzzle +y)
def aim(o, at, t): o.location = at; o.rotation_euler = (Vector(t) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
for at, e in (((-1.5, -0.6, 2), 40), ((1.6, 0.8, 1.2), 25)): L = bpy.data.lights.new('l', 'AREA'); L.energy = e; L.size = 0.8; q = bpy.data.objects.new('l', L); sc.collection.objects.link(q); aim(q, at, (0, 0, 0))
c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); sc.collection.objects.link(cam); sc.camera = cam; c.type = 'ORTHO'; c.ortho_scale = 1.15; sc.render.resolution_x, sc.render.resolution_y = 900, 420; rows = []
G, R = mat((0.12, 0.13, 0.14)), mat((0.6, 0.1, 0.05))
for g in IDS.split(','):
    e = J[g]; made = []
    for k in ('main', 'mag', 'bolt'):
        if e.get(k): me = bpy.data.meshes.new(k); f = np.array(e[k]['f']).reshape(-1, 3); me.from_pydata(to(e[k]['v']), [], f.tolist()); o = bpy.data.objects.new(k, me); o.data.materials.append(G); sc.collection.objects.link(o); made.append(o)
    l = []
    for d in ((-3, 0, 0), (3, 0, 0), (0, -0.0, -3)):
        aim(cam, (d[0], 0.05, d[2]), (0, 0.05, 0)) if d[2] == 0 else (setattr(cam, 'location', (0, 0.05, -3)), setattr(cam, 'rotation_euler', (math.pi, 0, math.pi / 2)))
        f = sc.render.filepath = os.path.join(OUT, 'v.png'); bpy.ops.render.render(write_still=True); p = bpy.data.images.load(f, check_existing=False); a = np.empty(len(p.pixels), np.float32); p.pixels.foreach_get(a); l.append(a.reshape(420, 900, 4))
    rows.append(np.concatenate(l, 1))
    for o in made: bpy.data.objects.remove(o)
a = np.concatenate(rows[::-1], 0); p = bpy.data.images.new('s', a.shape[1], a.shape[0]); p.pixels.foreach_set(a.ravel()); p.filepath_raw = os.path.join(OUT, 'guns.png'); p.file_format = 'PNG'; p.save()
for g in IDS.split(','):      # how wide and deep each is along its length, below and beside the bore
    v = np.concatenate([np.array(J[g][k]['v']).reshape(-1, 3) for k in ('main', 'mag') if J[g].get(k)])
    for z in np.arange(-0.60, 0.30, 0.05): q = v[abs(v[:, 2] - z) < 0.03]; print(g, 'z %.2f' % z, 'half width %.3f' % (abs(q[:, 0]).max() if len(q) else 0), 'y %.3f..%.3f' % ((q[:, 1].min(), q[:, 1].max()) if len(q) else (0, 0)))

"""A quick look at the middle of the face alone, in clay, also from below. blender --background --factory-startup --python nose.py -- OUT_FOLDER   (writes nose_clay.png)"""
import bpy, sys, os, math, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from shapes import Field; import man; from mathutils import Vector
OUT = sys.argv[sys.argv.index('--') + 1]; T = time.time(); sc = bpy.context.scene
for o in list(sc.objects): bpy.data.objects.remove(o)
F = Field((0, -0.125, 1.615), (0.050, -0.045, 1.745), 0.0009); man.head(F); F.soften(); o = F.mesh('n'); m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.5, 0.33, 0.25, 1); b.inputs['Roughness'].default_value = 0.6; o.data.materials.append(m)
v = np.zeros(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', v); t = man.deep(v.reshape(-1, 3))[:, None]; o.data.attributes.new('c', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.c_[np.array([0.5, 0.33, 0.25]) * (1 - t * np.array([0.88, 0.94, 0.95])), np.ones(len(t))].astype(np.float32).ravel()); a = m.node_tree.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'c'; m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = 16; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0.5
def aim(o, at, to): o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
for at, e in (((-0.5, -0.7, 2.2), 7), ((0.7, -0.6, 1.6), 2), ((0, -0.8, 1.2), 1.5)): L = bpy.data.lights.new('l', 'AREA'); L.energy = e; L.size = 0.25; q = bpy.data.objects.new('l', L); sc.collection.objects.link(q); aim(q, at, (0, -0.09, 1.68))
c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); sc.collection.objects.link(cam); sc.camera = cam; c.lens = 130; c.clip_start = 0.01; sc.render.resolution_x = sc.render.resolution_y = 500; l = []
for i, (t, up) in enumerate(((90, 0), (0, -50), (30, -30), (-25, -40))):
    t, up = math.radians(t), math.radians(up); d = 0.36; to = (0, -0.085, 1.680); aim(cam, (to[0] - d * math.sin(t) * math.cos(up), to[1] - d * math.cos(t) * math.cos(up), to[2] + d * math.sin(up)), to); f = sc.render.filepath = os.path.join(OUT, f'nc{i}.png'); bpy.ops.render.render(write_still=True); p = bpy.data.images.load(f); a = np.empty(len(p.pixels), np.float32); p.pixels.foreach_get(a); l.append(a.reshape(500, 500, 4))
a = np.concatenate(l, 1); p = bpy.data.images.new('s', a.shape[1], 500); p.pixels.foreach_set(a.ravel()); p.filepath_raw = os.path.join(OUT, 'nose_clay.png'); p.file_format = 'PNG'; p.save(); print('nose', round(time.time() - T, 1))

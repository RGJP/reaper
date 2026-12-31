"""Pictures of the dog in plain clay: blender --background OUT/dog.blend --python doglook.py -- OUT_FOLDER view[,view]"""
import bpy, sys, os, math, numpy as np
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]; OUT = A[0]; S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = 12; S.cycles.use_denoising = True; S.cycles.device = 'CPU'; S.render.image_settings.file_format = 'JPEG'; S.view_settings.view_transform = 'Standard'
C = dict(fur=(.42, .36, .30), ears=(.42, .36, .30), nose=(.03, .03, .03), eye=(.03, .02, .015), tongue=(.5, .16, .16), teethUp=(.8, .78, .7), teethLow=(.8, .78, .7), claws=(.04, .04, .04), saddle=(.30, .27, .18), bind=(.12, .10, .07), molle=(.24, .21, .14), patch=(.09, .08, .06), girth=(.03, .03, .03), breast=(.30, .27, .18), breastWeb=(.03, .03, .03), buckle=(.015, .015, .015), handle=(.03, .03, .03), ring=(.2, .2, .2), strobe=(.10, .10, .08), lens=(.02, .02, .02))
for n, c in C.items():
    o = bpy.data.objects.get(n)
    if not o: continue
    m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = 0.2 if n == 'eye' else 0.8; o.data.materials.clear(); o.data.materials.append(m)
w = S.world or bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .8, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
l = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); l.data.energy = 3; l.data.angle = .1; l.rotation_euler = (math.radians(38), math.radians(-28), 0); S.collection.objects.link(l)
bpy.ops.mesh.primitive_plane_add(size=6); cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam
V = dict(side=((-3.6, 0, .47), (0, -.09, .45), 100, 900, 700), front=((0, -4, .55), (0, -.1, .46), 100, 480, 700), back=((0, 4, .6), (0, 0, .46), 100, 480, 700), three=((-2.2, -2.7, 1.0), (0, -.1, .45), 100, 1100, 850), rear=((-1.7, 1.5, .62), (0, .28, .45), 110, 900, 700), show=((-2.5, -2.4, .75), (0, -.1, .46), 100, 1500, 1200), top=((0.001, -.1, 4.2), (0, -.1, 0), 100, 480, 900), face=((-1.0, -1.6, .80), (0, -.46, .74), 130, 800, 700), headside=((-1.6, -.47, .74), (0, -.47, .75), 130, 800, 700), mouth=((-.75, -1.45, .80), (0, -.53, .69), 200, 900, 800), mouthf=((-.12, -1.75, .84), (0, -.54, .67), 200, 800, 800), headfront=((0, -2.1, .76), (0, -.47, .76), 130, 600, 700), harness=((-1.7, -1.0, .95), (0, -.09, .49), 105, 900, 700), feet=((-1.3, -1.2, .35), (0, 0, .12), 60, 900, 500))
for n in A[1].split(','):
    p, t, f, x, y = V[n]; cam.location = p; cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = f; S.render.resolution_x, S.render.resolution_y = x, y; S.render.filepath = os.path.join(OUT, f'look_{n}.jpg'); bpy.ops.render.render(write_still=True)

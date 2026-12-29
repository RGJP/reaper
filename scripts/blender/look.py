"""Pictures of a saved step. blender --background OUT/step2.blend --python look.py -- OUT_FOLDER uniform|details"""
import bpy, sys, os, math, time, numpy as np
OUT, WHAT = sys.argv[sys.argv.index('--') + 1:][:2]; T = time.time(); D = bpy.data; sc = bpy.context.scene; root = D.objects['man']; cam = sc.camera; c = cam.data
VIEWS = dict(face=[(0, 1.70, 1.5, 125, 640, 780, 0), (38, 1.70, 1.5, 125, 640, 780, 0), (90, 1.70, 1.5, 125, 640, 780, 0)], uniform=[(0, 0.93, 6.0, 100, 600, 1080, 0), (32, 0.93, 6.0, 100, 600, 1080, 0), (90, 0.93, 6.0, 100, 600, 1080, 0), (205, 0.93, 6.0, 100, 600, 1080, 0)],
    details=[(25, 1.42, 2.4, 125, 660, 820, 0), (25, 0.53, 2.4, 125, 660, 820, 0.02), (38, 0.12, 2.0, 165, 660, 820, 0.05), (-68, 0.86, 2.0, 135, 660, 820, 0.0)])[WHAT.replace('black', '')]
l = []
for i, (turn, z, dist, lens, W, H, x) in enumerate(VIEWS):
    root.rotation_euler.z = math.radians(turn); cam.location = (x, -dist, z); cam.rotation_euler = (math.pi / 2, 0, 0); c.lens = lens; sc.render.resolution_x, sc.render.resolution_y = W, H; f = sc.render.filepath = os.path.join(OUT, f'{WHAT}{i}.png'); bpy.ops.render.render(write_still=True)
    m = D.images.load(f); a = np.empty(len(m.pixels), np.float32); m.pixels.foreach_get(a); l.append(a.reshape(H, W, 4))
a = np.concatenate(l, 1); i = D.images.new('s', a.shape[1], a.shape[0]); i.pixels.foreach_set(a.ravel()); i.filepath_raw = os.path.join(OUT, WHAT + '.png'); i.file_format = 'PNG'; i.save(); print('pictures', WHAT, round(time.time() - T, 1))

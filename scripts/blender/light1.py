"""Step 5a: every solid part as plain triangles, for thin.mjs. blender --background OUT/step2.blend --python light1.py -- OUT_FOLDER"""
import bpy, sys, os, json, numpy as np
A = sys.argv[sys.argv.index('--') + 1:]; OUT = os.path.join(A[0], A[1] if len(A) > 1 else 'light'); os.makedirs(OUT, exist_ok=True); L = []
for o in bpy.context.scene.objects:
    if o.type != 'MESH' or o.name == 'Plane' or o.name.split('.')[0] == 'edge': continue
    me = o.data; v = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); M = np.array(o.matrix_world); v = (v @ M[:3, :3].T + M[:3, 3]).astype(np.float32); me.calc_loop_triangles(); f = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', f)
    v.tofile(os.path.join(OUT, f'{len(L)}.v')); f.tofile(os.path.join(OUT, f'{len(L)}.f')); L.append(dict(name=o.name, group=o.get('group', ''), tris=len(f) // 3))
json.dump(L, open(os.path.join(OUT, 'parts.json'), 'w')); print('parts', len(L), sum(p['tris'] for p in L))

"""Step 3: one group of gear. blender --background --factory-startup --python sculptgear.py -- OUT_FOLDER vest|pouches|side|belt|holster|helmet|headset   (writes OUT_FOLDER/gear_<group>_<n>.npz)"""
import sys, os, time, glob, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gear
OUT, NAME = sys.argv[sys.argv.index('--') + 1:][:2]; T = time.time(); n = i = 0
for p in glob.glob(os.path.join(OUT, f'gear_{NAME}_*.npz')): os.remove(p)
for fn in gear.GROUPS[NAME]:
    for o, key, stuff in fn():
        me = o.data; v = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); me.calc_loop_triangles(); f = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', f); n += len(f) // 3
        if not len(f): print('error: nothing in', fn.__name__, key); continue
        np.savez(os.path.join(OUT, f'gear_{NAME}_{i:02d}.npz'), v=v.reshape(-1, 3), f=f.reshape(-1, 3), key=key, stuff=stuff); i += 1
print('sculpted', NAME, i, 'things', n, 'triangles in', round(time.time() - T, 1))

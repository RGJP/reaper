"""Step 2b: one moulded or sewn thing. blender --background --factory-startup --python sculpt.py -- OUT_FOLDER boots|pads|gloves|cuffs   (writes OUT_FOLDER/<thing>_<n>.npz)"""
import sys, os, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
OUT, NAME = sys.argv[sys.argv.index('--') + 1:][:2]; T = time.time(); n = 0
for i, (o, tone, stuff) in enumerate(getattr(kit, NAME)()):
    me = o.data; v = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); me.calc_loop_triangles(); f = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', f); n += len(f) // 3
    np.savez(os.path.join(OUT, f'{NAME}_{i}.npz'), v=v, f=f.reshape(-1, 3), c=tone(v).astype(np.float32), stuff=stuff)
print('sculpted', NAME, n, 'triangles in', round(time.time() - T, 1))

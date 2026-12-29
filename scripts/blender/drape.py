"""Step 2a, the shirt and trousers put on him: cloth cut a little too large, left to settle on the body so that its folds are real.
blender --background --factory-startup --python drape.py -- OUT_FOLDER shirt|pants      (writes OUT_FOLDER/<name>.npz)"""
import bpy, bmesh, sys, os, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import man; from shapes import Field, cap, ell
OUT, NAME = sys.argv[sys.argv.index('--') + 1:][:2]; T = time.time()
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
LO, HI = (0, -0.24, -0.02), (0.52, 0.20, 1.72)
B = Field(LO, HI, 0.006); man.body(B); man.neck(B)
if NAME == 'pants': L = man.on_leg(B); L.put(cap((0.100, 0.014, 0.160), (0.100, 0.012, 0.060), 0.050, 0.049), 0.01); L.put(ell((0.100, 0.036, 0.055), (0.0420, 0.0520, 0.0600)), 0.02); L.put(cap((0.100, 0.0, 0.085), (0.104, -0.115, 0.040), 0.042, 0.036), 0.01)
body = B.mesh('body'); body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = 0.003; body.collision.cloth_friction = 12
F = Field(LO, HI, 0.0110 if NAME == 'pants' else 0.0145); man.trunk(F); z = F.ax[2][None, None, :]
if NAME == 'pants':
    F.put(ell((0, -0.040, 0.945), (0.080, 0.070, 0.075)), 0.05); F.put(ell((0, 0.030, 0.930), (0.080, 0.080, 0.065)), 0.05); F.d -= 0.010; L = man.on_leg(F)
    L.put(cap((0.098, 0.002, 0.930), (0.100, 0.000, 0.500), 0.097, 0.073), 0.03); L.put(cap((0.100, 0.006, 0.520), (0.100, 0.016, 0.020), 0.073, 0.063), 0.03)
    CUTS = [((0, 0, 1.040), (0, 0, 1)), ((0, 0, 0.062), (0, 0, -1))]
else:
    man.arm(F); man.neck(F); t = np.clip((z - 1.035) / 0.05, 0, 1); F.d -= 0.0040 + t * (0.0060 + 0.013 * np.exp(-((z - 1.16) / 0.12) ** 2))
    n = np.array(man.out(man.ARM_OUT)) @ np.array([0, 0, -1.0]); p = np.array(man.SHOULDER) + n * 0.468; CUTS = [((0, 0, 0.985), (0, 0, -1)), ((0, 0, 1.580), (0, -0.387, 0.922)), (tuple(p), tuple(n)), ((-p[0], p[1], p[2]), (-n[0], n[1], n[2]))]
F.soften(2); o = F.mesh(NAME); bm = bmesh.new(); bm.from_mesh(o.data)
for co, no in CUTS: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True, dist=0.0015)
bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0025); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.verts.ensure_lookup_table(); edge = np.array([v.is_boundary for v in bm.verts]); bm.to_mesh(o.data); bm.free(); me = o.data
rest = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', rest); rest = rest.reshape(-1, 3)
g = o.vertex_groups.new(name='pin'); Z = rest[:, 2]; w = np.zeros(len(rest))
if NAME == 'pants': w = np.clip((Z - 0.985) / 0.03, 0, 1); k = man.leg_local(rest); a = np.arctan2(k[:, 0] - 0.1, -(k[:, 1] - 0.008)); w = np.maximum(w, 0.10 * (np.abs(a) < 0.75) * (np.abs(k[:, 2] - 0.495) < 0.075))
else: w = np.maximum(np.clip((1.060 - Z) / 0.02, 0, 1), np.clip((Z - 0.42 * rest[:, 1] - 1.545) / 0.02, 0, 1) * (np.abs(rest[:, 0]) < 0.085)); w[edge] = 1
for i in np.nonzero(w > 0)[0]: g.add([int(i)], float(w[i]), 'REPLACE')
# a little uneven to begin with, so that left and right crease differently
r = np.random.default_rng(7); f = r.uniform(10, 26, (6, 3)) * r.choice([-1, 1], (6, 3)); q = sum(np.sin(rest @ v + r.uniform(0, 6)) for v in f) / 6; nn = np.zeros(len(rest) * 3, np.float32); me.vertices.foreach_get('normal', nn); st = rest + nn.reshape(-1, 3) * (0.0070 * q * (1 - np.clip(w, 0, 1)))[:, None]; me.vertices.foreach_set('co', st.astype(np.float32).ravel()); me.update()
m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 6; s.mass = 0.25; s.tension_stiffness = s.compression_stiffness = 18; s.shear_stiffness = 6; s.bending_stiffness = 1.0 if NAME == 'pants' else 2.0; s.tension_damping = s.compression_damping = 8; s.bending_damping = 0.6; s.air_damping = 2.5
s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = -0.085 if NAME == 'pants' else -0.060; c = m.collision_settings; c.distance_min = 0.003; c.collision_quality = 3; c.use_self_collision = True; c.self_distance_min = 0.003
N = 36; m.point_cache.frame_end = N; bpy.context.scene.frame_end = N
for i in range(1, N + 1): bpy.context.scene.frame_set(i)
e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.zeros(len(e.vertices) * 3, np.float32); e.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
F2 = [list(p.vertices) for p in me.polygons]; np.savez(os.path.join(OUT, NAME + '.npz'), rest=rest, v=v, f=np.array([p + [-1] * (4 - len(p)) for p in F2 if len(p) <= 4], np.int32))
print('draped', NAME, len(v), 'corners, moved', np.abs(v - rest).max().round(3), 'skipped faces', sum(len(p) > 4 for p in F2), 'in', round(time.time() - T, 1))

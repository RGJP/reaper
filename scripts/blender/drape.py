"""Step 2a, the soft things put on him: cloth cut too large where it bunches up on a real man, left to settle on the body.
blender --background --factory-startup --python drape.py -- OUT_FOLDER shirt|pants|gaiter      (writes OUT_FOLDER/<name>.npz)
The simulated cloth is an uneven net of triangles (an even grid folds along its own lines); the even mesh that is kept follows it."""
import bpy, bmesh, sys, os, time, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import man; from shapes import Field, cap, ell
OUT, NAME = sys.argv[sys.argv.index('--') + 1:][:2]; T = time.time()
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
P = {'pants': dict(grid=0.0066, keep=0.40, bend=2.2, frames=38), 'shirt': dict(grid=0.0066, keep=0.42, bend=1.6, frames=38), 'gaiter': dict(grid=0.0045, keep=0.55, bend=0.25, frames=45)}[NAME]
LO, HI = (0, -0.24, -0.02), (0.52, 0.20, 1.72); G = lambda x, s: np.exp(-(x / s) ** 2)
if NAME == 'gaiter': LO, HI = (0, -0.20, 1.36), (0.24, 0.20, 1.72)
B = Field(LO, HI, 0.004 if NAME == 'gaiter' else 0.006); man.trunk(B); man.neck(B)
if NAME == 'gaiter': B.d -= 0.012 * np.clip((1.585 - (B.ax[2][None, None, :] - 0.42 * B.ax[1][None, :, None])) / 0.02, 0, 1)      # the shirt and its collar
else: man.arm(B); man.leg(B)
if NAME == 'pants': L = man.on_leg(B); L.put(cap((0.100, 0.014, 0.160), (0.100, 0.012, 0.060), 0.050, 0.049), 0.01); L.put(ell((0.100, 0.036, 0.055), (0.0420, 0.0520, 0.0600)), 0.02); L.put(cap((0.100, 0.0, 0.085), (0.104, -0.115, 0.040), 0.044, 0.038), 0.01)
body = B.mesh('body'); body.modifiers.new('c', 'COLLISION'); body.collision.thickness_outer = 0.003; body.collision.cloth_friction = 15
F = Field(LO, HI, P['grid']); z = F.ax[2][None, None, :]
if NAME == 'pants':
    man.trunk(F); F.put(ell((0, -0.040, 0.945), (0.080, 0.070, 0.075)), 0.05); F.put(ell((0, 0.030, 0.930), (0.080, 0.080, 0.065)), 0.05); F.d -= 0.009; L = man.on_leg(F)
    L.put(cap((0.099, 0.002, 0.930), (0.100, 0.000, 0.500), 0.094, 0.073), 0.03); L.put(cap((0.100, 0.006, 0.520), (0.100, 0.018, 0.020), 0.073, 0.060), 0.03); CUTS = [((0, 0, 1.040), (0, 0, 1)), ((0, 0, 0.066), (0, 0, -1))]
elif NAME == 'shirt':
    man.trunk(F); man.arm(F); man.neck(F); t = np.clip((z - 1.035) / 0.05, 0, 1); F.d -= 0.0040 + t * (0.0050 + 0.0085 * G(z - 1.16, 0.12))
    n = np.array(man.out(man.ARM_OUT)) @ np.array([0, 0, -1.0]); p = np.array(man.SHOULDER) + n * 0.468; CUTS = [((0, 0, 0.985), (0, 0, -1)), ((0, 0, 1.580), (0, -0.387, 0.922)), (tuple(p), tuple(n)), ((-p[0], p[1], p[2]), (-n[0], n[1], n[2]))]
else:
    man.neck(F); lift = z - 0.42 * F.ax[1][None, :, None]; F.d -= 0.0090 + 0.022 * np.clip((1.598 - lift) / 0.05, 0, 1); CUTS = [((0, 0, 1.612), (0, -0.387, 0.922)), ((0, 0, 1.522), (0, 0.387, -0.922))]
F.soften(2); o = F.mesh(NAME); bm = bmesh.new(); bm.from_mesh(o.data)
for co, no in CUTS: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True, dist=0.0015)
bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0020); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(o.data); bm.free()
def co(me): v = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); return v.reshape(-1, 3)
fine = co(o.data); faces = [list(p.vertices) for p in o.data.polygons]
m = o.modifiers.new('t', 'TRIANGULATE'); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = P['keep']; me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me
bm = bmesh.new(); bm.from_mesh(me)
for _ in range(3): bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
bmesh.ops.beautify_fill(bm, faces=bm.faces[:], edges=[e for e in bm.edges if not e.is_boundary]); edge = np.array([v.is_boundary for v in bm.verts]); bm.to_mesh(me); bm.free()
rest = co(me); X, Y, Z = np.abs(rest[:, 0]), rest[:, 1], rest[:, 2]; w = np.zeros(len(rest)); at = lambda c, r: np.exp(-(((np.c_[X, Y, Z] - c) / r) ** 2).sum(1))
# w: how firmly it is held. more: how much larger than the body it is cut, place by place
if NAME == 'pants':
    k = man.leg_local(rest); a = np.arctan2(k[:, 0] - 0.1, -(k[:, 1] - 0.008)); q = k[:, 2]; w = np.maximum(np.clip((Z - 0.990) / 0.03, 0, 1), 0.10 * (np.abs(a) < 0.75) * (np.abs(q - 0.495) < 0.075)); back = np.clip((np.abs(a) - 1.2) / 0.6, 0, 1)
    more = 0.018 + 0.125 * G(q - 0.135, 0.075) + 0.110 * back * G(q - 0.480, 0.070) + 0.050 * G(q - 0.620, 0.050) + 0.085 * at((0.02, 0, 0.850), (0.09, 0.12, 0.07)) + 0.030 * G(q - 0.340, 0.08)
elif NAME == 'shirt':
    k = man.arm_local(rest); q = k[:, 2]; arm = X > np.interp(Z, [0.90, 1.20, 1.38, 1.47, 1.56], [0.225, 0.198, 0.166, 0.118, 0.058]); w = np.maximum(np.clip((1.055 - Z) / 0.02, 0, 1), np.clip((Z - 0.42 * Y - 1.545) / 0.02, 0, 1) * (X < 0.085)); w[edge] = 1
    more = 0.012 + arm * 0.010 + arm * (0.120 * G(q - 1.215, 0.060) + 0.080 * G(q - 1.115, 0.045) + 0.035 * G(q - 1.34, 0.06)) + 0.100 * at((0.165, 0.01, 1.400), (0.060, 0.12, 0.070)) + (~arm) * 0.055 * G(Z - 1.085, 0.050)
else: lift = Z - 0.42 * Y; w = np.where(edge, 0.55, 0.0); more = 0.30 + 0.06 * G(lift - 1.57, 0.02)
g = o.vertex_groups.new(name='pin'); s2 = o.vertex_groups.new(name='cut'); top = float(more.max())
for i in range(len(rest)):
    if w[i] > 0: g.add([i], float(w[i]), 'REPLACE')
    s2.add([i], float(1 - more[i] / top), 'REPLACE')
r = np.random.default_rng(11); f = r.uniform(10, 30, (7, 3)) * r.choice([-1, 1], (7, 3)); q = sum(np.sin(rest @ v + r.uniform(0, 6)) for v in f) / 7; nn = np.zeros(len(rest) * 3, np.float32); me.vertices.foreach_get('normal', nn); st = rest + nn.reshape(-1, 3) * ((0.0030 if NAME == 'shirt' else 0.0050) * q * (1 - np.clip(w, 0, 1)))[:, None]; me.vertices.foreach_set('co', st.astype(np.float32).ravel()); me.update(); me.shade_smooth()
m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 6; s.mass = 0.30; s.tension_stiffness = s.compression_stiffness = 22; s.shear_stiffness = 8; s.bending_stiffness = P['bend']; s.tension_damping = s.compression_damping = 8; s.bending_damping = 0.6; s.air_damping = 2.5
s.vertex_group_mass = 'pin'; s.pin_stiffness = 1; s.shrink_min = -top; s.shrink_max = 0; s.vertex_group_shrink = 'cut'; c = m.collision_settings; c.distance_min = 0.003; c.collision_quality = 3; c.use_self_collision = True; c.self_distance_min = 0.0035
N = P['frames']; m.point_cache.frame_end = N; bpy.context.scene.frame_end = N
for i in range(1, N + 1): bpy.context.scene.frame_set(i)
v = co(o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh())
# the kept mesh is carried along by the triangles it lay on
tri = np.array([list(p.vertices) for p in me.polygons]); tree = BVHTree.FromPolygons(rest.tolist(), tri.tolist()); move = v - rest; hit = np.zeros(len(fine), int); near = np.zeros_like(fine)
for i, p in enumerate(fine.tolist()): l, _, j, _ = tree.find_nearest(Vector(p)); hit[i] = j; near[i] = l
A, Bq, C = [rest[tri[hit, i]] for i in range(3)]; e0, e1, e2 = Bq - A, C - A, near - A; dt = lambda a, b: (a * b).sum(1); d00, d01, d11, d20, d21 = dt(e0, e0), dt(e0, e1), dt(e1, e1), dt(e2, e0), dt(e2, e1); den = d00 * d11 - d01 ** 2 + 1e-14; bv = (d11 * d20 - d01 * d21) / den; bw = (d00 * d21 - d01 * d20) / den
d = move[tri[hit, 0]] * (1 - bv - bw)[:, None] + move[tri[hit, 1]] * bv[:, None] + move[tri[hit, 2]] * bw[:, None]
E = np.unique(np.sort(np.array([(p[i], p[(i + 1) % len(p)]) for p in faces for i in range(len(p))]), 1), axis=0); n = np.bincount(E.ravel(), minlength=len(fine))[:, None]
for _ in range(3): q = np.zeros_like(d); np.add.at(q, E[:, 0], d[E[:, 1]]); np.add.at(q, E[:, 1], d[E[:, 0]]); d = 0.4 * d + 0.6 * q / n
np.savez(os.path.join(OUT, NAME + '.npz'), rest=fine, v=(fine + d).astype(np.float32), f=np.array([p + [-1] * (4 - len(p)) for p in faces], np.int32))
print('draped', NAME, len(rest), 'corners, kept', len(fine), 'moved', np.abs(d).max().round(3), 'in', round(time.time() - T, 1))

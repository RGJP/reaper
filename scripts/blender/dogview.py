"""The packed dog as the game gets him, in his colours: python dogview.py is run by blender: -- OUT_FOLDER GAME_PUBLIC view[,view] [bone=ax,ay,az ...] (degrees, in the game's axes)"""
import bpy, sys, os, json, gzip, math, numpy as np
from mathutils import Vector, Matrix, Euler
A = sys.argv[sys.argv.index('--') + 1:]; S = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(bpy.data.objects)]
b = gzip.open(os.path.join(A[1], 'surf/dog.bin')).read(); L = int(np.frombuffer(b, 'u4', 1)[0]); h = json.loads(b[4:4 + L]); o = 4 + L; n = h['nv']
def take(t, k):
    global o
    a = np.frombuffer(b, t, k, o); o += a.nbytes; return a
P, U, Nn, si, sw, ix = take('u2', n * 4).reshape(-1, 4), take('u2', n * 2).reshape(-1, 2) / 65535, take('i1', n * 4).reshape(-1, 4), take('u1', n * 4).reshape(-1, 4), take('u1', n * 4).reshape(-1, 4) / 255, take('u2', h['ni']).reshape(-1, 3)
v = P[:, :3] / 65535 * h['size'] + np.array(h['lo']); B = h['bones']; I = {q[0]: i for i, q in enumerate(B)}; turn = {k: [math.radians(float(x)) for x in w.split(',')] for k, w in (q.split('=') for q in A[3:])}
M = []
for i, (k, up, x, y, z) in enumerate(B):
    at = Vector((x, y, z)) - (Vector(B[I[up]][2:]) if up else Vector((0, 0, 0))); m = Matrix.Translation(at) @ Euler(turn.get(k, (0, 0, 0))).to_matrix().to_4x4(); M.append(M[I[up]] @ m if up else m)
K = [np.array(m @ Matrix.Translation(-Vector(q[2:]))) for m, q in zip(M, B)]; vh = np.c_[v, np.ones(n)]; r = sum((np.einsum('nij,nj->ni', np.array(K)[si[:, j]], vh)[:, :3]) * sw[:, j:j + 1] for j in range(4)); r = np.c_[-r[:, 0], r[:, 2], r[:, 1]]
me = bpy.data.meshes.new('dog'); me.from_pydata(r.tolist(), [], ix.tolist()); l = me.uv_layers.new(); l.data.foreach_set('uv', U[ix.ravel()].astype(np.float32).ravel()); me.shade_smooth()
nb = Nn[:, :3] / 127.0; nb = np.c_[-nb[:, 0], nb[:, 2], nb[:, 1]]; me.normals_split_custom_set_from_vertices((nb / np.maximum(np.linalg.norm(nb, axis=1), 1e-6)[:, None]).tolist()) if not turn else None
d = bpy.data.objects.new('dog', me); S.collection.objects.link(d); m = bpy.data.materials.new('m'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(A[1], 'surf/dog.webp')); p = m.node_tree.nodes['Principled BSDF']; p.inputs['Roughness'].default_value = 0.85; p.inputs['Specular IOR Level'].default_value = 0.2; m.node_tree.links.new(t.outputs[0], p.inputs['Base Color']); me.materials.append(m)
sys.argv = ['x', '--', A[0], A[2]]; exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'doglook.py')).read())

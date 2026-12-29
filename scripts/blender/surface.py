"""Step 4: what everything is made of. The small tiling pictures (weave, knit, nylon, leather, pores, hairs, grime) are drawn here from scratch; surface() makes the materials.
Per corner the meshes carry: tint (colour), cam (place in the camouflage cloth, how much of it shows), wv (place in the weave, distance to a row of stitches), soil (dirt, worn edge, how level it lies), dim (hollows)."""
import numpy as np, os
N = 1024
TILE = dict(ripstop=0.016, knit=0.016, nylon=0.016, leather=0.024, pores=0.014, grain=0.012, hairs=0.034, grime=0.45)
def _n(f, seed, fy=None):      # smooth noise that tiles
    fy = fy or f; r = np.random.default_rng(seed).random((fy, f)).astype(np.float32); y, x = np.meshgrid(np.arange(N) / N * fy, np.arange(N) / N * f, indexing='ij'); i, j = x.astype(int), y.astype(int); u, v = x - i, y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); g = lambda a, b: r[(j + b) % fy, (i + a) % f]; return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v
def _fbm(f, seed, o=5, k=0.55): return sum(k ** i * _n(f * 2 ** i, seed + i) for i in range(o)) / sum(k ** i for i in range(o))
def _cells(f, seed):      # distance to the nearest and the second nearest of scattered points
    r = np.random.default_rng(seed).random((f, f, 2)); y, x = np.meshgrid(np.arange(N) / N * f, np.arange(N) / N * f, indexing='ij'); i, j = x.astype(int), y.astype(int); a = np.full((N, N), 9.0); b = a.copy()
    for p in (-1, 0, 1):
        for q in (-1, 0, 1): c = r[(j + q) % f, (i + p) % f]; d = np.hypot(i + p + c[..., 0] - x, j + q + c[..., 1] - y); b = np.minimum(b, np.maximum(a, d)); a = np.minimum(a, d)
    return a, b
def _weave(n, seed, fuzz):
    y, x = np.meshgrid(np.arange(N) / N * n, np.arange(N) / N * n, indexing='ij'); i, j = x.astype(int), y.astype(int); s = lambda t: np.abs(np.sin(np.pi * t)); up = np.where((i + j) % 2 == 0, 1.0, -1.0); a = s(x) ** 0.6 * (0.55 + 0.45 * up * s(y)); b = s(y) ** 0.6 * (0.55 - 0.45 * up * s(x)); r = np.random.default_rng(seed).random((2, n)); h = np.maximum(a, b); c = np.where(a > b, r[0][i], r[1][j]); return h, 0.5 + (c - 0.5) * fuzz
def _hairs(count, length, wide, seed, lean):
    a = np.zeros((N, N), np.float32); g = np.random.default_rng(seed); L = int(length * N)
    for x, y, t, s in zip(g.random(count) * N, g.random(count) * N, g.normal(lean, 0.35, count), g.uniform(0.6, 1, count)):
        for k in range(L):
            u, v = x + np.sin(t) * k, y - np.cos(t) * k; w = wide * (1 - 0.7 * k / L)
            for p in range(-3, 4):
                for q in ((-3, -2, -1, 0, 1, 2, 3) if k % 3 == 0 else (0,)): i, j = int(u + p), int(v + q); e = s * np.exp(-((i - u) ** 2 + (j - v) ** 2) / (w * w)); a[j % N, i % N] = max(a[j % N, i % N], e)
    return a
def draw(OUT):
    """red: height, green: lighter or darker"""
    import bpy; P = {}
    h, c = _weave(32, 1, 0.5); y, x = np.meshgrid(np.arange(N) / N * 3, np.arange(N) / N * 3, indexing='ij'); rib = np.maximum(np.exp(-((x % 1 - 0.5) / 0.045) ** 2), np.exp(-((y % 1 - 0.5) / 0.045) ** 2)); P['ripstop'] = (0.62 * h + 0.38 * rib, c * 0.6 + 0.4 * h + 0.06 * rib)
    y, x = np.meshgrid(np.arange(N) / N * 24, np.arange(N) / N * 18, indexing='ij'); f = x % 1; k = np.abs(np.sin(np.pi * (y + 1.1 * np.abs(f - 0.5)))) ** 0.7 * np.abs(np.sin(2 * np.pi * f)) ** 0.5; P['knit'] = (k, 0.25 + 0.5 * k + 0.25 * _fbm(16, 5))
    h, c = _weave(16, 3, 0.7); z = _n(256, 8, 256); P['nylon'] = (0.85 * h + 0.15 * z, 0.5 * c + 0.4 * h + 0.1 * z)
    a, b = _cells(22, 4); e = np.clip((b - a) * 2.6, 0, 1); f = _fbm(48, 9, 4); P['leather'] = (0.7 * e ** 0.6 + 0.3 * f, 0.35 + 0.35 * e ** 0.5 * (0.7 + 0.6 * _n(22, 6)) + 0.2 * _fbm(5, 7))
    a, b = _cells(26, 14); e = np.clip((b - a) * 2.2, 0, 1); a2, _ = _cells(11, 15); pore = np.exp(-(a2 / 0.13) ** 2); P['pores'] = (np.clip(0.55 * e ** 0.7 + 0.35 * _fbm(30, 19, 4) + 0.1 - 0.5 * pore, 0, 1), np.clip(0.30 + 0.45 * _fbm(5, 11, 6, 0.75) - 0.22 * pore + 0.10 * e, 0, 1))
    f = _fbm(90, 21, 3, 0.8); P['grain'] = (f, 0.35 + 0.3 * f)
    P['hairs'] = (_hairs(620, 0.028, 3.2, 1, 0.3), np.clip(_hairs(3000, 0.034, 1.9, 2, 0.2), 0, 1))
    g = _fbm(5, 31, 7, 0.62); q = np.quantile(g, (0.03, 0.97)); s = np.clip((g - q[0]) / (q[1] - q[0]), 0, 1); a, _ = _cells(40, 33); fleck = np.clip(1.25 - a / 0.20, 0, 1) * (_n(40, 34) > 0.62); w = _fbm(26, 35, 5, 0.7); q = np.quantile(w, (0.03, 0.97)); P['grime'] = (np.clip(s + 0.25 * fleck, 0, 1), np.clip((w - q[0]) / (q[1] - q[0]), 0, 1))
    for k, (r, g) in P.items():
        i = bpy.data.images.new(k, N, N); i.colorspace_settings.name = 'Non-Color'; a = np.stack([r, g, np.zeros((N, N)), np.ones((N, N))], -1).astype(np.float32); i.pixels.foreach_set(np.clip(a, 0, 1).ravel()); i.filepath_raw = os.path.join(OUT, f'tile_{k}.png'); i.file_format = 'PNG'; i.save()
        print('drawn', k, 'mean', a[..., 0].mean().round(2), a[..., 1].mean().round(2))

def surface(name, OUT, fine, rough, PIC=None, plain=None, depth=0.00022, var=0.5, dust=(0.200, 0.158, 0.110), dusty=1.0, worn=None, spec=0.25, sheen=0.0, box=False, skin=False):
    """fine: the tiling picture; plain: another one where no camouflage shows; worn: colour of rubbed edges"""
    import bpy; m = bpy.data.materials.new(name); m.use_nodes = True; T, L = m.node_tree.nodes, m.node_tree.links; B = T['Principled BSDF']; B.inputs['Specular IOR Level'].default_value = spec; B.inputs['Sheen Weight'].default_value = sheen
    def put(s, v): L.new(v, s) if isinstance(v, bpy.types.NodeSocket) else setattr(s, 'default_value', v)
    def M(op, *a, clamp=False):
        n = T.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for s, v in zip(n.inputs, a): put(s, v)
        return n.outputs[0]
    def mix(f, a, b):
        n = T.new('ShaderNodeMix'); n.data_type = 'RGBA'; put(n.inputs[0], f)
        for s, v in ((n.inputs[6], a), (n.inputs[7], b)): put(s, (*v, 1) if isinstance(v, tuple) else v)
        return n.outputs[2]
    def mul(c, f): n = T.new('ShaderNodeVectorMath'); n.operation = 'SCALE'; put(n.inputs[0], c); put(n.inputs['Scale'], f); return n.outputs[0]
    def attr(k): n = T.new('ShaderNodeAttribute'); n.attribute_name = k; return n
    def xyz(v): n = T.new('ShaderNodeSeparateXYZ'); L.new(v, n.inputs[0]); return n.outputs
    ob = T.new('ShaderNodeTexCoord').outputs['Object']
    def tile(k, boxed, size=None):
        n = T.new('ShaderNodeTexImage'); n.image = bpy.data.images.get(f'tile_{k}.png') or bpy.data.images.load(os.path.join(OUT, f'tile_{k}.png')); n.image.colorspace_settings.name = 'Non-Color'
        if boxed: n.projection = 'BOX'; n.projection_blend = 0.3
        L.new(mul(ob if boxed else wv.outputs['Vector'], 1 / (size or TILE[k])), n.inputs[0]); q = T.new('ShaderNodeSeparateColor'); L.new(n.outputs[0], q.inputs[0]); return q.outputs[0], q.outputs[1]
    wv = attr('wv'); u, v, sew = xyz(wv.outputs['Vector']); dirt, edge, level = xyz(attr('soil').outputs['Vector']); col = attr('tint').outputs['Color']; g1, g2 = tile('grime', True); h, c = tile(fine, box); rgh = rough
    if PIC is not None:
        cam = attr('cam').outputs['Vector']; on = xyz(cam)[2]; n = T.new('ShaderNodeTexImage'); n.image = PIC; L.new(cam, n.inputs[0]); k = T.new('ShaderNodeTexImage'); k.image = PIC; o = T.new('ShaderNodeVectorMath'); L.new(ob, o.inputs[0]); o.inputs[1].default_value = (0.37, 0.21, 0); L.new(o.outputs[0], k.inputs[0])
        col = mix(on, col, mul(mix(level, n.outputs[0], k.outputs[0]), attr('dim').outputs['Fac']))      # on level places (tops of shoulders) the cloth is laid from above, or it would smear
        if plain: h2, c2 = tile(plain, box); h = M('ADD', M('MULTIPLY', h, on), M('MULTIPLY', h2, M('SUBTRACT', 1.0, on))); c = M('ADD', M('MULTIPLY', c, on), M('MULTIPLY', c2, M('SUBTRACT', 1.0, on)))
    if skin:
        hair = xyz(attr('hair').outputs['Vector']); dots, strokes = tile('hairs', True); col = mul(col, M('ADD', 0.80, M('MULTIPLY', c, 0.42))); col = mix(M('MULTIPLY', M('SUBTRACT', g2, 0.55, clamp=True), 0.35), col, (0.42, 0.185, 0.125))
        s = M('MULTIPLY', hair[0], M('ADD', 0.30, M('ADD', M('MULTIPLY', dots, 0.95), M('MULTIPLY', strokes, 0.95))), clamp=True); q = M('SUBTRACT', M('MULTIPLY', hair[1], 1.55), M('MULTIPLY', M('SUBTRACT', 1.0, strokes), 0.70), clamp=True); d = M('MAXIMUM', M('MAXIMUM', s, M('MULTIPLY', q, 0.93)), hair[2])
        col = mix(d, col, (0.032, 0.022, 0.016)); h = M('ADD', h, M('MULTIPLY', d, 0.25)); rgh = M('ADD', M('ADD', rough, -0.07), M('MULTIPLY', g2, 0.14)); B.inputs['Subsurface Weight'].default_value = 0.14; B.inputs['Subsurface Radius'].default_value = (1, 0.35, 0.2); B.inputs['Subsurface Scale'].default_value = 0.004
    else:
        col = mul(col, M('ADD', 1 - var * 0.5, M('MULTIPLY', c, var))); col = mul(col, M('ADD', 0.90, M('MULTIPLY', g2, 0.20)))
        # a row of stitches: short threads with gaps between
        row = M('SUBTRACT', 1.0, M('MULTIPLY', M('ABSOLUTE', sew), 1 / 0.0007), clamp=True); st = M('MULTIPLY', M('MULTIPLY', row, 2.0, clamp=True), M('MULTIPLY', M('ADD', M('SINE', M('MULTIPLY', M('ADD', u, v), 2 * np.pi / 0.0042)), 0.45), 3.0, clamp=True)); col = mix(M('MULTIPLY', st, 0.75), col, mul(col, 1.55)); h = M('ADD', h, M('MULTIPLY', st, 1.6)); pin = M('MULTIPLY', M('SUBTRACT', M('MULTIPLY', row, 2.0, clamp=True), st), 0.35); col = mul(col, M('SUBTRACT', 1.0, pin))
        if worn: e = M('SUBTRACT', M('MULTIPLY', edge, M('ADD', 0.55, M('MULTIPLY', g2, 1.5))), 0.55, clamp=True); col = mix(e, col, worn)
        else: col = mul(col, M('ADD', 1.0, M('MULTIPLY', edge, M('MULTIPLY', g2, 0.55))))
        k = M('MULTIPLY', M('SUBTRACT', M('MULTIPLY', M('MULTIPLY', dirt, dusty), M('ADD', 0.45, M('MULTIPLY', g1, 1.25))), 0.10, clamp=True), 0.85); col = mix(k, col, dust); rgh = M('ADD', rough, M('MULTIPLY', k, 0.35), clamp=True)
    L.new(col, B.inputs['Base Color']); put(B.inputs['Roughness'], rgh); b = T.new('ShaderNodeBump'); b.inputs['Strength'].default_value = 1.0; b.inputs['Distance'].default_value = depth; L.new(h, b.inputs['Height']); L.new(b.outputs[0], B.inputs['Normal']); return m

def soil(v, n, stuff):
    """where he gets dirty: boots and shins most, then knees, elbows, seat, cuffs, and whatever dust can settle on"""
    ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); x, y, z = np.abs(v[:, 0]), v[:, 1], v[:, 2]; g = lambda c, r: np.exp(-(((np.c_[x, y, z] - c) / r) ** 2).sum(1))
    d = 0.16 + 0.42 * ss(0.62, 0.06, z) + 0.14 * ss(0.12, 0.0, z) + 0.45 * g((0.115, -0.08, 0.50), (0.08, 0.07, 0.10)) + 0.35 * g((0.29, 0.05, 1.20), (0.06, 0.05, 0.08)) + 0.18 * g((0.08, 0.13, 0.90), (0.09, 0.06, 0.08)) + 0.12 * np.clip(n[:, 2], 0, 1)
    return d * (0.75 if stuff in ('hard', 'glass') else 1.0) * np.where(z > 1.56, 0.7, 1.0)
if __name__ == '__main__':
    import sys; draw(sys.argv[sys.argv.index('--') + 1])

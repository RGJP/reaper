"""The enemy's clothes in other plain colours, his kit left black: blender --background OUT/step2black.blend --python bakeenemy.py -- OUT TO name=shirt/pants,...   (colours from CLOTHS). Paints over TO/surf/opb.webp, writes OUT2/opb_NAME.webp"""
import bpy, sys, os, json, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import camo
A = sys.argv[sys.argv.index('--') + 1:]; OUT, TO = A[0], os.path.join(A[1], 'surf'); D = bpy.data; sc = bpy.context.scene; T = time.time(); S = 2048; LI = os.path.join(OUT, 'black'); say = lambda *a: print('bakecamo', *a, round(time.time() - T, 1), flush=True)
L = json.load(open(os.path.join(LI, 'parts.json'))); Z = np.load(os.path.join(LI, 'man.npz')); high = {o.name: o for o in sc.objects if o.type == 'MESH'}
# webbing, pads, cuffs and neck cloth that are coyote brown: with these three they are of the suit's own colour (linear); boots, gloves and holster stay
WEB = dict(tropic=(0.098, 0.103, 0.060), ranger=(0.088, 0.095, 0.058), alpine=(0.400, 0.405, 0.410)); SOFT = ('strap', 'bungee', 'shell', 'fitting', 'cup', 'gaiter', 'pads_0', 'shirt', 'cuffs_0', 'vest', 'admin', 'pack')
img = D.images.new('out', S, S, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
def low(i):
    m = Z['part'] == i; f = Z['f'][m]; u, k = np.unique(f, return_inverse=True); me = D.meshes.new(f'low{i}'); me.from_pydata(Z['v'][u].tolist(), [], k.reshape(-1, 3).tolist()); me.uv_layers.new(name='uv').data.foreach_set('uv', Z['uv'].reshape(-1, 3, 2)[m].astype(np.float32).ravel()); me.normals_split_custom_set_from_vertices(Z['n'][u].tolist())
    t = D.materials.new('to'); t.use_nodes = True; n = t.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; t.node_tree.nodes.active = n; me.materials.append(t); o = D.objects.new(f'low{i}', me); sc.collection.objects.link(o); return o
lows = {int(i): low(i) for i in np.unique(Z['part']) if L[int(i)]['name'] in ('shirt', 'cuffs_0', 'pants')}
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.cycles.samples = 4; b = sc.render.bake; b.margin = 0; b.use_clear = False; b.use_selected_to_active = True; b.cage_extrusion = 0.004; b.max_ray_distance = 0.012; b.use_pass_direct = b.use_pass_indirect = False; b.use_pass_color = True
for o in [*high.values(), *lows.values()]: o.hide_render = True
for o in high.values():
    for q in o.modifiers: q.show_render = False
vl = bpy.context.view_layer
def grow(a, m):
    P = [(a * m[..., None], m.astype(np.float32))]
    while P[-1][0].shape[0] > 1: c, k = P[-1]; s = c.shape[0] // 2; P.append((c.reshape(s, 2, s, 2, 3).sum((1, 3)), k.reshape(s, 2, s, 2).sum((1, 3))))
    r = P[-1][0] / np.maximum(P[-1][1], 1e-6)[..., None]
    for c, k in P[-2::-1]: r = r.repeat(2, 0).repeat(2, 1); r = np.where(k[..., None] > 0, c / np.maximum(k, 1e-6)[..., None], r)
    return r
def image(a, name, space='Non-Color'): n = a.shape[0]; i = D.images.new(name, n, n, alpha=False); i.colorspace_settings.name = space; i.pixels.foreach_set(np.dstack([a, np.ones((n, n))]).astype(np.float32).ravel()); return i
shade = np.load(os.path.join(LI, 'shade.npy')); camo.N = 256
CLOTHS = dict(grey=(141, 143, 144), khaki=(166, 148, 114), sand=(186, 171, 141), pale=(204, 192, 166)); CLOTHS = {k: v for k, v in CLOTHS.items() if k in A[2].replace('=', ',').replace('/', ',').split(',')}; lin = lambda c: np.array([(x / 255 / 12.92) if x / 255 < 0.04045 else ((x / 255 + 0.055) / 1.055) ** 2.4 for x in c], np.float32)
old = next(i for i in D.images if i.name.startswith('camoblack')); nodes = [n for m in D.materials if m.use_nodes for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image == old]; painted = {}
tints = {}
for i in lows: o = high[L[i]['name']]; n = len(o.data.vertices); c = np.zeros(n * 4, np.float32); o.data.attributes['tint'].data.foreach_get('color', c); tints[o.name] = c.reshape(-1, 4)
for cloth, rgb in CLOTHS.items():
    pic = image(camo.plaincloth(rgb), cloth, 'sRGB')
    for n in nodes: n.image = pic
    for k, c in tints.items():
        g = c[:, :3].mean(1); c = c.copy(); r = np.clip(g / np.median(g), 0.35, 1.25)[:, None]; c[:, :3] = lin(rgb) * r; high[k].data.attributes['tint'].data.foreach_set('color', c.ravel()); high[k].data.update()
    for i, o in lows.items():
        img.pixels.foreach_set(np.zeros(S * S * 4, np.float32)); h = high[L[i]['name']]; h.hide_render = o.hide_render = False
        for q in list(vl.objects.selected): q.select_set(False)
        h.select_set(True); o.select_set(True); vl.objects.active = o; bpy.ops.object.bake(type='DIFFUSE'); h.hide_render = o.hide_render = True
        C = np.empty(S * S * 4, np.float32); img.pixels.foreach_get(C); C = C.reshape(S, S, 4); m = (shade[..., 3] > 0.5) & (C[..., 3] > 0.5); c = C[..., :3] * (0.30 + 0.70 * np.clip(shade[..., :1] * 1.12, 0, 1)); c = np.where(c > 0.0031308, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055, c * 12.92); painted[cloth, 'pants' if L[i]['name'] == 'pants' else 'shirt', i] = (c, m); say(cloth, L[i]['name'], 'covers', int(m.sum()))
was = D.images.load(os.path.join(TO, 'opb.webp')); was.colorspace_settings.name = 'Non-Color'; w = np.empty(S * S * 4, np.float32); was.pixels.foreach_get(w); w = w.reshape(S, S, 4)[..., :3]
for job in A[2].split(','):
    name, (s, t) = job.split('=')[0], job.split('=')[1].split('/'); a, mask = w.copy(), shade[..., 3] > 0.5
    for (cloth, part, i), (c, m) in painted.items():
        if cloth == (s if part == 'shirt' else t): a[m] = c[m]
    i = image(np.clip(grow(a, mask), 0, 1), 'opb_' + name); i.file_format = 'WEBP'; i.save(filepath=os.path.join(A[3], 'opb_' + name + '.webp'), quality=92); say(name, 'done')

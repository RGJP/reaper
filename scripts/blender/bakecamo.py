"""The player's other camouflages: the same man, his cloth and kit painted again (camo.py SUITS). blender --background OUT/step2.blend --python bakecamo.py -- OUT GAME suit[,suit]
Writes surf/op_SUIT.webp (on him: the pieces lie as in op.bin), surf/camo_SUIT.webp (the sleeves he sees himself). 'multicam' writes nothing into the game: it only says how far it is from op.webp."""
import bpy, sys, os, json, time, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import camo
A = sys.argv[sys.argv.index('--') + 1:]; OUT, TO = A[0], os.path.join(A[1], 'surf'); D = bpy.data; sc = bpy.context.scene; T = time.time(); S = 2048; LI = os.path.join(OUT, 'light'); say = lambda *a: print('bakecamo', *a, round(time.time() - T, 1), flush=True)
L = json.load(open(os.path.join(LI, 'parts.json'))); Z = np.load(os.path.join(LI, 'man.npz')); high = {o.name: o for o in sc.objects if o.type == 'MESH'}
# webbing, pads, cuffs and neck cloth that are coyote brown: with these three they are of the suit's own colour (linear); boots, gloves and holster stay
WEB = dict(tropic=(0.098, 0.103, 0.060), ranger=(0.088, 0.095, 0.058), alpine=(0.400, 0.405, 0.410)); SOFT = ('strap', 'bungee', 'shell', 'fitting', 'cup', 'gaiter', 'pads_0', 'shirt', 'cuffs_0', 'vest', 'admin', 'pack')
img = D.images.new('out', S, S, alpha=True, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
def low(i):
    m = Z['part'] == i; f = Z['f'][m]; u, k = np.unique(f, return_inverse=True); me = D.meshes.new(f'low{i}'); me.from_pydata(Z['v'][u].tolist(), [], k.reshape(-1, 3).tolist()); me.uv_layers.new(name='uv').data.foreach_set('uv', Z['uv'].reshape(-1, 3, 2)[m].astype(np.float32).ravel()); me.normals_split_custom_set_from_vertices(Z['n'][u].tolist())
    t = D.materials.new('to'); t.use_nodes = True; n = t.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; t.node_tree.nodes.active = n; me.materials.append(t); o = D.objects.new(f'low{i}', me); sc.collection.objects.link(o); return o
lows = {int(i): low(i) for i in np.unique(Z['part'])}
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.cycles.samples = 4; b = sc.render.bake; b.margin = 0; b.use_clear = False; b.use_selected_to_active = True; b.cage_extrusion = 0.004; b.max_ray_distance = 0.012; b.use_pass_direct = b.use_pass_indirect = False; b.use_pass_color = True
for o in [*high.values(), *lows.values()]: o.hide_render = True
for o in high.values():
    for q in o.modifiers: q.show_render = False
old = next(i for i in D.images if i.name.startswith('camo.')); nodes = [n for m in D.materials if m.use_nodes for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image == old]; say('pattern used in', len(nodes), 'places')
tints = {}
for o in high.values():
    if o.name.split('.')[0] in SOFT and 'tint' in o.data.attributes: n = len(o.data.vertices); c = np.zeros(n * 4, np.float32); o.data.attributes['tint'].data.foreach_get('color', c); tints[o.name] = c.reshape(-1, 4)
vl = bpy.context.view_layer
def grow(a, m):
    P = [(a * m[..., None], m.astype(np.float32))]
    while P[-1][0].shape[0] > 1: c, k = P[-1]; s = c.shape[0] // 2; P.append((c.reshape(s, 2, s, 2, 3).sum((1, 3)), k.reshape(s, 2, s, 2).sum((1, 3))))
    r = P[-1][0] / np.maximum(P[-1][1], 1e-6)[..., None]
    for c, k in P[-2::-1]: r = r.repeat(2, 0).repeat(2, 1); r = np.where(k[..., None] > 0, c / np.maximum(k, 1e-6)[..., None], r)
    return r
def image(a, name, space='Non-Color'): n = a.shape[0]; i = D.images.new(name, n, n, alpha=False); i.colorspace_settings.name = space; i.pixels.foreach_set(np.dstack([a, np.ones((n, n))]).astype(np.float32).ravel()); return i
def save(a, name, q): i = image(a, name); i.file_format = 'WEBP'; i.save(filepath=os.path.join(TO, name + '.webp'), quality=q)
shade = np.load(os.path.join(LI, 'shade.npy'))
for suit in A[2].split(','):
    camo.SHARE = 1.0
    if suit == 'multicam': pic = old
    else: camo.N = 1024; pic = image(camo.SUITS[suit](), suit, 'sRGB'); camo.SHARE = 1 / 1.9; save(camo.SUITS[suit](), 'camo_' + suit, 90)
    for n in nodes: n.image = pic
    for k, c in tints.items():
        if suit in WEB: c = c.copy(); c[:, :3] = np.array(WEB[suit]) * np.clip((c[:, :3] @ np.array([0.3, 0.6, 0.1]))[:, None] / 0.145, 0, 1.9)
        high[k].data.attributes['tint'].data.foreach_set('color', c.ravel()); high[k].data.update()
    img.pixels.foreach_set(np.zeros(S * S * 4, np.float32)); say(suit, 'ready')
    for i, o in lows.items():
        h = high[L[i]['name']]; h.hide_render = o.hide_render = False
        for q in list(vl.objects.selected): q.select_set(False)
        h.select_set(True); o.select_set(True); vl.objects.active = o; bpy.ops.object.bake(type='DIFFUSE'); h.hide_render = o.hide_render = True
    C = np.empty(S * S * 4, np.float32); img.pixels.foreach_get(C); C = C.reshape(S, S, 4); mask = (shade[..., 3] > 0.5) & (C[..., 3] > 0.5)
    c = C[..., :3] * (0.30 + 0.70 * np.clip(shade[..., :1] * 1.12, 0, 1)); c = np.where(c > 0.0031308, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055, c * 12.92); c = np.clip(grow(c, mask), 0, 1)
    if suit == 'multicam':
        was = D.images.load(os.path.join(TO, 'op.webp')); w = np.empty(S * S * 4, np.float32); was.pixels.foreach_get(w); d = np.abs(w.reshape(S, S, 4)[..., :3] - c)[mask]; say('off from op.webp: mean', round(float(d.mean()) * 255, 2), 'worst 1%', round(float(np.quantile(d[::7], 0.99)) * 255, 1), 'of 255')
    else: save(c, 'op_' + suit, 92)
    say(suit, 'done')

"""Makes what grows in the desert: public/surf/desert.webp (its pictures), public/surf/desert.bin (its shapes) and
src/desertdata.js (how big each is). The work is done by bake_desert.html, in a browser; this fetches the scans
(Poly Haven, CC0), serves the page, and packs what comes back.
Run from the repository: python scripts/bake_desert.py <cache folder>, then open http://localhost:8377/scripts/bake_desert.html
"""
import http.server, json, os, shutil, sys, threading, urllib.request
import numpy as np
from PIL import Image, ImageFilter, ImageChops
cache = os.path.abspath(sys.argv[1]); out = os.path.join(cache, 'out'); os.makedirs(out, exist_ok=True); root = os.getcwd()
raw = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=300).read()
SCANS = 'quiver_tree_01 quiver_tree_02 searsia_burchellii wild_rooibos_bush othonna_cerarioides cheiridopsis_succulent leipoldtia_schultzei'.split()
for a in SCANS:
    d = os.path.join(cache, a)
    if os.path.exists(os.path.join(d, 'ok')): continue
    os.makedirs(d, exist_ok=True); f = json.loads(raw('https://api.polyhaven.com/files/' + a)); g = f['gltf']['1k']['gltf']
    j = json.loads(raw(g['url']))
    for m in j['materials']: # only the colour is wanted
        m.pop('normalTexture', None); m.pop('occlusionTexture', None); m['pbrMetallicRoughness'].pop('metallicRoughnessTexture', None)
    for im in j['images']: im['uri'] = os.path.basename(im['uri'])
    json.dump(j, open(os.path.join(d, a + '.gltf'), 'w'))
    for k, v in g['include'].items():
        if k.endswith('.bin') or 'diff' in k: open(os.path.join(d, os.path.basename(k)), 'wb').write(raw(v['url']))
    for k in ('Alpha', 'Mask'):
        if k in f: open(os.path.join(d, a + '_alpha.png'), 'wb').write(raw(f[k]['1k']['png']['url']))
    open(os.path.join(d, 'ok'), 'w').close()
done = threading.Event()
class S(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}
    def translate_path(self, p):
        p = p.split('?')[0]
        return os.path.join(cache, p[6:]) if p.startswith('/scan/') else os.path.join(root, p.lstrip('/'))
    def do_GET(self):
        if self.path == '/scripts/bake_desert.html': # bare names of modules, for a browser without a bundler
            t = open('scripts/bake_desert.html', encoding='utf-8').read().replace('<script type="module">', '<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/","meshoptimizer/simplifier":"/node_modules/meshoptimizer/meshopt_simplifier.js"}}</script><script type="module">', 1).encode()
            self.send_response(200); self.send_header('Content-Type', 'text/html'); self.send_header('Content-Length', str(len(t))); self.end_headers(); self.wfile.write(t); return
        super().do_GET()
    def do_POST(self):
        b = self.rfile.read(int(self.headers['Content-Length'])); open(os.path.join(out, os.path.basename(self.path)), 'wb').write(b); self.send_response(200); self.send_header('Content-Length', '0'); self.end_headers()
        if self.path == '/out/done': done.set()
    def log_message(self, *a): pass
if os.path.exists(os.path.join(out, 'done')): os.remove(os.path.join(out, 'done'))
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8377), S); threading.Thread(target=srv.serve_forever, daemon=True).start(); print('open http://localhost:8377/scripts/bake_desert.html', flush=True)
done.wait(); msg = open(os.path.join(out, 'done')).read()
if msg != 'ok': sys.exit(msg)

def run_out(im):
    """the colour run out past the edges, so no fringe shows in the distance"""
    a = im.getchannel('A'); rgb = im.convert('RGB'); s = np.asarray(im).astype(np.float64); w = s[..., 3:] / 255
    acc = np.broadcast_to((s[..., :3] * w).sum((0, 1)) / max(1, w.sum()), s[..., :3].shape).copy()
    for rad in (24, 12, 6, 3, 1):
        p = np.asarray(Image.composite(rgb, Image.new('RGB', im.size), a).filter(ImageFilter.GaussianBlur(rad))).astype(np.float32); q = np.asarray(a.filter(ImageFilter.GaussianBlur(rad))).astype(np.float32)[..., None] / 255
        acc = np.where(q > 0.02, np.clip(p / np.maximum(q, 0.02), 0, 255), acc)
    o = Image.composite(rgb, Image.fromarray(acc.astype(np.uint8)), a.point(lambda v: 255 if v > 230 else 0)); o.putalpha(a); return o
sheet = Image.new('RGBA', (2048, 1536)); got = lambda n: Image.open(os.path.join(out, n)).convert('RGBA')
tex = lambda a, n: Image.open(os.path.join(cache, a, n)).convert('RGB').resize((512, 512), Image.LANCZOS).convert('RGBA')
cells = {0: tex('quiver_tree_01', 'quiver_tree_01_trunk_diff_1k.jpg'), 1: tex('quiver_tree_01', 'quiver_tree_01_leaf_diff_1k.jpg'), 2: tex('quiver_tree_02', 'quiver_tree_02_diff_1k.jpg'), 6: tex('cheiridopsis_succulent', 'cheiridopsis_succulent_diff_1k.jpg')}
m = Image.open(os.path.join(cache, 'cheiridopsis_succulent', 'cheiridopsis_succulent_alpha.png')); m = Image.fromarray((np.asarray(m, dtype=np.float32) / 257).astype(np.uint8)) if m.mode.startswith('I') else m.convert('L'); cells[6].putalpha(m.resize((512, 512), Image.LANCZOS))
cells[0].paste((255, 255, 255, 255), (0, 0, 8, 8)) # for what has its colour in its vertices
for c in (3, 4, 5, 7):
    cells[c] = Image.new('RGBA', (512, 512))
    for q in range(4): cells[c].paste(run_out(got(f'cell{c}_{q}.png')), ((q & 1) * 256, (q >> 1) * 256))
for c, im in cells.items(): sheet.paste(im, ((c & 3) * 512, (c >> 2) * 512))
data = json.load(open(os.path.join(out, 'desert.json')))
for i in range(len(data)): sheet.paste(run_out(got(f'far{i}.png')), ((i & 7) * 256, 1024 + (i >> 3) * 256))
sheet.save('public/surf/desert.webp', quality=84, method=6, exact=True); shutil.copy(os.path.join(out, 'desert.bin'), 'public/surf/desert.bin')
with open('src/desertdata.js', 'w', encoding='utf-8', newline='\n') as f:
    f.write('// The plants of the desert (made by scripts/bake_desert.py): half width, height and foot in metres, then where each lies in public/surf/desert.bin.\nexport const PLANTS = [\n' + ''.join('  ' + json.dumps(d).replace('"', '') + ',\n' for d in data) + '];\n')
bg = Image.new('RGBA', sheet.size, (190, 60, 190, 255)); bg.alpha_composite(sheet); bg.convert('RGB').save(os.path.join(cache, 'sheet.jpg')); print(os.path.getsize('public/surf/desert.webp') // 1024, 'KB pictures', os.path.getsize('public/surf/desert.bin') // 1024, 'KB shapes')

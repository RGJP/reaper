"""Cuts the enemy's gunshots (public/sfx/e_*.mp3) out of the Free Firearm Sound Library (CC0, opengameart.org/content/
the-free-firearm-sound-library): real unsuppressed guns, live rounds, outdoors. For each gun, the cleanest single shots:
quiet before, nothing else fired in the tail. Run from the repository: python scripts/cut_guns.py <unpacked library>
"""
import glob, os, subprocess, sys
import numpy as np
LIB = sys.argv[1]; SR = 48000
GUNS = [('ak', 'AK-47', 1.15), ('car', 'AR-15', 1.0), ('smgx', 'PPSh', 0.8), ('rifle', 'Tikka', 1.5)] # name, folder, seconds kept
def load(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).copy()
for name, folder, keep in GUNS:
    found = []
    for p in sorted(glob.glob(os.path.join(LIB, '**', folder, '*.wav'), recursive=True)):
        a = load(p); n = SR // 200; e = np.abs(a[:len(a) // n * n]).reshape(-1, n).max(1); top = e.max(); on = []
        for i in range(4, len(e)):
            if e[i] > top * 0.35 and e[max(0, i - 6):i].max() < e[i] * 0.4 and (not on or i - on[-1] > 12): on.append(i)
        for k, i in enumerate(on):
            gap = ((on[k + 1] if k + 1 < len(on) else len(e)) - i) / 200; pre = e[max(0, i - 60):max(1, i - 2)]
            s = i * n - n; w = a[max(0, s):s + n * 3]; j = max(0, s) + int(np.argmax(np.abs(w) > np.abs(w).max() * 0.12)); c = a[j:j + int(SR * 0.25)]; f = np.abs(np.fft.rfft(c * np.hanning(len(c)))) ** 2; fr = np.fft.rfftfreq(len(c), 1 / SR)
            clip = np.mean(np.abs(c) > 0.985 * np.abs(a).max()); found.append(dict(p=os.path.basename(p), t=j / SR, gap=gap, pre=float(np.median(pre) / e[i]) if len(pre) else 1, bright=float(f[fr > 2000].sum() / f.sum()), low=float(f[fr < 160].sum() / f.sum()), peak=float(np.abs(c).max()), a=a, j=j, clip=clip))
    ok = [s for s in found if s['gap'] > keep * 0.8 and s['pre'] < 0.03 and s['j'] > 200] or [s for s in found if s['gap'] > 0.35]
    top = max(s['bright'] for s in ok); ok = [s for s in ok if s['bright'] > top * 0.5 and s['low'] < 0.3] or ok # (some takes are from a far or a buried microphone)
    ok.sort(key=lambda s: -(s['bright'] + min(s['gap'], 2) * 0.1 - s['pre'] * 5)); take = []
    for s in ok:
        if len(take) < 3 and all(s['p'] != q['p'] or abs(s['t'] - q['t']) > 0.5 for q in take): take.append(s)
    print(name, len(found), 'shots;', len(ok), 'clean;', [(s['p'], round(s['t'], 2), 'gap', round(s['gap'], 2), 'bright', round(s['bright'], 2), 'low', round(s['low'], 2)) for s in take])
    for k, s in enumerate(take):
        L = int(SR * min(keep, s['gap'] - 0.03)); x = s['a'][s['j'] - 60:s['j'] - 60 + L].astype(np.float64); f = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR); x = np.fft.irfft(f * (fr > 30), len(x)) # no rumble
        x /= np.abs(x).max(); x = np.tanh(x * 1.9) / np.tanh(1.9); fade = np.ones(L); m = int(L * 0.45); fade[-m:] = np.cos(np.linspace(0, np.pi / 2, m)) ** 1.5; x *= fade; x[:24] *= np.linspace(0, 1, 24); r = np.sqrt(np.mean(x[:int(SR * 0.2)] ** 2)); x *= min(0.97 / np.abs(x).max(), 0.30 / r)
        out = f'public/sfx/e_{name}{k}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '44100', '-b:a', '112k', out], input=x.astype(np.float32).tobytes()); print('  ', out, os.path.getsize(out) // 1024, 'KB', round(L / SR, 2), 's rms', round(float(np.sqrt(np.mean(x[:int(SR * 0.2)] ** 2))), 3))

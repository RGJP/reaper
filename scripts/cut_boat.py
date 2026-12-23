"""Makes the assault boat's three loops: python -I scripts/cut_boat.py <637744.mp3> <454201.mp3> <690162.mp3> (numpy, ffmpeg)

From freesound.org, all CC0: an outboard at speed heard from on board (637744), outboards bubbling in low gear (454201),
a bow breaking through water (690162). The steadiest stretch of each is picked, evened out, and its end melted into its start.
"""
import subprocess, sys, wave
import numpy as np
SR = 32000
def load(p): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
def shape(x, gain):  # filtered in one piece: gain(f) over the whole recording
    F = np.fft.rfft(x); return np.fft.irfft(F * gain(np.fft.rfftfreq(len(x), 1 / SR)), len(x))
rise = lambda f, a, n=2: 1 / np.sqrt(1 + (a / np.maximum(f, 1e-3)) ** (2 * n))
bump = lambda f, c, w, db: 10 ** (db / 20 * np.exp(-0.5 * ((f - c) / w) ** 2))
def cut(src, name, secs, gain, rms):
    x = shape(load(src), gain); X, N = int(0.5 * SR), int(secs * SR); h = SR // 10
    env = np.sqrt([(x[i:i + h] ** 2).mean() for i in range(0, len(x) - h, h)]); n = (N + X) // h + 1
    a = min(range(20, len(env) - n - 5), key=lambda i: env[i:i + n].std() / env[i:i + n].mean() + 0.2 * max(0, env[i:i + n].max() / env[i:i + n].mean() - 1.3)) * h
    # the end's waves lined up with the start's, so a steady note does not beat or dip over the join
    ref = x[a:a + X]; N = max(range(N - 700, N + 1), key=lambda d: ref @ x[a + d:a + d + X] / np.linalg.norm(x[a + d:a + d + X]))
    y = x[a:a + N].copy(); tail = x[a + N:a + N + X]; c = ref @ tail / np.linalg.norm(ref) / np.linalg.norm(tail); k = np.linspace(0, np.pi / 2, X)
    y[:X] = (ref * np.sin(k) + tail * np.cos(k)) / np.sqrt(1 + max(c, 0) * np.sin(2 * k))
    y *= rms / y.std(); y = np.tanh(y * 1.05) / 1.05
    with wave.open('public/sfx/' + name, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y, -1, 1) * 32767).astype('<i2').tobytes())
    e = np.sqrt([(y[i:i + h] ** 2).mean() for i in range(0, len(y) - h, h)])
    F = abs(np.fft.rfft(y * np.hanning(len(y)))) ** 2; f = np.fft.rfftfreq(len(y), 1 / SR); B = [0, 60, 120, 240, 350, 500, 1000, 2000, 4000, 16000]
    print(name, 'from %.1f s, %.2f s' % (a / SR, N / SR), 'join match %.2f' % c, 'level %.3f..%.3f' % (e.min(), e.max()), 'join level %.3f' % y[:X].std(), 'jump %.4f' % abs(y[0] - y[-1]),
          ' '.join('%d:%.0f' % (B[i], 10 * np.log10(F[(f >= B[i]) & (f < B[i + 1])].sum() / F.sum() + 1e-9)) for i in range(9)))
cut(sys.argv[1], 'boat_run.wav', 9, lambda f: rise(f, 45) * bump(f, 296, 22, -7) * (1 + 1.2 * rise(f, 700, 1)), 0.2)
cut(sys.argv[2], 'boat_idle.wav', 8, lambda f: rise(f, 40), 0.2)
cut(sys.argv[3], 'boat_wash.wav', 9, lambda f: rise(f, 320), 0.14)

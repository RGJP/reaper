"""Makes the base alarm's recording loop: python -I scripts/loop_siren.py <the 24 s alarm.mp3> (numpy, ffmpeg)

Finds two moments of the siren's wail that match in pitch and direction, and melts the end into the start there.
Prints the loop points for SIREN in src/audio.js.
"""
import subprocess, sys
import numpy as np
SR = 44100
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
W, H = 8192, 2205
def spec(i): s = x[i:i + W] * np.hanning(W); a = np.log(abs(np.fft.rfft(s))[40:900] + 0.3); a -= a.mean(); return a / np.linalg.norm(a)
F = np.array([spec(i) for i in range(0, len(x) - W, H)]); best = (-1, 0, 0)
for s in range(int(1.5 * SR / H), int(8 * SR / H)):
    for e in range(int(15 * SR / H), int(21.5 * SR / H)):
        v = np.mean([F[s + k] @ F[e + k] for k in range(-10, 11, 2)])  # half a second either side: same pitch, same way it is going
        if v > best[0]: best = (v, s * H, e * H)
v, s, e = best; X, G = int(0.3 * SR), int(0.06 * SR)
# line the waves themselves up over the join
ref = x[e - G - X:e - G]; sh = max(range(-600, 601), key=lambda d: ref @ x[s + d - G - X:s + d - G]); s += sh
k = np.linspace(0, np.pi / 2, X); y = x[:e + int(0.4 * SR)].copy()
y[e - G - X:e - G] = ref * np.cos(k) ** 2 + x[s - G - X:s - G] * np.sin(k) ** 2
y[e - G:] = x[s - G:s - G + len(y) - (e - G)]
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '80k', 'public/sfx/alarm.mp3'], input=y.astype(np.float32).tobytes(), check=True)
r = lambda a: np.sqrt((a ** 2).mean())
print('match %.3f' % v, 'loop %.4f to %.4f' % (s / SR, e / SR), 'level before the join %.3f, in it %.3f, after %.3f' % (r(y[e - G - 2 * X:e - G - X]), r(y[e - G - X:e - G]), r(y[e - G:e + X])))

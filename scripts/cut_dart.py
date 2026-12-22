"""The lure dart pistol's shot: python -I scripts/cut_dart.py <folder of downloads>   (needs numpy and ffmpeg)

A quiet air gun in a plastic body. Both CC0, from freesound.org, saved as <id>.mp3:
  466310  Air Rifle            -> the puff of air
  535754  nerf gun shooting    -> the plunger knocking home inside a plastic shell
"""
import subprocess, sys
import numpy as np
SR = 44100
def load(i): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{sys.argv[1]}/{i}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
def eq(x, *bands):
    n = len(x) + SR // 4; X = np.fft.rfft(x, n); f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1); g = np.zeros(len(f))
    for a, b, d in bands: g += d / (1 + (a / f) ** 6) / (1 + (f / b) ** 6)
    return np.fft.irfft(X * 10 ** (g / 20), n)[:len(x)]
def shot(x, at, dur, fade):
    w = x[int(at * SR):int((at + 0.15) * SR)]; on = max(0, int(at * SR) + int(np.argmax(abs(w) > abs(w).max() * 0.12)) - 88)
    s = x[on:on + int(dur * SR)].copy(); s[:88] *= np.linspace(0, 1, 88); z = int(fade * SR); s[-z:] *= np.linspace(1, 0, z) ** 2; return s / abs(s).max()
air = eq(shot(load(466310), 0.03, 0.26, 0.16), (4500, 30000, -9), (350, 900, 4))
knock = eq(shot(load(535754), 1.57, 0.09, 0.06), (3000, 30000, -14))
x = air; x[:len(knock)] += knock * 0.45
x *= 0.05 / np.sqrt((x[:int(0.15 * SR)] ** 2).mean())
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', 'public/sfx/dart_fire.mp3'], input=x.astype(np.float32).tobytes(), check=True)
print('%.2f s peak %.2f' % (len(x) / SR, abs(x).max()))

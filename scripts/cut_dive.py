"""A diver on a tank of air: python -I scripts/cut_dive.py <349215.mp3>   (needs numpy and ffmpeg)

Cut from "Laitesukellus, kuplat / Scuba diving, diver underwater with compressed air bottles, breathing with regulator" by
YleArkisto (the Finnish Broadcasting Company), taped under the Baltic Sea in 1982: https://freesound.org/s/349215/, CC BY 4.0
(credited in README.md and in the game's settings). Five breaths in through the regulator, five out of it in bubbles.
"""
import subprocess, sys
import numpy as np
SR = 44100
IN = [(13.40, 14.34), (16.18, 17.42), (19.44, 20.48), (27.84, 28.82), (30.68, 31.70)]
OUT = [(10.90, 13.24), (17.60, 19.38), (20.66, 22.50), (26.12, 27.76), (31.92, 33.72)]
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
X = np.fft.rfft(x); f = np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1); x = np.fft.irfft(X / (1 + (110 / f) ** 6), len(x)) # (the rumble of the tape out)
def take(a, b, name, rms, head, tail):
    y = x[int((a - head) * SR):int((b + tail) * SR)].copy(); h, t = int(head * SR), int((tail + 0.08) * SR)
    y[:h] *= np.linspace(0, 1, h) ** 2; y[-t:] *= np.linspace(1, 0, t) ** 2
    y *= rms / np.sqrt((y ** 2).mean()); y = np.where(abs(y) > 0.6, np.sign(y) * (0.6 + 0.35 * np.tanh((abs(y) - 0.6) / 0.35)), y)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', f'public/sfx/{name}.mp3'], input=y.astype(np.float32).tobytes(), check=True)
    print(name, '%.2f s peak %.2f rms %.3f' % (len(y) / SR, abs(y).max(), np.sqrt((y ** 2).mean())))
for n, (a, b) in enumerate(IN): take(a, b, f'dive_in{n}', 0.11, 0.12, 0.06)
for n, (a, b) in enumerate(OUT): take(a, b, f'dive_out{n}', 0.13, 0.06, 0.06)

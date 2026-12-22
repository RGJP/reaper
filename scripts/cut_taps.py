"""Fingertip on a phone screen, for the downloads: python -I scripts/cut_taps.py <469297.mp3>   (numpy, ffmpeg)

PhoneTaps, CC0, freesound.org/s/469297: six single taps -> public/sfx/tap0..5.mp3, the click taken off the top.
"""
import subprocess, sys
import numpy as np
SR = 44100
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
n = len(x) + SR // 4; f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1); g = -14 / (1 + (2600 / f) ** 4) - 12 / (1 + (f / 90) ** 4)
x = np.fft.irfft(np.fft.rfft(x, n) * 10 ** (g / 20), n)[:len(x)]
w = 220; e = np.array([abs(x[i:i + w]).max() for i in range(0, len(x) - w, w)]); nz = np.percentile(e, 30); on = []
for i in range(3, len(e) - 24):
    if e[i] > max(6 * nz, 0.12 * e.max()) and e[i] >= e[max(0, i - 4):i].max() * 2 and (not on or i - on[-1] > 18): on.append(i)
taps = []
for i in on: # those with nothing else in the 110 ms after them
    s = x[max(0, (i - 1) * w):][:int(0.11 * SR)].copy(); a = int(0.002 * SR); z = int(0.06 * SR)
    s[:a] *= np.linspace(0, 1, a); s[-z:] *= np.linspace(1, 0, z) ** 2; q = np.array([abs(s[k:k + 441]).max() for k in range(0, len(s) - 441, 441)]); taps.append((q[4:].max() / q.max(), s))
taps.sort(key=lambda t: t[0])
for k, (r, s) in enumerate(taps[:6]):
    s = s * 0.055 / np.sqrt((s[:int(0.05 * SR)] ** 2).mean())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', f'public/sfx/tap{k}.mp3'], input=s.astype(np.float32).tobytes(), check=True); print(k, 'peak %.2f' % abs(s).max(), 'after 40 ms %.2f' % r)

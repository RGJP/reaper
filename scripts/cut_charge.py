"""The demolition charge's sounds: python -I scripts/cut_charge.py <folder of downloads>   (numpy, ffmpeg)

All CC0, from freesound.org, saved as <id>.mp3:
  536421  Setting Electronic Timer Multiple Beeps  -> c4_beep, the timer's own piezo
  444392  Keypad no tone                           -> c4_key0..3, rubber keys pressed
  418329  detonator switching                      -> c4_switch, the arming switch thrown
  536231  Velcro Pull 01                           -> c4_pouch, the pouch opened
"""
import subprocess, sys
import numpy as np
SR = 44100
def load(i): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{sys.argv[1]}/{i}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
def high(x, hz): n = len(x) + SR // 4; f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1); return np.fft.irfft(np.fft.rfft(x, n) / (1 + (hz / f) ** 6), n)[:len(x)]
def cut(x, at, dur, fade, peak, name):
    s = x[int(at * SR):int((at + dur) * SR)].copy(); s[:66] *= np.linspace(0, 1, 66); z = int(fade * SR); s[-z:] *= np.linspace(1, 0, z) ** 2; s *= peak / abs(s).max()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', f'public/sfx/{name}.mp3'], input=s.astype(np.float32).tobytes(), check=True); print(name, '%.2f s' % (len(s) / SR))
cut(high(load(536421), 300), 0.02, 0.13, 0.03, 0.5, 'c4_beep')
k = high(load(444392), 260)
for i, at in enumerate((0.16, 0.85, 1.30, 1.60)): cut(k, at, 0.1, 0.04, 0.5, f'c4_key{i}')
d = high(load(418329), 90); cut(d, 3.23, 0.22, 0.12, 0.7, 'c4_switch')
cut(high(load(536231), 150), 0.38, 0.42, 0.12, 0.5, 'c4_pouch')

"""Bolt cutters on a padlock: python -I scripts/cut_lock.py <folder of downloads>   (numpy, ffmpeg)

All CC0, from freesound.org, saved as <id>.mp3:
  540187  Bolt Cutters on Lock and Chain  -> lock_bite0..1, the jaws set on the shackle; lock_drop, the lock let go of
  513944  Bolt Cutter                     -> lock_strain0..1, the handles worked shut
  516591  Large Bolt Cutter               -> lock_snap, the steel giving way
"""
import subprocess, sys
import numpy as np
SR = 44100
def load(i): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{sys.argv[1]}/{i}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
def high(x, hz): n = len(x) + SR // 4; f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1); return np.fft.irfft(np.fft.rfft(x, n) / (1 + (hz / f) ** 6), n)[:len(x)]
def seg(x, at, dur, fade): s = x[int(at * SR):int((at + dur) * SR)].copy(); s[:88] *= np.linspace(0, 1, 88); z = int(fade * SR); s[-z:] *= np.linspace(1, 0, z) ** 2; return s / abs(s).max()
def out(s, peak, name):
    s = np.tanh(s / abs(s).max() * 1.15) / np.tanh(1.15) * peak
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', f'public/sfx/{name}.mp3'], input=s.astype(np.float32).tobytes(), check=True); print(name, '%.2f s rms %.3f' % (len(s) / SR, np.sqrt((s ** 2).mean())))
L = high(load(540187), 140); H = high(load(513944), 90); S = load(516591)
out(seg(L, 104.80, 0.42, 0.14), 0.6, 'lock_bite0'); out(seg(L, 111.84, 0.34, 0.12), 0.5, 'lock_bite1')
out(seg(H, 3.50, 0.40, 0.14), 0.45, 'lock_strain0'); out(seg(H, 4.34, 0.30, 0.12), 0.45, 'lock_strain1')
s = seg(S, 0, min(0.95, len(S) / SR), 0.3); r = seg(L, 109.17, 0.30, 0.12) * 0.45; s[:len(r)] += r; out(s, 0.85, 'lock_snap')
out(seg(L, 108.01, 0.42, 0.16), 0.6, 'lock_drop')

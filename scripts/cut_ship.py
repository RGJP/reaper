"""The Shrike's engine room: python -I scripts/cut_ship.py <folder of downloads> [path of ffmpeg]   (numpy)

CC0, from freesound.org, saved as <id>.mp3:
  74915  ferry engine room2  -> ship_engine, its steadiest nine seconds, the end melted into the start
"""
import subprocess, sys, wave
import numpy as np
ff, SR, LEN, X = sys.argv[2] if len(sys.argv) > 2 else 'ffmpeg', 24000, 9, 1.5
x = np.frombuffer(subprocess.run([ff, '-v', 'error', '-i', f'{sys.argv[1]}/74915.mp3', '-ac', '1', '-ar', str(SR), '-af', 'highpass=f=38,equalizer=f=60:t=q:w=0.8:g=-5,equalizer=f=320:t=q:w=0.7:g=3', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
n, k = int((LEN + X) * SR), int(X * SR); h = SR // 4
lev = np.array([np.sqrt((x[i:i + h] ** 2).mean()) for i in range(0, len(x) - h, h)]); w = n // h
s = min(range(4, len(lev) - w - 4), key=lambda i: lev[i:i + w].std() / lev[i:i + w].mean()) * h
y = x[s:s + n].copy(); t = np.linspace(0, np.pi / 2, k); out = y[:LEN * SR].copy(); out[:k] = y[:k] * np.sin(t) + y[LEN * SR:LEN * SR + k] * np.cos(t)
out *= 0.2 / np.sqrt((out ** 2).mean()); out = np.tanh(out * 1.05) / 1.05
with wave.open('public/sfx/ship_engine.wav', 'wb') as f: f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((np.clip(out, -1, 1) * 32767).astype('<i2').tobytes())
r = lambda a: np.sqrt((a ** 2).mean()); print('from %.1f s' % (s / SR), 'peak %.2f' % abs(out).max(), 'level by second', [round(r(out[i * SR:(i + 1) * SR]), 3) for i in range(LEN)], 'step at the join %.4f, usual %.4f' % (abs(out[0] - out[-1]), abs(np.diff(out)).mean()))

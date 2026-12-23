"""A spent case landing: python -I scripts/cut_casing.py <folder of downloads>   (needs numpy and ffmpeg)

CC0, from freesound.org, saved as <id>.mp3:
  210102  Brass bullet shell casing drop onto concrete, multiple takes
"""
import subprocess, sys
import numpy as np
SR = 44100
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{sys.argv[1]}/210102.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
for k, (a, b) in enumerate([(0.05, 1.12), (2.32, 2.98), (9.92, 10.8)]):
    s = x[int(a * SR):int(b * SR)].copy(); F = np.fft.rfft(s); f = np.fft.rfftfreq(len(s), 1 / SR); s = np.fft.irfft(F / (1 + (500 / np.maximum(f, 1)) ** 6), len(s)) # (the room's rumble out)
    s[:66] *= np.linspace(0, 1, 66); z = int(0.12 * SR); s[-z:] *= np.linspace(1, 0, z) ** 2; s *= 0.8 / abs(s).max()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '128k', f'public/sfx/casing{k}.mp3'], input=s.astype(np.float32).tobytes(), check=True)
    print(k, '%.2f s' % (len(s) / SR))

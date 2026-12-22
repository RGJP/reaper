"""Men hit: python -I scripts/cut_pain.py <folder of downloads>   (needs numpy and ffmpeg)

Three voices for the enemy and one for the player, eight takes each, all CC0 from freesound.org, saved as <id>.mp3:
  547198-547209  Voice_AdultMale_PainGrunts (MrFossy)   -> pain_a
  643670         Grunts_Various Male (SnowFightStudios) -> pain_b (fourteen takes in one recording)
  413175-413186  male_hurt (micahlg)                    -> pain_c
  803168         Soft Male Vocal, Short Pained/Exhertion Groans -> pain_me (the player; ten takes in one recording)
"""
import subprocess, sys
import numpy as np
SR = 44100
A = [547198, 547200, 547201, 547202, 547203, 547204, 547205, 547208]
B = [0.11, 2.14, 3.21, 5.45, 9.13, 10.49, 14.08, 15.29]
ME = [(0.15, 0.42), (1.66, 1.88), (3.02, 3.24), (4.26, 4.50), (5.60, 6.08), (7.36, 7.60), (8.74, 8.94), (10.12, 10.46)]
C = [413175, 413176, 413178, 413180, 413181, 413182, 413183, 413185]
def load(i): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{sys.argv[1]}/{i}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
def take(x, name):
    # from its first sound to its last, the low rumble out, evened up in loudness, peaks rounded off
    X = np.fft.rfft(x); f = np.maximum(np.fft.rfftfreq(len(x), 1 / SR), 1); x = np.fft.irfft(X / (1 + (85 / f) ** 6), len(x))
    e = np.sqrt(np.convolve(x ** 2, np.ones(441) / 441, 'same')); on = np.flatnonzero(e > e.max() * 0.035); a = max(0, on[0] - 200)
    x = x[a:on[-1] + 1800].copy(); x[:100] *= np.linspace(0, 1, 100); z = min(3000, len(x) // 3); x[-z:] *= np.linspace(1, 0, z) ** 2
    x *= 0.2 / np.sqrt((x[x ** 2 > (abs(x).max() * 0.05) ** 2] ** 2).mean()); x = np.where(abs(x) > 0.6, np.sign(x) * (0.6 + 0.35 * np.tanh((abs(x) - 0.6) / 0.35)), x)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '96k', f'public/sfx/{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
    print(name, '%.2f s peak %.2f rms %.3f' % (len(x) / SR, abs(x).max(), np.sqrt((x ** 2).mean())))
for n, i in enumerate(A): take(load(i), f'pain_a{n}')
b = load(643670)
for n, t in enumerate(B): take(b[int((t - 0.06) * SR):int((t + 0.62) * SR)], f'pain_b{n}')
for n, i in enumerate(C): take(load(i), f'pain_c{n}')
m = load(803168)
for n, (a, b) in enumerate(ME): take(m[int((a - 0.06) * SR):int((b + 0.16) * SR)], f'pain_me{n}')

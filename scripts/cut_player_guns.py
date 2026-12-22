"""Cuts the player's suppressed guns out of real recordings into public/sfx.

  python -I scripts/cut_player_guns.py <folder of downloads> <Prepared SFX Library>

Needs numpy and ffmpeg. All of them CC0; from freesound.org, saved as <id>.mp3:
  732250  Heckler & Koch MP7, suppressed, semi and full auto (areniporgen)   -> smg, the MP7
  828790  SIG Sauer P226 9 mm, suppressed (areniporgen)                      -> pistol, the M9
  184360  Army snipers training, rifle with suppressor (qubodup)             -> sniper, the MK14
  182815  silenced sniper rifle, US Government film (qubodup)                -> ar, the MK18, with the body of a real
          AR-15 under it (Free Firearm Sound Library, D_24P.wav) and its bolt going home
"""
import subprocess, sys
import numpy as np
SR = 44100
src, lib = sys.argv[1], sys.argv[2]

def load(p):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).astype(float)
def eq(x, *bands):  # (from Hz, to Hz, dB), soft-edged
    n = len(x) + SR // 4; X = np.fft.rfft(x, n); f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 1); g = np.zeros(len(f))
    for a, b, d in bands: g += d / (1 + (a / f) ** 6) / (1 + (f / b) ** 6)
    return np.fft.irfft(X * 10 ** (g / 20), n)[:len(x)]
def shot(x, at, dur, fade, pre=0.0015):
    """The shot nearest after `at` seconds, from its very start, its tail faded away over the last `fade` seconds."""
    w = x[int(at * SR):int((at + 0.12) * SR)]; on = int(at * SR) + int(np.argmax(abs(w) > abs(w).max() * 0.12)) - int(pre * SR)
    s = np.concatenate([np.zeros(max(0, -on)), x[max(0, on):]])[:int(dur * SR)].copy()
    a, z = int(pre * SR), int(fade * SR); s[:a] *= np.linspace(0, 1, a); s[-z:] *= np.linspace(1, 0, z) ** 2
    return s
def loud(x):  # how loud it is to the ear, near enough: the first 150 ms without the deep end
    y = eq(x, (0.1, 250, -14)); return np.sqrt((y[:int(0.15 * SR)] ** 2).mean())
def save(name, x, level):
    x = x * level / loud(x); top = 0.97
    if abs(x).max() > top: k = 0.7; x = np.where(abs(x) > k, np.sign(x) * (k + (top - k) * np.tanh((abs(x) - k) / (top - k))), x)  # round the very peak off
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '160k', f'public/sfx/{name}.mp3'], input=x.astype(np.float32).tobytes(), check=True)
    print(name, '%.2f s' % (len(x) / SR), 'peak %.2f' % abs(x).max(), 'loud %.3f' % loud(x))

LEVEL = {'ar': 0.15, 'smg': 0.125, 'pistol': 0.115, 'sniper': 0.185}
R = {i: load(f'{src}/{i}.mp3') for i in ('732250', '828790', '184360', '182815')}
# the MP7: its one clean single shot, and the same again with the first 60 ms of another round, so a burst is one gun and
# not two (the last round of the recording's own burst is much thinner: next to the single shot it sounds like another gun)
one = shot(R['732250'], 0.0, 0.34, 0.2); two = shot(R['732250'], 0.835, 0.34, 0.2); h = int(0.06 * SR); two *= loud(one[:h]) / loud(two[:h])
mix = np.clip((np.arange(len(one)) / SR - 0.06) / 0.02, 0, 1); two = two * (1 - mix) + one * mix
for n, x in enumerate((one, two)): save(f'smg{n}', eq(x, (120, 420, 3), (0.1, 60, -20)), LEVEL['smg'])
for n, at in enumerate((0.0, 0.74, 1.44)):  # (the phone's rumble taken out from under it)
    save(f'pistol{n}', eq(shot(R['828790'], at, 0.45, 0.25), (0.1, 75, -26), (75, 140, -4)), LEVEL['pistol'])
for n, at in enumerate((0.98, 1.98, 2.98, 3.98)):
    save(f'sniper{n}', eq(shot(R['184360'], at, 0.6, 0.3), (0.1, 45, -20), (70, 220, 4), (500, 1100, -3)), LEVEL['sniper'])
ar15 = load(f'{lib}/AR-15/D_24P.wav'); bolt = load('public/sfx/chfwd.mp3'); bolt = bolt / abs(bolt).max()
for n, (at, body) in enumerate(((0.98, 3.88), (2.98, 0.52), (7.97, 3.88))):
    a = shot(R['182815'], at, 0.09 if n == 2 else 0.42, 0.03 if n == 2 else 0.25); a = np.pad(a / abs(a).max(), (0, int(0.42 * SR) - len(a)))
    b = eq(shot(ar15, body, 0.42, 0.3), (900, 30000, -30), (0.1, 60, -12)); b *= np.exp(-np.arange(len(b)) / SR / 0.06); b *= 0.55 / abs(b).max()
    x = a + b; k = int((0.052 + n * 0.003) * SR); m = min(len(bolt), len(x) - k); x[k:k + m] += bolt[:m] * 0.13
    x[-SR // 20:] *= np.linspace(1, 0, SR // 20); save(f'ar{n}', x, LEVEL['ar'])

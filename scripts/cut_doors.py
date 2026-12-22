"""A jeep's door: python -I scripts/cut_doors.py <828775.mp3>   (numpy, ffmpeg)

Jeep Door Open-Close, CC0, freesound.org/s/828775 -> public/sfx/door_open.mp3, door_shut.mp3
"""
import subprocess, sys
import numpy as np
SR = 44100
x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', sys.argv[1], '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
for name, at, dur, level in (('door_open', 0.78, 0.8, 0.10), ('door_shut', 5.13, 0.6, 0.15)):
    s = x[int(at * SR):int((at + dur) * SR)].copy(); s[:220] *= np.linspace(0, 1, 220); z = int(0.25 * SR); s[-z:] *= np.linspace(1, 0, z) ** 2
    s *= level / np.sqrt((s[:int(0.3 * SR)] ** 2).mean()); s = np.tanh(s / 0.95) * 0.95
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '112k', f'public/sfx/{name}.mp3'], input=s.astype(np.float32).tobytes(), check=True)
    print(name, 'peak %.2f' % abs(s).max())

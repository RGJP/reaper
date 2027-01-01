"""The wolf's voice: python -I scripts/cut_wolf.py <folder of downloads> [path of ffmpeg]

CC0, from freesound.org, saved as <id>.mp3:
  500646  Cooper Creek solitary wolf howl very clear  -> wolf_howl0-1, a wild wolf alone at night
  735365  Small Dog Cry                               -> wolf_yelp0, brought down to a big animal's voice
He growls with the dog's own growls (cut_dog.py), lower.
"""
import subprocess, sys
ff = sys.argv[2] if len(sys.argv) > 2 else 'ffmpeg'
CUTS = [('wolf_howl0', 500646, 1.7, 9.4, 'highpass=f=180,lowpass=f=3200,afade=t=in:d=0.15,afade=t=out:st=8.2:d=1.2,volume=11dB'), ('wolf_howl1', 500646, 29.2, 8.7, 'highpass=f=180,lowpass=f=3200,afade=t=in:d=0.15,afade=t=out:st=7.5:d=1.2,volume=11dB'),
        ('wolf_yelp0', 735365, 0.255, 0.27, 'asetrate=31000,aresample=44100,highpass=f=150,afade=t=in:d=0.004,afade=t=out:st=0.24:d=0.13,volume=3dB')]
for n, i, t, d, f in CUTS:
    subprocess.run([ff, '-v', 'error', '-y', '-ss', str(t), '-t', str(d), '-i', f'{sys.argv[1]}/{i}.mp3', '-ac', '1', '-ar', '44100', '-af', f, '-c:a', 'libmp3lame', '-b:a', '80k', f'public/sfx/{n}.mp3'], check=True)

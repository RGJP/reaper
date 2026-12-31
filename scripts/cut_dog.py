"""The dog's voice, all of it from real dogs: python -I scripts/cut_dog.py <folder of downloads> [path of ffmpeg]

CC0, from freesound.org, saved as <id>.mp3:
  827541  Barking and Yelping                   -> dog_bark0-5, single barks of a Malinois
  823544  Malinois Dog Barking Growling in Play -> dog_growl0-2
"""
import subprocess, sys
ff = sys.argv[2] if len(sys.argv) > 2 else 'ffmpeg'
# (the lowpass takes out the ring of the tags on their collars, at 5.5 to 6 kHz: this dog wears none and moves without a sound)
CUTS = [('dog_bark%d' % i, 827541, t, 0.34, 'afade=t=in:d=0.004,afade=t=out:st=0.17:d=0.13,volume=2dB') for i, t in enumerate((0.99, 1.68, 3.10, 7.59, 9.78, 14.55))]
CUTS += [('dog_growl%d' % i, 823544, t, d, f'afade=t=in:d=0.03,afade=t=out:st={d - 0.12:.2f}:d=0.12,volume=-3dB') for i, (t, d) in enumerate(((4.93, 0.86), (8.35, 0.76), (9.70, 0.80)))]
for n, i, t, d, f in CUTS:
    subprocess.run([ff, '-v', 'error', '-y', '-ss', str(t), '-t', str(d), '-i', f'{sys.argv[1]}/{i}.mp3', '-ac', '1', '-ar', '44100', '-af', 'highpass=f=90,' + ('lowpass=f=3400,' * 3 if 'bark' in n else 'lowpass=f=2600,' * 3) + f, '-c:a', 'libmp3lame', '-b:a', '112k', f'public/sfx/{n}.mp3'], check=True)

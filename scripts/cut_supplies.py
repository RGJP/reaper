"""Drinking and eating: python -I scripts/cut_supplies.py <folder of downloads> [path of ffmpeg]

All CC0, from freesound.org, saved as <id>.mp3:
  56270   Water_Drink                      -> gulp0-2
  508178  Water Pouring Out of Bucket      -> pour
  717072  Canned Cat Food Small Can Open   -> tin0 (the ring pulled), tin1 (the lid torn back)
  235573  spoon clanking in ceramic bowl   -> spoon0-1 (dulled: against a tin)
"""
import subprocess, sys
ff = sys.argv[2] if len(sys.argv) > 2 else 'ffmpeg'
CUTS = [('gulp0', 56270, 0.96, 0.36, 'volume=-4dB'), ('gulp1', 56270, 1.75, 0.5, 'volume=-4dB'), ('gulp2', 56270, 3.36, 0.42, 'volume=-6dB'), ('pour', 508178, 2.65, 1.45, 'lowpass=f=7000'),
        ('tin0', 717072, 4.05, 0.5, 'volume=-7dB'), ('tin1', 717072, 5.55, 0.7, 'volume=-3dB'), ('spoon0', 235573, 3.98, 0.24, 'lowpass=f=2600,volume=3dB'), ('spoon1', 235573, 8.05, 0.42, 'lowpass=f=2600,volume=-1dB')]
for n, i, t, d, f in CUTS:
    subprocess.run([ff, '-v', 'error', '-y', '-ss', str(t), '-t', str(d), '-i', f'{sys.argv[1]}/{i}.mp3', '-ac', '1', '-ar', '44100', '-af', f'highpass=f=80,{f},afade=t=in:d=0.02,afade=t=out:st={d * 0.7:.2f}:d={d * 0.3:.2f}', '-c:a', 'libmp3lame', '-b:a', '128k', f'public/sfx/{n}.mp3'], check=True)

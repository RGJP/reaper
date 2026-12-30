"""A field dressing wound on: python -I scripts/cut_wrap.py <folder of downloads> [path of ffmpeg]

CC0, from freesound.org, saved as <id>.mp3:
  718668  Wrapping cloth  -> wrap0..2, one pass of it round a limb each; wrap_pull, the last hard tug
"""
import subprocess, sys
ff = sys.argv[2] if len(sys.argv) > 2 else 'ffmpeg'
for name, at, dur, gain in [('wrap0', 0.12, 0.66, 11), ('wrap1', 0.78, 0.72, 13), ('wrap2', 1.62, 0.76, 11), ('wrap_pull', 2.52, 0.56, 7)]:
    subprocess.run([ff, '-v', 'error', '-y', '-ss', str(at), '-t', str(dur), '-i', f'{sys.argv[1]}/718668.mp3', '-ac', '1', '-ar', '44100', '-af', f'highpass=f=120,afade=t=in:d=0.03,afade=t=out:st={dur - 0.14:.2f}:d=0.14,volume={gain}dB,alimiter=limit=0.9', '-c:a', 'libmp3lame', '-b:a', '128k', f'public/sfx/{name}.mp3'], check=True)

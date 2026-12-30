"""A zip tie pulled tight: python -I scripts/cut_zip.py <folder of downloads> [path of ffmpeg]

CC0, from freesound.org, saved as <id>.mp3:
  730952  Zip Tie  -> zip, the third pull of it: drawn in fast, slowing to the last few teeth
"""
import subprocess, sys
ff = sys.argv[2] if len(sys.argv) > 2 else 'ffmpeg'
subprocess.run([ff, '-v', 'error', '-y', '-ss', '5.47', '-t', '1.2', '-i', f'{sys.argv[1]}/730952.mp3', '-ac', '1', '-ar', '44100', '-af', 'highpass=f=150,afade=t=in:d=0.004,afade=t=out:st=0.98:d=0.22,volume=-2dB', '-c:a', 'libmp3lame', '-b:a', '128k', 'public/sfx/zip.mp3'], check=True)

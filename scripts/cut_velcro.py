"""Velcro torn open: python -I scripts/cut_velcro.py <folder of downloads> [path of ffmpeg]

CC0, from freesound.org, saved as <id>.mp3:
  536231  Velcro Pull 01  -> velcro, the flap of the plate carrier pulled open
"""
import subprocess, sys
ff = sys.argv[2] if len(sys.argv) > 2 else 'ffmpeg'
subprocess.run([ff, '-v', 'error', '-y', '-ss', '0.04', '-t', '0.72', '-i', f'{sys.argv[1]}/536231.mp3', '-ac', '1', '-ar', '44100', '-af', 'highpass=f=180,afade=t=in:d=0.004,afade=t=out:st=0.5:d=0.22,volume=-3dB', '-c:a', 'libmp3lame', '-b:a', '128k', 'public/sfx/velcro.mp3'], check=True)
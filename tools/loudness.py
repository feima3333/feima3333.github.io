"""Measures how loud each record is, five times a second, for the waves that leave the gramophone (gramophone-sound.js).

    python3 tools/loudness.py

Reads assets/audio/*.mp3 and writes assets/audio/loudness.json: base64 of one byte each, 0 at the quiet tenth of a record
and 200 where it is loudest. Needs ffmpeg, numpy and scipy.
"""

import base64
import json
import pathlib
import subprocess

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import butter, sosfiltfilt

RATE = 11025
AUDIO = pathlib.Path(__file__).resolve().parent.parent / "assets" / "audio"
VOICE = butter(3, [150, 3500], "band", fs=RATE, output="sos")  # Without the rumble and most of the hiss.

out = {}
for file in sorted(AUDIO.glob("*.mp3")):
    if file.stem == "war-horn":
        continue
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", file, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    sound = sosfiltfilt(VOICE, np.frombuffer(raw, "<f4").astype(float))
    step = RATE // 50
    level = np.sqrt((sound[: len(sound) // step * step].reshape(-1, step) ** 2).mean(1))
    level = gaussian_filter1d(level, 8)
    quiet, loud = np.quantile(level, [0.1, 0.97])
    level = np.clip((level - quiet) / (loud - quiet), 0, 1.2)[::10]
    out[file.stem] = base64.b64encode(np.round(level * 200).astype("u1").tobytes()).decode()

lines = ",\n".join(f'  "{name}": "{text}"' for name, text in out.items())
(AUDIO / "loudness.json").write_text("{\n" + lines + "\n}\n")

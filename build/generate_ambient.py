import math
import os
import struct
import wave

sample_rate = 44100
duration = 60
path = os.path.join('public', 'audio', 'ambient-drone.wav')


def sawtooth(frequency, time):
    phase = (frequency * time) % 1.0
    return 2.0 * phase - 1.0


def triangle(frequency, time):
    phase = (frequency * time) % 1.0
    return 2.0 * abs(2.0 * phase - 1.0) - 1.0


with wave.open(path, 'wb') as output:
    output.setnchannels(2)
    output.setsampwidth(2)
    output.setframerate(sample_rate)

    frames = bytearray()
    for index in range(sample_rate * duration):
        time = index / sample_rate
        saw = sawtooth(43, time) * 0.018
        triangle_wave = triangle(86, time) * 0.018
        left = max(-1.0, min(1.0, (saw + triangle_wave) * 0.9))
        right = left
        frames.extend(struct.pack('<hh', int(left * 32767), int(right * 32767)))

    output.writeframes(frames)

print(os.path.abspath(path))

"""The music for the very first opening. Written for Unite and made here from plain waves: no samples, nobody else's work.

    python3 scripts/music/compose.py <folder>      writes opening.wav
    ffmpeg -i opening.wav -c:a aac -b:a 96k -movflags +faststart public/sound/opening.m4a      for iPhone; Android has opening.ogg, in Opus

Nothing in it strikes. It should feel like space opening, so every big moment is a slow, wide swell.
It follows the picture second by second (FULL in src/ui/opening-scene.ts):
  0.0 the stars burst out    2.1 they are drawn back    4.5 the ring turns    6.05 it becomes the Unite sign
  8.0 the sign opens         9.3 it lands round the Moon    then a quiet hum for the welcome pages, which loops
It all sits low, but nothing important lies under 90 Hz alone: a phone's speaker can't play that.
"""
import sys
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48_000
GATHER, TURN, SIGN, OPEN, LAND = 2.1, 4.5, 6.05, 8.0, 9.3
# The app repeats the bed, four chords of eight seconds, from LOOP to LOOP + BED.
LOOP, BED = 18.0, 32.0
N = int((LOOP + BED + 0.5) * SR)
rng = np.random.default_rng(11)

hz = lambda note: 440 * 2 ** ((note - 69) / 12)
clock = lambda seconds: np.arange(int(seconds * SR)) / SR
low = lambda x, f, order=2: sosfilt(butter(order, f, fs=SR, output='sos'), x)
high = lambda x, f, order=2: sosfilt(butter(order, f, 'high', fs=SR, output='sos'), x)
band = lambda x, a, b, order=1: sosfilt(butter(order, [a, b], 'band', fs=SR, output='sos'), x)


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * x * (x * (x * 6 - 15) + 10)


def opening_filter(x, cut):
    """A low-pass whose edge moves: blends of fixed ones, an octave apart."""
    edges = np.array([120, 240, 480, 960, 1920, 3840])
    at = np.clip(np.log2(np.maximum(cut, 121) / 120), 0, len(edges) - 1.001)
    out = np.zeros_like(x)
    for i, edge in enumerate(edges):
        share = np.clip(1 - np.abs(at - i), 0, 1)
        if share.max() > 0:
            out += low(x, edge) * share
    return out


class Score:
    def __init__(self):
        self.dry, self.wet = np.zeros((2, N)), np.zeros((2, N))

    def put(self, at, sound, level=1.0, hall=0.4):
        pair = sound if sound.ndim == 2 else np.stack([sound, sound]) * 0.71
        i = int(at * SR)
        room = min(N - i, pair.shape[1])
        self.dry[:, i:i + room] += pair[:, :room] * level * (1 - hall * 0.6)
        self.wet[:, i:i + room] += pair[:, :room] * level * hall

    def finish(self, decay=4.2, size=5.5):
        t = clock(size)
        tail = rng.standard_normal((2, len(t))) * np.exp(-t * 6.9 / decay) * smooth(t / 0.04)
        mix = np.exp(-t * 2.6)
        tail = high(low(tail, 2600) * mix + low(tail, 700) * (1 - mix), 110)
        tail /= np.sqrt((tail ** 2).sum(1, keepdims=True))
        out = high(self.dry + np.stack([fftconvolve(self.wet[c], tail[c])[:N] for c in (0, 1)]), 30)
        # The end of the loop melts into its start.
        a, b, fade = int(LOOP * SR), int((LOOP + BED) * SR), int(4 * SR)
        k = smooth(np.arange(fade) / fade) * np.pi / 2
        out[:, b - fade:b] = out[:, b - fade:b] * np.cos(k) + out[:, a - fade:a] * np.sin(k)
        out[:, b:] = out[:, a:a + N - b]
        out *= 0.9 / np.abs(out).max()
        out = np.tanh(out * 1.6) / 1.6
        out[:, :480] *= np.linspace(0, 1, 480)
        return out * 0.75 / np.abs(out).max()


def saws(note, seconds, players=5, spread=0.06, top=26, glide=0.0, wobble=0.0015):
    """Several players on one note, slightly apart, on both sides. `glide` slides the note up, in semitones."""
    t = clock(seconds)
    slide = 2 ** (glide * smooth(t / seconds) / 12) if glide else 1
    sides = np.zeros((2, len(t)))
    for side in (0, 1):
        for _ in range(players):
            f = hz(note + rng.normal(0, spread)) * slide * (1 + wobble * np.sin(2 * np.pi * (3.6 + 1.2 * rng.random()) * t + rng.random() * 6.28))
            phase = 2 * np.pi * np.cumsum(np.broadcast_to(f, t.shape)) / SR + rng.random() * 6.28
            sides[side] += sum(np.sin(phase * k) / k for k in range(1, int(min(top, 6000 // hz(note))) + 1)) / players
    return sides


def shape(seconds, rise, fall):
    t = clock(seconds)
    return smooth(t / rise) * smooth((seconds - t) / fall)


def hum(notes, seconds, rise, fall, people=5):
    """People humming with closed lips: warm low down, a little nose, and almost nothing above."""
    out = np.zeros((2, len(clock(seconds))))
    for note in notes:
        raw = saws(note, seconds, people, 0.09, 18, wobble=0.0035)
        # Each breath is a little uneven.
        t = clock(seconds)
        raw *= 1 + 0.1 * np.sin(2 * np.pi * (0.21 + 0.1 * rng.random()) * t + rng.random() * 6.28)
        out += (low(raw, 330) * 1.0 + band(raw, 220, 320) * 0.7 + band(raw, 850, 1200) * 0.3 + band(raw, 2000, 2700) * 0.2) / len(notes)
    breath = band(rng.standard_normal(out.shape), 300, 900) * 0.012
    return (out + breath) * shape(seconds, rise, fall) * 1.5


def bass(note, seconds, rise=0.02, fall=1.5, drive=2.2, keep=0.0):
    """Deep and round, pushed until its upper notes speak on a small speaker. Falls away unless `keep` holds it."""
    t = clock(seconds)
    f = hz(note)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t + 0.4) + 0.12 * np.sin(6 * np.pi * f * t)
    level = keep + (1 - keep) * np.exp(-t * 0.75)
    return low(np.tanh(x * drive * (0.35 + 0.65 * level)), 700) * level * shape(seconds, rise, fall)


def bloom(root, seconds, rise, top=1500.0, fade=0.4):
    """Space opening: one deep note whose overtones wake one after another, each moving further out to its own side."""
    t = clock(seconds)
    f0 = hz(root)
    out = np.zeros((2, len(t)))
    count = int(top // f0)
    for k in range(1, count + 1):
        reach = (k - 1) / count
        wakes = smooth((t - rise * 0.55 * reach) / (rise * (0.45 + 0.3 * reach)))
        leaves = np.exp(-np.maximum(t - rise, 0) * (fade * 0.5 + 1.1 * reach))
        drift = 0.75 + 0.25 * np.sin(2 * np.pi * (0.13 + 0.25 * rng.random()) * t + rng.random() * 6.28)
        side = (1 if k % 2 else -1) * min(1, 0.25 + reach) * smooth(t / (rise * 1.4)) * (k > 2)
        # Two of each, a hair apart, so that it breathes.
        for apart in (-1, 1):
            tone = np.sin(2 * np.pi * f0 * k * (1 + apart * 0.0011) * t + rng.random() * 6.28) * wakes * leaves * drift / k ** 0.95
            out[0] += tone * np.sqrt((1 - side) / 2)
            out[1] += tone * np.sqrt((1 + side) / 2)
    return out * smooth((seconds - t) / (seconds * 0.35))


def wind(seconds, rise, fall, low_edge=140, high_edge=520):
    """Far-off air, slowly moving from side to side."""
    t = clock(seconds)
    air = band(rng.standard_normal((2, len(t))), low_edge, high_edge)
    air[0] *= 1 + 0.5 * np.sin(2 * np.pi * 0.17 * t)
    air[1] *= 1 - 0.5 * np.sin(2 * np.pi * 0.17 * t)
    return air * shape(seconds, rise, fall)


def opening():
    s = Score()
    # The stars open, and so does the sound: one deep note that grows outwards with them.
    s.put(0, bloom(26, 6.0, 1.7, fade=0.7), 0.58, 0.6)
    s.put(0, bloom(38, 5.6, 1.5, 1300, 0.7), 0.4, 0.6)
    s.put(0, bass(38, 5.5, 0.9, 2.6, 2.0, 0.35), 0.3, 0.35)
    s.put(0, wind(6.5, 1.3, 3.5), 0.3, 0.5)
    s.put(0.1, hum([38, 45], GATHER + 2.6, 1.2, 1.8), 0.72, 0.5)
    # Drawn back together: the hum climbs, and the bass beats quicker and quicker as they swirl in.
    s.put(1.3, hum([38, 45, 50], GATHER + 2.0, 1.6, 1.4), 0.85, 0.45)
    hush = 0.24
    rise = SIGN - hush - GATHER
    t = clock(rise)
    k = t / rise
    swell = opening_filter(sum(saws(n, rise, 5, 0.08, 30, 0) for n in (33, 45, 52, 57)) / 4, 140 + 2500 * k ** 2.2)
    beat = 2 * np.pi * np.cumsum(1.5 + 5.2 * k ** 1.6) / SR
    s.put(GATHER, swell * k ** 1.6 * (0.62 + 0.38 * np.cos(beat)) * smooth((rise - t) / 0.3), 5.0, 0.22)
    when = 0.0
    while when < rise - 0.12:
        at = when / rise
        s.put(GATHER + when, bass(33 if at > 0.55 else 38, 0.9, 0.07, 0.6, 2.0), 0.1 + 0.2 * at, 0.3)
        when += 0.62 - 0.44 * at
    s.put(GATHER, wind(rise, rise * 0.9, 0.3, 200, 1100), 0.32, 0.3)
    s.put(TURN - 0.4, hum([45, 52, 57, 61], SIGN - hush - TURN + 0.4, 1.1, 0.3), 1.25, 0.25)
    # A held breath. Then the ring becomes the Unite sign, and one wide chord opens under it, deep first and then upwards.
    s.put(SIGN - 0.12, bloom(26, 6.5, 0.95, 1700, 0.5), 0.85, 0.5)
    s.put(SIGN - 0.08, bass(38, 5.0, 0.3, 2.4, 2.4, 0.2), 0.62, 0.3)
    t = clock(5.6)
    chord = sum(saws(n, 5.6, 6, 0.08, 34) for n in (38, 45, 50, 52, 57, 62, 66)) / 6
    s.put(SIGN - 0.1, opening_filter(chord, 220 + 2300 * smooth(t / 0.8) * np.exp(-np.maximum(t - 0.7, 0) * 0.9)) * np.exp(-t * 0.36) * smooth(t / 0.5) * smooth((5.6 - t) / 3.2), 1.5, 0.5)
    s.put(SIGN - 0.1, hum([50, 57, 62, 66], 5.6, 0.55, 3.1, 6), 1.2, 0.5)
    # It opens and lands round the Moon. The bass steps down, and home again.
    s.put(OPEN, bass(34, 2.6, 0.12, 1.1, 2.2, 0.3), 0.26, 0.3)
    s.put(OPEN - 0.2, hum([46, 53, 57], 3.6, 0.9, 1.9), 0.42, 0.5)
    s.put(LAND, bass(38, 5.5, 0.03, 2.5, 2.4, 0.15), 0.38, 0.35)
    # And the quiet part, for as long as the welcome pages are open.
    chords = [([38, 45, 50, 54], 38), ([43, 47, 50, 57], 31), ([40, 47, 52, 55], 40), ([45, 50, 52, 57], 33)]
    for i in range(-1, 5):
        notes, root = chords[i % 4]
        at = LOOP + (i - 1) * 8
        if at < LAND - 0.5:
            continue
        s.put(at - 1.8, hum(notes, 11.6, 3.4, 3.8), 0.27, 0.5)
        for beat, level in ((0, 0.13), (4, 0.08)):
            s.put(at + beat, bass(root, 4.6, 0.25, 2.2, 2.0, 0.2), level, 0.35)
    return s.finish()


if __name__ == '__main__':
    from scipy.io import wavfile
    wavfile.write(f'{sys.argv[1]}/opening.wav', SR, (opening().T * 32767).astype('int16'))

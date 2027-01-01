"""Makes the planets' pictures from NASA's own, in their natural colours. Run by hand, only when they change:

    python3 scripts/planets/draw.py <folder with the originals> <the old planets.webp>

Originals, from images.nasa.gov: PIA07782 (Jupiter, Cassini's map), PIA23791 (Venus, Mariner 10), PIA15160 (Mercury,
MESSENGER), PIA01492 (Neptune, Voyager 2). Mars, Saturn and Uranus are carried over from the old file.
"""
import sys
import numpy as np
from PIL import Image

folder, old = sys.argv[1:3]
CELL = 512
AXIS = (np.arange(CELL) + 0.5) / CELL * 2 - 1
X, Y = np.meshgrid(AXIS / 0.97, -AXIS / 0.97)
FAR = np.hypot(X, Y)
EDGE = np.clip((1 - FAR) * CELL / 2 + 0.5, 0, 1)


def load(name, box=None):
    picture = Image.open(f'{folder}/{name}.jpg').convert('RGB')
    return picture.crop(box) if box else picture


def disc(colour):
    """A round picture with a clean edge. The colour runs on a little past it, so nothing dark bleeds in."""
    return Image.fromarray(np.dstack([np.clip(colour, 0, 255), EDGE * 255]).astype('uint8'), 'RGBA')


def sample(picture, u, v):
    """Bilinear, with u and v in pixels."""
    a = np.asarray(picture, 'float32')
    h, w = a.shape[:2]
    u, v = u % w, np.clip(v, 0, h - 1.001)
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    f, g = (u - i)[..., None], (v - j)[..., None]
    at = lambda di, dj: a[np.minimum(j + dj, h - 1), (i + di) % w]
    return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g


def lay_out(name):
    """A photo of a whole disc, squared up to the cell. Past the limb it repeats the nearest colour."""
    picture = load(name, (0, 0, 1100, 1096) if name == 'PIA23791' else None)
    # Venus has a thin night side, which is left out. The app adds its own.
    lit = np.asarray(picture.convert('L')) > (90 if name == 'PIA23791' else 24)
    rows, cols = np.where(lit.mean(1) > 0.03)[0], np.where(lit.mean(0) > 0.03)[0]
    top, bottom, left, right = rows[0], rows[-1], cols[0], cols[-1]
    radius = (bottom - top) / 2
    wide = (right - left) / 2 if name == 'PIA23791' else radius
    small = picture.resize([max(1, round(s * CELL / 2 / radius)) for s in picture.size], Image.LANCZOS)
    k = small.width / picture.width
    pull = np.minimum(1, 0.975 / np.maximum(FAR, 1e-6))
    return sample(small, (left + wide + X * pull * wide) * k, (top + radius - Y * pull * radius) * k)


def level(colour, amount):
    """Takes out the photo's own shading, because the app lights each planet itself."""
    grey = colour.mean(2)
    side = np.array([np.median(grey[(FAR < 0.95) & (abs(X - x) < 0.06)]) for x in AXIS / 1.05])
    fit = np.polyval(np.polyfit(AXIS, side, 3), AXIS)
    return colour * (1 + amount * (np.median(side) / np.maximum(fit, 40) - 1))[None, :, None]


planets = {}
# Jupiter: Cassini's map wrapped round a ball, with the Great Red Spot in the south, where it is.
chart = load('PIA07782').resize((1800, 900), Image.LANCZOS)
SPOT = 582 / 1600 * 1800
north = np.arcsin(np.clip(Y / np.maximum(1, FAR), -1, 1))
east = np.arcsin(np.clip(X / np.maximum(1, FAR) / np.maximum(np.cos(north), 1e-3), -1, 1))
WARM = np.array([1.04, 1.0, 0.92])
planets['jupiter'] = sample(chart, SPOT + 130 + east / np.pi * 900, 450 - north / np.pi * 900) * WARM
# One half as a flat map. Nothing uses it since maps.py made the whole one, but it keeps its cell.
flat = np.meshgrid(np.arange(CELL) + 0.5, np.arange(CELL) + 0.5)
JUPITER_MAP = sample(chart, SPOT - 450 + 130 + flat[0] / CELL * 900, flat[1] / CELL * 900) * WARM
# Venus: cloud from edge to edge, as the eye would see it.
planets['venus'] = level(lay_out('PIA23791'), 0.8) * np.array([1.0, 0.955, 0.84])
# Mercury: grey rock with a little brown in it.
grey = lay_out('PIA15160').mean(2, keepdims=True)
planets['mercury'] = ((grey - 105) * 1.05 + 150) * np.array([1.0, 0.93, 0.85])
# Neptune: Voyager's picture was strengthened. It is really a pale blue, a little deeper than Uranus (Irwin et al. 2024).
blue = lay_out('PIA01492')
light = level(blue, 0.7)[..., 1:2] / 110
planets['neptune'] = np.array([112, 166, 208]) * (0.72 + 0.28 * light)

before = Image.open(old).convert('RGBA').resize((CELL * 4, CELL * 2), Image.LANCZOS)
atlas = before.copy()
# Mars is butterscotch more than orange.
mars = np.asarray(before.crop((2 * CELL, 0, 3 * CELL, CELL))).astype('float32')
mars[..., :3] = (mars[..., :3].mean(2, keepdims=True) * 0.24 + mars[..., :3] * 0.76) * np.array([1.0, 1.04, 0.98])
atlas.paste(Image.fromarray(np.clip(mars, 0, 255).astype('uint8'), 'RGBA'), (2 * CELL, 0))
for name, spot in {'mercury': (0, 0), 'venus': (1, 0), 'jupiter': (3, 0), 'neptune': (2, 1)}.items():
    picture = disc(planets[name])
    atlas.paste(picture, (spot[0] * CELL, spot[1] * CELL))
    size = {'mercury': 138, 'venus': 205, 'jupiter': 286, 'neptune': 346}[name]
    picture.resize((size, size), Image.LANCZOS).save(f'public/images/{name}.webp', quality=88, method=6)
atlas.paste(Image.fromarray(np.dstack([np.clip(JUPITER_MAP, 0, 255), np.full((CELL, CELL), 255)]).astype('uint8'), 'RGBA'), (3 * CELL, CELL))
atlas.save('public/sky/planets.webp', quality=84, method=6)

"""Makes the maps that Explore wraps all the way round its planets, in natural colours. Run by hand, only when they change:

    python3 scripts/planets/maps.py <folder with the originals> <planets.webp>

Originals, all free to use:
- images.nasa.gov: PIA15160, PIA15161, PIA15162 and PIA15163 (Mercury from four sides, MESSENGER), PIA17230 (Mercury's whole
  map, for its poles), PIA07782 (Jupiter, Cassini's map), PIA01492 (Neptune, Voyager 2).
- USGS Astrogeology, public domain: Mars_Viking_ClrMosaic_global_925m.jp2 (Mars, Viking).
Each map has north at the top and the side Explore opens on in the middle, the same as in planets.webp.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage, optimize

Image.MAX_IMAGE_PIXELS = None
folder, atlas = sys.argv[1:3]
RAD = np.pi / 180


def grid(wide):
    lon, lat = np.meshgrid((np.arange(wide) + 0.5) / wide * 360 - 180, 90 - (np.arange(wide // 2) + 0.5) / wide * 360)
    return lon * RAD, lat * RAD


def sample(picture, u, v, order=1):
    a = np.asarray(picture, 'float32')
    a = a[..., None] if a.ndim == 2 else a
    return np.dstack([ndimage.map_coordinates(a[..., k], [v - 0.5, u - 0.5], order=order, mode='nearest') for k in range(a.shape[2])])


def smooth(low, high, x):
    t = np.clip((x - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def round_blur(a, sigma):
    return ndimage.gaussian_filter(a, sigma, mode=['nearest', 'wrap'])


def save(name, colour, quality):
    Image.fromarray(np.clip(colour, 0, 255).astype('uint8')).save(f'public/sky/{name}-map.webp', quality=quality, method=6)


def mercury():
    lon, lat = grid(4096)
    total, weight = np.zeros(lon.shape), np.zeros(lon.shape)
    for name, centre in {'PIA15160': 0, 'PIA15161': 90, 'PIA15162': 180, 'PIA15163': 270}.items():
        picture = Image.open(f'{folder}/{name}.jpg').convert('L')
        lit = np.asarray(picture) > 24
        rows, cols = np.where(lit.mean(1) > 0.01)[0], np.where(lit.mean(0) > 0.01)[0]
        radius = (rows[-1] - rows[0] + cols[-1] - cols[0] + 2) / 4
        x, y = np.cos(lat) * np.sin(lon - centre * RAD), np.sin(lat)
        facing = np.cos(lat) * np.cos(lon - centre * RAD)
        seen = sample(picture, (cols[0] + cols[-1] + 1) / 2 + x * radius * 0.998, (rows[0] + rows[-1] + 1) / 2 - y * radius * 0.998)[..., 0]
        # Each spot comes mostly from the globe that sees it best.
        share = np.clip(facing, 0, 1) ** 6 + (facing > 0.03) * 1e-9
        total += seen * share
        weight += share
    grey = total / np.maximum(weight, 1e-12)
    # The very poles are only seen from above.
    chart = np.asarray(Image.open(f'{folder}/PIA17230.jpg').convert('L').crop((0, 1002, 2000, 2000)).resize((4096, 2048), Image.LANCZOS), 'float32')
    even = round_blur(chart, [20, 160])
    level = np.median(grey[np.abs(lat) < 75 * RAD])
    cap = np.clip(level + (chart - even) * 0.7, 0, 255)
    for k in range(len(cap)):
        # Towards a pole a row goes round an ever smaller ring, so it holds ever less detail.
        ring = np.cos(lat[k, 0])
        if ring < 0.35:
            cap[k] = ndimage.gaussian_filter1d(cap[k], 0.5 / max(ring, 0.004), mode='wrap')
            grey[k] = ndimage.gaussian_filter1d(grey[k], 0.35 / max(ring, 0.004), mode='wrap')
    pole = smooth(70, 80, np.abs(lat) / RAD)
    grey = grey * (1 - pole) + cap * pole
    colour = ((grey - 105) * 1.05 + 150)[..., None] * np.array([1.0, 0.93, 0.85])
    return np.asarray(Image.fromarray(np.clip(colour, 0, 255).astype('uint8')).resize((2048, 1024), Image.LANCZOS))


MARS_FRONT = -65


def mars():
    """Viking took red and violet only, so dark ground comes out blue. Its brightness is kept and its colours come from the photo used before."""
    picture = Image.open(f'{folder}/Mars_Viking_ClrMosaic_global_925m.jp2')
    picture.reduce = 2
    picture.load()
    a = np.asarray(picture.convert('RGB').resize((2048, 1024), Image.LANCZOS), 'float32')
    a = np.roll(a, round(-MARS_FRONT / 360 * 2048), 1)
    lon, lat = grid(2048)
    red, violet = a[..., 0], a[..., 2]
    bright = red * 0.8 + a[..., 1] * 0.2
    photo = np.asarray(Image.open(atlas).convert('RGBA').crop((1024, 0, 1536, 512)), 'float32')
    x, y = np.meshgrid((np.arange(512) + 0.5) / 256 - 1, (np.arange(512) + 0.5) / 256 - 1)
    inner = (np.hypot(x, y) < 0.72) & (x < 0.45)
    tones = photo[inner][:, :3]
    tones = tones[np.argsort(tones @ [0.5, 0.4, 0.1])]
    front = (np.abs(lon) < 60 * RAD) & (np.abs(lat) < 50 * RAD)
    marks = np.linspace(0.01, 0.99, 24)
    steps = np.quantile(bright[front], marks)
    at = (marks * (len(tones) - 1)).astype(int)
    near = len(tones) // 60
    ramp = np.array([tones[max(0, i - near):i + near].mean(0) for i in at])
    colour = np.dstack([np.interp(bright, steps, ramp[:, k]) for k in range(3)])
    # The darkest ground is on the far side, darker than anything the photo shows.
    colour *= (np.minimum(1, bright / steps[0]) ** 0.7)[..., None]
    # Ice is as bright in violet as in red.
    ice = smooth(0.62, 0.8, violet / np.maximum(red, 1)) * smooth(130, 190, red) * smooth(50, 65, np.abs(lat) / RAD)
    colour = colour * (1 - ice[..., None]) + np.array([236, 226, 218]) * (0.75 + 0.25 * bright / 255)[..., None] * ice[..., None]
    return colour


def jupiter():
    chart = Image.open(f'{folder}/PIA07782.jpg').convert('RGB')
    a = np.asarray(chart.resize((2048, 1024), Image.LANCZOS), 'float32')
    # The middle is the same as in planets.webp: a little east of the Great Red Spot.
    middle = (582 / 1600 * 1800 + 130) / 1800
    return np.roll(a, round((0.5 - middle) * 2048), 1) * np.array([1.04, 1.0, 0.92])


def neptune():
    """One photo of one side. Round the back there are only its bands, because nobody has a sharp picture of that side from that day."""
    picture = Image.open(f'{folder}/PIA01492.jpg').convert('RGB')
    a = np.asarray(picture, 'float32')
    lit = a.mean(2) > 24
    rows, cols = np.where(lit.mean(1) > 0.03)[0], np.where(lit.mean(0) > 0.03)[0]
    radius, left, top = (rows[-1] - rows[0]) / 2, cols[0], rows[0]
    small = ndimage.gaussian_filter(a[..., 1], 6)
    lon, lat = grid(1024)

    def look(view, roll, lon, lat):
        """Where a place on the globe is in the photo, seen from so far south, and how squarely."""
        x, y, z = np.cos(lat) * np.sin(lon), np.sin(lat), np.cos(lat) * np.cos(lon)
        up, out = y * np.cos(view) - z * np.sin(view), y * np.sin(view) + z * np.cos(view)
        return x * np.cos(roll) - up * np.sin(roll), x * np.sin(roll) + up * np.cos(roll), out

    def shade(lon, lat, view, roll):
        x, y, out = look(view, roll, lon, lat)
        return x, out, sample(small, left + radius * (1 + x), top + radius * (1 - y))[..., 0]

    # The photo's own shading, all over the disc.
    xx, yy = np.meshgrid((np.arange(a.shape[1]) - left - radius) / radius, (np.arange(a.shape[0]) - top - radius) / radius)
    disc = np.hypot(xx, yy) < 0.96
    terms = lambda x, y: np.stack([x ** i * y ** k for i in range(6) for k in range(0, 6 - i, 2)], -1)
    spots = np.zeros(disc.shape, bool)
    spots[::7, ::7] = True
    fit = np.linalg.lstsq(terms(xx[disc & spots], yy[disc & spots]), small[disc & spots], rcond=None)[0]
    flat = a[..., 1] / np.maximum(terms(xx, yy) @ fit, 12)
    small = ndimage.gaussian_filter(flat, 6)

    # Its bands run along the latitudes, which tells how the globe was tipped.
    coarse_lon, coarse_lat = np.meshgrid(np.linspace(-50, 50, 41) * RAD, np.linspace(-75, 35, 80) * RAD)
    def uneven(p):
        _, out, s = shade(coarse_lon, coarse_lat, *p)
        good = out > 0.45
        mean = (s * good).sum(1) / np.maximum(good.sum(1), 1)
        return (((s - mean[:, None]) * good) ** 2).sum() / good.sum()
    tries = [(v, r) for v in np.arange(-45, 1, 5) * RAD for r in np.arange(-30, 31, 6) * RAD]
    best = optimize.minimize(uneven, min(tries, key=uneven), method='Nelder-Mead').x
    print('Neptune seen from latitude', round(best[0] / RAD, 1), 'rolled', round(best[1] / RAD, 1))

    x, y, out = look(*best, lon, lat)
    seen = sample(flat, left + radius * (1 + x), top + radius * (1 - y))[..., 0]
    good = smooth(0.3, 0.6, out)
    bands = np.array([np.median(seen[k][good[k] > 0.9]) if (good[k] > 0.9).sum() > 90 else np.nan for k in range(len(seen))])
    known = np.where(~np.isnan(bands))[0]
    bands = ndimage.gaussian_filter1d(np.interp(np.arange(len(bands)), known, bands[known]), 11)[:, None]
    # Whatever shading is left goes too: along each band only the clouds and the spot stand out.
    def broad(v): return ndimage.gaussian_filter(v, [6, 70], mode=['nearest', 'wrap'])
    seen = seen - broad((seen - bands) * good) / np.maximum(broad(good), 1e-3)
    light = seen * good + bands * (1 - good)
    return np.array([104, 155, 194]) * (0.68 + 0.32 * light[..., None])


save('mercury', mercury(), 74)
save('mars', mars(), 84)
save('jupiter', jupiter(), 84)
save('neptune', neptune(), 88)

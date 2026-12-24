"""Makes public/sky/darkness.bin: an estimate of how bright the sky is overhead around the world, for src/pro/darkness.ts.

python3 -I scripts/build-darkness.py PICTURE   # NASA's Black Marble 2016 in grey, 3 km a pixel:
# https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144897/BlackMarble_2016_3km_gray_geo.tif

Each light brightens the sky around it, falling off with distance to the power 2.5 (Walker's law). The whole is scaled so
that Pench Dark Sky Park comes out at the 21.4 measured there. The picture shows where the lights are but clips the
brightest, so the middles of large lit areas are raised.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
PX = 37.5                                     # pixels a degree
NORTH, SOUTH = 72, -56                        # hardly anyone lives beyond, and snow and northern lights shine there
PENCH = (21.7, 79.27, 21.4)
DARKEST = 21.74                               # haze, height and lights too faint for the picture are unknown, so never class 1
REACH, SPREAD = 250, 4                        # km
KM = 111.3 / PX
SQUARE = 3                                    # pixels to a side
BAND = 4                                      # degrees

lights = np.asarray(Image.open(sys.argv[1]).convert('L'), np.float32) / 255
high, wide = lights.shape


def spread(field, kernel):
    """The sum of `field` around every pixel, weighted by `kernel`. Goes around the world, but not over the poles."""
    r, s = (n // 2 for n in kernel.shape)
    size = (field.shape[0] + 2 * r, field.shape[1])
    laid = np.zeros(size, np.float32)
    laid[:kernel.shape[0], :kernel.shape[1]] = kernel
    laid = np.roll(laid, -s, 1)
    full = np.fft.irfft2(np.fft.rfft2(field, size) * np.fft.rfft2(laid), size)
    return np.clip(full[r:r + field.shape[0]], 0, None).astype(np.float32)


middle = spread((lights > 0.97).astype(np.float32), np.ones((7, 7)) / 49)
area = np.cos(np.radians(90 - (np.arange(high) + 0.5) / PX))[:, None].astype(np.float32)
power = lights ** 2 * (1 + 2.5 * middle ** 2) * area
glow = np.zeros((int((NORTH - SOUTH) * PX), wide), np.float32)
first = int((90 - NORTH) * PX)
r, step = int(REACH / KM), int(BAND * PX)
# A degree of longitude shrinks towards the poles, so each band has a kernel of its own.
for top in range(0, len(glow), step):
    rows = min(step, len(glow) - top)
    squeeze = np.cos(np.radians(NORTH - (top + rows / 2) / PX))
    s = int(r / squeeze)
    y, x = np.mgrid[-r:r + 1, -s:s + 1] * KM
    away = y ** 2 + (x * squeeze) ** 2
    part = spread(power[first + top - r:first + top + rows + r], np.where(away < REACH ** 2, (away + SPREAD ** 2) ** -1.25, 0))
    glow[top:top + rows] = part[r:r + rows]
spot = lambda lat, lon: glow[int((NORTH - lat) * PX), int((lon + 180) * PX)]
glow *= (10 ** (0.4 * (22 - PENCH[2])) - 1) / spot(*PENCH[:2])
sky = np.minimum(22 - 2.5 * np.log10(1 + glow), DARKEST)

if __name__ == '__main__':
    down, across = len(sky) // SQUARE, wide // SQUARE
    cut = sky[:down * SQUARE].reshape(down, SQUARE, across, SQUARE).mean((1, 3))
    out = Path(__file__).parent.parent / 'public/sky/darkness.bin'
    # Tenths are as fine as the estimate deserves, and pack down far smaller.
    out.write_bytes(np.clip(np.round((cut - 16) * 10), 0, 255).astype(np.uint8).tobytes())
    print(across, 'by', down, out.stat().st_size, 'bytes, brightest', cut.min().round(2))

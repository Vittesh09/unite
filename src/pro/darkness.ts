/**
 * How dark the sky is, on the Bortle scale from 1, the darkest, to 9. Worked out ahead of time from NASA's picture of
 * lights at night, with each light spreading over the land around it. See scripts/build-darkness.py.
 */
import type { LatLon } from '../astro/ephemeris';

/** The part of the world it covers, and how fine it is. One byte a square: tenths of a magnitude above 16. */
export const AREA = { south: -56, north: 72, wide: 4500, tall: 1600 };
const PER_DEGREE = 12.5;

let grid: Uint8Array | null = null;
let loading: Promise<Uint8Array> | null = null;
export const loadDarkness = () => (loading ??= fetch('sky/darkness.bin').then(async (r) => {
  if (!r.ok) throw new Error(String(r.status));
  grid = new Uint8Array(await r.arrayBuffer());
  return grid;
}).catch((e) => { loading = null; throw e; }));
/** Lets tests bring their own. */
export const setDarkness = (to: Uint8Array | null) => { grid = to; };

/** Brightness overhead in magnitudes for each square second of arc: 22 is untouched, and a big city is under 18. */
export const toBrightness = (byte: number) => 16 + byte / 10;
/** The darkest value of each class, as the scale is usually matched to a sky meter. */
const FROM = [21.76, 21.6, 21.3, 20.3, 19.25, 18.5, 18, 17.4];
export const classOf = (brightness: number) => { const i = FROM.findIndex((from) => brightness >= from); return i < 0 ? 9 : i + 1; };

/** Null near the poles, or before it has been read. */
export function bortleAt({ lat, lon }: LatLon): number | null {
  const { south, north, wide } = AREA;
  if (!grid || lat <= south || lat > north) return null;
  return classOf(toBrightness(grid[Math.floor((north - lat) * PER_DEGREE) * wide + (Math.floor((lon + 180) * PER_DEGREE) + wide) % wide]));
}

/** How far the light around a spot reaches along the scale, from 0.5 to 9.5, eased between the squares so that none of them show. */
export function glowAt(lat: number, lon: number): number {
  const { north, wide, tall } = AREA;
  if (!grid) return 0.5;
  const [x, y] = [(lon + 180) * PER_DEGREE - 0.5, (north - lat) * PER_DEGREE - 0.5];
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [a, b] = [ease(x - x0), ease(y - y0)];
  let sum = 0;
  for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) {
    sum += a[i] * b[j] * grid[Math.min(tall - 1, Math.max(0, y0 + j - 1)) * wide + (x0 + i - 1 + wide) % wide];
  }
  return along(toBrightness(sum));
}
/** The weights of four squares in a row, for a point this far between the middle two. */
const ease = (t: number) => [(-t + 2 * t ** 2 - t ** 3) / 2, (2 - 5 * t ** 2 + 3 * t ** 3) / 2, (t + 4 * t ** 2 - 3 * t ** 3) / 2, (t ** 3 - t ** 2) / 2];
const EDGES = [22, ...FROM, 16.6];
function along(brightness: number) {
  const i = Math.max(1, EDGES.findIndex((edge) => brightness >= edge));
  return brightness <= 16.6 ? 9.5 : i - 0.5 + Math.max(0, EDGES[i - 1] - brightness) / (EDGES[i - 1] - EDGES[i]);
}

export const SKY_WORDS = ['', 'As dark as it gets', 'Truly dark', 'Dark country sky', 'Country sky', 'Edge of town', 'Bright suburb', 'Almost city', 'City sky', 'Inner city sky'];
/** The faintest star most eyes can see in each. */
export const FAINTEST = [0, 7.6, 7.2, 6.8, 6.4, 5.8, 5.3, 4.8, 4.3, 3.8];
/** Roughly how many that leaves above the horizon: half of all the stars that bright. */
export const STARS = [0, 13000, 9000, 6000, 4000, 2000, 1100, 650, 350, 200];
/** From a sky with no lights to the middle of a city. */
export const HEAT = [[8, 11, 24], [17, 32, 74], [24, 78, 160], [22, 148, 140], [140, 190, 60], [250, 200, 45], [248, 130, 32], [226, 48, 44], [255, 236, 220]];
/** The same steps in red night mode. One colour is left there, so each step is simply brighter than the last. */
export const NIGHT_HEAT = HEAT.map((_, i) => [20 + 27.5 * i, 6 + 8.5 * i, 5 + 6.5 * i]);
export const heatColor = (at: number, steps = HEAT): number[] => {
  const t = Math.min(8, Math.max(0, at - 1));
  const i = Math.min(7, Math.floor(t));
  return steps[i].map((v, k) => v + (steps[i + 1][k] - v) * (t - i));
};

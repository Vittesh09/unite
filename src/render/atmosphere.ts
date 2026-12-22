/** Sky colours and lost stars for a given height of the Sun, from night through twilight to day. */
import type { Vec3 } from './gl';

interface Look { zenith: Vec3; horizon: Vec3; sunside: Vec3; loss: number; daylight: number }
const KEYS: [sunAltitude: number, look: Look][] = [
  [-18, { zenith: [0.01, 0.017, 0.05], horizon: [0.055, 0.075, 0.14], sunside: [0, 0, 0], loss: 0, daylight: 0 }],
  [-12, { zenith: [0.016, 0.03, 0.095], horizon: [0.075, 0.1, 0.2], sunside: [0.08, 0.06, 0.07], loss: 0.8, daylight: 0.04 }],
  [-6, { zenith: [0.04, 0.09, 0.24], horizon: [0.14, 0.17, 0.33], sunside: [0.5, 0.26, 0.12], loss: 3.6, daylight: 0.18 }],
  [0, { zenith: [0.13, 0.27, 0.52], horizon: [0.42, 0.46, 0.6], sunside: [0.6, 0.28, 0.04], loss: 8.5, daylight: 0.6 }],
  [10, { zenith: [0.14, 0.36, 0.74], horizon: [0.55, 0.72, 0.88], sunside: [0.2, 0.14, 0.05], loss: 11, daylight: 1 }],
];

export function atmosphereAt(sunAltitude: number): Look {
  const after = KEYS.findIndex(([alt]) => sunAltitude <= alt);
  if (after === 0) return KEYS[0][1];
  if (after < 0) return KEYS[KEYS.length - 1][1];
  const [[a0, a], [b0, b]] = [KEYS[after - 1], KEYS[after]];
  const t = (sunAltitude - a0) / (b0 - a0);
  const mix = (x: number, y: number) => x + (y - x) * t;
  const mix3 = (x: Vec3, y: Vec3): Vec3 => [mix(x[0], y[0]), mix(x[1], y[1]), mix(x[2], y[2])];
  return {
    zenith: mix3(a.zenith, b.zenith), horizon: mix3(a.horizon, b.horizon), sunside: mix3(a.sunside, b.sunside),
    loss: mix(a.loss, b.loss), daylight: mix(a.daylight, b.daylight),
  };
}

/** Faintest star shown. Zooming in gathers more light, as binoculars do. */
export const limitingMagnitude = (fov: number) => Math.min(8.3, 6.1 + 1.15 * Math.log2(Math.max(1, 75 / fov)) + (fov > 75 ? -0.4 : 0));

export const cssColor = ([r, g, b]: Vec3) => `rgb(${[r, g, b].map((c) => Math.round(Math.min(1, c) * 255)).join(' ')})`;

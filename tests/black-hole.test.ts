import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { quakeAt } from '../src/explore/exotic-view';
import { gasPattern } from '../src/explore/live-view';
import { directionOf, lightPaths, REACH, ROWS, STEPS } from '../src/explore/light-paths';
import { PLACES } from '../src/explore/places';
import { factsOf } from '../src/explore/facts';
import { loudnessAt } from '../src/ui/sound-wave';
import { constellationAt } from '../src/astro/ephemeris';
import { findByName, search } from '../src/sky/catalogue';

/** How far round light has gone once out, for a direction, from the nearest rows. */
const outAt = (paths: ReturnType<typeof lightPaths>, angle: number) => {
  let row = ROWS;
  while (directionOf(row + 1, paths) < angle) row += 1;
  const [a, b] = [directionOf(row, paths), directionOf(row + 1, paths)];
  return paths.out[row] + (paths.out[row + 1] - paths.out[row]) * (angle - a) / (b - a);
};

describe('light round the black hole', () => {
  it('has a dark disc of the known size', () => {
    // From far off its edge is 3√3 half-widths from the middle.
    expect(Math.sin(lightPaths(1000).edge) * 1000 / Math.sqrt(1 - 2 / 1000)).toBeCloseTo(3 * Math.sqrt(3), 4);
    expect(lightPaths(3.000001).edge).toBeCloseTo(Math.PI / 2, 2);
    expect(lightPaths(2.01).edge).toBeGreaterThan(Math.PI * 0.8);
  });
  it('bends light that passes far off by 4M/b', () => {
    const eye = 20000;
    const b = 200;
    const angle = Math.asin(b * Math.sqrt(1 - 2 / eye) / eye);
    // Without the hole it would have turned by π less the angle. The next term is 15π/4 (M/b)².
    const bent = outAt(lightPaths(eye), angle) - (Math.PI - angle);
    expect(bent).toBeGreaterThan(0.0195);
    expect(bent).toBeLessThan(0.0212);
  });
  it('lets light straight out, and everything inside the edge falls in', () => {
    for (const eye of [40, 6, 2.5, 2.002]) {
      const { out, along } = lightPaths(eye);
      expect(out[2 * ROWS - 1]).toBeLessThan(0.02);
      expect(out.slice(0, ROWS).every((v) => v === 1000)).toBe(true);
      expect(along.every(Number.isFinite)).toBe(true);
      for (let row = ROWS + 1; row < 2 * ROWS; row += 1) expect(out[row]).toBeLessThanOrEqual(out[row - 1] + 1e-6);
    }
  });
  it('keeps to one path: energy stays the same along it', () => {
    const paths = lightPaths(40);
    const row = ROWS + 100;
    const b = 40 * Math.sin(directionOf(row, paths)) / Math.sqrt(1 - 2 / 40);
    const step = REACH / (STEPS - 1);
    for (let i = 3; i * step < paths.out[row] - step * 2; i += 1) {
      const [u0, u, u1] = [-1, 0, 1].map((o) => paths.along[row * STEPS + i + o]);
      const slope = (u1 - u0) / (2 * step);
      expect((slope ** 2 + u ** 2 - 2 * u ** 3) * b * b).toBeCloseTo(1, 1);
    }
  });
});

describe('the black hole in Explore', () => {
  const place = PLACES.find((p) => p.live === 'hole')!;
  it('is the one whose sound we play, and can be found in the sky', () => {
    expect(factsOf(place, new Date()).at(-1)).toEqual(['Constellation', 'Perseus']);
    expect(findByName(place.sky)).toBeTruthy();
    expect(search('black hole')[0].name).toBe(place.sky);
  });
  it('draws its loudness from the sound, and silence outside it', () => {
    expect(loudnessAt(-1)).toBe(0);
    expect(loudnessAt(40)).toBe(0);
    expect(loudnessAt(3.93)).toBeGreaterThan(0.9);
    for (let t = 0; t < 34; t += 0.05) expect(loudnessAt(t)).toBeLessThanOrEqual(1);
  });
  it('has streaks in its gas', () => {
    const gas = gasPattern(64);
    expect(Math.max(...gas) - Math.min(...gas)).toBeGreaterThan(80);
  });
});

describe('the exotic objects', () => {
  const places = PLACES.filter((p) => p.group === 'exotic');
  it('each have a name, a kind, a live view with a still for older phones, and a place in the sky', () => {
    expect(places.map((p) => constellationAt(findByName(p.sky)!))).toEqual(['Perseus', 'Taurus', 'Sagittarius', 'Virgo', 'Canis Major', 'Carina']);
    expect(new Set(places.map((p) => p.live)).size).toBe(6);
    for (const p of places) {
      expect(p.kind).toBeTruthy();
      expect(p.name).toBe(p.sky);
      expect(factsOf(p, new Date())).toHaveLength(4);
      expect(search(p.name)[0].name).toBe(p.name);
      expect(existsSync(`public/images/live/${p.live}.webp`)).toBe(true);
      if (p.photo) expect(existsSync(`public/images/exotic/${p.photo.file}.webp`)).toBe(true);
    }
    for (const kind of ['pulsar', 'magnetar', 'quasar', 'white dwarf']) expect(places.map((p) => p.name)).toContain(search(kind)[0].name);
    expect(search('Sirius')[0].name).toBe('Sirius');
  });
  it('never flash: the magnetar brightens over more than half a second', () => {
    let before = quakeAt(0)[3];
    for (let t = 0.05; t < 40; t += 0.05) {
      const [x, y, z, bright] = quakeAt(t);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 6);
      expect(bright - before).toBeLessThan(0.12);
      before = bright;
    }
  });
});

import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import places from '../src/data/dark-places.json';
import { AREA, bortleAt, classOf, glowAt, setDarkness } from '../src/pro/darkness';

describe('Bortle scores', () => {
  beforeAll(() => setDarkness(new Uint8Array(readFileSync('public/sky/darkness.bin'))));
  afterAll(() => setDarkness(null));
  const at = (lat: number, lon: number) => bortleAt({ lat, lon })!;

  it('matches a sky meter to its class', () => {
    expect([22, 21.7, 21.4, 21, 20, 19, 18.2, 17.8, 17].map(classOf)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it('covers the world but the poles', () => {
    expect(readFileSync('public/sky/darkness.bin').length).toBe(AREA.wide * AREA.tall);
    expect(bortleAt({ lat: 80, lon: 15 })).toBeNull();
    expect([at(AREA.north, -180), at(AREA.south + 0.001, 180)]).toEqual([2, 2]);
  });
  it('gives large cities the brightest skies', () => {
    for (const [lat, lon] of [[19.08, 72.88], [28.65, 77.2], [12.97, 77.59], [22.57, 88.36], [13.08, 80.27], [17.39, 78.49], [18.52, 73.86], [51.51, -0.13], [40.71, -74], [35.68, 139.7]]) expect(at(lat, lon)).toBeGreaterThanOrEqual(8);
  });
  it('agrees with what is published for dark places', () => {
    const score = Object.fromEntries(places.map((p) => [p.name.split(',')[0], bortleAt(p)]));
    expect(score).toMatchObject({ Hanle: 2, Kaza: 2, 'White Rann': 2, Pench: 3, Bhandardara: 4, Gandikota: 4 });
  });
  it('draws the glow in step with the score', () => {
    for (const [lat, lon] of [[19.08, 72.88], [40.71, -74], [19.53, 73.75], [32.78, 78.96]]) expect(Math.abs(glowAt(lat, lon) - at(lat, lon))).toBeLessThan(1.2);
  });
  it('has no lit-up city among the dark places', () => {
    for (const p of places) expect(bortleAt(p), p.name).toBeLessThanOrEqual(4);
  });
  it('never claims a perfect sky', () => {
    let best = 9;
    for (let lat = -55; lat < 72; lat += 0.7) for (let lon = -180; lon < 180; lon += 0.7) best = Math.min(best, at(lat, lon));
    expect(best).toBe(2);
  });
});

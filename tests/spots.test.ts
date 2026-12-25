import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import places from '../src/data/dark-places.json';
import { countryAt, countryOf, loadTowns, searchTowns, townsIn } from '../src/lib/towns';
import { setDarkness } from '../src/pro/darkness';
import { countryFor, darkSpots, spotsScoring } from '../src/pro/spots';

const at = (lat: number, lon: number) => ({ lat, lon, source: 'manual' as const });
const mumbai = at(19.08, 72.88);

describe('places with a darker sky', () => {
  beforeAll(async () => { setDarkness(new Uint8Array(readFileSync('public/sky/darkness.bin'))); await loadTowns(); });
  afterAll(() => setDarkness(null));

  it('knows which country a town is in', () => {
    expect(['Mumbai', 'Kathmandu', 'London', 'Chicago', 'Toronto'].map((n) => countryOf(searchTowns(n)[0]))).toEqual(['India', 'Nepal', 'UK', 'USA', 'Canada']);
    expect(countryFor(at(31.63, 74.87))).toBe('India');
  });
  it('uses the same country names in both lists', () => {
    for (const p of places) expect(townsIn(p.country).length, p.name).toBeGreaterThan(0);
  });
  it('never crosses a border', () => {
    // Amritsar is closer to Lahore, and El Paso to Ciudad Juárez, than to much of their own countries.
    for (const [place, country] of [[at(31.63, 74.87), 'India'], [at(31.76, -106.48), 'USA'], [at(27.7, 85.32), 'Nepal'], [at(23.8, 90.4), 'Bangladesh']] as const) {
      const own = new Set([...townsIn(country).map((t) => t.name), ...places.filter((p) => p.country === country).map((p) => p.name.split(', ')[0])]);
      for (const s of [...darkSpots(place), ...[3, 4, 5, 6].flatMap((n) => spotsScoring(place, n))]) expect(own.has(s.name), s.name).toBe(true);
    }
  });
  it('lists up to ten places with exactly that score, nearest first', () => {
    for (let score = 1; score <= 9; score += 1) {
      const found = spotsScoring(mumbai, score);
      expect(found.length).toBeLessThanOrEqual(10);
      expect(found.every((s) => s.bortle === score)).toBe(true);
      expect(found.map((s) => s.km)).toEqual(found.map((s) => s.km).sort((a, b) => a - b));
    }
    expect(spotsScoring(mumbai, 9).map((s) => s.name)).toContain('Delhi');
  });
  it('has nothing where nothing is that dark', () => {
    expect(spotsScoring(mumbai, 1)).toEqual([]);
    expect(darkSpots(at(1.35, 103.82))).toEqual([]);
  });
  it('names the country of a spot', () => { expect(countryAt(mumbai, false)).toBe('India'); });
});

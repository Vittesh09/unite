import { describe, expect, it } from 'vitest';
import orbits from '../src/data/orbits.json';
import list from '../src/data/satellites.json';
import missions from '../src/data/missions.json';
import stories from '../src/data/sky-stories.json';
import { sunAltitude } from '../src/astro/ephemeris';
import { cloudBetween } from '../src/pro/clouds';
import { moonNakshatra, NAKSHATRAS, ayanamsa } from '../src/pro/nakshatra';
import { optics, scoreNight, targetsFor } from '../src/pro/planner';
import { findByName } from '../src/sky/catalogue';
import { directionOf, equatorialOf } from '../src/sky/object';
import { fixedDirection } from '../src/astro/ephemeris';
import { findPasses, orbitOf, satelliteState, type Elements } from '../src/space/orbits';
import { launchDate } from '../src/space/news';

const mumbai = { lat: 19.076, lon: 72.8777 };
const elements = (id: number) => orbits.find((o) => o.NORAD_CAT_ID === id) as unknown as Elements;
const now = new Date('2026-12-21T12:00:00Z');

describe('satellites', () => {
  it('has an orbit for every one listed', () => {
    expect(list.filter((s) => !orbits.some((o) => o.NORAD_CAT_ID === s.norad))).toEqual([]);
  });
  it('puts the ISS and a fixed satellite at the right height', () => {
    const iss = satelliteState(orbitOf(elements(25544)), now, mumbai)!;
    expect(iss.height).toBeGreaterThan(380);
    expect(iss.height).toBeLessThan(450);
    // INSAT-3DS stands over 82°E: high in the south from Mumbai, all day.
    const alts = [0, 6, 12, 18].map((h) => satelliteState(orbitOf(elements(58990)), new Date(now.getTime() + h * 3.6e6), mumbai)!.alt);
    expect(Math.min(...alts)).toBeGreaterThan(55);
    expect(Math.max(...alts) - Math.min(...alts)).toBeLessThan(5);
  });
  it('only calls a pass visible in a dark sky with the satellite lit', () => {
    const orbit = orbitOf(elements(25544));
    const passes = findPasses(orbit, mumbai, now, 10);
    expect(passes.length).toBeGreaterThan(20);
    for (const p of passes.filter((x) => x.visible)) {
      expect(sunAltitude(p.start, mumbai)).toBeLessThan(-5.9);
      expect(satelliteState(orbit, p.peak.time, mumbai)!.sunlit).toBe(true);
      expect(p.end.getTime() - p.start.getTime()).toBeLessThan(8 * 60_000);
    }
    expect(findPasses(orbitOf(elements(58990)), mumbai, now, 2)).toEqual([]);
  });
  it('gives the star map the same place as the horizon', () => {
    const iss = findByName('International Space Station')!;
    const [a, b] = [directionOf(iss, now, mumbai), fixedDirection(equatorialOf(iss, now, mumbai), now, mumbai)];
    if (a.alt > 5) expect(b.alt).toBeCloseTo(a.alt, 0);
    expect(b.az).toBeCloseTo(a.az, 0);
  });
});

describe('launch dates', () => {
  const launch = (precision: string) => launchDate({ name: '', rocket: '', net: '2027-03-31T00:00:00Z', precision, status: 'TBD' });
  it('never claims more than is known', () => {
    expect(launch('Month')).toBe('March 2027');
    expect(launch('Quarter 1')).toBe('January to March 2027');
    expect(launch('Year')).toBe('During 2027');
  });
});

describe('pro', () => {
  it('finds the nakshatra', () => {
    expect(ayanamsa(new Date('2026-12-21T00:00:00Z'))).toBeCloseTo(24.23, 1);
    const { index, until } = moonNakshatra(now);
    expect(moonNakshatra(new Date(until.getTime() + 60_000)).index).toBe((index + 1) % 27);
    expect(NAKSHATRAS).toHaveLength(27);
  });
  it('names only things the star map has', () => {
    const names = [...NAKSHATRAS.map((n) => n.star), ...stories.map((s) => s.sky), ...missions.missions.flatMap((m) => m.target ?? [])];
    expect(names.filter((n) => findByName(n)?.name !== n)).toEqual([]);
  });
  it('scores new Moon nights above full Moon nights', () => {
    const nights = Array.from({ length: 30 }, (_, i) => scoreNight(now, i, mumbai));
    const sorted = [...nights].sort((a, b) => a.lit - b.lit);
    expect(sorted[0].score).toBeGreaterThanOrEqual(9);
    expect(sorted[29].score).toBeLessThanOrEqual(2);
  });
  it('averages cloud over the hours asked for', () => {
    const hours = [0, 1, 2, 3].map((h) => now.getTime() + h * 3.6e6);
    expect(cloudBetween({ hours, cover: [0, 50, 100, null] }, new Date(hours[1]), new Date(hours[2]))).toBeCloseTo(0.75);
    expect(cloudBetween({ hours, cover: [0, 0, 0, 0] }, new Date(hours[3] + 9e7), new Date(hours[3] + 1e8))).toBeNull();
  });
  it('works out a telescope and finds targets that fit', () => {
    const scope = { aperture: 130, focal: 650, eyepiece: 25, apparent: 50 };
    expect(optics(scope)).toMatchObject({ power: 26, tooMuch: false });
    expect(optics({ ...scope, eyepiece: 2 }).tooMuch).toBe(true);
    const targets = targetsFor(scope, new Date('2026-12-21T17:00:00Z'), mumbai);
    expect(targets.length).toBeGreaterThan(3);
    expect(targets.every((t) => t.alt > 30)).toBe(true);
  });
});

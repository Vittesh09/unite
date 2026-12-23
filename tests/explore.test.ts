import { describe, expect, it } from 'vitest';
import deep from '../src/data/explore-deep.json';
import figures from '../src/data/explore-stars.json';
import sky from '../src/data/sky.json';
import known from '../scripts/explore/wikidata.json';
import { MORE } from '../src/explore/more';
import { PLACES } from '../src/explore/places';
import { DUST } from '../src/explore/shapes';
import { bestMonths, tonight, whenToSee } from '../src/explore/when';
import { directionOf } from '../src/sky/object';
import { findByName, namedStars } from '../src/sky/catalogue';
import { sunAltitude } from '../src/astro/ephemeris';

const mumbai = { lat: 19.076, lon: 72.8777 };
const all = [...PLACES, ...MORE];
const group = (g: string) => all.filter((p) => p.group === g);
const apart = (a: number[], b: number[]) => {
  const [r1, d1, r2, d2] = [...a, ...b].map((x) => x * Math.PI / 180);
  return Math.acos(Math.min(1, Math.sin(d1) * Math.sin(d2) + Math.cos(d1) * Math.cos(d2) * Math.cos(r1 - r2))) * 180 / Math.PI;
};

describe('Explore', () => {
  it('has all 88 constellations and more than 200 deep-sky objects, each once', () => {
    expect(group('stars')).toHaveLength(88);
    expect(group('deep').length).toBeGreaterThan(200);
    expect(new Set(all.map((p) => p.sky)).size).toBe(all.length);
    expect(new Set(group('deep').map((p) => p.name)).size).toBe(group('deep').length);
  });
  it('has the whole Messier list', () => {
    const names = group('deep').map((p) => `${p.sky} ${findByName(p.sky)?.alias}`).join('|');
    // M102 was most likely M101 seen twice.
    for (let n = 1; n <= 110; n += 1) if (n !== 102) expect(new RegExp(`\\bM${n}\\b`).test(names), `M${n}`).toBe(true);
  });
  it('keeps what was free, and opens five more constellations', () => {
    const free = (g: string) => group(g).filter((p) => !p.pro).map((p) => p.name);
    expect(free('stars')).toEqual(['Orion', 'Ursa Major', 'Scorpius', 'Leo', 'Cygnus', 'Cassiopeia']);
    expect(free('deep')).toEqual(['Pleiades', 'Orion Nebula', 'Ring Nebula', 'Crab Nebula', 'Omega Centauri', 'Andromeda', 'Whirlpool']);
    expect(PLACES.some((p) => p.pro)).toBe(false);
  });
  it('can find every one in the sky, and says something about each', () => {
    for (const p of all) {
      expect(findByName(p.sky), p.name).toBeTruthy();
      expect(p.line.length, p.name).toBeGreaterThan(5);
      expect(p.about, p.name).toBeTruthy();
      for (const [label, value] of p.facts) expect(`${label} ${value}`, p.name).not.toMatch(/undefined|NaN|Infinity/);
    }
  });
  it('draws every shape with real numbers', () => {
    for (const p of group('deep')) {
      const { at, look } = p.cloud();
      expect(at.length, p.name).toBe(DUST * 3);
      expect(at.every(Number.isFinite) && look.every(Number.isFinite), p.name).toBe(true);
    }
  });
  it('joins only stars it has', () => {
    for (const f of figures) for (const pair of f.joins) for (const i of pair) expect(f.stars[i], f.name).toBeTruthy();
  });
  it('puts named stars where the sky has them', () => {
    let checked = 0;
    for (const f of figures) for (const [name, ra, dec] of f.stars as [string, number, number][]) {
      const same = namedStars.find((s) => s.name === name && name !== 'Atik');
      if (!same) continue;
      checked += 1;
      expect(apart([ra, dec], [same.ra, same.dec]), name).toBeLessThan(0.05);
    }
    expect(checked).toBeGreaterThan(150);
  });
  // Well-known published values, typed in here and not read from the data files.
  it.each([
    ['Great Hercules Cluster (M13)', 250.423, 36.461, 23200], ['Lagoon Nebula (M8)', 270.92, -24.38, 4100], ['Sombrero Galaxy (M104)', 189.998, -11.623, 30e6],
    ['Beehive Cluster (M44)', 130.1, 19.67, 600], ['47 Tucanae', 6.024, -72.081, 14700], ['Centaurus A (NGC 5128)', 201.365, -43.019, 12e6],
  ])('has %s in the right place and about as far', (name, ra, dec, ly) => {
    const object = findByName(name)!;
    expect(object, name).toBeTruthy();
    expect(apart([object.ra, object.dec], [ra, dec])).toBeLessThan(0.35);
    const row = (deep as [string, string, string, number][]).find(([sky]) => sky === name)!;
    expect(row[3] / ly).toBeGreaterThan(0.8);
    expect(row[3] / ly).toBeLessThan(1.25);
  });
  it.each([['Canis Major', 'Sirius', 8.6], ['Lyra', 'Vega', 25], ['Taurus', 'Aldebaran', 66], ['Centaurus', 'Rigil Kentaurus', 4.4], ['Aquila', 'Altair', 16.7], ['Gemini', 'Pollux', 34]])('has %s’s %s %d light years away', (figure, star, ly) => {
    const row = figures.find((f) => f.name === figure)!.stars.find(([name]) => name === star)!;
    expect(Math.abs((row[5] as number) / ly - 1)).toBeLessThan(0.05);
  });
  it('kept its independent check of the sources', () => expect(Object.keys((known as { stars: object }).stars).length).toBeGreaterThan(600));
  it('added to the sky without changing what was there', () => expect(sky.deepSky.length).toBe(209));
});

describe('when to see it', () => {
  const evening = new Date('2026-12-23T14:00:00Z');
  it('says so when it never comes up', () => {
    expect(whenToSee(findByName('Octans')!, evening, mumbai)).toBe('Never rises where you are');
    expect(whenToSee(findByName('Ursa Minor')!, evening, { lat: -35, lon: 149 })).toBe('Never rises where you are');
  });

  it('says a planet past its best is up for as long as it still is', () => {
    const at = (time: string) => whenToSee(findByName('Saturn')!, new Date(`2027-01-${time}:00+05:30`), mumbai);
    expect(at('05T20:30')).toBe('Up now, in the southwest');
    expect(at('06T00:45')).toBe('Up earlier tonight');
  });

  it('gives the best months when it is in the daytime sky', () => {
    expect(whenToSee(findByName('Scorpius')!, evening, mumbai)).toMatch(/^Not up tonight\. Best \w+ to \w+\.$/);
    expect(bestMonths(findByName('Orion')!.ra)).toBe('December to March');
    expect(bestMonths(findByName('Scorpius')!.ra)).toMatch(/^(May|June) to (July|August)$/);
  });
  it.each([mumbai, { lat: 51.5, lon: 0 }, { lat: -33.9, lon: 18.4 }])('agrees with Astro Walk at %o', (place) => {
    for (const name of ['Orion', 'Taurus', 'Pleiades (M45)', 'Crux', 'Andromeda Galaxy (M31)']) {
      const object = findByName(name)!;
      const seen = tonight(object, evening, place);
      if (!seen) continue;
      expect(directionOf(object, seen.time, place).alt).toBeCloseTo(seen.alt, 0);
      expect(sunAltitude(seen.time, place)).toBeLessThan(-8.9);
    }
    expect(whenToSee(findByName('Orion')!, evening, place)).toMatch(/^Up tonight, highest at/);
  });
});

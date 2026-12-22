import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { horizonFrame } from '../src/astro/ephemeris';
import { nextSolarEclipse, overlap, sunAndMoon } from '../src/astro/solar-eclipse';
import notes from '../src/data/walk-notes.json';
import sky from '../src/data/sky.json';
import { PLACES } from '../src/explore/places';
import { cities, timeIn } from '../src/lib/cities';
import { restore } from '../src/lib/store';
import { hasPro, withPro } from '../src/pro/access';
import { skyMapper, isDaytime } from '../src/pro/poster';
import { findByName } from '../src/sky/catalogue';
import { noteFor, planWalk } from '../src/sky/walk';

const mumbai = { lat: 19.076, lon: 72.8777 };

describe('solar eclipse', () => {
  const e = nextSolarEclipse(new Date('2026-12-22T00:00:00Z'), mumbai);
  it('finds the partial eclipse of 2 August 2027 from Mumbai', () => {
    expect(e.kind).toBe('Partial');
    expect(e.peak.toISOString().slice(0, 10)).toBe('2027-08-02');
    expect(e.covered).toBeGreaterThan(0.28);
    expect(e.covered).toBeLessThan(0.36);
  });
  it('draws the same share that it reports', () => {
    expect(sunAndMoon(e.peak, mumbai).covered).toBeCloseTo(e.covered, 1);
    expect(sunAndMoon(e.start, mumbai).covered).toBeLessThan(0.01);
    expect(sunAndMoon(e.end, mumbai).covered).toBeLessThan(0.01);
  });
  it('measures covered area', () => {
    expect(overlap(3, 1)).toBe(0);
    expect(overlap(0, 1.02)).toBe(1);
    expect(overlap(0, 0.9)).toBeCloseTo(0.81);
    expect(overlap(1, 1)).toBeCloseTo(0.391, 2);
  });
});

describe('poster', () => {
  it('puts the zenith in the middle, north at the top and east on the left', () => {
    const date = new Date('2026-12-22T15:30:00Z');
    const { N, E, Z } = horizonFrame(date, mumbai);
    const map = skyMapper(date, mumbai);
    const mix = (v: typeof N) => v.map((x, i) => x * Math.SQRT1_2 + Z[i] * Math.SQRT1_2) as typeof N;
    expect(map(Z)!.x).toBeCloseTo(0);
    expect(map(mix(N))!.y).toBeLessThan(-0.3);
    expect(map(mix(E))!.x).toBeLessThan(-0.3);
    expect(map(Z.map((x) => -x) as typeof Z)).toBeNull();
  });
  it('knows day from night', () => {
    expect(isDaytime(new Date('2026-12-22T06:30:00Z'), mumbai)).toBe(true);
    expect(isDaytime(new Date('2026-12-22T15:30:00Z'), mumbai)).toBe(false);
  });
  it('reads the clock in the city, summer time included', () => {
    expect(timeIn('Asia/Kolkata', '2020-02-14', '21:00').toISOString()).toBe('2020-02-14T15:30:00.000Z');
    expect(timeIn('Europe/London', '2020-07-01', '21:00').toISOString()).toBe('2020-07-01T20:00:00.000Z');
    expect(timeIn('America/New_York', '2020-01-01', '00:15').toISOString()).toBe('2020-01-01T05:15:00.000Z');
  });
  it('has real time zones and places for every city', () => {
    for (const c of cities) {
      expect(() => new Intl.DateTimeFormat('en', { timeZone: c.zone })).not.toThrow();
      expect(Math.abs(c.lat)).toBeLessThan(90);
    }
  });
});

describe('guided walk', () => {
  it('only visits things with a story, each once', () => {
    for (const month of ['01', '04', '07', '10']) {
      const stops = planWalk(new Date(`2027-${month}-10T16:00:00Z`), mumbai);
      expect(stops.length).toBeGreaterThan(2);
      expect(new Set(stops).size).toBe(stops.length);
      stops.forEach((s) => expect(noteFor(s)).toBeTruthy());
    }
  });
  it('has no story for something that is not in the catalogue', () => {
    Object.keys(notes).forEach((name) => expect(findByName(name), name).toBeTruthy());
  });
});

describe('figures and Explore', () => {
  it('has whole triangles with valid constellations', () => {
    const file = readFileSync('public/sky/figures.bin');
    expect(file.byteLength % 24).toBe(0);
    for (let o = 0; o < file.byteLength; o += 8) {
      const [x, y, z] = [file.readInt16LE(o), file.readInt16LE(o + 2), file.readInt16LE(o + 4)].map((v) => v / 32767);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 2);
      expect(file[o + 7]).toBeLessThan(sky.constellations.length);
    }
  });
  it('can find every place in the sky', () => PLACES.forEach((p) => expect(findByName(p.sky), p.name).toBeTruthy()));
});

describe('Pro', () => {
  it('is open to everyone until selling is switched on', () => {
    let ran = false;
    withPro('', () => { ran = true; });
    expect(hasPro() && ran).toBe(true);
  });
  it('gives older saves the new settings', () => {
    const saved = restore('{"layers":{"grid":true}}');
    expect(saved.layers.figures).toBe(true);
    expect(saved.posters).toEqual([]);
    expect(saved.pro).toBe(false);
  });
});

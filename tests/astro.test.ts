import { describe, expect, it } from 'vitest';
import { bodyDirection, bodyEquatorial, bodyPassage, fixedDirection, horizonFrame, moonInfo, nextPhases, phaseName } from '../src/astro/ephemeris';
import { headlineFor, planNight } from '../src/astro/night';
import { upcomingSkyEvents } from '../src/astro/sky-events';
import { blendDirection, orientationToDirection } from '../src/sky/pointing-math';

const mumbai = { lat: 19.076, lon: 72.8777 };
const tromso = { lat: 69.65, lon: 18.96 };
const minutesApart = (a: Date | null, iso: string) => Math.abs(a!.getTime() - Date.parse(iso)) / 60_000;

describe('ephemeris', () => {
  it('matches published events', () => {
    // Total solar eclipse of 8 April 2024: Sun and Moon coincide over Mazatlán at 18:09 UTC.
    const mazatlan = { lat: 23.25, lon: -106.42 };
    const at = new Date('2024-04-08T18:09:00Z');
    const sun = bodyDirection('Sun', at, mazatlan);
    const moon = bodyDirection('Moon', at, mazatlan);
    expect(Math.abs(sun.alt - moon.alt)).toBeLessThan(0.1);
    expect(moonInfo(at).lit).toBeLessThan(0.001);
    // Full Moon of 25 January 2024, 17:54 UTC.
    expect(minutesApart(nextPhases(new Date('2024-01-20T00:00:00Z')).find((p) => p.name === 'Full Moon')!.date, '2024-01-25T17:54:00Z')).toBeLessThan(2);
  });

  it('puts Polaris at the observer latitude, due north', () => {
    const polaris = fixedDirection({ ra: 37.95, dec: 89.26 }, new Date('2026-01-01T00:00:00Z'), { lat: 51.5, lon: 0 });
    expect(Math.abs(polaris.alt - 51.5)).toBeLessThan(1);
    expect(Math.min(polaris.az, 360 - polaris.az)).toBeLessThan(1.5);
  });

  it('builds a horizon frame that agrees with fixedDirection', () => {
    const at = new Date('2026-12-21T15:00:00Z');
    const { N, E, Z } = horizonFrame(at, mumbai);
    const sirius = { ra: 101.29, dec: -16.72 };
    const [r, d] = [sirius.ra * Math.PI / 180, sirius.dec * Math.PI / 180];
    const v = [Math.cos(d) * Math.cos(r), Math.cos(d) * Math.sin(r), Math.sin(d)];
    const dot = (a: number[]) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2];
    const expected = fixedDirection(sirius, at, mumbai);
    expect(Math.abs(Math.asin(dot(Z)) * 180 / Math.PI - expected.alt)).toBeLessThan(0.6);
    expect(Math.abs((Math.atan2(dot(E), dot(N)) * 180 / Math.PI + 360) % 360 - expected.az)).toBeLessThan(0.1);
  });

  it('orders a passage: rise, transit, set', () => {
    const rise = bodyPassage('Moon', new Date('2026-12-21T00:00:00Z'), mumbai).rise!;
    const next = bodyPassage('Moon', new Date(rise.getTime() + 60_000), mumbai);
    expect(next.transit!.getTime()).toBeGreaterThan(rise.getTime());
    expect(next.set!.getTime()).toBeGreaterThan(next.transit!.getTime());
  });

  it('returns J2000 coordinates in degrees', () => {
    const sun = bodyEquatorial('Sun', new Date('2026-06-21T08:00:00Z'), mumbai);
    expect(sun.dec).toBeCloseTo(23.4, 0);
    expect(sun.ra).toBeGreaterThan(85);
  });

  it('names phases', () => {
    expect([0, 45, 90, 135, 180, 225, 270, 315, 358].map(phaseName)).toEqual([
      'New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon',
      'Waning gibbous', 'Last quarter', 'Waning crescent', 'New Moon',
    ]);
  });
});

describe('night plan', () => {
  const plan = planNight(new Date('2026-12-21T11:00:00Z'), 0, mumbai);

  it('runs from sunset through dusk and dawn to sunrise', () => {
    const order = [plan.sunset!, plan.dark!.start, plan.dark!.end, plan.sunrise!].map(Number);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // timeanddate.com-style check: Mumbai sunset near 18:05 IST at the solstice.
    expect(minutesApart(plan.sunset, '2026-12-21T12:36:00Z')).toBeLessThan(4);
  });

  it('only calls the sky moonless while the Moon is down', () => {
    if (plan.moonless) {
      const middle = new Date((+plan.moonless.start + +plan.moonless.end) / 2);
      expect(bodyDirection('Moon', middle, mumbai).alt).toBeLessThan(0);
    }
  });

  it('keeps the same night going after midnight', () => {
    const late = planNight(new Date('2026-12-21T20:30:00Z'), 0, mumbai); // 02:00 on the 22nd
    expect(+late.sunset!).toBe(+plan.sunset!);
  });

  it('survives polar day and polar night', () => {
    const summer = planNight(new Date('2026-06-21T12:00:00Z'), 0, tromso);
    expect(summer.sunset).toBeNull();
    expect(summer.dark).toBeNull();
    expect(planNight(new Date('2026-12-21T12:00:00Z'), 0, tromso).times.length).toBeGreaterThan(10);
  });

  it('describes the night', () => {
    const at = (h: number) => new Date(2026, 0, 1, h);
    const dark = { start: at(0), end: at(10) };
    expect(headlineFor(null, null, 0)).toMatch(/No full darkness/);
    expect(headlineFor(dark, { start: at(0), end: at(9) }, 0.5)).toMatch(/^Dark sky$/);
    expect(headlineFor(dark, { start: at(0), end: at(4) }, 0.5)).toMatch(/^Dark, then/);
    expect(headlineFor(dark, { start: at(6), end: at(10) }, 0.5)).toMatch(/^Moon, then/);
    expect(headlineFor(dark, null, 0.95)).toMatch(/Bright Moon/);
  });
});

describe('sky events', () => {
  const from = new Date('2026-12-21T11:00:00Z');
  const events = upcomingSkyEvents(from, mumbai);

  it('is sorted, in the future, and has unique ids', () => {
    const dates = events.map((e) => +e.date);
    expect(dates).toEqual([...dates].sort((a, b) => a - b));
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    expect(events.some((e) => e.title === 'Full Moon')).toBe(true);
  });

  it('leaves out showers that never rise', () => {
    const south = upcomingSkyEvents(from, { lat: -45, lon: 170 });
    expect(south.some((e) => e.title.startsWith('Ursid'))).toBe(false);
  });
});

describe('phone pointing', () => {
  it('reads an upright phone as the horizon and a flat one as straight down', () => {
    expect(orientationToDirection({ alpha: 0, beta: 90, gamma: 0 })!.alt).toBeCloseTo(0);
    expect(orientationToDirection({ alpha: 0, beta: 90, gamma: 0 })!.az % 360).toBeCloseTo(0);
    expect(orientationToDirection({ alpha: 270, beta: 90, gamma: 0 })!.az).toBeCloseTo(90);
    expect(orientationToDirection({ alpha: 0, beta: 0, gamma: 0 })!.alt).toBeCloseTo(-90);
    expect(orientationToDirection({ alpha: 0, beta: 135, gamma: 0 })!.alt).toBeCloseTo(45);
  });
  it('prefers the iOS compass and rejects missing sensors', () => {
    expect(orientationToDirection({ alpha: 10, beta: 90, gamma: 0, webkitCompassHeading: 120 })!.az).toBeCloseTo(120);
    expect(orientationToDirection({ alpha: null, beta: null, gamma: null })).toBeNull();
  });
  it('turns the short way past north', () => {
    expect(blendDirection({ az: 350, alt: 0 }, { az: 10, alt: 10 }, 0.5)).toEqual({ az: 0, alt: 5 });
  });
});

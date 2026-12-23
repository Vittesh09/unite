import { describe, expect, it } from 'vitest';
import { bodyDirection, DAY_MS, moonInfo, sunAltitude, type LatLon } from '../src/astro/ephemeris';
import { tonightLine, whereIs } from '../src/astro/tonight-line';
import { setClock, formatTime } from '../src/lib/format';
import { findByName } from '../src/sky/catalogue';
import { directionOf } from '../src/sky/object';

const mumbai = { lat: 19.076, lon: 72.8777 };
const places: Record<string, LatLon> = { mumbai, leh: { lat: 34.15, lon: 77.58 }, sydney: { lat: -33.87, lon: 151.2 }, quito: { lat: -0.2, lon: -78.5 }, london: { lat: 51.5, lon: -0.1 }, tromso: { lat: 69.65, lon: 18.96 }, mcmurdo: { lat: -77.85, lon: 166.7 } };
const clock = (d: Date) => d.toISOString().slice(11, 16);
const say = (iso: string, place = mumbai, offset = 0) => tonightLine(new Date(iso), offset, place, clock);

const NAMED: Record<string, string> = { 'The Great Bear': 'Ursa Major', 'The Southern Cross': 'Crux', 'the Pleiades': 'Pleiades (M45)' };
const PLANETS = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
const height = (name: string, time: Date, place: LatLon) => directionOf(findByName(NAMED[name] ?? name)!, time, place).alt;

/** Checks each sentence against where Astro Walk puts the same things. */
function check(now: Date, offset: number, place: LatLon, label: string) {
  const { title, time, where } = tonightLine(now, offset, place, clock);
  expect(title.length, title).toBeLessThan(42);
  expect(where.length, where).toBeLessThan(24);
  if (!time) { expect(title, label).toMatch(/Sun stays up|never gets fully dark/); return title; }
  expect(sunAltitude(time, place), label).toBeLessThan(-5.9);
  const about = `${label} ${time.toISOString()} ${title}`;
  const moon = bodyDirection('Moon', time, place);
  const { lit, angle } = moonInfo(time);
  if (/^The .*Moon is/.test(title)) {
    expect(moon.alt, about).toBeGreaterThan(4.9);
    expect(where, about).toBe(whereIs(moon));
    const by = title.match(/beside (.+)$/)?.[1];
    if (by) expect(height(by, time, place), about).toBeGreaterThan(-1);
  }
  if (/full Moon/.test(title)) expect(lit, about).toBeGreaterThan(0.97);
  if (/half Moon/.test(title)) expect(Math.abs(lit - 0.5), about).toBeLessThan(0.1);
  if (/thin Moon/.test(title)) expect(lit, about).toBeLessThan(0.34);
  if (/full|half|thin/.test(title) === false && /^The Moon/.test(title)) expect(Math.abs(angle - 180), about).toBeGreaterThan(8);
  if (/^No Moon/.test(title)) expect(lit < 0.06 && moon.alt < 5, about).toBe(true);
  if (/rises at/.test(title)) {
    expect(moon.alt, about).toBeLessThan(5);
    const [hour, minute] = title.match(/(\d\d):(\d\d)$/)!.slice(1).map(Number);
    const at = new Date(time); at.setUTCHours(hour, minute, 30);
    if (at < time) at.setTime(at.getTime() + DAY_MS);
    expect(at.getTime() - time.getTime(), about).toBeLessThan(9.1 * 3_600_000);
    expect(Math.abs(bodyDirection('Moon', at, place).alt), about).toBeLessThan(1.2);
  } else if (/ (is|are) up$/.test(title)) {
    expect(moon.alt < 5 || lit < 0.02, about).toBe(true);
    for (const name of title.replace(/ (is|are) up$/, '').split(' and ')) expect(height(name, time, place), about).toBeGreaterThan(PLANETS.includes(name) ? 7.9 : 15);
  }
  return title;
}

describe('the sentence on Tonight', () => {
  it('says what Vittesh asked for on 23 December 2026', () => {
    expect(say('2026-12-23T14:10:00Z')).toMatchObject({ live: true, title: 'The full Moon is beside Orion', where: expect.stringMatching(/east/) });
  });
  it.each(Object.entries(places))('is true every night of a year over %s', (name, place) => {
    const seen = new Set<string>();
    for (let day = 0; day < 365; day += 2) seen.add(check(new Date(Date.UTC(2026, 11, 23, 14, 10)), day, place, name).replace(/\d\d:\d\d/, 'then'));
    // Enough variety that it doesn't read like a form.
    expect(seen.size).toBeGreaterThan(20);
  });
  it.each(Object.entries(places))('is true at every hour over %s', (name, place) => {
    for (let hour = 0; hour < 24 * 28; hour += 5) check(new Date(Date.UTC(2027, 2, 1) + hour * 3_600_000), 0, place, name);
  });
  it('looks ahead to the evening by day, and never claims to be live', () => {
    const line = say('2026-12-23T06:30:00Z');
    expect(line.live).toBe(false);
    expect(clock(line.time!) > '12:30' && clock(line.time!) < '14:00').toBe(true);
  });
  it('keeps to the same night after midnight', () => {
    expect(say('2026-12-23T20:30:00Z')).toMatchObject({ live: true, time: new Date('2026-12-23T20:30:00Z') });
  });
  it('is honest when it never gets dark', () => {
    expect(say('2026-06-21T12:00:00Z', places.tromso)).toMatchObject({ time: null, title: 'The Sun stays up all night', where: '' });
    expect(say('2026-06-21T12:00:00Z', { lat: 63.5, lon: 25 }).title).toBe('It never gets fully dark');
  });
  it('finds something in the polar night', () => expect(say('2026-12-21T12:00:00Z', places.tromso).time).toBeTruthy());
  it('waits for a Moon that comes up in the evening, and says when a later one rises', () => {
    expect(say('2026-12-23T14:10:00Z', mumbai, 1).title).toMatch(/^The full Moon is/);
    expect(say('2026-12-23T14:10:00Z', mumbai, 6).title).toMatch(/rises at \d\d:\d\d$/);
  });
});

describe('the clock', () => {
  it('follows the phone', () => {
    const at = new Date(2026, 11, 23, 19, 40);
    setClock(24);
    expect(formatTime(at)).toMatch(/^19[:.]40$/);
    setClock(12);
    expect(formatTime(at)).toMatch(/^7[:.]40\s?pm$/i);
    expect(setClock(12)).toBe(false);
  });
});

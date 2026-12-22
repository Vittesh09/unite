import { describe, expect, it } from 'vitest';
import { timeIn } from '../src/lib/cities';
import { lagna, RASHIS, rising, vaar } from '../src/pro/lagna';
import { UNKNOWN_TIME, type Moment } from '../src/pro/moments';
import { nightFacts } from '../src/pro/night-facts';
import { posterCode, nightFrom } from '../src/pro/order-code';

const delhi = { lat: 28.6356, lon: 77.2244 };
const london = { lat: 51.5083, lon: -0.1256 };
const india = 'Asia/Kolkata';
const sign = (at: Date, place: { lat: number; lon: number }) => RASHIS[Math.floor(rising(at, place) / 30)].name;

/** Each change of sign must fall within two minutes of the printed one. */
function agrees(table: string, zone: string, day: string, next: string, place: { lat: number; lon: number }) {
  for (const row of table.split('|')) {
    const [name, clock, later] = row.split(' ');
    const at = timeIn(zone, later ? next : day, clock).getTime();
    expect(sign(new Date(at + 120_000), place), row).toBe(name);
    expect(sign(new Date(at - 120_000), place), row).not.toBe(name);
  }
}

describe('lagna', () => {
  // Drik Panchang, Udaya Lagna, Lahiri ayanamsa: drikpanchang.com/muhurat/lagna.html
  it('changes sign when the published table for Delhi does', () => {
    agrees('Dhanu 06:47|Makara 08:51|Kumbha 10:33|Meena 12:01|Mesha 13:26|Vrishabha 15:01|Mithuna 16:57|Karka 19:11|Simha 21:32|Kanya 23:49|Tula 02:05 +|Vrishchika 04:25 +', india, '2026-12-22', '2026-12-23', delhi);
  });
  it('changes sign when the published table for London does', () => {
    agrees('Mithuna 04:25|Karka 06:48|Simha 09:36|Kanya 12:27|Tula 15:17|Vrishchika 18:08|Dhanu 20:45|Makara 22:40|Kumbha 23:54|Meena 00:48 +|Mesha 01:39 +|Vrishabha 02:43 +', 'Europe/London', '2024-06-21', '2024-06-22', london);
  });
  // Worked out apart from the app, with the IAU 1982 sidereal time and the textbook ascendant formula.
  it.each([
    ['Mumbai', '2025-07-18T23:00:00Z', 19.08, 72.88, 68.988], ['London', '1950-08-15T11:00:00Z', 51.51, -0.13, 183.655], ['Sydney', '1999-12-31T13:30:00Z', -33.87, 151.21, 161.13],
    ['New York', '1977-01-02T03:04:00Z', 40.71, -74.01, 143.484], ['Chennai', '1943-10-10T00:00:00Z', 13.08, 80.27, 164.842], ['the Arctic edge', '2020-03-01T06:00:00Z', 66, 19, 288.346],
  ])('matches a separate calculation for %s', (_, at, lat, lon, expected) => {
    // This far north the rising point runs so fast that a hair's difference in the Earth's wobble shows.
    expect(Math.abs(rising(new Date(at), { lat, lon }) - expected)).toBeLessThan(lat > 60 ? 0.1 : 0.02);
  });
  it('names both signs close to a change, and only then', () => {
    const at = (clock: string) => lagna(timeIn(india, '2026-12-22', clock), delhi)!;
    expect(at('08:45')).toMatchObject({ sign: { name: 'Dhanu' }, near: { name: 'Makara' }, before: false });
    expect(at('08:58')).toMatchObject({ sign: { name: 'Makara' }, near: { name: 'Dhanu' }, before: true });
    expect(at('08:30').near).toBeNull();
    expect(at('09:15').near).toBeNull();
  });
  it('gives none inside the polar circles', () => {
    expect(lagna(new Date('2020-03-01T06:00:00Z'), { lat: 69.6, lon: 18.9 })).toBeNull();
    expect(lagna(new Date('2020-03-01T06:00:00Z'), { lat: -78, lon: 18.9 })).toBeNull();
  });
  it('uses the clock India kept in wartime', () => {
    expect(timeIn(india, '1943-10-10', '06:30').toISOString()).toBe('1943-10-10T00:00:00.000Z');
  });
});

describe('vaar', () => {
  it('starts the traditional day at sunrise', () => {
    const at = (clock: string) => vaar('2025-07-19', india, delhi, timeIn(india, '2025-07-19', clock));
    expect(at('04:30')).toMatchObject({ day: { english: 'Saturday' }, traditional: { english: 'Friday', name: 'Shukravar' } });
    expect(at('07:00')).toMatchObject({ day: { name: 'Shanivar' }, traditional: null });
    expect(at('23:30').traditional).toBeNull();
  });
  it('steps back from Sunday to Saturday', () => {
    expect(vaar('2026-12-20', india, delhi, timeIn(india, '2026-12-20', '01:00')).traditional!.name).toBe('Shanivar');
  });
});

describe('what a Moment says', () => {
  const m: Moment = { id: '', kind: 'baby', title: '', date: '2025-07-19', time: '04:30', place: { lat: 19.08, lon: 72.88 }, placeName: 'Mumbai', zone: india, style: 'Paper', names: false, parts: [] };
  const labels = (x: Moment) => nightFacts(x).facts.map(([label]) => label);
  it('shows the lagna for a birth with a time', () => {
    expect(Object.fromEntries(nightFacts(m).facts)).toMatchObject({ Day: 'Saturday, Shanivar', Lagna: 'Mithuna, Gemini, मिथुन' });
    expect(nightFacts(m).notes[0]).toContain('still Friday');
  });
  it('asks for the time rather than guess', () => {
    const unknown = { ...m, time: UNKNOWN_TIME, noTime: true };
    expect(labels(unknown)).toEqual(['Day', 'Nakshatra', 'Moon']);
    expect(nightFacts(unknown).notes.join()).toContain('Add the birth time');
    expect(nightFrom(posterCode(unknown))).toMatchObject({ noTime: true });
    expect(nightFrom(posterCode(m))).not.toHaveProperty('noTime');
  });
  it('leaves the name sound to births', () => {
    expect(labels({ ...m, kind: 'wedding' })).toEqual(['Day', 'Nakshatra', 'Lagna', 'Moon']);
  });
});

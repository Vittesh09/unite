import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { horizonFrame } from '../src/astro/ephemeris';
import { nextSolarEclipse, overlap, sunAndMoon } from '../src/astro/solar-eclipse';
import notes from '../src/data/walk-notes.json';
import sky from '../src/data/sky.json';
import { PLACES } from '../src/explore/places';
import { cities, timeIn } from '../src/lib/cities';
import { restore } from '../src/lib/store';
import { hasPro, passAfter, withPro } from '../src/pro/access';
import { untilMorning } from '../src/pro/ads';
import { boughtFor, type Moment } from '../src/pro/moments';
import { birthStar, moonNakshatra } from '../src/pro/nakshatra';
import { turnFrom } from '../src/ui/rewind';
import { LOOKS, nightFrom } from '../src/pro/order-code';
import { pageFor, posterCode, readCode } from '../src/pro/orders';
import { dropFor, PRINT, skyMapper, isDaytime, STYLES } from '../src/pro/poster';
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
    expect(saved.moments).toEqual([]);
    expect(saved.passUntil).toBe(0);
    expect(saved.pro).toBe(false);
  });
});

describe('Moments', () => {
  const met: Moment = { id: '1', kind: 'met', title: 'Us', date: '2019-02-14', time: '21:00', place: mumbai, placeName: 'Mumbai', zone: 'Asia/Kolkata', style: 'Midnight', names: false, parts: ['print'] };
  it('knows a bought night again from close by, and no other night', () => {
    const near = { ...met, id: '2', title: 'New words', place: { lat: 19.2, lon: 72.9 } };
    expect(boughtFor(near, [met])).toBe(met);
    expect(boughtFor({ ...near, date: '2019-02-15' }, [met])).toBeNull();
    expect(boughtFor({ ...near, place: { lat: 28.6, lon: 77.2 } }, [met])).toBeNull();
    expect(boughtFor({ ...near, kind: 'baby' }, [met])).toBeNull();
  });
  it('starts the rewind from the real sky of tonight, turning the right way', () => {
    const [now, then] = [new Date('2026-12-22T15:30:00Z'), new Date('2019-02-14T15:30:00Z')];
    for (const [a, b] of [[now, then], [then, now]]) {
      const turn = turnFrom(a, b, mumbai);
      expect(Math.sign(turn)).toBe(b < a ? -1 : 1);
      const [from, to] = [horizonFrame(a, mumbai), horizonFrame(b, mumbai)];
      // A star overhead at the start is overhead once the final sky is turned by this much.
      const [x, y, z] = from.Z;
      const turned = [Math.cos(turn) * x - Math.sin(turn) * y, Math.sin(turn) * x + Math.cos(turn) * y, z];
      expect(turned.reduce((sum, v, i) => sum + v * to.Z[i], 0)).toBeGreaterThan(0.9999);
    }
  });
  it('gives each quarter of a nakshatra its own sound', () => {
    const at = new Date('2025-07-19T04:30:00+05:30');
    const { index, until } = moonNakshatra(at);
    const seen = new Set<string>();
    for (let t = until.getTime() - 60_000; moonNakshatra(new Date(t)).index === index; t -= 3_600_000) {
      const { nakshatra, quarter, sound, sounds } = birthStar(new Date(t));
      expect(nakshatra).toBe(moonNakshatra(at).nakshatra);
      expect(sounds).toHaveLength(4);
      expect(sound[0] && sound[1]).toBeTruthy();
      seen.add(`${quarter}`);
    }
    expect([...seen].sort()).toEqual(['0', '1', '2', '3']);
  });
});

describe('passes and ads', () => {
  const day = 86_400_000;
  it('adds a second pass to the first', () => {
    expect(passAfter(0, 1000)).toBe(1000 + 7 * day);
    expect(passAfter(1000 + 3 * day, 1000)).toBe(1000 + 10 * day);
  });
  it('opens Pro until the coming morning', () => {
    expect(untilMorning(new Date(2026, 11, 22, 21, 0))).toEqual(new Date(2026, 11, 23, 6, 0));
    expect(untilMorning(new Date(2026, 11, 23, 2, 0))).toEqual(new Date(2026, 11, 23, 6, 0));
  });
});

describe('framed prints', () => {
  const m: Moment = { id: '1', kind: 'wedding', title: 'आशा & "Ravi" | ❤', date: '2020-02-14', time: '21:00', place: { lat: 19.0761, lon: 72.8777 }, placeName: 'Mumbai', zone: 'Asia/Kolkata', style: 'Dusk', names: true, parts: [] };
  it('turns a poster into a code and back', () => {
    expect(readCode(posterCode(m))).toEqual({ ...m, id: '', place: { lat: 19.08, lon: 72.88 }, parts: ['print'] });
    expect(posterCode(m)).toMatch(/^[\w-]+$/);
  });
  it('still reads a code that was wrapped over lines', () => expect(readCode(posterCode(m).replace(/.{20}/g, '$&\n '))).not.toBeNull());
  it('refuses a code that was cut short or changed', () => {
    const code = posterCode(m);
    for (let i = 1; i < code.length; i++) expect(readCode(code.slice(0, i))).toBeNull();
    expect(readCode(code.slice(0, 30) + (code[30] === 'A' ? 'B' : 'A') + code.slice(31))).toBeNull();
    expect(readCode('hello')).toBeNull();
  });
  it('opens the order page with the poster kept after the #, and only once orders are open', () => {
    expect(pageFor('A4', 'abc', true)).toBe('https://unite.vittesh.com/order?size=A4#abc');
    expect(pageFor('A4', 'abc', false)).toBeNull();
  });
  it('knows every look a poster can have', () => expect(LOOKS).toEqual(Object.keys(STYLES)));
  it('refuses a night that can’t be drawn', () => {
    expect(nightFrom(posterCode(m))).not.toBeNull();
    for (const bad of [{ date: '2020-14-44' }, { time: 'nine' }, { zone: 'Mars/Base' }]) expect(nightFrom(posterCode({ ...m, ...bad }))).toBeNull();
  });
  it('leaves the downloaded print as it was', () => expect(dropFor(PRINT.height / PRINT.width)).toBeCloseTo(0));
});

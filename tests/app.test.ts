import { afterEach, describe, expect, it, vi } from 'vitest';
import { bestViewing } from '../src/astro/night';
import { bodyDirection, moonInfo, sunAltitude } from '../src/astro/ephemeris';
import { goBack, pushBack } from '../src/lib/back';
import { restore } from '../src/lib/store';
import { catalogue, constellations, findByName, search } from '../src/sky/catalogue';

const mumbai = { lat: 19.076, lon: 72.8777 };

describe('catalogue', () => {
  it('is in English, with no gaps', () => {
    expect(catalogue.filter((o) => !o.name || /amas|nébuleuse|galaxie|étoile/i.test(`${o.name} ${o.type}`))).toEqual([]);
    expect(findByName('M4')!.ra).toBeCloseTo(245.9, 0);
  });
  it('gives every constellation a distinct name', () => {
    const names = constellations.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
  });
  it('finds things by any reasonable spelling', () => {
    expect(search('sat')[0].name).toBe('Saturn');
    expect(search('bootes')[0].name).toBe('Boötes');
    expect(search('m31')[0].name).toBe('Andromeda Galaxy (M31)');
    expect(search('big dipper')[0].name).toBe('Ursa Major');
    expect(search('  ')).toEqual([]);
    expect(search('zzzz')).toEqual([]);
  });
});

describe('saved state', () => {
  it('ignores damaged or impossible data', () => {
    expect(restore('{nope').place.source).toBe('default');
    expect(restore('{"place":{"lat":400,"lon":0,"source":"manual"}}').place.source).toBe('default');
    expect(restore('{"layers":{"grid":true}}').layers).toMatchObject({ grid: true, lines: true });
  });
  it('shows clouds from the start, and leaves them off for whoever turned them off', () => {
    expect(restore(null).clouds).toBe(true);
    // Saved by an older version, where off was only how it came.
    expect(restore('{"clouds":false}').clouds).toBe(true);
    expect(restore('{"clouds":false}', true).clouds).toBe(false);
    expect(restore('{"clouds":true}', true).clouds).toBe(true);
    expect(restore('{"clouds":false,"cloudsFirst":true}').clouds).toBe(false);
    // Turned off in the old version, then the cache was cleared: once it has been read, it stays off.
    expect(restore(JSON.stringify(restore('{"clouds":false}', true))).clouds).toBe(false);
  });
  describe('from one start to the next', () => {
    afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
    const phone = (saved: Record<string, string>) => {
      const kept = Object.assign(Object.create({ getItem(this: Record<string, string>, key: string) { return this[key] ?? null; }, setItem(this: Record<string, string>, key: string, value: string) { this[key] = value; } }), saved) as Record<string, string>;
      vi.stubGlobal('localStorage', kept);
      return kept;
    };
    const start = async () => { vi.resetModules(); return (await import('../src/lib/store')).getState(); };
    it('keeps the forecast on once an update has turned it on', async () => {
      const kept = phone({ 'unite.state.v3': '{"clouds":false,"moments":[{"id":"1"}]}' });
      expect((await start()).clouds).toBe(true);
      kept['unite.live.clouds.19.1.72.9'] = '{}';
      const next = await start();
      expect(next.clouds).toBe(true);
      expect(next.moments).toHaveLength(1);
    });
    it('leaves it off for whoever turned it off, and damaged data alone', async () => {
      phone({ 'unite.state.v3': '{"clouds":false}', 'unite.live.clouds.19.1.72.9': '{}' });
      await start();
      expect((await start()).clouds).toBe(false);
      const kept = phone({ 'unite.state.v3': '{nope' });
      await start();
      expect(kept['unite.state.v3']).toBe('{nope');
    });
  });
});

describe('navigation', () => {
  it('closes the newest layer first and skips released ones', () => {
    const closed: string[] = [];
    pushBack(() => closed.push('panel'));
    const release = pushBack(() => closed.push('gone'));
    pushBack(() => closed.push('sheet'));
    release();
    expect([goBack(), goBack(), goBack()]).toEqual([true, true, false]);
    expect(closed).toEqual(['sheet', 'panel']);
  });
});

describe('events', () => {
  it('opens the sky when the target is up and it is dark', () => {
    const noonEvent = new Date('2026-12-27T07:00:00Z');
    const time = bestViewing(noonEvent, mumbai, (at) => bodyDirection('Jupiter', at, mumbai));
    expect(sunAltitude(time, mumbai)).toBeLessThan(-6);
    expect(bodyDirection('Jupiter', time, mumbai).alt).toBeGreaterThan(30);
  });
});

describe('Android widget formula', () => {
  it('stays within 1% of the app', () => {
    // Mirrors MoonPhase.forDate in the Android project.
    const rad = Math.PI / 180;
    const widget = (ms: number) => {
      const t = (ms / 86_400_000 + 2440587.5 - 2451545) / 36525;
      const d = 297.8501921 + 445267.1114034 * t;
      const sun = (357.5291092 + 35999.0502909 * t) * rad;
      const moon = (134.9633964 + 477198.8675055 * t) * rad;
      const e = d * rad;
      const angle = d + 6.289 * Math.sin(moon) - 2.1 * Math.sin(sun) + 1.274 * Math.sin(2 * e - moon)
        + 0.658 * Math.sin(2 * e) + 0.214 * Math.sin(2 * moon) + 0.11 * Math.sin(e);
      return (1 - Math.cos(angle * rad)) / 2;
    };
    for (let day = 0; day < 400; day += 1) {
      const ms = Date.UTC(2026, 11, 1) + day * 86_400_000;
      expect(Math.abs(widget(ms) - moonInfo(new Date(ms)).lit)).toBeLessThan(0.01);
    }
  });
});

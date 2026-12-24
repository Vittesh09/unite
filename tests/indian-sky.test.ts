import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('window', { matchMedia: () => ({ matches: false, addEventListener: () => {} }), addEventListener: () => {} });
const { SIGNS } = await import('../src/indian/art');
const { standing, toward } = await import('../src/indian/scene');
const { STORIES } = await import('../src/indian/stories');
const { moonNakshatra, NAKSHATRAS } = await import('../src/pro/nakshatra');
const { findByName } = await import('../src/sky/catalogue');
const stories = (await import('../src/data/sky-stories.json')).default;

describe('the Indian sky', () => {
  it('has a sign for every nakshatra', () => { expect(SIGNS).toHaveLength(NAKSHATRAS.length); });

  it('tells its stories over stars the map has', () => {
    const named = STORIES.flatMap((s) => [s.sky, ...s.beats.flatMap((b) => b.layers.flatMap((l) => {
      switch (l.kind) {
        case 'lines': return l.joins.flat();
        case 'glow': return l.stars;
        case 'names': return l.of.map(([spot]) => spot);
        case 'figure': case 'moon': return [l.at];
        case 'arrow': return [l.from, l.to];
        default: return [];
      }
    }))]).filter((spot) => typeof spot === 'string');
    expect(named.filter((n) => !findByName(n))).toEqual([]);
  });

  it('has a story to watch for each one that can be read, and keeps every sentence short', () => {
    expect(STORIES.map((s) => s.sky).sort()).toEqual(stories.map((s) => s.sky).sort());
    for (const s of STORIES) { expect(s.beats[s.cover]).toBeDefined(); for (const b of s.beats) expect(b.say.split(' ').length).toBeLessThanOrEqual(16); }
  });

  it('puts stars at their true height above the ground', () => {
    const height = (lat: number, lst: number, star: string) => { const { zenith } = standing(lat, lst, 180, 0, 50); const s = findByName(star)!; const v = toward([s.ra, s.dec]); return Math.asin(v[0] * zenith[0] + v[1] * zenith[1] + v[2] * zenith[2]) * 180 / Math.PI; };
    // The Pole Star stands as high as the latitude, and Canopus peaks low in the south from the Vindhyas.
    expect(height(25, 38, 'Polaris')).toBeCloseTo(25.7, 0);
    expect(height(23, 96, 'Canopus')).toBeCloseTo(14.3, 0);
  });

  it('follows the Moon through all 27 in a month', () => {
    const seen = new Set<number>();
    let at = new Date('2026-12-24T07:00:00Z');
    for (let i = 0; i < 27; i += 1) { const { index, until } = moonNakshatra(at); seen.add(index); at = new Date(until.getTime() + 1000); }
    expect(seen.size).toBe(27);
    expect((at.getTime() - Date.parse('2026-12-24T07:00:00Z')) / 86_400_000).toBeLessThan(28);
  });
});

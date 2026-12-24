import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pictureFor } from '../src/space/news-pictures';

const named = (title: string) => pictureFor({ title, url: 'https://example.com/a' }).replace(/^images\/news\/|\.webp$/g, '');

describe('pictures for stories without one', () => {
  it('suit what the headline is about', () => {
    expect(named('SpaceX Starship lifts off on its next test')).toBe('launch');
    expect(named('Chandrayaan-4 passes its design review')).toBe('moon');
    expect(named('NASA’s Perseverance rover finds new rocks')).toBe('mars');
    expect(named('Crew returns from the International Space Station')).toBe('orbit');
    expect(named('Webb sees a galaxy from the early universe')).toBe('galaxy');
    expect(named('ISRO’s Aditya-L1 studies the solar wind')).toBe('sun');
  });

  it('are the same each time and vary between other stories', () => {
    const some = Array.from({ length: 30 }, (_, i) => pictureFor({ title: 'Agency budget approved', url: `https://example.com/${i}` }));
    expect(new Set(some).size).toBeGreaterThan(3);
    expect(pictureFor({ title: 'Agency budget approved', url: 'https://example.com/4' })).toBe(some[4]);
    expect(some.filter((p) => !existsSync(`public/${p}`))).toEqual([]);
  });

  it('are all in the app', () => {
    expect(readdirSync('public/images/news').sort()).toEqual(['galaxy', 'jupiter', 'launch', 'mars', 'moon', 'nebula', 'orbit', 'saturn', 'stars', 'sun'].map((n) => `${n}.webp`));
  });
});

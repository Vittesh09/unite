import { describe, expect, it } from 'vitest';
import { nightWords, outlook, outlooks } from '../src/pro/outlook';
import { scoreNight } from '../src/pro/planner';

const mumbai = { lat: 19.076, lon: 72.878 };
const clock = (at: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(at);
const noon = (day: string) => new Date(`${day}T06:30:00Z`);

describe('the word or two for each coming night', () => {
  it('says when it is dark, or that the Moon is in the way', () => {
    const full = noon('2026-12-23');
    const words = outlooks(full, mumbai, null).map((n) => nightWords(n, full, clock));
    expect(words).toHaveLength(14);
    expect(words[0]).toBe('Bright Moon');
    // It rises later each night after it is full, which leaves the evening dark until then.
    expect(words[3]).toMatch(/^Dark until 2[01]:/);
    expect(words[6]).toMatch(/^Dark until (2|0)/);
    expect(words[13]).toMatch(/^Dark from 19:/);
  });
  it('waits for a young Moon to set', () => {
    const now = noon('2026-12-14');
    const night = outlook(scoreNight(now, 0, mumbai), null);
    expect(nightWords(night, now, clock)).toBe(`Dark from ${clock(night.from!)}`);
    expect(+clock(night.from!).slice(0, 2)).toBeGreaterThanOrEqual(20);
  });
  it('knows when it is dark already, cloudy, or never dark', () => {
    const now = noon('2026-12-09');
    const night = outlook(scoreNight(now, 0, mumbai), null);
    expect(nightWords(night, new Date(night.from!.getTime() + 60_000), clock)).toBe('Dark now');
    expect(nightWords({ ...night, cloud: 0.9 }, now, clock)).toBe('Cloudy');
    const june = noon('2026-06-21');
    expect(nightWords(outlook(scoreNight(june, 0, { lat: 65, lon: 25 }), null), june, clock)).toBe('Never dark');
  });
});

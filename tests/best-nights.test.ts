import { describe, expect, it } from 'vitest';
import { type Outlook, bestNight, nightWords, outlook, outlooks, rateNight } from '../src/pro/outlook';
import { scoreNight } from '../src/pro/planner';

const mumbai = { lat: 19.076, lon: 72.878 };
const clock = (at: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(at);
const noon = (day: string) => new Date(`${day}T06:30:00Z`);

const HOUR = 3_600_000;
/** A night that is dark from 19:00 to 05:00, with the Moon out of the way for part of it. */
const made = (hours: number, start = 7, more: Partial<Outlook> = {}): Outlook => {
  const date = noon('2026-12-10');
  const from = new Date(+date + start * HOUR);
  const share = Math.min(1, hours / 5);
  const lit = more.lit ?? 0.9;
  const score = Math.round(10 * (share + (1 - share) * (1 - lit) ** 2));
  return { date, score, total: Math.round(score * (1 - (more.cloud ?? 0))), darkHours: hours, getsDark: true, lit, from: hours ? from : null, to: hours ? new Date(+from + hours * HOUR) : null, early: start === 7 && hours < 10, allNight: hours === 10, cloud: null, ...more };
};
const midday = noon('2026-12-10');

describe('how good a night is', () => {
  it('goes by the hours of real darkness with the Moon down', () => {
    expect([0, 1, 1.5, 2.5, 4, 10].map((hours) => rateNight(made(hours), midday))).toEqual(['Poor', 'Poor', 'Fair', 'Good', 'Great', 'Great']);
  });
  it('lets a thin Moon spoil little', () => expect(rateNight(made(2, 7, { lit: 0.05 }), midday)).toBe('Great'));
  it('is never better than good when it only gets dark after midnight', () => {
    expect(rateNight(made(5, 13), midday)).toBe('Good');
    expect(rateNight(made(5, 11), midday)).toBe('Great');
  });
  it('counts clouds once they are known', () => {
    expect([0.1, 0.4, 0.6, 0.9].map((cloud) => rateNight(made(10, 7, { cloud }), midday))).toEqual(['Great', 'Good', 'Fair', 'Poor']);
  });
  it('is poor once tonight’s dark hours are gone, and where it never gets dark', () => {
    expect(rateNight(made(3), new Date(+midday + 11 * HOUR))).toBe('Poor');
    const june = noon('2026-06-21');
    const light = outlook(scoreNight(june, 0, { lat: 65, lon: 25 }), null);
    expect([rateNight(light, june), nightWords(light, june, clock)]).toEqual(['Poor', 'Never fully dark']);
  });
  it('follows the real Moon from full to new', () => {
    const full = noon('2026-12-23');
    const nights = outlooks(full, mumbai, null);
    const ratings = nights.map((n) => rateNight(n, full));
    expect(ratings[0]).toBe('Poor');
    expect(ratings.indexOf('Fair')).toBeLessThan(ratings.indexOf('Good'));
    expect(ratings.indexOf('Good')).toBeLessThan(ratings.indexOf('Great'));
    expect(ratings[13]).toBe('Great');
    expect(rateNight(nights[bestNight(nights, full)!], full)).toBe('Great');
  });
});

describe('why, in a few words', () => {
  it('says when the Moon is out of the way', () => {
    const full = noon('2026-12-23');
    const words = outlooks(full, mumbai, null).map((n) => nightWords(n, full, clock));
    expect(words[0]).toBe('Bright Moon all night');
    expect(words[3]).toMatch(/^No Moon until 2[01]:/);
    expect(nightWords(made(5, 13), midday, clock)).toBe('No Moon after 01:00');
    expect(nightWords(made(10), midday, clock)).toBe('No Moon all night');
    expect(nightWords(made(5, 9), new Date(+midday + 10 * HOUR), clock)).toBe('No Moon now');
  });
  it('says when clouds are the reason', () => {
    expect(nightWords(made(10, 7, { cloud: 0.9 }), midday, clock)).toBe('Cloudy');
    expect(nightWords(made(10, 7, { cloud: 0.5 }), midday, clock)).toBe('Some cloud');
  });
});

describe('the best night', () => {
  it('is the first of the best, and none when all are poor', () => {
    expect(bestNight([made(1), made(10), made(10)], midday)).toBe(1);
    expect(bestNight([made(5, 13), made(5)], midday)).toBe(1);
    expect(bestNight([made(0), made(0.5)], midday)).toBeNull();
  });
});

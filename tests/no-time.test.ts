import { describe, expect, it } from 'vitest';
import { moonInfo } from '../src/astro/ephemeris';
import { timeIn } from '../src/lib/cities';
import { asPoster, asTime, KINDS, type Moment } from '../src/pro/moments';
import { birthStar } from '../src/pro/nakshatra';
import { nightFacts } from '../src/pro/night-facts';
import { posterCode, readCode } from '../src/pro/orders';
import { moonWords, posterDay } from '../src/pro/poster';
import { moonThatDay } from '../src/pro/whole-day';

const india = 'Asia/Kolkata';
const night: Moment = { id: 'a', kind: 'met', title: '', date: '2019-02-14', time: '21:00', timeSet: true, place: { lat: 19.08, lon: 72.88 }, placeName: 'Mumbai', zone: india, style: 'Midnight', names: false };
const { timeSet: _set, ...older } = night;

describe('a poster for a night whose time is not known', () => {
  it('prints the day and no clock time, on new, older and ordered Moments', () => {
    for (const m of [{ ...older, noTime: true }, older]) for (const kind of ['met', 'wedding', 'baby', 'other'] as const) {
      for (const poster of [asPoster({ ...m, kind }), asPoster(readCode(posterCode({ ...m, kind }))!)]) {
        expect(posterDay(poster)).toBe('Thursday, 14 February 2019');
        expect(moonWords(poster)).not.toMatch(/quarter\.|Name sound/);
      }
    }
  });
  it('still prints a time somebody gave', () => {
    expect(posterDay(asPoster(night))).toMatch(/2019 at 9:00/);
    expect(posterDay(asPoster(readCode(posterCode(night))!))).toMatch(/2019 at 9:00/);
    expect(posterDay(asPoster({ ...older, time: '19:40' }))).toMatch(/at 7:40/);
    expect(posterDay(asPoster({ ...older, time: '00:00' }))).toMatch(/at 12:00/);
  });
  it('follows a time that is changed later, and one that is taken away', () => {
    const later = asPoster({ ...night, ...asTime('04:15') });
    expect(posterDay(later)).toMatch(/at 4:15/);
    expect(later.date.getTime()).toBe(timeIn(india, '2019-02-14', '04:15').getTime());
    expect(later.lagna).not.toBe(asPoster(night).lagna);
    const gone = asPoster({ ...night, ...asTime('') });
    expect([posterDay(gone), gone.lagna]).toEqual(['Thursday, 14 February 2019', undefined]);
    expect(posterDay(asPoster({ ...older, noTime: true, ...asTime('21:00') }))).toMatch(/at 9:00/);
  });
  it('changes nothing about how a Moment is kept', () => {
    expect(readCode(posterCode(older))).toMatchObject({ time: '21:00', date: '2019-02-14' });
    expect(Object.keys(KINDS)).toHaveLength(4);
  });
});

describe('what holds for the Moon all day', () => {
  it('names only what is true at every hour of that day', () => {
    let [stars, percents] = [0, 0];
    for (const zone of [india, 'America/New_York', 'Pacific/Auckland']) for (let i = 0; i < 366; i += 1) {
      const date = new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
      const next = new Date(Date.UTC(2024, 0, 2 + i)).toISOString().slice(0, 10);
      const [start, end] = [timeIn(zone, date, '00:00').getTime(), timeIn(zone, next, '00:00').getTime()];
      const hours = Array.from({ length: Math.round((end - start) / 3_600_000) }, (_, hour) => new Date(start + hour * 3_600_000));
      const { phase, nakshatras } = moonThatDay(date, zone);
      const seen = new Set(hours.map((at) => birthStar(at).nakshatra.name));
      for (const name of seen) expect(nakshatras.map((n) => n.name)).toContain(name);
      if (nakshatras.length === 1) stars += 1;
      const lit = /(\d+)% lit/.exec(phase)?.[1];
      if (lit) { percents += 1; for (const at of hours) expect(Math.abs(moonInfo(at).lit * 100 - +lit)).toBeLessThan(0.75); }
      const angles = [start, end - 1].map((at) => moonInfo(new Date(at)).angle);
      const turns = Math.floor(angles[0] / 90) !== Math.floor(angles[1] / 90);
      expect(/^(New|Full|First|Last)/.test(phase), `${zone} ${date} ${phase}`).toBe(turns);
    }
    expect(stars).toBeGreaterThan(0);
    expect(percents).toBeGreaterThan(0);
  });
  it('says the same on the page as on the poster', () => {
    const facts = Object.fromEntries(nightFacts({ ...older, noTime: true }).facts);
    expect(moonWords(asPoster(older)).startsWith(facts.Moon)).toBe(true);
    expect(facts.Moon).not.toMatch(/%/);
  });
});

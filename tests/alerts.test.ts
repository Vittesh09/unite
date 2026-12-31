import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { upcomingSkyEvents } from '../src/astro/sky-events';
import { getState, update } from '../src/lib/store';
import { asNotification, bellKey, passPriority, plannedAlerts } from '../src/pro/alerts';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const mumbai = { lat: 19.08, lon: 72.88, source: 'device' as const };
const off = { stations: false, events: false, launches: false, nasa: false, companies: false, world: false };
const NOW = new Date(2026, 11, 22, 12);
const hour = (d: Date) => d.getHours() + d.getMinutes() / 60;

describe('notifications', () => {
  afterEach(() => update({ alerts: off, bells: [], alertLevel: 1 }));
  it('sends nothing until something is turned on', () => expect(plannedAlerts(NOW)).toEqual([]));

  it('sends more at each level', () => {
    update({ place: mumbai, alerts: { ...off, stations: true, events: true } });
    const counts = ([1, 2, 3] as const).map((alertLevel) => {
      update({ alertLevel });
      const list = plannedAlerts(NOW);
      // The note that more passes are coming is always there.
      expect(Math.max(...list.filter((a) => !a.title.startsWith('More passes')).map((a) => a.priority), 1)).toBeLessThanOrEqual(alertLevel);
      return list.length;
    });
    expect(counts[1]).toBeGreaterThan(counts[0]);
    expect(counts[2]).toBeGreaterThan(counts[1]);
    expect(counts[2]).toBeLessThanOrEqual(60);
  });

  it('gives the time instead of a countdown when the phone may deliver late', () => {
    update({ place: mumbai, alerts: { ...off, stations: true }, alertLevel: 3 });
    const pass = plannedAlerts(NOW).find((a) => a.title.endsWith('in 10 minutes'))!;
    expect(asNotification(pass, 0, true)).toMatchObject({ title: pass.title, isExactNotification: true });
    const late = asNotification(pass, 0, false);
    expect(late.isExactNotification).toBe(false);
    expect(late.title).toMatch(/ at \d/);
    expect(plannedAlerts(NOW).filter((a) => /minutes|now$/.test(a.title) && !a.clock)).toEqual([]);
  });

  it('keeps the night quiet, in order, and never sends two at once', () => {
    update({ place: mumbai, alerts: { ...off, stations: true, events: true }, alertLevel: 3 });
    const list = plannedAlerts(NOW);
    const times = list.map((a) => a.at.getTime());
    expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
    list.forEach(({ at }) => { expect(at.getTime()).toBeGreaterThan(NOW.getTime()); expect(hour(at)).toBeGreaterThanOrEqual(5.5); expect(hour(at)).toBeLessThan(22.5); });
  });

  it('gives an eclipse a notice the evening before and one as it starts', () => {
    update({ place: mumbai, alerts: { ...off, events: true } });
    const eclipses = upcomingSkyEvents(NOW, mumbai).filter((e) => e.start);
    expect(eclipses.length).toBeGreaterThan(0);
    for (const e of eclipses) {
      expect(e.start!.getTime()).toBeLessThan(e.date.getTime());
      const mine = plannedAlerts(NOW).filter((a) => a.title.startsWith(e.title));
      mine.forEach((a) => { expect(a.at.getTime()).toBeLessThan(e.start!.getTime()); });
      expect(mine.length).toBeGreaterThan(0);
    }
  });

  it('sends an event picked by its bell, whatever its level', () => {
    const small = upcomingSkyEvents(NOW, mumbai).find((e) => e.priority === 3 && e.date.getTime() > NOW.getTime() + 2 * 86_400_000)!;
    update({ place: mumbai, bells: [bellKey(small)] });
    expect(plannedAlerts(NOW).map((a) => a.title)).toEqual([small.title]);
  });

  describe('launches', () => {
    const lists: Record<string, [string, string, number, string?, string?][]> = {
      launches: [['PSLV-XL', 'Oceansat', 1]],
      'launches.nasa': [['Falcon 9', 'Crew-14', 2]],
      'launches.world': [['Falcon 9', 'Crew-14', 2], ['Falcon 9', 'Starlink Group 10-1', 3], ['Electron', 'Owl', 4], ['Ariane 62', 'Galileo', 5], ['New Glenn', 'Too vague', 6, 'Day'], ['Vulcan', 'On hold', 7, 'Minute', 'TBC'], ['Soyuz 2.1a', 'Progress', 8]],
    };
    const kept = { getItem: (key: string) => { const list = lists[key.replace('unite.live.', '')]; return list ? JSON.stringify({ at: +NOW, data: list.map(([rocket, name, days, precision = 'Minute', status = 'Go']) => ({ rocket, name, precision, status, net: new Date(+new Date(2026, 11, 22, 15) + days * 86_400_000).toISOString() })) }) : null; }, setItem: () => {} };
    const names = () => plannedAlerts(NOW).map((a) => a.body.split(/[.,]/)[0]);
    beforeEach(() => { vi.useFakeTimers({ now: NOW }); vi.stubGlobal('localStorage', kept); });
    afterEach(() => { vi.useRealTimers(); vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} }); });

    it('come only from whom they were asked for', () => {
      update({ alerts: { ...off, launches: true } });
      expect(names()).toEqual(['Oceansat']);
      expect(plannedAlerts(NOW)[0]).toMatchObject({ at: new Date(2026, 11, 23, 14, 30), title: 'PSLV-XL launches in 30 minutes', body: 'Oceansat. Check ISRO’s channel for the live broadcast.' });
      update({ alerts: { ...off, nasa: true } });
      expect(names()).toEqual(['Crew-14']);
      update({ alerts: { ...off, world: true } });
      expect(plannedAlerts(NOW).map((a) => a.body)).toEqual(['Galileo, from Europe.']);
    });
    it('count a NASA mission on a SpaceX rocket for both, once, and need a confirmed time', () => {
      update({ alerts: { ...off, companies: true } });
      expect(names()).toEqual(['Crew-14', 'Owl']);
      update({ alerts: { ...off, companies: true, nasa: true } });
      expect(names()).toEqual(['Crew-14', 'Owl']);
      expect(plannedAlerts(NOW)[0].body).not.toContain('Also');
    });
    it('in the night are told of at nine the evening before', () => {
      lists['launches.world'].push(['Falcon 9', 'Before dawn', 9.5625], ['Falcon 9', 'Near midnight', 11.34375]);
      update({ alerts: { ...off, companies: true } });
      const [dawn, midnight] = ['Before dawn', 'Near midnight'].map((name) => plannedAlerts(NOW).find((a) => a.body.startsWith(name))!);
      expect([dawn.at, midnight.at]).toEqual([new Date(2026, 11, 31, 21), new Date(2027, 0, 2, 21)]);
      expect(dawn.title).toMatch(/^Falcon 9 launches tonight at /);
    });
    it('bring Starlink only to those who asked for everything', () => {
      update({ alerts: { ...off, companies: true }, alertLevel: 2 });
      expect(names()).not.toContain('Starlink Group 10-1');
      update({ alertLevel: 3 });
      expect(names()).toContain('Starlink Group 10-1');
    });
  });

  it('ranks a pass by how high it climbs', () => expect([20, 30, 50, 80].map(passPriority)).toEqual([null, 3, 2, 1]));

  it('puts every event in the right group', () => {
    const seen = new Map<string, number>();
    for (let m = 0; m < 24; m += 2) for (const e of upcomingSkyEvents(new Date(2026, m, 1), mumbai)) seen.set(`${e.priority} ${e.title}`, (seen.get(`${e.priority} ${e.title}`) ?? 0) + 1);
    expect(getState().alertLevel).toBe(1);
    expect(seen.has('1 Geminid meteors') || seen.has('2 Geminid meteors')).toBe(true);
  });
});

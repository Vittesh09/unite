import { describe, expect, it } from 'vitest';
import { widgetEvents } from '../src/lib/widgets';

const mumbai = { lat: 19.08, lon: 72.88 };

describe('events for the Android widget', () => {
  it('are soonest first, still to come, and at a time they can be seen', () => {
    const now = new Date('2026-12-26T16:00:00Z');
    const events = widgetEvents(now, mumbai);
    expect(events.length).toBeGreaterThan(4);
    expect(events.map((e) => e.at)).toEqual(events.map((e) => e.at).sort((a, b) => a - b));
    expect(events[0].at).toBeGreaterThan(now.getTime() - 3_600_000);
    const [first] = events;
    expect(first).toMatchObject({ title: 'Moon close to Jupiter', art: 'Moon+Jupiter', where: 'Low in the east' });
    // 10:30 in the evening in Mumbai, once the Moon has cleared the horizon.
    expect(new Date(first.at).toISOString()).toMatch(/^2026-12-27T17:/);
  });
  it('knows every picture the widget can draw', () => {
    for (const place of [mumbai, { lat: -33.87, lon: 151.21 }, { lat: 64.15, lon: -21.94 }]) {
      for (const { art } of widgetEvents(new Date('2027-03-01T12:00:00Z'), place)) expect(art).toMatch(/^(lunar|solar|meteors|Mars|Jupiter|Saturn|Moon\+(Venus|Mars|Jupiter|Saturn))$/);
    }
  });
});

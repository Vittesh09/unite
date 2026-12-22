/** A night someone wants to keep: where and when it was, how it is dressed, and what of it has been bought. */
import type { LatLon } from '../astro/ephemeris';
import { timeIn } from '../lib/cities';
import { getState, update } from '../lib/store';
import type { Poster, StyleName } from './poster';

export type Kind = 'met' | 'wedding' | 'baby' | 'other';
export type Part = 'print' | 'video';
export interface Moment {
  id: string; kind: Kind; title: string;
  /** As the clock there showed it: 2020-02-14 and 21:00. */
  date: string; time: string;
  /** The birth time isn't known. `time` is then only when to show the sky that night. */
  noTime?: boolean;
  place: LatLon; placeName: string; zone: string;
  style: StyleName; names: boolean; parts: Part[];
}

export interface KindInfo { name: string; detail: string; ask: string; words: string; hint: string; style: StyleName; sample: [date: string, time: string] }
export const KINDS: Record<Kind, KindInfo> = {
  met: { name: 'The night we met', detail: 'Or a first date, or a yes', ask: 'Words', words: 'The night we met', hint: '', style: 'Midnight', sample: ['2019-02-14', '21:00'] },
  wedding: { name: 'Our wedding', detail: 'The sky over the two of you', ask: 'Your names', words: '', hint: 'Asha and Ravi', style: 'Dusk', sample: ['2022-12-04', '20:00'] },
  baby: { name: 'Baby’s first sky', detail: 'Birth star and name sound', ask: 'Baby’s name', words: '', hint: 'Leave empty if not chosen yet', style: 'Paper', sample: ['2025-07-19', '04:30'] },
  other: { name: 'Another night', detail: 'Any night that matters to you', ask: 'Words', words: '', hint: 'Grandfather’s village', style: 'Midnight', sample: ['1983-06-25', '22:00'] },
};

export const momentTime = (m: Moment) => timeIn(m.zone, m.date, m.time);
export const asPoster = (m: Moment): Poster => ({
  date: momentTime(m), place: m.place, placeName: m.placeName, zone: m.zone, style: m.style, names: m.names, born: m.kind === 'baby', noTime: m.noTime,
  title: m.title.trim() || (m.kind === 'baby' ? 'Hello, little one' : ''),
});

/** When a sky is shown for a birth whose time isn't known. */
export const UNKNOWN_TIME = '21:00';

/** Half a degree of give, so a night bought at home is still yours after walking down the road. */
const sameNight = (a: Moment, b: Moment) => a.kind === b.kind && a.date === b.date && a.time === b.time && !a.noTime === !b.noTime && a.zone === b.zone
  && Math.abs(a.place.lat - b.place.lat) < 0.5 && Math.abs(a.place.lon - b.place.lon) < 0.5;

/** The bought Moment for this night, if there is one. */
export const boughtFor = (m: Moment, all = getState().moments) => all.find((x) => x.id === m.id || sameNight(x, m)) ?? null;

/** Keeps a Moment, with anything newly bought added to what it had. */
export function keep(m: Moment, parts: readonly Part[] = []): Moment {
  const kept = { ...m, parts: [...new Set([...m.parts, ...parts])] };
  const { moments } = getState();
  update({ moments: moments.some((x) => x.id === m.id) ? moments.map((x) => (x.id === m.id ? kept : x)) : [kept, ...moments] });
  return kept;
}

/** A night someone wants to keep: where and when it was, how it is dressed, in the person's own words. */
import type { LatLon } from '../astro/ephemeris';
import { timeIn } from '../lib/cities';
import { getState, update } from '../lib/store';
import { lagna } from './lagna';
import { knowsTime, UNKNOWN_TIME } from './order-code';
import type { Poster, StyleName } from './poster';

export { knowsTime, UNKNOWN_TIME } from './order-code';

export type Kind = 'met' | 'wedding' | 'baby' | 'other';
export interface Moment {
  id: string; kind: Kind; title: string;
  /** As the clock there showed it: 2020-02-14 and 21:00. */
  date: string; time: string;
  /** The time isn't known. `time` is then only when to show the sky that night. */
  noTime?: boolean;
  /** Someone entered the time themselves. Older Moments don't say, and theirs may be the 9 pm that used to be filled in. */
  timeSet?: boolean;
  /** Made before the phone or the person said where they were, so `place` is only a stand-in. */
  noPlace?: boolean;
  place: LatLon; placeName: string; zone: string;
  style: StyleName; names: boolean;
}

export interface KindInfo { name: string; /** What one is called once it exists, where that differs. */ made?: string; detail: string; ask: string; words: string; hint: string; style: StyleName; sample: [date: string, time: string] }
export const KINDS: Record<Kind, KindInfo> = {
  met: { name: 'The night we met', detail: 'Or a first date, or a yes', ask: 'Words', words: 'The night we met', hint: '', style: 'Midnight', sample: ['2019-02-14', '21:00'] },
  wedding: { name: 'Our wedding', detail: 'The sky over the two of you', ask: 'Your names', words: '', hint: 'Asha and Ravi', style: 'Dusk', sample: ['2022-12-04', '20:00'] },
  baby: { name: 'Baby’s first sky', detail: 'Birth star and name sound', ask: 'Baby’s name', words: '', hint: 'Leave empty if not chosen yet', style: 'Paper', sample: ['2025-07-19', '04:30'] },
  other: { name: 'Create your own', made: 'Your moment', detail: 'Any night that matters to you', ask: 'Words', words: '', hint: 'Grandfather’s village', style: 'Midnight', sample: ['1983-06-25', '22:00'] },
};

/** What a kept night is called when it has no words of its own. */
export const madeName = (kind: Kind) => KINDS[kind].made ?? KINDS[kind].name;

/** What a time field says: a time somebody gave, or, left empty, a night whose time isn't known. */
export const asTime = (value: string): Pick<Moment, 'time' | 'timeSet' | 'noTime'> => (value ? { time: value, timeSet: true, noTime: undefined } : { time: UNKNOWN_TIME, timeSet: undefined, noTime: true });

export const momentTime = (m: Moment) => timeIn(m.zone, m.date, m.time);
/** The rising sign, when someone gave both a time and a place for it. */
const risingOf = (m: Moment) => (knowsTime(m) && !m.noPlace ? lagna(momentTime(m), m.place)?.sign : undefined);
export const asPoster = (m: Moment): Poster => ({
  date: momentTime(m), place: m.place, placeName: m.placeName, zone: m.zone, style: m.style, names: m.names, born: m.kind === 'baby', dayOnly: knowsTime(m) ? undefined : m.date, lagna: risingOf(m),
  title: m.title.trim() || (m.kind === 'baby' ? 'Hello, little one' : ''),
});

/** The day on the calendar there, with its weekday, whatever the phone's own time zone. */
export const momentDay = (m: Moment, weekday: 'long' | 'short' = 'short') =>
  new Intl.DateTimeFormat(undefined, { timeZone: 'UTC', weekday, day: 'numeric', month: weekday, year: 'numeric' }).format(new Date(`${m.date}T12:00:00Z`));

const unsure = (m: Moment) => !m.noTime && !m.timeSet;
/** Half a degree of give, so a night made at home is still yours after walking down the road. */
const sameNight = (a: Moment, b: Moment) => a.kind === b.kind && a.date === b.date && a.time === b.time && (!a.noTime === !b.noTime || unsure(a) || unsure(b)) && a.zone === b.zone && !a.noPlace === !b.noPlace
  && Math.abs(a.place.lat - b.place.lat) < 0.5 && Math.abs(a.place.lon - b.place.lon) < 0.5;

/** The kept Moment for this night, if there is one. */
export const savedFor = (m: Moment, all = getState().moments) => all.find((x) => x.id === m.id || sameNight(x, m)) ?? null;

/** Keeps a Moment on this phone, in place of an earlier copy of it. */
export function keep(m: Moment): Moment {
  const { moments } = getState();
  update({ moments: moments.some((x) => x.id === m.id) ? moments.map((x) => (x.id === m.id ? m : x)) : [m, ...moments] });
  return m;
}

/** Takes a Moment off this phone. What comes back puts it where it was. */
export function forget(id: string): () => void {
  const at = getState().moments.findIndex((m) => m.id === id);
  if (at < 0) return () => {};
  const gone = getState().moments[at];
  update({ moments: getState().moments.filter((m) => m.id !== id) });
  return () => {
    const { moments } = getState();
    if (!moments.some((m) => m.id === id)) update({ moments: [...moments.slice(0, at), gone, ...moments.slice(at)] });
  };
}

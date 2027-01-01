/** Upcoming sky events, computed on the device for the chosen place. */
import {
  AngleBetween, Body, GeoVector, SearchLocalSolarEclipse, SearchLunarEclipse, SearchMaxElongation,
  SearchMoonQuarter, NextMoonQuarter, SearchRelativeLongitude, Seasons, EclipseKind,
} from 'astronomy-engine';
import { bodyDirection, DAY_MS, HOUR_MS, moonInfo, observerAt, type BodyName, type Equatorial, type LatLon } from './ephemeris';

/** 1: worth planning an evening around. 2: good if you are outside anyway. 3: for people who want everything. */
export type Priority = 1 | 2 | 3;

export interface SkyEvent {
  id: string;
  title: string;
  detail: string;
  /** The same in a word or two, for lists. */
  short: string;
  date: Date;
  priority: Priority;
  /** When it begins, for an eclipse, whose `date` is its middle. */
  start?: Date;
  /** What to centre in Astro Walk: a body, or a meteor shower's radiant. */
  target: BodyName | (Equatorial & { name: string }) | null;
}

/** Peak dates shift by up to a day each year. Radiants and rates follow the IMO shower list. */
export const METEOR_SHOWERS = [
  { name: 'Quadrantid', month: 1, day: 3, rate: 80, ra: 230, dec: 49 },
  { name: 'Lyrid', month: 4, day: 22, rate: 18, ra: 271, dec: 34 },
  { name: 'Eta Aquariid', month: 5, day: 6, rate: 50, ra: 338, dec: -1 },
  { name: 'Perseid', month: 8, day: 12, rate: 100, ra: 48, dec: 58 },
  { name: 'Orionid', month: 10, day: 21, rate: 20, ra: 95, dec: 16 },
  { name: 'Leonid', month: 11, day: 17, rate: 10, ra: 152, dec: 22 },
  { name: 'Geminid', month: 12, day: 14, rate: 150, ra: 112, dec: 33 },
  { name: 'Ursid', month: 12, day: 22, rate: 10, ra: 217, dec: 76 },
];

const QUARTERS = ['New Moon', 'First quarter Moon', 'Full Moon', 'Last quarter Moon'];
const QUARTER_SHORT = ['Darkest nights', 'Best for craters', 'Up all night', 'Dark evenings'];
const QUARTER_DETAIL = [
  'The darkest nights of the month for faint objects.',
  'Craters stand out along the line between light and shadow.',
  'Up all night, and bright enough to hide faint stars.',
  'Rises around midnight, leaving evenings dark.',
];

function moonQuarters(from: Date, until: Date): SkyEvent[] {
  const events: SkyEvent[] = [];
  for (let q = SearchMoonQuarter(from); q.time.date < until; q = NextMoonQuarter(q)) {
    events.push({
      id: `quarter-${q.time.date.getTime()}`, title: QUARTERS[q.quarter], detail: QUARTER_DETAIL[q.quarter], short: QUARTER_SHORT[q.quarter],
      date: q.time.date, priority: 3, target: 'Moon',
    });
  }
  return events;
}

function meteorShowers(from: Date, until: Date, place: LatLon): SkyEvent[] {
  const events: SkyEvent[] = [];
  for (const year of [from.getFullYear(), from.getFullYear() + 1]) {
    for (const shower of METEOR_SHOWERS) {
      const date = new Date(year, shower.month - 1, shower.day, 23);
      const highest = 90 - Math.abs(place.lat - shower.dec);
      if (date.getTime() < from.getTime() - 12 * HOUR_MS || date > until || highest < 10) continue;
      const lit = Math.round(moonInfo(date).lit * 100);
      events.push({
        id: `shower-${shower.name}-${year}`,
        title: `${shower.name} meteors`,
        detail: `Up to ${shower.rate} an hour in ideal conditions. The Moon is ${lit}% lit.`,
        short: `Up to ${shower.rate} an hour`,
        date,
        // A bright Moon or a low radiant spoils even a strong shower.
        priority: shower.rate >= 80 && lit < 60 && highest >= 30 ? 1 : shower.rate >= 18 ? 2 : 3,
        target: { name: `${shower.name} radiant`, ra: shower.ra, dec: shower.dec },
      });
    }
  }
  return events;
}

const MEETERS = ['Venus', 'Mars', 'Jupiter', 'Saturn'] as const;
function moonMeetings(from: Date, until: Date, planets: readonly (typeof MEETERS)[number][]): SkyEvent[] {
  const step = 3 * HOUR_MS;
  const events: SkyEvent[] = [];
  for (const planet of planets) {
    const gap = (t: number) => AngleBetween(GeoVector(Body.Moon, new Date(t), true), GeoVector(Body[planet], new Date(t), true));
    let before = gap(from.getTime() - step);
    let here = gap(from.getTime());
    for (let t = from.getTime(); t < until.getTime(); t += step) {
      const after = gap(t + step);
      if (here < 5 && here <= before && here < after) {
        const date = new Date(t);
        const fromSun = AngleBetween(GeoVector(Body.Sun, date, true), GeoVector(Body[planet], date, true));
        if (fromSun > 18) {
          events.push({
            id: `meeting-${planet}-${t}`, title: `Moon close to ${planet}`,
            detail: `About ${Math.max(1, Math.round(here))}° apart. A fist at arm’s length covers 10°.`,
            short: `${Math.max(1, Math.round(here))}° apart`,
            date, priority: here < 2 ? 2 : 3, target: planet,
          });
        }
      }
      before = here;
      here = after;
    }
  }
  return events;
}

function planetMoments(from: Date, until: Date): SkyEvent[] {
  const events: SkyEvent[] = [];
  for (const planet of ['Mars', 'Jupiter', 'Saturn'] as const) {
    const date = SearchRelativeLongitude(Body[planet], 0, from).date;
    if (date < until) {
      events.push({
        id: `opposition-${planet}`, title: `${planet} at its best`,
        detail: 'Opposite the Sun, so it is brightest and up all night.', short: 'Brightest', date,
        // Mars does this only every other year.
        priority: planet === 'Mars' ? 1 : 2, target: planet,
      });
    }
  }
  for (const planet of ['Mercury', 'Venus'] as const) {
    const max = SearchMaxElongation(Body[planet], from);
    if (max.time.date < until) {
      const when = max.visibility === 'evening' ? 'after sunset, in the west' : 'before sunrise, in the east';
      events.push({
        id: `elongation-${planet}`, title: `Best days for ${planet}`,
        detail: `The easiest time to spot it: look ${when}.`, short: max.visibility === 'evening' ? 'After sunset' : 'Before sunrise', date: max.time.date, priority: 3, target: planet,
      });
    }
  }
  return events;
}

function seasons(from: Date, until: Date, place: LatLon): SkyEvent[] {
  return [from.getFullYear(), from.getFullYear() + 1].flatMap((year) => {
    const s = Seasons(year);
    return [
      { title: 'March equinox', date: s.mar_equinox.date }, { title: 'June solstice', date: s.jun_solstice.date },
      { title: 'September equinox', date: s.sep_equinox.date }, { title: 'December solstice', date: s.dec_solstice.date },
    ];
  }).filter(({ date }) => date >= from && date < until).map(({ title, date }) => ({
    id: `season-${date.getTime()}`, title, date, priority: 3, target: null,
    short: title.includes('equinox') ? 'Equal day and night' : title.startsWith('June') === place.lat >= 0 ? 'Shortest night' : 'Longest night',
    detail: title.includes('equinox')
      ? 'Day and night are close to equal everywhere.'
      : title.startsWith('June') === place.lat >= 0 ? 'The shortest night of the year where you are.' : 'The longest night of the year where you are.',
  }));
}

function eclipses(from: Date, place: LatLon): SkyEvent[] {
  const events: SkyEvent[] = [];
  const horizon = from.getTime() + 2 * 365 * DAY_MS;

  let lunar = SearchLunarEclipse(from);
  while (lunar.peak.date.getTime() < horizon) {
    const date = lunar.peak.date;
    if (lunar.kind !== EclipseKind.Penumbral && bodyDirection('Moon', date, place).alt > 0) {
      events.push({
        id: `lunar-${date.getTime()}`, title: `${lunar.kind === EclipseKind.Total ? 'Total' : 'Partial'} lunar eclipse`,
        detail: 'Visible from your location at its peak. Safe to watch without any filter.', short: 'Safe to watch', date, priority: 1,
        start: new Date(date.getTime() - lunar.sd_partial * 60_000), target: 'Moon',
      });
      break;
    }
    lunar = SearchLunarEclipse(new Date(date.getTime() + 10 * DAY_MS));
  }

  const solar = SearchLocalSolarEclipse(from, observerAt(place));
  if (solar.peak.time.date.getTime() < horizon && solar.peak.altitude > 0) {
    const kind = solar.kind === EclipseKind.Total ? 'Total' : solar.kind === EclipseKind.Annular ? 'Annular' : 'Partial';
    events.push({
      id: `solar-${solar.peak.time.date.getTime()}`, title: `${kind} solar eclipse`,
      detail: `${Math.round(solar.obscuration * 100)}% of the Sun covered from your location. Only look with certified eclipse glasses.`,
      short: `${Math.round(solar.obscuration * 100)}% covered`,
      date: solar.peak.time.date, priority: solar.obscuration >= 0.1 ? 1 : 2, start: solar.partial_begin.time.date, target: 'Sun',
    });
  }
  return events;
}

export function upcomingSkyEvents(from: Date, place: LatLon, days = 60): SkyEvent[] {
  return inOrder(skyEventParts(from, place, days).map((part) => part()));
}

const inOrder = (parts: SkyEvent[][]) => parts.flat().sort((a, b) => a.date.getTime() - b.date.getTime());

/** The same work in pieces, so that a page can keep moving in between. */
function skyEventParts(from: Date, place: LatLon, days: number): (() => SkyEvent[])[] {
  const until = new Date(from.getTime() + days * DAY_MS);
  return [
    () => moonQuarters(from, until), () => meteorShowers(from, until, place), ...MEETERS.map((planet) => () => moonMeetings(from, until, [planet])),
    () => planetMoments(from, until), () => seasons(from, until, place), () => eclipses(from, place),
  ];
}

/** Worth going out for: the good ones, and every full Moon. */
export const worthGoingOut = (e: SkyEvent) => e.priority < 3 || e.title === 'Full Moon';

/** The same events, with a pause after each piece of the work. */
export async function skyEventsGently(from: Date, place: LatLon, pause: () => Promise<void>, days = 60): Promise<SkyEvent[]> {
  const found: SkyEvent[][] = [];
  for (const part of skyEventParts(from, place, days)) { found.push(part()); await pause(); }
  return inOrder(found);
}

/** Everything the Tonight screen needs to know about one night, sunset to sunrise. */
import { Body, SearchAltitude, SearchRiseSet } from 'astronomy-engine';
import {
  bodyDirection, DAY_MS, HOUR_MS, moonInfo, observerAt, sunAltitude,
  type BodyName, type Direction, type LatLon, type MoonInfo,
} from './ephemeris';

const STEP_MS = 10 * 60_000;
const NAKED_EYE_PLANETS: BodyName[] = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
/** Below this a planet is lost in haze and rooftops. */
const USEFUL_ALTITUDE = 8;

export interface Interval { start: Date; end: Date }
export interface BodyTrack {
  name: BodyName;
  samples: Direction[];
  /** Highest usable moment while the sky is dark enough to see it. */
  best: (Direction & { time: Date }) | null;
}
export interface NightPlan {
  start: Date;
  end: Date;
  sunset: Date | null;
  sunrise: Date | null;
  /** Sun more than 18° below the horizon. Null in high-latitude summers. */
  dark: Interval | null;
  /** The longest stretch of `dark` with the Moon down. */
  moonless: Interval | null;
  times: Date[];
  sun: number[];
  moon: MoonInfo;
  /** Moon first, then the planets worth looking for, in the order they are best placed. */
  tracks: BodyTrack[];
  headline: string;
}

/** The moment nearest to `event` when a target stands highest in a dark sky, or `event` if it never does. */
export function bestViewing(event: Date, place: LatLon, direction: (time: Date) => Direction): Date {
  let best = event;
  let highest = 0;
  const from = noonBefore(event, 0, place).getTime();
  for (let t = from; t < from + DAY_MS; t += 1.5 * STEP_MS) {
    const time = new Date(t);
    if (sunAltitude(time, place) > -6) continue;
    const { alt } = direction(time);
    if (alt > highest) [highest, best] = [alt, time];
  }
  return best;
}

/** Local noon that begins the night belonging to `now` plus `offset` days. */
export function noonBefore(now: Date, offset: number, place: LatLon): Date {
  const noon = new Date(now);
  noon.setHours(12, 0, 0, 0);
  // Before sunrise the current night is still last evening's.
  if (now < noon && sunAltitude(now, place) < 0) noon.setDate(noon.getDate() - 1);
  noon.setDate(noon.getDate() + offset);
  return noon;
}

export function darkInterval(sunset: Date, sunrise: Date, place: LatLon): Interval | null {
  const observer = observerAt(place);
  const days = (sunrise.getTime() - sunset.getTime()) / DAY_MS;
  const dusk = SearchAltitude(Body.Sun, observer, -1, sunset, days, -18);
  if (!dusk) return null;
  const dawn = SearchAltitude(Body.Sun, observer, +1, dusk, days, -18);
  return dawn ? { start: dusk.date, end: dawn.date } : null;
}

export function longestMoonless(dark: Interval, place: LatLon): Interval | null {
  const observer = observerAt(place);
  let best: Interval | null = null;
  let cursor = dark.start;
  let up = bodyDirection('Moon', new Date(cursor.getTime() + 60_000), place).alt > -0.3;
  while (cursor < dark.end) {
    const next = SearchRiseSet(Body.Moon, observer, up ? -1 : +1, cursor, 1.1)?.date ?? dark.end;
    const end = next < dark.end ? next : dark.end;
    if (!up && (!best || end.getTime() - cursor.getTime() > best.end.getTime() - best.start.getTime())) {
      best = { start: cursor, end };
    }
    cursor = new Date(end.getTime() + 60_000);
    up = !up;
  }
  return best && best.end.getTime() - best.start.getTime() > 15 * 60_000 ? best : null;
}

function trackOf(name: BodyName, times: Date[], sun: number[], place: LatLon): BodyTrack {
  const samples = times.map((time) => bodyDirection(name, time, place));
  let best: BodyTrack['best'] = null;
  samples.forEach((sample, i) => {
    if (sun[i] < -6 && sample.alt >= USEFUL_ALTITUDE && (!best || sample.alt > best.alt)) {
      best = { ...sample, time: times[i] };
    }
  });
  return { name, samples, best };
}

export function headlineFor(dark: Interval | null, moonless: Interval | null, lit: number): string {
  if (!dark) return 'No full darkness';
  const share = moonless
    ? (moonless.end.getTime() - moonless.start.getTime()) / (dark.end.getTime() - dark.start.getTime())
    : 0;
  if (share > 0.7) return 'Dark sky';
  if (lit < 0.2) return 'Thin Moon';
  if (moonless && share > 0.15) {
    return moonless.start.getTime() - dark.start.getTime() < 5 * 60_000
      ? 'Dark, then Moon'
      : 'Moon, then dark';
  }
  return lit > 0.6 ? 'Bright Moon' : 'Moonlit';
}

/**
 * When the Moon that belongs to a night comes up and when it goes down again.
 * One that rises before sunrise counts. Otherwise it is the one already on its way at noon, which was up before the evening.
 */
export function moonOfNight({ start, end }: Pick<NightPlan, 'start' | 'end'>, place: LatLon): { rise: Date | null; set: Date | null } {
  const observer = observerAt(place);
  // Counted from the sunset, so it also holds for a place far from the phone's own time zone.
  const noon = new Date(start.getTime() - 5.5 * HOUR_MS);
  const next = SearchRiseSet(Body.Moon, observer, +1, noon, 1.1)?.date ?? null;
  const rise = next && next.getTime() < end.getTime() - HOUR_MS / 2 ? next : SearchRiseSet(Body.Moon, observer, +1, noon, -1.1)?.date ?? next;
  return {
    rise,
    set: SearchRiseSet(Body.Moon, observer, -1, rise ?? noon, 1.1)?.date ?? null,
  };
}

export function planNight(now: Date, offset: number, place: LatLon): NightPlan {
  const observer = observerAt(place);
  const noon = noonBefore(now, offset, place);
  const sunset = SearchRiseSet(Body.Sun, observer, -1, noon, 1)?.date ?? null;
  const sunrise = SearchRiseSet(Body.Sun, observer, +1, sunset ?? noon, 1)?.date ?? null;

  // Polar day and polar night have no sunset, so show a plain 12-hour evening instead.
  const start = new Date((sunset ?? new Date(noon.getTime() + 6 * HOUR_MS)).getTime() - 30 * 60_000);
  const end = new Date((sunset && sunrise ? sunrise : new Date(noon.getTime() + 18 * HOUR_MS)).getTime() + 30 * 60_000);

  const times: Date[] = [];
  for (let t = start.getTime(); t < end.getTime(); t += STEP_MS) times.push(new Date(t));
  times.push(end);
  const sun = times.map((time) => sunAltitude(time, place));

  const dark = sunset && sunrise
    ? darkInterval(sunset, sunrise, place)
    : sun.every((alt) => alt < -18) ? { start, end } : null;
  const moonless = dark && longestMoonless(dark, place);
  const moon = moonInfo(offset === 0 && now > start && now < end ? now : new Date((start.getTime() + end.getTime()) / 2));

  const planets = NAKED_EYE_PLANETS
    .map((name) => trackOf(name, times, sun, place))
    .filter((track) => track.best)
    .sort((a, b) => a.best!.time.getTime() - b.best!.time.getTime());

  return {
    start, end, sunset, sunrise, dark, moonless, times, sun, moon,
    tracks: [trackOf('Moon', times, sun, place), ...planets],
    headline: headlineFor(dark, moonless, moon.lit),
  };
}

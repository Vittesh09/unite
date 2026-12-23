/** Which nights are darkest, and what a telescope will show on them. */
import { Body, SearchRiseSet } from 'astronomy-engine';
import { darkInterval, longestMoonless, noonBefore } from '../astro/night';
import { fixedDirection, HOUR_MS, moonInfo, observerAt, type Direction, type LatLon } from '../astro/ephemeris';
import { deepSky, type SkyObject } from '../sky/catalogue';

export interface NightScore { date: Date; score: number; darkHours: number; /** The Sun gets low enough for a dark sky at all. */ getsDark: boolean; lit: number; from: Date | null; to: Date | null; /** Dark first, until the Moon rises. */ early: boolean; /** The Moon stays out of the way from dusk to dawn. */ allNight: boolean }

/** 0 to 10 from darkness and moonlight. Clouds are not known, so callers must say so. */
export function scoreNight(now: Date, offset: number, place: LatLon): NightScore {
  const noon = noonBefore(now, offset, place);
  const observer = observerAt(place);
  const sunset = SearchRiseSet(Body.Sun, observer, -1, noon, 1)?.date;
  const sunrise = sunset && SearchRiseSet(Body.Sun, observer, +1, sunset, 1)?.date;
  const dark = sunset && sunrise ? darkInterval(sunset, sunrise, place) : null;
  if (!dark) return { date: noon, score: 0, darkHours: 0, getsDark: false, lit: 0, from: null, to: null, early: false, allNight: false };
  const { lit } = moonInfo(new Date((dark.start.getTime() + dark.end.getTime()) / 2));
  const free = longestMoonless(dark, place);
  const hours = (i: { start: Date; end: Date } | null) => (i ? (i.end.getTime() - i.start.getTime()) / HOUR_MS : 0);
  const darkHours = hours(free);
  // A thin Moon spoils little; a full one hides all but the bright stars. Five clear dark hours is a full night out.
  const share = Math.min(1, darkHours / Math.min(5, hours(dark)));
  const score = Math.round(10 * (share + (1 - share) * (1 - lit) ** 2));
  return { date: noon, score, darkHours, getsDark: true, lit, from: free?.start ?? null, to: free?.end ?? null, early: !!free && +free.start === +dark.start && free.end < dark.end, allNight: !!free && +free.start === +dark.start && +free.end === +dark.end };
}

export interface Telescope { aperture: number; focal: number; eyepiece: number; apparent: number }

export function optics({ aperture, focal, eyepiece, apparent }: Telescope) {
  const power = focal / eyepiece;
  return {
    power,
    /** Width of sky in view, in degrees. */
    field: apparent / power,
    /** Faintest star under a dark sky. */
    limit: 2.7 + 5 * Math.log10(aperture),
    exitPupil: aperture / power,
    tooMuch: power > aperture * 2,
  };
}

/** Deep-sky objects that are high, bright enough and fit the view, best first. */
export function targetsFor(scope: Telescope, date: Date, place: LatLon, count = 12): (Direction & { object: SkyObject })[] {
  const { field, limit } = optics(scope);
  return deepSky
    .map((object) => ({ object, ...fixedDirection(object, date, place) }))
    // Spread-out light is harder to see than a star's, so stay well inside the limit.
    .filter(({ object, alt }) => alt > 30 && object.mag! < limit - 3 && object.size! / 60 < field * 1.2)
    .sort((a, b) => a.object.mag! - b.object.mag!)
    .slice(0, count);
}

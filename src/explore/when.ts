/** When something in the far sky can be seen, for one place. */
import { bestViewing, noonBefore } from '../astro/night';
import { bodyDirection, horizonFrame, isBodyName, sunAltitude, type Equatorial, type LatLon } from '../astro/ephemeris';
import { compassPoint, formatTime } from '../lib/format';

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const STEP_MS = 20 * 60_000;
/** Below this, haze and rooftops get in the way. */
const USEFUL = 15;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The highest it ever gets from here. */
export const highestEver = (dec: number, lat: number) => 90 - Math.abs(lat - dec);

/** The months when it stands highest at about nine in the evening. The Sun is at 0 hours in late March, so nine then is 9 hours. */
export function bestMonths(ra: number): string {
  const day = (80 + (ra / 15 - 9) * 365.25 / 24 + 731) % 365.25;
  const month = (d: number) => MONTHS[new Date(Date.UTC(2025, 0, 1 + ((d + 365.25) % 365.25))).getUTCMonth()];
  return `${month(day - 45)} to ${month(day + 45)}`;
}

export const BEST = 'Best months';
/** Those months, or why there are none from this far north or south. */
export function bestHere(months: string, dec: number, lat: number): string {
  const most = highestEver(dec, lat);
  return most < 5 ? 'None from here' : most < USEFUL ? 'Low all year' : months;
}

interface Moment { time: Date; up: [number, number, number] }
let kept: { key: string; moments: Moment[] } | null = null;
/** The dark hours still to come tonight, and which way is up in each. Worked out once, then used for every object. */
function darkHours(now: Date, place: LatLon): Moment[] {
  const key = `${Math.floor(now.getTime() / STEP_MS)} ${place.lat} ${place.lon}`;
  if (kept?.key === key) return kept.moments;
  const from = noonBefore(now, 0, place).getTime();
  const moments: Moment[] = [];
  for (let t = Math.max(from, now.getTime() - STEP_MS); t < from + DAY_MS; t += STEP_MS) {
    const time = new Date(t);
    if (sunAltitude(time, place) < -9) moments.push({ time, up: horizonFrame(time, place).Z });
  }
  kept = { key, moments };
  return moments;
}

export interface Tonight { alt: number; time: Date }
/** Its highest dark moment still to come tonight, or null when it stays too low. */
export function tonight(at: Equatorial, now: Date, place: LatLon): Tonight | null {
  const [x, y, z] = [Math.cos(at.dec * RAD) * Math.cos(at.ra * RAD), Math.cos(at.dec * RAD) * Math.sin(at.ra * RAD), Math.sin(at.dec * RAD)];
  let best: Tonight | null = null;
  for (const { time, up } of darkHours(now, place)) {
    const alt = Math.asin(Math.min(1, up[0] * x + up[1] * y + up[2] * z)) / RAD;
    if (alt >= USEFUL && alt > (best?.alt ?? 0)) best = { alt, time };
  }
  return best;
}

/** One short line about seeing it from here. */
export function whenToSee(object: Equatorial & { name: string }, now: Date, place: LatLon, months = bestMonths(object.ra)): string {
  const { name } = object;
  if (name === 'Sun') return 'Never look at it directly';
  if (isBodyName(name)) {
    const time = bestViewing(now, place, (at) => bodyDirection(name, at, place));
    const { alt } = bodyDirection(name, time, place);
    if (alt < 5 || sunAltitude(time, place) > -5) return 'Not up in the dark tonight';
    if (time.getTime() >= now.getTime() - 60 * 60_000) return `Up tonight, highest at ${formatTime(time)}`;
    // Past its best is not the same as gone: it can stand well up for hours after.
    const here = bodyDirection(name, now, place);
    if (here.alt < 5 || sunAltitude(now, place) > -5) return 'Up earlier tonight';
    return here.alt > 75 ? 'Up now, overhead' : `Up now, in the ${compassPoint(here.az)}`;
  }
  const most = highestEver(object.dec, place.lat);
  if (most <= 1) return 'Never rises where you are';
  if (most < USEFUL) return 'Always very low where you are';
  const seen = tonight(object, now, place);
  return seen ? `Up tonight, highest at ${formatTime(seen.time)}` : `Not up tonight. Best ${months}.`;
}

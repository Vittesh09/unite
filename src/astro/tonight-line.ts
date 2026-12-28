/** One true, short sentence about the sky over a place, for the top of Home. */
import {
  bodyDirection, bodyMagnitude, bodyPassage, constellationAt, bodyEquatorial, DAY_MS, fixedDirection, moonInfo, sunAltitude,
  type BodyName, type Direction, type Equatorial, type LatLon,
} from './ephemeris';
import { noonBefore } from './night';

const MINUTE = 60_000;
const RAD = Math.PI / 180;

export interface TonightLine {
  /** What the sentence is about: this very moment, later tonight, or another night. Null when it never gets dark. */
  time: Date | null;
  live: boolean;
  /** The sentence names its own time, as when the Moon rises. */
  timed: boolean;
  title: string;
  /** Where to look, when that fits a few words. */
  where: string;
}

const POINTS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const point = (az: number) => POINTS[Math.round(((az % 360) + 360) % 360 / 45) % 8];
export const whereIs = ({ alt, az }: Direction) => (alt >= 65 ? 'Almost overhead' : alt >= 35 ? `High in the ${point(az)}` : alt >= 18 ? `In the ${point(az)}` : `Low in the ${point(az)}`);

const apart = (a: Equatorial, b: Equatorial) => Math.acos(Math.min(1, Math.sin(a.dec * RAD) * Math.sin(b.dec * RAD) + Math.cos(a.dec * RAD) * Math.cos(b.dec * RAD) * Math.cos((a.ra - b.ra) * RAD))) / RAD;

/** Brightest first when level. Mercury only counts beside the Moon or when nothing else is out. */
const PLANETS: BodyName[] = ['Venus', 'Jupiter', 'Mars', 'Saturn', 'Mercury'];
/** Bright things the Moon passes close to. */
const BESIDE: (Equatorial & { name: string })[] = [
  { name: 'the Pleiades', ra: 56.75, dec: 24.12 }, { name: 'Aldebaran', ra: 68.98, dec: 16.51 }, { name: 'Pollux', ra: 116.33, dec: 28.03 },
  { name: 'Regulus', ra: 152.09, dec: 11.97 }, { name: 'Spica', ra: 201.3, dec: -11.16 }, { name: 'Antares', ra: 247.35, dec: -26.43 }];
const ORION: Equatorial = { ra: 84.05, dec: -1.2 };
/** Patterns most people can pick out, by a spot in the middle of each. */
const PATTERNS: (Equatorial & { name: string })[] = [
  { name: 'Orion', ...ORION }, { name: 'Scorpius', ra: 252, dec: -32 }, { name: 'The Great Bear', ra: 186, dec: 56 }, { name: 'Leo', ra: 160, dec: 16 },
  { name: 'Cygnus', ra: 305, dec: 41 }, { name: 'Cassiopeia', ra: 14, dec: 60 }, { name: 'The Southern Cross', ra: 187, dec: -60 }, { name: 'Taurus', ra: 68, dec: 18 },
  { name: 'Gemini', ra: 107, dec: 24 }, { name: 'Pegasus', ra: 350, dec: 21 }, { name: 'Boötes', ra: 218, dec: 28 }, { name: 'Sagittarius', ra: 280, dec: -28 }, { name: 'Virgo', ra: 200, dec: -4 }];

/** Full, half and thin are plain to the eye. In between it is just the Moon. */
function moonName(date: Date): string {
  const { angle, lit } = moonInfo(date);
  if (Math.abs(angle - 180) < 12) return 'full Moon';
  if (Math.abs(angle - 90) < 8 || Math.abs(angle - 270) < 8) return 'half Moon';
  return lit < 0.3 ? 'thin Moon' : 'Moon';
}

/** How long after dark most people might still look up. */
const EVENING_MS = 3.5 * 60 * MINUTE;

/**
 * The moment to talk about on a night still to come: once stars are out. A young Moon is caught before it sets,
 * and a later one is waited for, as the Moon is what brings most people outside.
 */
function evening(noon: Date, place: LatLon): Date | null {
  let dusk: Date | null = null;
  let darkest: { alt: number; time: Date } | null = null;
  for (let t = noon.getTime(); t < noon.getTime() + DAY_MS; t += 5 * MINUTE) {
    const time = new Date(t);
    const alt = sunAltitude(time, place);
    if (!darkest || alt < darkest.alt) darkest = { alt, time };
    if (!dusk && alt < -6) dusk = time;
    if (alt >= -10) continue;
    // Where it is dark at noon, wait for the evening all the same.
    if (t < noon.getTime() + 6 * 3_600_000 && sunAltitude(noon, place) < -10) continue;
    const height = (at: Date) => bodyDirection('Moon', at, place).alt;
    if (height(time) >= 8) return time;
    if (dusk && height(dusk) >= 5) return dusk;
    if (moonInfo(time).lit > 0.3) for (let later = t; later < t + EVENING_MS; later += 5 * MINUTE) {
      const at = new Date(later);
      if (height(at) >= 8 && sunAltitude(at, place) < -8) return at;
    }
    return time;
  }
  return darkest!.alt < -6 ? darkest!.time : null;
}

function lowestSun(noon: Date, place: LatLon): number {
  let low = 90;
  for (let t = 0; t < DAY_MS; t += 10 * MINUTE) low = Math.min(low, sunAltitude(new Date(noon.getTime() + t), place));
  return low;
}

/**
 * `offset` counts nights from tonight. By day this looks ahead to the evening, and in the dark it says what is up right now.
 */
export function tonightLine(now: Date, offset: number, place: LatLon, formatTime: (d: Date) => string): TonightLine {
  const live = offset === 0 && sunAltitude(now, place) < -6;
  const noon = noonBefore(now, offset, place);
  const time = live ? now : evening(noon, place);
  if (!time) return { time: null, live: false, timed: false, title: lowestSun(noon, place) > -0.8 ? 'The Sun stays up all night' : 'It never gets fully dark', where: '' };
  const say = (title: string, at?: Direction) => ({ time, live, timed: false, title, where: at ? whereIs(at) : '' });

  const moon = bodyDirection('Moon', time, place);
  const moonAt = bodyEquatorial('Moon', time, place);
  const { lit } = moonInfo(time);
  const planets = PLANETS.map((name) => ({ name, at: bodyDirection(name, time, place), mag: bodyMagnitude(name, time) }))
    .filter(({ at, mag }) => at.alt >= 8 && mag < 1.6).sort((a, b) => a.mag - b.mag);

  if (moon.alt >= 5 && lit > 0.015) {
    const name = `The ${moonName(time)}`;
    const close = planets.map((p) => ({ name: p.name, far: apart(moonAt, bodyEquatorial(p.name, time, place)) })).filter((p) => p.far < 7).sort((a, b) => a.far - b.far)[0]
      ?? BESIDE.map((s) => ({ name: s.name, far: apart(moonAt, s) })).filter((s) => s.far < 6).sort((a, b) => a.far - b.far)[0];
    if (close) return say(`${name} is beside ${close.name}`, moon);
    if (apart(moonAt, ORION) < 29 && fixedDirection(ORION, time, place).alt > 8) return say(`${name} is beside Orion`, moon);
    return say(`${name} is in ${constellationAt(moonAt)}`, moon);
  }

  const rise = bodyPassage('Moon', time, place).rise;
  const wait = rise ? rise.getTime() - time.getTime() : Infinity;
  const rises = (hours: number) => rise && wait > 0 && wait < hours * 60 * MINUTE && sunAltitude(rise, place) < -4;
  const rising = () => ({ ...say(`The ${moonName(rise!)} rises at ${formatTime(rise!)}`), timed: true, where: `In the ${point(bodyDirection('Moon', rise!, place).az)}` });
  if (lit > 0.4 && rises(1.5)) return rising();
  if (!live && lit > 0.1 && rises(9)) return rising();
  if (lit < 0.06 && !live && sunAltitude(time, place) < -9) return say('No Moon, only stars');
  const [first, second] = planets.filter((p) => p.name !== 'Mercury');
  if (first && second) return say(`${first.name} and ${second.name} are up`, Math.abs(first.at.az - second.at.az) < 40 && Math.abs(first.at.alt - second.at.alt) < 20 ? first.at : undefined);
  if (first) return say(`${first.name} is up`, first.at);
  if (lit > 0.4 && rises(5)) return rising();

  if (sunAltitude(time, place) < -9) {
    const best = PATTERNS.map(({ name, ...at }) => ({ name, at: fixedDirection(at, time, place) })).filter(({ at }) => at.alt >= 30);
    // Orion and Scorpius are the ones everybody knows, so they win whenever they are well up.
    const chosen = best.find(({ name }) => name === 'Orion' || name === 'Scorpius') ?? best.sort((a, b) => b.at.alt - a.at.alt)[0];
    if (chosen) return say(`${chosen.name} is up`, chosen.at);
  }
  if (sunAltitude(time, place) < -12) return say('The stars are out');
  return say(live && now.getTime() - noon.getTime() > DAY_MS / 2 ? 'The last stars are fading' : 'The first stars are coming out');
}

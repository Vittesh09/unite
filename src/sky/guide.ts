/** Plain-language directions to something in the sky. */
import { sunAltitude, type Direction, type LatLon } from '../astro/ephemeris';
import { isStation, stateOf } from '../space/satellites';
import { bodies, findByName, namedStars, satelliteObjects, type SkyObject } from './catalogue';
import { directionOf, magnitudeOf } from './object';

/** Close enough that the thing is on screen and near the middle. */
export const FOUND_DEGREES = 9;
/** Once found, a shaky hand has to stray this far before the arrow comes back. */
const LOST_DEGREES = 18;
const RAD = Math.PI / 180;

export function separation(a: Direction, b: Direction) {
  const cos = Math.sin(a.alt * RAD) * Math.sin(b.alt * RAD) + Math.cos(a.alt * RAD) * Math.cos(b.alt * RAD) * Math.cos((a.az - b.az) * RAD);
  return Math.acos(Math.max(-1, Math.min(1, cos))) / RAD;
}

export interface Step { found: boolean; text: string; /** Way to go on screen, degrees clockwise from up. */ turn: number }

/** What to do next to bring `target` to the middle, one movement at a time. */
export function nextStep(view: Direction, target: Direction, found = false): Step {
  const right = ((target.az - view.az + 540) % 360) - 180;
  const up = target.alt - view.alt;
  if (separation(view, target) < (found ? LOST_DEGREES : FOUND_DEGREES)) return { found: true, text: '', turn: 0 };
  // Near overhead, turning round changes little, so look up first.
  const sideways = Math.abs(right) * Math.cos(Math.max(view.alt, target.alt) * RAD);
  if (sideways > Math.abs(up) * (sideways > 12 ? 0.5 : 1)) {
    if (Math.abs(right) > 140) return { found: false, text: 'Turn around', turn: right > 0 ? 90 : -90 };
    const little = Math.abs(right) < 30 ? ' a little' : '';
    return { found: false, text: `Turn ${right > 0 ? 'right' : 'left'}${little}`, turn: right > 0 ? 90 : -90 };
  }
  const little = Math.abs(up) < 20 ? ' a little' : '';
  return { found: false, text: up > 0 ? `Tilt up${little}` : `Tilt down${little}`, turn: up > 0 ? 0 : 180 };
}

/** What it takes to see it, in the dark. */
export function seenWith(object: SkyObject, date: Date): string {
  if (object.name === 'Sun' || object.name === 'Moon' || object.norad || object.kind === 'constellation' || object.kind === 'point') return '';
  const mag = magnitudeOf(object, date);
  if (mag == null) return '';
  // Light spread over a galaxy or nebula is harder to see than a star's.
  const limit = object.kind === 'deep-sky' ? 4 : 4.8;
  return mag < 2 ? 'Your eyes' : mag < limit ? 'Dark sky' : mag < 8.5 ? 'Binoculars' : 'Telescope';
}

const FAVOURITES = ['Orion', 'Pleiades (M45)', 'Ursa Major', 'Scorpius', 'Cassiopeia', 'Leo', 'Crux', 'Cygnus', 'Sagittarius', 'Andromeda Galaxy (M31)'];

/** Things worth finding that are up, easiest first. */
export function worthFinding(date: Date, place: LatLon, count = 10): (Direction & { object: SkyObject })[] {
  const dark = sunAltitude(date, place) < -6;
  const up = (objects: SkyObject[], lowest: number) => objects
    .map((object) => ({ object, ...directionOf(object, date, place) }))
    .filter(({ alt }) => alt > lowest);
  const planets = up(bodies.filter((b) => b.name !== 'Sun' && (magnitudeOf(b, date) ?? 9) < (dark ? 2 : -3.5)), 6)
    .sort((a, b) => magnitudeOf(a.object, date)! - magnitudeOf(b.object, date)!);
  if (!dark) return planets;
  const stations = up(satelliteObjects.filter((s) => isStation(s.norad!) && stateOf(s.norad!, date, place)?.sunlit), 10);
  const shapes = up(FAVOURITES.map((name) => findByName(name)).filter((o): o is SkyObject => !!o), 20);
  const stars = up(namedStars.filter((s) => s.mag! < 0.9), 15).sort((a, b) => a.object.mag! - b.object.mag!);
  return [...stations, ...planets, ...shapes.slice(0, 4), ...stars].slice(0, count);
}

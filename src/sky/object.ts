import {
  bodyDirection, bodyEquatorial, bodyMagnitude, bodyPassage, fixedDirection, fixedPassage, horizonFrame, isBodyName,
  type Direction, type Equatorial, type LatLon, type Passage,
} from '../astro/ephemeris';
import { isStation, orbit, standardMagnitude, stateOf } from '../space/satellites';
import { findPasses, stationMagnitude } from '../space/orbits';
import type { SkyObject } from './catalogue';

const RAD = Math.PI / 180;
const HIDDEN: Direction = { alt: -90, az: 0 };

/** J2000 position of a direction in the local sky. */
export function equatorialAt({ alt, az }: Direction, date: Date, place: LatLon): Equatorial {
  const { E, N, Z } = horizonFrame(date, place);
  const [e, n, z] = [Math.sin(az * RAD) * Math.cos(alt * RAD), Math.cos(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD)];
  const [x, y, w] = [0, 1, 2].map((i) => E[i] * e + N[i] * n + Z[i] * z);
  return { ra: (Math.atan2(y, x) / RAD + 360) % 360, dec: Math.asin(Math.max(-1, Math.min(1, w))) / RAD };
}

export const equatorialOf = (object: SkyObject, date: Date, place: LatLon): Equatorial =>
  isBodyName(object.name) ? bodyEquatorial(object.name, date, place)
    : object.norad ? equatorialAt(directionOf(object, date, place), date, place) : object;

export const directionOf = (object: SkyObject, date: Date, place: LatLon): Direction =>
  isBodyName(object.name) ? bodyDirection(object.name, date, place)
    : object.norad ? stateOf(object.norad, date, place) ?? HIDDEN : fixedDirection(object, date, place);

export const passageOf = (object: SkyObject, date: Date, place: LatLon): Passage =>
  isBodyName(object.name) ? bodyPassage(object.name, date, place)
    : object.norad ? satellitePassage(object.norad, date, place) : fixedPassage(object, date, place);

export const magnitudeOf = (object: SkyObject, date: Date) =>
  isBodyName(object.name) ? bodyMagnitude(object.name, date) : object.mag;

function satellitePassage(norad: number, date: Date, place: LatLon): Passage {
  const next = findPasses(orbit(norad), place, date, 1.5)[0];
  return { rise: next?.start ?? null, transit: next?.peak.time ?? null, set: next?.end ?? null };
}

/** Only the space stations are bright enough to have a brightness worth giving. */
export function satelliteMagnitude(norad: number, date: Date, place: LatLon): number | null {
  const state = stateOf(norad, date, place);
  return state?.sunlit && isStation(norad) ? stationMagnitude(state, standardMagnitude(norad)) : null;
}

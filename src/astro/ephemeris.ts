/**
 * Positions, rise/set and Moon data, all computed by astronomy-engine.
 * Angles are degrees. Right ascension and declination are J2000 to match the star catalogue.
 */
import {
  AstroTime, Body, Constellation, DefineStar, Equator, GeoVector, HelioDistance, HorizonFromVector, Horizon, Illumination, JupiterMoons,
  Libration, MoonPhase, Observer, Rotation_EQJ_HOR, Rotation_HOR_EQJ, RotateVector, SearchHourAngle,
  RotationAxis, SearchMoonPhase, SearchRiseSet, Spherical, Vector, VectorFromSphere,
} from 'astronomy-engine';

export interface LatLon { lat: number; lon: number }
export interface Direction { alt: number; az: number }
export interface Equatorial { ra: number; dec: number }

export const BODY_NAMES = [
  'Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune',
] as const;
export type BodyName = (typeof BODY_NAMES)[number];

export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;

export const isBodyName = (name: string): name is BodyName =>
  (BODY_NAMES as readonly string[]).includes(name);

export const observerAt = (place: LatLon) => new Observer(place.lat, place.lon, 0);

export function bodyEquatorial(name: BodyName, date: Date, place: LatLon): Equatorial {
  const eq = Equator(Body[name], date, observerAt(place), false, true);
  return { ra: eq.ra * 15, dec: eq.dec };
}

export function bodyDirection(name: BodyName, date: Date, place: LatLon): Direction {
  const observer = observerAt(place);
  const eq = Equator(Body[name], date, observer, true, true);
  const hor = Horizon(date, observer, eq.ra, eq.dec, 'normal');
  return { alt: hor.altitude, az: hor.azimuth };
}

export const sunAltitude = (date: Date, place: LatLon) => bodyDirection('Sun', date, place).alt;

/** Direction of a fixed J2000 position, for stars and deep-sky objects. */
export function fixedDirection(target: Equatorial, date: Date, place: LatLon): Direction {
  const time = new AstroTime(date);
  const vector = VectorFromSphere(new Spherical(target.dec, target.ra, 1), time);
  const hor = HorizonFromVector(RotateVector(Rotation_EQJ_HOR(time, observerAt(place)), vector), 'normal');
  return { alt: hor.lat, az: hor.lon };
}

/** North, east and zenith unit vectors of the local horizon, in J2000 equatorial axes. */
export function horizonFrame(date: Date, place: LatLon) {
  const time = new AstroTime(date);
  const rotation = Rotation_HOR_EQJ(time, observerAt(place));
  const axis = (x: number, y: number, z: number): [number, number, number] => {
    const v = RotateVector(rotation, new Vector(x, y, z, time));
    return [v.x, v.y, v.z];
  };
  // astronomy-engine's horizontal axes are north, west, zenith.
  return { N: axis(1, 0, 0), E: axis(0, -1, 0), Z: axis(0, 0, 1) };
}

export interface MoonInfo {
  /** Degrees ahead of the Sun: 0 new, 90 first quarter, 180 full, 270 last quarter. */
  angle: number;
  /** Lit fraction of the disc, 0 to 1. */
  lit: number;
  name: string;
  distanceKm: number;
}

/** Principal phases are moments, so their names only apply within about half a day. */
export function phaseName(angle: number): string {
  const near = (target: number) => Math.abs(((angle - target + 540) % 360) - 180) < 6.5;
  if (near(0)) return 'New Moon';
  if (near(90)) return 'First quarter';
  if (near(180)) return 'Full Moon';
  if (near(270)) return 'Last quarter';
  if (angle < 90) return 'Waxing crescent';
  if (angle < 180) return 'Waxing gibbous';
  if (angle < 270) return 'Waning gibbous';
  return 'Waning crescent';
}

export function moonInfo(date: Date): MoonInfo {
  const angle = MoonPhase(date);
  return {
    angle,
    lit: Illumination(Body.Moon, date).phase_fraction,
    name: phaseName(angle),
    distanceKm: Libration(date).dist_km,
  };
}

const PRINCIPAL_PHASES = [[0, 'New Moon'], [90, 'First quarter'], [180, 'Full Moon'], [270, 'Last quarter']] as const;

/** The next new Moon, first quarter, full Moon and last quarter, soonest first. */
export const nextPhases = (from: Date) => PRINCIPAL_PHASES
  .map(([angle, name]) => ({ angle, name, date: SearchMoonPhase(angle, from, 40)!.date }))
  .sort((a, b) => a.date.getTime() - b.date.getTime());

export interface Passage { rise: Date | null; transit: Date | null; set: Date | null }

function passageOf(body: Body, from: Date, place: LatLon): Passage {
  const observer = observerAt(place);
  return {
    rise: SearchRiseSet(body, observer, +1, from, 1.1)?.date ?? null,
    transit: SearchHourAngle(body, observer, 0, from, +1).time.date,
    set: SearchRiseSet(body, observer, -1, from, 1.1)?.date ?? null,
  };
}

/** The next rise, highest point and set after `from`. */
export const bodyPassage = (name: BodyName, from: Date, place: LatLon) => passageOf(Body[name], from, place);

export function fixedPassage(target: Equatorial, from: Date, place: LatLon): Passage {
  DefineStar(Body.Star1, target.ra / 15, target.dec, 1000);
  return passageOf(Body.Star1, from, place);
}

/** Four names the library writes differently from everyone else. */
const PROPER: Record<string, string> = { Antila: 'Antlia', Bootes: 'Boötes', Camelopardis: 'Camelopardalis', 'Pisces Austrinus': 'Piscis Austrinus' };
export function constellationAt(target: Equatorial): string {
  const { name } = Constellation(target.ra / 15, target.dec);
  return PROPER[name] ?? name;
}

export const bodyMagnitude = (name: BodyName, date: Date) => Illumination(Body[name], date).mag;

const AU_KM = 149_597_870.7;

/** From the middle of the Earth to the middle of it. */
export const distanceFromEarthKm = (name: BodyName, date: Date) => GeoVector(Body[name], date, true).Length() * AU_KM;
export const distanceFromSunKm = (name: BodyName, date: Date) => HelioDistance(Body[name], date) * AU_KM;

const RADIUS_KM: Record<BodyName, number> = {
  Sun: 695_700, Moon: 1737.4, Mercury: 2439.7, Venus: 6051.8, Mars: 3389.5, Jupiter: 69_911, Saturn: 58_232, Uranus: 25_362, Neptune: 24_622,
};

export interface BodyState extends Equatorial {
  name: BodyName;
  distanceAu: number;
  /** Apparent radius in degrees. */
  radius: number;
}

export function bodyState(name: BodyName, date: Date, place: LatLon): BodyState {
  const { ra, dec, dist } = Equator(Body[name], date, observerAt(place), false, true);
  return { name, ra: ra * 15, dec, distanceAu: dist, radius: Math.asin(RADIUS_KM[name] / (dist * AU_KM)) * 180 / Math.PI };
}

/** Io, Europa, Ganymede and Callisto as offsets in degrees east and north of Jupiter. */
export function galileanMoons(date: Date, jupiter: BodyState) {
  // We see them as they were when the light left.
  const { io, europa, ganymede, callisto } = JupiterMoons(new AstroTime(date).AddDays(-jupiter.distanceAu * 499.005 / 86_400));
  const [ra, dec] = [jupiter.ra * Math.PI / 180, jupiter.dec * Math.PI / 180];
  const perAu = 180 / Math.PI / jupiter.distanceAu;
  return Object.entries({ Io: io, Europa: europa, Ganymede: ganymede, Callisto: callisto }).map(([name, m]) => ({
    name,
    east: (-Math.sin(ra) * m.x + Math.cos(ra) * m.y) * perAu,
    north: (-Math.sin(dec) * Math.cos(ra) * m.x - Math.sin(dec) * Math.sin(ra) * m.y + Math.cos(dec) * m.z) * perAu,
    /** Behind Jupiter, so hidden when close to its centre. */
    behind: Math.cos(dec) * Math.cos(ra) * m.x + Math.cos(dec) * Math.sin(ra) * m.y + Math.sin(dec) * m.z > 0,
  }));
}

/** J2000 direction of a planet's north pole. */
export function planetPole(name: BodyName, date: Date): [number, number, number] {
  const { north } = RotationAxis(Body[name], date);
  return [north.x, north.y, north.z];
}

/** Tilt of Saturn's rings towards Earth in radians, positive when their north face shows. */
export const saturnTilt = (date: Date) => (Illumination(Body.Saturn, date).ring_tilt ?? 0) * Math.PI / 180;

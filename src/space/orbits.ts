/** Where satellites are, whether sunlight reaches them, and when they pass over. */
import { ecfToLookAngles, eciToEcf, gstime, jday, json2satrec, propagate, sunPos, type OMMJsonObject, type SatRec } from 'satellite.js';
import { DAY_MS, sunAltitude, type Direction, type LatLon } from '../astro/ephemeris';

const RAD = Math.PI / 180;
const EARTH_KM = 6378.137;
const AU_KM = 149_597_870.7;
const STEP_MS = 30_000;
/** Below this a satellite is lost behind buildings and haze. */
const USEFUL_ALTITUDE = 10;

export type Elements = OMMJsonObject;
export const orbitOf = (elements: Elements): SatRec => json2satrec(elements);

export interface SatelliteState extends Direction {
  /** Kilometres from the observer. */
  range: number;
  /** Kilometres above the ground. */
  height: number;
  sunlit: boolean;
  /** Angle between the Sun and the observer as seen from the satellite, in radians. */
  phase: number;
}

export function satelliteState(orbit: SatRec, date: Date, place: LatLon): SatelliteState | null {
  const position = propagate(orbit, date)?.position;
  if (!position || !Number.isFinite(position.x)) return null;
  const gmst = gstime(date);
  const site = { latitude: place.lat * RAD, longitude: place.lon * RAD, height: 0 };
  const { azimuth, elevation, rangeSat } = ecfToLookAngles(site, eciToEcf(position, gmst));
  const p = [position.x, position.y, position.z];
  const distance = Math.hypot(...p);
  const { rsun } = sunPos(jday(date));
  const toSun = p.map((v, i) => rsun[i] * AU_KM - v);
  const sunDistance = Math.hypot(...toSun);
  // Lit unless Earth's disc is in the way.
  const towardsEarth = -p.reduce((sum, v, i) => sum + v * toSun[i], 0) / distance / sunDistance;
  const sunlit = Math.acos(Math.max(-1, Math.min(1, towardsEarth))) > Math.asin(EARTH_KM / distance);
  // Where the observer is in the same axes, to find how much of the lit side faces them.
  const turn = gmst + site.longitude;
  const home = [Math.cos(site.latitude) * Math.cos(turn), Math.cos(site.latitude) * Math.sin(turn), Math.sin(site.latitude)].map((v) => v * EARTH_KM);
  const toHome = p.map((v, i) => home[i] - v);
  const phase = Math.acos(toHome.reduce((sum, v, i) => sum + v * toSun[i], 0) / Math.hypot(...toHome) / sunDistance);
  return { az: azimuth / RAD, alt: elevation / RAD, range: rangeSat, height: distance - EARTH_KM, sunlit, phase };
}

/** Brightness of a space station, from its distance, how much of the lit side we see and the air in between. */
export function stationMagnitude({ alt, range, phase }: Pick<SatelliteState, 'alt' | 'range' | 'phase'>, standard: number): number {
  const lit = Math.max(0.01, (Math.sin(phase) + (Math.PI - phase) * Math.cos(phase)) / Math.PI);
  return standard + 0.2 / Math.sin(Math.max(5, alt) * RAD) + 5 * Math.log10(range / 1000) - 2.5 * Math.log10(lit * Math.PI);
}

export interface Pass {
  /** When it first and last stands clear of the haze: lit and in a dark sky if `visible`. */
  start: Date;
  end: Date;
  from: Direction;
  to: Direction;
  peak: Direction & { time: Date; range: number; phase: number };
  /** Sunlit while the sky is dark, so there is something to see. */
  visible: boolean;
}

/** Passes above 10° in the coming days. Those worth watching are cut to the part that can be seen. */
export function findPasses(orbit: SatRec, place: LatLon, from: Date, days: number): Pass[] {
  // Satellites that keep pace with Earth never pass.
  if (orbit.no * 1440 / (2 * Math.PI) < 2) return [];
  const passes: Pass[] = [];
  let samples: (SatelliteState & { time: Date })[] = [];
  const close = () => {
    if (!samples.length) return;
    const dark = sunAltitude(samples[0].time, place) < -6;
    const seen = dark ? samples.filter((s) => s.sunlit) : [];
    const visible = seen.length > 1;
    const part = visible ? seen : samples;
    const peak = part.reduce((a, b) => (b.alt > a.alt ? b : a));
    passes.push({ start: part[0].time, end: part[part.length - 1].time, from: part[0], to: part[part.length - 1], peak, visible });
    samples = [];
  };
  const until = from.getTime() + days * DAY_MS;
  for (let t = from.getTime(); t < until;) {
    const time = new Date(t);
    const state = satelliteState(orbit, time, place);
    if (!state) break;
    if (state.alt >= USEFUL_ALTITUDE) samples.push({ ...state, time });
    else close();
    // Far below the horizon nothing can rise for minutes, so take longer strides.
    t += state.alt < -25 ? STEP_MS * 6 : samples.length ? STEP_MS / 3 : STEP_MS;
  }
  close();
  return passes;
}

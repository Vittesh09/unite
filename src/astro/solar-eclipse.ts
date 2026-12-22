/** The next eclipse of the Sun from one place, and how the Sun looks at any moment of it. */
import { Body, EclipseKind, Equator, SearchLocalSolarEclipse } from 'astronomy-engine';
import { bodyDirection, observerAt, type LatLon } from './ephemeris';

const RAD = Math.PI / 180;
const AU_KM = 149_597_870.7;

export interface LocalEclipse {
  kind: 'Total' | 'Annular' | 'Partial';
  start: Date; peak: Date; end: Date;
  /** Share of the Sun's face covered at most, 0 to 1. */
  covered: number;
  /** The Sun's height in degrees when it starts, peaks and ends. */
  heights: [number, number, number];
}

export function nextSolarEclipse(from: Date, place: LatLon): LocalEclipse {
  const e = SearchLocalSolarEclipse(from, observerAt(place));
  return {
    kind: e.kind === EclipseKind.Total ? 'Total' : e.kind === EclipseKind.Annular ? 'Annular' : 'Partial',
    start: e.partial_begin.time.date, peak: e.peak.time.date, end: e.partial_end.time.date, covered: e.obscuration,
    heights: [e.partial_begin.altitude, e.peak.altitude, e.partial_end.altitude],
  };
}

/** Where the Moon sits over the Sun. Lengths are in Sun widths from its centre; x is to the right, y is up. */
export function sunAndMoon(date: Date, place: LatLon) {
  const observer = observerAt(place);
  const [sun, moon] = [Body.Sun, Body.Moon].map((body) => Equator(body, date, observer, true, true));
  const sunSize = Math.asin(695_700 / (sun.dist * AU_KM)) / RAD;
  const moonSize = Math.asin(1737.4 / (moon.dist * AU_KM)) / RAD;
  const [s, m] = [bodyDirection('Sun', date, place), bodyDirection('Moon', date, place)];
  const x = ((m.az - s.az + 540) % 360 - 180) * Math.cos(s.alt * RAD) / sunSize;
  const y = (m.alt - s.alt) / sunSize;
  return { x, y, moon: moonSize / sunSize, covered: overlap(Math.hypot(x, y), moonSize / sunSize), alt: s.alt, az: s.az };
}

/** Share of a disc of radius 1 hidden by a disc of radius `r` whose centre is `d` away. */
export function overlap(d: number, r: number) {
  if (d >= 1 + r) return 0;
  if (d <= Math.abs(1 - r)) return r >= 1 ? 1 : r * r;
  const a = Math.acos((d * d + 1 - r * r) / (2 * d));
  const b = Math.acos((d * d + r * r - 1) / (2 * d * r));
  return (a - Math.sin(2 * a) / 2 + r * r * (b - Math.sin(2 * b) / 2)) / Math.PI;
}

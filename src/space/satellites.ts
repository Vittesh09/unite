/** The satellites the app follows. Their orbits ship with the app and refresh from CelesTrak twice a day at most. */
import type { SatRec } from 'satellite.js';
import snapshot from '../data/orbits.json';
import list from '../data/satellites.json';
import type { LatLon } from '../astro/ephemeris';
import { getJson, loadLive, readLive } from '../lib/live';
import { orbitOf, satelliteState, type Elements } from './orbits';

export type Satellite = (typeof list)[number];
export const satellites: Satellite[] = list;
export const satelliteById = (norad: number) => satellites.find((s) => s.norad === norad)!;
export const ISS = 25544;
export const TIANGONG = 48274;
export const isStation = (norad: number) => norad === ISS || norad === TIANGONG;
/** Magnitude at 1,000 km, half lit. Tiangong is the smaller of the two. */
export const standardMagnitude = (norad: number) => (norad === ISS ? -1.8 : -0.5);

const KEY = 'orbits';
const MAX_AGE = 12 * 3_600_000;
const orbits = new Map<number, SatRec>();
let epoch = new Date(0);
const listeners = new Set<() => void>();

function use(elements: Elements[]) {
  for (const item of elements) {
    try { orbits.set(Number(item.NORAD_CAT_ID), orbitOf(item)); } catch { /* Keep the orbit we had. */ }
  }
  const station = elements.find((e) => Number(e.NORAD_CAT_ID) === ISS);
  if (station) epoch = new Date(`${station.EPOCH}Z`);
}
use(snapshot as unknown as Elements[]);
const kept = globalThis.localStorage ? readLive<Elements[]>(KEY, MAX_AGE) : null;
if (kept) use(kept.data);

/** Day the orbits were measured. Low orbits drift, so predictions fade after a week or two. */
export const orbitEpoch = () => epoch;
export const onOrbits = (listener: () => void) => { listeners.add(listener); };

export async function refreshOrbits() {
  const wanted = new Set(satellites.map((s) => s.norad));
  const live = await loadLive(KEY, MAX_AGE, async () => {
    const found: Elements[] = [];
    // One at a time: CelesTrak is a free service.
    for (const query of new Set(satellites.map((s) => s.query))) {
      const answer = await getJson<Elements[]>(`https://celestrak.org/NORAD/elements/gp.php?NAME=${encodeURIComponent(query)}&FORMAT=json`);
      found.push(...answer.filter((e) => wanted.has(Number(e.NORAD_CAT_ID))));
    }
    return found;
  });
  if (!live || live.data.length === 0) return;
  use(live.data);
  listeners.forEach((listener) => listener());
}

export const orbit = (norad: number) => orbits.get(norad)!;
export const stateOf = (norad: number, date: Date, place: LatLon) => satelliteState(orbit(norad), date, place);

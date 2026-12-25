/** Where to find a darker sky, or any sky from 1 to 9, without leaving the country. */
import places from '../data/dark-places.json';
import type { LatLon } from '../astro/ephemeris';
import { distanceKm } from '../lib/cities';
import type { Place } from '../lib/store';
import { countryAt, loadTowns, townsIn } from '../lib/towns';
import { bortleAt, loadDarkness } from './darkness';

export interface Spot extends LatLon { name: string; region: string; km: number; bortle: number; note?: string }

/** Both lists come from inside the app. */
export const loadSpots = () => Promise.all([loadDarkness(), loadTowns()]);

/** Darkest first, and the nearer of two alike. */
export const byScore = (list: Spot[]) => [...list].sort((a, b) => a.bortle - b.bortle || a.km - b.km);
const nearest = (list: Spot[]) => list.sort((a, b) => a.km - b.km);
export const countryFor = (place: Place) => countryAt(place, place.source === 'device');

/** Well-known dark places. A score from people who have been goes before the map's. */
const known = (from: LatLon, country: string): Spot[] => places.filter((p) => p.country === country).flatMap((p) => {
  const bortle = p.bortle ?? bortleAt(p);
  const [name, region] = p.name.split(', ');
  return bortle ? [{ name, region: region ?? '', lat: p.lat, lon: p.lon, note: p.note, bortle, km: distanceKm(from, p) }] : [];
});

function scored(from: LatLon, country: string, wanted: (score: number) => boolean): (Spot & { size: number })[] {
  const towns = townsIn(country);
  return towns.flatMap((t) => {
    const bortle = bortleAt(t);
    if (!bortle || !wanted(bortle)) return [];
    // Clouds can hide lights from the satellite, so a sky that looks this dark is only believed away from other towns.
    if (bortle < 4 && towns.filter((o) => o !== t && Math.abs(o.lat - t.lat) < 0.3 && distanceKm(o, t) < (bortle < 3 ? 25 : 20)).length > (bortle < 3 ? 0 : 2)) return [];
    return [{ name: t.name, region: [t.name, country].includes(t.region) ? '' : t.region.split(', ')[0], lat: t.lat, lon: t.lon, bortle, size: t.size, km: distanceKm(from, t) }];
  });
}

const ENOUGH = 5;
const APART = 20;
/** Darker than here, nearest first: the well-known ones, and towns under a clearly darker sky where there are few of those. */
export function darkSpots(place: Place, most = 10): Spot[] {
  const country = countryFor(place);
  if (!country) return [];
  const here = bortleAt(place) ?? 9;
  const list = known(place, country);
  if (list.length < ENOUGH) list.push(...nearest(scored(place, country, (s) => s <= 4 && s <= here - 2)).slice(0, ENOUGH - list.length));
  return nearest(list).slice(0, most);
}

/** The nearest places in the country with this very score. */
export function spotsScoring(place: Place, score: number, most = 10): Spot[] {
  const country = countryFor(place);
  if (!country) return [];
  const best = known(place, country).filter((p) => p.bortle === score);
  // The suburbs of one city would fill the list, so the largest town stands for those around it.
  const rest = scored(place, country, (s) => s === score).sort((a, b) => b.size - a.size || a.km - b.km);
  for (const t of rest) if (!best.some((b) => Math.abs(b.lat - t.lat) < APART / 111 && distanceKm(b, t) < APART)) best.push(t);
  return nearest(best).slice(0, most);
}

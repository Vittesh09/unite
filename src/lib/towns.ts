/** Thousands of towns, for naming where the phone is and for finding a city. From GeoNames, and read only when needed. */
import type { LatLon } from '../astro/ephemeris';
import { ALSO, distanceKm } from './cities';

export interface Town extends LatLon { name: string; /** State in India, country elsewhere. */ region: string; /** 0 for a small town to 3 for the largest cities. */ size: number; /** Another town has the same name. */ shared?: boolean }

let towns: Town[] | null = null;
let loading: Promise<void> | null = null;

export const loadTowns = () => (loading ??= import('../data/towns.json').then(({ default: file }) => {
  const list = Object.entries(file).flatMap(([region, line]) => line.split(';').map((entry) => {
    const [name, lat, lon, size] = entry.split('|');
    return { name, region, lat: +lat, lon: +lon, size: +size } as Town;
  }));
  const count = new Map<string, number>();
  for (const { name } of list) count.set(name, (count.get(name) ?? 0) + 1);
  for (const town of list) if (count.get(town.name)! > 1) town.shared = true;
  towns = list.sort((a, b) => b.size - a.size);
}).catch(() => { loading = null; }));

/** Within this far, a big city counts as closer than a small place beside it, by size. */
const CITY_KM = [15, 15, 15, 22];
const PULL = [1, 2, 4, 7];

/** What to call a spot, worked out on the phone: the town it is in, or the one it is near. Null when none is close, or before the list is read. */
export function placeName(spot: LatLon): string | null {
  let best: { town: Town; km: number; feels: number } | null = null;
  for (const town of towns ?? []) {
    // A degree is about 111 km, so most of the list needs no more than this.
    if (Math.abs(town.lat - spot.lat) > 0.95) continue;
    const km = distanceKm(spot, town);
    if (km > 100) continue;
    const feels = km <= CITY_KM[town.size] ? km / PULL[town.size] : km;
    if (!best || feels < best.feels) best = { town, km, feels };
  }
  return best && (best.km <= 25 ? best.town.name : `Near ${best.town.name}`);
}

const simple = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
/** Towns with a word that starts this way, larger ones first, then those of a state or country called that. */
export function searchTowns(query: string, most = 40): Town[] {
  const wanted = simple(query);
  if (!wanted || !towns) return [];
  const starts = (words: string) => ` ${words}`.toLowerCase().includes(` ${wanted}`);
  const named = towns.filter((t) => starts(`${t.name} ${ALSO[t.name] ?? ''}`));
  // Someone who typed the whole name means that one.
  named.sort((a, b) => +(b.name.toLowerCase() === wanted) - +(a.name.toLowerCase() === wanted));
  const there = wanted.length > 2 ? towns.filter((t) => starts(t.region) && !named.includes(t)) : [];
  return (there[0]?.region.toLowerCase() === wanted ? [...there, ...named] : [...named, ...there]).slice(0, most);
}

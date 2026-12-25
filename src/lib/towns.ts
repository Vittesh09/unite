/** Thousands of towns, for naming where the phone is and for finding a city. From GeoNames, and read only when needed. */
import type { LatLon } from '../astro/ephemeris';
import { ALSO, cities, distanceKm } from './cities';
import { homeZone } from './home';

export interface Town extends LatLon { name: string; /** State in India, state and country in a few large ones, country elsewhere. */ region: string; /** 0 for a small town to 3 for the largest cities. */ size: number; /** Time zone. */ zone: string; /** Another town has the same name. */ shared?: boolean }

let towns: Town[] | null = null;
let loading: Promise<void> | null = null;

export const loadTowns = () => (loading ??= import('../data/towns.json').then(({ default: file }) => {
  const list = Object.entries(file.towns).flatMap(([region, line]) => {
    let zone = '';
    return line.split(';').map((entry): Town => {
      const [name, lat, lon, size, other] = entry.split('|');
      // Left out when it is the same as for the town before.
      if (other) zone = file.zones[+other];
      return { name, region, lat: +lat, lon: +lon, size: +size, zone };
    });
  });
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

/** The largest towns within reach of a spot, larger ones first. Empty before the list is read. */
export const townsNear = (spot: LatLon, km: number, most: number): Town[] => (towns ?? []).filter((t) => distanceKm(spot, t) < km).slice(0, most);

const SPLIT = [', USA', ', UK', ', Canada', ', Australia'];
/** India's regions are its states, and four other large countries are split too. */
export const countryOf = ({ region, zone }: Pick<Town, 'region' | 'zone'>) => (SPLIT.some((s) => region.endsWith(s)) ? region.split(', ').pop()! : zone === 'Asia/Kolkata' ? 'India' : region);

/** The country a spot is in, going by the nearest town. Near a border, one that shares the phone's time zone goes first. Null before the list is read. */
export function countryAt(spot: LatLon, here: boolean): string | null {
  let best: Town | null = null;
  let nearest = Infinity;
  for (const town of towns ?? []) {
    const km = distanceKm(spot, town) + (here && town.zone !== homeZone ? 60 : 0);
    if (km < nearest) [best, nearest] = [town, km];
  }
  return best && countryOf(best);
}
export const townsIn = (country: string): Town[] => (towns ?? []).filter((t) => countryOf(t) === country);

/** What to offer before anything is typed: the largest towns that share the phone's time zone. */
export const suggestedTowns = (most = 40): (Omit<Town, 'region' | 'size'> & Partial<Town>)[] => (homeZone === 'Asia/Kolkata' ? cities.slice(0, 32) : (towns ?? []).filter((t) => t.zone === homeZone).slice(0, most));

const simple = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
/** Towns with a word that starts this way, larger ones first, then those of a state or country called that. */
export function searchTowns(query: string, most = 40): Town[] {
  const wanted = simple(query);
  if (!wanted || !towns) return [];
  const starts = (words: string) => ` ${words}`.toLowerCase().includes(` ${wanted}`);
  const named = towns.filter((t) => starts(`${t.name} ${ALSO[t.name] ?? ''}`));
  // Someone who typed the whole name means that one, unless a far larger city has it too: York, or New York.
  const rank = (t: Town) => t.size + (simple(t.name) === wanted ? 1.5 : 0);
  named.sort((a, b) => rank(b) - rank(a));
  const there = wanted.length > 2 ? towns.filter((t) => starts(t.region) && !named.includes(t)) : [];
  return (there[0]?.region.toLowerCase() === wanted ? [...there, ...named] : [...named, ...there]).slice(0, most);
}

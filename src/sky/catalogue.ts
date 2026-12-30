/** The searchable sky: Sun, Moon, planets, named stars, constellations and deep-sky objects. */
import library from '../data/library.json';
import satelliteList from '../data/satellites.json';
import sky from '../data/sky.json';
import { BODY_NAMES, constellationAt, isBodyName, type Equatorial } from '../astro/ephemeris';

export type Kind = 'body' | 'star' | 'constellation' | 'deep-sky' | 'satellite' | 'point';
export interface SkyObject extends Equatorial {
  kind: Kind;
  name: string;
  /** Extra words that should find this object. */
  alias?: string;
  hindi?: string;
  type: string;
  mag?: number;
  bv?: number;
  /** Longest side in arcminutes. */
  size?: number;
  /** Catalogue number, for satellites. Their position comes from their orbit. */
  norad?: number;
}
export interface LibraryEntry { subtitle: string; summary: string; facts: string[][] }

export const bodies = BODY_NAMES.map((name): SkyObject =>
  ({ kind: 'body', name, type: name === 'Sun' ? 'Star' : name === 'Moon' ? 'Moon' : 'Planet', ra: 0, dec: 0 }));
export const deepSky = (sky.deepSky as [string, string, string, number, number, number, number][])
  .map(([name, alias, type, ra, dec, mag, size]): SkyObject => ({ kind: 'deep-sky', name, alias, type, ra, dec, mag, size }));
/** The strangest things. Perseus A has the place and brightness of the galaxy around it, NGC 1275. The magnetar can't be seen at all, so its brightness is only a guess at how it would list. */
export const exotic: SkyObject[] = ([
  ['Perseus A', 'NGC 1275 Black hole', 'Black hole', 49.951, 41.512, 12.6, 2.2],
  ['Crab Pulsar', 'PSR B0531+21', 'Pulsar', 83.633, 22.0145, 16.6, 0],
  ['SGR 1806-20', 'Magnetar', 'Magnetar', 272.164, -20.411, 25, 0],
  ['3C 273', 'Quasar', 'Quasar', 187.278, 2.0525, 12.9, 0],
  ['Sirius B', 'White dwarf', 'White dwarf', 101.2875, -16.718, 8.4, 0],
  ['Eta Carinae', 'Homunculus Nebula η Carinae', 'Double star', 161.265, -59.6845, 4, 0.3],
] as const).map(([name, alias, type, ra, dec, mag, size]) => ({ kind: 'deep-sky', name, alias, type, ra, dec, mag, size }));
/** The middle of a figure: the average direction of its stars, each counted once however many lines meet there. */
function middleOf(lines: number[][]): { ra: number; dec: number } {
  const stars = new Set(lines.flatMap((line) => Array.from({ length: line.length / 2 }, (_, i) => `${line[i * 2]},${line[i * 2 + 1]}`)));
  let [x, y, z] = [0, 0, 0];
  for (const star of stars) {
    const [ra, dec] = star.split(',').map((v) => Number(v) * Math.PI / 180);
    x += Math.cos(dec) * Math.cos(ra);
    y += Math.cos(dec) * Math.sin(ra);
    z += Math.sin(dec);
  }
  return { ra: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360, dec: Math.atan2(z, Math.hypot(x, y)) * 180 / Math.PI };
}
/** Where it is comes from its stars. `label` is only where its name is written, which is often off to one side. */
export const constellations = sky.constellations.map((c): SkyObject & { lines: number[][]; label: Equatorial } =>
  ({ kind: 'constellation', name: c.name, alias: c.english, hindi: c.hindi, type: 'Constellation', ...middleOf(c.lines), label: { ra: c.ra, dec: c.dec }, lines: c.lines }));
export const satelliteObjects = satelliteList.map((s): SkyObject =>
  ({ kind: 'satellite', name: s.name, alias: s.alias, type: s.job, ra: 0, dec: 0, norad: s.norad }));
/** Brightest first. */
export const namedStars = (sky.stars as [string, string, number, number, number, number][])
  .map(([name, alias, ra, dec, mag, bv]): SkyObject => ({ kind: 'star', name, alias, type: 'Star', ra, dec, mag, bv }));

export const catalogue: SkyObject[] = [...bodies, ...satelliteObjects, ...constellations, ...deepSky, ...exotic, ...namedStars];

const fold = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const haystacks = new Map(catalogue.map((object) => [object, fold(`${object.name} ${object.alias ?? ''} ${object.hindi ?? ''}`)]));

/** An exact name comes first, then names that start with the query, then other word starts, then anything containing it. */
export function search(query: string, limit = 20): SkyObject[] {
  const needle = fold(query.trim());
  if (!needle) return [];
  const score = (object: SkyObject) => {
    const text = haystacks.get(object)!;
    if (fold(object.name) === needle) return -1;
    if (text.startsWith(needle)) return 0;
    if (text.includes(` ${needle}`) || text.includes(`(${needle}`)) return 1;
    return text.includes(needle) || text.replaceAll(' ', '').includes(needle.replaceAll(' ', '')) ? 2 : 3;
  };
  return catalogue
    .map((object) => ({ object, rank: score(object) }))
    .filter(({ rank }) => rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ object }) => object);
}

export const findByName = (name: string) => catalogue.find((object) => object.name === name) ?? null;

export const unnamedStar = (at: Equatorial, mag?: number, bv?: number): SkyObject =>
  ({ kind: 'star', name: `Star in ${constellationAt(at)}`, type: 'Star', ra: at.ra, dec: at.dec, mag, bv });

const LIBRARY_KEYS: Record<string, string> = {
  'Andromeda Galaxy (M31)': 'andromeda', 'Triangulum Galaxy (M33)': 'triangulum',
  'Sombrero Galaxy (M104)': 'sombrero', 'Pinwheel Galaxy (M101)': 'pinwheel',
};
const libraryKey = (object: SkyObject) =>
  object.kind === 'constellation' || object.kind === 'satellite' ? '' : LIBRARY_KEYS[object.name] ?? object.name.toLowerCase();

export const libraryEntry = (object: SkyObject): LibraryEntry | null =>
  (library as Record<string, LibraryEntry>)[libraryKey(object)] ?? null;

export function imageFor(object: SkyObject): string | null {
  if (isBodyName(object.name)) return `images/${object.name.toLowerCase()}.webp`;
  return object.name in LIBRARY_KEYS ? `images/${LIBRARY_KEYS[object.name]}.webp` : null;
}

/** Approximate star colour from its B−V index. */
export function starColor(bv = 0.6): string {
  if (bv < 0) return '#a9c1ff';
  if (bv < 0.3) return '#d3e0ff';
  if (bv < 0.6) return '#fbf8ff';
  if (bv < 1) return '#fff0d6';
  return bv < 1.5 ? '#ffd9a0' : '#ffb56b';
}

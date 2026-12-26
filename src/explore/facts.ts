/** The four facts under everything in Explore. Distances in the solar system change by the day, so they are worked out for now. */
import { constellationAt, distanceFromEarthKm, distanceFromSunKm, isBodyName } from '../astro/ephemeris';
import { findByName } from '../sky/catalogue';
import type { Place, Star3D } from './places';

/** 405,000 km, 78 million km or 1.43 billion km. */
export function kilometres(km: number): string {
  if (km >= 1e9) return `${(km / 1e9).toFixed(2)} billion km`;
  if (km >= 1e6) return `${Math.round(km / 1e6).toLocaleString(undefined)} million km`;
  return `${(Math.round(km / 1000) * 1000).toLocaleString(undefined)} km`;
}

const starOf = (star: Star3D) => {
  if (!Array.isArray(star)) return star;
  const { name, ra, dec, mag } = findByName(star[0])!;
  return { name, ra: ra!, dec: dec!, mag: mag! };
};
/** Mirach is as good as level with it in our list, but Alpheratz is a touch brighter. */
const CLOSE_CALL: Record<string, string> = { Andromeda: 'Alpheratz' };

/** Some figures borrow a star from next door, as Pegasus does from Andromeda, so only its own count. */
export function brightestOf({ name, stars }: Place): string {
  const own = stars!.list.map(starOf).filter((star) => constellationAt(star) === name);
  return CLOSE_CALL[name] ?? own.reduce((best, star) => (star.mag < best.mag ? star : best)).name;
}

export function factsOf(place: Place, now: Date): [string, string][] {
  const { sky, facts, stars } = place;
  if (isBodyName(sky)) {
    const far: [string, string][] = [['From Earth now', kilometres(distanceFromEarthKm(sky, now))]];
    if (sky !== 'Sun' && sky !== 'Moon') far.push(['From the Sun now', kilometres(distanceFromSunKm(sky, now))]);
    return [...far, ...facts];
  }
  if (stars) return [...facts.slice(0, 2), ['Brightest star', brightestOf(place)], ...facts.slice(2)];
  const { ra, dec } = findByName(sky)!;
  return [...facts, ['Constellation', constellationAt({ ra: ra!, dec: dec! })]];
}

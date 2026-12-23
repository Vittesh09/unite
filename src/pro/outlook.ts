/** How good each coming night is, with clouds counted when the person has asked for them. */
import { HOUR_MS, type LatLon } from '../astro/ephemeris';
import { cloudBetween, type Clouds } from './clouds';
import { scoreNight, type NightScore } from './planner';

export interface Outlook extends NightScore { cloud: number | null; total: number }

/** Clouds hide the sky whatever the Moon does, so they scale the score instead of adding to it. */
export function outlook(night: NightScore, clouds: Clouds | null): Outlook {
  const middle = new Date(night.date.getTime() + 11 * HOUR_MS);
  const cloud = clouds && cloudBetween(clouds, night.from ?? new Date(middle.getTime() - 3 * HOUR_MS), night.to ?? new Date(middle.getTime() + 3 * HOUR_MS));
  return { ...night, cloud, total: Math.round(night.score * (cloud == null ? 1 : 1 - cloud)) };
}

export type Rating = 'Great' | 'Good' | 'Fair' | 'Poor';
/** How many of the four stars beside each word are filled in. */
export const STARS: Record<Rating, number> = { Great: 4, Good: 3, Fair: 2, Poor: 1 };

/** Nothing is left of tonight's dark hours, or there never were any to speak of. */
const moonlit = ({ from, to, darkHours, lit }: Outlook, now: Date) => !from || !to || to <= now || (darkHours < 1 && lit > 0.25);

/**
 * How good a night is, from its hours of real darkness with the Moon down, less what clouds hide. Four such hours make
 * it great and two and a half good. A night that only gets dark after midnight is never better than good, since few stay up for it.
 */
export function rateNight(night: Outlook, now: Date): Rating {
  if (!night.getsDark || moonlit(night, now)) return 'Poor';
  const late = +night.from! > night.date.getTime() + 12 * HOUR_MS;
  if (night.total >= 8 && !late) return 'Great';
  return night.total >= 5 ? 'Good' : night.total >= 3 ? 'Fair' : 'Poor';
}

/** Why, in a few words. */
export function nightWords(night: Outlook, now: Date, time: (at: Date) => string): string {
  const { cloud, from, to, lit, getsDark, early, allNight } = night;
  if (!getsDark) return 'Never fully dark';
  if (cloud != null && cloud > 0.7) return 'Cloudy';
  if (moonlit(night, now)) return lit > 0.7 ? 'Bright Moon all night' : 'Moon up while it’s dark';
  if (cloud != null && cloud > 0.35) return 'Some cloud';
  if (allNight) return 'No Moon all night';
  return early ? `No Moon until ${time(to!)}` : from! <= now ? 'No Moon now' : `No Moon after ${time(from!)}`;
}

/** The first of the best nights, or null when every one of them is poor. */
export function bestNight(nights: Outlook[], now: Date): number | null {
  const worth = nights.map((n) => { const stars = STARS[rateNight(n, now)]; return stars > 1 ? stars * 100 + n.total : 0; });
  const most = Math.max(0, ...worth);
  return most ? worth.indexOf(most) : null;
}

export const NIGHTS = 14;
export const outlooks = (now: Date, place: LatLon, clouds: Clouds | null, count = NIGHTS) =>
  Array.from({ length: count }, (_, i) => outlook(scoreNight(now, i, place), clouds));

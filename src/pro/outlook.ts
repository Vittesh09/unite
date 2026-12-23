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

/** The one thing to know about a night for stars, in a word or two. */
export function nightWords({ cloud, from, to, darkHours, getsDark, early }: Outlook, now: Date, time: (at: Date) => string): string {
  if (cloud != null && cloud > 0.7) return 'Cloudy';
  if (!getsDark) return 'Never dark';
  // The Moon is up for all but a scrap of it.
  if (!from || !to || darkHours < 1 || to <= now) return 'Bright Moon';
  if (early) return `Dark until ${time(to)}`;
  return from <= now ? 'Dark now' : `Dark from ${time(from)}`;
}

export const NIGHTS = 14;
export const outlooks = (now: Date, place: LatLon, clouds: Clouds | null, count = NIGHTS) =>
  Array.from({ length: count }, (_, i) => outlook(scoreNight(now, i, place), clouds));

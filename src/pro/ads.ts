/**
 * Ads, kept to one place: a person without Pro can choose to watch one and have Pro until morning.
 * Nothing plays unasked, and nothing appears on Tonight, in Astro Walk, in Moments or in the opening.
 */
import { DAY_MS } from '../astro/ephemeris';
import { getState, update } from '../lib/store';
import { practiceAd } from '../ui/practice-ad';
import { hasPro, STORE } from './access';

/** Once a week, so it is a taste of Pro and the 7-day pass is still worth having. */
const EVERY = 7 * DAY_MS;

/** Plays one ad and says whether it was watched to the end. A live build has none until an ad network is connected here. */
const play: (() => Promise<boolean>) | null = STORE === 'practice' ? practiceAd : null;

export const canWatchAd = (now = Date.now()) => !!play && !hasPro() && now - getState().adSeen >= EVERY;

/** The next six in the morning, when the sky is light again. */
export function untilMorning(now: Date): Date {
  const morning = new Date(now);
  morning.setHours(6, 0, 0, 0);
  if (morning <= now) morning.setDate(morning.getDate() + 1);
  return morning;
}

export async function watchAd(): Promise<boolean> {
  if (!play || !(await play())) return false;
  const now = new Date();
  update({ adSeen: now.getTime(), adUntil: untilMorning(now).getTime() });
  return true;
}

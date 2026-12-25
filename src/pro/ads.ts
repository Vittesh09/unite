/**
 * Ads, kept to one place: a person without Pro can choose to watch one and have Pro until morning.
 * Nothing plays unasked, and nothing appears on Home, in Astro Walk, in Moments or in the opening.
 */
import { DAY_MS } from '../astro/ephemeris';
import { getState, update } from '../lib/store';
import { practiceAd } from '../ui/practice-ad';
import { hasPro } from './access';

/** Once a week, so it is a taste of Pro and the 7-day pass is still worth having. */
const EVERY = 7 * DAY_MS;

/** Plays one ad and says whether it was watched to the end. There is none until an ad network is connected here. VITE_ADS=practice tries out the way in. */
const play: (() => Promise<boolean>) | null = import.meta.env.VITE_ADS === 'practice' ? practiceAd : null;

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

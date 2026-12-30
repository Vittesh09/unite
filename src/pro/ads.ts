/**
 * Ads, kept to one place. They are only in News, and in the Pro tray for someone who chooses to watch one.
 * Nothing appears on Home, in Explore, in Astro Walk, in Moments or in the opening, and with Pro there are none at all.
 */
import { DAY_MS } from '../astro/ephemeris';
import { ADS, playReward } from '../lib/native-ads';
import { getState, subscribe, update } from '../lib/store';
import { practiceAd } from '../ui/practice-ad';
import { hasPro } from './access';
import { FEATURES, type Feature } from './features';

/** Once a week, so it is a taste of Pro and the 7-day pass is still worth having. */
const EVERY = 7 * DAY_MS;

/** Plays one ad and says whether it was watched to the end. */
const play: (() => Promise<boolean>) | null = ADS === 'practice' ? practiceAd : ADS ? playReward : null;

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

/** Anyone without Pro, a pass or an evening of Pro. */
export const showsAds = () => !hasPro();

/** Runs `then` whenever ads may have to come or go. Returns a function that stops it. */
export function onAdsChange(then: () => void): () => void {
  let before = showsAds();
  return subscribe((_, changed) => {
    if (!(['pro', 'passUntil', 'adUntil', 'reviewUntil'] as const).some((key) => changed.has(key))) return;
    const now = showsAds();
    if (now !== before) { before = now; then(); }
  });
}

/** An ad comes after this many stories, so the first thing anyone sees in News is news. */
export const STORIES_BETWEEN = 6;
/** The list with a gap for an ad after every sixth story. `before` is how many stories already came. Nothing follows the last story but the end. */
export function withAds<T>(stories: T[], before = 0): (T | null)[] {
  return stories.flatMap((story, i) => ((before + i) && (before + i) % STORIES_BETWEEN === 0 ? [null, story] : [story]));
}

/** When no ad comes, the place shows one thing Pro opens, a different one each time. Only those with a picture. */
const SHOWN = (Object.keys(FEATURES) as Feature[]).filter((f) => FEATURES[f].picture && f !== 'posters' && f !== 'skies');
let turn = 0;
export const nextFeature = (): Feature => SHOWN[turn++ % SHOWN.length];

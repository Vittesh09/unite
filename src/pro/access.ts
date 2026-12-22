/** Who has Unite Pro, and buying it through the App Store or Google Play. */
import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';
import { DAY_MS } from '../astro/ephemeris';
import { getState, update } from '../lib/store';

/**
 * How buying works in this build, set by VITE_STORE when it is made.
 * `live` sells through the stores. `practice` acts out every purchase and charges nothing, for trying things out.
 * Left out, all of Pro is open to everyone.
 */
export const STORE = import.meta.env.VITE_STORE as 'live' | 'practice' | undefined;
export const SELLING = STORE === 'live' || STORE === 'practice';

const FOREVER = 'unite_pro_lifetime';
export const PASS = 'unite_week_pass';
export const PLANS = [
  { id: FOREVER, name: 'Forever', price: '₹999', every: 'once', note: 'Pay once. Comes with a free Moment.' },
  { id: PASS, name: '7-day pass', price: '₹79', every: 'once', note: 'For a trip. It ends by itself.' },
] as const;

/** What can be bought for one Moment. Whoever has the poster and the video also gets the wallpaper. */
export const KEEPSAKES = [
  { id: 'unite_moment_set', name: 'All three', note: 'Poster, video and wallpaper', price: '₹129', parts: ['print', 'video'] },
  { id: 'unite_sky_poster', name: 'Poster', note: 'Ready to print and frame', price: '₹49', parts: ['print'] },
  { id: 'unite_moment_video', name: 'Video', note: 'The sky turning back', price: '₹99', parts: ['video'] },
] as const;

const WEEK_MS = 7 * DAY_MS;
/** A second pass adds to the first. */
export const passAfter = (until: number, now: number) => Math.max(until, now) + WEEK_MS;
export const hasPass = (now = Date.now()) => getState().passUntil > now;
/** Google's reviewers don't buy things, so a code opens everything for them for a while. */
const isReviewing = () => getState().reviewUntil > Date.now();
export const hasPro = () => !SELLING || getState().pro || hasPass() || getState().adUntil > Date.now() || isReviewing();
/** The one Moment that comes with Pro for good. */
export const hasGift = () => SELLING && ((getState().pro && !getState().giftUsed) || isReviewing());

/**
 * The SHA-256 of the reviewer's code, set by VITE_REVIEW_HASH when a build is made. The code itself is only ever in Play Console.
 * Left out, there is nowhere to enter one.
 */
const REVIEW_HASH = import.meta.env.VITE_REVIEW_HASH as string | undefined;
export const takesCode = () => SELLING && !!REVIEW_HASH && Capacitor.getPlatform() !== 'ios';
export async function enterCode(code: string, hash = REVIEW_HASH): Promise<boolean> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code.trim()));
  const seen = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (!hash || seen !== hash.toLowerCase()) return false;
  update({ reviewUntil: Date.now() + 30 * DAY_MS });
  return true;
}

let openPlans: (reason?: string, then?: () => void) => void = () => {};
export const setPlansOpener = (open: typeof openPlans) => { openPlans = open; };
export const showPlans = (reason?: string) => openPlans(reason);

/** Runs `then` for people with Pro. Everyone else sees the plans, and carries on to `then` once they have it. */
export function withPro(reason: string, then: () => void) {
  if (hasPro()) then();
  else openPlans(reason, then);
}

/** Only Google reports a state, and 1 means the payment went through. */
const paid = (state?: string) => state == null || state === '1';
/** Used up when bought, so each can be bought again. */
const usedUp = (id: string) => id !== FOREVER;

/** Prices as each store shows them in the person's own currency. Empty when the store can't be reached. */
export async function storePrices(): Promise<Map<string, string>> {
  const prices = new Map<string, string>();
  if (!Capacitor.isNativePlatform() || STORE === 'practice') return prices;
  const productIdentifiers = [...(SELLING ? PLANS : []), ...KEEPSAKES].map((p) => p.id);
  try {
    const { products } = await NativePurchases.getProducts({ productIdentifiers, productType: PURCHASE_TYPE.INAPP });
    products.forEach((p) => prices.set(p.identifier, p.priceString));
  } catch { /* The usual prices stay up. */ }
  return prices;
}

export type Bought = 'paid' | 'waiting' | 'cancelled' | 'failed';

function unlock(id: string) {
  if (id === FOREVER) update({ pro: true });
  else if (id === PASS) update({ passUntil: passAfter(getState().passUntil, Date.now()) });
}

export async function buy(id: string): Promise<Bought> {
  if (STORE === 'practice') {
    await new Promise((resolve) => { setTimeout(resolve, 700); });
    unlock(id);
    return 'paid';
  }
  try {
    const { purchaseState } = await NativePurchases.purchaseProduct({ productIdentifier: id, productType: PURCHASE_TYPE.INAPP, ...(usedUp(id) ? { isConsumable: true } : {}) });
    // Paying in cash on Android stays pending until the money arrives.
    if (!paid(purchaseState)) return 'waiting';
    unlock(id);
    return 'paid';
  } catch (error) {
    return /cancel/i.test(String((error as Error)?.message ?? error)) ? 'cancelled' : 'failed';
  }
}

/** What to tell someone whose purchase did not go through. */
export const whyNot = (result: Exclude<Bought, 'paid'>) => (!Capacitor.isNativePlatform() ? 'You can buy this in the phone app'
  : result === 'waiting' ? 'Your payment is still going through' : result === 'cancelled' ? 'Nothing was charged' : 'Couldn’t reach the store. Nothing was charged.');

/** Asks the store whether this person owns Pro. A failed check never takes it away. */
export async function checkPro(restore = false): Promise<boolean> {
  if (STORE !== 'live' || !Capacitor.isNativePlatform()) return !SELLING || getState().pro;
  try {
    if (restore) await NativePurchases.restorePurchases();
    const { purchases } = await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.INAPP });
    const active = purchases.some((p) => p.productIdentifier === FOREVER && paid(p.purchaseState) && !p.revocationDate);
    update({ pro: active });
    return active;
  } catch {
    return getState().pro;
  }
}

/** Who has Unite Pro, and buying it through the App Store or Google Play. */
import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';
import { DAY_MS } from '../astro/ephemeris';
import { homeZone } from '../lib/home';
import { getState, update } from '../lib/store';
import { keep, type Moment } from './moments';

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

/** What the store asks for it. Until that is known, the rupee price, but only for someone in India. */
export const priceOf = (found: Map<string, string>, item: { id: string; price: string }) => found.get(item.id) ?? (STORE === 'practice' || homeZone === 'Asia/Kolkata' ? item.price : '');

export type Bought = 'paid' | 'waiting' | 'cancelled' | 'failed';

function unlock(id: string) {
  if (id === FOREVER) update({ pro: true });
  else if (id === PASS) update({ passUntil: passAfter(getState().passUntil, Date.now()) });
}

/**
 * On Google Play a payment can finish long after someone leaves the payment page, as with UPI or cash,
 * and Android may close Unite while a payment app is open. So what was paid for is looked up again and given then.
 * Google returns the money after three days for anything the app never confirms.
 */
const onPlay = () => STORE === 'live' && Capacitor.getPlatform() === 'android';
let buying = false;
let onGiven: (id: string) => void = () => {};
/** Runs `listener` when something paid for earlier has just been given. */
export const setGivenListener = (listener: typeof onGiven) => { onGiven = listener; };

/** Gives what one receipt paid for, once. False when it was for a Moment that isn't known any more. */
function give(id: string, receipt: string): boolean {
  const { given, awaiting } = getState();
  if (given.includes(receipt)) return true;
  const keepsake = KEEPSAKES.find((k) => k.id === id);
  if (keepsake) {
    const moment = awaiting.find((a) => a.id === id)?.moment;
    if (!moment) return false;
    keep(getState().moments.find((m) => m.id === moment.id) ?? moment, keepsake.parts);
  } else unlock(id);
  update({ given: [...given, receipt].slice(-50), awaiting: awaiting.filter((a) => a.id !== id) });
  return true;
}

/** Asks Google Play what has been paid for, and gives whatever is still owed. */
async function collect() {
  const { purchases } = await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.INAPP });
  const given: string[] = [];
  for (const { productIdentifier: id, purchaseToken: receipt, purchaseState, isAcknowledged } of purchases) {
    if (!receipt || !paid(purchaseState)) continue;
    const isNew = !getState().given.includes(receipt) && !(id === FOREVER && getState().pro);
    if (!give(id, receipt)) continue;
    if (isNew) given.push(id);
    try {
      if (usedUp(id)) await NativePurchases.consumePurchase({ purchaseToken: receipt });
      else if (!isAcknowledged) await NativePurchases.acknowledgePurchase({ purchaseToken: receipt });
    } catch { /* It is already theirs. Google is told again next time. */ }
  }
  return { given, owned: purchases.some((p) => p.productIdentifier === FOREVER && paid(p.purchaseState)), waiting: purchases.filter((p) => !paid(p.purchaseState)).map((p) => p.productIdentifier) };
}

const isPending = (error: unknown) => /pending/i.test(`${(error as { code?: string })?.code ?? ''} ${(error as Error)?.message ?? error}`);

async function buyOnPlay(id: string, moment?: Moment): Promise<Bought> {
  buying = true;
  try {
    // An earlier payment for the same thing may have gone through since. Nobody should pay twice.
    const before = await collect();
    const theirs = !moment || getState().moments.some((m) => m.id === moment.id && KEEPSAKES.find((k) => k.id === id)?.parts.every((part) => m.parts.includes(part)));
    before.given.filter((x) => x !== id || !theirs).forEach((x) => onGiven(x));
    if (before.given.includes(id) && theirs) return 'paid';
    if (before.waiting.includes(id)) return 'waiting';
    update({ awaiting: [...getState().awaiting.filter((a) => a.id !== id), { id, moment }] });
    // Paid for, but for a Moment that was lost: it goes to this one instead.
    if (moment && (await collect()).given.includes(id)) return 'paid';
    const { purchaseState, purchaseToken } = await NativePurchases.purchaseProduct({ productIdentifier: id, productType: PURCHASE_TYPE.INAPP, ...(usedUp(id) ? { isConsumable: true } : {}) });
    if (!paid(purchaseState)) return 'waiting';
    give(id, purchaseToken ?? `${id} ${Date.now()}`);
    return 'paid';
  } catch (error) {
    if (isPending(error)) return 'waiting';
    if (!/cancel/i.test(String((error as Error)?.message ?? error))) return 'failed';
    update({ awaiting: getState().awaiting.filter((a) => a.id !== id) });
    return 'cancelled';
  } finally {
    buying = false;
  }
}

/** `moment` is the night a keepsake is for. */
export async function buy(id: string, moment?: Moment): Promise<Bought> {
  if (STORE === 'practice') {
    await new Promise((resolve) => { setTimeout(resolve, 700); });
    unlock(id);
    return 'paid';
  }
  if (onPlay()) return buyOnPlay(id, moment);
  try {
    const { purchaseState } = await NativePurchases.purchaseProduct({ productIdentifier: id, productType: PURCHASE_TYPE.INAPP, ...(usedUp(id) ? { isConsumable: true } : {}) });
    if (!paid(purchaseState)) return 'waiting';
    unlock(id);
    return 'paid';
  } catch (error) {
    if (isPending(error)) return 'waiting';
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
    if (onPlay()) {
      if (buying) return getState().pro;
      const { given, owned } = await collect();
      update({ pro: owned });
      given.forEach((id) => onGiven(id));
      return owned;
    }
    if (restore) await NativePurchases.restorePurchases();
    const { purchases } = await NativePurchases.getPurchases({ productType: PURCHASE_TYPE.INAPP });
    const active = purchases.some((p) => p.productIdentifier === FOREVER && paid(p.purchaseState) && !p.revocationDate);
    update({ pro: active });
    return active;
  } catch {
    return getState().pro;
  }
}

/** Who has Unite Pro, and buying it through the App Store or Google Play. */
import { Capacitor } from '@capacitor/core';
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';
import { getState, update } from '../lib/store';

/**
 * Selling is switched on when building: VITE_SELL_PRO=on npm run build.
 * Until the products below exist in both stores, everything stays open.
 */
export const SELLING = import.meta.env.VITE_SELL_PRO === 'on';

export const PLANS = [
  { id: 'unite_pro_lifetime', name: 'Forever', price: '₹999', every: 'once', note: 'Pay once. Yours for good.' },
  { id: 'unite_pro_yearly', name: 'Yearly', price: '₹399', every: 'a year', note: 'Cancel whenever you like.' },
] as const;
export type Plan = (typeof PLANS)[number];
export const POSTER = { id: 'unite_sky_poster', price: '₹149' };
const YEARLY = 'unite_pro_yearly';
/** Google Play needs the base plan as well as the product. */
const BASE_PLAN = 'yearly';

/** Posters are sold on their own from the start. Pro includes them once it is on sale. */
export const hasAllPosters = () => SELLING && getState().pro;

export const hasPro = () => !SELLING || getState().pro;

let openPlans: (reason?: string) => void = () => {};
export const setPlansOpener = (open: typeof openPlans) => { openPlans = open; };
export const showPlans = (reason?: string) => openPlans(reason);

/** Runs `then` for people with Pro, and shows the plans to everyone else. */
export function withPro(reason: string, then: () => void) {
  if (hasPro()) then();
  else openPlans(reason);
}

/** Only Google reports a state, and 1 means the payment went through. */
const paid = (state?: string) => state == null || state === '1';
const kind = (id: string) => (id === YEARLY ? PURCHASE_TYPE.SUBS : PURCHASE_TYPE.INAPP);

/** Prices as each store shows them in the person's own currency. Empty when the store can't be reached. */
export async function storePrices(): Promise<Map<string, string>> {
  const prices = new Map<string, string>();
  if (!Capacitor.isNativePlatform()) return prices;
  for (const productType of [PURCHASE_TYPE.INAPP, PURCHASE_TYPE.SUBS]) {
    const productIdentifiers = [...(SELLING ? PLANS.map((p) => p.id) : []), POSTER.id].filter((id) => kind(id) === productType);
    if (!productIdentifiers.length) continue;
    try {
      const { products } = await NativePurchases.getProducts({ productIdentifiers, productType });
      products.forEach((p) => prices.set(p.identifier, p.priceString));
    } catch { /* The other kind may still load. */ }
  }
  return prices;
}

export type Bought = 'paid' | 'waiting' | 'cancelled' | 'failed';

export async function buy(id: string): Promise<Bought> {
  try {
    const { purchaseState } = await NativePurchases.purchaseProduct({
      productIdentifier: id, productType: kind(id), ...(id === YEARLY ? { planIdentifier: BASE_PLAN } : {}), ...(id === POSTER.id ? { isConsumable: true } : {}),
    });
    // Paying in cash on Android stays pending until the money arrives.
    if (!paid(purchaseState)) return 'waiting';
    if (id !== POSTER.id) update({ pro: true });
    return 'paid';
  } catch (error) {
    return /cancel/i.test(String((error as Error)?.message ?? error)) ? 'cancelled' : 'failed';
  }
}

/** Asks the store what this person owns. A failed check never takes Pro away. */
export async function checkPro(restore = false): Promise<boolean> {
  if (!SELLING || !Capacitor.isNativePlatform()) return hasPro();
  try {
    if (restore) await NativePurchases.restorePurchases();
    const owned = (await Promise.all([PURCHASE_TYPE.INAPP, PURCHASE_TYPE.SUBS].map((productType) => NativePurchases.getPurchases({ productType })))).flatMap((r) => r.purchases);
    const active = owned.some((p) => PLANS.some((plan) => plan.id === p.productIdentifier)
      && paid(p.purchaseState) && !p.revocationDate
      && (p.productIdentifier !== YEARLY || p.isActive !== false));
    update({ pro: active });
    return active;
  } catch {
    return getState().pro;
  }
}

import { beforeEach, expect, it, vi } from 'vitest';
import type { Moment } from '../src/pro/moments';

/** A stand-in for Google Play that remembers what is owned until it is used up. */
interface Receipt { productIdentifier: string; purchaseToken: string; purchaseState: string; isAcknowledged: boolean }
const play = vi.hoisted(() => ({ owned: [] as Receipt[], next: 'paid' as 'paid' | 'pending' | 'cancel' | 'killed', count: 0, offline: false, consumeFails: false }));
vi.mock('@capacitor/core', async (original) => ({ ...(await original<object>()), Capacitor: { getPlatform: () => 'android', isNativePlatform: () => true } }));
vi.mock('@capgo/native-purchases', () => ({
  PURCHASE_TYPE: { INAPP: 'inapp' },
  NativePurchases: {
    async getPurchases() { if (play.offline) throw new Error('offline'); return { purchases: play.owned.map((r) => ({ ...r })) }; },
    async consumePurchase({ purchaseToken }: { purchaseToken: string }) { if (play.consumeFails) throw new Error('offline'); play.owned = play.owned.filter((r) => r.purchaseToken !== purchaseToken); },
    async acknowledgePurchase({ purchaseToken }: { purchaseToken: string }) { play.owned.find((r) => r.purchaseToken === purchaseToken)!.isAcknowledged = true; },
    async purchaseProduct({ productIdentifier, isConsumable }: { productIdentifier: string; isConsumable?: boolean }) {
      if (play.owned.some((r) => r.productIdentifier === productIdentifier)) throw new Error('Item already owned');
      if (play.next === 'cancel') throw new Error('User cancelled the purchase');
      play.count += 1;
      const receipt = { productIdentifier, purchaseToken: `receipt-${play.count}`, purchaseState: play.next === 'pending' ? '2' : '1', isAcknowledged: play.next === 'paid' };
      if (play.next !== 'paid' || !isConsumable) play.owned.push(receipt);
      if (play.next === 'pending') throw new Error('Purchase is pending');
      if (play.next === 'killed') throw new Error('Billing service disconnected');
      return receipt;
    },
  },
}));

const night = (id: string): Moment => ({ id, kind: 'met', title: '', date: `2020-01-0${id}`, time: '21:00', place: { lat: 19, lon: 73 }, placeName: 'Mumbai', zone: 'Asia/Kolkata', style: 'Midnight', names: false, parts: [] });
const goesThrough = () => play.owned.forEach((r) => { r.purchaseState = '1'; });

async function open() {
  vi.resetModules();
  vi.stubEnv('VITE_STORE', 'live');
  const access = await import('../src/pro/access');
  const { getState } = await import('../src/lib/store');
  const told: string[] = [];
  access.setGivenListener((id) => told.push(id));
  return { ...access, getState, told };
}

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
  Object.assign(play, { owned: [], next: 'paid', count: 0, offline: false, consumeFails: false });
});

it('opens a 7-day pass whose payment finished after Unite was closed, once', async () => {
  play.next = 'pending';
  expect(await (await open()).buy('unite_week_pass')).toBe('waiting');
  let app = await open();
  await app.checkPro();
  expect(app.hasPass()).toBe(false);
  goesThrough();
  play.consumeFails = true;
  await app.checkPro();
  expect(app.hasPass()).toBe(true);
  expect(app.told).toEqual(['unite_week_pass']);
  const { passUntil } = app.getState();
  play.consumeFails = false;
  app = await open();
  await app.checkPro();
  expect(app.getState().passUntil).toBe(passUntil);
  expect(app.told).toEqual([]);
  expect(play.owned).toEqual([]);
});

it('gives a late payment to the Moment it was for, and lets the next one be bought', async () => {
  play.next = 'pending';
  let app = await open();
  expect(await app.buy('unite_moment_set', night('1'))).toBe('waiting');
  // Another night can't take its place while the first is unpaid.
  expect(await app.buy('unite_moment_set', night('2'))).toBe('waiting');
  goesThrough();
  play.next = 'paid';
  app = await open();
  expect(await app.buy('unite_moment_set', night('2'))).toBe('paid');
  expect(app.told).toEqual(['unite_moment_set']);
  expect(app.getState().moments.map((m) => [m.id, m.parts])).toEqual([['2', ['print', 'video']], ['1', ['print', 'video']]]);
  expect(play.count).toBe(2);
});

it('never charges twice when Android closed Unite during the payment', async () => {
  play.next = 'killed';
  expect(await (await open()).buy('unite_sky_poster', night('1'))).toBe('failed');
  const app = await open();
  expect(await app.buy('unite_sky_poster', night('1'))).toBe('paid');
  expect(play.count).toBe(1);
  expect(app.getState().moments[0].parts).toEqual(['print']);
});

it('confirms Pro bought with a late payment, so Google does not refund it', async () => {
  play.next = 'pending';
  const app = await open();
  expect(await app.buy('unite_pro_lifetime')).toBe('waiting');
  goesThrough();
  expect(await app.checkPro()).toBe(true);
  expect(app.getState().pro).toBe(true);
  expect(play.owned[0].isAcknowledged).toBe(true);
  play.offline = true;
  expect(await app.checkPro()).toBe(true);
});

it('gives nothing for a cancelled payment and forgets it', async () => {
  play.next = 'cancel';
  const app = await open();
  expect(await app.buy('unite_week_pass')).toBe('cancelled');
  expect(app.getState().awaiting).toEqual([]);
  expect(app.hasPro()).toBe(false);
  play.next = 'paid';
  expect(await app.buy('unite_week_pass')).toBe('paid');
  expect(await app.buy('unite_week_pass')).toBe('paid');
  expect(app.getState().passUntil).toBeGreaterThan(Date.now() + 13 * 86_400_000);
});

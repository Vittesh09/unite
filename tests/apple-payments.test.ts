import { beforeEach, expect, it, vi } from 'vitest';

/** A stand-in for the App Store, which keeps a payment until the app says it was given. */
const apple = vi.hoisted(() => ({ held: [] as { productIdentifier: string; transactionId: string; revocationDate?: string }[], owned: [] as { productIdentifier: string; purchaseDate?: string; revocationDate?: string }[], next: 'paid', count: 0, finishFails: false, changed: () => {} }));
vi.mock('@capacitor/core', async (original) => ({ ...(await original<object>()), Capacitor: { getPlatform: () => 'ios', isNativePlatform: () => true } }));
vi.mock('@capgo/native-purchases', () => ({
  PURCHASE_TYPE: { INAPP: 'inapp' },
  NativePurchases: {
    async addListener(_: string, run: () => void) { apple.changed = run; },
    async getUnfinishedTransactions() { return { transactions: [...apple.held] }; },
    async finishTransaction({ transactionId }: { transactionId: string }) { if (apple.finishFails) throw new Error('offline'); apple.held = apple.held.filter((t) => t.transactionId !== transactionId); },
    async getPurchases() { return { purchases: apple.owned }; },
    async purchaseProduct({ productIdentifier }: { productIdentifier: string }) {
      if (apple.next === 'cancel') throw new Error('User cancelled');
      if (apple.next === 'pending') throw new Error('Transaction pending');
      apple.count += 1;
      const bought = { productIdentifier, transactionId: String(apple.count) };
      apple.held.push(bought);
      return bought;
    },
  },
}));

async function open() {
  vi.resetModules();
  vi.stubEnv('VITE_STORE', 'live');
  const access = await import('../src/pro/access');
  const { getState } = await import('../src/lib/store');
  const told: string[] = [];
  access.setGivenListener((id) => told.push(id));
  access.watchPayments();
  return { ...access, getState, told };
}

beforeEach(() => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
  Object.assign(apple, { held: [], owned: [], next: 'paid', count: 0, finishFails: false });
});

it('gives a pass a parent agreed to later, once', async () => {
  apple.next = 'pending';
  let app = await open();
  expect(await app.buy('unite_week_pass')).toBe('waiting');
  expect(app.hasPass()).toBe(false);
  apple.held.push({ productIdentifier: 'unite_week_pass', transactionId: '9' });
  apple.finishFails = true;
  apple.changed();
  await vi.waitFor(() => expect(app.told).toEqual(['unite_week_pass']));
  const { passUntil } = app.getState();
  apple.finishFails = false;
  app = await open();
  await app.checkPro();
  expect(app.getState().passUntil).toBe(passUntil);
  expect(app.told).toEqual([]);
  expect(apple.held).toEqual([]);
});

it('does not charge again for a pass that went through meanwhile', async () => {
  apple.held.push({ productIdentifier: 'unite_week_pass', transactionId: '9' });
  const app = await open();
  expect(await app.buy('unite_week_pass')).toBe('paid');
  expect(apple.count).toBe(0);
  expect(app.hasPass()).toBe(true);
});

it('adds two passes together, and gives nothing for a cancelled or returned one', async () => {
  const app = await open();
  apple.next = 'cancel';
  expect(await app.buy('unite_week_pass')).toBe('cancelled');
  apple.held.push({ productIdentifier: 'unite_week_pass', transactionId: '9', revocationDate: '2026-12-31' });
  await app.checkPro();
  expect(app.hasPass()).toBe(false);
  apple.next = 'paid';
  await app.buy('unite_week_pass');
  await app.buy('unite_week_pass');
  expect(app.getState().passUntil).toBeGreaterThan(Date.now() + 13 * 86_400_000);
  expect(apple.held).toEqual([]);
});

it('opens Pro, and keeps it', async () => {
  const app = await open();
  expect(await app.buy('unite_pro_lifetime')).toBe('paid');
  apple.owned = [{ productIdentifier: 'unite_pro_lifetime' }];
  expect(await app.checkPro()).toBe(true);
  expect(app.getState().pro).toBe(true);
});

it('brings back a pass that is still running, and no other', async () => {
  const DAY = 86_400_000;
  const bought = (daysAgo: number, more = {}) => ({ productIdentifier: 'unite_week_pass', purchaseDate: new Date(Date.now() - daysAgo * DAY).toISOString(), ...more });
  const app = await open();
  apple.owned = [bought(40), bought(1, { revocationDate: '2026-12-31' })];
  await app.checkPro();
  expect(app.hasPass()).toBe(false);
  // Two bought together last for two weeks. Asking again adds nothing.
  apple.owned = [bought(2), bought(40), bought(3)];
  await app.checkPro();
  await app.checkPro();
  expect((app.getState().passUntil - Date.now()) / DAY).toBeCloseTo(11, 2);
  expect(app.getState().pro).toBe(false);
});

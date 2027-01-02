import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A phone's own list of notifications. Android goes on calling one pending after it was shown. */
const phone = vi.hoisted(() => ({ android: true, allowed: true, pending: new Map<number, { id: number; schedule: { at: Date } }>(), shown: new Set<number>(), tap: (_: unknown) => {} }));
vi.mock('@capacitor/core', async (load) => ({ ...await load<object>(), Capacitor: { isNativePlatform: () => true, getPlatform: () => (phone.android ? 'android' : 'ios') } }));
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: {
  checkPermissions: async () => ({ display: phone.allowed ? 'granted' : 'denied' }),
  checkExactNotificationSetting: async () => ({ exact_alarm: 'granted' }),
  createChannel: async () => {},
  getPending: async () => ({ notifications: [...phone.pending.values()] }),
  getDeliveredNotifications: async () => ({ notifications: [...phone.shown].map((id) => ({ id })) }),
  cancel: async ({ notifications }: { notifications: { id: number }[] }) => notifications.forEach(({ id }) => phone.pending.delete(id)),
  schedule: async ({ notifications }: { notifications: { id: number; schedule: { at: Date } }[] }) => notifications.forEach((n) => phone.pending.set(n.id, n)),
  addListener: async (name: string, run: (_: unknown) => void) => { if (name.endsWith('Performed')) phone.tap = run; },
} }));
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
vi.stubGlobal('window', globalThis);
vi.stubGlobal('document', { hidden: false, addEventListener: () => {} });
const { getState, update } = await import('../src/lib/store');
const { anyNew, arrived, checkArrived, markSeen, onAlertTap, planAlerts } = await import('../src/pro/alerts');

const HOUR = 3_600_000;
const first = () => Math.min(...getState().notices.filter((n) => !n.came).map((n) => n.at));
/** The time comes, and the phone shows what is due. */
function fire(at: number) {
  vi.setSystemTime(at + 2000);
  for (const [id, n] of phone.pending) if (+n.schedule.at <= at && phone.allowed) { phone.shown.add(id); if (!phone.android) phone.pending.delete(id); }
  if (!phone.android && !phone.allowed) for (const [id, n] of phone.pending) if (+n.schedule.at <= at) phone.pending.delete(id);
}

describe.each([['Android', true], ['iPhone', false]])('the dot on the bell, %s', (_, android) => {
  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 22, 12), toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    Object.assign(phone, { android, allowed: true });
    phone.pending.clear(); phone.shown.clear();
    update({ notices: [], alerts: { ...getState().alerts, events: true } });
    await planAlerts();
  });
  afterEach(() => vi.useRealTimers());

  it('is not there before anything has come', () => { expect(getState().notices.length).toBeGreaterThan(0); expect(anyNew()).toBe(false); });
  it('comes with a notification, stays through new plans, and goes once seen', async () => {
    const at = first();
    fire(at);
    await checkArrived();
    expect(anyNew()).toBe(true);
    await planAlerts(); await planAlerts();
    expect(arrived().map((n) => n.at)).toEqual([at]);
    markSeen();
    expect(anyNew()).toBe(false);
    await planAlerts();
    expect(anyNew()).toBe(false);
    expect(arrived()).toHaveLength(1);
  });
  it('comes by itself while the app is open', async () => {
    const at = first();
    await vi.advanceTimersByTimeAsync(at - Date.now() - 1);
    fire(at);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(anyNew()).toBe(true);
  });
  it('goes by itself after a day', async () => {
    const at = first();
    fire(at);
    await checkArrived();
    vi.setSystemTime(at + 23 * HOUR); expect(anyNew()).toBe(true);
    vi.setSystemTime(at + 24 * HOUR); expect(anyNew()).toBe(false);
    await checkArrived();
    expect(getState().notices.some((n) => n.at === at)).toBe(false);
  });
  it('never comes for one the phone did not show', async () => {
    phone.allowed = false;
    fire(first());
    await checkArrived();
    await planAlerts();
    expect(anyNew()).toBe(false);
  });
  it('goes when that notification is tapped, even if the tap started the app', async () => {
    onAlertTap(() => {});
    const at = first();
    fire(at);
    phone.tap({ notification: { extra: { sent: at } } });
    await checkArrived();
    expect(anyNew()).toBe(false);
    expect(arrived()).toHaveLength(1);
  });
  it('waits for one that the phone is holding back', async () => {
    const at = first();
    vi.setSystemTime(at + 2000);
    await checkArrived();
    expect(anyNew()).toBe(false);
    fire(at);
    await checkArrived();
    expect(anyNew()).toBe(true);
  });
});

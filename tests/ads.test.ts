import { beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
});

async function open(ads?: string) {
  vi.stubEnv('VITE_STORE', 'live');
  if (ads) vi.stubEnv('VITE_ADS', ads);
  return { ...(await import('../src/pro/ads')), ...(await import('../src/lib/store')) };
}

it('puts an ad after every sixth story and never first or last', async () => {
  const { withAds } = await open();
  const mixed = withAds(Array.from({ length: 13 }, (_, i) => i));
  expect(mixed.map((x, i) => (x === null ? i : -1)).filter((i) => i >= 0)).toEqual([6, 13]);
  expect(withAds([1, 2, 3, 4, 5, 6])).not.toContain(null);
  expect(withAds([])).toEqual([]);
});

it('keeps counting when older stories join', async () => {
  const { withAds } = await open();
  const all = Array.from({ length: 30 }, (_, i) => i);
  for (const cut of [1, 5, 6, 7, 12, 20]) expect([...withAds(all.slice(0, cut)), ...withAds(all.slice(cut), cut)]).toEqual(withAds(all));
});

it('has no ads with Pro, with a pass, or in an evening of Pro, and they come back when a pass is over', async () => {
  const { showsAds, onAdsChange, update } = await open();
  const told = vi.fn();
  onAdsChange(told);
  expect(showsAds()).toBe(true);
  update({ nightMode: true });
  expect(told).not.toHaveBeenCalled();
  update({ passUntil: Date.now() + 1e6 });
  expect([showsAds(), told.mock.calls.length]).toEqual([false, 1]);
  update({ pro: true });
  expect([showsAds(), told.mock.calls.length]).toEqual([false, 1]);
  update({ pro: false, passUntil: 0 });
  expect([showsAds(), told.mock.calls.length]).toEqual([true, 2]);
  update({ adUntil: Date.now() + 1e6 });
  expect(showsAds()).toBe(false);
});

it('offers an ad to watch only when a build has ads', async () => {
  expect((await open()).canWatchAd()).toBe(false);
  vi.resetModules();
  expect((await open('test')).canWatchAd()).toBe(true);
});

it('fills an empty place with something Pro opens, a different one each time', async () => {
  const { nextFeature } = await open();
  const { FEATURES } = await import('../src/pro/features');
  const seen = Array.from({ length: 6 }, nextFeature);
  expect(new Set(seen).size).toBe(6);
  seen.forEach((f) => expect(FEATURES[f].picture).toBe(true));
});

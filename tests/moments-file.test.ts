import { beforeEach, expect, it, vi } from 'vitest';
import type { Moment } from '../src/pro/moments';

const kept = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
const { forgetAll, getState, update } = await import('../src/lib/store');
const { bringBack, fileName, momentsFile, readMoments } = await import('../src/pro/moments-file');

const night = (id: string, more: Partial<Moment> = {}): Moment => ({
  id, kind: 'other', title: id, date: '2020-02-14', time: '21:00', timeSet: true,
  place: { lat: 19, lon: 73 }, placeName: 'Mumbai', zone: 'Asia/Kolkata', style: 'Midnight', names: false, ...more,
});
beforeEach(() => update({ moments: [] }));

it('brings every Moment back as it was after everything was deleted', () => {
  const moments = [night('a', { title: 'Asha “&” <Ravi>', names: true }), night('b', { timeSet: undefined, noTime: true, noPlace: true })];
  update({ moments, pro: true, passUntil: 5, given: ['r'], place: { lat: 1, lon: 2, source: 'manual' }, welcomed: true });
  const file = momentsFile(moments);
  forgetAll();
  expect(getState()).toMatchObject({ moments: [], welcomed: false, pro: true, passUntil: 5, given: ['r'] });
  expect(getState().place.source).toBe('default');
  expect(kept.get('unite.state.v3')).not.toContain('Asha');
  expect(bringBack(readMoments(file)!)).toBe(2);
  expect(JSON.parse(JSON.stringify(getState().moments))).toEqual(JSON.parse(JSON.stringify(moments)));
});

it('never doubles or overwrites one that is here', () => {
  update({ moments: [night('a', { title: 'Changed since' })] });
  expect(bringBack([night('a'), night('b'), night('b')])).toBe(1);
  expect(getState().moments.map((m) => m.title)).toEqual(['Changed since', 'b']);
});

it('takes nothing from a file that isn’t one of ours, and leaves out what makes no sense', () => {
  for (const text of ['', 'null', '[]', '{}', '{"kind":"unite-moments"}', '{"kind":"other","moments":[]}']) expect(readMoments(text)).toBeNull();
  const wrong = [null, 7, { ...night('x'), kind: 'constructor' }, night('x', { date: '2020-02-31' }), night('x', { time: '25:00' }), night('x', { zone: 'Moon/Base' }), night('x', { place: { lat: 91, lon: 0 } }), { ...night('x'), style: 'toString' }];
  const file = JSON.stringify({ kind: 'unite-moments', moments: [...wrong, { ...night('ok'), extra: 'no' }] });
  expect(readMoments(file)).toEqual([night('ok')]);
});

it('names the file after the day', () => expect(fileName(new Date(2027, 0, 3))).toBe('unite-moments-2027-01-03.json'));

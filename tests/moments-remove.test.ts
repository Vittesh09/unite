import { beforeEach, expect, it, vi } from 'vitest';
import type { Moment } from '../src/pro/moments';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const { getState, update } = await import('../src/lib/store');
const { forget, keep, madeName } = await import('../src/pro/moments');

const night = (id: string): Moment => ({
  id, kind: 'other', title: id, date: '2020-02-14', time: '21:00', timeSet: true,
  place: { lat: 19, lon: 73 }, placeName: 'Mumbai', zone: 'Asia/Kolkata', style: 'Midnight', names: false,
});
const ids = () => getState().moments.map((m) => m.id);

beforeEach(() => update({ moments: ['a', 'b', 'c'].map(night) }));

it('puts a removed night back where it was', () => {
  const back = forget('b');
  expect(ids()).toEqual(['a', 'c']);
  back();
  back();
  expect(ids()).toEqual(['a', 'b', 'c']);
});
it('keeps what changed in between', () => {
  const back = forget('c');
  forget('a');
  keep(night('d'));
  back();
  expect(ids()).toEqual(['d', 'b', 'c']);
});
it('leaves everything alone for a night that isn’t there', () => {
  forget('x')();
  expect(ids()).toEqual(['a', 'b', 'c']);
});
it('doesn’t call a kept night by the words on the button', () => expect(madeName('other')).toBe('Your moment'));

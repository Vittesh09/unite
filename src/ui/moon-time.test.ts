import { describe, expect, it } from 'vitest';
import { litShape } from './moon-time';

/** The turn of the two edges: the outer one, then where the light ends. */
const turns = (part: number) => [...litShape(part).matchAll(/A[\d.]+ 10 0 0 (\d)/g)].map((m) => Number(m[1]));

describe('the small Moon on the ring', () => {
  it('is lit on the right while it grows and on the left as it shrinks', () => {
    expect(turns(0.1)[0]).toBe(1);
    expect(turns(0.9)[0]).toBe(0);
  });
  it('is a thin edge before half, and bulges past the middle after', () => {
    expect(turns(0.1)).toEqual([1, 0]);
    expect(turns(0.4)).toEqual([1, 1]);
    expect(turns(0.6)).toEqual([0, 0]);
    expect(turns(0.9)).toEqual([0, 1]);
  });
});

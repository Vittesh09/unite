import { expect, it } from 'vitest';
import { cloudWords } from '../src/pro/clouds';

it('says how cloudy a night is in words', () => {
  expect([0, 0.2, 0.5, 0.84, 0.98].map(cloudWords)).toEqual(['Clear sky', 'Mostly clear', 'Partly cloudy', 'Mostly cloudy', 'Overcast']);
});

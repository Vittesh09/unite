import { expect, it } from 'vitest';
import { firstWidth } from '../src/ui/moon-globe';

it('starts with the smaller Moon map on an old WebView', () => {
  expect(firstWidth('Mozilla/5.0 (Linux; Android 11) Chrome/96.0.4664.104 Mobile Safari/537.36')).toBe(1);
  expect(firstWidth('Mozilla/5.0 (Linux; Android 16) Chrome/143.0.0.0 Mobile Safari/537.36')).toBe(0);
  expect(firstWidth('Mozilla/5.0 (iPhone) AppleWebKit/605.1.15')).toBe(0);
});

import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { getState } from '../src/lib/store';
import { enterCode, takesCode } from '../src/pro/access';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });

it('opens everything for a reviewer with the right code only, and shows no entry without one set', async () => {
  const hash = createHash('sha256').update('made-up-code').digest('hex');
  expect(takesCode()).toBe(false);
  expect(await enterCode('made-up-code', undefined)).toBe(false);
  expect(await enterCode('', hash)).toBe(false);
  expect(await enterCode('wrong', hash)).toBe(false);
  expect(getState().reviewUntil).toBe(0);
  expect(await enterCode(' made-up-code ', hash)).toBe(true);
  expect(getState().reviewUntil).toBeGreaterThan(Date.now());
});

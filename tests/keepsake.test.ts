import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
const { posterWords } = await import('../src/ui/keepsake');

describe('the words sent with a poster', () => {
  it('say where to get Unite', () => expect(posterWords(false, 'android')).toBe('Made with Unite\nhttps://play.google.com/store/apps/details?id=com.unite.astronomy'));
  it('are left out with Pro', () => expect(posterWords(true, 'android')).toBeUndefined());
  it('don’t send an iPhone to Google Play', () => expect(posterWords(false, 'ios')).toBeUndefined());
});

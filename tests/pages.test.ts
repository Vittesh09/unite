import { beforeEach, describe, expect, it, vi } from 'vitest';
import { pager } from '../src/ui/pages';

/** Just enough of a page: what is shown, how far it is scrolled, and a fade that ends when told to. */
let fades: { page: string; to: number; end(): void }[] = [];
const page = (name: string) => {
  const el = {
    hidden: false, inert: false, scrollTop: 0, style: { opacity: '1' },
    animate([, last]: { opacity: number }[]) {
      let end = () => {};
      let cancel = () => {};
      const finished = new Promise<void>((resolve, reject) => { end = resolve; cancel = () => reject(new Error('cancelled')); });
      fades.push({ page: name, to: last.opacity, end });
      return { finished, cancel };
    },
  };
  return el as unknown as HTMLElement;
};
const settle = async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); };
const endAll = async () => { fades.forEach((f) => f.end()); fades = []; await settle(); };

const calm = false;
beforeEach(() => {
  fades = [];
  vi.stubGlobal('window', { matchMedia: () => ({ matches: calm }) });
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => { void Promise.resolve().then(run); return 1; });
  vi.stubGlobal('getComputedStyle', (el: HTMLElement) => el.style);
});

describe('changing pages', () => {
  const setUp = async () => {
    const [a, b, c, cover] = ['a', 'b', 'c', 'cover'].map(page);
    const { bring, go } = pager([a, b, c], cover);
    const show = (el: HTMLElement) => { bring(el); return go(el); };
    await show(a);
    return { a, b, c, cover, show };
  };
  const shown = (...all: HTMLElement[]) => all.map((el) => !el.hidden);

  it('starts on one page without a fade', async () => {
    const { a, b, c, cover } = await setUp();
    expect(shown(a, b, c, cover)).toEqual([true, false, false, false]);
    expect(fades).toEqual([]);
  });
  it('fades one out as the other comes in, and keeps how far each was scrolled', async () => {
    const { a, b, show } = await setUp();
    a.scrollTop = 600;
    void show(b);
    await settle();
    expect(fades.map(({ page: name, to }) => [name, to])).toEqual([['a', 0], ['b', 1]]);
    expect([a.inert, b.inert]).toEqual([true, false]);
    await endAll();
    expect(shown(a, b)).toEqual([false, true]);
    a.scrollTop = 0;
    void show(a);
    expect(a.scrollTop).toBe(600);
  });
  it('lands on the last of several quick taps', async () => {
    const { a, b, c, cover, show } = await setUp();
    void show(b); void show(c);
    await settle();
    void show(a); void show(b);
    await settle();
    await endAll();
    expect(shown(a, b, c, cover)).toEqual([false, true, false, false]);
    expect(b.style.opacity).toBe('1');
    expect(b.inert).toBe(false);
  });
  it('lays the cover over a page that stays as it was', async () => {
    const { a, b, cover, show } = await setUp();
    void show(cover);
    await settle();
    expect(fades.map((f) => f.page)).toEqual(['cover']);
    expect(a.style.opacity).toBe('1');
    await endAll();
    expect(shown(a, cover)).toEqual([false, true]);
    void show(b);
    await settle();
    expect(b.style.opacity).toBe('1');
    await endAll();
    expect(shown(a, b, cover)).toEqual([false, true, false]);
  });
});

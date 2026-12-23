/**
 * One page softly gives way to the next. Pages are full-screen and black, so while one fades out and the other fades in
 * nothing else shows. The cover, Astro Walk, lies over the rest: it alone fades, and the page beneath stays as it was.
 */
const MS = 200;
const EASE = 'cubic-bezier(0.25, 0.1, 0.25, 1)';
const frame = () => new Promise<void>((resolve) => { requestAnimationFrame(() => resolve()); });

export interface Turn {
  /** Called when the new page has been drawn and the fade is about to start, and again once it is over. */
  still?(on: boolean): void;
  done?(): void;
}

export function pager(pages: HTMLElement[], cover: HTMLElement) {
  const all = [...pages, cover];
  const places = new Map<HTMLElement, number>();
  const running = new Map<HTMLElement, Animation>();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  let turn = 0;
  let shown: HTMLElement | null = null;

  function hide(page: HTMLElement) {
    if (page.hidden) return;
    // Some browsers forget how far a page was scrolled once it is hidden.
    places.set(page, page.scrollTop);
    page.hidden = true;
  }

  /** From wherever it is now, so a change of mind halfway never jumps. */
  function fade(page: HTMLElement, to: number, move: number) {
    const from = Number(getComputedStyle(page).opacity);
    running.get(page)?.cancel();
    page.style.opacity = String(to);
    const by = calm.matches ? 0 : move;
    const animation = page.animate([
      { opacity: from, transform: `translateX(${to ? by * (1 - from) : 0}px)` },
      { opacity: to, transform: `translateX(${to ? 0 : by}px)` },
    ], { duration: MS, easing: EASE });
    running.set(page, animation);
    return animation.finished.catch(() => {});
  }

  /** Puts the page in place, still unseen, so that it can be filled and measured straight away. */
  function bring(page: HTMLElement) {
    if (page.hidden) {
      page.style.opacity = shown ? '0' : '1';
      page.hidden = false;
      if (page !== cover) page.scrollTop = places.get(page) ?? 0;
    }
    page.inert = false;
  }

  async function go(page: HTMLElement, { still, done }: Turn = {}) {
    const mine = ++turn;
    const before = shown;
    shown = page;
    if (!before) { all.forEach((p) => { p.hidden = p !== page; }); done?.(); return; }
    if (before === page) return;
    all.forEach((p) => { p.inert = p !== page; });
    // Two frames: one to lay it out, one to draw it.
    await frame();
    await frame();
    if (mine !== turn) return;
    still?.(true);
    const way = pages.indexOf(page) > pages.indexOf(before) ? 1 : -1;
    if (page === cover) await fade(cover, 1, 0);
    else if (!cover.hidden) {
      pages.forEach((p) => { if (p === page) p.style.opacity = '1'; else hide(p); });
      await fade(cover, 0, 0);
    } else await Promise.all(pages.filter((p) => !p.hidden).map((p) => fade(p, p === page ? 1 : 0, p === page ? 12 * way : -12 * way)));
    if (mine !== turn) return;
    all.forEach((p) => { if (p !== page) hide(p); });
    running.clear();
    still?.(false);
    done?.();
  }
  return { bring, go };
}

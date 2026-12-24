/** Movement that follows the scroll. Each part of the page hears how far through it the reader is, from 0 to 1, eased so that a mouse wheel's steps don't show. */
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

interface Track { el: HTMLElement; at: number; move: (at: number) => void; far: (box: DOMRect) => number }
const tracks: Track[] = [];
let running = false;

export const clamp = (v: number) => Math.min(1, Math.max(0, v));
function step() {
  let busy = false;
  for (const t of tracks) {
    const box = t.el.getBoundingClientRect();
    // Far from the screen it only needs to be in the right place, not to glide there.
    const near = box.bottom > -200 && box.top < innerHeight + 200;
    const to = t.far(box);
    const next = !near || calm.matches || t.at < 0 || Math.abs(to - t.at) < 0.0004 ? to : t.at + (to - t.at) * 0.14;
    if (next !== t.at) { t.at = next; t.move(next); }
    if (next !== to) busy = true;
  }
  running = busy;
  if (busy) requestAnimationFrame(step);
}
const wake = () => { if (!running) { running = true; requestAnimationFrame(step); } };
addEventListener('scroll', wake, { passive: true });
addEventListener('resize', wake);

/** 0 as it comes in at the bottom of the screen, 1 as it leaves at the top. */
export function past(el: HTMLElement, move: (at: number) => void) {
  tracks.push({ el, at: -1, move, far: (box) => clamp((innerHeight - box.top) / (innerHeight + box.height)) });
  wake();
}

/** Says when something can be seen, and when it can't, so nothing is drawn for nobody. */
export function whileSeen(el: Element, change: (seen: boolean) => void) {
  let near = false;
  const tell = () => change(near && !document.hidden);
  new IntersectionObserver(([e]) => { near = e.isIntersecting; tell(); }).observe(el);
  document.addEventListener('visibilitychange', tell);
}

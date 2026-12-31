/**
 * How everything that opens over a page comes and goes: up from below, and back down. Only its position and opacity
 * change, so the phone can do it without drawing anything again. With reduced motion it fades instead.
 */
import { EASE, EASE_AWAY, LEAVE_MS, OPEN_MS } from './motion';

const FADE_MS = 130;
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const leaving = new WeakMap<Element, () => void>();

/** Runs once what was just added has been drawn, or soon after if the page isn't being drawn at all. */
export function afterDrawn(then: () => void) {
  let done = false;
  const once = () => { if (!done) { done = true; then(); } };
  requestAnimationFrame(() => requestAnimationFrame(once));
  window.setTimeout(once, 400);
}

/**
 * Brings `el` up from below the screen. It is drawn there first: a heavy page would otherwise use up the whole
 * movement while it is still being laid out. `shade` darkens the page behind.
 */
export function slideIn(el: HTMLElement, shade?: HTMLElement, then?: () => void, [ms, ease]: readonly [number, string] = [OPEN_MS, EASE]) {
  leaving.get(el)?.();
  const calm = still();
  // Held at the start until it has been drawn.
  const from = calm ? { opacity: 0 } : { transform: `translateY(${below(el)}px)` };
  const to = calm ? { opacity: 1 } : { transform: 'none' };
  const move = el.animate([from, to], { duration: calm ? FADE_MS : ms, easing: calm ? 'linear' : ease, fill: 'backwards' });
  const dim = shade?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm ? FADE_MS : ms, easing: 'linear', fill: 'backwards' });
  move.pause();
  dim?.pause();
  afterDrawn(() => { move.play(); dim?.play(); });
  if (then) void move.finished.then(then, () => {});
}

/** Takes `el` down from wherever it is now, then calls `gone`, unless it is opened again on the way. */
export function slideOut(el: HTMLElement, shade: HTMLElement | undefined, gone: () => void, ms = LEAVE_MS) {
  if (leaving.has(el)) return;
  const calm = still();
  const [now, dark] = [getComputedStyle(el), shade && getComputedStyle(shade).opacity];
  const from = calm ? { opacity: now.opacity } : { transform: now.transform };
  const to = calm ? { opacity: 0 } : { transform: `translateY(${below(el)}px)` };
  const timing = { duration: calm ? FADE_MS : ms, easing: calm ? 'linear' : EASE_AWAY, fill: 'forwards' as const };
  const moves = [el.animate([from, to], timing), shade?.animate([{ opacity: dark }, { opacity: 0 }], timing)];
  let open = true;
  const end = (finished: boolean) => {
    if (!open) return;
    open = false;
    window.clearTimeout(late);
    leaving.delete(el);
    if (finished) gone();
    moves.forEach((m) => m?.cancel());
  };
  leaving.set(el, () => end(false));
  moves[0]!.onfinish = () => end(true);
  // A page in the background doesn't move, and must still close.
  const late = window.setTimeout(() => end(true), timing.duration + 200);
}

/** From where it stands to just past the bottom of the screen. */
function below(el: HTMLElement) {
  const box = el.getBoundingClientRect();
  const moved = new DOMMatrix(getComputedStyle(el).transform).m42;
  return Math.ceil(window.innerHeight - (box.top - moved)) + 2;
}

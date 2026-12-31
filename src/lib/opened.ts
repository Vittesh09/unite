/** Settles once the opening has finished, or right away when there is none. Whatever is heavy and can't be seen yet waits for it, so the opening stays smooth. */
let settle = () => {};
export const opened = new Promise<void>((resolve) => { settle = resolve; });
export const setOpened = () => settle();

/** A pause long enough for a frame, between the pieces of something long. */
export const breath = () => new Promise<void>((resolve) => { window.setTimeout(resolve, 16); });

/** When a finger last touched the screen or a page last moved. */
let stirred = 0;
if (typeof document !== 'undefined') for (const kind of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchmove', 'scroll']) {
  document.addEventListener(kind, () => { stirred = performance.now(); }, { capture: true, passive: true });
}
/** Resolves once nothing has moved for over a second. */
async function still() {
  for (let left = 1; left > 0;) {
    left = stirred ? stirred + 1200 - performance.now() : 0;
    if (left > 0) await new Promise((resolve) => { window.setTimeout(resolve, left); });
  }
}
let waiting = Promise.resolve();
/** Runs work that holds up the page for a moment, after `ms` and only while nothing moves, so that nobody sees it. One at a time, with a rest between. */
export function whenStill(ms: number, work: () => void) {
  window.setTimeout(() => {
    waiting = waiting.then(still).then(work).catch(() => {}).then(() => new Promise((resolve) => { window.setTimeout(resolve, 500); }));
  }, ms);
}

/** Settles once the Moon on Home is on screen. Its map is large, and the opening waits for it. */
let drawn = () => {};
export const moonDrawn = new Promise<void>((resolve) => { drawn = resolve; });
export const setMoonDrawn = () => drawn();

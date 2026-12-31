/** Press and hold. Always a second way to something that also has a button. */
import { feel } from './touch';

const HOLD_MS = 450;
/** A finger that moves further than this is scrolling. */
const STILL = 10;

/** Lifting the finger is a tap to the phone, and it lands on whatever has opened under it by then. */
function dropTap() {
  const drop = (event: Event) => { event.preventDefault(); event.stopImmediatePropagation(); };
  const done = () => { window.removeEventListener('click', drop, true); window.removeEventListener('pointerdown', done, true); };
  window.addEventListener('click', drop, true);
  window.addEventListener('pointerdown', done, true);
}

/** A finger that stays down would go on to select the words of whatever has opened. */
const HELD = 'is-held';
const unheld = () => document.documentElement.classList.remove(HELD);

/** Runs `then` once a finger has rested on `el`. */
export function onHold(el: HTMLElement, then: () => void) {
  let timer = 0;
  let from = { x: 0, y: 0 };
  let held = false;
  const stop = () => window.clearTimeout(timer);
  const hold = () => {
    stop();
    if (held) return;
    held = true;
    dropTap();
    feel('firm');
    then();
  };
  el.classList.add('can-hold');
  el.addEventListener('pointerdown', (event) => {
    stop();
    held = false;
    if (!event.isPrimary || event.button) return;
    from = { x: event.clientX, y: event.clientY };
    document.documentElement.classList.add(HELD);
    // Not when the touch is cancelled: the phone does that while the finger is still there.
    for (const end of ['pointerup', 'touchend']) window.addEventListener(end, unheld, { once: true, capture: true });
    timer = window.setTimeout(hold, HOLD_MS);
  });
  el.addEventListener('pointermove', (event) => { if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > STILL) stop(); });
  for (const end of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(end, stop);
  // Phones have a long press of their own, which may come first.
  el.addEventListener('contextmenu', (event) => { event.preventDefault(); hold(); });
}

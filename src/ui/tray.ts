/** A tray that slides up over whatever is open. Swiping it down, tapping above it, Escape or Android back closes it. */
import { pushBack } from '../lib/back';
import { h, iconButton, type Child } from '../lib/dom';
import { slideIn, slideOut } from './slide';

/** Let go past this much of its height, or this fast in pixels a millisecond, and it closes. */
const FAR = 0.25;
const FAST = 0.5;

export function openTray(title: string, ...content: Child[]) {
  const returnFocus = document.activeElement as HTMLElement | null;
  const heading = h('h2', { tabindex: '-1' }, title);
  const shade = h('div', { class: 'tray-shade' });
  const tray = h('section', { class: 'tray', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('span', { class: 'tray-grip', 'aria-hidden': 'true' }),
    h('header', { class: 'tray-head' }, heading, iconButton('close', 'Close', () => close())),
    h('div', { class: 'tray-body' }, content));
  const layer = h('div', { class: 'tray-layer' }, shade, tray);
  let open = true;
  const close = Object.assign(() => {
    if (!open) return;
    open = false;
    close.onclose?.();
    release();
    layer.classList.add('is-leaving');
    layer.inert = true;
    slideOut(tray, shade, () => layer.remove());
    returnFocus?.focus?.({ preventScroll: true });
  }, { onclose: undefined as (() => void) | undefined });
  const release = pushBack(close);
  shade.addEventListener('click', close);
  followFinger(tray, shade, close);
  document.body.append(layer);
  slideIn(tray, shade);
  // Moving the focus makes the phone lay the page out again, so that comes before the first movement.
  heading.focus({ preventScroll: true });
  return close;
}

/** The tray moves with a finger pulling down. Scrolling inside it still works, and only a pull from the top moves the tray. */
function followFinger(tray: HTMLElement, shade: HTMLElement, close: () => void) {
  let from: { x: number; y: number } | null = null;
  let last = { y: 0, time: 0 };
  let pull = 0;
  let speed = 0;
  let pulling = false;

  tray.addEventListener('touchstart', (event) => {
    const touch = event.touches[0];
    const typing = (event.target as Element).closest('input[type=text], input[type=search]');
    // A list inside it scrolls back to its top first.
    let scrolled = false;
    for (let el = event.target as Element | null; el && el !== tray; el = el.parentElement) scrolled ||= el.scrollTop > 0;
    from = event.touches.length === 1 && tray.scrollTop <= 0 && !typing && !scrolled ? { x: touch.clientX, y: touch.clientY } : null;
    pull = speed = 0;
    pulling = false;
  }, { passive: true });

  tray.addEventListener('touchmove', (event) => {
    if (!from) return;
    const { clientX: x, clientY: y } = event.touches[0];
    if (!pulling) {
      const down = y - from.y;
      if (Math.abs(down) < 6 && Math.abs(x - from.x) < 6) return;
      // Upwards or sideways is for scrolling.
      if (down <= Math.abs(x - from.x)) { from = null; return; }
      pulling = true;
      from.y = y;
      last = { y, time: event.timeStamp };
      tray.classList.remove('is-returning');
    }
    event.preventDefault();
    pull = Math.max(0, y - from.y);
    speed = (y - last.y) / Math.max(1, event.timeStamp - last.time);
    last = { y, time: event.timeStamp };
    tray.style.transform = `translateY(${pull}px)`;
    shade.style.opacity = String(1 - Math.min(1, pull / tray.offsetHeight));
  }, { passive: false });

  const letGo = (event: TouchEvent) => {
    if (!pulling) return;
    pulling = false;
    from = null;
    // A finger that stopped before lifting isn't a flick.
    const flicked = speed > FAST && event.timeStamp - last.time < 80;
    if (event.type === 'touchend' && (pull > tray.offsetHeight * FAR || flicked)) { close(); return; }
    tray.classList.add('is-returning');
    tray.style.transform = shade.style.opacity = '';
  };
  tray.addEventListener('touchend', letGo);
  tray.addEventListener('touchcancel', letGo);
}

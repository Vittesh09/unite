/** Says that there is a newer Unite, just above the tab bar on Home. A cross or a swipe puts it away until the version after that one. */
import { h, icon, iconButton } from '../lib/dom';
import { getState, update } from '../lib/store';
import { updateNow, updateWaiting } from '../lib/update';
import { EASE_AWAY, LEAVE_MS } from './motion';

/** A finger that moves less than this is a tap. */
const TAP = 8;
/** How far, or how fast in pixels a millisecond, counts as throwing it away. */
const FAR = 72;
const FAST = 0.5;

export function updateBanner() {
  let version = '';
  let atHome = true;
  const el = h('div', { class: 'update-banner clear-glass', role: 'region', 'aria-label': 'New version', hidden: true },
    h('strong', {}, 'New version'),
    h('button', { type: 'button', class: 'button', onclick: updateNow }, icon('download'), h('span', { class: 'underlined' }, 'Update')),
    iconButton('close', 'Not now', () => putAway(0, 24)));

  /** Home's last row and any message make room for it. */
  const makeRoom = () => {
    const up = atHome && !el.hidden;
    el.classList.toggle('is-away', !atHome);
    document.documentElement.style.setProperty('--lift', up ? `${el.offsetHeight + 10}px` : '0px');
  };
  new ResizeObserver(makeRoom).observe(el);

  function putAway(x: number, y: number) {
    if (el.inert) return;
    update({ passedOver: version });
    el.inert = true;
    const from = getComputedStyle(el).transform;
    const gone = () => { el.hidden = true; el.inert = false; el.style.transform = ''; makeRoom(); };
    const leaving = el.animate([{ transform: from, opacity: 1 }, { transform: `translate(${x}px, ${y}px)`, opacity: 0 }], { duration: LEAVE_MS, easing: EASE_AWAY });
    leaving.onfinish = gone;
    leaving.oncancel = gone;
  }

  let start: { x: number; y: number; at: number } | null = null;
  let moved = false;
  /** Sideways or down. There is nowhere to go upwards. */
  const pull = (event: PointerEvent) => {
    const x = event.clientX - start!.x;
    const y = Math.max(0, event.clientY - start!.y);
    return Math.abs(x) >= y ? { x, y: 0 } : { x: 0, y };
  };
  el.addEventListener('pointerdown', (event) => {
    moved = false;
    start = event.isPrimary && !event.button ? { x: event.clientX, y: event.clientY, at: event.timeStamp } : null;
  });
  el.addEventListener('pointermove', (event) => {
    if (!start || !event.isPrimary || el.inert) return;
    const { x, y } = pull(event);
    if (!moved && Math.abs(x) + y < TAP) return;
    if (!moved) { moved = true; el.setPointerCapture(event.pointerId); }
    el.style.transform = `translate(${x}px, ${y}px)`;
  });
  el.addEventListener('pointerup', (event) => {
    if (start && moved) {
      const { x, y } = pull(event);
      const far = Math.abs(x) + y;
      if (far > FAR || (far > TAP * 3 && far / Math.max(1, event.timeStamp - start.at) > FAST)) putAway(Math.sign(x) * window.innerWidth, y ? y + 80 : 0);
      else el.style.transform = '';
    }
    start = null;
  });
  el.addEventListener('pointercancel', () => { start = null; if (!el.inert) el.style.transform = ''; });
  // A swipe that began on a button is not a tap on it.
  el.addEventListener('click', (event) => { if (moved && event.detail) { event.preventDefault(); event.stopPropagation(); } moved = false; }, true);

  const seek = async () => {
    if (document.hidden) return;
    version = await updateWaiting();
    if (el.inert) return;
    el.hidden = !version || version === getState().passedOver;
    makeRoom();
  };
  document.addEventListener('visibilitychange', () => void seek());
  return { el, seek, home: (on: boolean) => { atHome = on; makeRoom(); } };
}

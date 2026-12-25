/**
 * A card that opens upwards under a finger. Pulling it up brings out what lies folded inside, pulling it down folds
 * that away again, and pulling the folded card down closes it. It can be caught halfway, and its handle does the same with a tap.
 */
import { pushBack } from '../lib/back';
import { h } from '../lib/dom';

/** Let go past this many pixels, or this much of a short way, or this fast in pixels a millisecond, and it goes on by itself. */
const MOVED = 36;
const FAR = 0.25;
const FAST = 0.4;
/** Pulled past its end it still gives a little. */
const give = (past: number) => past / (1 + past / 60);

export interface LiftActions {
  /** Fills the folded part. Called once for each thing shown, before it is first seen. */
  fill(): Node[];
  close(): void;
  /** The most room the whole card may take. */
  room(): number;
}

export function liftCard(card: HTMLElement, { fill, close, room }: LiftActions) {
  const fold = h('div', { class: 'card-fold', 'aria-live': 'off' });
  const grip = h('button', { type: 'button', class: 'card-grip', 'aria-label': 'Details', onclick: () => settle(!open) });
  let open = false;
  let filled = false;
  let release = () => {};
  let soon = 0;

  let from: { id: number; x: number; y: number; height: number; open: boolean } | null = null;
  let last = { y: 0, time: 0 };
  let speed = 0;
  let pulling = false;
  let drop = 0;

  const ready = () => {
    window.clearTimeout(soon);
    if (filled) return;
    filled = true;
    fold.replaceChildren(...fill());
    fold.scrollTop = 0;
  };
  /** As tall as what is inside, or as the sky leaves room for. */
  const full = () => Math.max(96, Math.min(fold.scrollHeight, room() - (card.offsetHeight - fold.offsetHeight)));
  const setHeight = (px: number) => { fold.style.height = `${px}px`; };

  function settle(to: boolean) {
    if (to) ready();
    card.classList.add('is-settling');
    setHeight(to ? full() : 0);
    card.style.transform = '';
    drop = 0;
    if (to === open) return;
    open = to;
    fold.inert = !to;
    card.classList.toggle('is-open', to);
    grip.setAttribute('aria-expanded', String(to));
    release();
    release = to ? pushBack(() => settle(false)) : () => {};
  }

  card.addEventListener('touchstart', (event) => {
    if (from || event.touches.length > 1 || !fold.isConnected) return;
    const touch = event.touches[0];
    // Inside the open part a finger scrolls, until there is nothing above to scroll to.
    if (open && fold.scrollTop > 0 && fold.contains(event.target as Node)) return;
    from = { id: touch.identifier, x: touch.clientX, y: touch.clientY, height: 0, open };
    pulling = false;
    speed = 0;
  }, { passive: true });

  const mine = (list: TouchList) => [...list].find((t) => t.identifier === from?.id);

  card.addEventListener('touchmove', (event) => {
    const touch = from && mine(event.touches);
    if (!from || !touch) return;
    const { clientX: x, clientY: y } = touch;
    if (!pulling) {
      const up = from.y - y;
      if (Math.abs(up) < 6 && Math.abs(x - from.x) < 6) return;
      const scrolls = from.open && up > 0 && fold.contains(event.target as Node);
      if (Math.abs(up) <= Math.abs(x - from.x) || scrolls) { from = null; return; }
      pulling = true;
      ready();
      // Wherever it was on its way to, it stops under the finger.
      from.height = fold.offsetHeight;
      from.y = y;
      last = { y, time: event.timeStamp };
      card.classList.remove('is-settling');
    }
    event.preventDefault();
    const height = from.height + from.y - y;
    const most = full();
    setHeight(Math.max(0, height > most ? most + give(height - most) : height));
    // Open, one pull only folds it. Folded, it leaves with the finger.
    drop = height >= 0 ? 0 : from.open ? give(-height) : -height;
    card.style.transform = drop ? `translateY(${drop}px)` : '';
    const now = (last.y - y) / Math.max(1, event.timeStamp - last.time);
    speed = speed * 0.4 + now * 0.6;
    last = { y, time: event.timeStamp };
  }, { passive: false });

  const letGo = (event: TouchEvent) => {
    if (!from || !mine(event.changedTouches)) return;
    const start = from;
    from = null;
    if (!pulling) return;
    pulling = false;
    if (event.type === 'touchcancel') { settle(open); return; }
    // A finger that stopped before lifting isn't a flick.
    const flick = event.timeStamp - last.time < 80 && Math.abs(speed) > FAST ? Math.sign(speed) : 0;
    if (!start.open && drop && flick <= 0 && (flick || drop > MOVED)) { close(); return; }
    const far = Math.min(MOVED, full() * FAR);
    const height = fold.offsetHeight;
    settle(flick ? flick > 0 : start.open ? height > full() - far : height > far);
  };
  card.addEventListener('touchend', letGo);
  card.addEventListener('touchcancel', letGo);
  window.addEventListener('resize', () => { if (open) settle(true); });
  fold.inert = true;
  setHeight(0);

  return {
    grip, fold,
    toggle: () => settle(!open),
    /** Folded, for something new to show. What it holds is worked out once the card has come to rest. */
    fresh() {
      settle(false);
      filled = false;
      window.clearTimeout(soon);
      soon = window.setTimeout(ready, 700);
    },
    /** Folded, on the way out. */
    end() {
      window.clearTimeout(soon);
      from = null;
      release();
      release = () => {};
      open = false;
      fold.inert = true;
      card.classList.remove('is-open');
      grip.setAttribute('aria-expanded', 'false');
    },
    /** Out of sight, so the next one starts folded and in place. */
    reset() { card.classList.remove('is-settling'); card.style.transform = ''; setHeight(0); },
  };
}

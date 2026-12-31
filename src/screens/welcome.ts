/** The first visit: one white line that is the ring around the Moon, then the sky of a night, then a phone, and then loose among the planets. */
import { bodyEquatorial, DAY_MS, moonInfo } from '../astro/ephemeris';
import { pushBack } from '../lib/back';
import { h } from '../lib/dom';
import { update } from '../lib/store';
import { breath } from '../lib/opened';
import { feel } from '../lib/touch';
import { asPoster } from '../pro/moments';
import { direction, drawPoster, skyMapper } from '../pro/poster';
import { driftingSky } from '../ui/drifting-sky';
import type { moonTime } from '../ui/moon-time';
import { RING_AT } from '../ui/moon-time';
import { music } from '../ui/music';
import { ease } from '../ui/opening-scene';
import { orionView } from '../ui/orion-view';
import { planets } from '../ui/planets';
import { blend, drawGrains, drawLine, phoneShape, ring, sign, SIGN_SIZE } from '../ui/sign-line';
import { example } from './moments';

/** Hides Home, which lies ready underneath. */
const setWelcoming = (on: boolean) => document.documentElement.classList.toggle('welcoming', on);

const PAGES = [
  ['Welcome to Unite', 'Everyday astronomy'],
  ['Moments', 'Keep the sky of a night that matters'],
  ['Astro Walk', 'Point your phone at the sky'],
  ['Explore', 'Planets, stars and galaxies, up close'],
];
const LAST = PAGES.length - 1;
/** The width of the Moon's box that every measure here was drawn for. */
const DRAWN_FOR = 331.9;
/** Seconds after which nothing more happens by itself, for the change to each page after the first. */
const LENGTH = [4, 5, 1.8];
/** When the last movement hands over to Home, and when it is over. */
const HOME_AT = 3.45;
const END = 4.1;
/** Two months of nights run past on the way back to the night of the example. */
const MONTHS = 2 * 29.5306;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Lies over Home from the start, so the opening lands on it. `begin` brings the words, and settles with true for someone who went through to the end. */
export function welcome(moon: ReturnType<typeof moonTime>) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const night = asPoster({ ...example('met'), style: 'Midnight', names: false });
  const now = new Date();
  const back = MONTHS + (moonInfo(now).angle - moonInfo(night.date).angle) / 360 * 29.5306;
  const dayName = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: night.zone });

  let step = 0;
  /** How far each change has come, in seconds: to Moments, to Astro Walk and to Explore. */
  const clocks = [0, 0, 0];
  /** Seconds the planets have been under way, seconds since Start, and seconds since the page opened. */
  let [drift, leaving, life] = [0, 0, 0];
  let started = false;
  let over = false;
  let frame = 0;
  let last = 0;
  let release = () => {};
  let done = (_whole: boolean) => {};
  const finished = new Promise<boolean>((resolve) => { done = resolve; });

  // The parts, from back to front.
  const sky = driftingSky();
  const blur = h('canvas', {});
  const chart = h('canvas', {});
  const disc = h('div', { class: 'tour-chart', 'aria-hidden': 'true' }, blur, chart);
  const canvas = h('canvas', { class: 'tour-line', 'aria-hidden': 'true' });
  const ink = canvas.getContext('2d')!;
  const worlds = planets(() => wake());
  const orion = orionView();
  const day = h('span', {}, dayName.format(now));
  const met = h('strong', {}, night.title);
  const caption = h('p', { class: 'tour-caption', 'aria-hidden': 'true' }, met, day);
  const stage = h('div', { class: 'tour-stage' });
  const words = PAGES.map(([title, text]) => h('div', { class: 'tour-words' }, h('h1', { tabindex: '-1' }, title), h('p', {}, text)));
  const dots = PAGES.map(() => h('i', {}));
  const next = h('button', { type: 'button', class: 'button button-primary button-wide', onclick: () => (step === LAST ? leave() : go(step + 1)) }, 'Next');
  const skip = h('button', { type: 'button', class: 'button button-line tour-skip', onclick: () => close(false) }, 'Skip');
  const el = h('section', { class: 'tour is-waiting', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Welcome to Unite' },
    sky.el, disc, canvas, worlds.el, caption, stage, h('div', { class: 'tour-copy' }, words), h('div', { class: 'tour-dots', 'aria-hidden': 'true' }, dots), next, skip);

  // Home's own Moon comes over here, and something of its size keeps its place.
  const gap = h('div', { class: 'moon-time' });
  const globe = moon.el.querySelector<HTMLElement>('.moon-globe')!;
  const dial = moon.el.querySelector<HTMLElement>('.moon-dial')!;
  let borrowed = true;
  moon.el.replaceWith(gap);
  moon.el.setAttribute('tabindex', '-1');
  canvas.after(moon.el);
  function giveBack() {
    if (!borrowed) return;
    borrowed = false;
    gap.replaceWith(moon.el);
    [moon.el, globe, dial].forEach((part) => part.removeAttribute('style'));
    moon.el.setAttribute('tabindex', '0');
    moon.preview(null);
  }

  /** Middle and radius of the ring, how much larger than drawn everything is, and where Home's ring is. */
  const at = { width: 0, height: 0, x: 0, y: 0, r: 0, unit: 1, home: { x: 0, y: 0, r: 0 } };
  function measure() {
    const [width, height] = [el.clientWidth, el.clientHeight];
    const room = stage.getBoundingClientRect();
    // The name and day of the night go below the ring.
    const below = caption.offsetHeight + 14;
    const box = Math.max(120, Math.min(width * 0.9, height * 0.39, 420, room.height - below - 12));
    const y = room.top + (room.height - below - box) / 2 + box / 2;
    Object.assign(at, { width, height, x: width / 2, y, r: box / 2 * RING_AT, unit: box / DRAWN_FOR });
    const place = gap.getBoundingClientRect();
    if (place.width) at.home = { x: place.left + place.width / 2, y: place.top + place.height / 2, r: place.width / 2 * RING_AT };
    if (borrowed) Object.assign(moon.el.style, { left: `${at.x - box / 2}px`, top: `${y - box / 2}px`, width: `${box}px`, height: `${box}px` });
    Object.assign(disc.style, { left: `${at.x - at.r}px`, top: `${y - at.r}px`, width: `${at.r * 2}px`, height: `${at.r * 2}px` });
    caption.style.top = `${y + at.r + Math.min(30, (room.bottom - y - at.r - caption.offsetHeight) / 2)}px`;
    el.style.setProperty('--calm', `${y + at.r + 6}px`);
    el.style.setProperty('--large', String(Math.max(1, width / 393, height / 851)));
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ink.setTransform(ratio, 0, 0, ratio, 0, 0);
    worlds.fit(y, at.unit, width);
  }

  /** Where the Moon stood that night, in halves of the chart, or nowhere if it was down. */
  const moonSpot = (() => {
    const { ra, dec } = bodyEquatorial('Moon', night.date, night.place);
    return skyMapper(night.date, night.place)(direction(ra, dec));
  })();
  async function drawChart() {
    const whole = h('canvas', {});
    await drawPoster(whole, 1100, night, undefined, breath);
    const size = Math.round(whole.width * 0.8);
    [chart, blur].forEach((c) => { c.width = c.height = size; });
    chart.getContext('2d')!.drawImage(whole, -whole.width * 0.1, -whole.width * 0.1);
    // The same sky smeared round, for while it turns fast.
    const pen = blur.getContext('2d')!;
    pen.translate(size / 2, size / 2);
    for (let i = 9; i >= 0; i -= 1) {
      pen.save();
      pen.rotate(-i * 0.03);
      pen.globalAlpha = i ? 0.34 : 1;
      pen.globalCompositeOperation = 'lighten';
      pen.drawImage(chart, -size / 2, -size / 2);
      pen.restore();
    }
    whole.width = whole.height = 0;
    wake();
  }

  function draw() {
    const [m, w, e] = clocks;
    const s = leaving;
    const { x, y, r, unit } = at;

    // Moments: the nights run back, and the Moon shrinks to its place in the sky of that night.
    const spin = 1 - (1 - clamp((m - 0.15) / 3.1)) ** 3;
    const turn = (1 - spin) * -3.4;
    if (borrowed) {
      moon.preview(new Date(now.getTime() - spin * back * DAY_MS));
      const [c, n] = [Math.cos(turn), Math.sin(turn)];
      const spot = moonSpot ?? { x: 0, y: 0 };
      const k = ease(m, 0.1, 1.15) * r;
      globe.style.opacity = String((1 - ease(m, 1, 0.45)) * (1 - ease(w, 0, 0.3)));
      globe.style.transform = `translate(${(spot.x * c - spot.y * n) * k}px, ${(spot.x * n + spot.y * c) * k}px) scale(${mix(1, 0.036, ease(m, 0, 1.25))})`;
      dial.style.opacity = String(1 - ease(w, 0, 0.45));
      moon.el.style.visibility = w > 0.5 ? 'hidden' : '';
    }
    const charted = ease(m, 0.35, 1) * (1 - ease(w, 0.1, 0.7));
    disc.style.opacity = String(charted);
    disc.style.visibility = charted ? '' : 'hidden';
    disc.style.transform = `rotate(${turn}rad)`;
    blur.style.opacity = String(clamp((1 - spin) * 1.6));
    const told = ease(m, 0.3, 0.4) * (1 - ease(w, 0, 0.3));
    caption.style.opacity = String(told);
    met.style.opacity = String(ease(m, 2.3, 0.6));
    if (told) {
      const text = dayName.format(mix(now.getTime(), night.date.getTime(), spin > 0.995 ? 1 : spin));
      if (day.textContent !== text) day.textContent = text;
    }

    // Everything from here on is drawn anew each time.
    ink.clearRect(0, 0, at.width, at.height);
    const phoned = ease(w, 0, 1.15);
    if (s > 0) {
      const open = ease(s, 2.7, 1.1);
      const size = mix(SIGN_SIZE * unit, at.home.r, open);
      const shape = sign(open, mix(x, at.home.x, open), mix(y, at.home.y, open), size);
      drawGrains(ink, shape, 1 - ease(s, 0.25, 1.7), 1 - ease(s, 1.6, 0.5));
      drawLine(ink, shape, ease(s, 1.35, 0.7), 1 - ease(s, 2.7, 0.75), size);
    } else if (w > 0) {
      const sway = still ? 0 : Math.sin(life * 1.15) * 5 * unit * ease(w, 0.8, 0.9);
      const lean = -0.075 * phoned * (still ? 1 : Math.cos(life * 0.8));
      const shape = blend(ring(x, y, r), phoneShape(x + sway, y + 4 * unit, 170 * unit, 338 * unit, 30 * unit, lean), phoned);
      const pan = ease(w, 0.9, 3.4);
      const alpha = ease(w, 0.35, 0.9) * (1 - ease(e, 0, 0.7));
      orion.draw(ink, {
        ra: mix(43, 83.4, pan) + (still ? 0 : 0.35 * Math.sin(life)), dec: mix(13, 1.5, pan), x: x + sway, y, unit: 8.7 * unit, width: at.width, floor: y + r + 170 * unit,
        alpha, found: ease(w, 3.6, 0.8), time: still ? 0 : life, phone: shape, tall: 169 * unit,
      });
      if (alpha > 0) {
        ink.save();
        ink.translate(x + sway, y + 4 * unit);
        ink.rotate(lean);
        ink.globalAlpha = alpha * phoned;
        ink.fillStyle = '#05070f';
        ink.beginPath();
        ink.arc(0, -154 * unit, 4.5 * unit, 0, 7);
        ink.fill();
        ink.restore();
      }
      drawLine(ink, shape, ease(w, 0, 0.3) * (1 - ease(e, 0, 0.45)));
      if (e > 0) drawGrains(ink, shape, clamp(e / 1.7), ease(e, 0, 0.25));
    }
    const near = ease(e, 0.3, 1.3) * (1 - ease(s, 0, 0.8));
    worlds.el.style.opacity = String(near);
    worlds.el.style.visibility = near ? '' : 'hidden';
    if (near) worlds.show(drift);
  }

  function tick(time: number) {
    frame = 0;
    if (over) return;
    // A stumble slows it down for a moment, so nothing is skipped.
    const gone = Math.min(0.05, last ? (time - last) / 1000 : 0);
    last = time;
    life += gone;
    let moving = false;
    clocks.forEach((clock, i) => {
      const goal = step > i ? LENGTH[i] : 0;
      if (clock === goal) return;
      moving = true;
      // Going back is quick, and so is finishing what a fast tap left behind.
      const pace = goal ? (step > i + 1 ? 3 : 1) : LENGTH[i] / 0.7;
      clocks[i] = goal ? Math.min(goal, clock + gone * pace) : Math.max(0, clock - gone * pace);
    });
    if (still) clocks.forEach((_, i) => { clocks[i] = step > i ? LENGTH[i] : 0; });
    drift = clocks[2] ? (still ? 13 : drift + gone) : 0;
    if (leaving) {
      leaving += gone;
      if (leaving >= HOME_AT) close(true);
      if (leaving >= END) { end(); return; }
    }
    draw();
    // Welcome and Moments come to rest. Astro Walk and the planets keep moving.
    if (leaving || (!still && (moving || step > 1))) wake(); else last = 0;
  }
  function wake() { if (!frame && started && !over) frame = requestAnimationFrame(tick); }

  function go(to: number) {
    release();
    step = to;
    feel('tick');
    // Android's back button returns to the page before.
    release = step ? pushBack(() => go(step - 1)) : () => {};
    show();
    if (step >= 1) void orion.prepare().then(wake, () => {});
    if (step >= 2) worlds.prepare();
    wake();
  }
  function show() {
    sky.step(step);
    words.forEach((one, i) => { one.classList.toggle('is-here', i === step && !leaving); one.setAttribute('aria-hidden', String(i !== step)); });
    dots.forEach((dot, i) => dot.classList.toggle('is-here', i === step));
    next.textContent = step === LAST ? 'Start' : 'Next';
    words[step].querySelector('h1')!.focus({ preventScroll: true });
  }
  /** The stars gather into the sign once more, and it opens into the ring on Home. */
  function leave() {
    if (leaving) return;
    if (still) { close(true); return; }
    feel('tick');
    release();
    release = () => {};
    leaving = 0.001;
    measure();
    el.classList.add('is-leaving');
    show();
    wake();
  }
  let closed = false;
  let whole = false;
  function close(through: boolean) {
    if (closed) return;
    closed = true;
    release();
    music.end();
    update({ welcomed: true });
    giveBack();
    setWelcoming(false);
    el.classList.add('is-done');
    whole = through;
    if (!leaving) window.setTimeout(end, 350);
  }
  function end() {
    over = true;
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', resized);
    worlds.release();
    el.remove();
    // Home gets a moment of its own before anything is asked.
    window.setTimeout(() => done(whole), whole ? 700 : 0);
  }
  const resized = () => { measure(); if (started) wake(); };

  // Pages can also be swiped.
  let from: { x: number; y: number } | null = null;
  el.addEventListener('pointerdown', (event) => { from = { x: event.clientX, y: event.clientY }; });
  el.addEventListener('pointerup', (event) => {
    if (!from || leaving || closed) return;
    const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
    from = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && step < LAST) go(step + 1);
    if (dx > 0 && step > 0) go(step - 1);
  });

  setWelcoming(true);
  document.body.append(el);
  measure();
  // Fonts change how much room the words take.
  void document.fonts?.ready.then(() => { if (!over) resized(); });
  window.addEventListener('resize', resized);

  return {
    /** The sky behind is drawn. */
    ready: sky.ready,
    begin() {
      started = true;
      measure();
      el.classList.remove('is-waiting');
      show();
      wake();
      // All that is heavy is done while the first page is read and nothing moves.
      void drawChart().catch(() => {}).then(orion.prepare).catch(() => {}).then(() => window.setTimeout(() => { if (!over) worlds.prepare(); }, 200));
      return finished;
    },
  };
}

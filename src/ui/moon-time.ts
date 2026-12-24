/** The Moon on Home: a solid globe that is swiped sideways through the days, so its phase moves on. */
import { DAY_MS, moonInfo } from '../astro/ephemeris';
import { h } from '../lib/dom';
import { formatDay } from '../lib/format';
import { setMoonDrawn } from '../lib/opened';
import { moonStars } from './moon-stars';
import { moonGlobe } from './moon-globe';

/** A dial of one lunar month around the Moon. The mark at the top always points at the night on show. */
function monthDial() {
  const NS = 'http://www.w3.org/2000/svg';
  const make = (tag: string, props: Record<string, string | number>, parent: Element) => {
    const el = document.createElementNS(NS, tag);
    Object.entries(props).forEach(([k, v]) => el.setAttribute(k, String(v)));
    parent.append(el);
    return el;
  };
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '-100 -100 200 200');
  svg.setAttribute('class', 'moon-dial');
  svg.setAttribute('aria-hidden', 'true');
  const ring = make('g', {}, svg) as SVGGElement;
  for (let i = 0; i < 118; i += 1) {
    const night = i % 4 === 0;
    make('line', { y1: -96, y2: night ? -91 : -93.5, transform: `rotate(${i * 360 / 118})`, class: night ? 'is-night' : '' }, ring);
  }
  // New is an empty circle, full a filled one, and the quarters are half and half.
  [0, 90, 180, 270].forEach((angle) => {
    const g = make('g', { transform: `rotate(${angle}) translate(0 -86)` }, ring);
    make('circle', { r: 2.6, class: angle === 180 ? 'is-full' : 'is-new' }, g);
    if (angle % 180) make('path', { d: angle === 90 ? 'M0 -2.6A2.6 2.6 0 0 1 0 2.6Z' : 'M0 -2.6A2.6 2.6 0 0 0 0 2.6Z', class: 'is-full' }, g);
  });
  make('path', { d: 'M0 -90L-2.6 -98.500H2.6Z', class: 'moon-needle' }, svg);
  return { el: svg, turn: (angle: number) => ring.setAttribute('transform', `rotate(${-angle})`) };
}

const PIXELS_PER_DAY = 42;
export const MAX_DAYS = 365;

interface Options {
  /** Runs on every frame while the Moon moves. */
  onMove(date: Date, days: number): void;
  /** Runs once it comes to rest on a whole day. */
  onSettle(days: number): void;
}

export function moonTime({ onMove, onSettle }: Options) {
  const globe = moonGlobe(setMoonDrawn);
  const dial = monthDial();
  const stars = moonStars();
  const el = h('div', {
    class: 'moon-time', role: 'slider', tabindex: '0', 'aria-label': 'Moon. Swipe, or use the arrow keys, to change the night.',
    'aria-valuemin': 0, 'aria-valuemax': MAX_DAYS,
  }, stars.el, globe.el, dial.el);
  let base = new Date();
  let southern = false;
  let days = 0;
  let frame = 0;

  const move = (next: number) => {
    days = Math.max(0, Math.min(MAX_DAYS, next));
    const date = new Date(base.getTime() + days * DAY_MS);
    globe.show(date, southern);
    const { name, lit, angle } = moonInfo(date);
    dial.turn(angle);
    stars.show(days);
    el.setAttribute('aria-valuenow', String(Math.round(days)));
    el.setAttribute('aria-valuetext', `${formatDay(date)}, ${name}, ${Math.round(lit * 100)}% lit`);
    onMove(date, days);
  };

  function glideTo(target: number, ms: number) {
    cancelAnimationFrame(frame);
    const from = days;
    const start = performance.now();
    const goal = Math.max(0, Math.min(MAX_DAYS, Math.round(target)));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) ms = 0;
    const step = (now: number) => {
      const t = ms ? Math.min(1, Math.max(0, now - start) / ms) : 1;
      move(from + (goal - from) * (1 - (1 - t) ** 3));
      if (t < 1) frame = requestAnimationFrame(step);
      else onSettle(goal);
    };
    frame = requestAnimationFrame(step);
  }

  let x = 0;
  let speed = 0;
  let last = 0;
  el.addEventListener('pointerdown', (event) => {
    cancelAnimationFrame(frame);
    el.setPointerCapture(event.pointerId);
    x = event.clientX;
    speed = 0;
    last = performance.now();
  });
  el.addEventListener('pointermove', (event) => {
    if (!el.hasPointerCapture(event.pointerId)) return;
    const now = performance.now();
    const by = (x - event.clientX) / PIXELS_PER_DAY;
    x = event.clientX;
    speed = speed * 0.6 + by / Math.max(4, now - last) * 0.4;
    last = now;
    move(days + by);
  });
  const release = () => {
    const flick = performance.now() - last < 80 ? Math.max(-7, Math.min(7, speed * 260)) : 0;
    glideTo(days + flick, 380 + Math.min(700, Math.abs(flick) * 60));
  };
  el.addEventListener('pointerup', release);
  // The page took over to scroll up or down.
  el.addEventListener('pointercancel', release);
  el.addEventListener('keydown', (event) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, PageDown: -7, PageUp: 7, Home: -MAX_DAYS }[event.key];
    if (!by) return;
    event.preventDefault();
    glideTo(Math.round(days) + by, 260);
  });

  return {
    el,
    reset(date: Date, south: boolean) {
      cancelAnimationFrame(frame);
      base = date;
      southern = south;
      move(0);
    },
    goTo: (day: number) => glideTo(day, 500 + Math.min(1500, Math.abs(day - days) * 90)),
  };
}

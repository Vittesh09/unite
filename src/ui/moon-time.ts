/** The Moon on Home: a solid globe that is swiped sideways through the days, so its phase moves on. */
import { DAY_MS, moonInfo } from '../astro/ephemeris';
import { h } from '../lib/dom';
import { formatDay } from '../lib/format';
import { setMoonDrawn } from '../lib/opened';
import { feel } from '../lib/touch';
import { moonStars } from './moon-stars';
import { moonClouds } from './moon-clouds';
import { moonGlobe } from './moon-globe';

/** The lit part of a small Moon of radius 10, for how far it is through its month, from 0 to 1. */
export function litShape(part: number): string {
  const lit = (1 - Math.cos(part * 2 * Math.PI)) / 2;
  const growing = part < 0.5;
  // The edge of the light is half an ellipse. It bends into the dark side once more than half is lit.
  const bend = (lit > 0.5) === growing ? 1 : 0;
  return `M0 -10A10 10 0 0 ${growing ? 1 : 0} 0 10A${(10 * Math.abs(1 - 2 * lit)).toFixed(2)} 10 0 0 ${bend} 0 -10Z`;
}

const RING_SIZE = 1200;
/** The drawing reaches this much further out than the Moon's box, for the glow. */
const RING_ROOM = 1.3;
/** Where the line runs, in halves of the Moon's box. The ring of stars in the opening lands on the same circle. */
export const RING_AT = 0.935;

/**
 * One month as a ring of light, bright where nights have moonlight. It is drawn once, with the full Moon at the top, and then only turned.
 * How much of the Moon is lit falls off evenly from top to bottom of such a ring, so one straight fade gives every night its true share.
 */
function drawRing(canvas: HTMLCanvasElement) {
  const ink = canvas.getContext('2d');
  if (!ink) return;
  const middle = RING_SIZE / 2;
  const unit = middle / RING_ROOM;
  const r = unit * RING_AT;
  const fade = (top: string, bottom: string) => {
    const g = ink.createLinearGradient(0, middle - r, 0, middle + r);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    return g;
  };
  const reach = unit * 0.16;
  const glow = ink.createRadialGradient(middle, middle, r - reach, middle, middle, r + reach);
  for (let i = -20; i <= 20; i += 1) {
    const off = i / 20;
    const light = 0.36 * Math.exp(-((off / 0.36) ** 2)) + 0.5 * Math.exp(-((off / 0.13) ** 2));
    glow.addColorStop((off + 1) / 2, `rgba(244, 236, 216, ${(light * (1 - off ** 2)).toFixed(4)})`);
  }
  ink.fillStyle = glow;
  ink.fillRect(0, 0, RING_SIZE, RING_SIZE);
  ink.globalCompositeOperation = 'destination-in';
  ink.fillStyle = fade('rgba(0, 0, 0, 1)', 'rgba(0, 0, 0, 0)');
  ink.fillRect(0, 0, RING_SIZE, RING_SIZE);
  ink.globalCompositeOperation = 'source-over';
  // Between two circles a little apart, the line goes from thick to thin.
  ink.beginPath();
  ink.arc(middle, middle - unit * 0.0065, r + unit * 0.0095, 0, 2 * Math.PI);
  ink.arc(middle, middle + unit * 0.0065, r - unit * 0.0095, 0, 2 * Math.PI, true);
  ink.fillStyle = fade('#f4ecd8', '#3b3935');
  ink.fill();
}

/** The month around the Moon. The night on show is the small Moon at the bottom, and nights to come run up the right side. */
function monthRing() {
  const NS = 'http://www.w3.org/2000/svg';
  const ring = h('canvas', { class: 'moon-ring', width: RING_SIZE, height: RING_SIZE });
  drawRing(ring);
  const bead = document.createElementNS(NS, 'svg');
  bead.setAttribute('viewBox', '-14 -14 28 28');
  bead.setAttribute('class', 'moon-bead');
  const [gap, disc] = [14, 10].map((r) => {
    const circle = document.createElementNS(NS, 'circle');
    circle.setAttribute('r', String(r));
    return circle;
  });
  const light = document.createElementNS(NS, 'path');
  disc.setAttribute('class', 'is-dark');
  bead.append(gap, disc, light);
  return {
    el: h('div', { class: 'moon-dial', 'aria-hidden': 'true' }, ring, bead),
    turn(angle: number, southern: boolean) {
      ring.style.transform = `rotate(${angle.toFixed(2)}deg)`;
      light.setAttribute('d', litShape(angle / 360));
      // Seen from the south it is upside down.
      light.setAttribute('transform', southern ? 'rotate(180)' : '');
    },
  };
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
  const dial = monthRing();
  const stars = moonStars();
  const clouds = moonClouds();
  const el = h('div', {
    class: 'moon-time', role: 'slider', tabindex: '0', 'aria-label': 'Moon. Swipe, or use the arrow keys, to change the night.',
    'aria-valuemin': 0, 'aria-valuemax': MAX_DAYS,
  }, stars.el, globe.el, clouds.el, dial.el);
  let base = new Date();
  let southern = false;
  let days = 0;
  let frame = 0;
  /** A finger moved it, so each night gives a tick. */
  let held = false;

  const move = (next: number) => {
    const before = Math.round(days);
    days = Math.max(0, Math.min(MAX_DAYS, next));
    if (held && Math.round(days) !== before) feel('tick');
    const date = new Date(base.getTime() + days * DAY_MS);
    globe.show(date, southern);
    const { name, lit, angle } = moonInfo(date);
    dial.turn(angle, southern);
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
      else { held = false; onSettle(goal); }
    };
    frame = requestAnimationFrame(step);
  }

  let x = 0;
  let speed = 0;
  let last = 0;
  el.addEventListener('pointerdown', (event) => {
    cancelAnimationFrame(frame);
    el.setPointerCapture(event.pointerId);
    held = true;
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
    /** Clouds across the Moon, or a clear sky. */
    cloud: clouds.show,
    /** Shows a night on the Moon and its ring only, without telling the page. `null` goes back to where it was. */
    preview(date: Date | null) {
      const at = date ?? new Date(base.getTime() + days * DAY_MS);
      globe.show(at, southern);
      dial.turn(moonInfo(at).angle, southern);
    },
    reset(date: Date, south: boolean) {
      cancelAnimationFrame(frame);
      base = date;
      southern = south;
      move(0);
    },
    goTo: (day: number) => glideTo(day, 500 + Math.min(1500, Math.abs(day - days) * 90)),
  };
}

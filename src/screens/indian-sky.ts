/** The Indian sky: the Moon's 27 nakshatras on a dial that turns, and the stories told over the real stars. */
import texts from '../data/sky-stories.json';
import { constellationAt, DAY_MS, moonInfo } from '../astro/ephemeris';
import { bestViewing } from '../astro/night';
import { SIGNS } from '../indian/signs';
import { look, Scene } from '../indian/scene';
import { LORE, natureOf, rulerOf } from '../indian/nakshatra-lore';
import { STORIES, type SkyStory } from '../indian/stories';
import { h, icon, iconButton } from '../lib/dom';
import { clockCycle, formatTime } from '../lib/format';
import { openInSky } from '../lib/open-sky';
import { getState } from '../lib/store';
import { moonNakshatra, NAKSHATRAS, type Nakshatra } from '../pro/nakshatra';
import { findByName } from '../sky/catalogue';
import { directionOf } from '../sky/object';
import { drawMoon } from '../ui/moon-disc';
import { findButton } from '../ui/find';
import { fact } from '../ui/list';
import { openPanel } from '../ui/panel';
import { rail } from '../ui/rail';

const RAD = Math.PI / 180;
const dayAndTime = () => new Intl.DateTimeFormat(undefined, { hourCycle: clockCycle(), weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Shows a target when it stands highest in the dark tonight. */
function showTonight(name: string) {
  const { place } = getState();
  const target = findByName(name);
  if (target) openInSky({ target, time: bestViewing(new Date(), place, (at) => directionOf(target, at, place)) });
}

export const storyOf = (sky: string) => texts.find((s) => s.sky === sky);

/** A story fills the screen. Tap the right side or swipe to go on, and the left side to go back. */
export function openStory(story: SkyStory) {
  // On a short screen the words need more of the room.
  const scene = new Scene(window.innerHeight < 640 ? 0.3 : 0.42);
  const { beats } = story;
  let at = -1;
  const say = h('p', { class: 'tale-say', 'aria-live': 'polite' });
  const marks = h('div', { class: 'tale-marks', 'aria-hidden': 'true' }, beats.map(() => h('i')));
  const next = iconButton('next', 'Next', () => go(at + 1), 'tale-next');
  const foot = h('div', { class: 'tale-foot' }, say, next);
  const stage = h('div', { class: 'tale' }, scene.canvas, marks, foot);

  function go(to: number) {
    if (to < 0 || to >= beats.length || to === at) return;
    at = to;
    say.textContent = beats[at].say;
    marks.childNodes.forEach((m, i) => (m as HTMLElement).classList.toggle('is-done', i <= at));
    // Hidden without giving up its room, so the words keep their place.
    next.style.visibility = at === beats.length - 1 ? 'hidden' : 'visible';
    scene.show(beats[at]);
  }

  let from: { x: number; y: number } | null = null;
  stage.addEventListener('pointerdown', (e) => { from = (e.target as Element).closest('button') ? null : { x: e.clientX, y: e.clientY }; });
  stage.addEventListener('pointercancel', () => { from = null; });
  stage.addEventListener('pointerup', (e) => {
    if (!from) return;
    const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
    from = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(at + (dx < 0 ? 1 : -1));
    else if (Math.hypot(dx, dy) < 12) go(at + (e.clientX > stage.clientWidth * 0.35 ? 1 : -1));
  });
  const keys = (e: KeyboardEvent) => { const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (step) go(at + step); };
  document.addEventListener('keydown', keys);
  const close = openPanel(story.name, findButton(`Find ${story.name} in the sky`, () => showTonight(story.sky)), stage);
  close.onclose = () => { scene.stop(); document.removeEventListener('keydown', keys); };
  go(0);
  void scene.ready().catch(() => {}).then(() => { if (stage.isConnected) { scene.show(beats[at]); scene.start(); } });
}

/** Where the Moon goes over the next month: each nakshatra, when it arrives and when it leaves. */
export function moonRoad(now: Date) {
  const road: { index: number; from: Date; until: Date }[] = [];
  let from = now;
  for (let i = 0; i < 27; i += 1) {
    const { index, until } = moonNakshatra(from);
    road.push({ index, from, until });
    from = new Date(until.getTime() + 1000);
  }
  return road;
}

const STORY_FOR: Record<string, string> = { Rohini: 'Rohini', Krittika: 'Krittika', Mrigashira: 'Mriga' };
const svg = (name: string, props: Record<string, string>) => { const el = document.createElementNS('http://www.w3.org/2000/svg', name); Object.entries(props).forEach(([k, v]) => el.setAttribute(k, v)); return el; };

/** One nakshatra's sign, to stand beside its name. */
export function signOf(index: number) {
  const el = svg('svg', { viewBox: '0 0 24 24', class: 'sign', 'aria-hidden': 'true' });
  el.append(svg('path', { d: SIGNS[index] }));
  return el;
}

/** The 27 signs round a ring, the first at the top. */
function ring(order: number[]) {
  const wheel = svg('g', { class: 'dial-ring' });
  order.forEach((index, i) => {
    const slot = svg('g', { transform: `rotate(${i * 360 / 27}) translate(0 -160)`, 'data-i': String(i) });
    slot.append(svg('rect', { x: '-19', y: '-24', width: '38', height: '48', fill: 'transparent' }), svg('path', { d: SIGNS[index], transform: 'scale(1.12) translate(-12 -12)' }));
    wheel.append(slot);
  });
  const el = svg('svg', { viewBox: '-200 -200 400 400', 'aria-hidden': 'true' });
  el.append(svg('circle', { r: '186', class: 'dial-edge' }), svg('circle', { r: '134', class: 'dial-edge' }), wheel);
  return { el, wheel };
}

/** Opens on tonight's, or on the one named. */
export function openNakshatras(first?: number) {
  const now = new Date();
  const road = moonRoad(now);
  const { el: face, wheel } = ring(road.map((r) => r.index));
  const scene = new Scene(0.5);
  const sign = svg('svg', { viewBox: '0 0 24 24', class: 'dial-sign', 'aria-hidden': 'true' });
  const moon = h('canvas', { class: 'dial-moon', 'aria-hidden': 'true' });
  const dial = h('div', { class: 'dial', role: 'slider', tabindex: '0', 'aria-label': 'The Moon’s path', 'aria-valuemin': '1', 'aria-valuemax': '27' },
    h('div', { class: 'dial-sky' }, scene.canvas, sign), face, moon);
  const name = h('h2');
  const hindi = h('p', { class: 'dial-hindi', lang: 'hi' });
  const when = h('p', { class: 'dial-when' });
  const about = h('p', { class: 'dial-about' });
  const lore = h('dl', { class: 'facts' });
  const sky = h('dl', { class: 'facts' });
  const find = findButton('', () => showTonight(chosen.n.star));
  const tale = h('button', { type: 'button', class: 'button button-line' }, 'Watch its story');
  const back = h('button', { type: 'button', class: 'link', onclick: () => turnTo(0) }, 'Back to tonight');
  let chosen: { n: Nakshatra; story?: SkyStory };
  tale.addEventListener('click', () => { if (chosen.story) openStory(chosen.story); });

  /** The whole list, to read through. A tap turns the dial to it, back at the top. */
  const every = h('ul', { class: 'event-list every-nakshatra' }, NAKSHATRAS.map((n, index) => h('li', {}, h('button', { type: 'button', class: 'event', onclick: () => {
    dial.closest('.panel')?.scrollTo({ top: 0, behavior: 'smooth' });
    turnTo(road.findIndex((r) => r.index === index));
  } }, signOf(index), h('span', { class: 'event-text' }, h('strong', {}, n.name), h('span', {}, LORE[index].meaning ?? n.symbol)), icon('next')))));

  let at = first == null ? 0 : Math.max(0, road.findIndex((r) => r.index === first));
  let shown = -1;
  let frame = 0;
  const settle = () => ((Math.round(at) % 27) + 27) % 27;
  function paint() {
    wheel.setAttribute('transform', `rotate(${-at * 360 / 27})`);
    const i = settle();
    if (i === shown) return;
    shown = i;
    const { index, from, until } = road[i];
    const n = NAKSHATRAS[index];
    chosen = { n, story: STORIES.find((s) => s.name === STORY_FOR[n.name]) };
    [...wheel.children].forEach((slot, k) => slot.classList.toggle('is-on', k === i));
    name.textContent = n.name;
    hindi.textContent = n.hindi;
    when.textContent = i ? `The Moon arrives ${dayAndTime().format(from)}` : `The Moon is here until ${until.getTime() - now.getTime() < DAY_MS / 2 ? formatTime(until) : dayAndTime().format(until)}`;
    const { meaning, deity, about: words, month } = LORE[index];
    about.textContent = words;
    lore.replaceChildren(...[
      meaning ? fact('Means', meaning) : null, fact('Symbol', n.symbol), fact('Deity', deity), fact('Ruled by', rulerOf(index)), fact('Nature', natureOf(index)),
      month ? fact('Names the month', month) : null,
    ].filter((row) => !!row));
    sky.replaceChildren(fact('Star', n.star), fact('Constellation', constellationAt(findByName(n.star)!)));
    every.childNodes.forEach((row, k) => (row.firstChild as HTMLElement).setAttribute('aria-current', String(k === index)));
    find.setAttribute('aria-label', `Find ${n.star} in the sky`);
    tale.hidden = !chosen.story;
    back.style.visibility = i ? 'visible' : 'hidden';
    dial.setAttribute('aria-valuenow', String(index + 1));
    dial.setAttribute('aria-valuetext', `${n.name}. ${when.textContent}`);
    const path = svg('path', { d: SIGNS[index], pathLength: '1' });
    sign.replaceChildren(path);
    void drawMoon(moon, 54, moonInfo(i ? new Date((from.getTime() + until.getTime()) / 2) : now).angle, getState().place.lat < 0).catch(() => {});
    const star = findByName(n.star)!;
    const view = look([star.ra, star.dec], 26);
    scene.show({ say: '', view: () => view, layers: [{ kind: 'glow', stars: [n.star] }] });
  }
  function turnTo(to: number) {
    cancelAnimationFrame(frame);
    // The short way round.
    const start = at;
    const gap = ((to - start) % 27 + 40.5) % 27 - 13.5;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const began = performance.now();
    const long = calm ? 0 : Math.min(700, 220 + Math.abs(gap) * 60);
    const step = (t: number) => {
      const k = long ? Math.min(1, Math.max(0, (t - began) / long)) : 1;
      at = start + gap * (1 - (1 - k) ** 3);
      paint();
      if (k < 1) frame = requestAnimationFrame(step);
      else at = settle();
    };
    step(performance.now());
  }

  let held: { angle: number; moved: number; slot: number | null } | null = null;
  const angleOf = (e: PointerEvent) => { const box = dial.getBoundingClientRect(); return Math.atan2(e.clientY - box.top - box.height / 2, e.clientX - box.left - box.width / 2) / RAD; };
  dial.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(frame);
    const slot = (e.target as Element).closest?.('[data-i]');
    held = { angle: angleOf(e), moved: 0, slot: slot ? Number(slot.getAttribute('data-i')) : null };
    dial.setPointerCapture(e.pointerId);
  });
  dial.addEventListener('pointermove', (e) => {
    if (!held) return;
    const angle = angleOf(e);
    const by = ((angle - held.angle) % 360 + 540) % 360 - 180;
    held.angle = angle;
    held.moved += Math.abs(by);
    at -= by / (360 / 27);
    paint();
  });
  const drop = () => { if (!held) return; const { moved, slot } = held; held = null; turnTo(moved < 3 && slot != null ? slot : Math.round(at)); };
  dial.addEventListener('pointerup', drop);
  dial.addEventListener('pointercancel', drop);
  dial.addEventListener('keydown', (e) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    turnTo(settle() + by);
  });

  const close = openPanel('Nakshatras', find, h('div', { class: 'dial-page' }, dial,
    h('div', { class: 'dial-words' }, name, hindi, when, about, h('div', { class: 'button-row' }, tale), back),
    h('section', {}, h('h2', {}, 'In Indian tradition'), lore),
    h('section', {}, h('h2', {}, 'In the sky'), sky),
    h('section', {}, h('h2', {}, 'All 27'), h('p', { class: 'quiet' }, 'The Moon spends about a day in each.'), every)));
  close.onclose = () => scene.stop();
  paint();
  void scene.ready().catch(() => {}).then(() => { if (dial.isConnected) scene.start(); });
}

/** Explore's row. Each picture is drawn from the story itself, once it comes into view. */
export function indianSky() {
  const card = (art: Element, hindi: string, name: string, open: () => void) => h('button', { type: 'button', class: 'tile is-plain is-drawn', onclick: () => open() },
    art, h('span', { class: 'tile-text' }, h('span', { lang: 'hi' }, hindi), h('strong', {}, name)));
  const { el: face } = ring(NAKSHATRAS.map((_, i) => i));
  face.classList.add('tile-dial');
  const full = h('canvas');
  void drawMoon(full, 84, 135, false).catch(() => {});
  const scenes = STORIES.map((story) => ({ story, scene: new Scene(0.38) }));
  const row = rail('Indian sky stories', [
    card(h('div', { class: 'tile-ring' }, face, full), 'नक्षत्र', 'Nakshatras', openNakshatras),
    ...scenes.map(({ story, scene }) => card(scene.canvas, story.hindi, story.name, () => openStory(story))),
  ], 'tiles');
  const watch = new IntersectionObserver((seen) => {
    if (!seen.some((s) => s.isIntersecting)) return;
    watch.disconnect();
    scenes.forEach(({ story, scene }) => void scene.ready().then(() => scene.still(story.beats[story.cover])).catch(() => {}));
  });
  watch.observe(row);
  return h('section', { class: 'indian-sky' }, h('h2', {}, 'The Indian sky'), row);
}

import { nextSolarEclipse, sunAndMoon } from '../astro/solar-eclipse';
import { h } from '../lib/dom';
import { distanceKm } from '../lib/cities';
import { loadTowns, townsNear, type Town } from '../lib/towns';
import { compassPoint, formatDay, formatTime } from '../lib/format';
import { openInSky } from '../lib/open-sky';
import { getState, placeLabel } from '../lib/store';
import { findByName } from '../sky/catalogue';
import { fact } from '../ui/list';
import { openPanel } from '../ui/panel';

const percent = (share: number) => (share > 0 && share < 0.01 ? 'Under 1%' : `${Math.round(share * 100)}%`);

/** Draws the Sun with the Moon in front, as eclipse glasses would show it. */
function drawSun(canvas: HTMLCanvasElement, date: Date) {
  const size = canvas.clientWidth;
  if (!size) return;
  const dpr = Math.min(devicePixelRatio || 1, 3);
  canvas.width = canvas.height = Math.round(size * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const { x, y, moon } = sunAndMoon(date, getState().place);
  const [c, r] = [size / 2, size * 0.27];
  const circle = (px: number, py: number, pr: number) => { ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); };
  const glow = ctx.createRadialGradient(c, c, r * 0.9, c, c, size / 2);
  glow.addColorStop(0, 'rgb(255 132 40 / 0.55)');
  glow.addColorStop(0.35, 'rgb(255 96 20 / 0.16)');
  glow.addColorStop(1, 'rgb(255 80 0 / 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  const face = ctx.createRadialGradient(c, c, 0, c, c, r);
  face.addColorStop(0, '#ffe3a1');
  face.addColorStop(0.7, '#ffb443');
  face.addColorStop(1, '#f07a14');
  ctx.fillStyle = face;
  circle(c, c, r);
  ctx.fill();
  ctx.fillStyle = '#000';
  circle(c + x * r, c - y * r, moon * r);
  ctx.fill();
}

export function openEclipse() {
  const { place } = getState();
  const e = nextSolarEclipse(new Date(), place);
  const target = findByName('Sun');
  const sun = h('canvas', { role: 'img', 'aria-label': 'The Sun with the Moon crossing it' });
  const when = h('strong', { class: 'eclipse-time' });
  const share = h('span', {});
  const range = h('input', { type: 'range', min: 0, max: 200, 'aria-label': 'Move through the eclipse' });
  // The middle of the slider is the peak, whichever side of it is longer.
  const at = () => {
    const t = Number(range.value) / 100 - 1;
    return new Date(e.peak.getTime() + t * (t < 0 ? e.peak.getTime() - e.start.getTime() : e.end.getTime() - e.peak.getTime()));
  };
  const paint = () => {
    const now = at();
    const { covered, alt, az } = sunAndMoon(now, place);
    drawSun(sun, now);
    when.textContent = formatTime(now);
    share.textContent = alt < 0 ? 'The Sun is below the horizon' : `${percent(covered)} covered, ${Math.round(alt)}° up in the ${compassPoint(az)}`;
    range.setAttribute('aria-valuetext', `${when.textContent}, ${share.textContent}`);
  };
  range.oninput = paint;
  range.value = '100';
  const day = 86_400_000;
  /** Large cities within a day's journey, none of them suburbs of another. */
  const elsewhere = h('div');
  void loadTowns().then(() => {
    const apart = townsNear(place, 1800, 200).reduce<Town[]>((list, t) => (list.length < 24 && list.every((x) => distanceKm(x, t) > 80) ? [...list, t] : list), []);
    const same = apart.map((city) => ({ city, there: nextSolarEclipse(new Date(e.peak.getTime() - day), city) }))
      .filter(({ there }) => Math.abs(there.peak.getTime() - e.peak.getTime()) < day / 2).sort((a, b) => b.there.covered - a.there.covered);
    if (same.length) elsewhere.replaceChildren(h('h2', {}, 'From other cities'), h('dl', { class: 'facts' }, same.map(({ city, there }) => fact(city.name, `${percent(there.covered)} at ${formatTime(there.peak)}`))));
  });
  openPanel(`${e.kind} solar eclipse`,
    h('p', { class: 'lead' }, `${formatDay(e.peak)}. From ${placeLabel(place)} the Moon will cover ${percent(e.covered).toLowerCase()} of the Sun.`),
    h('div', { class: 'eclipse-stage' }, sun),
    h('div', { class: 'eclipse-now' }, when, share), range,
    h('dl', { class: 'trio' }, ([['Starts', e.start], ['Deepest', e.peak], ['Ends', e.end]] as const).map(([label, time], i) =>
      h('div', {}, h('dt', {}, label), h('dd', {}, e.heights[i] < 0 ? 'Below horizon' : formatTime(time))))),
    h('h2', {}, 'Watch it safely'),
    h('p', {}, 'Never look at the Sun without eclipse glasses marked ISO 12312-2, even when most of it is covered. Sunglasses, X-ray film and smoked glass don’t protect your eyes.'),
    h('p', {}, 'No glasses? With your back to the Sun, let it shine through a small hole in a card. Look at the crescent on the ground, never through the hole.'),
    h('button', { type: 'button', class: 'button button-line', onclick: () => openInSky({ target, time: e.peak }) }, 'See where the Sun will be'),
    elsewhere,
    h('p', { class: 'quiet' }, 'Times are in your phone’s time zone.'));
  requestAnimationFrame(paint);
}

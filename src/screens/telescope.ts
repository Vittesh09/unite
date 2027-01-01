/** The telescope planner: what the eyepiece shows, the telescope itself, and what to point it at tonight. */
import { HOUR_MS, sunAltitude } from '../astro/ephemeris';
import { h, icon } from '../lib/dom';
import { compassPoint, formatTime } from '../lib/format';
import { openInSky } from '../lib/open-sky';
import { getState, update, wantsClouds } from '../lib/store';
import { cloudBetween, loadClouds } from '../pro/clouds';
import { optics, scoreNight, targetsFor, type NightScore, type Telescope } from '../pro/planner';
import type { SkyObject } from '../sky/catalogue';
import { fact } from '../ui/list';
import { drawMoon } from '../ui/moon-disc';
import { openPanel } from '../ui/panel';
import { sectionHead } from '../ui/rail';
import { openTray } from '../ui/tray';

const MOON = 0.52;
const GROUPS: [string, (type: string) => boolean][] = [
  ['Star clusters', (t) => t.includes('cluster') || t === 'Star group'],
  ['Nebulae', (t) => t.includes('ebula') || t.includes('remnant')],
  ['Galaxies', (t) => t === 'Galaxy'],
];
interface Field { key: keyof Telescope; label: string; unit: string; min: number; max: number }
const TUBE: Field[] = [{ key: 'aperture', label: 'Width', unit: 'mm', min: 20, max: 1000 }, { key: 'focal', label: 'Focal length', unit: 'mm', min: 100, max: 10000 }];
const EYEPIECE: Field[] = [{ key: 'eyepiece', label: 'Focal length', unit: 'mm', min: 2, max: 60 }, { key: 'apparent', label: 'Apparent field', unit: '°', min: 20, max: 120 }];

/** With under two moonless hours, plan for the evening and put up with the Moon. */
function bestTime(night: NightScore, now: Date) {
  if (!night.from || !night.to || night.darkHours < 2) return new Date(Math.max(night.date.getTime() + 9 * HOUR_MS, now.getTime()));
  return now > night.from && now < night.to ? now : new Date(Math.min(night.from.getTime() + HOUR_MS, night.to.getTime()));
}

/** The eyepiece in small, with how much of it this fills. Grey, as the eye sees it. */
function glimpse({ type, size, name }: SkyObject, field: number) {
  const canvas = h('canvas', { class: 'glimpse', width: 112, height: 112, 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d')!;
  const reach = Math.max(5, Math.min(1, size! / 60 / field) * 52);
  // The same thing always gets the same stars.
  let seed = [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 233280, 7);
  const random = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  ctx.translate(56, 56);
  const glow = (wide: number, strength: number) => {
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, wide);
    light.addColorStop(0, `rgb(236 230 216 / ${strength})`);
    light.addColorStop(0.4, `rgb(206 212 226 / ${strength * 0.45})`);
    light.addColorStop(1, 'rgb(206 212 226 / 0)');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(0, 0, wide, 0, 7);
    ctx.fill();
  };
  const stars = (count: number, spread: number) => {
    for (let i = 0; i < count; i += 1) {
      const [turn, out] = [random() * 6.283, reach * random() ** spread];
      ctx.fillStyle = `rgb(236 230 216 / ${0.45 + random() * 0.55})`;
      ctx.beginPath();
      ctx.arc(Math.cos(turn) * out, Math.sin(turn) * out, 0.9 + random() * 1.7, 0, 7);
      ctx.fill();
    }
  };
  if (type === 'Galaxy') { ctx.rotate(-0.5); ctx.scale(1, 0.45); glow(reach, 1); }
  else if (type === 'Globular cluster') { glow(reach, 0.9); stars(26, 1.4); }
  else if (type.includes('ebula') || type.includes('remnant')) { glow(reach, 0.75); stars(5, 0.8); }
  else stars(22, 0.7);
  return canvas;
}

export function openTelescope() {
  const { place } = getState();
  const now = new Date();
  const night = scoreNight(now, 0, place);
  const when = bestTime(night, now);
  const time = when.getTime() === now.getTime() ? 'Now' : `Tonight, ${formatTime(when)}`;

  const moon = h('canvas', { class: 'eyepiece-moon' });
  const eyepiece = h('div', { class: 'eyepiece', role: 'img' }, moon);
  const numbers = h('dl', { class: 'trio' });
  const warning = h('div', { class: 'scope-warning', role: 'status' });
  const setup = h('div', { class: 'scope-setup' });
  const clouds = h('span');
  const tonight = h('div', { class: 'scope-targets' });

  let drawn = 0;

  function paint() {
    const { telescope } = getState();
    const o = optics(telescope);
    const moons = o.field / MOON;
    const wide = moons < 10 ? moons.toFixed(1) : String(Math.round(moons));
    // Close up it fills more than the view, so it is drawn finer.
    const fine = moons < 1.2 ? 400 : 200;
    if (fine !== drawn) { drawn = fine; void drawMoon(moon, fine, 180, place.lat < 0).catch(() => {}); }
    eyepiece.style.setProperty('--moon', `${100 / moons}%`);
    eyepiece.setAttribute('aria-label', `The Moon in this eyepiece. The view is ${wide} Moons wide.`);
    numbers.replaceChildren(fact('Magnified', `${Math.round(o.power)}×`), fact('View', `${wide} Moons`), fact('Faintest star', `Mag ${o.limit.toFixed(1)}`));
    warning.replaceChildren(...(o.tooMuch ? [h('p', {}, 'Too strong for this telescope'), h('button', { type: 'button', class: 'button button-line', onclick: () => edit('eyepiece') }, 'Change eyepiece')] : []));
    const part = (label: string, value: string, more: string, key: Field['key']) => h('button', { type: 'button', class: 'scope-part', onclick: () => edit(key) },
      h('small', {}, label), h('strong', {}, value), h('span', {}, more));
    setup.replaceChildren(part('Telescope', `${telescope.aperture} mm`, `${telescope.focal} mm long`, 'aperture'), part('Eyepiece', `${telescope.eyepiece} mm`, `${telescope.apparent}° field`, 'eyepiece'));

    if (sunAltitude(when, place) > -6) { tonight.replaceChildren(h('p', {}, 'The sky stays too bright')); return; }
    const targets = targetsFor(telescope, when, place);
    tonight.replaceChildren(...(targets.length ? GROUPS.flatMap(([name, belongs]) => {
      const mine = targets.filter((t) => belongs(t.object.type));
      return mine.length ? [h('section', {}, h('h3', {}, name), h('ul', {}, mine.map((t) => h('li', {}, h('button', {
        type: 'button', class: 'scope-target', onclick: () => openInSky({ time: when, target: t.object, finder: o.field }),
      }, glimpse(t.object, o.field), h('strong', {}, t.object.name), h('span', {}, `${Math.round(t.alt)}° ${compassPoint(t.az)}`), icon('next'))))))] : [];
    }) : [h('p', {}, 'Nothing fits this view tonight'), h('button', { type: 'button', class: 'button button-line', onclick: () => edit('eyepiece') }, 'Change eyepiece')]));
  }

  /** The numbers printed on the telescope and the eyepiece. The page behind follows as they are typed. */
  function edit(first: Field['key']) {
    const results = h('dl', { class: 'facts' });
    const paintResults = () => {
      const o = optics(getState().telescope);
      results.replaceChildren(fact('Magnified', `${Math.round(o.power)}×`), fact('Beam at your eye', `${o.exitPupil.toFixed(1)} mm`));
    };
    const field = ({ key, label, unit, min, max }: Field) => {
      const error = h('small', { class: 'error', role: 'alert' });
      const read = (input: HTMLInputElement) => Number(input.value.replace(',', '.'));
      const good = (value: number) => value >= min && value <= max;
      return h('div', { class: 'field' }, h('label', { for: key }, label), h('div', { class: 'field-unit' }, h('input', {
        id: key, type: 'text', inputmode: 'decimal', value: getState().telescope[key], autocomplete: 'off',
        oninput: (event: Event) => {
          const value = read(event.target as HTMLInputElement);
          if (!good(value)) return;
          error.textContent = '';
          update({ telescope: { ...getState().telescope, [key]: value } });
          paint();
          paintResults();
        },
        onchange: (event: Event) => { error.textContent = good(read(event.target as HTMLInputElement)) ? '' : `${min} to ${max} ${unit}`; },
      }), h('span', { 'aria-hidden': 'true' }, unit)), error);
    };
    const group = (name: string, fields: Field[]) => h('section', { class: 'scope-group' }, h('h3', {}, name), h('div', { class: 'place-form' }, fields.map(field)));
    const parts = [group('Telescope', TUBE), group('Eyepiece', EYEPIECE)];
    // What was tapped comes first.
    if (first === 'eyepiece') parts.reverse();
    paintResults();
    const close = openTray('Your telescope', parts, results, h('button', { type: 'button', class: 'button button-primary', onclick: () => close() }, 'Done'));
  }

  openPanel('Telescope planner', h('div', { class: 'scope-page' },
    h('div', { class: 'scope-view' }, eyepiece, h('p', {}, 'The Moon in your eyepiece')),
    numbers, warning,
    h('section', {}, sectionHead('Your telescope', 'Change', () => edit('aperture')), setup),
    h('section', {}, sectionHead('What to look at'), h('p', { class: 'scope-when' }, h('span', {}, time),
      night.getsDark && night.darkHours < 2 ? h('span', {}, 'Bright Moon') : null, clouds), tonight)));
  paint();

  if (wantsClouds()) void loadClouds(place).then((live) => {
    const cover = live && cloudBetween(live.data, when, new Date(when.getTime() + 2 * HOUR_MS));
    if (cover != null) clouds.textContent = `${Math.round(cover * 100)}% cloud`;
  });
}

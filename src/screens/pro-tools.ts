/** The pages behind Pro's list of tools. */
import darkPlaces from '../data/dark-places.json';
import stories from '../data/sky-stories.json';
import { HOUR_MS, type LatLon } from '../astro/ephemeris';
import { bestViewing } from '../astro/night';
import { h } from '../lib/dom';
import { compassPoint, daysBetween, formatDay, formatTime, relativeDay } from '../lib/format';
import { openInSky } from '../lib/open-sky';
import { getState, placeLabel, update, type Sighting } from '../lib/store';
import { moonNakshatra, NAKSHATRAS, type Nakshatra } from '../pro/nakshatra';
import { optics, scoreNight, targetsFor } from '../pro/planner';
import { findByName, search } from '../sky/catalogue';
import { directionOf } from '../sky/object';
import { findPasses } from '../space/orbits';
import { ISS, orbit, TIANGONG } from '../space/satellites';
import { fact, lineButton } from '../ui/list';
import { openPanel } from '../ui/panel';
import { toast } from '../ui/toast';
import { passRow } from './satellite';

/** Shows a target when it stands highest in the dark tonight. */
function showTonight(name: string) {
  const { place } = getState();
  const target = findByName(name);
  if (target) openInSky({ target, time: bestViewing(new Date(), place, (at) => directionOf(target, at, place)) });
}

export function openPasses() {
  const { place } = getState();
  const now = new Date();
  const list = (norad: number) => {
    const passes = findPasses(orbit(norad), place, now, 10).filter((p) => p.visible).slice(0, 5);
    return passes.length ? h('ul', { class: 'event-list' }, passes.map((p) => passRow(norad, p))) : h('p', {}, 'None in the next 10 days.');
  };
  openPanel('Station passes', h('h2', {}, 'International Space Station'), list(ISS), h('h2', {}, 'Tiangong'), list(TIANGONG),
    h('p', { class: 'quiet' }, `Times are for ${placeLabel(place)}. Look for a steady, bright star gliding across the sky.`));
}

export function openNakshatras() {
  const now = new Date();
  const { index, nakshatra, next, until } = moonNakshatra(now);
  const line = (n: Nakshatra, i: number) => lineButton(h('span', { class: 'count' }, i + 1), `${n.name}  ${n.hindi}`, `${n.star}. ${n.symbol}.${i === index ? ' The Moon is here.' : ''}`, () => showTonight(n.star));
  openPanel('Nakshatras',
    h('p', { class: 'lead' }, `The Moon is in ${nakshatra.name} until ${formatTime(until)}${daysBetween(now, until) ? ` ${relativeDay(until).toLowerCase()}` : ''}, then moves to ${next.name}.`),
    h('p', {}, 'Indian astronomers split the Moon’s path into 27 parts, about one for each night of its journey. Tap one to see its star.'),
    h('ul', { class: 'event-list' }, NAKSHATRAS.map(line)),
    h('p', { class: 'quiet' }, 'Uses the Lahiri ayanamsa, as in India’s national calendar. Some texts name a different star for a few of them.'));
}

export type Story = (typeof stories)[number];
export const storyOf = (sky: string) => stories.find((s) => s.sky === sky);
export const allStories: Story[] = stories;
export const openStory = (s: Story) => openPanel(s.name,
  h('p', { class: 'story-hindi' }, s.hindi), h('p', { class: 'lead' }, s.story),
  h('button', { type: 'button', class: 'button button-line', onclick: () => showTonight(s.sky) }, `Find ${s.sky.replace(/ \(.*/, '')} in the sky`));

function distanceKm(a: LatLon, b: LatLon) {
  const r = Math.PI / 180;
  const s = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
}

/** Well-known dark places, nearest first. */
export const darkSpots = (from: LatLon) => darkPlaces.map((p) => ({ ...p, km: distanceKm(from, p) })).sort((a, b) => a.km - b.km);

export function openDarkPlaces() {
  const spots = darkSpots(getState().place);
  openPanel('Dark-sky places', h('p', {}, 'Well-known dark places in India, nearest first. Distances are in a straight line.'),
    spots.map((p) => h('article', { class: 'story-item' }, h('h2', {}, p.name), h('p', { class: 'summary' }, `${Math.round(p.km).toLocaleString()} km away`), h('p', {}, p.note),
      h('button', {
        type: 'button', class: 'link',
        onclick: () => {
          update({ place: { lat: p.lat, lon: p.lon, source: 'manual', name: p.name.split(',')[0] } });
          toast(`Times now use ${p.name.split(',')[0]}. Change it back in Settings.`);
        },
      }, 'Plan from here'))),
    h('p', { class: 'quiet' }, 'Check access, permits and road conditions before you travel.'));
}

const FIELDS = [
  ['aperture', 'Width of the main mirror or lens', 'mm', 20, 1000],
  ['focal', 'Focal length of the telescope', 'mm', 100, 10000],
  ['eyepiece', 'Focal length of the eyepiece', 'mm', 2, 60],
  ['apparent', 'Apparent field of the eyepiece', '°', 20, 120],
] as const;

export function openTelescope() {
  const result = h('div', { class: 'live' });
  const paint = () => {
    const { telescope, place } = getState();
    const o = optics(telescope);
    const night = scoreNight(new Date(), 0, place);
    const now = new Date();
    // With under two moonless hours, plan for the evening and put up with the Moon.
    const when = !night.from || !night.to || night.darkHours < 2 ? new Date(night.date.getTime() + 9 * HOUR_MS)
      : now > night.from && now < night.to ? now : new Date(Math.min(night.from.getTime() + HOUR_MS, night.to.getTime()));
    const targets = targetsFor(telescope, when, place);
    result.replaceChildren(
      h('dl', { class: 'facts' }, fact('Magnification', `${Math.round(o.power)}×`), fact('Sky in view', `${o.field.toFixed(o.field < 1 ? 2 : 1)}°, about ${(o.field / 0.52).toFixed(1)} Moons wide`),
        fact('Faintest star', `Magnitude ${o.limit.toFixed(1)} in a dark sky`), fact('Beam at your eye', `${o.exitPupil.toFixed(1)} mm`)),
      ...(o.tooMuch ? [h('p', {}, 'That is more magnification than this telescope can use. Try a longer eyepiece.')] : []),
      h('h2', {}, 'What to point it at tonight'),
      targets.length ? h('ul', { class: 'event-list' }, targets.map((t) => lineButton(null, t.object.name, `${t.object.type}. ${Math.round(t.alt)}° up in the ${compassPoint(t.az)} at ${formatTime(when)}`,
        () => openInSky({ time: when, target: t.object, finder: o.field })))) : h('p', {}, 'Nothing suitable is high enough. Try a longer eyepiece for a wider view.'),
      h('p', { class: 'quiet' }, 'Opening one shows a ring the size of your view.'));
  };
  const inputs = FIELDS.map(([key, label, unit, min, max]) => {
    const error = h('small', { class: 'error', role: 'alert' });
    return h('div', { class: 'field' }, h('label', { for: key }, `${label} (${unit})`), h('input', {
      id: key, type: 'text', inputmode: 'decimal', value: getState().telescope[key], autocomplete: 'off',
      onchange: (event: Event) => {
        const value = Number((event.target as HTMLInputElement).value.replace(',', '.'));
        const ok = value >= min && value <= max;
        error.textContent = ok ? '' : `Enter ${min} to ${max}`;
        if (!ok) return;
        update({ telescope: { ...getState().telescope, [key]: value } });
        paint();
      },
    }), error);
  });
  openPanel('Telescope planner', h('div', { class: 'place-form' }, inputs), result);
  paint();
}

export function openLog() {
  const list = h('div', { class: 'live' });
  const paint = () => {
    const { log } = getState();
    list.replaceChildren(log.length
      ? h('ul', { class: 'event-list' }, log.map((s) => lineButton(null, s.object, `${formatDay(new Date(s.date))}, ${s.place}`, () => openSighting(s, paint))))
      : h('p', {}, 'Nothing logged yet. Write down what you see and you’ll start to notice more.'));
  };
  openPanel('Observing log', h('button', { type: 'button', class: 'button button-primary', onclick: () => openSighting(null, paint) }, 'Add a sighting'), list,
    h('p', { class: 'quiet' }, 'Kept only on this phone. Deleting the app deletes it.'));
  paint();
}

export function openSighting(existing: Sighting | null, done: () => void) {
  const options = h('datalist', { id: 'log-objects' });
  const object = h('input', {
    id: 'log-object', required: true, maxlength: 80, autocomplete: 'off', list: 'log-objects', value: existing?.object ?? '',
    oninput: () => options.replaceChildren(...search(object.value).slice(0, 6).map((o) => h('option', { value: o.name }))),
  });
  const where = h('input', { id: 'log-place', maxlength: 80, autocomplete: 'off', value: existing?.place ?? placeLabel(getState().place) });
  const notes = h('textarea', { id: 'log-notes', rows: 5, maxlength: 2000 });
  notes.value = existing?.notes ?? '';
  const error = h('p', { class: 'error', role: 'alert' });
  const others = () => getState().log.filter((s) => s.id !== existing?.id);
  const field = (label: string, input: HTMLElement) => h('div', { class: 'field' }, h('label', { for: input.id }, label), input);
  let sure = false;
  const close = openPanel(existing ? 'Sighting' : 'Add a sighting', h('form', {
    class: 'log-form', novalidate: true,
    onsubmit: (event: Event) => {
      event.preventDefault();
      if (!object.value.trim()) { error.textContent = 'Say what you saw first.'; object.focus(); return; }
      const entry: Sighting = { id: existing?.id ?? crypto.randomUUID(), date: existing?.date ?? new Date().toISOString(), object: object.value.trim(), place: where.value.trim(), notes: notes.value.trim() };
      update({ log: [entry, ...others()].sort((a, b) => b.date.localeCompare(a.date)) });
      close();
      done();
      toast('Saved to your log');
    },
  }, field('What you saw', object), options, field('Where', where), field('Notes', notes), error,
  h('div', { class: 'button-row' }, h('button', { type: 'submit', class: 'button button-primary' }, 'Save'),
    existing ? h('button', {
      type: 'button', class: 'button',
      onclick: (event: Event) => {
        if (!sure) { sure = true; (event.target as HTMLElement).textContent = 'Tap again to delete'; return; }
        update({ log: others() });
        close();
        done();
        toast('Deleted');
      },
    }, 'Delete') : null)));
}

/** The pages behind Pro's list of tools. */
import { HOUR_MS } from '../astro/ephemeris';
import { h } from '../lib/dom';
import { compassPoint, formatDay, formatTime } from '../lib/format';
import { openInSky } from '../lib/open-sky';
import { getState, placeLabel, update, type Sighting } from '../lib/store';
import { optics, scoreNight, targetsFor } from '../pro/planner';
import { search } from '../sky/catalogue';
import { fact, lineButton } from '../ui/list';
import { openPanel } from '../ui/panel';
import { toast } from '../ui/toast';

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

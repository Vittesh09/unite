/** What you have seen, written down by hand. */
import { h } from '../lib/dom';
import { formatDay } from '../lib/format';
import { getState, placeLabel, update, type Sighting } from '../lib/store';
import { search } from '../sky/catalogue';
import { lineButton, lines, second } from '../ui/list';
import { openPanel } from '../ui/panel';
import { toast } from '../ui/toast';

export function openLog() {
  const list = h('div', { class: 'live' });
  const paint = () => {
    const { log } = getState();
    list.replaceChildren(log.length
      ? h('ul', { class: 'event-list' }, log.map((s) => lineButton(null, s.object, lines(second(formatDay(new Date(s.date))), s.place), () => openSighting(s, paint))))
      : h('p', {}, 'None yet'));
  };
  openPanel('Sightings', h('button', { type: 'button', class: 'button button-primary', onclick: () => openSighting(null, paint) }, 'Add a sighting'), list);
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
      toast('Saved');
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

/** For somewhere that isn't in the list of towns. */
import { h } from '../lib/dom';
import { getState, isValidPlace, update } from '../lib/store';
import { openPanel } from '../ui/panel';
import { toast } from '../ui/toast';

export function openCoordinates() {
  const { place } = getState();
  const field = (name: string, label: string, value: number, hint: string) => {
    const input = h('input', { name, id: name, inputmode: 'text', value, required: true, autocomplete: 'off', 'aria-describedby': `${name}-hint` });
    return { input, el: h('div', { class: 'field' }, h('label', { for: name }, label), input, h('small', { id: `${name}-hint` }, hint)) };
  };
  const lat = field('lat', 'Latitude', place.lat, 'North is positive, −90 to 90');
  const lon = field('lon', 'Longitude', place.lon, 'East is positive, −180 to 180');
  const error = h('p', { class: 'error', role: 'alert' });
  const parse = (input: HTMLInputElement) => (input.value.trim() ? Number(input.value.trim().replace('−', '-').replace(',', '.')) : NaN);
  const close = openPanel('Coordinates', h('form', {
    class: 'place-form', novalidate: true,
    onsubmit: (event: Event) => {
      event.preventDefault();
      const next = { lat: parse(lat.input), lon: parse(lon.input) };
      if (!isValidPlace(next.lat, next.lon)) {
        error.textContent = 'Enter a latitude from −90 to 90 and a longitude from −180 to 180.';
        return;
      }
      update({ place: { ...next, source: 'manual' } });
      close();
      toast('Location saved');
    },
  }, lat.el, lon.el, error, h('button', { type: 'submit', class: 'button button-primary' }, 'Save location')));
}

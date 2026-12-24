/** A tray to find a town anywhere in the world by its name. */
import type { City } from '../lib/cities';
import { h } from '../lib/dom';
import { loadTowns, searchTowns, suggestedTowns } from '../lib/towns';
import { openTray } from './tray';

export function pickCity(title: string, onpick: (city: City) => void) {
  const list = h('ul', { class: 'finder place-cities' });
  const none = h('div', { class: 'place-none', role: 'status' });
  const box = h('input', { type: 'search', 'aria-label': 'Search cities', placeholder: 'Search cities', autocomplete: 'off', enterkeyhint: 'search', oninput: () => fill() });
  function fill() {
    const found = box.value.trim() ? searchTowns(box.value) : suggestedTowns();
    list.replaceChildren(...found.map((city) => h('li', {}, h('button', { type: 'button', onclick: () => { close(); onpick(city); } },
      h('span', {}, h('strong', {}, city.name), city.region ? h('small', {}, city.region) : null)))));
    none.replaceChildren(...(found.length ? [] : [h('p', { class: 'quiet' }, 'Not in the list. Try the nearest larger town.')]));
  }
  const close = openTray(title, box, none, list);
  void loadTowns().then(fill);
}

import type { Place } from '../explore/places';
import { tonight } from '../explore/when';
import { h } from '../lib/dom';
import { getState } from '../lib/store';
import { hasPro } from '../pro/access';
import { findByName } from '../sky/catalogue';
import { openTray } from '../ui/tray';

const ZODIAC = new Set(['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpius', 'Sagittarius', 'Capricornus', 'Aquarius', 'Pisces']);
const fold = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** One long list, with a search and a few simple groups. */
export function openFinder(title: string, places: Place[], pick: (place: Place, close: () => void) => void) {
  const here = getState().place;
  const now = new Date();
  const rows = places.map((place) => {
    const object = findByName(place.sky)!;
    const isDeep = place.group === 'deep';
    const words = fold(`${place.name} ${object.name} ${object.alias ?? ''} ${object.type} ${place.line}`);
    return { place, object, words, row: h('li', {}, h('button', { type: 'button', onclick: () => pick(place, close) },
      h('span', {}, h('strong', {}, place.name), h('small', {}, isDeep ? object.type : place.line)), place.pro && !hasPro() ? h('b', {}, 'Pro') : null)) };
  // What is open comes first, then what is easiest to see.
  }).sort((a, b) => Number(!!a.place.pro) - Number(!!b.place.pro) || (a.place.group === 'deep' ? 'EDBT'.indexOf(a.place.see ?? 'E') - 'EDBT'.indexOf(b.place.see ?? 'E') : a.place.name.localeCompare(b.place.name)));
  type Row = (typeof rows)[number];

  const type = (...types: string[]) => ({ object }: Row) => types.includes(object.type);
  const chips: [string, (row: Row) => boolean][] = [['All', () => true], ['Up tonight', ({ object }) => !!tonight(object, now, here)],
    ...(places[0].group === 'stars' ? [['Zodiac', ({ place }: Row) => ZODIAC.has(place.name)] as [string, (row: Row) => boolean]]
      : [['Clusters', type('Star cluster', 'Globular cluster', 'Star group')], ['Nebulas', type('Nebula', 'Planetary nebula', 'Supernova remnant')], ['Galaxies', type('Galaxy')]] as [string, (row: Row) => boolean][])];
  let chosen = 0;
  const box = h('input', { type: 'search', 'aria-label': 'Search', placeholder: 'Search', autocomplete: 'off', enterkeyhint: 'search', oninput: () => fill() });
  const list = h('ul', { class: 'finder' });
  const none = h('p', { class: 'quiet', role: 'status' });
  const buttons = chips.map(([label], i) => h('button', { type: 'button', onclick: () => { chosen = i; fill(); } }, label));
  function fill() {
    const wanted = fold(box.value.trim());
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === chosen)));
    const found = rows.filter((row) => row.words.includes(wanted) && chips[chosen][1](row));
    list.replaceChildren(...found.map(({ row }) => row));
    none.textContent = found.length ? '' : 'Nothing here';
  }
  fill();
  const close = openTray(title, box, h('div', { class: 'finder-chips', role: 'group', 'aria-label': 'Show' }, buttons), none, list);
}

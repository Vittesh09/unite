import type { Place } from '../explore/places';
import { tonight } from '../explore/when';
import { h } from '../lib/dom';
import { getState } from '../lib/store';
import { findByName } from '../sky/catalogue';
import { openTray } from '../ui/tray';
import { proMark } from '../ui/pro-mark';

const ZODIAC = new Set(['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpius', 'Sagittarius', 'Capricornus', 'Aquarius', 'Pisces']);
const fold = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** The Sun, the Moon and the planets, each with its picture. One tap goes straight there. */
export function openWorlds(title: string, places: Place[], now: Place, go: (place: Place) => void) {
  const close = openTray(title, h('ul', { class: 'worlds' }, places.map((place) => h('li', {},
    h('button', { type: 'button', 'aria-current': place === now ? 'true' : null, onclick: () => { close(); if (place !== now) go(place); } },
      h('img', { src: `images/${place.name === 'Saturn' ? 'saturn-lit' : place.name.toLowerCase()}.webp`, alt: '' }), h('span', {}, place.name))))));
}

/** One long list, with a search and a few simple groups. */
export function openFinder(title: string, places: Place[], pick: (place: Place, close: () => void) => void) {
  const here = getState().place;
  const now = new Date();
  const rows = places.map((place) => {
    const object = findByName(place.sky)!;
    const isDeep = place.group === 'deep';
    const words = fold(`${place.name} ${object.name} ${object.alias ?? ''} ${object.type} ${place.line}`);
    return { place, object, words, row: h('li', {}, h('button', { type: 'button', onclick: () => pick(place, close) },
      h('span', {}, h('strong', {}, place.name, place.pro ? proMark() : null), h('small', {}, isDeep ? object.type : place.line)))) };
  // What is open comes first, in the order the arrows go. Then constellations by name, and the deep sky by what is easiest to see.
  }).sort((a, b) => {
    const [p, q] = [a.place, b.place];
    if (!p.pro || !q.pro) return Number(!!p.pro) - Number(!!q.pro);
    if (p.group !== q.group) return p.group === 'stars' ? -1 : 1;
    return p.group === 'deep' ? 'EDBT'.indexOf(p.see ?? 'E') - 'EDBT'.indexOf(q.see ?? 'E') : p.name.localeCompare(q.name);
  });
  type Row = (typeof rows)[number];

  const type = (...types: string[]) => ({ place, object }: Row) => place.group === 'deep' && types.includes(object.type);
  const chips: [string, (row: Row) => boolean][] = [['All', () => true], ['Up tonight', ({ object }) => !!tonight(object, now, here)],
    ['Constellations', ({ place }) => place.group === 'stars'], ['Zodiac', ({ place }) => place.group === 'stars' && ZODIAC.has(place.name)],
    ['Clusters', type('Star cluster', 'Globular cluster', 'Star group')], ['Nebulas', type('Nebula', 'Planetary nebula', 'Supernova remnant')], ['Galaxies', type('Galaxy')]];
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

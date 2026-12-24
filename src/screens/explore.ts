import { bestViewing } from '../astro/night';
import { Cosmos } from '../explore/cosmos';
import { PLACES, type Place } from '../explore/places';
import { whenToSee } from '../explore/when';
import { h, icon, iconButton } from '../lib/dom';
import { openInSky } from '../lib/open-sky';
import { hasPro, withPro } from '../pro/access';
import { getState } from '../lib/store';
import { findByName, type SkyObject } from '../sky/catalogue';
import { directionOf } from '../sky/object';
import { quotesFooter } from '../ui/quotes';
import { rail } from '../ui/rail';
import { openFinder } from './explore-finder';
import { missionsPage } from './missions';
import { allStories, openNakshatras, openStory } from './pro-tools';

const GROUPS: [Place['group'], string][] = [['planets', 'Planets'], ['deep', 'Deep sky'], ['stars', 'Constellations']];
const REASON = { planets: '', deep: 'Open 200 more deep-sky wonders', stars: 'Fly through all 88 constellations' };

/** The long lists are only fetched when someone goes looking for more. */
let more: Place[] = [];
async function loadMore() {
  if (!more.length) more = (await import('../explore/more')).MORE;
  return [...PLACES, ...more];
}

export function exploreScreen() {
  const stage = h('div', { class: 'explore-stage' });
  const body = h('div', { class: 'explore-body' });
  const groups = h('div', { class: 'text-tabs', role: 'group', 'aria-label': 'What to explore' });
  // With Pro the arrows go through everything. Without it they keep to what is open.
  const step = async (by: number) => {
    const list = (hasPro() && place.group !== 'planets' ? await loadMore() : PLACES).filter((p) => p.group === place.group);
    show(list[(list.indexOf(place) + by + list.length) % list.length]);
  };
  const missions = missionsPage();
  const title = h('h1', { class: 'display' });
  const line = h('p', { class: 'explore-line' });
  const all = h('button', { type: 'button', class: 'explore-all glass', onclick: () => void findMore() });
  const hero = h('div', { class: 'explore-hero' }, stage, all,
    iconButton('back', 'Previous', () => void step(-1), 'explore-step is-back'), iconButton('next', 'Next', () => void step(1), 'explore-step is-next'),
    h('div', { class: 'explore-title', 'aria-live': 'polite' }, title, line));
  // The row sits right under the view. The view keeps its height, so nothing below it moves from one thing to the next.
  const el = h('main', { class: 'screen explore', 'aria-label': 'Explore' },
    hero, groups, body, missions.el, quotesFooter());
  let cosmos: Cosmos | null = null;
  let place = PLACES[0];
  let inside = false;
  let onMissions = false;

  function findIt() {
    const target = findByName(place.sky);
    const { place: here } = getState();
    if (!target) return;
    openInSky({ target, time: place.name === 'Sun' ? null : bestViewing(new Date(), here, (at) => directionOf(target, at, here)) });
  }

  const tabs = [
    ...GROUPS.map(([key, label]) => h('button', { type: 'button', 'data-key': key, onclick: () => show(PLACES.find((p) => p.group === key)!) }, label)),
    h('button', { type: 'button', 'data-key': 'missions', onclick: () => showMissions() }, 'Missions'),
  ];
  groups.append(...tabs);

  function paintTabs() {
    tabs.forEach((b) => {
      const on = b.dataset.key === (onMissions ? 'missions' : place.group);
      b.setAttribute('aria-pressed', String(on));
      // Keep the chosen one, and a hint of its neighbours, in view.
      if (on && groups.clientWidth) groups.scrollTo({ left: b.offsetLeft - (groups.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
    });
  }

  async function findMore() {
    const { group } = place;
    if (group === 'planets') return;
    const list = (await loadMore()).filter((p) => p.group === group);
    openFinder(group === 'stars' ? 'Constellations' : 'Deep sky', list, (picked, close) => {
      if (picked.pro) withPro(REASON[group], () => { close(); go(picked); });
      else { close(); go(picked); }
    });
  }

  function showMissions() {
    onMissions = true;
    cosmos?.stop();
    hero.hidden = body.hidden = true;
    missions.enter();
    paintTabs();
    el.scrollTop = 0;
  }

  const indian = (hindi: string, name: string, open: () => void) => h('button', { type: 'button', class: 'spot', onclick: open }, h('b', { lang: 'hi' }, hindi), h('strong', {}, name));

  /** Nakshatras and stories belong with the stars they are about. */
  const indianSky = () => h('section', { class: 'indian-sky' }, h('h2', {}, 'The Indian sky'), rail('Indian sky stories', [
    indian('नक्षत्र', 'Nakshatras', () => withPro('See the Moon’s path the Indian way', openNakshatras)),
    ...allStories.map((s) => indian(s.hindi, s.name, () => withPro('Read the sky’s Indian stories', () => openStory(s)))),
  ]));

  function paint() {
    paintTabs();
    const look = place.globe ? h('button', {
      type: 'button', class: 'link', 'aria-pressed': String(inside),
      onclick: () => {
        const turn = () => { inside = !inside; cosmos?.lookInside(inside); paint(); };
        if (place.name === 'Moon') turn(); else withPro('See inside every planet', turn);
      },
    }, inside ? 'Close it up' : 'Look inside') : null;
    title.textContent = place.name;
    title.dataset.long = String(place.name.length > 18 ? 2 : place.name.length > 11 ? 1 : 0);
    line.textContent = place.line;
    all.hidden = place.group === 'planets';
    hero.classList.toggle('has-more', !all.hidden);
    // The names of the layers need the room.
    hero.classList.toggle('is-inside', inside);
    all.replaceChildren(icon('search'), place.group === 'stars' ? 'All 88' : 'See more');
    all.setAttribute('aria-label', place.group === 'stars' ? 'All 88 constellations' : 'More of the deep sky');
    const best = place.facts.find(([label]) => label === 'Best in India')?.[1];
    body.replaceChildren(...[
      h('button', { type: 'button', class: 'button button-primary', onclick: findIt }, 'Find it in the sky'),
      h('p', { class: 'explore-when' }, whenToSee(findByName(place.sky)!, new Date(), getState().place, best?.includes(' to ') ? best : undefined)),
      look,
      h('dl', { class: 'trio' }, place.facts.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value)))),
      h('details', { class: 'explore-more', open: inside }, h('summary', {}, `More about ${place.name.startsWith('The ') ? place.name.replace('The', 'the') : ['Moon', 'Sun'].includes(place.name) ? `the ${place.name}` : place.name}`), h('p', {}, place.about), h('p', { class: 'quiet' }, inside ? place.globe!.caution
        : place.group === 'stars' ? 'ly means light years. Depth is squeezed to fit, and the farthest distances are uncertain.'
          : place.group === 'deep' ? place.note ?? 'Drawn with particles from its known shape. It isn’t a photo.'
            : ['Moon', 'Sun', 'Saturn'].includes(place.name) ? '' : 'One side is from spacecraft pictures. The far side is filled in to match.')),
      place.group === 'stars' ? indianSky() : null].filter((c): c is HTMLElement => !!c));
  }

  function go(next: Place) {
    place = next;
    inside = false;
    if (onMissions) {
      onMissions = false;
      missions.leave();
      hero.hidden = body.hidden = false;
      cosmos?.start();
    }
    cosmos?.show(place);
    paint();
    el.scrollTop = 0;
  }

  function show(next: Place) {
    if (next.pro) withPro(REASON[next.group], () => go(next));
    else go(next);
  }

  paint();
  function engine() {
    if (!cosmos) { cosmos = new Cosmos(); stage.append(cosmos.el); }
    return cosmos;
  }
  let here = false;
  return {
    el,
    showMissions,
    /** Builds the view ahead of time, so the first visit is as quick as the next. */
    prepare() { if (!cosmos) engine().show(place); },
    /** Holds the picture while the page slides in. */
    still(on: boolean) {
      if (on) cosmos?.stop(); else if (here && !onMissions) cosmos?.start();
    },
    enter(name?: string) {
      here = true;
      const cosmos = engine();
      // The names in the sky are all different. Andromeda here is the galaxy, and there the constellation.
      const wanted = PLACES.find((p) => p.sky === name) ?? more.find((p) => p.sky === name);
      if (wanted) show(wanted);
      else if (name) {
        cosmos.show(place);
        void loadMore().then((every) => { const found = every.find((p) => p.sky === (name === 'Serpens Cauda' ? 'Serpens Caput' : name)); if (found) show(found); });
      } else if (onMissions) { missions.enter(); return; }
      else cosmos.show(place);
      cosmos.start();
      paintTabs();
    },
    leave() { here = false; cosmos?.stop(); },
  };
}
/** Every planet, constellation and deep-sky object has a view. Stars and satellites don’t. */
export const canExplore = ({ name, kind }: SkyObject) => kind === 'constellation' || kind === 'deep-sky' || PLACES.some((p) => p.sky === name);

import { bestViewing } from '../astro/night';
import { Cosmos } from '../explore/cosmos';
import { PLACES, type Place } from '../explore/places';
import { h, icon, iconButton } from '../lib/dom';
import { openInSky } from '../lib/open-sky';
import { withPro } from '../pro/access';
import { getState } from '../lib/store';
import { findByName } from '../sky/catalogue';
import { directionOf } from '../sky/object';
import { quotesFooter } from '../ui/quotes';
import { rail } from '../ui/rail';
import { missionsPage } from './missions';
import { allStories, openNakshatras, openStory } from './pro-tools';

const GROUPS: [Place['group'], string][] = [['planets', 'Planets'], ['deep', 'Deep sky'], ['stars', 'Constellations']];
/** One full taste of each kind is free. */
const FREE = new Set(['Moon', 'Orion', 'Pleiades']);

export function exploreScreen() {
  const stage = h('div', { class: 'explore-stage' });
  const body = h('div', { class: 'explore-body', 'aria-live': 'polite' });
  const groups = h('div', { class: 'text-tabs', role: 'group', 'aria-label': 'What to explore' });
  const step = (by: number) => {
    const list = PLACES.filter((p) => p.group === place.group);
    show(list[(list.indexOf(place) + by + list.length) % list.length]);
  };
  const missions = missionsPage();
  const hero = h('div', { class: 'explore-hero' }, stage,
    iconButton('back', 'Previous', () => step(-1), 'explore-step is-back'), iconButton('next', 'Next', () => step(1), 'explore-step is-next'));
  const el = h('main', { class: 'screen explore', 'aria-label': 'Explore' }, groups,
    hero, body, missions.el, quotesFooter());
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
    h('button', { type: 'button', class: 'to-sky', onclick: () => openInSky({}) }, icon('sky'), 'Astro Walk'),
    ...GROUPS.map(([key, label]) => h('button', { type: 'button', 'data-key': key, onclick: () => show(PLACES.find((p) => p.group === key)!) }, label)),
    h('button', { type: 'button', 'data-key': 'missions', onclick: () => showMissions() }, 'Missions'),
  ];
  groups.append(...tabs);

  function paintTabs() {
    tabs.slice(1).forEach((b) => {
      const on = b.dataset.key === (onMissions ? 'missions' : place.group);
      b.setAttribute('aria-pressed', String(on));
      // Keep the chosen one, and a hint of its neighbours, in view.
      if (on && groups.clientWidth) groups.scrollTo({ left: b.offsetLeft - (groups.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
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
        if (FREE.has(place.name)) turn(); else withPro('See inside every planet', turn);
      },
    }, inside ? 'Close it up' : 'Look inside') : null;
    body.replaceChildren(...[
      h('h1', { class: 'display' }, place.name),
      h('p', { class: 'explore-line' }, place.line),
      h('button', { type: 'button', class: 'button button-primary', onclick: findIt }, 'Find it in the sky'),
      look,
      h('dl', { class: 'trio' }, place.facts.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value)))),
      h('details', { class: 'explore-more', open: inside }, h('summary', {}, `More about ${place.name.startsWith('The ') ? place.name.replace('The', 'the') : ['Moon', 'Sun'].includes(place.name) ? `the ${place.name}` : place.name}`), h('p', {}, place.about), h('p', { class: 'quiet' }, inside ? place.globe!.caution
        : place.group === 'stars' ? 'ly means light years. Depth is squeezed to fit, and the farthest distances are uncertain.'
          : place.group === 'deep' ? 'Drawn with particles from its known shape. It isn’t a photo.'
            : ['Moon', 'Sun', 'Saturn'].includes(place.name) ? '' : 'One side is from spacecraft pictures. The far side is filled in to match.')),
      place.group === 'stars' ? indianSky() : null].filter((c): c is HTMLElement => !!c));
  }

  function show(next: Place) {
    const go = () => {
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
    };
    if (next.group === 'stars' && !FREE.has(next.name)) withPro('Fly through every constellation', go);
    else go();
  }

  paint();
  return {
    el,
    enter(name?: string) {
      if (!cosmos) { cosmos = new Cosmos(); stage.append(cosmos.el); }
      const wanted = PLACES.find((p) => p.sky === name || p.name === name);
      if (wanted) show(wanted);
      else if (onMissions) { missions.enter(); return; }
      else cosmos.show(place);
      cosmos.start();
      paintTabs();
    },
    leave() { cosmos?.stop(); },
  };
}
export const canExplore = (name: string) => PLACES.some((p) => p.sky === name);

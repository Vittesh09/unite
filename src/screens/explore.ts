import { BlackHole } from '../explore/black-hole';
import { Cosmos } from '../explore/cosmos';
import { ExoticView } from '../explore/exotic-view';
import { factsOf } from '../explore/facts';
import { PLACES, type Place } from '../explore/places';
import { BEST, bestHere, whenToSee } from '../explore/when';
import { h, icon, iconButton, type IconName } from '../lib/dom';
import { hasPro, withPro } from '../pro/access';
import { getState } from '../lib/store';
import { HAS_SOUND, soundWave } from '../ui/sound-wave';
import { findByName, type SkyObject } from '../sky/catalogue';
import { quotesFooter } from '../ui/quotes';
import { proMark } from '../ui/pro-mark';
import { openFinder, openWorlds } from './explore-finder';
import { indianSky } from './indian-sky';

/** Constellations and the deep sky share one, taking turns, with a list to look through. */
const TABS: [string, IconName, Place['group'][]][] = [['Solar system', 'planet', ['planets']], ['Stars & galaxies', 'galaxy', ['stars', 'deep']], ['Exotic', 'hole', ['exotic']]];
/** Those free to see come first: Orion, then the Pleiades, and so on. */
function inTurn(places: Place[], groups: Place['group'][]) {
  const [first, second = []] = groups.map((group) => places.filter((p) => p.group === group && !p.pro));
  const free = Array.from({ length: Math.max(first.length, second.length) }, (_, i) => [first[i], second[i]]).flat().filter(Boolean);
  return [...free, ...places.filter((p) => groups.includes(p.group) && p.pro)];
}
const FEATURE = { planets: 'inside', deep: 'deep', stars: 'stars', exotic: 'deep' } as const;
/** When the dust has gathered, and the live view takes its place. */
const GATHERED_MS = 1250;

/** The long lists are only fetched when someone goes looking for more. */
let more: Place[] = [];
async function loadMore() {
  if (!more.length) more = (await import('../explore/more')).MORE;
  return [...PLACES, ...more];
}

/** Nobody can see some of these, so this is about what lies around them. */
const about = (what: string, when: string) => `${what} ${when.startsWith('Never') ? '' : 'is '}${when[0].toLowerCase()}${when.slice(1)}`;

const tabOf = (place: Place) => TABS.find(([, , groups]) => groups.includes(place.group))!;

export function exploreScreen() {
  const stage = h('div', { class: 'explore-stage' });
  const body = h('div', { class: 'explore-body' });
  const groups = h('div', { class: 'text-tabs', role: 'group', 'aria-label': 'What to explore' });
  // With Pro the arrows go through everything. Without it they keep to what is open.
  const step = async (by: number) => {
    const list = inTurn(hasPro() && place.group !== 'planets' ? await loadMore() : PLACES, tabOf(place)[2]);
    show(list[(list.indexOf(place) + by + list.length) % list.length]);
  };
  const title = h('h1', { class: 'display' });
  const action = h('div', { class: 'explore-action' });
  const all = h('button', { type: 'button', class: 'explore-all underlined', onclick: () => void findMore() });
  const steps = [iconButton('back', 'Previous', () => void step(-1), 'explore-step is-back'), iconButton('next', 'Next', () => void step(1), 'explore-step is-next')];
  const mark = h('p', { class: 'live-mark' }, 'Illustration');
  const hero = h('div', { class: 'explore-hero' }, stage, all, steps, mark);
  const head = h('div', { class: 'explore-title', 'aria-live': 'polite' }, title, action);
  // The view keeps its height, so nothing below it moves from one thing to the next.
  const el = h('main', { class: 'screen explore', 'aria-label': 'Explore' },
    hero, groups, head, body, quotesFooter());
  let cosmos: Cosmos | null = null;
  let place = PLACES[0];
  let inside = false;
  let live: BlackHole | ExoticView | null = null;
  let wave: ReturnType<typeof soundWave> | null = null;
  let coming = 0;
  let still: HTMLElement | null = null;

  const tabs = TABS.map(([label, sign, groups]) => h('button', { type: 'button', onclick: () => { if (!groups.includes(place.group)) show(inTurn(PLACES, groups)[0]); } }, icon(sign), label));
  groups.append(...tabs);

  function paintTabs() {
    tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(TABS[i] === tabOf(place))));
    // On a narrow screen the last one would be cut off.
    const chosen = tabs[TABS.indexOf(tabOf(place))];
    groups.scrollLeft = chosen.offsetLeft + chosen.offsetWidth + 20 - groups.clientWidth;
  }

  async function findMore() {
    if (all.hidden) return;
    const [label, , groups] = tabOf(place);
    // Few enough to see all at once, in the order the arrows go.
    if (place.group === 'planets') { openWorlds(label, inTurn(PLACES, groups), place, show); return; }
    openFinder(label, inTurn(await loadMore(), groups), (picked, close) => {
      if (picked.pro) withPro(FEATURE[picked.group], () => { close(); go(picked); });
      else { close(); go(picked); }
    });
  }

  /** The exotic ones have a view of their own, there only while it is looked at. */
  function openLive() {
    window.clearTimeout(coming);
    const { live: kind, name } = place;
    if (!kind || live || !here) return;
    coming = window.setTimeout(() => {
      const ready = () => { live?.el.classList.add('is-here'); window.setTimeout(() => { if (live && here) cosmos?.stop(); }, 1000); };
      live = kind === 'hole' ? new BlackHole(ready, () => wave?.loud() ?? 0) : new ExoticView(name, kind, ready);
      if (!live.works) {
        // A still picture of it, on a phone that can't draw it.
        live = null;
        still = h('img', { class: 'live-still', src: `images/live/${kind}.webp`, alt: `Illustration of ${name}` });
        stage.append(still);
        return;
      }
      stage.append(live.el);
      live.start();
    }, GATHERED_MS);
  }
  function closeLive() {
    window.clearTimeout(coming);
    wave?.stop();
    still?.remove();
    if (!live) return;
    live.release();
    live.el.remove();
    live = null;
    if (here) cosmos?.start();
  }
  function paint() {
    paintTabs();
    const look = place.globe ? h('button', {
      type: 'button', class: 'link', 'aria-pressed': String(inside),
      onclick: () => {
        const turn = () => { inside = !inside; cosmos?.lookInside(inside); paint(); };
        if (place.name === 'Moon') turn(); else withPro('inside', turn);
      },
    }, inside ? 'Close it up' : 'Look inside', place.name === 'Moon' ? null : proMark()) : null;
    title.textContent = place.name;
    title.dataset.long = String(place.name.length > 18 ? 2 : place.name.length > 11 ? 1 : 0);
    action.replaceChildren(...(look ? [look] : []));
    all.hidden = place.group === 'exotic';
    const few = place.group === 'planets';
    mark.hidden = !place.live;
    if (HAS_SOUND && place.live === 'hole') wave ??= soundWave();
    hero.classList.toggle('has-more', !all.hidden);
    all.replaceChildren(...(few ? [] : [icon('search')]), 'See more');
    all.setAttribute('aria-label', few ? 'See more: the Sun, the Moon and the planets' : 'See more: all constellations, clusters, nebulas and galaxies');
    const now = new Date();
    const months = place.facts.find(([label]) => label === BEST)?.[1];
    const best = months && bestHere(months, findByName(place.sky)!.dec, getState().place.lat);
    const when = whenToSee(findByName(place.sky)!, now, getState().place, best?.includes(' to ') ? best : undefined);
    body.replaceChildren(...[
      place.kind ? h('p', { class: 'explore-kind' }, place.kind) : null,
      h('p', { class: 'explore-when' }, place.around ? about(place.around, when) : when),
      place.live === 'hole' ? wave?.el ?? null : null,
      h('dl', { class: 'explore-facts' }, factsOf(place, now).map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, label === BEST ? best! : value)))),
      h('div', { class: 'explore-about' }, h('h2', {}, 'About'), h('p', { class: 'explore-line' }, place.line), h('p', {}, place.about)),
      place.photo ? h('figure', { class: 'explore-photo' }, h('img', { src: `images/exotic/${place.photo.file}.webp`, alt: place.photo.what, loading: 'lazy', width: place.photo.size[0], height: place.photo.size[1] }), h('figcaption', {}, h('p', {}, place.photo.what), h('p', {}, place.photo.from))) : null,
      place.group === 'stars' ? indianSky() : null].filter((c): c is HTMLElement => !!c));
  }

  function go(next: Place) {
    if (next !== place) closeLive();
    place = next;
    inside = false;
    cosmos?.show(place);
    openLive();
    paint();
    el.scrollTop = 0;
  }

  function show(next: Place) {
    if (next.pro) withPro(FEATURE[next.group], () => go(next));
    else go(next);
  }

  paint();
  window.addEventListener('clock', paint);
  function engine() {
    if (!cosmos) { cosmos = new Cosmos(); stage.append(cosmos.el); }
    return cosmos;
  }
  let here = false;
  return {
    el,
    /** Builds the view ahead of time, so the first visit is as quick as the next. */
    prepare() { if (!cosmos) engine().show(place); },
    /** Holds the picture while the page slides in. */
    still(on: boolean) {
      if (on) { cosmos?.stop(); live?.stop(); } else if (here) { if (live) live.start(); else cosmos?.start(); }
    },
    /** `then` also opens the planet up, or the list of everything beside it. */
    enter(name?: string, then?: 'inside' | 'list') {
      here = true;
      const cosmos = engine();
      // The names in the sky are all different. Andromeda here is the galaxy, and there the constellation.
      const wanted = PLACES.find((p) => p.sky === name) ?? more.find((p) => p.sky === name);
      if (wanted) {
        show(wanted);
        if (then === 'list') void findMore();
        if (then === 'inside' && wanted === place && place.globe && hasPro()) { inside = true; cosmos.lookInside(true); paint(); }
      } else if (name) {
        cosmos.show(place);
        void loadMore().then((every) => { const found = every.find((p) => p.sky === (name === 'Serpens Cauda' ? 'Serpens Caput' : name)); if (found) show(found); });
      } else cosmos.show(place);
      if (!live) cosmos.start();
      openLive();
      paintTabs();
    },
    leave() { here = false; closeLive(); cosmos?.stop(); },
  };
}
/** Every planet, constellation and deep-sky object has a view. Stars and satellites don’t. */
export const canExplore = ({ name, kind }: SkyObject) => kind === 'constellation' || kind === 'deep-sky' || PLACES.some((p) => p.sky === name);

/** The News tab: the latest stories, what launches next, and what people have sent up. */
import india from '../data/missions.json';
import nasa from '../data/nasa.json';
import { h, icon, type IconName } from '../lib/dom';
import { allNews, comingLaunches, launchDate, type Article } from '../space/news';
import { alertSwitch } from '../ui/bells';
import { rail, railItem } from '../ui/rail';
import { tile } from '../ui/tile';
import { openCompanies, openSpacex } from './companies';
import { openIsro, openMission } from './isro';
import { openNasa, openNasaMission } from './nasa';
import { openNews } from './news-reader';

/** The world a mission is about, or a small sign for those that stay near Earth. */
const world = (name?: string, crewed = false) => (name ? h('img', { src: `images/${name.toLowerCase()}.webp`, alt: '' })
  : h('span', { class: 'rail-glyph' }, icon(crewed ? 'rocket' : 'satellites')));

const AGENCY = { ISRO: openIsro, NASA: openNasa };

/** A story, opening the reader on it. Until there is one it is simply the way in. */
const storyTile = (a?: Article) => (a ? tile(null, a.title, a.site, () => openNews('all', a.url), a.image) : tile(null, 'The latest from space', null, () => openNews()));

export function newsScreen() {
  const portal = (name: string, art: HTMLElement, open: () => void) => h('button', { type: 'button', class: 'portal', onclick: open }, art, h('strong', {}, name));
  const photo = (src: string) => h('img', { src: `images/${src}.webp`, alt: '' });
  // Companies keep their pictures and logos to themselves, so these are drawn.
  const drawn = (name: IconName) => h('span', { class: 'portal-drawn' }, icon(name));
  const lead = h('div', { class: 'lead' }, storyTile());
  const more = rail('More news', [], 'tiles');
  const launches = rail('Coming launches', []);
  const reminder = h('div');
  const el = h('main', { class: 'screen news-page', 'aria-label': 'News' },
    h('section', {}, h('div', { class: 'section-head' }, h('h1', {}, 'News'), h('button', { type: 'button', class: 'link', onclick: () => openNews() }, 'See all')), lead, more),
    h('section', {}, h('h2', {}, 'Launching next'), launches, reminder),
    h('section', {}, h('h2', {}, 'Missions'), rail('Missions', [
      ...india.missions.map((m) => railItem(world(m.target, m.name === 'Gaganyaan'), m.name, m.state, () => openMission(m), 'is-wide')),
      ...nasa.map((m) => railItem(world(m.look), m.name.replace(' Space Telescope', ''), m.state, () => openNasaMission(m), 'is-wide'))])),
    h('section', {}, h('h2', {}, 'Agencies and companies'), rail('Agencies and companies', [
      portal('ISRO', photo('vikram'), openIsro), portal('NASA', photo('perseverance'), openNasa),
      portal('SpaceX', drawn('rocket'), openSpacex), portal('India’s space companies', drawn('satellites'), openCompanies)], 'portals')));
  let filled = 0;

  async function fill() {
    if (Date.now() - filled < 10 * 60_000) return;
    filled = Date.now();
    const [stories, coming] = await Promise.all([allNews(), comingLaunches()]);
    if (!stories || !coming.length) filled = 0;
    if (stories?.data.length) {
      lead.replaceChildren(storyTile(stories.data[0]));
      more.replaceChildren(...stories.data.slice(1, 7).map(storyTile));
    }
    launches.replaceChildren(...coming.map((l) => h('button', { type: 'button', class: 'spot', onclick: AGENCY[l.whose] },
      h('span', {}, l.whose), h('strong', {}, l.name), h('span', {}, launchDate(l)))));
  }

  return {
    el,
    enter() {
      reminder.replaceChildren(alertSwitch('launches', 'Remind me before ISRO launches', '30 minutes before a confirmed one'));
      void fill();
    },
  };
}

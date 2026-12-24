/** What people have sent up. The page lives in Explore, and Tonight has a row that leads to it. */
import india from '../data/missions.json';
import nasa from '../data/nasa.json';
import { h, icon, type IconName } from '../lib/dom';
import { allNews, comingLaunches, launchDate, type Article } from '../space/news';
import { alertSwitch } from '../ui/bells';
import { rail, railItem, sectionHead } from '../ui/rail';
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
const storyTile = (a?: Article) => (a ? tile('News', a.title, a.site, () => openNews('all', a.url), a.image) : tile('News', 'The latest from space', null, () => openNews()));

/** Tonight's row: the news, the next launch, and the two agencies. It works offline, with less in it. */
export function missionsRow(seeAll: () => void) {
  const agencies = [
    tile('India', 'ISRO', null, openIsro, 'images/vikram.webp'),
    tile('United States', 'NASA', null, openNasa, 'images/perseverance.webp')];
  const row = rail('Missions', [storyTile(), ...agencies], 'tiles');
  let filled = 0;
  async function fill() {
    if (Date.now() - filled < 10 * 60_000) return;
    filled = Date.now();
    const [news, launches] = await Promise.all([allNews(), comingLaunches()]);
    const next = launches[0];
    if (!news && !next) filled = 0;
    row.replaceChildren(storyTile(news?.data[0]), ...(next ? [tile(`Next ${next.whose} launch`, next.name, launchDate(next), AGENCY[next.whose])] : []), ...agencies);
  }
  // It asks for news and launches only once someone scrolls to it.
  new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) void fill(); }).observe(row);
  return h('section', {}, sectionHead('Missions', 'See all', seeAll), row);
}

export function missionsPage() {
  const portal = (name: string, art: HTMLElement, open: () => void) => h('button', { type: 'button', class: 'portal', onclick: open }, art, h('strong', {}, name));
  const photo = (src: string) => h('img', { src: `images/${src}.webp`, alt: '' });
  // Companies keep their pictures and logos to themselves, so these are drawn.
  const drawn = (name: IconName) => h('span', { class: 'portal-drawn' }, icon(name));
  const launches = h('section', { hidden: true });
  const news = rail('Latest news', [storyTile()], 'tiles is-large');
  const reminders = h('div');
  const el = h('div', { class: 'missions', hidden: true },
    h('h1', { class: 'sr-only' }, 'Missions'),
    h('section', {}, sectionHead('News', 'See all', () => openNews()), news),
    h('section', {}, h('h2', {}, 'Agencies and companies'), rail('Agencies and companies', [
      portal('ISRO', photo('vikram'), openIsro), portal('NASA', photo('perseverance'), openNasa),
      portal('SpaceX', drawn('rocket'), openSpacex), portal('India’s space companies', drawn('satellites'), openCompanies)], 'portals')),
    launches,
    h('section', {}, h('h2', {}, 'Missions'), rail('Missions', [
      ...india.missions.map((m) => railItem(world(m.target, m.name === 'Gaganyaan'), m.name, m.state, () => openMission(m), 'is-wide')),
      ...nasa.map((m) => railItem(world(m.look), m.name.replace(' Space Telescope', ''), m.state, () => openNasaMission(m), 'is-wide'))])),
    h('section', {}, h('h2', {}, 'Reminders'), reminders));
  let filled = 0;

  async function fill() {
    if (Date.now() - filled < 10 * 60_000) return;
    filled = Date.now();
    const [stories, coming] = await Promise.all([allNews(), comingLaunches()]);
    if (!stories || !coming.length) filled = 0;
    if (stories?.data.length) news.replaceChildren(...stories.data.slice(0, 6).map(storyTile));
    launches.hidden = !coming.length;
    launches.replaceChildren(h('h2', {}, 'Launching next'), rail('Coming launches', coming.map((l) => h('button', { type: 'button', class: 'spot', onclick: AGENCY[l.whose] },
      h('span', {}, l.whose), h('strong', {}, l.name), h('span', {}, launchDate(l))))));
  }

  return {
    el,
    enter() {
      el.hidden = false;
      reminders.replaceChildren(alertSwitch('launches', 'ISRO launches', '30 minutes before a confirmed one'));
      void fill();
    },
    leave() { el.hidden = true; },
  };
}

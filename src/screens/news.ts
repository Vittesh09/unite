/** The News tab: the latest stories, what launches next, and what people have sent up. */
import india from '../data/missions.json';
import nasa from '../data/nasa.json';
import { h, icon } from '../lib/dom';
import { allNews, comingLaunches, launchDate, type Article, type Coming, type Whose } from '../space/news';
import { pictureFor } from '../space/news-pictures';
import { onAdsChange } from '../pro/ads';
import { anyLaunchAlerts, planAlerts } from '../pro/alerts';
import { rowAd } from '../ui/ad';
import { launchReminders } from '../ui/bells';
import { fact } from '../ui/list';
import { rail, railItem, sectionHead } from '../ui/rail';
import { tile } from '../ui/tile';
import { openTray } from '../ui/tray';
import { launchStatus } from './agency';
import { openCompanies, openSpacex } from './companies';
import { openIsro, openMission } from './isro';
import { openNasa, openNasaMission } from './nasa';
import { openNews } from './news-reader';

/** The world a mission is about, or a small sign for those that stay near Earth. */
const world = (name?: string, crewed = false) => (name ? h('img', { src: `images/${name.toLowerCase()}.webp`, alt: '' })
  : h('span', { class: 'rail-glyph' }, icon(crewed ? 'rocket' : 'satellites')));

const AGENCY: Partial<Record<Whose, () => void>> = { ISRO: openIsro, NASA: openNasa, SpaceX: openSpacex };

/** A launch in full: the row cuts long names short. */
function openLaunch(l: Coming) {
  const more = AGENCY[l.whose];
  const close = openTray(l.name,
    h('dl', { class: 'facts' }, fact('Rocket', l.rocket), fact('Status', launchStatus(l)), fact('From', l.whose), fact('Date', launchDate(l))),
    more ? h('div', { class: 'button-row' }, h('button', { type: 'button', class: 'button', onclick: () => { close(); more(); } }, `More from ${l.whose}`)) : null);
}

/** A story, opening the reader on it. Until there is one it is simply the way in. */
const storyTile = (a?: Article) => (a ? tile(null, a.title, a.site, () => openNews('all', a.url), a.image ?? pictureFor(a), pictureFor(a)) : tile(null, 'The latest from space', null, () => openNews(), 'images/news/stars.webp'));

/** Each part asks again after a while, and sooner when it didn't load. The launch service allows few questions, so it waits longer. */
const keepFresh = (wait: number, retry: number, load: () => Promise<boolean>) => {
  let next = 0;
  return async (now = false) => {
    if (!now && Date.now() < next) return;
    next = Date.now() + wait;
    if (!await load()) next = Date.now() + retry;
  };
};

/** Runs `fill` now and then while the page can be seen, and at once when the internet comes back. */
function whileSeen(fill: (now?: boolean) => void) {
  document.addEventListener('visibilitychange', () => fill());
  window.addEventListener('online', () => fill(true));
  window.setInterval(() => fill(), 60_000);
}

/** A few of the latest stories, for Home. With no internet and nothing kept from before, it isn't there at all. */
export function newsRow(page: () => HTMLElement, seeAll: () => void) {
  const el = h('section', { hidden: true });
  const row = rail('Latest news', [], 'tiles');
  el.append(sectionHead('News', 'See all', seeAll), row);
  let shown = '';
  const load = keepFresh(10 * 60_000, 60_000, async () => {
    const stories = await allNews();
    if (!stories?.data.length) return false;
    const top = stories.data.slice(0, 5);
    const key = top.map((a) => a.url).join();
    if (key !== shown) {
      shown = key;
      row.replaceChildren(...top.map(storyTile));
      el.hidden = false;
    }
    return stories.fresh;
  });
  const fill = (now = false) => { if (!document.hidden && !page().hidden) void load(now); };
  whileSeen(fill);
  return { el, fill };
}

export function newsScreen() {
  const portal = (name: string, art: HTMLElement, open: () => void) => h('button', { type: 'button', class: 'portal', onclick: open }, art, h('strong', {}, name));
  const photo = (src: string) => h('img', { src: `images/${src}.webp`, alt: '' });
  const lead = h('div', { class: 'lead' }, storyTile());
  const more = rail('More news', [], 'tiles');
  const launches = rail('Coming launches', [], 'launches');
  const reminder = h('div');
  const ad = rowAd();
  const el = h('main', { class: 'screen news-page', 'aria-label': 'News' },
    h('section', {}, h('div', { class: 'section-head' }, h('h1', {}, 'News'), h('button', { type: 'button', class: 'link', onclick: () => openNews() }, 'See all')), lead, more),
    h('section', {}, h('h2', {}, 'Launching next'), launches, reminder),
    ad.el,
    h('section', {}, h('h2', {}, 'Missions'), rail('Missions', [
      ...india.missions.map((m) => railItem(world(m.target, m.name === 'Gaganyaan'), m.name, m.state, () => openMission(m), 'is-wide')),
      ...nasa.map((m) => railItem(world(m.look), m.name.replace(' Space Telescope', ''), m.state, () => openNasaMission(m), 'is-wide'))])),
    h('section', {}, h('h2', {}, 'Agencies and companies'), rail('Agencies and companies', [
      portal('ISRO', photo('vikram'), openIsro), portal('NASA', photo('perseverance'), openNasa),
      portal('Private space companies', photo('falcon-9'), openCompanies)], 'portals')));
  let here = false;
  let shown = '';
  const fillStories = keepFresh(10 * 60_000, 60_000, async () => {
    const stories = await allNews();
    if (!stories?.data.length) return false;
    const top = stories.data.slice(0, 11);
    const key = top.map((a) => a.url).join();
    // Nothing moves on the page unless there is something new.
    if (key !== shown) {
      shown = key;
      lead.replaceChildren(storyTile(top[0]));
      more.replaceChildren(...top.slice(1).map(storyTile));
    }
    return stories.fresh;
  });
  const fillLaunches = keepFresh(30 * 60_000, 15 * 60_000, async () => {
    const coming = await comingLaunches();
    // These may be newer times than the reminders were planned with.
    if (anyLaunchAlerts()) void planAlerts();
    if (coming.length) launches.replaceChildren(...coming.map((l) => h('button', { type: 'button', class: 'spot', 'aria-haspopup': 'dialog', onclick: () => openLaunch(l) },
      h('span', {}, l.whose), h('strong', {}, l.name), launchStatus(l), h('span', { class: 'is-second' }, launchDate(l)))));
    return coming.length > 0;
  });
  /** Whenever the page is in view: on arriving, on coming back to Unite, and while it stays open. */
  const fill = (now = false) => { if (here && !document.hidden) { void fillStories(now); void fillLaunches(); } };
  whileSeen(fill);
  onAdsChange(() => { if (here) ad.show(); else ad.end(); });

  return {
    el,
    enter() {
      here = true;
      reminder.replaceChildren(launchReminders());
      ad.show();
      fill();
    },
    leave() { here = false; ad.end(); },
  };
}

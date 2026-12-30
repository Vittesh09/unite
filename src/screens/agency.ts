/** Launches and headlines, laid out the same way for every space agency. */
import { h, type Child } from '../lib/dom';
import { leaves, outLink } from '../lib/browser';
import { formatDay, formatTime } from '../lib/format';
import type { Live } from '../lib/live';
import { launchDate, launchResult, type Article, type Launch } from '../space/news';
import { pictureFor } from '../space/news-pictures';
import { second, whileShown } from '../ui/list';
import { openPanel } from '../ui/panel';
import { openNews, type Filter } from './news-reader';

type Load<T> = () => Promise<Live<T[]> | null>;

/** Only worth saying when what is shown is old. */
const updated = (live: Live<unknown>) => (live.fresh ? '' : h('p', { class: 'quiet' }, `Last updated ${formatDay(live.at)} at ${formatTime(live.at)}`));

const unavailable = (what: string, retry: () => void) => h('div', { class: 'empty' },
  h('p', {}, `Couldn’t load ${what}. Check your connection, then try again.`), h('button', { type: 'button', class: 'button', onclick: retry }, 'Try again'));

/** “Go” is the launch service’s own word for a date that the launcher has confirmed. */
export const launchStatus = (l: Launch) => h('span', { class: `status ${l.status === 'Go' ? 'is-sure' : ''}` }, l.status === 'Go' ? 'Confirmed' : 'Not confirmed');
const launchItem = (launch: Launch, status: Child) => h('li', {}, h('div', { class: 'event launch' },
  h('span', { class: 'event-text' }, h('strong', {}, launch.name), h('span', {}, launch.rocket), status, second(launchDate(launch)))));
const launchLine = (l: Launch) => launchItem(l, launchStatus(l));

/** Only a launch with a confirmed time gets a clock. */
const isTimed = (l: Launch) => l.status === 'Go' && /second|minute|hour/i.test(l.precision);

function countdown(launch: Launch) {
  const parts = (['days', 'hours', 'minutes', 'seconds'] as const).map((unit) => ({ unit, value: h('strong') }));
  const el = h('div', { class: 'countdown', role: 'timer', 'aria-label': `Time to ${launch.name}` }, parts.map(({ unit, value }) => h('div', {}, value, h('span', {}, unit))));
  whileShown(el, 1000, () => {
    const left = Math.max(0, Math.floor((Date.parse(launch.net) - Date.now()) / 1000));
    [Math.floor(left / 86_400), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60]
      .forEach((n, i) => { parts[i].value.textContent = String(n).padStart(2, '0'); });
  });
  return el;
}

export function launchSection(title: string, loadComing: Load<Launch>, loadPast: Load<Launch> | null) {
  const body = h('div', { class: 'live' });
  async function fill() {
    body.replaceChildren(h('p', { class: 'quiet' }, 'Loading launches…'));
    const coming = await loadComing();
    if (!coming) { body.replaceChildren(unavailable('launches', () => void fill())); return; }
    const future = coming.data.filter((l) => Date.parse(l.net) > Date.now() - (isTimed(l) ? 0 : 86_400_000));
    const timed = future.find(isTimed);
    body.replaceChildren(
      ...(timed ? [h('div', { class: 'next-launch' }, h('p', { class: 'next-name' }, timed.name), h('div', { class: 'event-text' }, h('span', {}, timed.rocket), launchStatus(timed), second(launchDate(timed))), countdown(timed))] : []),
      future.length ? h('ul', { class: 'event-list' }, future.filter((l) => l !== timed).slice(0, 3).map(launchLine)) : h('p', {}, 'No launches are listed right now.'),
      h('div', { class: 'button-row' },
        future.length > 3 ? h('button', { type: 'button', class: 'button button-line', onclick: () => openPanel('Coming launches', h('ul', { class: 'event-list' }, future.map(launchLine))) }, 'All coming launches') : null,
        loadPast ? h('button', { type: 'button', class: 'button button-line', onclick: () => void openPast(loadPast) }, 'Past launches') : null),
      updated(coming));
  }
  void fill();
  return h('section', {}, h('h2', {}, title), body);
}

async function openPast(load: Load<Launch>) {
  const body = h('div', { class: 'live' }, h('p', { class: 'quiet' }, 'Loading launches…'));
  openPanel('Past launches', body);
  const past = await load();
  body.replaceChildren(...(past
    ? [h('ul', { class: 'event-list' }, past.data.map((l) => launchItem(l, h('span', { class: `status ${l.status === 'Success' ? 'is-sure' : ''}` }, launchResult(l.status))))), updated(past)]
    : [h('p', {}, 'Couldn’t load past launches. Check your connection, then open this page again.')]));
}

const article = (a: Article) => h('li', {}, outLink(a.url, { class: 'event' },
  h('img', { class: 'news-thumb', src: a.image ?? pictureFor(a), alt: '', loading: 'lazy', onerror: (e: Event) => { const img = e.target as HTMLImageElement; if (img.src.endsWith(pictureFor(a))) img.remove(); else img.src = pictureFor(a); } }),
  h('span', { class: 'event-text' }, h('strong', {}, a.title), h('span', {}, `${a.site}, ${formatDay(new Date(a.date))}`)), leaves()));

/** A few headlines, and the way into the reader. `site` is the agency's own. */
export function newsSection(title: string, load: Load<Article>, filter: Filter, site?: string, siteName?: string) {
  const body = h('div', { class: 'live' });
  async function fill() {
    body.replaceChildren(h('p', { class: 'quiet' }, 'Loading news…'));
    const live = await load();
    if (!live) { body.replaceChildren(unavailable('news', () => void fill())); return; }
    body.replaceChildren(
      live.data.length ? h('ul', { class: 'event-list' }, live.data.slice(0, 4).map(article)) : h('p', {}, 'No stories yet.'),
      h('div', { class: 'button-row' },
        h('button', { type: 'button', class: 'button button-line', onclick: () => openNews(filter) }, 'See more'),
        site ? outLink(site, { class: 'button button-line' }, siteName, leaves()) : null),
      ...(live.fresh ? [] : [updated(live)]));
  }
  void fill();
  return h('section', {}, h('h2', {}, title), body);
}

/** A mission's own photo, with who took it. */
export const agencyPhoto = (src: string, alt: string, credit: string) => h('figure', { class: 'agency-photo' }, h('img', { src, alt }), h('figcaption', {}, `Photo: ${credit}`));

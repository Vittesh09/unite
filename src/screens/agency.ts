/** Launches and headlines, laid out the same way for every space agency. */
import { h, icon, type Child } from '../lib/dom';
import { formatDay, formatTime, relativeDay } from '../lib/format';
import type { Live } from '../lib/live';
import { launchDate, launchResult, type Article, type Launch } from '../space/news';
import { whileShown } from '../ui/list';
import { openPanel } from '../ui/panel';

type Load<T> = () => Promise<Live<T[]> | null>;

const updated = (live: Live<unknown>) => h('p', { class: 'quiet' },
  live.fresh ? `Updated ${relativeDay(live.at).toLowerCase()} at ${formatTime(live.at)}` : `You’re offline or the service is busy. Showing what was saved ${formatDay(live.at)} at ${formatTime(live.at)}.`);

const unavailable = (what: string, retry: () => void) => h('div', { class: 'empty' },
  h('p', {}, `Couldn’t load ${what}. Check your connection, then try again.`), h('button', { type: 'button', class: 'button', onclick: retry }, 'Try again'));

const launchItem = (launch: Launch, detail: Child) => h('li', {}, h('div', { class: 'event' },
  h('span', { class: 'event-text' }, h('strong', {}, launch.name), h('span', {}, detail))));
const launchLine = (l: Launch) => launchItem(l, `${l.rocket}. ${launchDate(l)}${l.status === 'Go' ? '' : ', not confirmed'}`);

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
      ...(timed ? [h('div', { class: 'next-launch' }, h('p', { class: 'next-name' }, timed.name), h('p', { class: 'summary' }, `${timed.rocket}. ${launchDate(timed)}`), countdown(timed))] : []),
      future.length ? h('ul', { class: 'event-list' }, future.filter((l) => l !== timed).slice(0, 3).map(launchLine)) : h('p', {}, 'No launches are listed right now.'),
      h('div', { class: 'button-row' },
        future.length > 3 ? h('button', { type: 'button', class: 'button button-line', onclick: () => openPanel('Coming launches', h('ul', { class: 'event-list' }, future.map(launchLine)), h('p', { class: 'quiet' }, 'Launch dates move often. Dates come from Launch Library 2.')) }, 'All coming launches') : null,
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
    ? [h('ul', { class: 'event-list' }, past.data.map((l) => launchItem(l, `${l.rocket}. ${launchDate(l)}. ${launchResult(l.status)}`))), updated(past)]
    : [h('p', {}, 'Couldn’t load past launches. Check your connection, then open this page again.')]));
}

const article = (a: Article) => h('li', {}, h('a', { class: 'event', href: a.url, target: '_blank', rel: 'noopener noreferrer' },
  a.image ? h('img', { class: 'news-thumb', src: a.image, alt: '', loading: 'lazy', onerror: (e: Event) => (e.target as HTMLElement).remove() }) : null,
  h('span', { class: 'event-text' }, h('strong', {}, a.title), h('span', {}, `${a.site}, ${formatDay(new Date(a.date))}`)), a.image ? null : icon('next')));

const leadStory = (a: Article) => h('a', { class: 'lead-story', href: a.url, target: '_blank', rel: 'noopener noreferrer' },
  h('img', { src: a.image!, alt: '', onerror: (e: Event) => (e.target as HTMLElement).remove() }), h('strong', {}, a.title), h('span', { class: 'quiet' }, `${a.site}, ${formatDay(new Date(a.date))}`));

export function newsSection(title: string, load: Load<Article>, site: string, siteName: string) {
  const body = h('div', { class: 'live' });
  async function fill() {
    body.replaceChildren(h('p', { class: 'quiet' }, 'Loading news…'));
    const live = await load();
    if (!live) { body.replaceChildren(unavailable('news', () => void fill())); return; }
    const lead = live.data.find((a) => a.image);
    const rest = live.data.filter((a) => a !== lead);
    body.replaceChildren(
      ...(lead ? [leadStory(lead)] : []), h('ul', { class: 'event-list' }, rest.slice(0, 5).map(article)),
      h('div', { class: 'button-row' },
        h('button', { type: 'button', class: 'button button-line', onclick: () => openPanel(title, h('ul', { class: 'event-list' }, live.data.map(article)), h('p', { class: 'quiet' }, 'Headlines from Spaceflight News API. Stories open on the publisher’s site.')) }, 'More news'),
        h('a', { class: 'button button-line', href: site, target: '_blank', rel: 'noopener noreferrer' }, siteName)),
      updated(live));
  }
  void fill();
  return h('section', {}, h('h2', {}, title), body);
}

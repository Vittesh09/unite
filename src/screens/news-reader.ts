/** The news, one story filling the screen: swipe up for the next. Only the story in view and its neighbours are drawn. */
import { leaves, outLink } from '../lib/browser';
import { h, icon } from '../lib/dom';
import { formatDay } from '../lib/format';
import type { Live } from '../lib/live';
import { allNews, brief, indiaNews, loadNasaNews, spacexNews, type Article } from '../space/news';
import { pictureFor } from '../space/news-pictures';
import { openPanel } from '../ui/panel';

const FILTERS = { all: 'All', india: 'India', nasa: 'NASA', spacex: 'SpaceX' };
export type Filter = keyof typeof FILTERS;
const LOAD: Record<Filter, () => Promise<Live<Article[]> | null>> = { all: allNews, india: indiaNews, nasa: loadNasaNews, spacex: spacexNews };

function card(a: Article, first: boolean) {
  const words = brief(a.summary);
  const own = pictureFor(a);
  const picture = h('img', { src: a.image ?? own, alt: '', onerror: () => {
    if (picture.src.endsWith(own)) { picture.remove(); body.classList.add('is-plain'); } else picture.src = own;
  } });
  const body = h('div', { class: 'story' }, picture,
    h('div', { class: 'story-text' }, h('h2', {}, a.title), words ? h('p', {}, words) : null),
    h('footer', {}, h('p', { class: 'quiet' }, `${a.site}, ${formatDay(new Date(a.date))}`),
      outLink(a.url, { class: 'button button-line', 'aria-label': `Read full story on ${a.site}` }, 'Read full story', leaves())),
    first ? h('span', { class: 'story-more', 'aria-hidden': 'true' }, icon('up')) : null);
  return body;
}

/** The link to the full story never leaves the screen, so with little room the summary gives up its last sentences instead. */
function fit(slot: HTMLElement, a: Article) {
  const text = slot.querySelector<HTMLElement>('.story-text')!;
  const summary = text.querySelector('p');
  while (summary?.isConnected && text.scrollHeight > text.clientHeight + 1) {
    const shorter = brief(a.summary, summary.textContent!.split(' ').length - 1);
    if (shorter) summary.textContent = shorter; else summary.remove();
  }
}

/** Opens on the story at `from`, if it is still in the list. */
export function openNews(filter: Filter = 'all', from?: string) {
  const feed = h('div', { class: 'news-feed', role: 'feed', tabindex: '0', 'aria-label': 'News' });
  const offline = h('div', { class: 'news-offline', hidden: true, role: 'status' });
  let slots: HTMLElement[] = [];
  let stories: Article[] = [];
  let at = -1;
  let asked = 0;

  /** Fills the story in view and one each side. The others keep their place, empty. */
  function draw(again = false) {
    if (!slots.length) return;
    const now = Math.max(0, Math.min(slots.length - 1, Math.round(feed.scrollTop / (feed.clientHeight || 1))));
    if (now === at && !again) return;
    at = now;
    slots.forEach((slot, i) => {
      if (i >= stories.length) return;
      const near = Math.abs(i - at) <= 1;
      if (near && !slot.firstChild) slot.append(card(stories[i], i === 0 && stories.length > 1));
      else if (!near) slot.replaceChildren();
      if (near) fit(slot, stories[i]);
    });
  }
  const go = (to: number) => slots[Math.max(0, Math.min(slots.length - 1, to))]?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

  let waiting = 0;
  feed.addEventListener('scroll', () => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(() => draw()); }, { passive: true });
  // Turning the phone changes the height of a story, so stay on the same one and fit its words again.
  let tall = 0;
  new ResizeObserver(() => {
    if (!feed.clientHeight || feed.clientHeight === tall) return;
    tall = feed.clientHeight;
    if (at < 0) return;
    feed.scrollTop = at * tall;
    slots.forEach((slot, i) => { if (i < stories.length) slot.replaceChildren(); });
    draw(true);
  }).observe(feed);
  feed.addEventListener('keydown', (event) => {
    const step = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    go(at + step);
  });

  async function show(next: Filter) {
    const mine = ++asked;
    filter = next;
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === filter)));
    offline.hidden = true;
    slots = [];
    feed.replaceChildren(h('p', { class: 'news-wait quiet', role: 'status' }, 'Loading news…'));
    const live = await LOAD[filter]();
    if (mine !== asked) return;
    const again = () => h('button', { type: 'button', class: 'button button-line', onclick: () => void show(filter) }, 'Try again');
    if (!live) { feed.replaceChildren(h('div', { class: 'news-wait' }, h('h2', {}, 'No connection'), again())); return; }
    offline.replaceChildren(h('span', {}, 'Saved stories'), again());
    offline.hidden = live.fresh;
    stories = live.data;
    at = -1;
    slots = stories.map((a, i) => h('article', { class: 'news-slot', 'aria-label': a.title, 'aria-posinset': i + 1, 'aria-setsize': stories.length }));
    slots.push(h('div', { class: 'news-slot news-end' }, h('h2', {}, stories.length ? 'You’re all caught up' : 'No stories yet'),
      stories.length ? h('button', { type: 'button', class: 'button button-line', onclick: () => { go(0); feed.focus({ preventScroll: true }); } }, 'Back to the top') : again()));
    feed.replaceChildren(...slots);
    feed.scrollTop = Math.max(0, stories.findIndex((a) => a.url === from)) * feed.clientHeight;
    from = undefined;
    draw();
  }

  const tabs = h('div', { class: 'news-tabs', role: 'group', 'aria-label': 'Which news' },
    Object.entries(FILTERS).map(([key, label]) => h('button', { type: 'button', 'data-key': key, onclick: () => void show(key as Filter) }, label)));
  openPanel('News', h('div', { class: 'news' }, tabs, offline, feed));
  void show(filter);
}


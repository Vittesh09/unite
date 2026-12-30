/** The news, one story filling the screen: swipe up for the next. Only the story in view and its neighbours are drawn. */
import { leaves, outLink } from '../lib/browser';
import { h, icon } from '../lib/dom';
import { formatDay } from '../lib/format';
import type { Live } from '../lib/live';
import { allNews, brief, indiaNews, loadNasaNews, olderNews, spacexNews, type Article } from '../space/news';
import { pictureFor } from '../space/news-pictures';
import { openPanel } from '../ui/panel';

/** Everything, or only one agency's when opened from its own page. */
const TITLE = { all: 'News', india: 'News from India', nasa: 'NASA news', spacex: 'SpaceX news' };
export type Filter = keyof typeof TITLE;
const LOAD: Record<Filter, () => Promise<Live<Article[]> & { next?: string | null } | null>> = { all: allNews, india: indiaNews, nasa: loadNasaNews, spacex: spacexNews };

function card(a: Article, first: boolean) {
  const words = brief(a.summary);
  const own = pictureFor(a);
  const picture = h('img', { src: a.image ?? own, alt: '', onerror: () => {
    if (picture.src.endsWith(own)) { picture.remove(); body.classList.add('is-plain'); } else picture.src = own;
  } });
  const body = h('div', { class: 'story' }, picture,
    h('div', { class: 'story-text' }, h('h2', {}, a.title), h('p', { class: 'story-source' }, `${a.site}, ${formatDay(new Date(a.date))}`), words ? h('p', { class: 'story-brief' }, words) : null),
    h('footer', {}, outLink(a.url, { class: 'button button-line', 'aria-label': `Read full story on ${a.site}` }, 'Read full story', leaves())),
    first ? h('span', { class: 'story-more', 'aria-hidden': 'true' }, icon('up')) : null);
  return body;
}

/** The link to the full story never leaves the screen, so with little room the summary gives up its last sentences instead. */
function fit(slot: HTMLElement, a: Article) {
  const text = slot.querySelector<HTMLElement>('.story-text')!;
  const summary = text.querySelector('.story-brief');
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
  let older: string | null = null;
  let fetching = false;
  let missed = false;
  const slotFor = (a: Article, i: number) => h('article', { class: 'news-slot', 'aria-label': a.title, 'aria-posinset': i + 1, 'aria-setsize': -1 });
  const end = h('div', { class: 'news-slot news-end' });
  function paintEnd() {
    if (older) {
      end.replaceChildren(...(missed ? [h('h2', {}, 'No connection'), h('button', { type: 'button', class: 'button button-line', onclick: () => { missed = false; paintEnd(); void more(); } }, 'Try again')]
        : [h('p', { class: 'quiet', role: 'status' }, 'Loading news…')]));
    } else {
      end.replaceChildren(h('h2', {}, stories.length ? 'You’re all caught up' : 'No stories yet'),
        h('button', { type: 'button', class: 'button button-line', onclick: () => { if (stories.length) { go(0); feed.focus({ preventScroll: true }); } else void show(); } }, stories.length ? 'Back to the top' : 'Try again'));
    }
  }
  /** Older stories join at the end, well before it comes into view. */
  async function more() {
    if (fetching || missed || !older) return;
    fetching = true;
    try {
      const got = await olderNews(older);
      older = got.next;
      const have = new Set(stories.flatMap((a) => [a.url, a.title]));
      const fresh = got.stories.filter((a) => !have.has(a.url) && !have.has(a.title));
      const added = fresh.map((a, i) => slotFor(a, stories.length + i));
      stories.push(...fresh);
      slots.splice(-1, 0, ...added);
      end.before(...added);
    } catch { missed = true; }
    fetching = false;
    paintEnd();
    draw(true);
  }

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
    if (at >= stories.length - 6) void more();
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

  async function show() {
    offline.hidden = true;
    slots = [];
    feed.replaceChildren(h('p', { class: 'news-wait quiet', role: 'status' }, 'Loading news…'));
    const live = await LOAD[filter]();
    const again = () => h('button', { type: 'button', class: 'button button-line', onclick: () => void show() }, 'Try again');
    if (!live) { feed.replaceChildren(h('div', { class: 'news-wait' }, h('h2', {}, 'No connection'), again())); return; }
    offline.replaceChildren(h('span', {}, 'Saved stories'), again());
    offline.hidden = live.fresh;
    stories = [...live.data];
    older = live.next ?? null;
    missed = false;
    at = -1;
    slots = [...stories.map(slotFor), end];
    paintEnd();
    feed.replaceChildren(...slots);
    feed.scrollTop = Math.max(0, stories.findIndex((a) => a.url === from)) * feed.clientHeight;
    from = undefined;
    draw();
  }

  openPanel(TITLE[filter], h('div', { class: 'news' }, offline, feed));
  void show();
}

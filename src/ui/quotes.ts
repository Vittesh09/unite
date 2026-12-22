import quotes from '../data/quotes.json';
import { DAY_MS } from '../astro/ephemeris';
import { h } from '../lib/dom';

/** Saptarishi, the seven sages: the Big Dipper as it stands in the sky, from the end of the handle to the bowl. */
const STARS = [[6, 56], [19, 33], [36, 29], [57, 25], [70, 38], [98, 27], [97, 6]];
const LINE = [...STARS, STARS[3]].map((p) => p.join(',')).join(' ');

/** The end of a page: seven quotes to swipe through, each one lighting its star. A different one comes first each day. */
export function quotesFooter() {
  const row = h('div', { class: 'quotes-row', role: 'group', tabindex: '0', 'aria-label': 'Quotes, swipe for more' },
    quotes.map((q) => h('figure', {}, h('blockquote', {}, `“${q.text}”`), h('figcaption', {}, h('strong', {}, q.who), h('span', {}, q.from)))));
  const sages = h('div', { class: 'quotes-stars', 'aria-hidden': 'true' });
  sages.innerHTML = `<svg viewBox="0 0 104 62"><polyline points="${LINE}"/>${STARS.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.7"/>`).join('')}</svg>`;
  const stars = [...sages.querySelectorAll('circle')];
  const light = () => {
    const at = row.clientWidth ? Math.round(row.scrollLeft / row.clientWidth) : 0;
    stars.forEach((star, i) => star.classList.toggle('is-on', i === at));
  };
  row.addEventListener('scroll', light, { passive: true });
  const el = h('footer', { class: 'quotes' }, sages, row);
  // The row has no width until its page is shown, so today's quote is set just before it comes into view.
  const seen = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || !row.clientWidth) return;
    row.scrollLeft = (Math.floor(Date.now() / DAY_MS) % quotes.length) * row.clientWidth;
    light();
    seen.disconnect();
  }, { rootMargin: '300px' });
  seen.observe(el);
  return el;
}

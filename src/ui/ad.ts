/** The two places for an ad in News. When none has come, Unite's own takes the place: one thing Pro opens. With Pro there is neither. */
import { h } from '../lib/dom';
import { ADS, dropAd, holdAd, prepareAd, takeAd, type Spot } from '../lib/native-ads';
import { priceOf, PLANS, showPlans, storePrices, withPro } from '../pro/access';
import { nextFeature, showsAds } from '../pro/ads';
import { FEATURES, type Feature } from '../pro/features';
import { toast } from './toast';

export interface Ad { el: HTMLElement; end(): void }

/** Opens the Pro tray on what was shown. */
const see = (feature: Feature) => withPro(feature, () => toast('Pro is open.'));

/** Set like a story: the picture, the title, and where a story names its source, "Ad" and the advertiser. For trying out the places without asking anyone for a real one. */
const standIn = (spot: Spot) => h('div', { class: `ad-stand-in is-${spot}` }, h('img', { src: 'images/news/launch.webp', alt: '' }),
  h('div', { class: 'ad-words' }, h('strong', {}, 'The ad’s title goes here'), h('span', { class: 'ad-from' }, h('b', { class: 'ad-mark' }, 'Ad'), 'Advertiser'),
    spot === 'swipe' ? h('p', {}, 'A line or two from the advertiser about what this is.') : null, h('span', { class: 'ad-go' }, 'Learn more')));

/** Google's ad on an empty box that keeps its place, or the stand-in. Null when there is none. */
function outside(spot: Spot): Ad | null {
  if (ADS === 'practice') return { el: standIn(spot), end() {} };
  const ad = takeAd(spot);
  if (!ad) return null;
  const el = h('div', { class: `ad-box is-${spot}`, style: { '--shape': String(ad.shape) } });
  let stop: (() => void) | undefined;
  // It is followed once it is on the page.
  const start = requestAnimationFrame(() => { stop = holdAd(el, ad.id); });
  return { el, end() { cancelAnimationFrame(start); if (stop) stop(); else dropAd(ad.id); } };
}

/** Unite's own pictures, tall enough to fill a story. */
const PICTURE: Partial<Record<Feature, string>> = { walk: 'stars', stars: 'nebula', deep: 'galaxy', inside: 'jupiter', passes: 'orbit', telescope: 'saturn' };
const pictureOf = (feature: Feature) => `images/news/${PICTURE[feature] ?? 'stars'}.webp`;

/** The price is looked up once and then known. */
let prices: Promise<Map<string, string>> | null = null;
function price() {
  const el = h('span', {});
  prices ??= storePrices();
  void prices.then((found) => { const now = priceOf(found, PLANS[0]); el.textContent = now ? `${now} once` : 'pay once'; });
  return el;
}

/** Fills the screen between two stories, and looks like one. Unite's own button stays at the top, far from the ad, so nobody taps the ad by mistake. */
export function swipeAd(): Ad {
  const ad = outside('swipe');
  if (ad) return { el: h('div', { class: 'story is-ad' }, h('button', { type: 'button', class: 'link ad-off', onclick: showPlans }, 'Remove ads'), ad.el), end: ad.end };
  const feature = nextFeature();
  return { el: h('div', { class: 'story' }, h('img', { src: pictureOf(feature), alt: '' }),
    h('div', { class: 'story-text' }, h('h2', {}, FEATURES[feature].title), h('p', { class: 'story-source' }, 'Unite Pro, ', price())),
    h('footer', {}, h('button', { type: 'button', class: 'button button-primary', onclick: () => see(feature) }, 'See Pro'))), end() {} };
}

/** One small row on the News page. `show` fills it afresh each time the page is opened. */
export function rowAd() {
  const el = h('section', { class: 'ad-row', 'aria-label': 'Unite Pro', hidden: true });
  let ad: Ad | null = null;
  const end = () => { ad?.end(); ad = null; };
  function show() {
    end();
    el.hidden = !showsAds();
    if (el.hidden) { el.replaceChildren(); return; }
    const theirs = outside('row');
    el.setAttribute('aria-label', theirs ? 'Ad' : 'Unite Pro');
    ad = theirs ?? own();
    el.replaceChildren(ad.el);
    void prepareAd('row');
  }
  function own(): Ad {
    const feature = nextFeature();
    return { el: h('button', { type: 'button', class: 'own-row', onclick: () => see(feature) }, h('img', { src: `images/pro/${feature}.webp`, alt: '' }),
      h('span', { class: 'ad-words' }, h('strong', {}, FEATURES[feature].title), h('span', { class: 'ad-from' }, h('span', {}, 'Unite Pro, ', price())))), end() {} };
  }
  return { el, show, end };
}

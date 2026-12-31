/** What Unite Pro is, and how to get it. A page of its own, so what is being sold is seen before its price. */
import { Capacitor } from '@capacitor/core';
import { pushBack } from '../lib/back';
import { h, icon, iconButton } from '../lib/dom';
import { formatDay } from '../lib/format';
import { getState } from '../lib/store';
import { feel } from '../lib/touch';
import { buy, checkPro, enterCode, hasPass, hasPro, PASS, PLANS, priceOf, SELLING, STORE, storePrices, takesCode, whyNot } from '../pro/access';
import { ADS } from '../lib/native-ads';
import { canWatchAd, watchAd } from '../pro/ads';
import { FEATURES, type Feature } from '../pro/features';
import { goldPiece } from '../ui/gold';
import { rail } from '../ui/rail';
import { GRAND, GRAND_LEAVE_MS } from '../ui/motion';
import { slideIn, slideOut } from '../ui/slide';
import { toast } from '../ui/toast';
import { yours } from './yours';

const INCLUDED: [Feature | 'ads', string][] = [['walk', 'Full sky walk'], ['stars', 'All constellations'], ['deep', '200 deep-sky objects'], ['inside', 'Inside the planets'], ['passes', 'Station passes'], ['skies', 'Darker skies'], ['telescope', 'Telescope planner'], ['reminders', 'More reminders'], ['posters', 'No label on posters'], ['ads', 'No ads']];
/** How long the gold piece has to turn over before what they now have comes in under it. */
const THANKS_MS = 1900;
const READY_MS = 300;

/** How long Pro lasts for whoever has it now. */
function until() {
  const { pro, passUntil, adUntil, reviewUntil } = getState();
  if (pro) return 'Forever';
  return hasPass() ? `Until ${formatDay(new Date(passUntil))}` : adUntil > reviewUntil ? 'Until morning' : `Until ${formatDay(new Date(reviewUntil))}`;
}

/** `then` is what the person was trying to open. It carries on once they have Pro. Someone who has it sees what is theirs, or with `again` the plans once more. */
export function openPlans(wanted?: Feature, then?: () => void, again = false) {
  let chosen: string = PLANS[0].id;
  const returnFocus = document.activeElement as HTMLElement | null;
  const note = h('p', { class: 'error', role: 'alert' });
  const prices = new Map<string, HTMLElement>();
  const has = SELLING && hasPro() && !again;
  const selling = SELLING && !has;
  const gold = goldPiece();
  const plans = PLANS.map((plan) => {
    const price = h('strong', {}, priceOf(new Map(), plan));
    prices.set(plan.id, price);
    return h('label', { class: `offer ${plan.id === PASS ? 'offer-silver' : ''}` },
      h('input', { type: 'radio', name: 'plan', value: plan.id, checked: plan.id === chosen, onchange: () => { chosen = plan.id; feel('tick'); label(); layer.classList.toggle('is-silver', chosen === PASS); gold.metal(chosen === PASS); } }),
      h('span', { class: 'offer-name' }, h('b', {}, plan.id === PASS ? '7 days' : plan.name), h('small', {}, plan.id === PASS ? 'Ends by itself' : 'Pay once')),
      price, h('span', { class: 'offer-mark', 'aria-hidden': 'true' }, icon('check')));
  });
  const get = h('button', { type: 'button', class: 'button button-primary button-wide', onclick: () => void pay() });
  // Marked with a class, because a phone whose WebView was never updated can't style by what is checked inside.
  const label = () => { plans.forEach((plan, i) => plan.classList.toggle('is-chosen', PLANS[i].id === chosen)); get.textContent = chosen === PASS ? hasPass() ? 'Add 7 more days' : 'Get 7 days' : 'Get Pro'; };
  /** The gold piece turns over to the Unite sign, and then the page gives way to what was asked for. */
  const done = (message: string) => {
    heading.textContent = message;
    said?.remove();
    page.classList.add('is-done');
    page.scrollTo({ top: 0, behavior: 'smooth' });
    foot.inert = more.inert = true;
    gold.celebrate();
    feel('success');
    heading.focus({ preventScroll: true });
    window.setTimeout(() => {
      if (!open) return;
      more.replaceWith(owned());
      page.classList.remove('is-done');
      page.classList.add('is-yours');
      if (!then) { foot.remove(); return; }
      // What they came for is one tap away, after they have seen the rest.
      get.replaceWith(h('button', { type: 'button', class: 'button button-primary button-wide', onclick: () => { close(); then(); } }, 'Continue'));
      foot.inert = false;
    }, THANKS_MS);
  };
  async function pay() {
    get.disabled = true;
    note.textContent = '';
    const result = await buy(chosen);
    get.disabled = false;
    if (result !== 'paid') { note.textContent = `${whyNot(result)}${result === 'cancelled' ? '. Try again when you’re ready.' : ''}`; return; }
    done(chosen === PASS ? `Pro is open until ${formatDay(new Date(getState().passUntil))}` : 'You have Unite Pro');
    if (STORE === 'practice') toast('Practice purchase. Nothing was charged.');
  }
  const restore = async (event: Event) => {
    const button = event.currentTarget as HTMLButtonElement;
    button.disabled = true;
    const ok = await checkPro(true);
    button.disabled = false;
    if (ok) done('You have Unite Pro'); else if (hasPass()) done(`Pro is open until ${formatDay(new Date(getState().passUntil))}`); else note.textContent = 'No earlier purchase was found on this account.';
  };
  const code = h('input', { id: 'review-code', type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: false });
  const codeForm = h('form', { class: 'code-form', hidden: true, onsubmit: async (event: Event) => {
    event.preventDefault();
    if (await enterCode(code.value)) done('Everything is open for 30 days'); else note.textContent = 'That code isn’t right.';
  } }, h('div', { class: 'field' }, h('label', { for: 'review-code' }, 'Access code'), code), h('button', { type: 'submit', class: 'button button-line' }, 'Open'));

  // What was tapped comes first in the row, so nobody buys without seeing it.
  // Only a promise where Google's ads can appear at all.
  const included = INCLUDED.filter(([id]) => id !== 'ads' || ADS).sort(([a], [b]) => Number(b === wanted) - Number(a === wanted));
  const heading = h('h1', { tabindex: '-1' }, 'Unite Pro');
  const about = !SELLING ? 'Free for everyone for now' : has ? until() : wanted ? FEATURES[wanted].title : hasPass() ? until() : null;
  const said = about ? h('p', {}, about) : null;
  const owned = () => yours(!getState().pro ? h('button', { type: 'button', class: 'button button-outline button-wide', onclick: () => { close(); openPlans(undefined, undefined, true); } }, 'Keep Pro') : null);
  const more = has ? owned() : h('div', { class: 'pro-more' },
    selling ? h('fieldset', { class: 'offers', 'aria-label': hasPass() ? 'Keep going' : 'Choose one' }, plans) : null,
    h('section', {}, h('h2', {}, 'What opens'),
      rail('What opens', included.map(([name, what]) => h('div', { class: 'pro-look' },
        name !== 'ads' && FEATURES[name].picture ? h('img', { src: `images/pro/${name}.webp`, alt: '', loading: 'lazy' }) : h('span', { class: 'pro-look-icon' }, icon(name === 'ads' ? 'news' : 'bell')), h('strong', {}, what))), 'pro-looks')),
    selling ? h('p', { class: 'plans-end' },
      canWatchAd() ? h('button', { type: 'button', class: 'link', onclick: () => void watchAd().then((ok) => { if (ok) done('Pro is open until morning'); }) }, 'Watch an ad for tonight') : null,
      Capacitor.isNativePlatform() || STORE === 'practice' ? h('button', { type: 'button', class: 'link', onclick: (e: Event) => void restore(e) }, 'Restore a purchase') : null,
      takesCode() ? h('button', { type: 'button', class: 'link', onclick: () => { codeForm.hidden = false; code.focus(); } }, 'Enter a code') : null) : null,
    selling && takesCode() ? codeForm : null);
  const foot = h('footer', { class: 'pro-foot' }, note, get);
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    release();
    layer.inert = true;
    layer.classList.add('is-moving');
    slideOut(layer, shade, () => { layer.remove(); shade.remove(); }, GRAND_LEAVE_MS);
    returnFocus?.focus?.({ preventScroll: true });
  };
  const page = h('div', { class: `pro-scroll ${has ? 'is-yours' : ''}` }, gold.el, h('header', { class: 'pro-title' }, heading, said), more);
  const layer = h('section', { class: 'panel pro-page is-moving', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Unite Pro' }, gold.dust, page, iconButton('close', 'Close', close, 'glass pro-close'), selling ? foot : null);
  const release = pushBack(close);
  const shade = h('div', { class: 'pro-shade' });
  if (has && !getState().pro && hasPass()) { layer.classList.add('is-silver'); gold.silver(); }
  document.body.append(shade, layer);
  // It is laid out unseen first, and comes up once the gold piece is there, or without it if that takes too long to feel like an answer.
  layer.style.visibility = shade.style.visibility = 'hidden';
  void Promise.race([gold.ready, new Promise((resolve) => { setTimeout(resolve, READY_MS); })]).then(() => {
    layer.style.visibility = shade.style.visibility = '';
    if (!open) return;
    slideIn(layer, shade, () => layer.classList.remove('is-moving'), GRAND);
    heading.focus({ preventScroll: true });
  });
  label();
  void storePrices().then((found) => found.forEach((price, id) => { const el = prices.get(id); if (el) el.textContent = price; }));
}

/** What Unite Pro is, and how to get it. */
import { Capacitor } from '@capacitor/core';
import { h, icon, type IconName } from '../lib/dom';
import { formatDay } from '../lib/format';
import { getState } from '../lib/store';
import { buy, checkPro, enterCode, hasPass, PASS, PLANS, priceOf, SELLING, STORE, storePrices, takesCode, whyNot } from '../pro/access';
import { canWatchAd, watchAd } from '../pro/ads';
import { FEATURES, type Feature } from '../pro/features';
import { toast } from '../ui/toast';
import { openTray } from '../ui/tray';

const INCLUDED: [IconName, string][] = [['sky', 'Full sky walk'], ['planet', 'All of Explore'], ['satellites', 'Station passes'], ['scope', 'Telescope'], ['bell', 'More reminders'], ['picture', 'No label on posters']];

/** `then` is what the person was trying to open. It carries on once they have Pro. */
export function openPlans(wanted?: Feature, then?: () => void) {
  let chosen: string = PLANS[0].id;
  const note = h('p', { class: 'error', role: 'alert' });
  const prices = new Map<string, HTMLElement>();
  const { pro, passUntil } = getState();
  const plans = PLANS.map((plan) => {
    const price = h('strong', {}, priceOf(new Map(), plan));
    prices.set(plan.id, price);
    return h('label', { class: 'plan plan-card' },
      h('input', { type: 'radio', name: 'plan', value: plan.id, checked: plan.id === chosen, onchange: () => { chosen = plan.id; label(); } }),
      h('b', {}, plan.id === PASS ? '7 days' : plan.name), price, h('small', {}, plan.every));
  });
  const get = h('button', { type: 'button', class: 'button button-primary button-wide', onclick: () => void pay() });
  const label = () => { get.textContent = chosen === PASS ? hasPass() ? 'Add 7 more days' : 'Get 7 days' : 'Get Pro'; };
  const done = (message: string) => { close(); toast(message); then?.(); };
  async function pay() {
    get.disabled = true;
    note.textContent = '';
    const result = await buy(chosen);
    get.disabled = false;
    if (result !== 'paid') { note.textContent = `${whyNot(result)}${result === 'cancelled' ? '. Try again when you’re ready.' : ''}`; return; }
    done(STORE === 'practice' ? 'Practice purchase. Nothing was charged.' : chosen === PASS ? `Pro is open until ${formatDay(new Date(getState().passUntil))}.` : 'You have Unite Pro. Thank you.');
  }
  const restore = async (event: Event) => {
    const button = event.currentTarget as HTMLButtonElement;
    button.disabled = true;
    const ok = await checkPro(true);
    button.disabled = false;
    if (ok) done('You have Unite Pro. Thank you.'); else note.textContent = 'No earlier purchase was found on this account.';
  };
  const code = h('input', { id: 'review-code', type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: false });
  const codeForm = h('form', { class: 'code-form', hidden: true, onsubmit: async (event: Event) => {
    event.preventDefault();
    if (await enterCode(code.value)) done('Everything is open for 30 days.'); else note.textContent = 'That code isn’t right.';
  } }, h('div', { class: 'field' }, h('label', { for: 'review-code' }, 'Access code'), code), h('button', { type: 'submit', class: 'button button-line' }, 'Open'));
  const close = openTray('Unite Pro',
    wanted ? h('p', { class: 'lead' }, FEATURES[wanted].title) : null,
    wanted && FEATURES[wanted].picture ? h('img', { class: 'plans-look', src: `images/pro/${wanted}.webp`, alt: '' }) : null,
    h('ul', { class: 'included' }, INCLUDED.map(([name, what]) => h('li', {}, icon(name), what))),
    ...(!SELLING || pro ? [h('p', {}, SELLING ? 'You have Unite Pro.' : 'Free for everyone for now.')] : [
      hasPass() ? h('p', {}, `Open until ${formatDay(new Date(passUntil))}`) : null,
      h('fieldset', { class: 'plans', 'aria-label': hasPass() ? 'Keep going' : 'Choose one' }, plans),
      note, get,
      canWatchAd() ? h('button', { type: 'button', class: 'link', onclick: () => void watchAd().then((ok) => { if (ok) done('Pro is open until morning.'); }) }, 'Watch an ad for tonight') : null,
      h('p', { class: 'plans-end' },
        Capacitor.isNativePlatform() || STORE === 'practice' ? h('button', { type: 'button', class: 'link', onclick: (e: Event) => void restore(e) }, 'Restore a purchase') : null,
        takesCode() ? [h('button', { type: 'button', class: 'link', onclick: () => { codeForm.hidden = false; code.focus(); } }, 'Enter a code')] : null),
      takesCode() ? codeForm : null]));
  label();
  void storePrices().then((found) => found.forEach((price, id) => { const el = prices.get(id); if (el) el.textContent = price; }));
}

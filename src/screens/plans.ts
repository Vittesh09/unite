/** What Unite Pro is, and how to get it. */
import { Capacitor } from '@capacitor/core';
import { h } from '../lib/dom';
import { formatDay } from '../lib/format';
import { getState } from '../lib/store';
import { buy, checkPro, enterCode, hasPass, PASS, PLANS, SELLING, STORE, storePrices, takesCode, whyNot } from '../pro/access';
import { canWatchAd, watchAd } from '../pro/ads';
import { openPanel } from '../ui/panel';
import { toast } from '../ui/toast';

const INCLUDED = [
  ['The full guided walk', 'Every stop, every night'],
  ['Every world, inside and out', 'All planets and constellations'],
  ['Best nights', 'Two weeks ahead'],
  ['More notifications', 'Every good pass, and any event you pick'],
  ['For the field', 'Telescope planner and dark places'],
  ['The Indian sky', 'Nakshatras and their stories'],
] as const;

/** `then` is what the person was trying to open. It carries on once they have Pro. */
export function openPlans(reason?: string, then?: () => void) {
  let chosen: string = PLANS[0].id;
  const note = h('p', { class: 'error', role: 'alert' });
  const prices = new Map<string, HTMLElement>();
  const { pro, passUntil } = getState();
  const plans = PLANS.map((plan) => {
    const price = h('strong', {}, plan.price);
    prices.set(plan.id, price);
    return h('label', { class: 'plan' },
      h('input', { type: 'radio', name: 'plan', value: plan.id, checked: plan.id === chosen, onchange: () => { chosen = plan.id; label(); } }),
      h('span', {}, h('b', {}, plan.name), h('small', {}, plan.note)), h('span', { class: 'plan-price' }, price, h('small', {}, plan.every)));
  });
  const get = h('button', { type: 'button', class: 'button button-primary button-wide', onclick: () => void pay() });
  const label = () => { get.textContent = chosen === PASS ? hasPass() ? 'Add 7 more days' : 'Get the 7-day pass' : 'Get Unite Pro'; };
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
  const close = openPanel('Unite Pro',
    h('p', { class: 'lead' }, reason ? `${reason}.` : 'Everything Unite can do, on every clear night.'),
    h('dl', { class: 'included' }, INCLUDED.map(([what, detail]) => h('div', {}, h('dt', {}, what), h('dd', {}, detail)))),
    ...(!SELLING || pro ? [h('p', {}, SELLING ? 'You have Unite Pro.' : 'All of this is open to everyone for now.')] : [
      hasPass() ? h('p', {}, `Your pass is open until ${formatDay(new Date(passUntil))}.`) : null,
      h('fieldset', { class: 'plans' }, h('legend', {}, hasPass() ? 'Keep going' : 'Choose one'), plans),
      note, get,
      canWatchAd() ? h('div', { class: 'ad-offer' }, h('button', {
        type: 'button', class: 'button button-line button-wide', onclick: () => void watchAd().then((ok) => { if (ok) done('Pro is open until morning.'); }),
      }, 'Watch an ad instead'), h('p', { class: 'quiet' }, 'Opens Pro until morning, once a week.')) : null,
      h('p', { class: 'quiet plans-end' }, 'Nothing renews. Tonight, the star map, eclipses, event dates, ISRO and NASA stay free. ',
        Capacitor.isNativePlatform() || STORE === 'practice' ? h('button', { type: 'button', class: 'link', onclick: (e: Event) => void restore(e) }, 'Restore a purchase') : null,
        takesCode() ? [' ', h('button', { type: 'button', class: 'link', onclick: () => { codeForm.hidden = false; code.focus(); } }, 'Enter a code')] : null),
      takesCode() ? codeForm : null]));
  label();
  void storePrices().then((found) => found.forEach((price, id) => { const el = prices.get(id); if (el) el.textContent = price; }));
}

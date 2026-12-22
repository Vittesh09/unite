/** What Unite Pro is, and how to get it. */
import { Capacitor } from '@capacitor/core';
import { h } from '../lib/dom';
import { buy, checkPro, hasPro, PLANS, SELLING, storePrices } from '../pro/access';
import { openPanel } from '../ui/panel';
import { toast } from '../ui/toast';

const INCLUDED = [
  ['The full guided walk', 'Every stop, every night'],
  ['Every world, inside and out', 'All planets and constellations'],
  ['Best nights', 'Two weeks ahead'],
  ['Reminders', 'Station passes, sky events and launches'],
  ['Sky posters', 'As many as you want'],
  ['For the field', 'Telescope planner and dark places'],
  ['The Indian sky', 'Nakshatras and their stories'],
] as const;

export function openPlans(reason?: string) {
  let chosen: string = PLANS[0].id;
  const note = h('p', { class: 'error', role: 'alert' });
  const prices = new Map<string, HTMLElement>();
  const options = PLANS.map((plan) => {
    const price = h('strong', {}, plan.price);
    prices.set(plan.id, price);
    return h('label', { class: 'plan' },
      h('input', { type: 'radio', name: 'plan', value: plan.id, checked: plan.id === chosen, onchange: () => { chosen = plan.id; } }),
      h('span', {}, h('b', {}, plan.name), h('small', {}, plan.note)), h('span', { class: 'plan-price' }, price, h('small', {}, plan.every)));
  });
  const done = () => { close(); toast('You have Unite Pro. Thank you.'); };
  const working = async (event: Event, task: () => Promise<boolean>, failed: string) => {
    const button = event.currentTarget as HTMLButtonElement;
    button.disabled = true;
    note.textContent = '';
    const ok = await task();
    button.disabled = false;
    if (ok) done(); else note.textContent = failed;
  };
  const native = Capacitor.isNativePlatform();
  const close = openPanel('Unite Pro',
    h('p', { class: 'lead' }, reason ? `${reason}.` : 'Everything Unite can do, on every clear night.'),
    h('dl', { class: 'included' }, INCLUDED.map(([what, detail]) => h('div', {}, h('dt', {}, what), h('dd', {}, detail)))),
    ...(hasPro() ? [h('p', {}, SELLING ? 'You have Unite Pro.' : 'All of this is open to everyone for now.')] : [
      h('fieldset', { class: 'plans' }, h('legend', {}, 'Choose how to pay'), options),
      note,
      h('button', { type: 'button', class: 'button button-primary button-wide', onclick: (e: Event) => void working(e, async () => (await buy(chosen)) === 'paid', native ? 'Nothing was charged. Try again when you’re ready.' : 'Pro can be bought in the phone app.') }, 'Get Unite Pro'),
      h('button', { type: 'button', class: 'button button-line button-wide', onclick: (e: Event) => void working(e, () => checkPro(true), 'No earlier purchase was found on this account.') }, 'Restore a purchase'),
      h('p', { class: 'quiet' }, 'The yearly plan renews each year until you cancel it in your phone’s store account. Tonight, the star map, eclipses, event dates, ISRO and NASA stay free.')]));
  void storePrices().then((found) => found.forEach((price, id) => { const el = prices.get(id); if (el) el.textContent = price; }));
}

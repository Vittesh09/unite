/** Asks where to send a framed print, then opens Razorpay's window to pay for it. */
import { h } from '../../src/lib/dom';
import { checkAddress, STATES, type Field } from '../../src/pro/address';
import { asPoster } from '../../src/pro/moments';
import { posterCode, rupees, SIZES, sizeOf } from '../../src/pro/order-code';
import { FRAME_RATIO } from '../../src/pro/orders';
import { drawPoster, STYLES, watermark } from '../../src/pro/poster';
import { fact } from '../../src/ui/list';
import { momentFromLink } from './shared';

interface Made { number: string; key: string; order: string; amount: number; currency: string }
interface Answer extends Partial<Made> { problem?: string; errors?: Partial<Record<Field, string>> }
type Checkout = new (options: object) => { open(): void };
const win = window as unknown as { Razorpay?: Checkout };

const m = momentFromLink();
const size = sizeOf(new URLSearchParams(location.search).get('size')) ?? SIZES[0];
const box = document.querySelector<HTMLElement>('.order')!;
const picture = document.querySelector<HTMLElement>('.studio-show')!;
const title = document.querySelector('h1')!;

function say(heading: string, ...content: (Node | string)[]) {
  title.textContent = heading;
  box.replaceChildren(...content);
  title.tabIndex = -1;
  title.focus();
}

const field = (name: Field, label: string, more: Record<string, unknown> = {}) => {
  const input = name === 'region'
    ? h('select', { id: name, name, required: true, ...more }, h('option', { value: '' }, 'Choose a state'), STATES.map((s) => h('option', {}, s)))
    : h('input', { id: name, name, required: name !== 'line2', maxlength: 120, ...more });
  input.setAttribute('aria-describedby', `${name}-error`);
  return h('div', { class: 'field' }, h('label', { for: name }, label), input, h('p', { class: 'error', id: `${name}-error` }));
};

/** Razorpay's script is only fetched for someone who is about to pay. */
const loadCheckout = () => new Promise<Checkout>((resolve, reject) => {
  if (win.Razorpay) { resolve(win.Razorpay); return; }
  const script = h('script', { src: 'https://checkout.razorpay.com/v1/checkout.js', onload: () => (win.Razorpay ? resolve(win.Razorpay) : reject(new Error('No checkout'))), onerror: () => { script.remove(); reject(new Error('No checkout')); } });
  document.head.append(script);
});

function ask(code: string) {
  const problem = h('p', { class: 'error', role: 'alert' });
  const pay = h('button', { type: 'submit', class: 'button button-primary button-wide' }, `Pay ${rupees(size.price)}`);
  /** Paying again after closing the window goes back to the same order, unless something was changed. */
  let made: { body: string; order: Made } | null = null;

  const show = (errors: Partial<Record<Field, string>>) => {
    form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((el) => {
      const text = errors[el.name as Field] ?? '';
      form.querySelector(`#${el.name}-error`)!.textContent = text;
      if (text) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    });
    form.querySelector<HTMLElement>('[aria-invalid]')?.focus();
  };

  async function submit(event: Event) {
    event.preventDefault();
    problem.textContent = '';
    const { address, errors } = checkAddress(Object.fromEntries(new FormData(form)));
    show(errors);
    if (Object.keys(errors).length) return;
    pay.disabled = true;
    try {
      const body = JSON.stringify({ ...address, size: size.id, poster: code });
      if (made?.body !== body) {
        const response = await fetch('/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
        const answer = await response.json() as Answer;
        if (!response.ok) { show(answer.errors ?? {}); problem.textContent = answer.problem ?? 'That didn’t work. Nothing was charged.'; return; }
        made = { body, order: answer as Made };
      }
      await checkout(made!.order, address.phone, address.email);
    } catch {
      back('Couldn’t reach the payment page. Nothing was charged. Check your connection and try again.');
    } finally { pay.disabled = false; }
  }

  const back = (text: string) => {
    history.replaceState(null, '', `${location.pathname}${location.search}#${code}`);
    picture.hidden = false;
    say('Where should it go?', form);
    problem.textContent = text;
  };

  async function checkout(order: Made, contact: string, email: string) {
    // Razorpay's script runs on this page, so the address and the poster leave it first.
    history.replaceState(null, '', location.pathname + location.search);
    picture.hidden = true;
    say('Pay with Razorpay', h('p', { class: 'quiet' }, 'Its window is opening.'));
    const Razorpay = await loadCheckout();
    new Razorpay({
      key: order.key, order_id: order.order, amount: order.amount, currency: order.currency, name: 'Unite', description: `Framed print, ${size.name.toLowerCase()}`,
      prefill: { contact: `+91${contact}`, email }, theme: { color: '#ce1818' },
      // This only says what the window reported. The order counts as paid once Razorpay tells the server.
      handler: () => say('Thank you', h('p', { class: 'lead' }, 'Razorpay is confirming your payment and will email your receipt.'), h('dl', { class: 'facts' }, fact('Order number', order.number)),
        h('p', { class: 'quiet' }, 'Keep this number. If no receipt arrives within a day, write to us. ', h('a', { href: '/support' }, 'Help and contact'))),
      modal: { ondismiss: () => back('You closed the payment window. If you’ve already paid, don’t pay again. Razorpay will email your receipt.') },
    }).open();
  }

  const form = h('form', { class: 'order-form', novalidate: true, onsubmit: (e: Event) => void submit(e) },
    h('dl', { class: 'facts' }, fact('Framed print', `${size.name}, ${size.note}`), fact('Delivery in India', 'Included'), fact('Total', rupees(size.price))),
    field('name', 'Full name', { autocomplete: 'name', maxlength: 80 }),
    field('phone', 'Mobile number', { type: 'tel', autocomplete: 'tel', inputmode: 'tel', maxlength: 20 }),
    field('email', 'Email', { type: 'email', autocomplete: 'email' }),
    field('line1', 'House and street', { autocomplete: 'address-line1' }),
    field('line2', 'Area or landmark (optional)', { autocomplete: 'address-line2' }),
    h('div', { class: 'pair' }, field('pin', 'PIN code', { autocomplete: 'postal-code', inputmode: 'numeric', maxlength: 7 }), field('city', 'City', { autocomplete: 'address-level2', maxlength: 60 })),
    field('region', 'State', { autocomplete: 'address-level1' }),
    problem, pay,
    h('p', { class: 'quiet' }, 'We use this only to make and deliver your print. ', h('a', { href: '/privacy' }, 'Privacy')));
  box.replaceChildren(form);
}

async function start() {
  if (!m) {
    picture.hidden = true;
    say('Choose your night first', h('a', { class: 'button button-primary button-wide', href: '/moments' }, 'Choose your night'));
    return;
  }
  const canvas = h('canvas', { role: 'img', 'aria-label': `${asPoster(m).title || 'Your night'}, in a black frame` });
  document.querySelector('.frame')!.append(canvas);
  void drawPoster(canvas, 1200, asPoster(m), FRAME_RATIO).then(() => watermark(canvas, STYLES[m.style].ink)).catch(() => {});
  const { open } = await fetch('/api/orders').then((r) => r.json() as Promise<{ open: boolean }>).catch(() => ({ open: false }));
  if (open) ask(posterCode(m));
  else say('Your night, on the wall', h('p', { class: 'soon' }, 'Orders open when Unite launches. Keep this page’s link to come back to your night.'));
}
void start();

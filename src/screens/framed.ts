/** A framed print of a Moment: choose a size, then pay on Razorpay's page, which also asks where to send it. */
import { h } from '../lib/dom';
import { formatDay } from '../lib/format';
import { getState } from '../lib/store';
import { asPoster, type Moment } from '../pro/moments';
import { FRAME_RATIO, pageFor, posterCode, rememberFrame, rupees, SIZES, type Frame, type Size } from '../pro/orders';
import { drawPoster, STYLES } from '../pro/poster';
import { watermark } from '../ui/keepsake';
import { fact, lineButton } from '../ui/list';
import { openPanel } from '../ui/panel';
import { toast } from '../ui/toast';

/** The picture in its frame. */
export function framed(m: Moment, width: number) {
  const canvas = h('canvas', { role: 'img', 'aria-label': 'Your poster in a black frame' });
  void drawPoster(canvas, width, asPoster(m), FRAME_RATIO).then(() => { if (!m.parts.includes('print')) watermark(canvas, STYLES[m.style].ink); }).catch(() => {});
  return h('div', { class: 'frame' }, canvas);
}

const sizeOf = (id: Size) => SIZES.find((s) => s.id === id)!;

export function openFramed(m: Moment, done: () => void) {
  let size: Size = SIZES[0].id;
  const code = posterCode(m);
  // A plain link, because phones only open the browser straight after a tap.
  const go = h('a', { class: 'button button-primary button-wide', target: '_blank', rel: 'noopener noreferrer', role: 'button', onclick: () => {
    const frame: Frame = { moment: m.id, title: asPoster(m).title, size, price: sizeOf(size).price, opened: Date.now(), code };
    rememberFrame(frame);
    // After the link has opened, since this takes it off the page.
    window.setTimeout(() => {
      close();
      done();
      openFrame(frame);
      if (!pageFor(frame.size, code)) toast('Practice only. Razorpay’s page would open here.');
    });
  } });
  const label = () => {
    go.textContent = `Continue for ${rupees(sizeOf(size).price)}`;
    const page = pageFor(size, code);
    if (page) go.href = page; else { go.removeAttribute('target'); go.href = '#'; }
  };
  go.addEventListener('click', (e) => { if (!pageFor(size, code)) e.preventDefault(); });
  label();
  const close = openPanel('Framed print', h('div', { class: 'framed' },
    framed(m, 720),
    h('fieldset', { class: 'plans' }, h('legend', {}, 'Size'), SIZES.map((s) => h('label', { class: 'plan' },
      h('input', { type: 'radio', name: 'size', value: s.id, checked: s.id === size, onchange: () => { size = s.id; label(); } }),
      h('span', {}, h('b', {}, s.name), h('small', {}, s.note)), h('span', { class: 'plan-price' }, h('strong', {}, rupees(s.price)))))),
    h('div', { class: 'framed-pay' }, go,
      h('p', { class: 'quiet' }, 'You’ll pay and give your address on Razorpay’s secure page. Delivery within India is included.'))));
}

/** What to do after the payment page has opened, and the code to give if it did not carry over. */
export function openFrame(frame: Frame) {
  const { name, note } = sizeOf(frame.size);
  const page = pageFor(frame.size, frame.code);
  const code = h('textarea', { id: 'poster-code', class: 'poster-code', readonly: true, rows: 4, spellcheck: false }, frame.code);
  const copy = () => {
    code.focus();
    code.select();
    // The newer way is missing inside the iPhone app.
    toast(document.execCommand('copy') ? 'Copied' : 'Press and hold the code to copy it');
  };
  openPanel('Your framed print', h('div', { class: 'framed' },
    h('section', {}, h('p', { class: 'lead' }, 'Finish on Razorpay’s page'),
      h('p', { class: 'quiet' }, 'Once you’ve paid, Razorpay emails your receipt. Keep it: the payment ID on it is your order number.'),
      page ? h('a', { class: 'button button-line button-wide', href: page, target: '_blank', rel: 'noopener noreferrer' }, 'Open the page again') : null),
    h('section', {}, h('h2', {}, 'What you chose'), h('dl', { class: 'facts' },
      fact('Poster', frame.title || 'Your night'), fact('Size', `${name}, ${note}`), fact('Price', rupees(frame.price)), fact('Started', formatDay(new Date(frame.opened))))),
    h('section', {}, h('h2', {}, h('label', { for: 'poster-code' }, 'Poster code')),
      h('p', { class: 'quiet' }, 'This tells us what to print. It’s filled in for you, so you only need it if that box is empty.'),
      code, h('button', { type: 'button', class: 'button button-line button-wide', onclick: copy }, 'Copy the code'))));
}

/** Where every receipt is, without an account. */
export function openReceipts() {
  const { frames } = getState();
  openPanel('Orders and receipts', h('div', { class: 'moment-page' },
    h('section', {}, h('h2', {}, 'Framed prints'), frames.length
      ? h('ul', { class: 'event-list' }, frames.map((f) => lineButton(null, f.title || 'Your night', `${sizeOf(f.size).name}, ${formatDay(new Date(f.opened))}`, () => openFrame(f))))
      : null,
    h('p', { class: 'quiet' }, 'Razorpay emails the receipt when you pay.')),
    h('section', {}, h('h2', {}, 'Everything else'),
      h('p', { class: 'quiet' }, 'Apple or Google emails a receipt for Pro, passes, posters and videos, to the account you bought them with.'),
      h('p', { class: 'quiet' }, 'Your Moments are kept on this phone, so save their files somewhere safe before you change phones or delete Unite.'))));
}

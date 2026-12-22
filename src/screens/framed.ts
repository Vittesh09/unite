/** A framed print of a Moment: choose a size, then order on Unite's website, which asks where to send it. */
import { Capacitor } from '@capacitor/core';
import { h } from '../lib/dom';
import { formatDay } from '../lib/format';
import { getState } from '../lib/store';
import { asPoster, type Moment } from '../pro/moments';
import { FRAME_RATIO, pageFor, posterCode, rememberFrame, rupees, SIZES, sizeOf, type Frame, type Size } from '../pro/orders';
import { drawPoster, STYLES, watermark } from '../pro/poster';
import { fact, lineButton } from '../ui/list';
import { openPanel } from '../ui/panel';
import { toast } from '../ui/toast';

/** The picture in its frame. */
export function framed(m: Moment, width: number) {
  const canvas = h('canvas', { role: 'img', 'aria-label': 'Your poster in a black frame' });
  void drawPoster(canvas, width, asPoster(m), FRAME_RATIO).then(() => { if (!m.parts.includes('print')) watermark(canvas, STYLES[m.style].ink); }).catch(() => {});
  return h('div', { class: 'frame' }, canvas);
}

export function openFramed(m: Moment, done: () => void) {
  let size: Size = SIZES[0].id;
  const code = posterCode(m);
  // A plain link, because phones only open the browser straight after a tap.
  const go = h('a', { class: 'button button-primary button-wide', target: '_blank', rel: 'noopener noreferrer', role: 'button', onclick: () => {
    const frame: Frame = { moment: m.id, title: asPoster(m).title, size, price: sizeOf(size)!.price, opened: Date.now(), code };
    rememberFrame(frame);
    // After the link has opened, since this takes it off the page.
    window.setTimeout(() => {
      close();
      done();
      openFrame(frame);
      if (!pageFor(frame.size, code)) toast('Practice only. The order page would open here.');
    });
  } });
  const label = () => {
    go.textContent = `Continue for ${rupees(sizeOf(size)!.price)}`;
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
      h('ol', { class: 'steps quiet' }, ['Add your address on our website', 'Pay with Razorpay', 'Delivered in India, no extra cost'].map((step) => h('li', {}, step))))));
}

/** What to do after the order page has opened, and the code to give if someone needs help with it. */
export function openFrame(frame: Frame) {
  const { name, note } = sizeOf(frame.size)!;
  const page = pageFor(frame.size, frame.code);
  const code = h('textarea', { id: 'poster-code', class: 'poster-code', readonly: true, rows: 4, spellcheck: false }, frame.code);
  const copy = () => {
    code.focus();
    code.select();
    // The newer way is missing inside the iPhone app.
    toast(document.execCommand('copy') ? 'Copied' : 'Press and hold the code to copy it');
  };
  openPanel('Your framed print', h('div', { class: 'framed' },
    h('section', {}, h('p', { class: 'lead' }, 'Finish on Unite’s website'),
      h('p', { class: 'quiet' }, 'Keep the receipt Razorpay emails you.'),
      page ? h('a', { class: 'button button-line button-wide', href: page, target: '_blank', rel: 'noopener noreferrer' }, 'Open the page again') : null),
    h('section', {}, h('h2', {}, 'What you chose'), h('dl', { class: 'facts' },
      fact('Poster', frame.title || 'Your night'), fact('Size', `${name}, ${note}`), fact('Price', rupees(frame.price)), fact('Started', formatDay(new Date(frame.opened))))),
    h('section', {}, h('h2', {}, h('label', { for: 'poster-code' }, 'Poster code')),
      h('p', { class: 'quiet' }, 'Only needed if we ask for it.'),
      code, h('button', { type: 'button', class: 'button button-line button-wide', onclick: copy }, 'Copy the code'))));
}

/** Where every receipt is, without an account. */
export function openReceipts() {
  const { frames } = getState();
  openPanel('Orders and receipts', h('div', { class: 'moment-page' },
    h('section', {}, h('h2', {}, 'Framed prints'), frames.length
      ? h('ul', { class: 'event-list' }, frames.map((f) => lineButton(null, f.title || 'Your night', `${sizeOf(f.size)!.name}, ${formatDay(new Date(f.opened))}`, () => openFrame(f))))
      : null,
    h('p', { class: 'quiet' }, 'Razorpay emails your receipt.')),
    h('section', {}, h('h2', {}, 'Everything else'),
      h('p', { class: 'quiet' }, `${{ ios: 'Apple', android: 'Google' }[Capacitor.getPlatform()] ?? 'Apple or Google'} emails your receipt.`),
      h('p', { class: 'quiet' }, 'Moments live only on this phone. Save their files before you change phones or delete Unite.'))));
}

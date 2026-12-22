import { h } from '../../src/lib/dom';
import { asPoster } from '../../src/pro/moments';
import { FRAME_RATIO, pageFor, posterCode, rupees, SIZES, type Size } from '../../src/pro/orders';
import { drawPoster, STYLES, watermark } from '../../src/pro/poster';
import { momentFromLink, sample } from './shared';

const mine = momentFromLink();
const m = mine ?? sample('wedding');
const canvas = h('canvas', { role: 'img', 'aria-label': `${asPoster(m).title || 'A night'}, in a black frame` });
document.querySelector('.frame')!.append(canvas);
void drawPoster(canvas, 1200, asPoster(m), FRAME_RATIO).then(() => { if (mine) watermark(canvas, STYLES[m.style].ink); }).catch(() => {});

const order = document.querySelector('.order')!;
const sizes = [...document.querySelectorAll<HTMLInputElement>('[name=size]')];
function paint() {
  const size = sizes.find((s) => s.checked)!.value as Size;
  const page = pageFor(size, posterCode(m)) && `/order?size=${size}#${posterCode(m)}`;
  if (!mine) order.replaceChildren(h('a', { class: 'button button-primary button-wide', href: '/moments' }, 'Choose your night'));
  else if (page) {
    order.replaceChildren(h('a', { class: 'button button-primary button-wide', href: page }, `Continue for ${rupees(SIZES.find((s) => s.id === size)!.price)}`),
      h('p', { class: 'quiet' }, 'Next, tell us where to send it. You pay with Razorpay.'));
  } else order.replaceChildren(h('p', { class: 'soon' }, 'Framed prints aren’t on sale yet. Keep this page’s link to come back to your night.'));
}
sizes.forEach((s) => s.addEventListener('change', paint));
paint();

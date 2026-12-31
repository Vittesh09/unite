/** Home: the opening, the menu's colour, Saturn's slow turning, and parts that fade in once. Without it the page is still whole. */
import './page';
import { saturn } from './saturn';
import { calm, past } from './track';

const find = (what: string) => document.querySelector<HTMLElement>(what)!;
const top = find('.top');
const nights = find('.nights');

// The menu turns to dark ink while the light part is behind it.
past(nights, () => {
  const box = nights.getBoundingClientRect();
  const fade = Math.max(560, innerHeight * 0.76);
  // While the colours change behind it, it has no shade of its own that could cut across them.
  top.classList.toggle('on-fade', box.top < 90 && box.bottom > 0);
  top.classList.toggle('on-paper', box.top + fade * 0.8 < 0 && box.bottom - fade * 0.8 > 90);
  top.classList.toggle('on-light', box.top + fade * 0.5 < 32 && box.bottom - fade * 0.5 > 32);
});

saturn(find('.planet-view'));

if (document.documentElement.classList.contains('is-opening')) void import('./hello').then(({ hello }) => hello(find('.rise-moon'))).catch(() => document.documentElement.classList.remove('is-opening'));

// The strip that asks for testers goes once Unite is in Google Play.
if (document.querySelector('.testers')) void import('./testers');

// Anything marked fades in the first time it is seen. What is on screen already is left alone.
const arrive = new IntersectionObserver((seen) => seen.forEach((s) => {
  if (!s.isIntersecting) return;
  arrive.unobserve(s.target);
  s.target.classList.remove('is-waiting');
}), { rootMargin: '0px 0px -12% 0px' });
if (!calm.matches) {
  document.querySelectorAll('[data-arrive]').forEach((el) => {
    if (el.getBoundingClientRect().top < innerHeight) return;
    el.classList.add('is-waiting');
    arrive.observe(el);
  });
}

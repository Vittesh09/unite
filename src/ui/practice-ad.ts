import { pushBack } from '../lib/back';
import { h } from '../lib/dom';

const SECONDS = 5;

/** Stands in for a real ad: fills the screen, counts down, and only then counts as watched. */
export function practiceAd(): Promise<boolean> {
  return new Promise((resolve) => {
    let left = SECONDS;
    const count = h('p', { class: 'quiet', role: 'status' });
    const leave = h('button', { type: 'button', class: 'button button-line', onclick: () => finish() });
    const paint = () => {
      count.textContent = left ? `${left} seconds left` : 'Pro is open until morning';
      leave.textContent = left ? 'Leave without Pro' : 'Continue';
    };
    const el = h('section', { class: 'practice-ad', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Practice ad' },
      h('h1', { tabindex: '-1' }, 'A short ad plays here'), count, leave);
    const timer = window.setInterval(() => { left -= 1; if (!left) window.clearInterval(timer); paint(); }, 1000);
    const finish = () => {
      window.clearInterval(timer);
      release();
      el.remove();
      resolve(left === 0);
    };
    const release = pushBack(finish);
    paint();
    document.body.append(el);
    el.querySelector('h1')!.focus();
  });
}

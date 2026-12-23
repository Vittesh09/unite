import { pushBack } from '../lib/back';
import { h, iconButton, type Child } from '../lib/dom';
import { slideIn, slideOut } from './slide';

/** A full-screen page over the current tab. Closes with its back button, Escape or Android back. */
export function openPanel(title: string, ...content: Child[]) {
  const returnFocus = document.activeElement as HTMLElement | null;
  const heading = h('h1', { tabindex: '-1' }, title);
  let open = true;
  const close = Object.assign(() => {
    if (!open) return;
    open = false;
    release();
    close.onclose?.();
    panel.classList.add('is-leaving');
    panel.inert = true;
    slideOut(panel, undefined, () => panel.remove());
    returnFocus?.focus?.({ preventScroll: true });
  }, { onclose: undefined as (() => void) | undefined });
  const panel = h('section', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('header', { class: 'panel-head' }, iconButton('back', 'Back', close), heading),
    h('div', { class: 'panel-body' }, content));
  const release = pushBack(close);
  document.body.append(panel);
  slideIn(panel);
  heading.focus({ preventScroll: true });
  return close;
}

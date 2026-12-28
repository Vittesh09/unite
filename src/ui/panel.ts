import { pushBack } from '../lib/back';
import { h, iconButton, type Child } from '../lib/dom';
import { slideIn, slideOut } from './slide';

/** A full-screen page over the current tab. Closes with its back button, Escape or Android back. A `.find-sky` button goes up beside the title. */
export function openPanel(title: string, ...content: Child[]) {
  const corner = content.filter((c): c is HTMLElement => c instanceof HTMLElement && c.classList.contains('find-sky'));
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
  // News and stories fill the whole page, with the title over them.
  const whole = ['news', 'tale'].find((name) => content.some((c) => c instanceof HTMLElement && c.classList.contains(name)));
  const panel = h('section', { class: `panel ${whole ? `is-${whole}` : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('header', { class: 'panel-head' }, iconButton('back', 'Back', close), heading, corner),
    h('div', { class: 'panel-body' }, content.filter((c) => !corner.includes(c as HTMLElement))));
  const release = pushBack(close);
  document.body.append(panel);
  slideIn(panel);
  heading.focus({ preventScroll: true });
  return close;
}

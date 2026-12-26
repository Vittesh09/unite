import { h } from '../lib/dom';

let region: HTMLElement | null = null;
let timer = 0;

/** `undo` puts a button beside the words, and gives longer to reach it. */
export function toast(message: string, undo?: () => void) {
  if (!region) {
    region = h('div', { class: 'toast', role: 'status' });
    document.body.append(region);
  }
  const { classList } = region;
  const button = undo && h('button', { type: 'button', onclick: () => { classList.remove('is-visible'); undo(); } }, 'Undo');
  region.replaceChildren(message, ...(button ? [button] : []));
  classList.add('is-visible');
  window.clearTimeout(timer);
  timer = window.setTimeout(() => classList.remove('is-visible'), undo ? 7000 : 3200);
}

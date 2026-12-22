import { h } from '../lib/dom';

let region: HTMLElement | null = null;
let timer = 0;

export function toast(message: string) {
  if (!region) {
    region = h('div', { class: 'toast', role: 'status' });
    document.body.append(region);
  }
  const { classList } = region;
  region.textContent = message;
  classList.add('is-visible');
  window.clearTimeout(timer);
  timer = window.setTimeout(() => classList.remove('is-visible'), 3200);
}

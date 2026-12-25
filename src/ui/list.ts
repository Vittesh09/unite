import { h, icon, type Child } from '../lib/dom';

/** A line in a list that opens something. `lead` sits on the left: a date, a number, a picture. */
export const lineButton = (lead: Child, title: string, detail: Child, onclick: () => void) =>
  h('li', {}, h('button', { type: 'button', class: 'event', onclick }, lead,
    h('span', { class: 'event-text' }, h('strong', {}, title), detail ? h('span', {}, detail) : null), icon('next')));

export const fact = (label: string, value: Child) => h('div', {}, h('dt', {}, label), h('dd', {}, value));

/** Run `tick` now and every `ms` until `el` leaves the page. */
export function whileShown(el: HTMLElement, ms: number, tick: () => void) {
  tick();
  const timer = window.setInterval(() => { if (el.isConnected) tick(); else window.clearInterval(timer); }, ms);
}

export function switchRow(label: string, hint: string | null, on: boolean, change: (on: boolean, input: HTMLInputElement) => void) {
  return h('label', { class: 'switch-row' }, h('span', {}, label, hint ? h('small', {}, hint) : null),
    h('input', {
      type: 'checkbox', class: 'switch', role: 'switch', checked: on,
      onchange: (event: Event) => { const input = event.target as HTMLInputElement; change(input.checked, input); },
    }));
}

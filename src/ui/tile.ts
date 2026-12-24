import { h, type Child } from '../lib/dom';

/** A picture with a few words over its foot. Without a picture it is a dark sky. */
export function tile(kind: string | null, title: string, note: Child, onclick: () => void, image?: string) {
  const el = h('button', { type: 'button', class: `tile ${image ? '' : 'is-plain'}`, onclick },
    image ? h('img', { src: image, alt: '', loading: 'lazy', onerror: (e: Event) => { (e.target as HTMLElement).remove(); el.classList.add('is-plain'); } }) : null,
    h('span', { class: 'tile-text' }, kind ? h('span', {}, kind) : null, h('strong', {}, title), note ? h('span', {}, note) : null));
  return el;
}

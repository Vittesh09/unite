import { h } from '../lib/dom';
import { imageFor, starColor, type SkyObject } from '../sky/catalogue';

/** A photo where we have one, a star in its true colour, or nothing. */
export function objectArt(object: SkyObject, cls = ''): HTMLElement | null {
  const image = imageFor(object);
  if (image) return h('img', { class: `art ${cls}`, src: image, alt: '' });
  if (object.kind === 'star') return h('span', { class: `art art-star ${cls}`, style: { '--star': starColor(object.bv) } });
  return null;
}

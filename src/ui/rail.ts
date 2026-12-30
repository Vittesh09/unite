import { h, type Child } from '../lib/dom';
import { keepLevel } from './level';

/** A row to swipe sideways. It runs off the edge of the screen, so it reads as a row with more in it. Dates start at one height all along it. */
export const rail = (label: string, items: Child[], cls = '') => keepLevel(h('div', { class: `rail ${cls}`, role: 'group', 'aria-label': label }, items));

/** A picture, a name and a word or two. A name such as Chandrayaan-3 is never split at its dash. */
export const railItem = (art: Child, title: string, note: Child, onclick: (() => void) | null, cls = '') => {
  const content = [art ? h('span', { class: 'rail-art' }, art) : null, h('strong', {}, title.replace(/-(?=\d)/g, '\u2011')), note ? h('span', { class: 'rail-note' }, note) : null];
  return onclick ? h('button', { type: 'button', class: `rail-item ${cls}`, onclick }, content) : h('div', { class: `rail-item ${cls}` }, content);
};

export const sectionHead = (title: string, link?: string, onclick?: () => void) => h('div', { class: 'section-head' }, h('h2', {}, title),
  link ? h('button', { type: 'button', class: 'link', onclick }, link) : null);

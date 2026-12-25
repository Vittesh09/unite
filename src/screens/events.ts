import { DAY_MS, moonInfo } from '../astro/ephemeris';
import { upcomingSkyEvents, type SkyEvent } from '../astro/sky-events';
import { h, icon } from '../lib/dom';
import { formatDay, formatTime } from '../lib/format';
import { getState } from '../lib/store';
import { bell } from '../ui/bells';
import { proMark } from '../ui/pro-mark';
import { drawMoon } from '../ui/moon-disc';
import { openPanel } from '../ui/panel';
import { openEclipse } from './eclipse';

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const month = new Intl.DateTimeFormat(undefined, { month: 'short' });

export const dateBlock = (date: Date) => h('time', { class: 'date-block', datetime: date.toISOString() },
  h('strong', {}, date.getDate()), h('span', {}, month.format(date)),
  // The next eclipse can be years away, so say which year.
  Date.now() + 300 * DAY_MS < date.getTime() ? h('span', {}, date.getFullYear()) : null);

export function row(date: Date, title: string, detail: string, onclick: (() => void) | null) {
  const content = [dateBlock(date), h('span', { class: 'event-text' }, h('strong', {}, title), h('span', {}, detail))];
  return h('li', {}, onclick
    ? h('button', { type: 'button', class: 'event', onclick }, content, icon('next'))
    : h('div', { class: 'event' }, content));
}

/** A small picture of what the event is about. */
export function eventArt(event: SkyEvent) {
  const { target, id } = event;
  if (id.startsWith('solar-')) return h('i', { class: 'bitten-sun' });
  if (id.startsWith('season-')) return h('img', { src: 'images/sun.webp', alt: '' });
  if (target === 'Moon') {
    const disc = h('canvas');
    void drawMoon(disc, 56, moonInfo(event.date).angle, getState().place.lat < 0).catch(() => {});
    return disc;
  }
  if (typeof target === 'string') return h('img', { src: `images/${target.toLowerCase()}.webp`, alt: '' });
  return h('span', { class: 'meteors' }, h('i'), h('i'), h('i'));
}

export interface EventActions { openSkyEvent(event: SkyEvent): void }

/** What tapping an event does. The solstices have nothing to point at. */
export const openEvent = (event: SkyEvent, { openSkyEvent }: EventActions) => {
  if (event.id.startsWith('solar-')) openEclipse();
  else if (event.target) openSkyEvent(event);
  else openPanel(event.title, h('p', { class: 'lead' }, event.detail), h('dl', { class: 'facts' }, h('div', {}, h('dt', {}, 'When'), h('dd', {}, `${formatDay(event.date)}, ${formatTime(event.date)}`))));
};

const monthYear = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });

export function openEvents(actions: EventActions) {
  const eventRow = (event: SkyEvent) => h('li', { class: 'event-with-bell' },
    h('button', { type: 'button', class: 'event', onclick: () => openEvent(event, actions) }, h('time', { class: 'date-block', datetime: event.date.toISOString() }, h('strong', {}, event.date.getDate()), h('span', {}, weekday.format(event.date))),
      h('span', { class: 'event-text' }, h('strong', {}, event.title), h('span', {}, event.short)), h('span', { class: 'event-art' }, eventArt(event))),
    bell(event));

  const months = new Map<string, SkyEvent[]>();
  upcomingSkyEvents(new Date(), getState().place).forEach((e) => { const key = monthYear.format(e.date); months.set(key, [...months.get(key) ?? [], e]); });
  openPanel('Events', h('div', { class: 'events-body' },
    [...months].map(([name, events], i) => h('section', {}, h('h2', { class: 'month' }, name, i ? null : h('span', { class: 'month-bells' }, icon('bell'), proMark())), h('ul', { class: 'event-list' }, events.map(eventRow))))));
}

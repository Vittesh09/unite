import meetups from '../data/meetups.json';
import { DAY_MS, moonInfo } from '../astro/ephemeris';
import { upcomingSkyEvents, type SkyEvent } from '../astro/sky-events';
import { h, icon } from '../lib/dom';
import { formatDay, formatTime } from '../lib/format';
import { getState, update } from '../lib/store';
import { bell } from '../ui/bells';
import { drawMoon } from '../ui/moon-disc';
import { openPanel } from '../ui/panel';
import { openEclipse } from './eclipse';
import { toast } from '../ui/toast';

export type Meetup = (typeof meetups)[number];

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const month = new Intl.DateTimeFormat(undefined, { month: 'short' });

export const upcomingMeetups = (all: Meetup[], now: Date) =>
  all.filter((m) => new Date(m.when) > now).sort((a, b) => Date.parse(a.when) - Date.parse(b.when));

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

export interface EventActions { openSkyEvent(event: SkyEvent): void; openSkyAt(time: Date): void }

/** What tapping an event does. The solstices have nothing to point at. */
export const openEvent = (event: SkyEvent, { openSkyEvent }: EventActions) => {
  if (event.id.startsWith('solar-')) openEclipse();
  else if (event.target) openSkyEvent(event);
  else openPanel(event.title, h('p', { class: 'lead' }, event.detail), h('dl', { class: 'facts' }, h('div', {}, h('dt', {}, 'When'), h('dd', {}, `${formatDay(event.date)}, ${formatTime(event.date)}`))));
};

const monthYear = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });

export function openEvents(actions: EventActions) {
  const list = h('div', { class: 'events-body' });
  let tab: 'sky' | 'meetups' = 'sky';

  const tabs = h('div', { class: 'segments', role: 'group', 'aria-label': 'Kind of event' },
    (['sky', 'meetups'] as const).map((key) => h('button', {
      type: 'button', 'data-key': key, onclick: () => { tab = key; render(); },
    }, key === 'sky' ? 'In the sky' : 'Meetups')));

  const eventRow = (event: SkyEvent) => h('li', { class: 'event-with-bell' },
    h('button', { type: 'button', class: 'event', onclick: () => openEvent(event, actions) }, h('time', { class: 'date-block', datetime: event.date.toISOString() }, h('strong', {}, event.date.getDate()), h('span', {}, weekday.format(event.date))),
      h('span', { class: 'event-text' }, h('strong', {}, event.title), h('span', {}, event.short)), h('span', { class: 'event-art' }, eventArt(event))),
    bell(event));

  function openMeetup(meetup: Meetup) {
    const date = new Date(meetup.when);
    const isSaved = () => getState().savedMeetups.includes(meetup.id);
    const save = h('button', { type: 'button', class: 'button button-primary' });
    const paint = () => { save.textContent = isSaved() ? 'Remove from saved' : 'Save this meetup'; };
    save.onclick = () => {
      const saved = getState().savedMeetups.filter((id) => id !== meetup.id);
      if (!isSaved()) saved.push(meetup.id);
      update({ savedMeetups: saved });
      paint();
      toast(isSaved() ? 'Saved on this phone. Contact the host to book a place.' : 'Removed');
    };
    paint();
    const fact = (label: string, value: string) => h('div', {}, h('dt', {}, label), h('dd', {}, value));
    openPanel(meetup.title,
      h('p', { class: 'lead' }, meetup.description),
      h('dl', { class: 'facts' }, fact('When', `${formatDay(date)}, ${formatTime(date)}`), fact('Length', meetup.duration),
        fact('Where', meetup.place), fact('Host', meetup.host), fact('Price', meetup.priceLabel), fact('Group size', `Up to ${meetup.capacity}`)),
      h('p', {}, meetup.skyHint),
      h('div', { class: 'button-row' }, save, h('button', { type: 'button', class: 'button', onclick: () => actions.openSkyAt(date) }, 'Open sky for this night')));
  }

  function render() {
    const now = new Date();
    const coming = upcomingMeetups(meetups, now);
    // The switch only earns its place when there is a meetup to show.
    tabs.hidden = !coming.length;
    if (!coming.length) tab = 'sky';
    tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === tab)));
    if (tab === 'sky') {
      const months = new Map<string, SkyEvent[]>();
      upcomingSkyEvents(now, getState().place).forEach((e) => { const key = monthYear.format(e.date); months.set(key, [...months.get(key) ?? [], e]); });
      list.replaceChildren(...[...months].map(([name, events]) => h('section', {}, h('h2', {}, name), h('ul', { class: 'event-list' }, events.map(eventRow)))));
      return;
    }
    list.replaceChildren(h('ul', { class: 'event-list' }, coming.map((m) => row(new Date(m.when), m.title, `${formatTime(new Date(m.when))} at ${m.place}`, () => openMeetup(m)))));
  }

  render();
  openPanel('Events', tabs, list);
}

/** What the Home, Moments and Prints pages all need. */
import './page';
import { cities, type City } from '../../src/lib/cities';
import { h } from '../../src/lib/dom';
import { KINDS, type Kind, type Moment } from '../../src/pro/moments';
import { nightFrom } from '../../src/pro/order-code';

export const kinds = Object.keys(KINDS) as Kind[];
export const isKind = (text: string): text is Kind => kinds.includes(text as Kind);

const home = Intl.DateTimeFormat().resolvedOptions().timeZone;
/** A fair first guess that asks for nothing: the first city on this device's clock, or Mumbai. */
export const guess = (): City => cities.find((c) => c.zone === home && c.zone !== 'Asia/Kolkata') ?? cities.find((c) => c.name === 'Mumbai')!;
export const cityCalled = (name: string) => cities.find((c) => c.name === name) ?? guess();
export const fillCities = (select: HTMLSelectElement, chosen = guess().name) =>
  select.replaceChildren(...cities.map((c) => h('option', { selected: c.name === chosen }, c.name)));

export function sample(kind: Kind, city = guess()): Moment {
  const { words, hint, style, sample: [date, time] } = KINDS[kind];
  return { id: '', kind, title: words || (kind === 'baby' ? '' : hint), date, time, place: { lat: city.lat, lon: city.lon }, placeName: city.name, zone: city.zone, style, names: false, parts: [] };
}

/** The night in a shared link, or null if the link was cut short. */
export function momentFromLink(): Moment | null {
  const m = nightFrom(location.hash.slice(1));
  return m && { ...m, parts: [] };
}

/** Runs once, just before `el` scrolls into view. */
export function whenNear(el: Element, run: () => void, margin = '400px') {
  const seen = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { seen.disconnect(); run(); } }, { rootMargin: margin });
  seen.observe(el);
}

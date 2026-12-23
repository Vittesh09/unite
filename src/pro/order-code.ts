/** What a framed print costs and what goes on it. Used by the app, the website and the order server, so it draws nothing and stores nothing. */
import { isValidPlace } from '../lib/store';
import type { Kind, Moment } from './moments';
import type { StyleName } from './poster';

/** When a sky is shown for a night whose time isn't known. */
export const UNKNOWN_TIME = '21:00';

/** Whether the time is one somebody gave, and not one filled in for them. */
export const knowsTime = (m: Moment) => !m.noTime && (!!m.timeSet || m.time !== UNKNOWN_TIME);

export const SIZES = [
  { id: 'A3', name: 'Large', note: 'A3, 30 by 42 cm', price: 1500 },
  { id: 'A4', name: 'Small', note: 'A4, 21 by 30 cm', price: 1150 },
] as const;
export type Size = (typeof SIZES)[number]['id'];
export const sizeOf = (id: unknown) => SIZES.find((s) => s.id === id);
export const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

/** The order of both lists is part of every code already given out, so only ever add to the end. */
const CODED: Kind[] = ['met', 'wedding', 'baby', 'other'];
export const LOOKS: StyleName[] = ['Midnight', 'Dusk', 'Paper'];
const checksum = (bytes: Uint8Array) => bytes.reduce((sum, b) => (sum * 31 + b) % 65_521, 7);

/** Everything needed to draw this poster again, as one word that survives a web address and a copy and paste. */
export function posterCode(m: Moment): string {
  // Whatever is true of few posters goes last, and only as far as it is needed.
  const flags = [m.noTime, m.timeSet && m.time === UNKNOWN_TIME, m.noPlace].map((f) => (f ? 1 : 0));
  while (flags.length && !flags.at(-1)) flags.pop();
  const parts = [CODED.indexOf(m.kind), m.date, m.time, m.place.lat.toFixed(2), m.place.lon.toFixed(2), m.zone, LOOKS.indexOf(m.style), m.names ? 1 : 0, m.placeName, m.title.trim(), ...flags];
  const bytes = new TextEncoder().encode(JSON.stringify(parts).slice(1, -1));
  const sum = checksum(bytes);
  return btoa(String.fromCharCode(sum >> 8, sum & 255, ...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The poster a code stands for, or null if any of it was lost or changed. */
export function readCode(text: string): Moment | null {
  try {
    const all = Uint8Array.from(atob(text.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const bytes = all.slice(2);
    if (checksum(bytes) !== all[0] * 256 + all[1]) return null;
    const [kind, date, time, lat, lon, zone, style, names, placeName, title, noTime, timeSet, noPlace] = JSON.parse(`[${new TextDecoder().decode(bytes)}]`);
    if (!CODED[kind] || !LOOKS[style] || !isValidPlace(+lat, +lon)) return null;
    return { id: '', kind: CODED[kind], date, time, place: { lat: +lat, lon: +lon }, zone, style: LOOKS[style], names: !!names, placeName, title, ...(noTime ? { noTime: true } : {}), ...(timeSet ? { timeSet: true } : {}), ...(noPlace ? { noPlace: true } : {}), parts: ['print'] };
  } catch {
    return null;
  }
}

/** The night in a code that came from outside, such as a shared link, or null if it can't be drawn. */
export function nightFrom(text: string): Moment | null {
  const m = readCode(text);
  if (!m || !/^\d{4}-\d\d-\d\d$/.test(m.date) || !/^\d\d:\d\d$/.test(m.time) || Number.isNaN(Date.parse(`${m.date}T${m.time}:00Z`))) return null;
  try { new Intl.DateTimeFormat('en', { timeZone: m.zone }); } catch { return null; }
  return { ...m, title: String(m.title).slice(0, 40), placeName: String(m.placeName).slice(0, 40) };
}

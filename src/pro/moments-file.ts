/** Someone's Moments as one small file. They keep it where they like, and Unite reads it back on this phone or another. */
import { getState, isValidPlace, update } from '../lib/store';
import { KINDS, type Moment } from './moments';
import { STYLES } from './poster';

const KIND = 'unite-moments';
/** Far more than anyone keeps, and still quick to read. */
const MOST = 2000;

export const momentsFile = (moments: Moment[]) => JSON.stringify({ kind: KIND, version: 1, moments }, null, 1);
export const fileName = (now: Date) => `unite-moments-${[now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')}.json`;

const isZone = (zone: unknown) => { try { return typeof zone === 'string' && !!new Intl.DateTimeFormat('en', { timeZone: zone }); } catch { return false; } };
const isDay = (date: unknown) => typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) && new Date(`${date}T12:00:00Z`).toJSON()?.startsWith(date);

const has = (all: object, name: unknown) => Object.keys(all).includes(name as string);

/** A file can come from anywhere, so only what a Moment is made of is taken from it, and only when it makes sense. */
function asMoment(found: unknown): Moment | null {
  const m = (found ?? {}) as Partial<Moment>;
  if (typeof m.id !== 'string' || !m.id || m.id.length > 40 || !has(KINDS, m.kind) || !has(STYLES, m.style)) return null;
  if (!isDay(m.date) || typeof m.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(m.time) || !isZone(m.zone)) return null;
  if (!m.place || !isValidPlace(m.place.lat, m.place.lon)) return null;
  return {
    id: m.id, kind: m.kind!, title: String(m.title ?? '').slice(0, 40), date: m.date!, time: m.time, zone: m.zone!, style: m.style!, names: m.names === true,
    place: { lat: m.place.lat, lon: m.place.lon }, placeName: String(m.placeName ?? '').slice(0, 80),
    ...(m.noTime === true ? { noTime: true } : {}), ...(m.timeSet === true ? { timeSet: true } : {}), ...(m.noPlace === true ? { noPlace: true } : {}),
  };
}

/** Null when it isn't a file of Moments at all. */
export function readMoments(text: string): Moment[] | null {
  try {
    const file = JSON.parse(text) as { kind?: string; moments?: unknown[] };
    if (file?.kind !== KIND || !Array.isArray(file.moments)) return null;
    return file.moments.slice(0, MOST).map(asMoment).filter((m) => m !== null);
  } catch {
    return null;
  }
}

/** Adds the ones that aren't here. One that is here stays as it is, because it may have been changed since. Says how many came back. */
export function bringBack(found: Moment[]): number {
  const { moments } = getState();
  const here = new Set(moments.map((m) => m.id));
  const missing = found.filter((m) => !here.has(m.id) && !!here.add(m.id));
  if (missing.length) update({ moments: [...moments, ...missing] });
  return missing.length;
}

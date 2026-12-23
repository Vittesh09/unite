/** What stays true of the Moon for a whole day somewhere, for a night whose time isn't known. */
import { DAY_MS, moonInfo } from '../astro/ephemeris';
import { timeIn } from '../lib/cities';
import { birthStar } from './nakshatra';

const PRINCIPAL = ['New Moon', 'First quarter', 'Full Moon', 'Last quarter'];
const BETWEEN = ['Waxing crescent', 'Waxing gibbous', 'Waning gibbous', 'Waning crescent'];
const percent = (at: number) => Math.round(moonInfo(new Date(at)).lit * 100);

export function moonThatDay(date: string, zone: string) {
  const next = new Date(Date.parse(`${date}T12:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
  const [start, end] = [timeIn(zone, date, '00:00').getTime(), timeIn(zone, next, '00:00').getTime() - 1];
  const [from, to] = [start, end].map((at) => Math.floor(moonInfo(new Date(at)).angle / 90));
  // The Moon is full, new or half on a day only if it reaches it that day. Otherwise it is on its way for all of it.
  const phase = from === to ? BETWEEN[from] : PRINCIPAL[to];
  const through = [0, 0.25, 0.5, 0.75, 1].map((part) => start + (end - start) * part);
  const lit = percent(start);
  const steady = through.every((at) => percent(at) === lit);
  // A fast Moon can cross one in under a day, so there may be three.
  const nakshatras = [...new Set(through.map((at) => birthStar(new Date(at)).nakshatra))];
  return { phase: steady ? `${phase}, ${lit}% lit` : phase, nakshatras };
}

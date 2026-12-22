import list from '../data/cities.json';
import type { LatLon } from '../astro/ephemeris';

export interface City extends LatLon { name: string; zone: string }
export const cities: City[] = (list as [string, number, number, string?][]).map(([name, lat, lon, zone]) => ({ name, lat, lon, zone: zone ?? 'Asia/Kolkata' }));

/** The moment a clock in `zone` shows this date and time. */
export function timeIn(zone: string, date: string, time: string): Date {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  const shown = (at: number) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(at).map((x) => [x.type, x.value]));
    return Date.parse(`${p.year.padStart(4, '0')}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}Z`);
  };
  // The second pass settles nights when the clocks change.
  let at = wanted;
  for (let i = 0; i < 2; i += 1) at += wanted - shown(at);
  return new Date(at);
}

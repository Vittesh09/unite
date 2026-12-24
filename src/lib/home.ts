/** Where to start before anyone has said where they are: the largest city that keeps the same time as the phone. */
import list from '../data/zone-cities.json';

const zones = list as unknown as Record<string, [name: string, lat: number, lon: number]>;
/** Names phones still use for zones that have been renamed. */
const RENAMED: Record<string, string> = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Rangoon': 'Asia/Yangon', 'Europe/Kyiv': 'Europe/Kiev', 'America/Nuuk': 'America/Godthab' };

export function zoneOf(name: string): string {
  const now = RENAMED[name] ?? name;
  if (now in zones) return now;
  const city = `/${now.split('/').at(-1)}`;
  return Object.keys(zones).find((z) => z.endsWith(city)) ?? now;
}

export const homeZone = zoneOf(Intl.DateTimeFormat().resolvedOptions().timeZone);
const [name, lat, lon] = zones[homeZone] ?? zones['Asia/Kolkata'];
export const home = homeZone === 'Asia/Kolkata' ? { name: 'Mumbai', lat: 19.076, lon: 72.8777 } : { name, lat, lon };

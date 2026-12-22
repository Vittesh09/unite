import type { Direction } from '../astro/ephemeris';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const hourFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric' });
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const yearFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export const formatTime = (date: Date | null) => (date ? timeFormat.format(date) : 'None');
export const formatHour = (date: Date) => hourFormat.format(date);
export const formatDay = (date: Date) =>
  (date.getFullYear() === new Date().getFullYear() ? dayFormat : yearFormat).format(date);

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
export const daysBetween = (from: Date, to: Date) => Math.round((startOfDay(to) - startOfDay(from)) / 86_400_000);

export function relativeDay(date: Date, now = new Date()): string {
  const days = daysBetween(now, date);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return formatDay(date);
}

const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
export const compassPoint = (az: number) => COMPASS[Math.round(((az % 360) + 360) % 360 / 45) % 8];
export const compassShort = (az: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((az % 360) + 360) % 360 / 45) % 8];

export const describeDirection = ({ alt, az }: Direction) =>
  (alt < 0 ? 'Below the horizon' : `${Math.round(alt)}° up in the ${compassPoint(az)}`);

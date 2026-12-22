/** Reminders the phone shows by itself. They are planned ahead, so they work without a connection. */
import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { upcomingSkyEvents, type SkyEvent } from '../astro/sky-events';
import { compassPoint, formatTime } from '../lib/format';
import { readLive } from '../lib/live';
import { getState } from '../lib/store';
import { findPasses } from '../space/orbits';
import type { Launch } from '../space/news';
import { ISS, orbit, TIANGONG } from '../space/satellites';

const MINUTE = 60_000;
/** iPhones hold at most 64 waiting reminders. */
const LIMIT = 60;

/** Worked-out times shift by minutes between runs, so an event is known by its name and month. */
export const bellKey = ({ title, date }: SkyEvent) => `${title} ${date.getFullYear()}-${date.getMonth() + 1}`;

export function plannedAlerts(now: Date): Omit<LocalNotificationSchema, 'id'>[] {
  const { alerts, bells, place } = getState();
  const list: { at: Date; title: string; body: string }[] = [];
  if (alerts.stations) {
    for (const [norad, name] of [[ISS, 'The space station'], [TIANGONG, 'Tiangong']] as const) {
      for (const pass of findPasses(orbit(norad), place, now, 10)) {
        // Low passes are easy to miss and not worth an interruption.
        if (!pass.visible || pass.peak.alt < 25) continue;
        list.push({
          at: new Date(pass.start.getTime() - 10 * MINUTE),
          title: `${name} passes over in 10 minutes`,
          body: `Look ${compassPoint(pass.from.az)} at ${formatTime(pass.start)}. It climbs to ${Math.round(pass.peak.alt)}° and leaves towards the ${compassPoint(pass.to.az)}.`,
        });
      }
    }
  }
  if (alerts.events || bells.length) {
    for (const event of upcomingSkyEvents(now, place)) {
      if (!alerts.events && !bells.includes(bellKey(event))) continue;
      const evening = new Date(event.date);
      // Half past six on the evening of the event, or the evening before for one in the small hours.
      if (evening.getHours() < 12) evening.setDate(evening.getDate() - 1);
      evening.setHours(18, 30, 0, 0);
      list.push({ at: evening, title: event.title, body: event.detail });
    }
  }
  if (alerts.launches) {
    for (const launch of readLive<Launch[]>('launches', 0)?.data ?? []) {
      if (!/second|minute/i.test(launch.precision) || launch.status !== 'Go') continue;
      list.push({ at: new Date(Date.parse(launch.net) - 30 * MINUTE), title: `${launch.rocket} launches in 30 minutes`, body: `${launch.name}. Check ISRO’s channel for the live broadcast.` });
    }
  }
  return list.filter((a) => a.at > now).sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, LIMIT)
    .map(({ at, title, body }) => ({ title, body, schedule: { at } }));
}

export const canAlert = () => Capacitor.isNativePlatform();

export async function askToAlert(): Promise<boolean> {
  if (!canAlert()) return false;
  try {
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  } catch {
    return false;
  }
}

let queue = Promise.resolve();
/** Replace every waiting reminder with a fresh set. Runs one at a time so sets never mix. */
export function planAlerts(): Promise<void> {
  if (!canAlert()) return Promise.resolve();
  queue = queue.then(async () => {
    const { notifications: waiting } = await LocalNotifications.getPending();
    if (waiting.length) await LocalNotifications.cancel({ notifications: waiting.map(({ id }) => ({ id })) });
    const { alerts, bells } = getState();
    if (!alerts.stations && !alerts.events && !alerts.launches && !bells.length) return;
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
    const notifications = plannedAlerts(new Date()).map((n, i) => ({ ...n, id: i + 1 }));
    if (notifications.length) await LocalNotifications.schedule({ notifications });
  }).catch(() => { /* The next start plans them again. */ });
  return queue;
}

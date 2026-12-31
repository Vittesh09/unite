/** Gives the Home Screen widgets the place and the events the app shows. They draw the sky by themselves. */
import { registerPlugin } from '@capacitor/core';
import { bodyDirection, DAY_MS, fixedDirection, sunAltitude, type Direction, type LatLon } from '../astro/ephemeris';
import { noonBefore } from '../astro/night';
import { upcomingSkyEvents, type SkyEvent } from '../astro/sky-events';
import { whereIs } from '../astro/tonight-line';
import { opened, whenStill } from './opened';
import { getState, subscribe } from './store';

export interface WidgetEvent { title: string; where: string; at: number; art: string }

/** Enough for a phone that opens Unite a few times a year, and quick to work out. After that the widget finds the Moon and meteors itself. */
const DAYS = 120;
const TEN_MINUTES = 600_000;

/** What the widget draws: `Moon+Jupiter` for the two side by side, otherwise one thing. */
function artOf({ id, target }: SkyEvent): string {
  if (id.startsWith('lunar-')) return 'lunar';
  if (id.startsWith('solar-')) return 'solar';
  if (id.startsWith('meeting-')) return `Moon+${String(target)}`;
  return typeof target === 'string' ? target : 'meteors';
}

/** When someone could first go out and see it that night, rather than when it is highest at 3 in the morning. */
function firstSeen(event: SkyEvent, place: LatLon): { at: Date; spot: Direction } | null {
  const { target, date } = event;
  if (!target) return null;
  const spotAt = (time: Date) => (typeof target === 'string' ? bodyDirection(target, time, place) : fixedDirection(target, time, place));
  // An eclipse happens when it happens.
  if (event.start) return { at: event.start, spot: spotAt(event.start) };
  const from = noonBefore(date, 0, place).getTime();
  for (let t = from; t < from + DAY_MS; t += TEN_MINUTES) {
    const at = new Date(t);
    if (sunAltitude(at, place) > -8) continue;
    const spot = spotAt(at);
    if (spot.alt >= 8) return { at, spot };
  }
  return null;
}

/** The events worth planning an evening around, soonest first, for the coming months. */
export function widgetEvents(now: Date, place: LatLon): WidgetEvent[] {
  return upcomingSkyEvents(new Date(now.getTime() - DAY_MS / 2), place, DAYS)
    .filter(({ priority, target }) => priority <= 2 && target)
    .flatMap((event) => {
      const seen = firstSeen(event, place);
      return seen ? [{ title: event.title, where: seen.spot.alt > 0 ? whereIs(seen.spot) : '', at: seen.at.getTime(), art: artOf(event) }] : [];
    })
    .filter(({ at }) => at > now.getTime() - 3_600_000)
    .sort((a, b) => a.at - b.at);
}

/** On phones only. The place goes at once, and the events once the app is quiet. */
export function startWidgets() {
  const widgets = registerPlugin<{ refresh(options: { lat: number; lon: number; events?: WidgetEvent[] }): Promise<void> }>('MoonWidget');
  const send = (events?: WidgetEvent[]) => { const { lat, lon } = getState().place; widgets.refresh({ lat, lon, events }).catch(() => {}); };
  const sendAll = () => send(widgetEvents(new Date(), getState().place));
  let waiting = 0;
  const soon = (ms: number) => { window.clearTimeout(waiting); waiting = window.setTimeout(sendAll, ms); };
  send();
  // Never while the opening plays, which is long on the first visit.
  void opened.then(() => whenStill(9000, sendAll));
  subscribe((_, changed) => { if (changed.has('place')) soon(1500); });
}

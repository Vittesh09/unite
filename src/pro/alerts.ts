/**
 * Notifications the phone shows by itself. They are worked out ahead for one place, so they need no server and no connection,
 * and the person's location is only read while Unite is open.
 */
import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { DAY_MS } from '../astro/ephemeris';
import { upcomingSkyEvents, type Priority, type SkyEvent } from '../astro/sky-events';
import { compassPoint, daysBetween, formatTime } from '../lib/format';
import { getState, update, type Alerts, type AlertTarget, type Notice } from '../lib/store';
import { findPasses } from '../space/orbits';
import { comingLaunches, isPrivate, isStarlink, rocketOf, savedLaunches, type Whose } from '../space/news';
import { ISS, orbit, satellites, TIANGONG } from '../space/satellites';
import { hasPro } from './access';

const MINUTE = 60_000;
/** iPhones hold at most 64 waiting notifications. */
const LIMIT = 60;
/** Orbits drift, so passes further off than this would be minutes out. */
const PASS_DAYS = 10;
/** Working out passes is slow, so those too faint to see are only planned for a few days. */
const FAINT_DAYS = 4;
/** Nothing is sent between half past ten at night and half past five in the morning. */
const QUIET = [22.5, 5.5] as const;

/** `clock` is the title for a phone that may deliver late, where a countdown would be wrong. `later` is for reading hours afterwards, where “tonight” would be wrong too. */
export interface Alert { at: Date; priority: Priority; title: string; clock?: string; later?: string; body: string; open?: AlertTarget }

/** Worked-out times shift by minutes between runs, so an event is known by its name and month. */
export const bellKey = ({ title, date }: SkyEvent) => `${title} ${date.getFullYear()}-${date.getMonth() + 1}`;

/** The big ones are free. How much more to send is part of Pro. */
export const alertLevel = (): Priority => (hasPro() ? getState().alertLevel : 1);
export const isCovered = (event: SkyEvent) => getState().alerts.events && event.priority <= alertLevel();

const isQuiet = (at: Date) => { const hour = at.getHours() + at.getMinutes() / 60; return hour >= QUIET[0] || hour < QUIET[1]; };
const eveningOf = (date: Date, days = 0) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 18, 30);
/** Nine in the evening, before a launch in the night. */
const bedtimeOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getHours() < 12 ? 1 : 0), 21);

function whenFrom(at: Date, date: Date) {
  const days = daysBetween(at, date);
  if (days === 1 && date.getHours() < 5) return 'tonight';
  return days ? 'tomorrow' : date.getHours() >= 17 ? 'tonight' : 'today';
}

function eventAlerts(event: SkyEvent): Alert[] {
  const { title, detail, date, priority, target, start } = event;
  const open = target ? { date: date.getTime(), target, pass: false } : undefined;
  if (start) {
    // An eclipse is worth planning for: the evening before, then just as it starts.
    const eve = eveningOf(start, -1);
    return [
      { at: eve, priority, title: `${title} ${whenFrom(eve, start)}`, later: title, body: `It starts at ${formatTime(start)}. ${detail}`, open },
      { at: new Date(start.getTime() - 30 * MINUTE), priority, title: `${title} starts in 30 minutes`, clock: `${title} starts at ${formatTime(start)}`, body: detail, open },
    ];
  }
  // The evening of the event, or the evening before for one in the small hours.
  const evening = eveningOf(date, date.getHours() < 12 ? -1 : 0);
  const main = { at: evening, priority, title, body: detail, open };
  return priority === 1 ? [{ ...main, at: eveningOf(evening, -1), title: `Tomorrow night: ${title}`, later: title }, main] : [main];
}

/** A pass right overhead is unmissable. A low one is easy to lose behind a building. */
export const passPriority = (highest: number): Priority | null => (highest >= 70 ? 1 : highest >= 40 ? 2 : highest >= 25 ? 3 : null);

function stationAlerts(now: Date, level: Priority): Alert[] {
  const { place } = getState();
  const all = ([[ISS, 'Space station'], [TIANGONG, 'Tiangong']] as const).flatMap(([norad, name]) =>
    findPasses(orbit(norad), place, now, PASS_DAYS).flatMap((pass) => {
      const priority = pass.visible ? passPriority(pass.peak.alt) : null;
      if (!priority || priority > level) return [];
      return [{
        height: pass.peak.alt, at: new Date(pass.start.getTime() - 10 * MINUTE), priority,
        title: `${name} in 10 minutes`, clock: `${name} at ${formatTime(pass.start)}`,
        body: `Look ${compassPoint(pass.from.az)} at ${formatTime(pass.start)} for a bright, steady light. It climbs to ${Math.round(pass.peak.alt)}° and leaves towards the ${compassPoint(pass.to.az)}.`,
        open: { date: pass.start.getTime(), target: satellites.find((s) => s.norad === norad)!.name, pass: true },
      }];
    })).filter(({ at }) => !isQuiet(at));
  // Two in an evening is one too many, unless everything was asked for.
  return level === 3 ? all : bestOfDay(all);
}

function bestOfDay<T extends { at: Date; height: number }>(list: T[]): T[] {
  const days = new Map<string, T>();
  for (const item of list) {
    const day = item.at.toDateString();
    if (item.height > (days.get(day)?.height ?? 0)) days.set(day, item);
  }
  return [...days.values()];
}

/** India's own satellites are too faint to see, so they are for people who asked for everything: the best one each evening. */
function faintAlerts(now: Date): Alert[] {
  const { place } = getState();
  return bestOfDay(satellites.filter((s) => s.owner.includes('ISRO')).flatMap((s) =>
    findPasses(orbit(s.norad), place, now, FAINT_DAYS).filter(({ peak }) => peak.alt >= 40 && peak.time.getHours() >= 17 && peak.time.getHours() < 22).map(({ peak }) => ({
      height: peak.alt, at: peak.time, priority: 3 as const, title: `${s.name} is above you now`, clock: `${s.name} passes over at ${formatTime(peak.time)}`,
      body: `One of India’s satellites, ${Math.round(peak.alt)}° up in the ${compassPoint(peak.az)}. It’s too faint to see, but Astro Walk shows you where it is.`,
      open: { date: peak.time.getTime(), target: s.name, pass: true },
    }))));
}

/** Whose launches there are reminders for. */
export const LAUNCH_ALERTS = ['launches', 'nasa', 'companies', 'world'] as const satisfies readonly (keyof Alerts)[];
export const anyLaunchAlerts = () => LAUNCH_ALERTS.some((key) => getState().alerts[key]);
const alertOf = (whose: Whose): keyof Alerts => (whose === 'ISRO' ? 'launches' : whose === 'NASA' ? 'nasa' : isPrivate(whose) ? 'companies' : 'world');

function launchAlerts(level: Priority): Alert[] {
  const { alerts } = getState();
  return savedLaunches().flatMap((launch) => {
    const { whose, rocket, name, net, precision, status } = launch;
    // A NASA mission on a Falcon 9 is SpaceX's launch as well.
    const maker = rocketOf(rocket);
    if (!alerts[alertOf(whose)] && !(maker && alerts[alertOf(maker)])) return [];
    if (!/second|minute/i.test(precision) || status !== 'Go') return [];
    const priority = isStarlink(launch) ? 3 : 1;
    if (priority > level) return [];
    const at = new Date(net);
    const before = new Date(at.getTime() - 30 * MINUTE);
    const body = alertOf(whose) === 'world' ? `${name}, from ${whose}.` : `${name}. Check ${whose}’s channel for the live broadcast.`;
    // Most American launches are in India's night. Those are told of before bed instead of not at all.
    return [isQuiet(before) ? { at: bedtimeOf(before), priority, title: `${rocket} launches tonight at ${formatTime(at)}`, later: `${rocket} launches at ${formatTime(at)}`, body }
      : { at: before, priority, title: `${rocket} launches in 30 minutes`, clock: `${rocket} launches at ${formatTime(at)}`, body }];
  });
}
/** Launch times move, so they are asked for again before reminders are planned. */
export const refreshLaunches = async () => { if (canAlert() && anyLaunchAlerts()) await comingLaunches(); };

/** Everything to send from now on, for the kinds and the level that are on. */
export function plannedAlerts(now: Date): Alert[] {
  const { alerts, bells, place } = getState();
  const level = alertLevel();
  const list: Alert[] = [];
  if (alerts.stations) {
    list.push(...stationAlerts(now, level), ...(level === 3 ? faintAlerts(now) : []));
    list.push({ at: eveningOf(new Date(now.getTime() + PASS_DAYS * DAY_MS)), priority: 3, title: 'More passes are coming', body: 'Open Unite to work out the next ones for where you are.' });
  }
  if (alerts.events || bells.length) {
    for (const event of upcomingSkyEvents(now, place)) {
      if (isCovered(event) || bells.includes(bellKey(event))) list.push(...eventAlerts(event));
    }
  }
  list.push(...launchAlerts(level));
  // Events on the same evening arrive as one notification, led by the biggest.
  const merged = new Map<number, Alert>();
  for (const alert of list.filter((a) => a.at > now && !isQuiet(a.at)).sort((a, b) => a.priority - b.priority)) {
    const first = merged.get(alert.at.getTime());
    merged.set(alert.at.getTime(), first ? { ...first, body: `${first.body} Also: ${alert.title}.` } : alert);
  }
  const small = (a: Alert) => (a.priority === 1 ? 0 : 1);
  return [...merged.values()].sort((a, b) => small(a) - small(b) || a.at.getTime() - b.at.getTime()).slice(0, LIMIT)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

const CHANNELS = [
  { id: 'sky-1', name: 'Big sky events', importance: 4 },
  { id: 'sky-2', name: 'Good sky events', importance: 3 },
  { id: 'sky-3', name: 'Everything else', importance: 2 },
] as const;

/** Named by its time, so a new plan never reuses the name of one that is still on the phone's screen. */
const idOf = (at: number) => Math.floor(at / 1000);
/** Big ones light up the screen. The smallest wait quietly in the list. */
export const asNotification = ({ at, priority, title, clock, body, open }: Alert, onTime: boolean): LocalNotificationSchema => ({
  id: idOf(at.getTime()), title: onTime ? title : clock ?? title, body, schedule: { at, allowWhileIdle: true }, isExactNotification: onTime, extra: { ...open, sent: at.getTime() }, channelId: CHANNELS[priority - 1].id,
  interruptionLevel: priority === 3 ? 'passive' : 'active', relevanceScore: 1 / priority,
});

export const canAlert = () => Capacitor.isNativePlatform();
export const anyAlerts = () => Object.values(getState().alerts).some(Boolean) || getState().bells.length > 0;

export async function askToAlert(): Promise<boolean> {
  if (!canAlert()) return false;
  try {
    return (await LocalNotifications.requestPermissions()).display === 'granted';
  } catch {
    return false;
  }
}

export const alertsAllowed = async () => canAlert() && (await LocalNotifications.checkPermissions()).display === 'granted';

/** Android may hold a notification back to save battery unless “Alarms & reminders” is allowed, which it isn’t at first. */
export async function alertsOnTime(): Promise<boolean> {
  if (Capacitor.getPlatform() !== 'android') return true;
  return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted';
}
/** Opens Android’s own page for that, and plans again with the answer. */
export async function askOnTime() {
  await LocalNotifications.changeExactNotificationSetting();
  await planAlerts();
}

/** One that nobody looked at is old news after a day. */
const KEPT = DAY_MS;
/** What has come in the last day, newest first. */
export const arrived = (now = Date.now()) => getState().notices.filter((n) => n.came && n.at > now - KEPT).sort((a, b) => b.at - a.at);
export const anyNew = () => arrived().some((n) => !n.seen);
/** For one notification, or for everything that has come. */
export function markSeen(at?: number) {
  const { notices } = getState();
  const isMeant = (n: Notice) => !n.seen && (at === undefined ? !!n.came : n.at === at);
  if (notices.some(isMeant)) update({ notices: notices.map((n) => (isMeant(n) ? { ...n, seen: true } : n)) });
}

/** Finds out which ones have really been shown, and forgets those from before yesterday. */
async function settle() {
  const isDue = (n: Notice) => !n.came && n.at <= Date.now();
  let came = new Set<number>();
  let allowed = true;
  if (getState().notices.some(isDue)) {
    allowed = await alertsAllowed();
    const [pending, delivered] = await Promise.all([LocalNotifications.getPending(), LocalNotifications.getDeliveredNotifications()]);
    const ids = (list: { notifications: { id: number }[] }) => new Set(list.notifications.map(({ id }) => id));
    // Android lists one as pending even after showing it, so only one that is pending and not on the screen is still to come.
    const [waiting, shown] = [ids(pending), ids(delivered)];
    came = new Set(getState().notices.filter((n) => isDue(n) && (shown.has(idOf(n.at)) || (allowed && !waiting.has(idOf(n.at))))).map((n) => n.at));
  }
  const before = getState().notices;
  const after = before.filter((n) => n.at > Date.now() - KEPT && (allowed || !isDue(n) || came.has(n.at))).map((n) => (came.has(n.at) ? { ...n, came: true } : n));
  if (came.size || after.length !== before.length) update({ notices: after });
}

let timer = 0;
/** Looks again when the next one is due, so the dot also comes and goes while Unite is open. */
function watch() {
  window.clearTimeout(timer);
  const now = Date.now();
  const times = getState().notices.map((n) => (n.came ? n.at + KEPT : n.at > now ? n.at : now + MINUTE));
  if (times.length) timer = window.setTimeout(() => void checkArrived(), Math.min(Math.max(Math.min(...times) - now, 0) + 1000, 60 * MINUTE));
}

let queue = Promise.resolve();
const inTurn = (work: () => Promise<void>) => {
  queue = queue.then(work).catch(() => { /* The next start tries again. */ }).then(watch);
  return queue;
};
export const checkArrived = (): Promise<void> => (canAlert() ? inTurn(settle) : Promise.resolve());

/** Replaces every waiting notification with a fresh set. Runs one at a time so sets never mix. */
export function planAlerts(): Promise<void> {
  if (!canAlert()) return Promise.resolve();
  return inTurn(async () => {
    await settle();
    const { notifications: waiting } = await LocalNotifications.getPending();
    if (waiting.length) await LocalNotifications.cancel({ notifications: waiting.map(({ id }) => ({ id })) });
    const keep = (planned: Notice[]) => update({ notices: [...getState().notices.filter((n) => n.came), ...planned] });
    keep([]);
    if (!anyAlerts() || !(await alertsAllowed())) return;
    if (Capacitor.getPlatform() === 'android') for (const channel of CHANNELS) await LocalNotifications.createChannel(channel);
    // Asking for exact times without permission would throw the person into Android’s settings on every start.
    const onTime = await alertsOnTime();
    const planned = plannedAlerts(new Date());
    if (!planned.length) return;
    await LocalNotifications.schedule({ notifications: planned.map((alert) => asNotification(alert, onTime)) });
    keep(planned.map(({ at, title, clock, later, open }) => ({ at: at.getTime(), title: later ?? clock ?? title, open })));
  });
}

/** Shows what a notification was about. */
let showTarget: (open: AlertTarget) => void = () => {};
export const openAlert = (open: AlertTarget) => showTarget(open);

/** Runs when a notification is tapped, even if that is what started the app. */
export function onAlertTap(show: (open: AlertTarget) => void) {
  showTarget = show;
  if (!canAlert()) return;
  void LocalNotifications.addListener('localNotificationActionPerformed', ({ notification }) => {
    const extra = notification.extra as (Partial<AlertTarget> & { sent?: number }) | undefined;
    if (extra?.sent) markSeen(extra.sent);
    if (extra?.date) show(extra as AlertTarget);
  });
  void LocalNotifications.addListener('localNotificationReceived', () => void checkArrived());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void checkArrived(); });
}

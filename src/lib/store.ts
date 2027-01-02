/** App state. Everything except the viewing time is kept between launches. */
import type { SkyEvent } from '../astro/sky-events';
import type { LatLon } from '../astro/ephemeris';
import { home } from './home';
import { placeName } from './towns';
import type { Priority } from '../astro/sky-events';
import type { Moment } from '../pro/moments';
import type { Frame } from '../pro/orders';
import type { Telescope } from '../pro/planner';

export interface Place extends LatLon {
  /** `default` until the person picks a place, so the UI can say so. */
  source: 'default' | 'device' | 'manual';
  name?: string;
}
export interface Layers { lines: boolean; milkyway: boolean; atmosphere: boolean; ground: boolean; dsos: boolean; grid: boolean; hindi: boolean; satellites: boolean; figures: boolean }
export interface Sighting { id: string; date: string; object: string; place: string; notes: string }
/** What a tap on the notification shows in Astro Walk. */
export interface AlertTarget { date: number; target: SkyEvent['target'] | string; pass: boolean }
/** A notification planned for this phone, kept for a day after it has come. `came` once it was really shown, `seen` once someone has looked. */
export interface Notice { at: number; title: string; open?: AlertTarget; came?: boolean; seen?: boolean }
/** `launches` is ISRO's: it was the only kind once, and people have it saved. */
export interface Alerts { stations: boolean; events: boolean; launches: boolean; nasa: boolean; companies: boolean; world: boolean }

interface Saved { place: Place; layers: Layers; nightMode: boolean; welcomed: boolean; walkSeen: boolean; log: Sighting[]; alerts: Alerts; bells: string[]; notices: Notice[]; clouds: boolean;
  /** Whether `clouds` was saved since the forecast is on from the start. Before that, off was only how it came. */
  cloudsFirst: boolean;
  telescope: Telescope; pro: boolean; aloud: boolean;
  /** The least important sky event to send a notification for. */
  alertLevel: Priority;
  moments: Moment[];
  /** Framed prints that got as far as the payment page. */
  frames: Frame[];
  /** When the 7-day pass and the evening opened by an ad run out, as times in milliseconds. */
  passUntil: number; adUntil: number; adSeen: number;
  /** Until when a store reviewer can open everything without paying. */
  reviewUntil: number;
  /** The newer version whose banner was closed. The one after it is announced again. */
  passedOver: string;
  /** What someone set out to buy and hasn't been given yet. */
  awaiting: { id: string }[];
  /** Google Play's receipts for what has already been given, so nothing is given twice. */
  given: string[] }
export interface State extends Saved {
  /** Time shown in the sky, or null to follow the clock. */
  time: Date | null;
  /** Width in degrees of a telescope view to ring in the sky, or null. */
  finder: number | null;
}

const KEY = 'unite.state.v3';
const DEFAULTS: Saved = {
  place: { lat: home.lat, lon: home.lon, source: 'default' },
  layers: { lines: true, milkyway: true, atmosphere: true, ground: true, dsos: true, grid: false, hindi: false, satellites: true, figures: true },
  nightMode: false,
  welcomed: false,
  walkSeen: false,
  log: [],
  alerts: { stations: false, events: false, launches: false, nasa: false, companies: false, world: false },
  alertLevel: 1,
  bells: [],
  notices: [],
  clouds: true,
  cloudsFirst: true,
  pro: false,
  aloud: false,
  moments: [],
  frames: [],
  passUntil: 0,
  adUntil: 0,
  adSeen: 0,
  reviewUntil: 0,
  passedOver: '',
  awaiting: [],
  given: [],
  telescope: { aperture: 130, focal: 650, eyepiece: 25, apparent: 50 },
};

export const isValidPlace = (lat: number, lon: number) =>
  Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180;

/** `hadForecast`: a forecast was fetched once, so someone who has it off turned it off themselves. */
export function restore(json: string | null, hadForecast = false): Saved {
  try {
    const saved = JSON.parse(json ?? '{}') as Partial<Saved>;
    const place = saved.place && saved.place.source !== 'default' && isValidPlace(saved.place.lat, saved.place.lon) ? saved.place : DEFAULTS.place;
    const clouds = saved.cloudsFirst ? saved.clouds ?? true : saved.clouds || !hadForecast;
    return { ...DEFAULTS, ...saved, place, clouds, cloudsFirst: true, layers: { ...DEFAULTS.layers, ...saved.layers }, // Launch reminders were once part of the sky event switch.
      alerts: { ...DEFAULTS.alerts, launches: saved.alerts?.events ?? false, ...saved.alerts }, telescope: { ...DEFAULTS.telescope, ...saved.telescope } };
  } catch {
    return DEFAULTS;
  }
}

const hadForecast = () => Object.keys(globalThis.localStorage ?? {}).some((key) => key.startsWith('unite.live.clouds.'));
const keep = ({ time: _time, finder: _finder, ...saved }: State) => localStorage.setItem(KEY, JSON.stringify(saved));
const found = globalThis.localStorage?.getItem(KEY) ?? null;
let state: State = { ...restore(found, hadForecast()), time: null, finder: null };
// Saved from before the forecast was on from the start: kept as it is now, or by the next start the forecast that has come since would look like one turned off.
try { if (found && !(JSON.parse(found) as Partial<Saved>).cloudsFirst) keep(state); } catch { /* Unreadable or full: it is left alone. */ }
const listeners = new Set<(state: State, changed: Set<keyof State>) => void>();

export const getState = () => state;
/** The forecast is for where someone is, so it waits until they have said. */
export const wantsClouds = () => state.clouds && state.place.source !== 'default';
export const skyTime = () => state.time ?? new Date();

export function update(patch: Partial<State>) {
  state = { ...state, ...patch };
  const changed = new Set(Object.keys(patch) as (keyof State)[]);
  // The viewing time changes many times a second while it is dragged, and is never kept.
  if (changed.size > 1 || !changed.has('time')) keep(state);
  listeners.forEach((listener) => listener(state, changed));
}

/** Forgets everything but what was paid for, which nobody should lose by tidying up. A 7-day pass can't be bought back from the store. */
export function forgetAll() {
  const { pro, passUntil, given, awaiting, frames, reviewUntil, adUntil, adSeen } = state;
  update({ ...DEFAULTS, pro, passUntil, given, awaiting, frames, reviewUntil, adUntil, adSeen, time: null, finder: null });
}

/** Returns a function that stops it. */
export function subscribe(listener: (state: State, changed: Set<keyof State>) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const placeLabel = (place: Place) =>
  place.name ? place.name : place.source === 'default' ? home.name
    : (place.source === 'device' ? placeName(place) : null)
      ?? `${Math.abs(place.lat).toFixed(1)}°${place.lat < 0 ? 'S' : 'N'} ${Math.abs(place.lon).toFixed(1)}°${place.lon < 0 ? 'W' : 'E'}`;

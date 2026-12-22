/** A short guided walk through what is up right now, one stop at a time. */
import notes from '../data/walk-notes.json';
import type { Direction, LatLon } from '../astro/ephemeris';
import { getState } from '../lib/store';
import type { SkyObject } from './catalogue';
import { separation, worthFinding } from './guide';

const NOTES = notes as Record<string, string>;
export const FREE_STOPS = 3;
export const noteFor = (object: SkyObject) => NOTES[object.name] ?? null;

/** Starts at the easiest thing to see, then always goes to the nearest one left, so there's little turning. */
export function planWalk(date: Date, place: LatLon, most = 7): SkyObject[] {
  let left = worthFinding(date, place, 16).filter(({ object }) => noteFor(object) && !object.norad);
  // Keep the brightest of each kind when there is too much to choose from.
  left = left.slice(0, most);
  const stops: (Direction & { object: SkyObject })[] = [];
  while (left.length) {
    const from = stops[stops.length - 1];
    const next = from ? left.reduce((a, b) => (separation(from, b) < separation(from, a) ? b : a)) : left[0];
    stops.push(next);
    left = left.filter((s) => s !== next);
  }
  return stops.map((s) => s.object);
}

/** Reads a stop out, so eyes can stay on the sky. */
export function say(text: string) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  if (!getState().aloud || !text) return;
  const speech = new SpeechSynthesisUtterance(text);
  speech.rate = 0.95;
  speech.lang = 'en-IN';
  window.speechSynthesis.speak(speech);
}
export const hush = () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); };

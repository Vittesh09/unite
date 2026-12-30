/**
 * Ads from Google, on Android. Google's rules want its own code to draw them, so an ad lies over the page, exactly on the empty box the page keeps for it.
 *
 * VITE_ADS says which: `test` asks for Google's own test ads, `practice` shows a grey stand-in and asks nobody.
 * Left out, no ad is ever asked for, and Unite's own takes every place.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { getState } from './store';

export const ADS = import.meta.env.VITE_ADS as 'test' | 'practice' | undefined;
export type Spot = 'swipe' | 'row';

interface Box { x: number; y: number; width: number; height: number; /** Nothing is drawn above or below these. */ top: number; bottom: number }
const ads = registerPlugin<{
  load(options: { spot: Spot }): Promise<{ id: number | null; /** Width over height of its picture. */ shape?: number }>;
  place(options: Box & { id: number; text: number }): Promise<void>;
  hide(options: { id: number }): Promise<void>;
  drop(options: { id: number }): Promise<void>;
  reward(): Promise<{ watched: boolean }>;
}>('Ads');

const on = () => ADS === 'test' && Capacitor.getPlatform() === 'android';

export interface Waiting { id: number; at: number; shape: number }
/** Google lets an ad be shown up to an hour after it came. */
const KEEPS = 55 * 60_000;
/** After an empty answer, wait before asking again. */
const REST = 60_000;
const ready = new Map<Spot, Waiting>();
const asked = new Map<Spot, number>();

/** Fetches the next ad ahead of time. An ad can't be made red, so none is asked for while red light protects someone's night vision. */
export async function prepareAd(spot: Spot): Promise<void> {
  if (!on() || getState().nightMode) return;
  const have = ready.get(spot);
  if (have && Date.now() - have.at < KEEPS) return;
  if (Date.now() - (asked.get(spot) ?? 0) < REST) return;
  asked.set(spot, Date.now());
  if (have) { ready.delete(spot); void ads.drop({ id: have.id }).catch(() => {}); }
  const { id, shape } = await ads.load({ spot }).catch(() => ({ id: null, shape: undefined }));
  if (id != null) { ready.set(spot, { id, at: Date.now(), shape: shape || 1.91 }); asked.delete(spot); }
}

/** The ad that is waiting, if there is one. It is then shown once and not again. */
export function takeAd(spot: Spot): Waiting | null {
  const have = ready.get(spot);
  if (!have || getState().nightMode) return null;
  ready.delete(spot);
  if (Date.now() - have.at < KEEPS) return have;
  void ads.drop({ id: have.id }).catch(() => {});
  return null;
}

export const dropAd = (id: number) => { void ads.drop({ id }).catch(() => {}); };

/** Something opened over the page, or the page itself is on its way out. */
function isCovered(el: HTMLElement) {
  if (!el.isConnected || el.closest('[hidden], .is-leaving')) return true;
  const over = [...document.querySelectorAll('.panel, .tray-layer')].at(-1);
  return !!over && !over.contains(el);
}

/** Keeps the ad on its box while the page moves, and out of sight whenever the box is. Returns a function that ends it for good. */
export function holdAd(el: HTMLElement, id: number): () => void {
  let last = '';
  let frame = 0;
  let over = false;
  const follow = () => {
    if (over) return;
    frame = requestAnimationFrame(follow);
    const { left: x, top: y, width, height } = el.getBoundingClientRect();
    const bar = el.closest('.panel') ? null : document.querySelector('.dock');
    const top = 0;
    const bottom = bar ? bar.getBoundingClientRect().top : window.innerHeight;
    const seen = width > 0 && y < bottom && y + height > top && !isCovered(el);
    const text = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
    const next = seen ? [x, y, width, height, top, bottom, text].map((n) => Math.round(n * 10) / 10).join() : '';
    if (next === last) return;
    last = next;
    void (seen ? ads.place({ id, x, y, width, height, top, bottom, text }) : ads.hide({ id })).catch(() => {});
  };
  follow();
  return () => { if (over) return; over = true; cancelAnimationFrame(frame); dropAd(id); };
}

export const playReward = () => (on() ? ads.reward().then(({ watched }) => watched, () => false) : Promise.resolve(false));

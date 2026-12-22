/**
 * Framed prints, paid for on Razorpay's own page. A print is a real thing sent by courier, so the app stores do not take this payment:
 * Apple and Google both require another way to pay for physical goods. Razorpay asks for the address, and Unite never sees it.
 */
import { getState, isValidPlace, update } from '../lib/store';
import { STORE } from './access';
import type { Kind, Moment } from './moments';
import { STYLES, type StyleName } from './poster';

/** `item` is what the size is called on Razorpay's page, in small letters with underscores. */
export const SIZES = [
  { id: 'A3', name: 'Large', note: 'A3, 30 by 42 cm', price: 1500, item: 'large_frame' },
  { id: 'A4', name: 'Small', note: 'A4, 21 by 30 cm', price: 1150, item: 'small_frame' },
] as const;
export type Size = (typeof SIZES)[number]['id'];
/** A-size paper is a little taller than the poster that is downloaded. */
export const FRAME_RATIO = Math.SQRT2;
/** Someone went to the payment page. The app is not told whether they paid, so it must never say that they did. */
export interface Frame { moment: string; title: string; size: Size; price: number; opened: number; code: string }

/** The long address of the page, https://pages.razorpay.com/pl_…/view. Without one, only a practice build offers frames. */
const PAGE = import.meta.env.VITE_FRAME_PAGE as string | undefined;
export const canFrame = () => !!PAGE || STORE === 'practice';

export const rupees = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

export function pageFor(size: Size, code: string, page = PAGE): string | null {
  if (!page) return null;
  const url = new URL(page);
  url.searchParams.set(SIZES.find((s) => s.id === size)!.item, '1');
  url.searchParams.set('poster_code', code);
  return url.href;
}

/** Remembers a visit to the payment page. Going back to it with the same poster is not a second one. */
export function rememberFrame(frame: Frame) {
  update({ frames: [frame, ...getState().frames.filter((f) => f.code !== frame.code || f.size !== frame.size)] });
}

const KINDS: Kind[] = ['met', 'wedding', 'baby', 'other'];
const LOOKS = Object.keys(STYLES) as StyleName[];
const checksum = (bytes: Uint8Array) => bytes.reduce((sum, b) => (sum * 31 + b) % 65_521, 7);

/** Everything needed to draw this poster again, as one word that survives a web address and a copy and paste. */
export function posterCode(m: Moment): string {
  const parts = [KINDS.indexOf(m.kind), m.date, m.time, m.place.lat.toFixed(2), m.place.lon.toFixed(2), m.zone, LOOKS.indexOf(m.style), m.names ? 1 : 0, m.placeName, m.title.trim()];
  const bytes = new TextEncoder().encode(JSON.stringify(parts).slice(1, -1));
  const sum = checksum(bytes);
  return btoa(String.fromCharCode(sum >> 8, sum & 255, ...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The poster a code stands for, or null if any of it was lost or changed. */
export function readCode(text: string): Moment | null {
  try {
    const all = Uint8Array.from(atob(text.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const bytes = all.slice(2);
    if (checksum(bytes) !== all[0] * 256 + all[1]) return null;
    const [kind, date, time, lat, lon, zone, style, names, placeName, title] = JSON.parse(`[${new TextDecoder().decode(bytes)}]`);
    if (!KINDS[kind] || !LOOKS[style] || !isValidPlace(+lat, +lon)) return null;
    return { id: '', kind: KINDS[kind], date, time, place: { lat: +lat, lon: +lon }, zone, style: LOOKS[style], names: !!names, placeName, title, parts: ['print'] };
  } catch {
    return null;
  }
}

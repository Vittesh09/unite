/**
 * Framed prints, ordered and paid for on Unite's website. A print is a real thing sent by courier, so the app stores do not take this payment:
 * Apple and Google both require another way to pay for physical goods. The page asks for the address, and Razorpay only takes the payment.
 */
import { SITE } from '../lib/site';
import { getState, update } from '../lib/store';
import { STORE } from './access';
import type { Size } from './order-code';

export { posterCode, readCode, rupees, SIZES, sizeOf, type Size } from './order-code';

/** A-size paper is a little taller than the poster that is downloaded. */
export const FRAME_RATIO = Math.SQRT2;
/** Someone went to the order page. The app is not told whether they paid, so it must never say that they did. */
export interface Frame { moment: string; title: string; size: Size; price: number; opened: number; code: string }

/** Set VITE_ORDERS=open only once the order server is live. Otherwise only a practice build offers frames. */
const OPEN = import.meta.env.VITE_ORDERS === 'open';
export const canFrame = () => OPEN || STORE === 'practice';

/** The poster sits after the #, the part of an address that browsers keep to themselves. */
export const pageFor = (size: Size, code: string, open = OPEN) => (open ? `${SITE}/order?size=${size}#${code}` : null);

/** Remembers a visit to the order page. Going back to it with the same poster is not a second one. */
export function rememberFrame(frame: Frame) {
  update({ frames: [frame, ...getState().frames.filter((f) => f.code !== frame.code || f.size !== frame.size)] });
}

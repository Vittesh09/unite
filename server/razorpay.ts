/** Everything said to and heard from Razorpay. It is never given the postal address or the words on the poster. */
import type { Env } from './env';

/** The parts of a payment that matter here. Times are in milliseconds. */
export interface Payment { id: string; order: string; amount: number; currency: string; refunded: number; at: number }
interface RawPayment { id?: string; order_id?: string | null; amount?: number; currency?: string; status?: string; captured?: boolean; amount_refunded?: number | null; created_at?: number }

async function call<T>(env: Env, path: string, body?: object): Promise<T> {
  const response = await fetch(`${env.RAZORPAY_API || 'https://api.razorpay.com'}/v1/${path}`, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Basic ${btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`)}`, 'content-type': 'application/json' },
  });
  // The answer may repeat what was sent, so only its number is ever logged.
  if (!response.ok) throw new Error(`Razorpay answered ${response.status}`);
  return await response.json() as T;
}

export async function openPayment(env: Env, number: string, amount: number): Promise<string> {
  const { id } = await call<{ id?: string }>(env, 'orders', { amount, currency: 'INR', receipt: number });
  if (!id) throw new Error('Razorpay gave no order');
  return id;
}

/** Money that was really taken for an order, or null. One that was only authorised can still fall through. */
export function asPayment(p?: RawPayment): Payment | null {
  if (!p?.id || !p.order_id || !p.captured || !Number.isInteger(p.amount) || !['captured', 'refunded'].includes(p.status ?? '')) return null;
  return { id: p.id, order: p.order_id, amount: p.amount!, currency: p.currency ?? '', refunded: p.amount_refunded ?? 0, at: (p.created_at ?? 0) * 1000 };
}

const PAGE = 100;
/** The free plan allows 50 calls each time this runs. */
const MOST_PAGES = 40;
/** Hands over the payments between two times, a page at a time. Fails if there are more than it can read, so nobody takes a part for the whole. */
export async function eachPage(env: Env, from: number, to: number, use: (payments: Payment[]) => Promise<void>) {
  for (let page = 0; page < MOST_PAGES; page += 1) {
    const { items } = await call<{ items: RawPayment[] }>(env, `payments?from=${Math.floor(from / 1000)}&to=${Math.floor(to / 1000)}&count=${PAGE}&skip=${page * PAGE}`);
    await use(items.map(asPayment).filter((p) => p !== null));
    if (items.length < PAGE) return;
  }
  throw new Error('Too many payments to check in one go');
}

/** Whether Razorpay itself sent this. `body` must be exactly what arrived. */
export async function isSigned(body: string, signature: string | null, secret?: string): Promise<boolean> {
  if (!secret || !signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', bytes.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, Uint8Array.from(signature.match(/../g)!, (x) => parseInt(x, 16)), bytes.encode(body));
}

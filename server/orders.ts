/** The life of an order: made, paid, and in the end erased. */
import { checkAddress, FIELDS } from '../src/pro/address';
import { nightFrom, sizeOf } from '../src/pro/order-code';
import { DAY, type Env } from './env';
import { eachPage, openPayment, type Payment } from './razorpay';

export const KEEP_DAYS = 365;
export const UNPAID_DAYS = 7;
/** Easy to read out: no 0, O, 1, I or L. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newNumber = () => `U-${Array.from(crypto.getRandomValues(new Uint8Array(10)), (n) => LETTERS[n % LETTERS.length]).join('')}`;

/** Orders need everything in place. If anything is missing, they stay closed. */
export const isOpen = (env: Env) => env.ORDERS === 'open' && !!(env.LIMIT && env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET);

/** Saves an order and gives back what Razorpay's window needs. The price is worked out here, whatever the page says. */
export async function makeOrder(env: Env, sent: Record<string, unknown>, now: number) {
  const size = sizeOf(sent.size);
  const code = typeof sent.poster === 'string' && sent.poster.length <= 1000 && nightFrom(sent.poster) ? sent.poster : null;
  const { address, errors } = checkAddress(sent);
  if (!size || !code) return { problem: 'Go back and choose your night again.' };
  if (Object.keys(errors).length) return { problem: 'Check the address.', errors };
  const number = newNumber();
  const amount = size.price * 100;
  const order = await openPayment(env, number, amount);
  await env.DB.prepare(`INSERT INTO orders (number, size, amount, razorpay_order, poster, created, ${FIELDS.join(', ')}) VALUES (?, ?, ?, ?, ?, ?, ${FIELDS.map(() => '?').join(', ')})`)
    .bind(number, size.id, amount, order, code, now, ...FIELDS.map((f) => address[f])).run();
  return { number, key: env.RAZORPAY_KEY_ID!, order, amount, currency: 'INR' };
}

const FROM = `FROM (SELECT value ->> 'id' AS id, value ->> 'order' AS made_for, value ->> 'amount' AS amount, value ->> 'currency' AS currency, value ->> 'refunded' AS refunded, value ->> 'at' AS at FROM json_each(?1)) p`;
/** Flags something for a person, unless they have already dealt with it. */
const flag = (text: string, where: string) => `UPDATE orders SET problem = '${text}' ${FROM} WHERE ${where} AND settled IS NOT '${text}'`;

/**
 * Brings orders up to date with payments Razorpay vouches for. News can arrive twice, late or in any order,
 * so each step only ever moves an order forward and does nothing the second time.
 */
export async function settle(env: Env, payments: Payment[], now: number) {
  if (!payments.length) return;
  const list = JSON.stringify(payments);
  await env.DB.batch([
    env.DB.prepare(`UPDATE orders SET state = 'paid', payment = p.id, paid = p.at ${FROM} WHERE razorpay_order = p.made_for AND state = 'unpaid' AND orders.amount = p.amount AND orders.currency = p.currency`).bind(list),
    env.DB.prepare(flag('The amount paid is wrong', 'razorpay_order = p.made_for AND (orders.amount <> p.amount OR orders.currency <> p.currency)')).bind(list),
    env.DB.prepare(flag('Paid twice', 'razorpay_order = p.made_for AND payment <> p.id')).bind(list),
    env.DB.prepare(flag('Paid after the address was erased', "razorpay_order = p.made_for AND state = 'paid' AND erased IS NOT NULL")).bind(list),
    env.DB.prepare(`UPDATE orders SET state = 'refunded', refunded = ?2 ${FROM} WHERE payment = p.id AND state <> 'refunded' AND p.refunded >= orders.amount`).bind(list, now),
    env.DB.prepare(flag('Partly refunded', "payment = p.id AND state <> 'refunded' AND p.refunded > 0")).bind(list),
  ]);
}

/** An unpaid order keeps Razorpay's own number, so money that arrives very late can still be matched and given back. */
const ERASE = `UPDATE orders SET ${[...FIELDS, 'poster'].map((f) => `${f} = NULL`).join(', ')}, razorpay_order = CASE state WHEN 'unpaid' THEN razorpay_order END, erased = ?1 WHERE erased IS NULL AND `;

/** Empties everything about the person now, because they asked. An order still being made can't be. */
export const eraseNow = (env: Env, number: string, now: number) =>
  env.DB.prepare(`${ERASE} number = ?2 AND state IN ('unpaid', 'delivered', 'refunded')`).bind(now, number).run();

/**
 * The daily clean-up. A year after delivery, or after a refund, only the order number, size, amount, dates and payment stay.
 * An order that was paid for and hasn't arrived is never touched. Running it twice changes nothing.
 */
export async function cleanUp(env: Env, now: number) {
  await env.DB.prepare(`${ERASE} state IN ('delivered', 'refunded') AND COALESCE(delivered, refunded) <= ?2`).bind(now, now - KEEP_DAYS * DAY).run();
  // A payment whose news never arrived must not be mistaken for an unpaid order, so ask Razorpay first. If it can't say, they wait a day.
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
    const waiting = await env.DB.prepare("SELECT 1 FROM orders WHERE state = 'unpaid' AND erased IS NULL LIMIT 1").first();
    if (waiting) throw new Error('No Razorpay key to check unpaid orders with');
  } else {
    await eachPage(env, now - (UNPAID_DAYS + 2) * DAY, now, (payments) => settle(env, payments, now));
    await env.DB.prepare(`${ERASE} state = 'unpaid' AND problem IS NULL AND created <= ?2`).bind(now, now - UNPAID_DAYS * DAY).run();
  }
  await env.DB.prepare('INSERT INTO cleanup (id, at) VALUES (1, ?1) ON CONFLICT (id) DO UPDATE SET at = ?1').bind(now).run();
}

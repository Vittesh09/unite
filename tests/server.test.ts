import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY, type Env, type Order } from '../server/env';
import server from '../server/index';
import { cleanUp } from '../server/orders';
import { checkAddress } from '../src/pro/address';
import type { Moment } from '../src/pro/moments';
import { posterCode } from '../src/pro/order-code';

const SITE = 'https://unite.vittesh.com';
const TEAM = 'https://unite.cloudflareaccess.com';
const PERSON = ['name', 'phone', 'email', 'line1', 'line2', 'city', 'region', 'pin', 'poster'] as const;
const m: Moment = { id: '', kind: 'met', title: 'Asha & <b>Ravi</b>', date: '2020-02-14', time: '21:00', place: { lat: 19.08, lon: 72.88 }, placeName: 'Mumbai', zone: 'Asia/Kolkata', style: 'Midnight', names: false, parts: [] };
const buyer = { name: 'Asha Rao', phone: '+91 98765 43210', email: 'asha@example.com', line1: '12 Hill Road', line2: '', city: 'Mumbai', region: 'Maharashtra', pin: '400 050', size: 'A4', poster: posterCode(m) };

/** The real SQL runs on SQLite, which is what D1 is. */
function database() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('server/schema.sql', 'utf8'));
  type Value = string | number | null;
  const prepare = (numbered: string) => {
    // Node's SQLite wants plain question marks, so ?1 and ?2 become the values they stand for, in order.
    const order = [...numbered.matchAll(/\?(\d+)/g)].map((x) => Number(x[1]) - 1);
    const sql = numbered.replace(/\?\d+/g, '?');
    const make = (given: Value[]) => {
      const values = order.length ? order.map((i) => given[i]) : given;
      return {
      bind: (...next: unknown[]) => make(next as Value[]),
      run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...values).changes) } }),
      all: async () => ({ results: db.prepare(sql).all(...values) }),
      first: async () => db.prepare(sql).get(...values) ?? null,
      };
    };
    return make([]);
  };
  const DB = { prepare, batch: async (list: { run(): Promise<unknown> }[]) => { for (const s of list) await s.run(); } } as unknown as Env['DB'];
  return { db, DB };
}

let db: DatabaseSync;
let env: Env;
/** What Razorpay was asked, and the payments it knows of. */
let asked: { url: string; body: Record<string, unknown> | null }[];
let payments: object[];
let razorpayDown: boolean;
let made: number;
const { publicKey, privateKey } = await generateKeyPair('RS256');
const jwk = { ...await exportJWK(publicKey), kid: 'k1', alg: 'RS256' };

beforeEach(() => {
  const fresh = database();
  db = fresh.db;
  env = { DB: fresh.DB, LIMIT: { limit: async () => ({ success: true }) }, ORDERS: 'open', SITE, TEAM_DOMAIN: TEAM, POLICY_AUD: 'aud', RAZORPAY_KEY_ID: 'key', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'hook' };
  asked = []; payments = []; razorpayDown = false; made = 0;
  vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith(TEAM)) return Response.json({ keys: [jwk] });
    asked.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (razorpayDown) return new Response('', { status: 503 });
    if (url.endsWith('/v1/orders')) return Response.json({ id: `order_${++made}` });
    const query = new URL(url).searchParams;
    const skip = Number(query.get('skip'));
    return Response.json({ items: payments.slice(skip, skip + Number(query.get('count'))) });
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

const call = (path: string, init: RequestInit = {}) => server.fetch(new Request(SITE + path, init), env);
const send = (body: object, headers: Record<string, string> = {}) => call('/api/orders', { method: 'POST', headers: { 'content-type': 'application/json', origin: SITE, ...headers }, body: JSON.stringify(body) });
const row = (n = 1) => db.prepare('SELECT * FROM orders WHERE razorpay_order = ?').get(`order_${n}`) as unknown as Order;
const only = () => db.prepare('SELECT * FROM orders').get() as unknown as Order;
const set = (values: Partial<Order>) => { for (const [k, v] of Object.entries(values)) db.prepare(`UPDATE orders SET ${k} = ?`).run(v as string | number | null); };
const payment = (more: object = {}) => ({ id: 'pay_1', order_id: 'order_1', amount: 115_000, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0, created_at: Math.floor(Date.now() / 1000), ...more });
const hook = (event: string, entity: object, secret = 'hook', change = (s: string) => s) => {
  const body = JSON.stringify({ event, created_at: Math.floor(Date.now() / 1000), payload: { payment: { entity } } });
  return call('/api/razorpay', { method: 'POST', headers: { 'x-razorpay-signature': createHmac('sha256', secret).update(body).digest('hex') }, body: change(body) });
};

describe('making an order', () => {
  it('sets the price itself, whatever the page says', async () => {
    const answer = await send({ ...buyer, amount: 1, price: 1, currency: 'USD', state: 'paid' });
    expect(answer.status).toBe(201);
    expect(await answer.json()).toMatchObject({ order: 'order_1', amount: 115_000, currency: 'INR' });
    expect(row()).toMatchObject({ amount: 115_000, currency: 'INR', state: 'unpaid', phone: '9876543210', pin: '400050' });
    await send({ ...buyer, size: 'A3' });
    expect(row(2).amount).toBe(150_000);
    expect((await send({ ...buyer, size: 'A2' })).status).toBe(400);
  });
  it('tells Razorpay the amount and order number, and nothing else', async () => {
    await send(buyer);
    expect(asked[0].body).toEqual({ amount: 115_000, currency: 'INR', receipt: row().number });
  });
  it('is closed unless everything is in place', async () => {
    for (const missing of [{ ORDERS: 'closed' }, { ORDERS: undefined }, { RAZORPAY_KEY_SECRET: '' }, { RAZORPAY_WEBHOOK_SECRET: undefined }, { LIMIT: undefined }]) {
      const whole = env;
      env = { ...env, ...missing };
      expect((await send(buyer)).status).toBe(503);
      expect(await (await call('/api/orders')).json()).toEqual({ open: false });
      env = whole;
    }
    expect(only()).toBeUndefined();
  });
  it('refuses other websites, too many tries, and posters that can’t be drawn', async () => {
    expect((await send(buyer, { origin: 'https://example.com' })).status).toBe(403);
    expect((await send({ ...buyer, poster: 'abc' })).status).toBe(400);
    expect((await send({ ...buyer, name: 'x'.repeat(9_000) })).status).toBe(400);
    env.LIMIT = { limit: async () => ({ success: false }) };
    expect((await send(buyer)).status).toBe(429);
    expect(only()).toBeUndefined();
  });
  it('saves nothing if Razorpay can’t be reached, and logs nothing personal', async () => {
    razorpayDown = true;
    expect((await send(buyer)).status).toBe(500);
    expect(only()).toBeUndefined();
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/Asha|98765|Hill/);
  });
  it('has no public way to look one up', async () => {
    await send(buyer);
    for (const path of [`/api/orders/${row().number}`, `/api/orders?number=${row().number}`]) expect(await (await call(path)).text()).not.toContain('Asha');
  });
});

describe('addresses', () => {
  it('takes phone and PIN numbers however they are typed', () => {
    for (const phone of ['9876543210', '098765 43210', '+91-98765-43210', '919876543210']) expect(checkAddress({ ...buyer, phone }).address.phone).toBe('9876543210');
    expect(checkAddress(buyer).errors).toEqual({});
  });
  it('says what is wrong with each one', async () => {
    const bad = { name: ' ', phone: '12345', email: 'asha@', line1: '', city: '', region: 'California', pin: '012345' };
    expect(Object.keys(checkAddress({ ...buyer, ...bad }).errors)).toEqual(['name', 'phone', 'email', 'line1', 'city', 'region', 'pin']);
    const answer = await send({ ...buyer, pin: '94103' });
    expect(answer.status).toBe(400);
    expect(Object.keys((await answer.json() as { errors: object }).errors)).toEqual(['pin']);
  });
});

describe('payments', () => {
  beforeEach(async () => { await send(buyer); });
  it('believes only news signed by Razorpay', async () => {
    expect((await hook('order.paid', payment(), 'wrong')).status).toBe(401);
    expect((await hook('order.paid', payment(), 'hook', (s) => s.replace('pay_1', 'pay_2'))).status).toBe(401);
    expect((await call('/api/razorpay', { method: 'POST', body: '{}' })).status).toBe(401);
    expect(row().state).toBe('unpaid');
    expect((await hook('order.paid', payment())).status).toBe(200);
    expect(row()).toMatchObject({ state: 'paid', payment: 'pay_1', problem: null });
  });
  it('does nothing the second time, even after printing began', async () => {
    await hook('order.paid', payment());
    const before = row();
    await hook('payment.captured', payment());
    expect(row()).toEqual(before);
    set({ state: 'printing' });
    await hook('order.paid', payment());
    expect(row().state).toBe('printing');
  });
  it('copes when news of a refund comes before news of the payment', async () => {
    await hook('refund.processed', payment({ status: 'refunded', amount_refunded: 115_000 }));
    expect(row().state).toBe('refunded');
    await hook('order.paid', payment());
    expect(row().state).toBe('refunded');
  });
  it('doesn’t take the wrong amount or currency, or a payment that was only authorised', async () => {
    await hook('payment.captured', payment({ status: 'authorized', captured: false }));
    expect(row()).toMatchObject({ state: 'unpaid', problem: null });
    await hook('order.paid', payment({ amount: 100 }));
    expect(row()).toMatchObject({ state: 'unpaid', problem: 'The amount paid is wrong' });
    set({ problem: null });
    await hook('order.paid', payment({ currency: 'USD' }));
    expect(row()).toMatchObject({ state: 'unpaid', problem: 'The amount paid is wrong' });
  });
  it('points out a second payment and a part refund', async () => {
    await hook('order.paid', payment());
    await hook('order.paid', payment({ id: 'pay_2' }));
    expect(row()).toMatchObject({ state: 'paid', payment: 'pay_1', problem: 'Paid twice' });
    await hook('refund.processed', payment({ amount_refunded: 5_000 }));
    expect(row()).toMatchObject({ state: 'paid', problem: 'Partly refunded' });
  });
  it('ignores payments for other things', async () => expect((await hook('order.paid', payment({ order_id: 'order_9' }))).status).toBe(200));
});

describe('the orders page', () => {
  const token = (more: { aud?: string; iss?: string; exp?: string } = {}, key = privateKey) =>
    new SignJWT({}).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(more.iss ?? TEAM).setAudience(more.aud ?? 'aud').setExpirationTime(more.exp ?? '1h').sign(key);
  const open = async (jwt?: string, path = '/desk', init: RequestInit = {}) => call(path, { ...init, headers: { ...init.headers, ...(jwt ? { 'cf-access-jwt-assertion': jwt } : {}) } });
  const step = async (fields: Record<string, string>, origin = SITE) => open(await token(), `/desk/${only().number}`, { method: 'POST', headers: { origin }, body: new URLSearchParams(fields) });
  beforeEach(async () => { await send(buyer); });

  it('refuses everyone without a valid pass', async () => {
    const other = (await generateKeyPair('RS256')).privateKey;
    for (const jwt of [undefined, 'nonsense', await token({ aud: 'other' }), await token({ iss: 'https://evil.cloudflareaccess.com' }), await token({ exp: '-1h' }), await token({}, other)]) {
      expect((await open(jwt)).status).toBe(403);
      expect((await open(jwt, `/desk/${row().number}`, { method: 'POST', headers: { origin: SITE }, body: new URLSearchParams({ step: 'erase' }) })).status).toBe(403);
    }
    expect((await open(await token())).status).toBe(200);
  });
  it('refuses everyone until it is set up', async () => {
    const jwt = await token();
    for (const missing of [{ TEAM_DOMAIN: '' }, { POLICY_AUD: '' }]) {
      const whole = env;
      env = { ...env, ...missing };
      expect((await open(jwt)).status).toBe(403);
      env = whole;
    }
  });
  it('moves an order one step at a time, and only from what the page showed', async () => {
    await step({ step: 'next', from: 'unpaid' });
    expect(row().state).toBe('unpaid');
    await hook('order.paid', payment());
    for (const from of ['paid', 'printing', 'sent']) await step({ step: 'next', from });
    expect(row().state).toBe('delivered');
    await step({ step: 'next', from: 'paid' });
    expect(row().state).toBe('delivered');
    await step({ step: 'back', from: 'delivered' });
    expect(row()).toMatchObject({ state: 'sent', delivered: null });
  });
  it('refuses a form sent from another website', async () => {
    await hook('order.paid', payment());
    expect((await step({ step: 'next', from: 'paid' }, 'https://example.com')).status).toBe(403);
    expect(row().state).toBe('paid');
  });
  it('shows what a buyer typed as words, never as code', async () => {
    set({ state: 'paid', paid: Date.now(), name: '<script>x</script>' });
    const page = await (await open(await token())).text();
    expect(page).not.toMatch(/<script|<b>Ravi/);
    expect(page).toContain('12 Hill Road');
  });
  it('lists orders paid over 21 days ago, and erases on request but never one still being made', async () => {
    set({ state: 'printing', paid: Date.now() - 22 * DAY });
    expect(await (await open(await token())).text()).toContain('Needs attention');
    await step({ step: 'erase', from: 'printing' });
    expect(only().name).toBe('Asha Rao');
    set({ state: 'delivered', delivered: Date.now() });
    await step({ step: 'erase', from: 'delivered' });
    expect(only().name).toBeNull();
  });
});

describe('the daily clean-up', () => {
  const now = Date.now();
  const erased = () => PERSON.every((k) => only()[k] === null);
  beforeEach(async () => { await send(buyer); });

  it('erases a delivered order after 365 days and not at 364', async () => {
    set({ state: 'delivered', payment: 'pay_1', delivered: now - 364 * DAY });
    await cleanUp(env, now);
    expect(erased()).toBe(false);
    set({ delivered: now - 365 * DAY });
    await cleanUp(env, now);
    expect(erased()).toBe(true);
    expect(only()).toMatchObject({ number: expect.stringMatching(/^U-/), size: 'A4', amount: 115_000, payment: 'pay_1', delivered: now - 365 * DAY, erased: now, razorpay_order: null });
  });
  it('counts a refund from the refund, or from delivery if it had arrived', async () => {
    set({ state: 'refunded', refunded: now - 364 * DAY });
    await cleanUp(env, now);
    expect(erased()).toBe(false);
    set({ delivered: now - 365 * DAY });
    await cleanUp(env, now);
    expect(erased()).toBe(true);
  });
  it('never erases a paid order that hasn’t arrived, however old', async () => {
    for (const state of ['paid', 'printing', 'sent'] as const) {
      set({ state, created: 1, paid: 1, printing: 1, sent: 1 });
      await cleanUp(env, now);
      expect(erased()).toBe(false);
    }
  });
  it('erases an unpaid order after 7 days and not at 6', async () => {
    set({ created: now - 6 * DAY });
    await cleanUp(env, now);
    expect(erased()).toBe(false);
    set({ created: now - 7 * DAY });
    await cleanUp(env, now);
    expect(erased()).toBe(true);
  });
  it('finds a payment whose news never arrived before erasing anything', async () => {
    set({ created: now - 7 * DAY });
    payments = [...Array.from({ length: 100 }, (_, i) => payment({ id: `other_${i}`, order_id: null })), payment()];
    await cleanUp(env, now);
    expect(row()).toMatchObject({ state: 'paid', payment: 'pay_1', name: 'Asha Rao' });
  });
  it('leaves unpaid orders for another day if Razorpay can’t say, but still erases delivered ones', async () => {
    set({ created: now - 8 * DAY });
    razorpayDown = true;
    await expect(cleanUp(env, now)).rejects.toThrow();
    expect(erased()).toBe(false);
    expect(db.prepare('SELECT * FROM cleanup').get()).toBeUndefined();
    set({ state: 'delivered', delivered: now - 365 * DAY });
    await expect(cleanUp(env, now)).rejects.toThrow();
    expect(erased()).toBe(true);
  });
  it('changes nothing when it runs twice', async () => {
    set({ state: 'delivered', delivered: now - 400 * DAY });
    await cleanUp(env, now);
    const before = only();
    await cleanUp(env, now + DAY);
    expect(only()).toEqual(before);
  });
  it('flags money that arrives after the details are gone', async () => {
    set({ created: now - 8 * DAY });
    await cleanUp(env, now);
    await hook('order.paid', payment());
    expect(row()).toMatchObject({ state: 'paid', problem: 'Paid after the address was erased' });
  });
});

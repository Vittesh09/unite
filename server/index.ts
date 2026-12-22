/** The order server. The website's own pages are files that never reach this. */
import { isAllowed } from './access';
import { desk, takeStep } from './desk';
import type { Env } from './env';
import { cleanUp, isOpen, makeOrder, settle } from './orders';
import { asPayment, isSigned } from './razorpay';

const reply = (status: number, body: object = {}) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const EVENTS = ['order.paid', 'payment.captured', 'refund.processed'];

/** The body, or null if it is too long to be real. */
async function bodyOf(request: Request, most: number) {
  if (Number(request.headers.get('content-length') ?? 0) > most) return null;
  const text = await request.text();
  return text.length <= most ? text : null;
}

async function order(request: Request, env: Env): Promise<Response> {
  if (!isOpen(env)) return reply(503, { problem: 'Orders open when Unite launches.' });
  if (request.headers.get('origin') !== env.SITE || !request.headers.get('content-type')?.startsWith('application/json')) return reply(403);
  if (!(await env.LIMIT!.limit({ key: request.headers.get('cf-connecting-ip') ?? 'unknown' })).success) return reply(429, { problem: 'Too many tries. Wait a minute, then try again.' });
  const text = await bodyOf(request, 8_000);
  let sent: unknown;
  try { sent = JSON.parse(text ?? ''); } catch { return reply(400); }
  if (!sent || typeof sent !== 'object') return reply(400);
  const made = await makeOrder(env, sent as Record<string, unknown>, Date.now());
  return reply('problem' in made ? 400 : 201, made);
}

/** The only thing that can mark an order as paid. */
async function webhook(request: Request, env: Env): Promise<Response> {
  const text = await bodyOf(request, 200_000);
  if (text === null || !(await isSigned(text, request.headers.get('x-razorpay-signature'), env.RAZORPAY_WEBHOOK_SECRET))) return reply(401);
  const { event, created_at, payload } = JSON.parse(text) as { event: string; created_at?: number; payload?: { payment?: { entity?: object } } };
  const payment = EVENTS.includes(event) ? asPayment(payload?.payment?.entity) : null;
  if (payment) await settle(env, [payment], created_at ? created_at * 1000 : Date.now());
  return reply(200);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const route = `${request.method} ${url.pathname}`;
    try {
      if (route === 'GET /api/orders') return reply(200, { open: isOpen(env) });
      if (route === 'POST /api/orders') return await order(request, env);
      if (route === 'POST /api/razorpay') return await webhook(request, env);
      if (/^\/desk(\/|$)/.test(url.pathname)) {
        if (!(await isAllowed(request, env))) return reply(403);
        if (route === 'GET /desk') return await desk(env, (url.searchParams.get('find') ?? '').trim().slice(0, 60), Date.now());
        const number = /^POST \/desk\/(U-[A-Z0-9]{10})$/.exec(route)?.[1];
        // Another website could make a signed-in browser send a form, so it has to come from this page.
        if (number && request.headers.get('origin') === url.origin) {
          await takeStep(env, number, await request.formData(), Date.now());
          return new Response(null, { status: 303, headers: { location: '/desk' } });
        }
        return reply(number ? 403 : 404);
      }
      return reply(404);
    } catch (error) {
      // Database errors can quote what was being saved, so only the kind of error is written down.
      console.error('Failed', request.method, url.pathname.split('/')[1], (error as Error)?.name, /^Razorpay answered \d+$/.exec((error as Error)?.message)?.[0] ?? '');
      return reply(500, { problem: 'Something went wrong here. Nothing was charged. Try again in a minute.' });
    }
  },
  async scheduled(event: { scheduledTime: number }, env: Env): Promise<void> {
    await cleanUp(env, event.scheduledTime);
  },
};

/** The orders page for whoever sends the prints. Plain HTML with no scripts, seen only through Cloudflare Access. */
import { knowsTime, nightFrom, rupees, sizeOf } from '../src/pro/order-code';
import { DAY, type Env, type Order, type State } from './env';
import { eraseNow } from './orders';

const LATE_DAYS = 21;
const SHOWN = 100;
const NEXT: Partial<Record<State, [State, string]>> = { paid: ['printing', 'Start printing'], printing: ['sent', 'Mark as sent'], sent: ['delivered', 'Mark as delivered'] };
const BACK: Partial<Record<State, State>> = { printing: 'paid', sent: 'printing', delivered: 'sent' };
const NAMES: Record<State, string> = { unpaid: 'Not paid', paid: 'To print', printing: 'Printing', sent: 'On its way', delivered: 'Delivered', refunded: 'Refunded' };

const esc = (text: unknown) => String(text ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const day = (at: number | null) => (at ? new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }).format(at) : '');

export async function takeStep(env: Env, number: string, form: FormData, now: number) {
  const step = String(form.get('step'));
  const from = String(form.get('from')) as State;
  // `from` is what the page showed, so an old tab can't move an order that has since changed.
  if (step === 'next' && NEXT[from]) {
    const [to] = NEXT[from];
    await env.DB.prepare(`UPDATE orders SET state = ?1, ${to} = ?2 WHERE number = ?3 AND state = ?4`).bind(to, now, number, from).run();
  } else if (step === 'back' && BACK[from]) {
    await env.DB.prepare(`UPDATE orders SET state = ?1, ${from} = NULL WHERE number = ?2 AND state = ?3 AND erased IS NULL`).bind(BACK[from], number, from).run();
  } else if (step === 'refunded') {
    await env.DB.prepare("UPDATE orders SET state = 'refunded', refunded = ?1 WHERE number = ?2 AND state = ?3 AND state NOT IN ('unpaid', 'refunded')").bind(now, number, from).run();
  } else if (step === 'settled') {
    await env.DB.prepare('UPDATE orders SET settled = problem, problem = NULL WHERE number = ?1 AND problem = ?2').bind(number, String(form.get('problem'))).run();
  } else if (step === 'erase') await eraseNow(env, number, now);
}

function card(o: Order) {
  const size = sizeOf(o.size);
  const night = o.poster ? nightFrom(o.poster) : null;
  const button = (step: string, label: string, main = false) => `<button name="step" value="${step}"${main ? ' class="main"' : ''}>${label}</button>`;
  const late = o.state !== 'refunded' && !o.delivered && o.paid && Date.now() - o.paid > LATE_DAYS * DAY;
  const dates = ([['Ordered', o.created], ['Paid', o.paid], ['Printing', o.printing], ['Sent', o.sent], ['Delivered', o.delivered], ['Refunded', o.refunded], ['Details erased', o.erased]] as const)
    .filter(([, at]) => at).map(([what, at]) => `${what} ${day(at)}`).join(' · ');
  return `<article><form method="post" action="/desk/${esc(o.number)}"><input type="hidden" name="from" value="${o.state}"><input type="hidden" name="problem" value="${esc(o.problem)}">
<h3>${esc(o.number)} <small>${NAMES[o.state]}</small></h3>
${o.problem ? `<p class="alert">${esc(o.problem)}. Check it in Razorpay. ${button('settled', 'Dealt with')}</p>` : ''}${late ? `<p class="alert">Paid more than ${LATE_DAYS} days ago and not delivered.</p>` : ''}
<p>${esc(size?.name)}, ${esc(size?.note)}. ${rupees(o.amount / 100)}${o.payment ? `. Payment <code>${esc(o.payment)}</code>` : ''}</p>
${o.erased ? '' : `<div class="two"><address>${[o.name, o.line1, o.line2, `${o.city} ${o.pin}`, o.region].filter(Boolean).map(esc).join('<br>')}<br>${esc(o.phone)}<br>${esc(o.email)}</address>
<div>${night ? `<p>${esc(night.title || 'No words')}<br>${esc(night.date)}${knowsTime(night) ? ` at ${esc(night.time)}` : ', no time given'}, ${esc(night.placeName)}</p>` : ''}<label>Poster code, for the print desk<textarea readonly rows="3">${esc(o.poster)}</textarea></label></div></div>`}
<p class="quiet">${dates}</p>
<div class="row">${NEXT[o.state] ? button('next', NEXT[o.state]![1], true) : ''}${BACK[o.state] && !o.erased ? button('back', 'Undo last step') : ''}</div>
${o.erased && !o.paid ? '' : `<details><summary>More</summary><div class="row">${['unpaid', 'refunded'].includes(o.state) ? '' : button('refunded', 'Mark as refunded')}${!o.erased && ['unpaid', 'delivered', 'refunded'].includes(o.state) ? button('erase', 'Erase name, address and poster') : ''}</div>
<p class="quiet">To refund someone, do it in Razorpay. This page then updates by itself. Erasing can’t be undone.</p></details>`}
</form></article>`;
}

const STYLE = `:root{color-scheme:dark}body{margin:0 auto;max-width:860px;padding:32px 20px 80px;background:#000;color:#ece6d8;font:1rem/1.5 system-ui,sans-serif}h1{font-weight:300;font-size:2.25rem;margin:0 0 20px}h2{font-size:1.25rem;margin:48px 0 14px}h3{margin:0;font-size:1.125rem}h3 small,.quiet{color:#a9afc0;font-weight:400;font-size:.9375rem}p{margin:10px 0}
article{border:1px solid #2a3042;border-radius:18px;padding:20px;margin:0 0 14px}.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:20px}address{font-style:normal}textarea,input[type=search]{box-sizing:border-box;width:100%;padding:12px;border:1px solid #2a3042;border-radius:12px;background:#10131d;color:inherit;font:inherit}textarea{font-size:.8125rem;overflow-wrap:anywhere}code{overflow-wrap:anywhere}
button{min-height:44px;padding:0 20px;border:1px solid #6b7083;border-radius:22px;background:none;color:inherit;font:inherit;font-weight:600;cursor:pointer}.main{border-color:#ce1818;background:#ce1818;color:#fff}.row{display:flex;flex-wrap:wrap;gap:10px}.find{display:flex;gap:10px}summary{min-height:44px;line-height:44px;cursor:pointer}.alert{padding:12px 16px;border-radius:12px;background:#ffd166;color:#000}.alert button{margin-left:8px;border-color:#000}:focus-visible{outline:2px solid #ff7466;outline-offset:2px}`;

export async function desk(env: Env, find: string, now: number): Promise<Response> {
  const list = async (where: string, ...values: unknown[]) => (await env.DB.prepare(`SELECT * FROM orders WHERE ${where} LIMIT ${SHOWN}`).bind(...values).all<Order>()).results;
  const part = (title: string, orders: Order[], none = '') => (orders.length || none ? `<h2>${title}${orders.length === SHOWN ? `, first ${SHOWN}` : ''}</h2>${orders.map(card).join('') || `<p class="quiet">${none}</p>`}` : '');
  let body: string;
  if (find) body = part('Found', await list('number = ?1 OR payment = ?1', find), 'No order has this number or payment ID.') + '<p><a href="/desk">All orders</a></p>';
  else {
    const late = now - LATE_DAYS * DAY;
    const isLate = "(state IN ('paid', 'printing', 'sent') AND paid <= ?1)";
    const [alarms, open, done, unpaid, last] = await Promise.all([
      list(`problem IS NOT NULL OR ${isLate} ORDER BY paid`, late),
      list("state IN ('paid', 'printing', 'sent') AND problem IS NULL AND paid > ?1 ORDER BY paid", late),
      list("state IN ('delivered', 'refunded') AND problem IS NULL ORDER BY COALESCE(refunded, delivered) DESC"),
      env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE state = 'unpaid' AND erased IS NULL").first<{ n: number }>(),
      env.DB.prepare('SELECT at FROM cleanup').first<{ at: number }>(),
    ]);
    const stuck = !last || now - last.at > 2 * DAY;
    body = `${stuck ? `<p class="alert">The daily clean-up ${last ? `last finished on ${day(last.at)}` : 'has never finished'}, so old details may not be erased. It should run every day.</p>` : ''}
${part('Needs attention', alarms)}${part('To do', open, 'Nothing waiting.')}${part('Done', done)}<p class="quiet">${unpaid?.n ?? 0} started but not paid. ${last ? `Last clean-up ${day(last.at)}.` : ''}</p>`;
  }
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Orders, Unite</title><style>${STYLE}</style></head><body><h1>Orders</h1><form class="find" action="/desk"><input type="search" name="find" aria-label="Order number or payment ID" placeholder="Order number or payment ID" value="${esc(find)}"><button>Find</button></form>${body}</body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" } });
}

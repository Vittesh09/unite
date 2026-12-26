/**
 * The website is plain files. Only /testers runs this: it emails the address someone gives to us, and keeps nothing.
 * Never log the address, and keep it out of the subject, which Cloudflare lists.
 */
interface Mail { to: string; from: { email: string; name: string }; subject: string; text: string }
export interface Env {
  EMAIL: { send(mail: Mail): Promise<unknown> };
  LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> };
  FROM: string;
  TO: string;
}

const EMAIL = /^[\w.!#$%&'*+/=?^`{|}~-]{1,64}@(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i;
const answer = (status: number) => new Response(null, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/testers') return answer(404);
    if (request.method !== 'POST') return answer(405);
    // Only our own page may send, and only something as short as an address.
    if (request.headers.get('origin') !== url.origin) return answer(403);
    if (!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return answer(415);
    if (!(Number(request.headers.get('content-length')) <= 1000)) return answer(413);
    const { success } = await env.LIMIT.limit({ key: request.headers.get('cf-connecting-ip') ?? 'unknown' });
    if (!success) return answer(429);

    const given = new URLSearchParams((await request.text()).slice(0, 1000));
    // A program filled in the field nobody sees. It is told all went well, so it doesn't try another way.
    if (given.get('website')) return answer(204);
    const email = (given.get('email') ?? '').trim();
    if (email.length > 254 || !EMAIL.test(email)) return answer(400);
    try {
      await env.EMAIL.send({ to: env.TO, from: { email: env.FROM, name: 'Unite website' }, subject: 'Someone wants to test Unite', text: `${email}\n\nThey asked on the website to test Unite on Android.` });
      return answer(204);
    } catch {
      console.error('A tester address could not be sent');
      return answer(502);
    }
  },
};

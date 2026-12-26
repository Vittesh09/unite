import { beforeEach, describe, expect, it, vi } from 'vitest';
import site from '../site/worker';

const send = vi.fn();
const limit = vi.fn();
const env = { EMAIL: { send }, LIMIT: { limit }, FROM: 'site@unite.example', TO: 'us@unite.example' };

function ask(fields: Record<string, string>, { headers = {}, method = 'POST', path = '/testers' }: { headers?: Record<string, string>; method?: string; path?: string } = {}) {
  const body = new URLSearchParams(fields).toString();
  return site.fetch(new Request(`https://unite.example${path}`, { method, body: method === 'GET' ? undefined : body, headers: {
    origin: 'https://unite.example', 'content-type': 'application/x-www-form-urlencoded;charset=UTF-8', 'content-length': String(body.length), ...headers,
  } }), env);
}
let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  send.mockReset().mockResolvedValue({});
  limit.mockReset().mockResolvedValue({ success: true });
  logged = vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('asking for testers', () => {
  it('emails the address to us, and only in the message itself', async () => {
    expect((await ask({ email: ' ravi.k+unite@gmail.com ' })).status).toBe(204);
    expect(send).toHaveBeenCalledOnce();
    const { to, subject, text } = send.mock.calls[0][0];
    expect(to).toBe('us@unite.example');
    expect(text).toMatch(/^ravi\.k\+unite@gmail\.com\n/);
    expect(subject).not.toContain('@');
  });

  it('turns away what is not one address', async () => {
    for (const email of ['', 'ravi', 'a@b', 'a@b.com, c@d.com', 'a@b.com\nBcc: c@d.com', '<b>@x.com', `${'a'.repeat(65)}@x.com`]) expect((await ask({ email })).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('turns away other sites, other kinds of request, long ones and too many', async () => {
    const email = 'ravi@gmail.com';
    expect((await ask({ email }, { headers: { origin: 'https://elsewhere.example' } })).status).toBe(403);
    expect((await ask({ email }, { headers: { 'content-type': 'text/plain' } })).status).toBe(415);
    expect((await ask({ email }, { headers: { 'content-length': '5000' } })).status).toBe(413);
    expect((await ask({ email }, { method: 'GET' })).status).toBe(405);
    expect((await ask({ email }, { path: '/other' })).status).toBe(404);
    limit.mockResolvedValue({ success: false });
    expect((await ask({ email })).status).toBe(429);
    expect(send).not.toHaveBeenCalled();
  });

  it('quietly drops programs that fill in the hidden field', async () => {
    expect((await ask({ email: 'bot@spam.com', website: 'https://spam.com' })).status).toBe(204);
    expect(send).not.toHaveBeenCalled();
  });

  it('says so when it could not be sent, without writing down the address', async () => {
    send.mockRejectedValue(new Error('no to ravi@gmail.com'));
    expect((await ask({ email: 'ravi@gmail.com' })).status).toBe(502);
    expect(JSON.stringify(logged.mock.calls)).not.toContain('ravi');
  });
});

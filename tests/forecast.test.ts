import { beforeEach, describe, expect, it, vi } from 'vitest';
import relay, { hourly } from '../forecast/index';

const at = (time: string, cloud?: number) => ({ time, data: { instant: { details: cloud == null ? {} : { cloud_area_fraction: cloud } } } });
const body = { properties: { timeseries: [at('2026-12-24T12:00:00Z', 10.4), at('2026-12-24T13:00:00Z', 20), at('2026-12-24T19:00:00Z', 80)] } };
const EXPIRES = 'Thu, 24 Dec 2026 13:00:00 GMT';
const met = vi.fn();
let kept: Map<string, Response>;
let waiting: Promise<unknown>[];

async function ask(path: string, method = 'GET') {
  const reply = await relay.fetch(new Request(`https://forecast.example${path}`, { method }), {}, { waitUntil: (p) => { waiting.push(p); } });
  await Promise.all(waiting);
  return reply;
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T12:10:00Z') });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  kept = new Map();
  waiting = [];
  vi.stubGlobal('caches', { default: { match: async (r: Request) => kept.get(r.url)?.clone(), put: async (r: Request, a: Response) => { kept.set(r.url, a); } } });
  met.mockReset().mockImplementation(async () => new Response(JSON.stringify(body), { headers: { expires: EXPIRES, 'last-modified': 'Thu, 24 Dec 2026 12:00:00 GMT' } }));
  vi.stubGlobal('fetch', met);
});

describe('the forecast relay', () => {
  it('gives one value an hour', async () => {
    expect(hourly(body).cover).toEqual([10, 20, 30, 40, 50, 60, 70, 80]);
    expect(hourly({ properties: { timeseries: [at('2026-12-24T12:00:00Z', 5), at('2026-12-24T13:00:00Z'), at('2026-12-25T12:00:00Z', 9)] } }).cover).toEqual([5, 9]);
    const reply = await ask('/clouds?lat=19.1&lon=72.9');
    expect(reply.headers.get('access-control-allow-origin')).toBe('*');
    expect((await reply.json()).hours[0]).toBe(Date.parse('2026-12-24T12:00:00Z'));
  });
  it('names Unite, and asks once until the answer runs out', async () => {
    await ask('/clouds?lat=19.1&lon=72.9');
    await ask('/clouds?lat=19.1&lon=72.9&anything=else');
    expect(met).toHaveBeenCalledTimes(1);
    expect(met.mock.calls[0][1].headers['user-agent']).toContain('unite.vittesh.com');
    vi.setSystemTime(new Date('2026-12-24T13:05:00Z'));
    met.mockResolvedValueOnce(new Response(null, { status: 304, headers: { expires: 'Thu, 24 Dec 2026 14:00:00 GMT' } }));
    expect((await (await ask('/clouds?lat=19.1&lon=72.9')).json()).cover).toHaveLength(8);
    expect(met.mock.calls[1][1].headers['if-modified-since']).toBe('Thu, 24 Dec 2026 12:00:00 GMT');
    await ask('/clouds?lat=19.1&lon=72.9');
    expect(met).toHaveBeenCalledTimes(2);
  });
  it('gives the last answer when theirs is out of reach', async () => {
    await ask('/clouds?lat=19.1&lon=72.9');
    vi.setSystemTime(new Date('2026-12-24T15:00:00Z'));
    met.mockResolvedValue(new Response('', { status: 429 }));
    expect((await ask('/clouds?lat=19.1&lon=72.9')).status).toBe(200);
    expect((await ask('/clouds?lat=40.7&lon=-74.0')).status).toBe(502);
  });
  it('turns away exact places and anything else', async () => {
    for (const path of ['/clouds', '/clouds?lat=19.0761&lon=72.9', '/clouds?lat=95.0&lon=10.0', '/clouds?lat=1.0&lon=x']) expect((await ask(path)).status, path).toBe(400);
    expect((await ask('/')).status).toBe(404);
    expect((await ask('/clouds?lat=19.1&lon=72.9', 'POST')).status).toBe(405);
    expect(met).not.toHaveBeenCalled();
  });
});

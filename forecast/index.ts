/**
 * Passes cloud forecasts from MET Norway to the app. Their terms ask phone apps to go through a relay like this one, which
 * names Unite, keeps each answer until it runs out, and never tells them who asked.
 * https://docs.api.met.no/doc/TermsOfService
 */
const SOURCE = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
const AGENT = 'Unite/1.0 https://unite.vittesh.com';
const HOUR = 3_600_000;
/** An answer that has run out is still kept this long, in case theirs is out of reach or hasn't changed. */
const SPARE_SECONDS = 86_400;

export interface Forecast { hours: number[]; cover: number[] }
interface Reply { properties: { timeseries: { time: string; data: { instant: { details: { cloud_area_fraction?: number } } } }[] } }
interface Context { waitUntil(promise: Promise<unknown>): void }

/** One value an hour. They give every hour for the first days and every sixth after, so the hours between are filled in evenly. */
export function hourly({ properties: { timeseries } }: Reply): Forecast {
  const hours: number[] = [];
  const cover: number[] = [];
  for (const { time, data } of timeseries) {
    const [at, value] = [Date.parse(time), data.instant.details.cloud_area_fraction];
    if (value == null || !Number.isFinite(at)) continue;
    const [last, before] = [hours.at(-1), cover.at(-1)];
    if (last != null && before != null && at - last <= 6 * HOUR) {
      for (let t = last + HOUR; t < at; t += HOUR) { hours.push(t); cover.push(Math.round(before + (value - before) * (t - last) / (at - last))); }
    }
    hours.push(at);
    cover.push(Math.round(value));
  }
  return { hours, cover };
}

/** To about 10 km, as the app sends it. Anything finer is turned away, so nobody's exact place ever gets here. */
const coarse = (text: string | null, most: number) => (text && /^-?\d{1,3}\.\d$/.test(text) && Math.abs(+text) <= most ? (+text).toFixed(1).replace('-0.0', '0.0') : null);

const answer = (body: string, status: number, maxAge = 0) => new Response(body, { status, headers: {
  'content-type': 'application/json', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff', 'cache-control': maxAge > 0 ? `public, max-age=${maxAge}` : 'no-store',
} });
const refuse = (error: string, status: number) => answer(JSON.stringify({ error }), status);
const left = (until: number) => Math.max(60, Math.round((until - Date.now()) / 1000));

export default {
  async fetch(request: Request, _env: unknown, context: Context): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== '/clouds') return refuse('Not found', 404);
    if (request.method !== 'GET') return refuse('Only GET', 405);
    const [lat, lon] = [coarse(url.searchParams.get('lat'), 90), coarse(url.searchParams.get('lon'), 180)];
    if (!lat || !lon) return refuse('Give lat and lon with one decimal', 400);

    const { default: cache } = caches as unknown as { default: Cache };
    const key = new Request(`${url.origin}/clouds?lat=${lat}&lon=${lon}`);
    const kept = await cache.match(key);
    const until = Number(kept?.headers.get('x-until') ?? 0);
    if (kept && until > Date.now()) return answer(await kept.text(), 200, left(until));

    const keep = (body: string, reply: Response) => {
      // At least ten minutes, even if theirs gives no time or one that has passed.
      const next = Math.max(Date.parse(reply.headers.get('expires') ?? '') || 0, Date.now() + 600_000);
      context.waitUntil(cache.put(key, new Response(body, { headers: {
        'cache-control': `public, max-age=${left(next) + SPARE_SECONDS}`, 'x-until': String(next), 'x-modified': reply.headers.get('last-modified') ?? kept?.headers.get('x-modified') ?? '',
      } })));
      return answer(body, 200, left(next));
    };
    try {
      const modified = kept?.headers.get('x-modified');
      const reply = await fetch(`${SOURCE}?lat=${lat}&lon=${lon}`, { headers: { 'user-agent': AGENT, ...(modified ? { 'if-modified-since': modified } : {}) }, signal: AbortSignal.timeout(10_000) });
      if (reply.status === 304 && kept) return keep(await kept.text(), reply);
      if (!reply.ok) throw new Error(`MET Norway answered ${reply.status}`);
      const forecast = hourly(await reply.json() as Reply);
      if (!forecast.hours.length) throw new Error('MET Norway sent no clouds');
      return keep(JSON.stringify(forecast), reply);
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'Failed');
      return kept ? answer(await kept.text(), 200, 600) : refuse('No forecast right now', 502);
    }
  },
};

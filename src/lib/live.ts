/** Small pieces of live data, kept on the phone so everything still opens without a connection. */
export interface Live<T> { data: T; at: Date; fresh: boolean }

export const LIVE_PREFIX = 'unite.live.';
const pending = new Map<string, Promise<unknown>>();

export function readLive<T>(key: string, maxAgeMs: number): Live<T> | null {
  try {
    const saved = JSON.parse(localStorage.getItem(LIVE_PREFIX + key) ?? 'null') as { data: T; at: number } | null;
    return saved && { data: saved.data, at: new Date(saved.at), fresh: Date.now() - saved.at < maxAgeMs };
  } catch {
    return null;
  }
}

/** The saved copy while it is recent, otherwise a new one. Falls back to an old copy, then null. */
export async function loadLive<T>(key: string, maxAgeMs: number, load: () => Promise<T>): Promise<Live<T> | null> {
  const saved = readLive<T>(key, maxAgeMs);
  if (saved?.fresh) return saved;
  try {
    if (!pending.has(key)) pending.set(key, load());
    const data = await pending.get(key) as T;
    localStorage.setItem(LIVE_PREFIX + key, JSON.stringify({ data, at: Date.now() }));
    return { data, at: new Date(), fresh: true };
  } catch {
    return saved;
  } finally {
    pending.delete(key);
  }
}

export async function getJson<T>(url: string): Promise<T> {
  // AbortSignal.timeout would do this, but older phones don't have it.
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), 15_000);
  try {
    const response = await fetch(url, { signal: limit.signal });
    if (!response.ok) throw new Error(`${response.status} from ${new URL(url).host}`);
    return await response.json() as T;
  } finally {
    clearTimeout(timer);
  }
}

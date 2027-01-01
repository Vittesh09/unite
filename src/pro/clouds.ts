/** Hourly cloud cover for the place someone has set, unless they turn it off in Settings. */
import type { LatLon } from '../astro/ephemeris';
import { getJson, type Live, loadLive } from '../lib/live';

/** Our own relay for MET Norway, set by VITE_FORECAST when the app is built. Without it, Open-Meteo. See forecast/README.md. */
const RELAY = import.meta.env.VITE_FORECAST as string | undefined;
export const FORECASTER = RELAY ? 'MET Norway' : 'Open-Meteo';

/** What leaves the phone, said where it can be turned off. */
export const FORECAST_SENDS = `Sends your area, to about 10 km, ${RELAY ? 'through our relay to' : 'to'} ${FORECASTER}`;

export interface Clouds { hours: number[]; cover: (number | null)[] }

/** One decimal is about 10 km: enough for weather, and no more of someone's place than is needed. */
const coarse = (n: number) => n.toFixed(1);

/** Test versions can have a cloudy night whatever the weather, to see what Home makes of it. */
let pretend = false;
export const pretending = () => pretend;
export const pretendCloudy = (on: boolean) => { pretend = on; };

export function loadClouds({ lat, lon }: LatLon): Promise<Live<Clouds> | null> {
  if (pretend) {
    const from = Math.floor(Date.now() / 3_600_000) - 24;
    const hours = Array.from({ length: 48 }, (_, i) => (from + i) * 3_600_000);
    return Promise.resolve({ data: { hours, cover: hours.map(() => 90) }, at: new Date(), fresh: true });
  }
  const [la, lo] = [coarse(lat), coarse(lon)];
  return loadLive<Clouds>(`clouds.${RELAY ? 'met.' : ''}${la}.${lo}`, 2 * 3_600_000, async () => {
    if (RELAY) {
      const sent = await getJson<Partial<Clouds>>(`${RELAY}/clouds?lat=${la}&lon=${lo}`);
      // Anything else counts as no answer, so Home offers to try again.
      if (!Array.isArray(sent.hours) || !Array.isArray(sent.cover)) throw new Error('No forecast in the answer');
      return sent as Clouds;
    }
    const { hourly } = await getJson<{ hourly: { time: number[]; cloud_cover: (number | null)[] } }>(
      `https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=cloud_cover&forecast_days=8&timeformat=unixtime`);
    return { hours: hourly.time.map((t) => t * 1000), cover: hourly.cloud_cover };
  });
}

/** Average cloud between two moments, 0 to 1, or null when the forecast doesn't reach. */
export function cloudBetween({ hours, cover }: Clouds, from: Date, to: Date): number | null {
  const inside = cover.filter((c, i): c is number => c != null && hours[i] >= from.getTime() - 1_800_000 && hours[i] <= to.getTime() + 1_800_000);
  return inside.length ? inside.reduce((a, b) => a + b, 0) / inside.length / 100 : null;
}

/** Enough to hide most of the sky, so the night is about the clouds. */
export const isCovered = (cover: number | null | undefined) => cover != null && cover > 0.7;

/** The same in words, as a forecaster would say it. */
export const cloudWords = (cover: number) => (cover < 0.1 ? 'Clear sky' : cover < 0.3 ? 'Mostly clear' : cover < 0.7 ? 'Partly cloudy' : cover < 0.95 ? 'Mostly cloudy' : 'Overcast');

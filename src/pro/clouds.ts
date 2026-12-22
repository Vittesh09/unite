/** Hourly cloud cover from Open-Meteo. Only asked for once the person turns it on. */
import type { LatLon } from '../astro/ephemeris';
import { getJson, loadLive } from '../lib/live';

export interface Clouds { hours: number[]; cover: (number | null)[] }

/** One decimal is about 10 km: enough for weather, and no more of someone's place than is needed. */
const coarse = (n: number) => n.toFixed(1);

export function loadClouds({ lat, lon }: LatLon) {
  const [la, lo] = [coarse(lat), coarse(lon)];
  return loadLive<Clouds>(`clouds.${la}.${lo}`, 2 * 3_600_000, async () => {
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

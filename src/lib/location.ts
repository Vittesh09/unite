import { Geolocation } from '@capacitor/geolocation';
import type { LatLon } from '../astro/ephemeris';
import { getState, update } from './store';
import { loadTowns } from './towns';

/** Two decimals is about 1 km, so no exact position is ever stored. */
const round = (n: number) => Math.round(n * 100) / 100;

async function find() {
  // Coarse accuracy is plenty: 10 km moves the sky by 0.1°.
  const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 600_000 });
  await loadTowns();
  return { lat: round(coords.latitude), lon: round(coords.longitude) };
}

/** Asks the phone where it is. `wanted` is checked once it answers, in case the person has moved on. */
export async function locateDevice(wanted = () => true): Promise<boolean> {
  try {
    const here = await find();
    if (wanted()) update({ place: { ...here, source: 'device' } });
    return true;
  } catch {
    return false;
  }
}

/** What stopped it: Unite isn't allowed, location is off for the whole phone, or it just didn't work this time. */
export async function whyNotFound(): Promise<'app' | 'phone' | 'unknown'> {
  try {
    const { location, coarseLocation } = await Geolocation.checkPermissions();
    return location === 'denied' && coarseLocation === 'denied' ? 'app' : 'unknown';
  } catch {
    return 'phone';
  }
}

export const useCity = ({ lat, lon, name }: LatLon & { name: string }) => update({ place: { lat, lon, name, source: 'manual' } });

/** Reads the list of towns, then shows the place by its name. Only a place found by the phone needs it. */
export async function nameDevice() {
  if (getState().place.source !== 'device') return;
  await loadTowns();
  const { place } = getState();
  if (place.source === 'device') update({ place: { ...place } });
}

export async function locationAllowed(): Promise<boolean> {
  try {
    const { location, coarseLocation } = await Geolocation.checkPermissions();
    return location === 'granted' || coarseLocation === 'granted';
  } catch {
    // Location is switched off for the whole phone.
    return false;
  }
}

/** Keeps up with someone who travels, without ever asking. Under about 20 km the same passes can be seen. */
export async function followDevice() {
  const { place } = getState();
  if (place.source !== 'device' || !(await locationAllowed())) return;
  try {
    const here = await find();
    if (Math.abs(here.lat - place.lat) > 0.2 || Math.abs(here.lon - place.lon) > 0.2) update({ place: { ...here, source: 'device' } });
  } catch { /* The last place still holds. */ }
}

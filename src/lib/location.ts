import { Geolocation } from '@capacitor/geolocation';
import { getState, update } from './store';

/** Two decimals is about 1 km, so no exact position is ever stored. */
const round = (n: number) => Math.round(n * 100) / 100;

async function find() {
  // Coarse accuracy is plenty: 10 km moves the sky by 0.1°.
  const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 600_000 });
  return { lat: round(coords.latitude), lon: round(coords.longitude) };
}

/** Asks the phone where it is. */
export async function locateDevice(): Promise<boolean> {
  try {
    update({ place: { ...(await find()), source: 'device' } });
    return true;
  } catch {
    return false;
  }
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

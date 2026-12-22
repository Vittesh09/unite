import { Geolocation } from '@capacitor/geolocation';
import { update } from './store';

/** Ask the device where it is. Coarse accuracy is plenty: 10 km moves the sky by 0.1°. */
export async function locateDevice(): Promise<boolean> {
  try {
    const { coords } = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 600_000 });
    // Two decimals is about 1 km, so no exact position is ever stored.
    const round = (n: number) => Math.round(n * 100) / 100;
    update({ place: { lat: round(coords.latitude), lon: round(coords.longitude), source: 'device' } });
    return true;
  } catch {
    return false;
  }
}

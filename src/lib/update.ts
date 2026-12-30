/** Newer versions, through Google Play. Elsewhere, and for a copy that didn't come from Google Play, there never is one. */
import { Capacitor } from '@capacitor/core';
import { phone } from './phone-settings';

export const updateWaiting = async (): Promise<boolean> => Capacitor.getPlatform() === 'android'
  && phone.newer().then(({ ready }) => ready, () => false);

/** Google Play takes over the screen, updates Unite and opens it again. */
export const updateNow = () => { void phone.renew().catch(() => {}); };

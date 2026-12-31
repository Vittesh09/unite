/** Newer versions, through Google Play or the App Store. In a browser, and for an Android copy that didn't come from Google Play, there never is one. */
import { Capacitor } from '@capacitor/core';
import { phone } from './phone-settings';

/** The version that is waiting, as its store names it, or nothing. */
export const updateWaiting = async (): Promise<string> => (Capacitor.isNativePlatform()
  ? phone.newer().then(({ ready, version }) => (ready ? version : ''), () => '') : '');

/** Google Play takes over the screen, updates Unite and opens it again. On an iPhone, Unite's page in the App Store opens. */
export const updateNow = () => { void phone.renew().catch(() => {}); };

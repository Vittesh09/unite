/** Unite's own page in the phone's settings, or on Android the switch for all location. */
import { Capacitor, registerPlugin } from '@capacitor/core';

/** Unite's own small additions to Android. */
export const phone = registerPlugin<{ clock(): Promise<{ hours: 12 | 24 }>; open(): Promise<void>; location(): Promise<void>; awake(options: { on: boolean }): Promise<void>; quiet(): Promise<{ quiet: boolean }>; feel(options: { kind: string }): Promise<void>; newer(): Promise<{ ready: boolean }>; renew(): Promise<void> }>('AppSettings');

export function openPhoneSettings(page: 'app' | 'phone' = 'app') {
  if (Capacitor.getPlatform() === 'android') void (page === 'phone' ? phone.location() : phone.open()).catch(() => {});
  else window.open('app-settings:');
}

/** Keeps the screen on while the phone is held up to the sky, when nobody touches it. Android only, for now. */
export const keepAwake = (on: boolean) => { if (Capacitor.getPlatform() === 'android') void phone.awake({ on }).catch(() => {}); };

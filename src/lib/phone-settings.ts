/** Unite's own page in the phone's settings, or on Android the switch for all location. */
import { Capacitor, registerPlugin } from '@capacitor/core';

const plugin = registerPlugin<{ open(): Promise<void>; location(): Promise<void>; awake(options: { on: boolean }): Promise<void> }>('AppSettings');

export function openPhoneSettings(page: 'app' | 'phone' = 'app') {
  if (Capacitor.getPlatform() === 'android') void (page === 'phone' ? plugin.location() : plugin.open()).catch(() => {});
  else window.open('app-settings:');
}

/** Keeps the screen on while the phone is held up to the sky or a video is made, when nobody touches it. Android only, for now. */
export const keepAwake = (on: boolean) => { if (Capacitor.getPlatform() === 'android') void plugin.awake({ on }).catch(() => {}); };

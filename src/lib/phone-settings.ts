/** Unite's own page in the phone's settings, or on Android the switch for all location. */
import { Capacitor, registerPlugin } from '@capacitor/core';

const plugin = registerPlugin<{ open(): Promise<void>; location(): Promise<void> }>('AppSettings');

export function openPhoneSettings(page: 'app' | 'phone' = 'app') {
  if (Capacitor.getPlatform() === 'android') void (page === 'phone' ? plugin.location() : plugin.open()).catch(() => {});
  else window.open('app-settings:');
}

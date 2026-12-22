/** Unite's own page in the phone's settings. */
import { Capacitor, registerPlugin } from '@capacitor/core';

const plugin = registerPlugin<{ open(): Promise<void> }>('AppSettings');

export function openPhoneSettings() {
  if (Capacitor.getPlatform() === 'android') void plugin.open().catch(() => {});
  else window.open('app-settings:');
}

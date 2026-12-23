/** Whether this phone's owner chose a 24-hour clock. A web page can't tell by itself, so the phone is asked. */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { setClock } from './format';

const plugin = registerPlugin<{ clock(): Promise<{ hours: 12 | 24 }> }>('AppSettings');

/** Runs `changed` when times now read differently. */
export async function readClock(changed: () => void) {
  if (!Capacitor.isNativePlatform()) return;
  try { if (setClock((await plugin.clock()).hours)) changed(); } catch { /* The language's own habit will do. */ }
}

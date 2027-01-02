/** Whether this phone's owner chose a 24-hour clock. A web page can't tell by itself, so the phone is asked. */
import { Capacitor } from '@capacitor/core';
import { setClock } from './format';
import { phone } from './phone-settings';

const KEY = 'unite.clock';
// What the phone said last time holds until it answers again, so a page that opens at once has its times right.
const last = Number(globalThis.localStorage?.getItem(KEY));
if (last === 12 || last === 24) setClock(last);

/** Runs `changed` when times now read differently. */
export async function readClock(changed: () => void) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { hours } = await phone.clock();
    if (setClock(hours)) changed();
    localStorage.setItem(KEY, String(hours));
  } catch { /* The language's own habit will do. */ }
}

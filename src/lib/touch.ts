/**
 * What a finger feels. Four kinds and no more, so each keeps its meaning, and nothing while a page scrolls.
 * Android plays its own tuned effects, which follow the phone's setting for touch vibration.
 */
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { phone } from './phone-settings';

export type Feel = 'tick' | 'firm' | 'success' | 'warning';

const APPLE: Record<Feel, () => Promise<void>> = {
  tick: () => Haptics.impact({ style: ImpactStyle.Light }),
  firm: () => Haptics.impact({ style: ImpactStyle.Medium }),
  success: () => Haptics.notification({ type: NotificationType.Success }),
  warning: () => Haptics.notification({ type: NotificationType.Warning }),
};
/** Closer together than this they blur into a buzz. */
const GAP_MS = 45;
let last = 0;

/** `tick`: a night, a tab, a switch. `firm`: something kept, set or found. `success`: Pro opened. `warning`: before something is removed. */
export function feel(kind: Feel) {
  const platform = Capacitor.getPlatform();
  const now = performance.now();
  if (platform === 'web' || (kind === 'tick' && now - last < GAP_MS)) return;
  last = now;
  void (platform === 'android' ? phone.feel({ kind }) : APPLE[kind]()).catch(() => {});
}

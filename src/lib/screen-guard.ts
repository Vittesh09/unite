/** Keeps a page out of screenshots and screen recordings while it is open. */
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface Guard {
  set(options: { on: boolean }): Promise<void>;
  addListener(event: 'screenshot', listener: () => void): Promise<PluginListenerHandle>;
}
const plugin = registerPlugin<Guard>('ScreenGuard');

export const guardScreen = (on: boolean) => { if (Capacitor.isNativePlatform()) void plugin.set({ on }).catch(() => {}); };

/** Only iPhones report this. Android shows its own message instead. */
export function onScreenshot(run: () => void): () => void {
  if (Capacitor.getPlatform() !== 'ios') return () => {};
  const listening = plugin.addListener('screenshot', run);
  return () => { void listening.then((handle) => handle.remove()).catch(() => {}); };
}

/** Empties what Unite keeps on the phone: only what it can fetch again, or everything. */
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { LIVE_PREFIX } from './live';
import { phone } from './phone-settings';
import { forgetAll } from './store';

/** News, launches, orbits and forecasts, pictures from the internet, and posters made for sharing. */
export async function clearCache() {
  Object.keys(localStorage).filter((key) => key.startsWith(LIVE_PREFIX)).forEach((key) => localStorage.removeItem(key));
  if (!Capacitor.isNativePlatform()) return;
  const { files } = await Filesystem.readdir({ path: '', directory: Directory.Cache }).catch(() => ({ files: [] }));
  await Promise.all(files.filter(({ name }) => /^unite-.*\.(png|json)$/.test(name)).map(({ name }) => Filesystem.deleteFile({ path: name, directory: Directory.Cache }).catch(() => {})));
  await phone.clear();
}

/** Back to how it was when it was first installed, apart from what was paid for. `quieten` takes back the reminders that are waiting. */
export async function clearEverything(quieten: () => Promise<void>) {
  forgetAll();
  await quieten().catch(() => {});
  await clearCache().catch(() => {});
}

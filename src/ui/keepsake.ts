/** Turns a Moment into files: a poster or a wallpaper, handed to the phone's share sheet. */
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { h } from '../lib/dom';
import { hasPro } from '../pro/access';
import { asPoster, type Moment } from '../pro/moments';
import { drawPoster, madeWith, PRINT } from '../pro/poster';

/** The size of a large phone's screen. Smaller ones have nearly the same shape. */
export const WALLPAPER = { width: 1320, height: 2868 };

async function share(blob: Blob, name: string) {
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(blob);
    h('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache });
  // Closing the share sheet without choosing anything isn't a failure.
  await Share.share({ files: [uri] }).catch((e: unknown) => { if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e; });
}

async function sharePicture(moment: Moment, width: number, ratio: number, name: string) {
  const canvas = h('canvas');
  await drawPoster(canvas, width, asPoster(moment), ratio);
  if (!hasPro()) madeWith(canvas, moment.style);
  const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, 'image/png'); });
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('No picture');
  await share(blob, name);
}
export const sharePrint = (moment: Moment) => sharePicture(moment, PRINT.width, PRINT.height / PRINT.width, 'unite-poster.png');
export const shareWallpaper = (moment: Moment) => sharePicture(moment, WALLPAPER.width, WALLPAPER.height / WALLPAPER.width, 'unite-wallpaper.png');

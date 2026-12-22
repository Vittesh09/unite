/** Turns a Moment into files: a print, a wallpaper or a video, handed to the phone's share sheet. */
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { h } from '../lib/dom';
import { asPoster, type Moment } from '../pro/moments';
import { drawPoster, FONT, PRINT, STYLES } from '../pro/poster';
import { makeRewind, REWIND_LENGTH } from './rewind';

/** The size of a large phone's screen. Smaller ones have nearly the same shape. */
export const WALLPAPER = { width: 1320, height: 2868 };
const VIDEO = { width: 1080, height: 1920 };
/** About 8 MB a film. The iOS simulator ignores this and makes them far bigger. */
const BITRATE = 5_000_000;
const TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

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
  const blob = await new Promise<Blob | null>((resolve) => { canvas.toBlob(resolve, 'image/png'); });
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error('No picture');
  await share(blob, name);
}
export const sharePrint = (moment: Moment) => sharePicture(moment, PRINT.width, PRINT.height / PRINT.width, 'unite-poster.png');
export const shareWallpaper = (moment: Moment) => sharePicture(moment, WALLPAPER.width, WALLPAPER.height / WALLPAPER.width, 'unite-wallpaper.png');

export const canMakeVideo = () => typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype && TYPES.some((type) => MediaRecorder.isTypeSupported(type));

/**
 * Films the rewind as it plays, so a video takes as long to make as to watch.
 * `show` is given the picture being filmed, and at the end a still of its last frame. `stop` ends it early, and then nothing comes back.
 */
export async function filmMoment(moment: Moment, show: (canvas: HTMLCanvasElement) => void, stop: AbortSignal): Promise<Blob | null> {
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t))!;
  const film = await makeRewind(moment, VIDEO.width, VIDEO.height, {
    finish(picture) {
      const ctx = picture.getContext('2d')!;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = STYLES[moment.style].quiet;
      ctx.textAlign = 'center';
      ctx.font = `400 ${VIDEO.width * 0.024}px ${FONT}`;
      ctx.fillText('Made with Unite', VIDEO.width / 2, VIDEO.height * 0.955);
    },
  });
  try {
    if (stop.aborted) return null;
    // The trails get ready on their first use, which would stall the film part-way.
    film.draw(3);
    film.draw(0);
    show(film.canvas);
    const recorder = new MediaRecorder(film.canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: BITRATE });
    const pieces: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size) pieces.push(e.data); };
    const ended = new Promise<void>((resolve, reject) => { recorder.onstop = () => resolve(); recorder.onerror = () => reject(new Error('Filming stopped')); });
    recorder.start(1000);
    const whole = await new Promise<boolean>((resolve) => {
      let began = 0;
      const step = (now: number) => {
        began ||= now;
        const t = (now - began) / 1000;
        // A hidden page stops drawing, which would leave a frozen stretch in the film.
        if (stop.aborted || document.hidden) return resolve(false);
        film.draw(Math.min(t, REWIND_LENGTH));
        if (t < REWIND_LENGTH) requestAnimationFrame(step); else resolve(true);
      };
      requestAnimationFrame(step);
    });
    recorder.stop();
    if (whole) {
      const still = h('canvas', { width: VIDEO.width, height: VIDEO.height });
      still.getContext('2d')!.drawImage(film.canvas, 0, 0);
      show(still);
    }
    await ended;
    if (!whole && !stop.aborted) throw new Error('Interrupted');
    return whole ? new Blob(pieces, { type: type.split(';')[0] }) : null;
  } finally { film.free(); }
}
export const shareVideo = (video: Blob) => share(video, video.type === 'video/mp4' ? 'unite-moment.mp4' : 'unite-moment.webm');

/** Repeats the word across the picture, so a photo of the screen is no use as a print. */
export function watermark(canvas: HTMLCanvasElement, ink: string) {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.5);
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = `500 ${width * 0.05}px ${FONT}`;
  for (let row = -9; row <= 9; row += 1) for (let column = -3; column <= 3; column += 1) {
    ctx.fillText('Unite preview', (column + (row % 2) / 2) * width * 0.44, row * width * 0.15);
  }
}

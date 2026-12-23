/** Turns a poster code from an order into the file to send to the printer. Runs on a computer and is not built into the app. */
import '@fontsource-variable/anek-latin/standard.css';
import '@fontsource-variable/anek-devanagari/standard.css';
import { asPoster, knowsTime } from './pro/moments';
import { FRAME_RATIO, readCode } from './pro/orders';
import { drawPoster } from './pro/poster';

/** A3 at 300 dots an inch. A4 has the same shape, so one file does for both. */
const WIDTH = 3508;
const box = document.querySelector('textarea')!;
const status = document.querySelector('p')!;
const button = document.querySelector('button')!;
const canvas = document.querySelector('canvas')!;
let turn = 0;

box.oninput = async () => {
  const mine = ++turn;
  const moment = readCode(box.value);
  button.disabled = true;
  canvas.width = 0;
  status.textContent = !box.value.trim() ? '' : moment ? 'Drawing…' : 'Part of this code is missing or changed. Copy it again, or ask the customer for it.';
  if (!moment) return;
  const next = document.createElement('canvas');
  await drawPoster(next, WIDTH, asPoster(moment), FRAME_RATIO);
  if (mine !== turn) return;
  canvas.width = next.width;
  canvas.height = next.height;
  canvas.getContext('2d')!.drawImage(next, 0, 0);
  status.textContent = `${moment.title || 'No title'}, ${moment.date}${knowsTime(moment) ? ` at ${moment.time}` : ', no time given'}, ${moment.placeName}`;
  button.disabled = false;
};

document.querySelector('form')!.onsubmit = (event) => {
  event.preventDefault();
  canvas.toBlob((blob) => {
    if (!blob) { status.textContent = 'Couldn’t make the file. Reload this page and try again.'; return; }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `unite-print-${readCode(box.value)!.date}.png`;
    link.click();
  }, 'image/png');
};

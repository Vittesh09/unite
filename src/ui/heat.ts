/** The light around a place as a heat picture, and the Bortle scale in the same colours. */
import type { LatLon } from '../astro/ephemeris';
import { h } from '../lib/dom';
import { getState, subscribe } from '../lib/store';
import { glowAt, HEAT, heatColor, loadDarkness, NIGHT_HEAT } from '../pro/darkness';

const KM_ACROSS = 320;
/** Worked out at a third of the size, since nothing in it is sharp. */
const COARSE = 3;

/** Every picture on show is painted again when red night mode is switched. */
const shown = new Map<HTMLCanvasElement, () => void>();
subscribe((_, changed) => { if (changed.has('nightMode')) shown.forEach((paint, canvas) => { if (canvas.isConnected) paint(); else shown.delete(canvas); }); });

export function heatGlow(at: LatLon) {
  const canvas = h('canvas', { class: 'heat', 'aria-hidden': 'true' });
  const paint = () => {
    const [w, tall] = [Math.ceil(canvas.clientWidth / COARSE), Math.ceil(canvas.clientHeight / COARSE)];
    if (!w || !tall) return;
    canvas.width = w;
    canvas.height = tall;
    const ctx = canvas.getContext('2d')!;
    const steps = getState().nightMode ? NIGHT_HEAT : HEAT;
    const image = ctx.createImageData(w, tall);
    const north = KM_ACROSS / w / 111.3;
    const east = north / Math.cos(at.lat * Math.PI / 180);
    for (let y = 0; y < tall; y += 1) for (let x = 0; x < w; x += 1) {
      image.data.set([...heatColor(glowAt(at.lat - (y + 0.5 - tall / 2) * north, at.lon + (x + 0.5 - w / 2) * east), steps), 255], (y * w + x) * 4);
    }
    ctx.putImageData(image, 0, 0);
  };
  void loadDarkness().then(() => { shown.set(canvas, paint); new ResizeObserver(paint).observe(canvas); }).catch(() => {});
  return h('span', { class: 'heat-stage', 'aria-hidden': 'true' }, canvas, h('i'));
}

const swatch = (step: number) => h('i', { style: { '--step': `rgb(${HEAT[step].join(' ')})`, '--night-step': `rgb(${NIGHT_HEAT[step].join(' ')})` } });

/** A place's score, under a bar in its colour from the scale. */
export const bortleTag = (score: number) => h('span', { class: 'bortle-tag' }, swatch(score - 1), `Bortle ${score}`);

/** The nine steps to choose from, with one lit. `you` marks a second one, to compare. */
export const bortlePicker = (score: number, pick: (score: number) => void, you?: number | null) =>
  h('div', { class: 'bortle-scale is-picker', role: 'group', 'aria-label': 'Places by Bortle score' }, ...HEAT.map((_, i) =>
    h('button', { type: 'button', class: i + 1 === score ? 'is-here' : '', 'aria-label': `Bortle ${i + 1}`, 'aria-pressed': String(i + 1 === score), onclick: () => pick(i + 1) }, swatch(i), i + 1, you === i + 1 && you !== score ? h('small', {}, 'You') : null)));

/** The nine steps, with this place's lit. */
export function bortleScale(score: number) {
  return h('span', { class: 'bortle-scale', role: 'img', 'aria-label': `${score} on a scale from 1, the darkest, to 9` }, ...HEAT.map((_, i) =>
    h('span', { class: i + 1 === score ? 'is-here' : '' }, swatch(i), i + 1)));
}

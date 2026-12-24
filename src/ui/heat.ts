/** The light around a place as a heat picture, and the Bortle scale in the same colours. */
import type { LatLon } from '../astro/ephemeris';
import { h } from '../lib/dom';
import { glowAt, HEAT, heatColor, loadDarkness } from '../pro/darkness';

const KM_ACROSS = 320;
/** Worked out at a third of the size, since nothing in it is sharp. */
const COARSE = 3;

export function heatGlow(at: LatLon) {
  const canvas = h('canvas', { class: 'heat', 'aria-hidden': 'true' });
  const paint = () => {
    const [w, tall] = [Math.ceil(canvas.clientWidth / COARSE), Math.ceil(canvas.clientHeight / COARSE)];
    if (!w || !tall) return;
    canvas.width = w;
    canvas.height = tall;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(w, tall);
    const north = KM_ACROSS / w / 111.3;
    const east = north / Math.cos(at.lat * Math.PI / 180);
    for (let y = 0; y < tall; y += 1) for (let x = 0; x < w; x += 1) {
      image.data.set([...heatColor(glowAt(at.lat - (y + 0.5 - tall / 2) * north, at.lon + (x + 0.5 - w / 2) * east)), 255], (y * w + x) * 4);
    }
    ctx.putImageData(image, 0, 0);
  };
  void loadDarkness().then(() => new ResizeObserver(paint).observe(canvas)).catch(() => {});
  return h('span', { class: 'heat-stage', 'aria-hidden': 'true' }, canvas, h('i'));
}

/** The nine steps, with this place's lit. `you` marks a second one, to compare. */
export function bortleScale(score: number, you?: number | null) {
  return h('span', { class: 'bortle-scale', role: 'img', 'aria-label': `${score} on a scale from 1, the darkest, to 9` }, ...HEAT.map((color, i) =>
    h('span', { class: i + 1 === score ? 'is-here' : '' }, h('i', { style: { background: `rgb(${color.join(' ')})` } }), i + 1, you === i + 1 && you !== score ? h('small', {}, 'You') : null)));
}

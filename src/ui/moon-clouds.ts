/** Soft clouds over the Moon on Home, for nights when the forecast hides the sky. Drawn once, then only slid along, so old phones keep up. */
import { h } from '../lib/dom';

const WIDE = 512;
const TALL = 256;

/** Smooth noise that repeats sideways, so a bank can drift for ever without a seam. */
function noise(seed: number, across: number, down: number) {
  const grid = new Float32Array(across * (down + 1));
  let n = seed;
  for (let i = 0; i < grid.length; i += 1) { n = (n * 16807) % 2147483647; grid[i] = n / 2147483647; }
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const [gx, gy] = [x * across, y * down];
    const [x0, y0] = [Math.floor(gx), Math.min(down - 1, Math.floor(gy))];
    const [kx, ky] = [ease(gx - x0), ease(gy - y0)];
    const at = (i: number, j: number) => grid[(i % across) + j * across];
    const top = at(x0, y0) * (1 - kx) + at(x0 + 1, y0) * kx;
    return top * (1 - ky) + (at(x0, y0 + 1) * (1 - kx) + at(x0 + 1, y0 + 1) * kx) * ky;
  };
}

/** One bank: thick in the middle of its height and gone at the top and bottom. `cut` is how much of it is gaps. */
function drawBank(canvas: HTMLCanvasElement, seed: number, cut: number) {
  const ink = canvas.getContext('2d');
  if (!ink) return;
  const layers = [[5, 3, 0.44], [11, 6, 0.27], [23, 12, 0.15], [47, 25, 0.09], [95, 50, 0.05]].map(([across, down, much], i) => ({ at: noise(seed + i * 977, across, down), much }));
  const bend = [noise(seed + 31, 7, 4), noise(seed + 67, 7, 4)];
  const picture = ink.createImageData(WIDE, TALL);
  for (let row = 0; row < TALL; row += 1) {
    const edge = Math.sin(Math.PI * (row + 0.5) / TALL) ** 0.8;
    for (let column = 0; column < WIDE; column += 1) {
      // Each spot is looked up a little way off, which pulls the blobs into wisps.
      const [u, v] = [column / WIDE, row / TALL];
      const x = (u + (bend[0](u, v) - 0.5) * 0.16 + 1) % 1;
      const y = Math.min(0.9999, Math.max(0, v + (bend[1](u, v) - 0.5) * 0.26));
      const thick = layers.reduce((sum, { at, much }) => sum + at(x, y) * much, 0);
      const k = Math.min(1, Math.max(0, (thick * (0.6 + 0.4 * edge) - cut) / 0.44));
      const i = (row * WIDE + column) * 4;
      // Thin edges catch the moonlight, and the thick middle is darker.
      const light = 190 - 110 * k;
      picture.data[i] = light;
      picture.data[i + 1] = light + 2;
      picture.data[i + 2] = light + 9;
      picture.data[i + 3] = 255 * k * k * (3 - 2 * k) * edge * 0.84;
    }
  }
  ink.putImageData(picture, 0, 0);
}

export function moonClouds() {
  const el = h('div', { class: 'moon-clouds', 'aria-hidden': 'true' });
  let drawn = false;
  return {
    el,
    show(on: boolean) {
      if (on && !drawn) {
        drawn = true;
        // Each bank twice over, one after the other, so it can slide by its own width and start again.
        el.append(...[[11, 0.36], [5077, 0.38]].map(([seed, cut]) => {
          const first = h('canvas', { width: WIDE, height: TALL });
          drawBank(first, seed, cut);
          const second = h('canvas', { width: WIDE, height: TALL });
          second.getContext('2d')?.drawImage(first, 0, 0);
          return h('div', { class: 'cloud-bank' }, first, second);
        }));
        // It has to be there, unseen, before it can fade in.
        void el.offsetWidth;
      }
      el.classList.toggle('is-over', on);
    },
  };
}

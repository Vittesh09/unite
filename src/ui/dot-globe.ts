/** A slowly turning globe made only of dots, each as big as the ground there is bright. */
import { h } from '../lib/dom';

const COUNT = 1900;
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
type Bright = (lat: number, lon: number) => number;

/** Reads brightness from a map of the whole globe, or from a picture of one side, mirrored for the far side. */
async function brightness(src: string, wholeMap: boolean): Promise<Bright> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const [w, high] = wholeMap ? [256, 128] : [160, 160];
  const canvas = h('canvas', { width: w, height: high });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, w, high);
  const { data } = ctx.getImageData(0, 0, w, high);
  const at = (x: number, y: number) => data[(Math.min(high - 1, Math.max(0, Math.floor(y))) * w + Math.min(w - 1, Math.max(0, Math.floor(x)))) * 4] / 255;
  return wholeMap
    ? (lat, lon) => at((lon / TAU + 0.5) * w, (0.5 - lat / Math.PI) * high)
    : (lat, lon) => at((0.5 + Math.cos(lat) * Math.sin(lon) * 0.46) * w, (0.5 - Math.sin(lat) * 0.46) * high);
}

export interface DotGlobe {
  src: string;
  wholeMap: boolean;
  colour: string;
  /** Degrees. Marked in red, with a ring. */
  pin?: { lat: number; lon: number };
}

export function dotGlobe({ src, wholeMap, colour, pin }: DotGlobe) {
  const el = h('canvas', { class: 'dot-globe', 'aria-hidden': 'true' });
  const dots: { lat: number; lon: number; level: number }[] = [];
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let last = 0;

  void brightness(src, wholeMap).then((bright) => {
    let [low, high] = [1, 0];
    for (let i = 0; i < COUNT; i += 1) {
      const lat = Math.asin(1 - 2 * (i + 0.5) / COUNT);
      const lon = (i * 2.399963) % TAU - Math.PI;
      const level = bright(lat, lon);
      [low, high] = [Math.min(low, level), Math.max(high, level)];
      dots.push({ lat, lon, level });
    }
    dots.forEach((d) => { d.level = Math.max(0, Math.min(1, (d.level - low) / Math.max(0.01, high - low) * 1.35 - 0.12)); });
    paint(performance.now());
  }).catch(() => {});

  function paint(now: number) {
    const size = el.clientWidth;
    if (!size || !dots.length) return;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    if (el.width !== Math.round(size * dpr)) el.width = el.height = Math.round(size * dpr);
    const ctx = el.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const r = size * 0.46;
    // Swings gently, so a marked place is always in view.
    const turn = (pin?.lon ?? 0) * RAD + (still.matches ? 0.25 : Math.sin(now / 6000) * 0.55);
    const spot = (lat: number, lon: number) => ({
      x: size / 2 + r * Math.cos(lat) * Math.sin(lon - turn), y: size / 2 - r * Math.sin(lat), z: Math.cos(lat) * Math.cos(lon - turn),
    });
    ctx.fillStyle = colour;
    for (const d of dots) {
      const { x, y, z } = spot(d.lat, d.lon);
      if (z <= 0) continue;
      ctx.globalAlpha = (0.2 + 0.8 * d.level) * Math.min(1, z * 1.6 + 0.12);
      const dot = r * (0.006 + 0.023 * d.level);
      ctx.beginPath();
      ctx.arc(x, y, dot, 0, TAU);
      ctx.fill();
    }
    if (!pin) return;
    const p = spot(pin.lat * RAD, pin.lon * RAD);
    ctx.globalAlpha = 1;
    ctx.fillStyle = ctx.strokeStyle = '#ff5a4d';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, TAU); ctx.stroke();
  }

  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (now - last < 32) return;
    last = now;
    paint(now);
  };
  // Only turns while it can be seen.
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (!entry.isIntersecting) return;
    if (still.matches) paint(0); else frame = requestAnimationFrame(tick);
  }).observe(el);
  return el;
}

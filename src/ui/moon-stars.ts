/** Faint, far stars behind the Moon. They slide a little as the nights go by, and are otherwise still. */
import { h } from '../lib/dom';

export function moonStars() {
  const el = h('canvas', { class: 'moon-stars', 'aria-hidden': 'true' });
  const stars = Array.from({ length: 150 }, () => ({
    x: Math.random(), y: Math.random(), size: 0.35 + Math.random() ** 5 * 0.9, light: 0.15 + Math.random() * 0.45, depth: 0.4 + Math.random() * 0.6,
  }));
  let days = 0;

  function paint() {
    const size = el.clientWidth;
    if (!size) return;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    if (el.width !== Math.round(size * dpr)) el.width = el.height = Math.round(size * dpr);
    const ctx = el.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#ece6d8';
    for (const s of stars) {
      const x = (((s.x - days * 0.012 * s.depth) % 1) + 1) % 1 * size;
      const y = s.y * size;
      // The Moon covers the stars behind it.
      if (Math.hypot(x - size / 2, y - size / 2) < size * 0.275) continue;
      ctx.globalAlpha = s.light;
      ctx.beginPath();
      ctx.arc(x, y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  new ResizeObserver(paint).observe(el);
  return { el, show(day: number) { days = day; paint(); } };
}

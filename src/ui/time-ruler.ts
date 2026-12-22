import { sunAltitude, type LatLon } from '../astro/ephemeris';
import { h } from '../lib/dom';
import { formatDay, formatHour, formatTime } from '../lib/format';
import { atmosphereAt, cssColor } from '../render/atmosphere';

const HOUR_WIDTH = 54;
const HOUR_MS = 3_600_000;

/** A strip of hours, coloured by the sky at each one, that is dragged under a fixed marker. */
export function timeRuler(place: LatLon, onChange: (time: Date) => void) {
  const strip = h('canvas', { 'aria-hidden': 'true' });
  const el = h('div', { class: 'ruler', role: 'slider', tabindex: '0', 'aria-label': 'Time. Drag, or use the arrow keys.' }, strip);
  const colors = new Map<number, string>();
  let time = new Date();
  let queued = false;

  const colorAt = (quarter: number) => {
    let color = colors.get(quarter);
    if (!color) {
      const { zenith, horizon, sunside } = atmosphereAt(sunAltitude(new Date(quarter * HOUR_MS / 4), place));
      color = cssColor([0, 1, 2].map((i) => zenith[i] * 0.45 + horizon[i] * 0.45 + sunside[i] * 0.6) as [number, number, number]);
      colors.set(quarter, color);
    }
    return color;
  };

  function paint() {
    queued = false;
    const [width, height] = [el.clientWidth, el.clientHeight];
    if (!width) return;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    strip.width = width * dpr;
    strip.height = height * dpr;
    const ctx = strip.getContext('2d')!;
    ctx.scale(dpr, dpr);
    const xOf = (ms: number) => width / 2 + (ms - time.getTime()) / HOUR_MS * HOUR_WIDTH;
    const first = Math.floor((time.getTime() - width / 2 / HOUR_WIDTH * HOUR_MS) / HOUR_MS * 4) - 1;
    const last = first + Math.ceil(width / HOUR_WIDTH * 4) + 3;
    const sky = ctx.createLinearGradient(xOf(first * HOUR_MS / 4), 0, xOf(last * HOUR_MS / 4), 0);
    for (let q = first; q <= last; q += 1) sky.addColorStop((q - first) / (last - first), colorAt(q));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.font = '400 14px "Anek Latin Variable", system-ui, sans-serif';
    ctx.strokeStyle = 'rgb(0 0 0 / 0.45)';
    ctx.lineWidth = 3;
    // Step from a local whole hour, because some time zones sit on the half hour.
    const hour = new Date(time);
    hour.setMinutes(0, 0, 0);
    const reach = Math.ceil(width / 2 / HOUR_WIDTH) + 1;
    for (let i = -reach; i <= reach; i += 1) {
      const at = new Date(hour.getTime() + i * HOUR_MS);
      const x = xOf(at.getTime());
      ctx.fillStyle = 'rgb(255 255 255 / 0.55)';
      ctx.fillRect(x - 0.5, height - 12, 1, 12);
      for (let part = 1; part < 4; part += 1) ctx.fillRect(x + part * HOUR_WIDTH / 4 - 0.5, height - 6, 1, 6);
      if (at.getHours() % 2) continue;
      ctx.strokeText(formatHour(at), x, 20);
      ctx.fillStyle = '#fff';
      ctx.fillText(formatHour(at), x, 20);
    }
  }

  const redraw = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(paint);
  };
  const set = (next: Date) => {
    time = next;
    el.setAttribute('aria-valuenow', String(next.getHours() * 60 + next.getMinutes()));
    el.setAttribute('aria-valuemin', '0');
    el.setAttribute('aria-valuemax', '1439');
    el.setAttribute('aria-valuetext', `${formatDay(next)}, ${formatTime(next)}`);
    redraw();
  };
  let x = 0;
  el.addEventListener('pointerdown', (event) => { el.setPointerCapture(event.pointerId); x = event.clientX; });
  el.addEventListener('pointermove', (event) => {
    if (!el.hasPointerCapture(event.pointerId) || event.clientX === x) return;
    const next = new Date(time.getTime() - (event.clientX - x) / HOUR_WIDTH * HOUR_MS);
    x = event.clientX;
    set(next);
    onChange(next);
  });
  el.addEventListener('keydown', (event) => {
    const minutes = { ArrowLeft: -10, ArrowRight: 10, PageDown: -60, PageUp: 60 }[event.key];
    if (!minutes) return;
    event.preventDefault();
    const next = new Date(time.getTime() + minutes * 60_000);
    set(next);
    onChange(next);
  });
  new ResizeObserver(redraw).observe(el);
  return { el, set };
}

/** Metal dust hanging in the light behind the gold piece. It drifts up slowly, and is stirred when the piece turns. */
import { h } from '../lib/dom';

const COUNT = 280;
const TAU = Math.PI * 2;
const TINTS = [['255,226,166', '226,168,84'], ['244,248,255', '168,178,196']] as const;

/** One soft grain, drawn once and then only copied. */
function grain([light, glow]: readonly [string, string]) {
  const canvas = h('canvas', { width: 32, height: 32 });
  const c = canvas.getContext('2d')!;
  const soft = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  soft.addColorStop(0, `rgba(${light},1)`);
  soft.addColorStop(0.22, `rgba(${light},0.85)`);
  soft.addColorStop(0.45, `rgba(${glow},0.25)`);
  soft.addColorStop(1, `rgba(${glow},0)`);
  c.fillStyle = soft;
  c.fillRect(0, 0, 32, 32);
  return canvas;
}

export function dust() {
  const el = h('canvas', { class: 'dust', 'aria-hidden': 'true' });
  const c = el.getContext('2d')!;
  const grains = TINTS.map(grain);
  // Most of it is fine and far. A few grains are near, large and out of focus.
  const specks = Array.from({ length: COUNT }, () => {
    const near = Math.random() ** 3;
    return { x: Math.random(), y: Math.random() ** 1.35, near, size: near > 0.72 ? 6 + near * 6 : 1.9 + near * 5, rate: 0.5 + Math.random() * 1.6, phase: Math.random() * TAU, push: 0 };
  });
  let [width, height, last] = [0, 0, 0];

  /** `spin` is how fast the piece turns, in radians a second. `silver` is 0 to 1. */
  function draw(now: number, spin: number, silver: number) {
    if (!width) {
      const ratio = Math.min(devicePixelRatio, 2);
      [width, height] = [el.clientWidth, el.clientHeight];
      [el.width, el.height] = [width * ratio, height * ratio];
      c.scale(ratio, ratio);
      c.globalCompositeOperation = 'lighter';
    }
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    c.clearRect(0, 0, width, height);
    for (const s of specks) {
      s.push += (spin * (0.012 + s.near * 0.03) - s.push) * Math.min(1, dt * 2.5);
      s.x = (s.x + (s.push + Math.sin(now / 4000 + s.phase) * 0.004) * dt + 1) % 1;
      s.y -= (0.006 + s.near * 0.012) * dt;
      if (s.y < -0.02) s.y = 1;
      // Each grain flashes as it turns to the light. Lower down, where there are words, there is less of it.
      const flash = 0.4 + 0.6 * Math.max(0, Math.sin(now / 1000 * s.rate + s.phase)) ** 3;
      const alpha = flash * (s.size > 6 ? 0.16 : 1) * Math.max(0, 1 - s.y * 1.25);
      if (alpha < 0.01) continue;
      const size = s.size * 2.4;
      grains.forEach((image, i) => {
        const share = i ? silver : 1 - silver;
        if (share <= 0) return;
        c.globalAlpha = alpha * share;
        c.drawImage(image, s.x * width - size / 2, s.y * height - size / 2, size, size);
      });
    }
  }
  return { el, draw };
}

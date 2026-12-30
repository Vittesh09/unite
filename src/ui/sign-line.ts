/** The one white line of the welcome: the Unite sign, a ring, a phone, or loose among the stars. */
import { signCurve } from './opening-scene';

export type Points = [number, number][];
const N = 720;
const TAU = Math.PI * 2;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (x: number) => Math.min(1, Math.max(0, x));

const curve = signCurve(N);
const SIGN = Array.from({ length: N }, (_, i) => {
  const [a, b] = [i * 4, (N + i) * 4];
  return { x: (curve[a] + curve[b]) / 2, y: (curve[a + 1] + curve[b + 1]) / 2, z: curve[a + 2], half: Math.hypot(curve[a] - curve[b], curve[a + 1] - curve[b + 1]) / 2 };
});
/** Every shape is asked for by the same angle, so a point keeps its place while the shape changes. */
const ANGLES = SIGN.map((p) => Math.atan2(-p.z, p.x));
/** Seen from above the sign is this much narrower than a circle. */
const NARROW = 0.9495;
/** How large the sign is drawn on the welcome, and in the opening. */
export const SIGN_SIZE = 106;
export const openingSize = (width: number) => Math.min(width * 0.27, 150);

export const ring = (x: number, y: number, r: number): Points => ANGLES.map((a) => [x + Math.cos(a) * r, y + Math.sin(a) * r]);

/** The sign turning in space: `open` 0 is the sign, 1 is a ring. */
export const sign = (open: number, x: number, y: number, size: number): Points => {
  const [c, s] = [Math.cos(open * Math.PI / 2), Math.sin(open * Math.PI / 2)];
  return SIGN.map((p) => [x + p.x * size * mix(1, 1 / NARROW, open), y - (p.y * c + p.z * s) * size]);
};

/** The same turn as in the opening's own shader, so the clean line starts exactly where the sign of stars is. `up` is measured from the middle of the screen. */
export function openingSign(open: number, flat: number, yaw: number, size: number, width: number, height: number, across: number, up: number): Points {
  const [c, s, ct, st] = [Math.cos(yaw), Math.sin(yaw), Math.cos(-Math.PI / 2 * open), Math.sin(-Math.PI / 2 * open)];
  return SIGN.map((p) => {
    const y = p.y * (1 - flat);
    const x = c * p.x + s * p.z;
    const z = c * p.z - s * p.x;
    const near = 900 / (900 - (st * y + ct * z) * size);
    return [width / 2 + (across + x * size * mix(1, 1 / NARROW, open)) * near, height / 2 - ((ct * y - st * z) * size + up) * near];
  });
}

/** A phone's outline, turned by `lean`. */
export function phoneShape(x: number, y: number, wide: number, tall: number, round: number, lean: number): Points {
  const [X, Y] = [wide / 2 - round, tall / 2 - round];
  const bend = round * Math.PI / 2;
  const whole = 4 * (X + Y) + 4 * bend;
  const sides: [number, (u: number) => [number, number]][] = [
    [Y, (u) => [wide / 2, u]], [bend, (u) => [X + round * Math.cos(u / round), Y + round * Math.sin(u / round)]],
    [2 * X, (u) => [X - u, tall / 2]], [bend, (u) => [-X - round * Math.sin(u / round), Y + round * Math.cos(u / round)]],
    [2 * Y, (u) => [-wide / 2, Y - u]], [bend, (u) => [-X - round * Math.cos(u / round), -Y - round * Math.sin(u / round)]],
    [2 * X, (u) => [-X + u, -tall / 2]], [bend, (u) => [X + round * Math.sin(u / round), -Y - round * Math.cos(u / round)]],
    [Infinity, (u) => [wide / 2, -Y + u]]];
  const [c, s] = [Math.cos(lean), Math.sin(lean)];
  return ANGLES.map((a) => {
    let left = ((a + TAU) % TAU) / TAU * whole;
    let part = 0;
    while (left > sides[part][0]) { left -= sides[part][0]; part += 1; }
    const [px, py] = sides[part][1](left);
    return [x + px * c - py * s, y + px * s + py * c];
  });
}

export const blend = (a: Points, b: Points, k: number): Points => (k <= 0 ? a : k >= 1 ? b : a.map(([x, y], i) => [mix(x, b[i][0], k), mix(y, b[i][1], k)]));

export function trace(ink: CanvasRenderingContext2D, points: Points) {
  ink.beginPath();
  points.forEach(([x, y], i) => (i ? ink.lineTo(x, y) : ink.moveTo(x, y)));
  ink.closePath();
}

/** Wide, faint strokes under the line. A blurred shadow looks the same and is far slower. */
const GLOW = [[25, 0.022], [18, 0.032], [12, 0.05], [7.5, 0.085], [4.4, 0.18]];

/** `ribbon` 1 gives the sign its full, uneven width at `size`, and 0 is a thin line. */
export function drawLine(ink: CanvasRenderingContext2D, points: Points, alpha: number, ribbon = 0, size = SIGN_SIZE) {
  if (alpha <= 0) return;
  ink.save();
  ink.lineJoin = 'round';
  ink.strokeStyle = '#f4efe3';
  trace(ink, points);
  if (ribbon < 1) for (const [width, light] of GLOW) { ink.lineWidth = width; ink.globalAlpha = alpha * light * (1 - ribbon); ink.stroke(); }
  ink.globalAlpha = alpha;
  if (ribbon <= 0) { ink.lineWidth = 2.2; ink.stroke(); } else {
    // One filled shape, so nothing shows where pieces meet.
    ink.fillStyle = '#f6f1e6';
    ink.beginPath();
    points.forEach(([x, y], i) => { const w = mix(1.1, SIGN[i].half * size, ribbon); ink.moveTo(x + w, y); ink.arc(x, y, w, 0, TAU); });
    ink.fill();
  }
  ink.restore();
}

/** Where each grain of the line goes when it comes apart, and comes back from. The same every time. */
const GRAINS = Array.from({ length: N }, (_, i) => {
  const any = (n: number) => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
  const [angle, far] = [any(1) * TAU, 24 + 150 * any(2) ** 1.6];
  return { x: Math.cos(angle) * far + 26, y: Math.sin(angle) * far, late: any(3) * 0.35, size: 0.45 + 0.9 * any(4) ** 3, light: 0.35 + 0.65 * any(5) };
});
/** `loose` 0 is the whole line, 1 is all of it gone among the stars. */
export function drawGrains(ink: CanvasRenderingContext2D, points: Points, loose: number, alpha: number) {
  if (alpha <= 0 || loose >= 1) return;
  ink.save();
  ink.fillStyle = '#f7f1e2';
  GRAINS.forEach((g, i) => {
    const k = clamp((loose - g.late) / 0.65);
    const light = alpha * g.light * (1 - k) ** 1.4;
    if (light < 0.01) return;
    const gone = 1 - (1 - k) ** 2;
    ink.globalAlpha = light;
    ink.beginPath();
    ink.arc(points[i][0] + g.x * gone, points[i][1] + g.y * gone, g.size * (1.5 - 0.5 * k), 0, TAU);
    ink.fill();
  });
  ink.restore();
}

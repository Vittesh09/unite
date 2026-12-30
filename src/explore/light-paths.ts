/**
 * How light bends round a black hole that doesn't spin (the Schwarzschild solution), worked out once and then only looked up.
 * Lengths are in half horizon widths: the edge is at 2, light can circle at 3, and gas can circle steadily from 6 outwards.
 */
/** Directions on each side of the edge of the dark disc, and steps along each path. */
export const ROWS = 160;
export const STEPS = 128;
export const REACH = 3.25 * Math.PI;
export const NEAREST = 1e-5;

export interface Paths {
  /** Angle from straight in to the edge of the dark disc. */
  edge: number;
  /** How far rows reach on each side of it, as `log(1 + angle / NEAREST)`. */
  span: [number, number];
  /** One over the distance from the middle, along each path. */
  along: Float32Array;
  /** How far round the hole each path has gone once it is out among the stars. Huge for those that fall in. */
  out: Float32Array;
}

/** The direction of a row: first those that fall in, then those that get away. Both start at the edge. */
export function directionOf(row: number, { edge, span }: Pick<Paths, 'edge' | 'span'>): number {
  const away = row >= ROWS;
  const x = NEAREST * Math.expm1((row % ROWS) / (ROWS - 1) * span[away ? 1 : 0]);
  return away ? edge + x : edge - x;
}

export function lightPaths(eye: number): Paths {
  const slow = Math.sqrt(1 - 2 / eye);
  const sine = Math.min(1, 3 * Math.sqrt(3) * slow / eye);
  const edge = eye > 3 ? Math.asin(sine) : Math.PI - Math.asin(sine);
  const paths: Paths = { edge, span: [0, 0], along: new Float32Array(2 * ROWS * STEPS), out: new Float32Array(2 * ROWS) };
  paths.span = [Math.log1p((edge - 1e-4) / NEAREST), Math.log1p((Math.PI - 1e-4 - edge) / NEAREST)];
  const { along, out } = paths;
  const step = REACH / (STEPS - 1);
  for (let row = 0; row < 2 * ROWS; row += 1) {
    const away = row >= ROWS;
    let u = 1 / eye;
    let w = u * slow / Math.tan(directionOf(row, paths));
    let done = false;
    out[row] = 1e3;
    for (let i = 0, at = row * STEPS; i < STEPS; i += 1, at += 1) {
      along[at] = u;
      if (done) { u = Math.max(-1, Math.min(1, u + w * step)); continue; }
      // Almost straight out: gone within the step.
      if (away && w < 0 && u < -w * step * 0.3) { out[row] = i * step - u / w; done = true; w = Math.max(w, -8); u += w * step; continue; }
      // u'' = 3u² − u, by the classic fourth-order steps.
      const bend = (v: number) => 3 * v * v - v;
      const [w1, b1] = [w, bend(u)];
      const [w2, b2] = [w + step / 2 * b1, bend(u + step / 2 * w1)];
      const [w3, b3] = [w + step / 2 * b2, bend(u + step / 2 * w2)];
      const [w4, b4] = [w + step * b3, bend(u + step * w3)];
      const next = u + step / 6 * (w1 + 2 * w2 + 2 * w3 + w4);
      w += step / 6 * (b1 + 2 * b2 + 2 * b3 + b4);
      if (away && next <= 0) { out[row] = (i + u / (u - next)) * step; done = true; } else if (!(next < 0.9)) { done = true; w = 1; u = 1; continue; }
      u = next;
    }
  }
  return paths;
}

/** Particle shapes. Each fills the same number of points, so any one can turn into any other. */
export const DUST = 11_000;

/** Position, then red, green, blue and size as 0 to 1. A size over 0.35 is a soft patch of gas. */
export interface Cloud { at: Float32Array; look: Float32Array }
export type Color = readonly [number, number, number];
export type Spot = [x: number, y: number, z: number, color: Color, size: number];

export const TAU = Math.PI * 2;
/** Repeatable, so a shape looks the same every time. */
function randomFrom(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}
export type Random = ReturnType<typeof randomFrom>;
export const bell = (r: Random) => (r() + r() + r() + r() - 2) / 1.15;
export const mix = (a: Color, b: Color, t: number): Color => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const dim = (c: Color, k: number): Color => [c[0] * k, c[1] * k, c[2] * k];
export function onSphere(r: Random): [number, number, number] {
  const z = r() * 2 - 1;
  const a = r() * TAU;
  const s = Math.sqrt(1 - z * z);
  return [s * Math.cos(a), z, s * Math.sin(a)];
}

export const BLUE: Color = [0.62, 0.76, 1];
export const WHITE: Color = [1, 0.97, 0.92];
export const GOLD: Color = [1, 0.8, 0.52];
export const ROSE: Color = [1, 0.42, 0.55];
export const TEAL: Color = [0.35, 0.85, 0.82];

export function build(seed: number, spot: (i: number, r: Random) => Spot): Cloud {
  const r = randomFrom(seed);
  const at = new Float32Array(DUST * 3);
  const look = new Float32Array(DUST * 4);
  for (let i = 0; i < DUST; i += 1) {
    const [x, y, z, color, size] = spot(i, r);
    at.set([x, y, z], i * 3);
    look.set([...color, size], i * 4);
  }
  return { at, look };
}

/** Faint stars scattered all round, shared by every shape. */
export const backdrop = (r: Random): Spot => {
  const [x, y, z] = onSphere(r);
  const far = 3.4 + r() * 3;
  return [x * far, y * far, z * far, dim(mix(BLUE, WHITE, r()), 0.25 + r() * 0.5), 0.1 + r() * 0.1];
};

/** A shell that becomes the globe, with nothing round it but far stars. */
export const planet = (color: Color, radius: number) => build(11, (i, r) => {
  if (i % 9 === 0) return backdrop(r);
  const [x, y, z] = onSphere(r);
  return [x * radius * 0.995, y * radius * 0.995, z * radius * 0.995, dim(color, 0.3 + r() * 0.7), 0.1 + r() * 0.08];
});

/** `core` is how wide its crowded middle is. */
export const globular = (core = 0.13, seed = 23) => build(seed, (i, r) => {
  if (i % 14 === 0) return backdrop(r);
  if (i % 60 === 1) { const [x, y, z] = onSphere(r); return [x * 0.25, y * 0.25, z * 0.25, GOLD, 0.6 + r() * 0.4]; }
  const [x, y, z] = onSphere(r);
  const u = r();
  // Packed towards the middle, thinning out for a long way.
  const d = core * Math.sqrt(u ** (-0.92) - 1) * (0.8 + r() * 0.4);
  if (d > 1.6) return backdrop(r);
  const color = r() < 0.12 ? [1, 0.62, 0.38] as const : r() < 0.2 ? BLUE : mix(WHITE, GOLD, r());
  return [x * d, y * d, z * d, dim(color, 0.45 + r() * 0.55), 0.09 + r() ** 6 * 0.2];
});

/** The Pleiades: a few brilliant blue stars, in their real pattern, lighting the dust around them. */
const SEVEN: [number, number, number][] = [[0, 0, 1], [0.44, -0.06, 0.75], [-0.36, 0.33, 0.8], [-0.31, -0.13, 0.7], [-0.57, 0.02, 0.78], [-0.52, 0.27, 0.62], [0.46, 0.07, 0.5], [-0.42, 0.42, 0.4]];
export const pleiades = () => build(31, (i, r) => {
  if (i < 160) {
    const [x, y, size] = SEVEN[i % 8];
    const deep = ((i % 8) * 0.37 % 1 - 0.5) * 0.7;
    const ring = Math.floor(i / 8);
    if (ring < 6) return [x * 1.5, y * 1.5, deep, dim(mix(BLUE, WHITE, 0.4), 1), 0.2 + size * 0.14];
    return [x * 1.5 + bell(r) * 0.03, y * 1.5 + bell(r) * 0.03, deep, BLUE, 0.45 + size * 0.5];
  }
  if (i % 3 === 0) return backdrop(r);
  if (i % 7 === 1) {
    const [x, y] = SEVEN[Math.floor(r() * 8)];
    const s = bell(r) * 0.42;
    return [x * 1.5 + s, y * 1.5 + s * 0.5 + bell(r) * 0.2, bell(r) * 0.4, dim([0.35, 0.52, 1], 0.9), 0.4 + r() * 0.5];
  }
  const [x, y, z] = onSphere(r);
  const d = 0.2 + r() ** 0.6 * 1.3;
  return [x * d, y * d * 0.8, z * d, dim(mix(BLUE, WHITE, r()), 0.35 + r() * 0.6), 0.08 + r() ** 8 * 0.2];
});

/** Gas pushed out into a ring seen nearly end on, blue-green inside and red at the rim. */
export const ringNebula = () => build(41, (i, r) => {
  if (i % 8 === 0) return backdrop(r);
  if (i < 12) return [0, 0, 0, [0.8, 0.9, 1], 0.2];
  const a = r() * TAU;
  const out = 0.78 + bell(r) * 0.13 + 0.04 * Math.sin(a * 5) + (r() < 0.12 ? r() * 0.4 : 0);
  const color = out < 0.7 ? TEAL : out < 0.84 ? mix(TEAL, GOLD, (out - 0.7) / 0.14) : mix(GOLD, ROSE, Math.min(1, (out - 0.84) / 0.15));
  const thick = bell(r) * 0.3 * (1.2 - Math.abs(out - 0.75));
  if (i % 6 === 1) return [out * Math.cos(a), out * 0.8 * Math.sin(a), thick, dim(color, 0.8), 0.4 + r() * 0.35];
  if (i % 17 === 2) { const k = Math.sqrt(r()) * 0.6; return [k * Math.cos(a), k * 0.8 * Math.sin(a), thick, dim([0.2, 0.5, 0.75], 0.8), 0.6]; }
  return [out * Math.cos(a), out * 0.8 * Math.sin(a), thick, dim(color, 0.35 + r() * 0.65), 0.07 + r() * 0.1];
});

export const galaxy = (arms: number, twist: number, tint: Color = BLUE) => build(53 + arms, (i, r) => {
  if (i % 12 === 0) return backdrop(r);
  if (i % 4 === 0) {
    const [x, y, z] = onSphere(r);
    const d = 0.3 * r() ** 1.8;
    return i % 24 === 4 ? [x * d, y * d * 0.6, z * d, GOLD, 0.5 + r() * 0.5] : [x * d, y * d * 0.6, z * d, dim(mix(GOLD, WHITE, r()), 0.4 + r() * 0.6), 0.09 + r() * 0.08];
  }
  const d = 0.16 + 1.42 * r() ** 0.8;
  const arm = Math.floor(r() * arms) / arms * TAU;
  // A third of the stars lie between the arms.
  const spread = r() < 0.34 ? (r() - 0.5) * TAU / arms : bell(r) * (0.2 + 0.09 / d);
  const a = arm + Math.log(d * 6) * twist + spread;
  const young = Math.abs(spread) < 0.14 && r() < 0.35;
  const color = young ? (r() < 0.25 ? ROSE : tint) : mix(tint, WHITE, 0.35 + r() * 0.5);
  if (i % 13 === 1) return [d * Math.cos(a), bell(r) * 0.03, d * Math.sin(a), dim(tint, 0.65), 0.4 + r() * 0.4];
  return [d * Math.cos(a), bell(r) * 0.035, d * Math.sin(a), dim(color, (0.35 + r() * 0.6) * (1.15 - d * 0.4)), 0.07 + (young ? 0.09 : 0.04) * r() * 1.6];
});

/** A glowing hollow lit from within, with a wall of gas curling over it. */
export const orionNebula = () => build(67, (i, r) => {
  if (i % 9 === 0) return backdrop(r);
  if (i < 24) { const p = [[0, 0], [0.05, 0.03], [-0.02, 0.06], [0.045, -0.035]][i % 4]; return [p[0], p[1] + 0.05, 0.12, WHITE, 0.22]; }
  const a = r() * TAU;
  const fold = 0.22 * Math.sin(a * 2 + 0.8) + 0.12 * Math.sin(a * 5) + 0.07 * Math.sin(a * 11);
  const wing = Math.max(0, Math.sin(a * 0.5 + 2.4)) * 0.55;
  const d = (r() ** 0.62) * (0.62 + fold + wing);
  const bowl = -0.45 * (1 - d) + bell(r) * 0.1 + 0.18 * Math.sin(d * 9 + a * 2);
  const color = d < 0.28 ? mix(WHITE, [0.65, 0.85, 1], d * 3) : d < 0.6 ? mix([0.72, 0.6, 0.95], ROSE, (d - 0.28) * 3) : mix(ROSE, [0.42, 0.2, 0.62], Math.min(1, (d - 0.6) * 2));
  const [x, y] = [d * Math.cos(a) * 1.25, d * Math.sin(a) * 1.05];
  if (i % 5 === 1) return [x, y, bowl, dim(color, 1 - d * 0.45), 0.4 + r() * 0.5];
  return [x, y, bowl, dim(color, 0.3 + r() * 0.55), 0.06 + r() * 0.09];
});

/** A star's wreck: ragged red threads around a blue glow. */
export const crab = () => build(79, (i, r) => {
  if (i % 9 === 0) return backdrop(r);
  if (i < 10) return [0, 0, 0, [0.8, 0.9, 1], 0.2];
  if (i % 4 === 0) {
    const [x, y, z] = onSphere(r);
    const d = r() ** 0.6 * 0.7;
    return [x * d * 1.25, y * d * 0.8, z * d * 0.8, dim([0.4, 0.6, 1], 0.8), i % 12 === 0 ? 0.5 + r() * 0.4 : 0.09];
  }
  const thread = Math.floor(r() * 46);
  const [u, v, w] = [thread * 2.399, Math.acos(1 - 2 * ((thread + 0.5) / 46)), r()];
  const a = u + (w - 0.5) * 1.5 + 0.2 * Math.sin(w * 17 + thread);
  const b = v + 0.3 * Math.sin(w * 8 + thread * 3);
  const d = 0.92 + 0.1 * Math.sin(w * 11 + thread) + bell(r) * 0.025;
  return [d * Math.sin(b) * Math.cos(a) * 1.25, d * Math.cos(b) * 0.82, d * Math.sin(b) * Math.sin(a) * 0.82, dim(mix(ROSE, GOLD, (thread % 5) / 5), 0.4 + r() * 0.6), 0.07 + r() * 0.08];
});

/** Drifting dust for the constellations, whose stars are drawn on top. */
export const drift = () => build(97, (i, r) => {
  if (i % 3) return backdrop(r);
  const [x, y, z] = onSphere(r);
  const d = 0.4 + r() * 2.4;
  return [x * d, y * d, z * d, dim(BLUE, 0.15 + r() * 0.35), i % 30 === 0 ? 0.6 + r() * 0.4 : 0.04 + r() * 0.06];
});

/** Gas gathering round a black hole, before it is drawn itself. */
export const disk = () => build(101, (i, r) => {
  if (i % 7 === 0) return backdrop(r);
  const d = 0.36 + 0.75 * r() ** 1.4;
  const a = r() * TAU;
  return [d * Math.cos(a), bell(r) * 0.012, d * Math.sin(a), dim(mix([1, 0.86, 0.62], [0.85, 0.4, 0.14], Math.min(1, (d - 0.36) * 1.5)), 0.4 + r() * 0.6), 0.06 + r() * 0.08];
});

/** Two hollow clouds, one each way, before Eta Carinae itself is drawn. */
export const lobes = () => build(103, (i, r) => {
  if (i % 7 === 0) return backdrop(r);
  const [x, y, z] = onSphere(r);
  const d = 0.44 + bell(r) * 0.05;
  const [a, b] = [x * d, y * d + (i % 2 ? 0.53 : -0.53)];
  return [a * 0.53 + b * 0.85, b * 0.53 - a * 0.85, z * d, dim(mix(ROSE, GOLD, r()), 0.3 + r() * 0.5), 0.06 + r() * 0.08];
});

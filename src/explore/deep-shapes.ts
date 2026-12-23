/** Particle shapes for the longer list. Each follows what kind of thing it is, how it leans and, where it has one, its own known outline. */
import { backdrop, bell, BLUE, build, dim, globular, GOLD, mix, onSphere, ROSE, TAU, TEAL, WHITE, type Cloud, type Color, type Random, type Spot } from './shapes';

const EMBER: Color = [1, 0.56, 0.32];
const RUST: Color = [0.75, 0.2, 0.24];
const SKY: Color = [0.36, 0.55, 1];

/* Star clusters */

/** Points to one bright star. Light adds up where they crowd together, so it takes many to shine. */
const PER_STAR = 14;
/** A star at a spot: a hard bright middle with a soft glow round it. */
function shine(i: number, r: Random, x: number, y: number, z: number, color: Color, size: number): Spot {
  const n = i % PER_STAR;
  if (n < 2) return [x, y, z, dim(color, 0.5 + size * 0.5), 0.4 + size * 0.4];
  const d = n < 9 ? 0.006 : 0.02 + size * 0.02;
  return [x + bell(r) * d, y + bell(r) * d, z + bell(r) * d, n < 9 ? mix(color, WHITE, 0.5) : color, 0.09 + size * 0.1];
}

function cluster(rich: string, old: boolean, seed: number): Cloud {
  const bright = { p: 26, m: 60, r: 150 }[rich] ?? 60;
  const faint = { p: 260, m: 700, r: 2600 }[rich] ?? 700;
  const spread = rich === 'r' ? 0.42 : 0.55;
  return build(seed, (i, r) => {
    if (i >= bright * PER_STAR + faint) return backdrop(r);
    if (i < bright * PER_STAR) {
      const star = Math.floor(i / PER_STAR);
      const own = (n: number) => { const v = Math.sin((star + 1) * (n + 1) * 12.9898 + seed) * 43758.5453; return v - Math.floor(v); };
      const [u, v, w] = [own(1) + own(2) + own(3) - 1.5, own(4) + own(5) + own(6) - 1.5, own(7) + own(8) + own(9) - 1.5];
      const color = old ? own(11) < 0.3 ? EMBER : mix(GOLD, WHITE, own(12)) : own(11) < 0.04 ? EMBER : mix(BLUE, WHITE, own(12) * 0.7);
      return shine(i, r, u * spread * 1.5, v * spread * 1.5, w * spread * 1.5, color, own(10) ** 3);
    }
    const [x, y, z] = [bell(r), bell(r), bell(r)];
    return [x * spread * 1.25, y * spread * 1.25, z * spread * 1.25, dim(old ? mix(GOLD, WHITE, r()) : mix(BLUE, WHITE, r()), 0.4 + r() * 0.6), 0.08 + r() * 0.08];
  });
}

/** A few stars with nothing else to them, where they really stand. */
const picked = (stars: [number, number, number, Color][], seed: number) => build(seed, (i, r) => {
  const n = Math.floor(i / PER_STAR / 3);
  const star = stars[n];
  if (!star) return backdrop(r);
  // Nobody has to be next to anybody: they only line up from here.
  return shine(i, r, star[0], star[1], ((n * 0.37) % 1 - 0.5) * 1.3, star[3], star[2]);
});

const HANGER: [number, number][] = [[-1.05, -0.12], [-0.62, -0.1], [-0.22, -0.13], [0.2, -0.12], [0.62, -0.13], [1.05, -0.1], [0.02, 0.12], [0.2, 0.36], [0.02, 0.56], [-0.2, 0.42]];
const TREE: [number, number][] = [[0, -0.98], [-0.2, -0.45], [0.2, -0.5], [-0.42, 0.02], [0.36, 0], [0, -0.1], [-0.66, 0.5], [-0.3, 0.52], [0.06, 0.5], [0.4, 0.5], [0.68, 0.46], [0.02, 0.95]];

/* Galaxies. The disc lies flat, and `leaning` tips the view to how it is seen from Earth. */

/** How far above the disc we are looking from, given how squashed it looks. */
export const leaning = (ratio: number) => Math.asin(Math.sqrt(Math.max(0, Math.min(1, (ratio * ratio - 0.04) / 0.96)))) * 360 / TAU;

function spiral(stage: string, bar: boolean, arms: number, seed: number): Cloud {
  const at = 'abcd'.indexOf(stage);
  // From tight arms round a big old middle, to loose arms with hardly any.
  const [bulge, twist, young] = [[0.44, 5.6, 0.16], [0.32, 4.4, 0.3], [0.2, 3.1, 0.42], [0.11, 2.2, 0.5]][at];
  const inner = bar ? 0.5 : 0.14;
  return build(seed, (i, r) => {
    if (i % 12 === 0) return backdrop(r);
    if (i % 9 < [4, 3, 2, 1][at]) {
      const [x, y, z] = onSphere(r);
      const d = bulge * r() ** 1.8;
      return i % 27 < 2 ? [x * d, y * d * 0.6, z * d, GOLD, 0.4 + r() * 0.5] : [x * d, y * d * 0.6, z * d, dim(mix(GOLD, WHITE, r()), 0.35 + r() * 0.55), 0.08 + r() * 0.07];
    }
    if (bar && i % 5 === 0) {
      const x = (r() * 2 - 1) * inner;
      return [x, bell(r) * 0.05, bell(r) * 0.08, dim(mix(GOLD, WHITE, r() * 0.6), 0.4 + r() * 0.5), i % 40 === 0 ? 0.45 : 0.08 + r() * 0.06];
    }
    const d = inner + (1.5 - inner) * r() ** 0.85;
    const between = r() < (arms > 3 ? 0.42 : 0.28);
    const spread = between ? (r() - 0.5) * TAU / arms : bell(r) * (0.16 + 0.07 / d) * (2 / arms) ** 0.4;
    // Many-armed galaxies have short pieces, not arms that run all the way round.
    const piece = arms > 3 ? Math.floor(d * 5) * 1.7 : 0;
    const a = Math.floor(r() * arms) / arms * TAU + Math.log(d / inner) * twist + spread + piece;
    const fresh = !between && r() < young;
    const color = fresh ? r() < 0.3 ? ROSE : BLUE : mix(at < 1 ? GOLD : BLUE, WHITE, 0.4 + r() * 0.5);
    const [x, z] = [d * Math.cos(a), d * Math.sin(a)];
    if (i % 13 === 1) return [x, bell(r) * 0.03, z, dim(mix(BLUE, WHITE, 0.3), 0.6), 0.4 + r() * 0.35];
    return [x, bell(r) * 0.035, z, dim(color, (0.35 + r() * 0.6) * (1.2 - d * 0.45)), 0.07 + (fresh ? 0.1 : 0.05) * r() * 1.5];
  });
}

/** A smooth ball or egg of old stars. */
const elliptical = (ratio: number, seed: number, extra?: (i: number, r: Random) => Spot | null) => build(seed, (i, r) => {
  const own = extra?.(i, r);
  if (own) return own;
  if (i % 14 === 0) return backdrop(r);
  const [x, y, z] = onSphere(r);
  const d = Math.min(1.5, 0.2 * (r() ** -0.75 - 1) + 0.02) * (0.85 + r() * 0.3);
  if (i % 40 === 1) return [x * d * 0.4, y * d * 0.4 * ratio, z * d * 0.4, GOLD, 0.6 + r() * 0.4];
  return [x * d, y * d * ratio, z * d, dim(mix(GOLD, WHITE, r() * 0.7), (0.3 + r() * 0.5) * (1.1 - d * 0.45)), 0.07 + r() * 0.07];
});

/** A disc with no arms. */
const lens = (seed: number) => build(seed, (i, r) => {
  if (i % 14 === 0) return backdrop(r);
  if (i % 3 === 0) { const [x, y, z] = onSphere(r); const d = 0.42 * r() ** 1.6; return [x * d, y * d * 0.7, z * d, i % 30 ? dim(mix(GOLD, WHITE, r()), 0.4 + r() * 0.5) : GOLD, i % 30 ? 0.08 + r() * 0.07 : 0.55]; }
  const [d, a] = [1.45 * r() ** 0.9, r() * TAU];
  return [d * Math.cos(a), bell(r) * 0.05 * (1.2 - d * 0.5), d * Math.sin(a), dim(mix(GOLD, WHITE, r() * 0.6), (0.3 + r() * 0.4) * (1.25 - d * 0.6)), 0.07 + r() * 0.06];
});

/** Patchy, with newborn stars in clumps. */
function irregular(bar: boolean, ratio: number, seed: number): Cloud {
  const place = (n: number) => { const v = Math.sin(n * 78.233 + seed) * 43758.5453; return (v - Math.floor(v)) * 2 - 1; };
  return build(seed, (i, r) => {
    if (i % 11 === 0) return backdrop(r);
    if (i % 5 === 0) {
      const n = Math.floor(r() * 14);
      const s = 0.04 + Math.abs(place(n + 40)) * 0.1;
      const spot: [number, number, number] = [place(n) * 1.05 + bell(r) * s, (place(n + 20) * 0.7 + bell(r) * s) * ratio, place(n + 60) * 0.4 + bell(r) * s];
      return i % 35 === 0 ? [...spot, dim(ROSE, 0.8), 0.42 + r() * 0.2] : [...spot, n % 3 ? BLUE : ROSE, 0.09 + r() * 0.1];
    }
    if (bar && i % 3 === 0) { const x = (r() * 2 - 1) * 0.75; return [x, (bell(r) * 0.13 + x * 0.12) * Math.min(1, ratio * 1.6), bell(r) * 0.15, dim(mix(GOLD, WHITE, r()), 0.4 + r() * 0.5), i % 60 === 0 ? 0.5 : 0.08 + r() * 0.06]; }
    return [bell(r) * 0.85 + 0.1, bell(r) * 0.62 * ratio, bell(r) * 0.4, dim(mix(BLUE, WHITE, r()), 0.25 + r() * 0.45), i % 23 === 1 ? 0.45 : 0.07 + r() * 0.06];
  });
}

/* Gas. `density` says how much there is at a spot, from 0 to 1, and the rest is left dark. */

interface Gas { density: (x: number, y: number) => number; color: (x: number, y: number, r: Random) => Color; stars?: [number, number, number, Color?][]; depth?: number; wide?: number; haze?: number }
const gas = (seed: number, { density, color, stars = [], depth = 0.22, wide = 1.45, haze = 5 }: Gas) => build(seed, (i, r) => {
  if (i % 9 === 0) return backdrop(r);
  if (i < stars.length * 9) { const [x, y, size, tint = WHITE] = stars[Math.floor(i / 9)]; return i % 3 === 1 ? [x, y, 0.05, tint, 0.14 + size * 0.16] : [x, y, 0.05, dim(tint, 0.5), 0.36 + size * 0.25]; }
  for (let tries = 0; tries < 60; tries += 1) {
    const [x, y] = [(r() * 2 - 1) * wide, (r() * 2 - 1) * 1.25];
    const thick = density(x, y);
    if (r() >= thick) continue;
    const z = bell(r) * depth - 0.12 * (1 - thick) + 0.06 * Math.sin(x * 9 + y * 5);
    // Soft patches keep to the thick parts, so dark lanes stay dark.
    if (i % haze === 1 && thick > 0.5) return [x, y, z, dim(color(x, y, r), 0.8), 0.36 + r() * 0.3];
    return [x, y, z, dim(color(x, y, r), 0.3 + r() * 0.6), 0.06 + r() * 0.09];
  }
  return backdrop(r);
});

const smooth = (from: number, to: number, v: number) => { const t = Math.max(0, Math.min(1, (v - from) / (to - from))); return t * t * (3 - 2 * t); };
/** Uneven edges and folds, so no cloud is a plain circle. */
const ripple = (x: number, y: number, k = 1) => 0.5 + 0.5 * Math.sin(x * 7 * k + 2.2 * Math.sin(y * 5 * k)) * Math.sin(y * 8 * k + 1.7 * Math.sin(x * 4 * k + 1));
/** One where close to a line through these points, fading over `soft`. */
function along(points: [number, number][], soft: number) {
  return (x: number, y: number) => {
    let best = 9;
    for (let i = 0; i + 1 < points.length; i += 1) {
      const [[ax, ay], [bx, by]] = [points[i], points[i + 1]];
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t));
    }
    return Math.exp(-((best / soft) ** 2));
  };
}
function within(outline: [number, number][]) {
  return (x: number, y: number) => {
    let inside = false;
    outline.forEach(([ax, ay], i) => {
      const [bx, by] = outline[(i + 1) % outline.length];
      if (ay > y !== by > y && x < ax + (y - ay) * (bx - ax) / (by - ay)) inside = !inside;
    });
    return inside;
  };
}

const AMERICA = within([[-1, 0.72], [-0.45, 0.88], [0.2, 0.8], [0.62, 0.98], [1, 0.62], [0.72, 0.3], [0.52, 0.02], [0.44, -0.26], [0.52, -0.56], [0.38, -0.58], [0.24, -0.27], [-0.02, -0.28], [-0.14, -0.52], [0, -0.74], [0.24, -0.76], [0.26, -1.05], [-0.06, -0.98], [-0.34, -0.66], [-0.52, -0.28], [-0.74, 0.14], [-0.86, 0.46]]);
const swan = along([[-0.95, -0.42], [-0.1, -0.12], [0.62, 0.12], [0.86, 0.38], [0.7, 0.66], [0.42, 0.62]], 0.2);
const split = along([[-0.5, 0.62], [-0.12, 0.2], [0.08, -0.16], [0.02, -0.75]], 0.1);
const three = [along([[0, 0], [-0.55, 0.75]], 0.085), along([[0, 0], [0.8, 0.12]], 0.085), along([[0, 0], [-0.25, -0.85]], 0.085)];
const vee = [along([[0.08, -0.3], [-0.55, 0.85]], 0.11), along([[0.08, -0.3], [0.95, 0.42]], 0.11)];
const pillars = [along([[-0.3, -0.8], [-0.22, 0.1]], 0.085), along([[-0.02, -0.8], [0, -0.05]], 0.07), along([[0.2, -0.8], [0.18, -0.24]], 0.055)];

const OWN: Record<string, (seed: number, ratio: number) => Cloud> = {
  lagoon: (seed) => gas(seed, { density: (x, y) => Math.max(0, smooth(1.1, 0.35, Math.hypot(x / 1.25, y / 0.8)) * (0.45 + 0.55 * ripple(x, y)) - split(x, y)), color: (x, y, r) => mix(Math.hypot(x + 0.35, y) < 0.22 ? WHITE : ROSE, RUST, r() * 0.7),
    stars: [[-0.38, 0.02, 0.9], [0.4, 0.05, 0.5, BLUE], [0.5, -0.08, 0.4, BLUE], [0.44, -0.2, 0.45, BLUE], [0.58, 0.1, 0.3, BLUE], [0.36, -0.12, 0.3, BLUE]] }),
  eagle: (seed) => gas(seed, { density: (x, y) => Math.max(0, smooth(1.1, 0.3, Math.hypot(x / 1.05, (y - 0.05) / 0.95)) * (0.5 + 0.5 * ripple(x, y, 0.8)) - Math.max(...pillars.map((p) => p(x, y)))), color: (_, y, r) => mix(y > 0.15 ? ROSE : EMBER, RUST, r() * 0.8),
    stars: [[0.2, 0.5, 0.6, BLUE], [0.34, 0.42, 0.5, BLUE], [0.1, 0.38, 0.4, BLUE], [0.28, 0.62, 0.4, BLUE], [0.42, 0.56, 0.3, BLUE], [0.02, 0.56, 0.3, BLUE]] }),
  swan: (seed) => gas(seed, { density: (x, y) => swan(x, y) * (0.6 + 0.4 * ripple(x, y)) + 0.1 * smooth(1.2, 0.5, Math.hypot(x, y)), color: (x, y, r) => (swan(x, y) > 0.55 ? mix(WHITE, ROSE, r() * 0.9 + 0.1) : mix(ROSE, RUST, r())) }),
  trifid: (seed) => gas(seed, { density: (x, y) => Math.max(Math.max(0, smooth(0.8, 0.45, Math.hypot(x, y + 0.2)) * (0.7 + 0.3 * ripple(x, y)) - Math.max(...three.map((t) => t(x, y + 0.2)))), 0.6 * smooth(0.5, 0.1, Math.hypot(x - 0.12, y - 0.82))),
    color: (x, y, r) => (y > 0.5 ? mix(SKY, BLUE, r()) : mix(ROSE, Math.hypot(x, y + 0.2) < 0.25 ? WHITE : RUST, r() * 0.7)), stars: [[0.03, -0.17, 0.7], [0.12, 0.82, 0.5, BLUE]] }),
  comma: (seed) => gas(seed, { density: (x, y) => smooth(0.85, 0.3, Math.hypot(x, y)) * (1 - 0.85 * smooth(0.02, 0.34, x) * smooth(0.5, 0.15, y)) + 0.6 * along([[0, 0.7], [-0.5, 0.95], [-0.9, 0.85]], 0.12)(x, y), color: (_, __, r) => mix(ROSE, RUST, r()), stars: [[0, 0.05, 0.8, BLUE]] }),
  reflection: (seed) => gas(seed, { density: (x, y) => Math.max(smooth(0.75, 0.1, Math.hypot(x, (y + 0.1) / 0.85)) * (y > 0.42 ? 0.05 : 1), 0.3 * smooth(0.4, 0.1, Math.hypot(x + 0.85, y - 0.5))), color: (_, __, r) => mix(SKY, BLUE, r()), stars: [[-0.12, 0.02, 0.7, BLUE], [0.18, -0.1, 0.6, BLUE]], haze: 3 }),
  carina: (seed) => gas(seed, { density: (x, y) => Math.max(0, smooth(1.3, 0.3, Math.hypot(x / 1.1, y)) * (0.4 + 0.6 * ripple(x, y)) - Math.max(...vee.map((v) => v(x, y)))), color: (x, y, r) => mix(Math.hypot(x - 0.1, y - 0.15) < 0.3 ? GOLD : ROSE, RUST, r() * 0.7), stars: [[0.14, 0.12, 1, EMBER], [0, 0.42, 0.4, BLUE], [0.1, 0.5, 0.35, BLUE]] }),
  america: (seed) => gas(seed, { density: (x, y) => (AMERICA(x, y) ? 0.5 + 0.5 * ripple(x, y) : 0), color: (_, __, r) => mix(ROSE, RUST, r()), depth: 0.12, haze: 9 }),
  california: (seed) => gas(seed, { density: (x, y) => { const bend = y - 0.12 * Math.sin(x * 2.2); return smooth(1.4, 1, Math.abs(x)) * Math.max(0.35 * smooth(0.34, 0.2, Math.abs(bend)), Math.exp(-(((bend - 0.2) / 0.07) ** 2)), 0.7 * Math.exp(-(((bend + 0.2) / 0.08) ** 2))) * (0.6 + 0.4 * ripple(x, y)); }, color: (_, __, r) => mix(ROSE, RUST, r()) }),
  rosette: (seed) => gas(seed, { density: (x, y) => { const [d, a] = [Math.hypot(x, y), Math.atan2(y, x)]; return smooth(0.24, 0.45, d) * smooth(1.15, 0.7, d + 0.07 * Math.sin(a * 5) + 0.04 * Math.sin(a * 11)) * (0.5 + 0.5 * ripple(x, y)); }, color: (x, y, r) => mix(ROSE, Math.hypot(x, y) < 0.5 ? EMBER : RUST, r()),
    stars: [[0.02, 0.05, 0.6, BLUE], [-0.1, -0.05, 0.5, BLUE], [0.12, -0.1, 0.5, BLUE], [-0.04, 0.16, 0.4, BLUE], [0.1, 0.14, 0.35, GOLD]] }),
  heart: (seed) => gas(seed, { density: (x, y) => { const [u, v] = [x * 1.12, y * 1.12 + 0.08]; const f = (u * u + v * v - 0.75) ** 3 - u * u * v ** 3 * 1.4; return f < 0 ? 0.16 + 0.84 * smooth(-0.13, -0.005, f) * (0.6 + 0.4 * ripple(x, y)) : 0; }, color: (_, __, r) => mix(ROSE, RUST, r()), depth: 0.16, haze: 7,
    stars: [[0, 0.02, 0.6, BLUE], [0.09, -0.06, 0.45, BLUE], [-0.08, -0.08, 0.4, BLUE], [0.05, 0.12, 0.35, BLUE]] }),
  iris: (seed) => gas(seed, { density: (x, y) => { const [d, a] = [Math.hypot(x, y), Math.atan2(y, x)]; return smooth(0.95, 0.15, d - 0.16 * Math.sin(a * 3 + 0.6) - 0.06 * Math.sin(a * 7)) * (0.45 + 0.55 * ripple(x, y)); }, color: (x, y, r) => mix(Math.hypot(x, y) < 0.3 ? WHITE : BLUE, SKY, r()), stars: [[0, 0, 1, BLUE]], haze: 4 }),
  cocoon: (seed) => gas(seed, { density: (x, y) => { const d = Math.hypot(x, y); return smooth(0.85, 0.6, d + 0.05 * Math.sin(Math.atan2(y, x) * 7)) * (0.35 + 0.65 * ripple(x, y)); }, color: (x, y, r) => mix(ROSE, Math.hypot(x, y) > 0.55 ? SKY : RUST, r() * 0.8), stars: [[0.03, 0, 0.9]] }),
  tarantula: (seed) => build(seed, (i, r) => {
    if (i % 9 === 0) return backdrop(r);
    if (i % 6 === 1) { const [x, y, z] = onSphere(r); const d = 0.24 * r() ** 1.5; return [x * d, y * d, z * d, mix(BLUE, WHITE, r()), i % 30 === 1 ? 0.5 : 0.1 + r() * 0.12]; }
    // Loops of gas, like legs, all starting from the bright middle.
    const leg = Math.floor(r() * 17);
    const [t, a] = [r(), leg * 2.399];
    const [reach, bow] = [0.65 + (leg * 0.37 % 1) * 0.65, (leg % 2 ? 1 : -1) * 0.8];
    const d = 0.12 + t * reach;
    const w = a + bow * Math.sin(t * 2.6) + bell(r) * 0.07;
    return [d * Math.cos(w), d * Math.sin(w) * 0.9, bell(r) * 0.1 + 0.5 * Math.sin(leg * 1.3) * t, dim(mix(t < 0.3 ? TEAL : ROSE, r() < 0.3 ? GOLD : RUST, r() * 0.8), 0.4 + r() * 0.6), i % 19 === 2 ? 0.42 : 0.07 + r() * 0.09];
  }),
  bubble: (seed) => build(seed, (i, r) => {
    if (i % 8 === 0) return backdrop(r);
    if (i < 27) return [0.22, 0.24, 0, i % 3 ? dim(BLUE, 0.6) : WHITE, i % 3 ? 0.5 : 0.28];
    if (i % 3) { const [x, y, z] = onSphere(r); const d = 0.78 + bell(r) * 0.012; return [x * d, y * d, z * d, dim(mix(BLUE, ROSE, r() * 0.7), 0.55 + r() * 0.45), 0.08 + r() * 0.09]; }
    const [x, y] = [bell(r) * 1.1 + 0.35, bell(r) * 0.7 + 0.45];
    return Math.hypot(x, y) < 0.86 ? backdrop(r) : [x, y, bell(r) * 0.4, dim(mix(ROSE, RUST, r()), 0.4 + r() * 0.4), i % 15 === 0 ? 0.45 : 0.07 + r() * 0.08];
  }),
  crescent: (seed) => build(seed, (i, r) => {
    if (i % 8 === 0) return backdrop(r);
    if (i < 27) return [0, 0, 0, i % 3 ? dim(WHITE, 0.5) : WHITE, i % 3 ? 0.42 : 0.24];
    const [x, y, z] = onSphere(r);
    const a = Math.atan2(y, x);
    // One side of the shell is far brighter than the other, which is what gives it its name.
    const lit = 0.18 + 0.82 * smooth(-0.4, 0.8, Math.cos(a - 2.4));
    if (r() > lit) return backdrop(r);
    const d = 0.93 + 0.05 * Math.sin(a * 9 + z * 6) + bell(r) * 0.04;
    return [x * d * 1.2, y * d * 0.82, z * d * 0.8, dim(mix(ROSE, r() < 0.35 ? TEAL : RUST, r()), 0.6 + r() * 0.4), i % 9 === 1 ? 0.42 : 0.09 + r() * 0.1];
  }),
  veil: (seed) => build(seed, (i, r) => {
    if (i % 7 === 0) return backdrop(r);
    const side = r();
    // Two long bright arcs, east and west, and a wedge of wisps between them near the top.
    const thread = Math.floor(r() * 9);
    const t = r() * 2 - 1;
    if (side < 0.8) {
      const a = side < 0.45 ? Math.PI + t * 0.85 : t * 0.75;
      const d = 1.12 + 0.035 * (thread - 4) * Math.sin(t * 3 + thread) + 0.02 * Math.sin(t * 24 + thread * 2) + bell(r) * 0.008;
      return [d * Math.cos(a), d * Math.sin(a), 0.3 * Math.sin(thread * 1.9 + t * 2), dim(thread % 2 ? TEAL : ROSE, 0.4 + r() * 0.6), i % 25 === 1 ? 0.37 : 0.06 + r() * 0.07];
    }
    const [x, y] = [0.28 + 0.12 * (thread - 4) * (t + 1) * 0.5 + bell(r) * 0.02, 0.05 + (t + 1) * 0.42];
    return [x, y, 0.2 * Math.sin(thread + t), dim(thread % 2 ? TEAL : ROSE, 0.25 + r() * 0.4), 0.06 + r() * 0.06];
  }),
  dumbbell: (seed) => gas(seed, { density: (x, y) => { const d = Math.hypot(x, y); const wide = 0.24 + Math.abs(y) * 0.55; return Math.max(smooth(0.95, 0.72, d) * smooth(wide + 0.12, wide - 0.06, Math.abs(x)) * (0.6 + 0.4 * ripple(x, y)), 0.2 * smooth(1.1, 0.7, Math.hypot(x / 1.15, y / 0.85))); },
    color: (x, y, r) => mix(Math.hypot(x, y) > 0.72 ? ROSE : TEAL, SKY, r() * 0.6), stars: [[0, 0, 0.35, BLUE]], depth: 0.3 }),
  owl: (seed) => gas(seed, { density: (x, y) => smooth(0.95, 0.84, Math.hypot(x, y)) * (0.62 - 0.61 * Math.max(Math.exp(-(((x + 0.3) ** 2 + (y - 0.16) ** 2) / 0.05)), Math.exp(-(((x - 0.3) ** 2 + (y - 0.02) ** 2) / 0.05)))),
    color: (x, y, r) => mix(Math.hypot(x, y) > 0.75 ? ROSE : TEAL, SKY, r() * 0.7), stars: [[0, 0.06, 0.3]], depth: 0.1, haze: 23 }),
  catseye: (seed) => build(seed, (i, r) => {
    if (i % 9 === 0) return backdrop(r);
    if (i < 27) return [0, 0, 0, i % 3 ? dim(WHITE, 0.6) : WHITE, i % 3 ? 0.44 : 0.24];
    const [x, y, z] = onSphere(r);
    if (i % 4 === 0) { const d = 0.75 + Math.floor(r() * 5) * 0.15; return [x * d, y * d, z * d, dim(SKY, 0.16 + r() * 0.14), 0.06]; }
    // Two shells, crossed.
    const [a, long, short] = i % 2 ? [0.9, 0.62, 0.3] : [-0.5, 0.48, 0.32];
    const [u, v] = [x * long, y * short];
    return [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a), z * short, dim(i % 2 ? mix(TEAL, BLUE, r()) : mix(ROSE, GOLD, r()), 0.35 + r() * 0.6), i % 21 === 1 ? 0.4 : 0.07 + r() * 0.07];
  }),
  saturn: (seed) => build(seed, (i, r) => {
    if (i % 9 === 0) return backdrop(r);
    if (i < 27) return [0, 0, 0, i % 3 ? dim(WHITE, 0.5) : WHITE, i % 3 ? 0.4 : 0.2];
    const [x, y, z] = onSphere(r);
    if (i % 6 === 1) { const side = r() < 0.5 ? -1 : 1; const t = r(); return [side * (0.72 + t * 0.42), bell(r) * (t > 0.8 ? 0.07 : 0.025), bell(r) * 0.03, dim(t > 0.8 ? ROSE : TEAL, 0.5 + r() * 0.5), 0.07 + r() * 0.1]; }
    const inner = i % 3 === 0;
    return [x * (inner ? 0.46 : 0.74), y * (inner ? 0.26 : 0.52), z * (inner ? 0.26 : 0.5), dim(mix(inner ? WHITE : TEAL, SKY, r() * 0.6), 0.3 + r() * 0.5), i % 23 === 2 ? 0.4 : 0.07 + r() * 0.07];
  }),
  starcloud: (seed) => build(seed, (i, r) => {
    if (i % 10 === 0) return backdrop(r);
    const [x, y] = [bell(r) * 1.1, bell(r) * 0.5];
    if (Math.hypot(x + 0.2, y - 0.42) < 0.15) return backdrop(r);
    return [x * 0.92 - y * 0.4, y * 0.92 + x * 0.4, bell(r) * 0.8, dim(r() < 0.15 ? EMBER : mix(GOLD, WHITE, r()), 0.3 + r() * 0.6), i % 41 === 1 ? 0.45 : 0.07 + r() ** 5 * 0.18];
  }),
  pair: (seed) => picked([[-0.3, -0.1, 0.9, WHITE], [0.32, 0.12, 0.8, GOLD]], seed),
  four: (seed) => picked([[-0.5, 0.05, 0.8, GOLD], [-0.02, 0.1, 0.7, GOLD], [0.34, 0.5, 0.45, WHITE], [0.3, -0.42, 0.3, WHITE]], seed),
  hanger: (seed) => picked(HANGER.map(([x, y], i) => [x, y, 0.55 + (i % 3) * 0.12, [EMBER, WHITE, BLUE][i % 3]]), seed),
  tree: (seed) => picked(TREE.map(([x, y], i) => [x, y, i === 11 ? 1 : 0.5, i ? BLUE : WHITE]), seed),
  cigar: (seed) => build(seed, (i, r) => {
    if (i % 11 === 0) return backdrop(r);
    if (i % 4 === 0) { const t = r() ** 0.7 * (r() < 0.5 ? -1 : 1); const open = 0.09 + Math.abs(t) * 0.36; const a = r() * TAU; return [open * Math.cos(a) * (0.6 + r() * 0.4), t * 0.95, open * Math.sin(a), dim(mix(ROSE, RUST, r()), (0.5 + r() * 0.5) * (1.1 - Math.abs(t) * 0.7)), i % 20 === 0 ? 0.4 : 0.07 + r() * 0.08]; }
    const [d, a] = [1.4 * r() ** 0.9, r() * TAU];
    return [d * Math.cos(a), bell(r) * 0.13 * (1.25 - d * 0.6), d * Math.sin(a), dim(mix(d < 0.4 ? GOLD : BLUE, WHITE, r()), (0.35 + r() * 0.5) * (1.2 - d * 0.5)), i % 25 === 1 ? 0.5 : 0.08 + r() * 0.07];
  }),
  m87: (seed, ratio) => elliptical(ratio, seed, (i, r) => { if (i % 30 !== 2) return null; const t = r(); return [0.1 + t * 0.42, 0.045 + t * 0.19 + bell(r) * 0.012, 0.12, dim(mix(BLUE, WHITE, r() * 0.6), 0.45), Math.sin(t * 40) > 0.6 ? 0.16 : 0.08]; }),
  sombrero: (seed) => build(seed, (i, r) => {
    if (i % 12 === 0) return backdrop(r);
    if (i % 2) { const [x, y, z] = onSphere(r); const d = 0.85 * r() ** 1.9; return [x * d, y * d * 0.72, z * d, i % 31 === 1 ? GOLD : dim(mix(GOLD, WHITE, r()), 0.35 + r() * 0.5), i % 31 === 1 ? 0.6 : 0.07 + r() * 0.07]; }
    const [rim, a] = [i % 6 < 2, r() * TAU];
    const d = rim ? 1.4 + bell(r) * 0.03 : 0.5 + r() * 0.72;
    return [d * Math.cos(a), bell(r) * 0.018, d * Math.sin(a), dim(rim ? RUST : mix(GOLD, WHITE, r()), rim ? 0.55 : 0.3 + r() * 0.4), 0.07 + r() * 0.06];
  }),
  cena: (seed, ratio) => build(seed, (i, r) => {
    if (i % 12 === 0) return backdrop(r);
    if (i % 5 === 0) {
      const x = (r() * 2 - 1) * 1.1;
      return [x, 0.05 * Math.sin(x * 3) + (r() < 0.5 ? -1 : 1) * 0.12 + bell(r) * 0.03, 0.32 + bell(r) * 0.1, dim(r() < 0.55 ? ROSE : r() < 0.5 ? BLUE : RUST, 0.4 + r() * 0.5), 0.07 + r() * 0.09];
    }
    const [x, y, z] = onSphere(r);
    const d = Math.min(1.4, 0.3 * (r() ** -0.7 - 1) + 0.1);
    // The dark band is dust in front of the stars, so there is nothing to draw there.
    if (Math.abs(y * d * ratio - 0.05 * Math.sin(x * d * 3)) < 0.1) return backdrop(r);
    return [x * d, y * d * ratio, z * d, dim(mix(GOLD, WHITE, r() * 0.7), (0.5 + r() * 0.5) * (1.1 - d * 0.3)), 0.09 + r() * 0.1];
  }),
  antennae: (seed) => build(seed, (i, r) => {
    if (i % 11 === 0) return backdrop(r);
    const side = i % 2 ? 1 : -1;
    if (i % 5 === 1) {
      // Stars thrown out into two long tails.
      const t = r();
      return [side * (0.15 + t * 1.15), 0.32 * side * (1 - t) + side * (0.75 * t - 1.35 * t * t) * 0.9 + bell(r) * (0.02 + t * 0.05) - 0.05, side * t * 0.4, dim(mix(BLUE, WHITE, r()), 0.5 * (1.1 - t)), 0.07 + r() * 0.05];
    }
    const [a, d] = [r() * TAU, 0.27 + bell(r) * 0.09];
    if (i % 4 === 0) { const [x, y, z] = onSphere(r); const k = 0.14 * r(); return [side * 0.2 + x * k, side * 0.2 + y * k, z * k, i % 24 === 0 ? GOLD : dim(GOLD, 0.7), i % 24 === 0 ? 0.5 : 0.1]; }
    return [side * 0.2 + d * Math.cos(a), side * 0.2 + d * 0.85 * Math.sin(a), bell(r) * 0.09, dim(r() < 0.35 ? ROSE : BLUE, 0.4 + r() * 0.6), i % 29 === 1 ? 0.42 : 0.07 + r() * 0.1];
  }),
};

/** What a small star leaves behind: a ring, a round glow or two wings. */
function planetary(form: string, ratio: number, seed: number): Cloud {
  if (form === 'lobes') return build(seed, (i, r) => {
    if (i % 9 === 0) return backdrop(r);
    if (i < 27) return [0, 0, 0, i % 3 ? dim(WHITE, 0.5) : WHITE, i % 3 ? 0.4 : 0.2];
    const side = r() < 0.5 ? -1 : 1;
    const [t, a] = [r() ** 0.75, r() * TAU];
    const open = (0.09 + 0.44 * Math.sin(t * 2.4)) * (0.9 + 0.1 * Math.sin(a * 5 + t * 9)) * (i % 4 === 0 ? r() : 1);
    return [side * (0.06 + t * 1.15), open * Math.cos(a), open * Math.sin(a), dim(mix(t < 0.35 ? TEAL : ROSE, t < 0.35 ? WHITE : EMBER, r() * 0.6), (0.4 + r() * 0.5) * (1.15 - t * 0.5)), i % 19 === 1 ? 0.4 : 0.07 + r() * 0.08];
  });
  const ring = form === 'ring';
  return build(seed, (i, r) => {
    if (i % 8 === 0) return backdrop(r);
    if (i < 27) return [0, 0, 0, i % 3 ? dim(BLUE, 0.5) : WHITE, i % 3 ? 0.38 : 0.18];
    if (ring) {
      const [a, out] = [r() * TAU, 0.8 + bell(r) * 0.14];
      const color = out < 0.72 ? TEAL : out < 0.88 ? mix(TEAL, EMBER, (out - 0.72) / 0.16) : ROSE;
      // Two loops, a little out of line with each other.
      const tip = i % 2 ? 0.12 : -0.1;
      return [out * Math.cos(a + tip), out * ratio * Math.sin(a - tip), bell(r) * 0.25, dim(color, 0.35 + r() * 0.6), i % 6 === 1 ? 0.38 + r() * 0.2 : 0.07 + r() * 0.09];
    }
    const [x, y, z] = onSphere(r);
    const inner = i % 3 === 0;
    const d = (inner ? 0.46 : 0.8) + bell(r) * 0.03;
    return [x * d, y * d * (inner ? 0.75 : 0.92), z * d, dim(inner ? mix(WHITE, TEAL, r()) : mix(TEAL, SKY, r()), 0.25 + r() * 0.5), i % 9 === 1 ? 0.38 + r() * 0.15 : 0.07 + r() * 0.07];
  });
}

/** `code` is a shape as written in scripts/explore/deep-sky.txt. */
export function deepShape(code: string, ratio: number, seed: number): { cloud: () => Cloud; pitch?: number; turns: boolean; own: boolean } {
  const kind = code.slice(0, 2);
  const rest = code.slice(2);
  if (kind === 'x:') return { cloud: () => OWN[rest](seed, ratio), turns: ['m87', 'sombrero', 'cena', 'cigar'].includes(rest), own: true, ...(rest === 'sombrero' ? { pitch: 6 } : {}) };
  if (kind === 'gc') return { cloud: () => globular(0.07 + Number(rest) * 0.013, seed), turns: true, own: false };
  if (kind === 'oc') return { cloud: () => cluster(rest[0], rest[1] === 'o', seed), turns: true, own: false };
  if (kind === 'sp') return { cloud: () => spiral(rest[0], rest.includes('B'), Number(rest.at(-1)), seed), pitch: Math.min(76, leaning(ratio)), turns: true, own: false };
  if (kind === 's0') return { cloud: () => lens(seed), pitch: Math.min(76, leaning(ratio)), turns: true, own: false };
  if (kind === 'el') return { cloud: () => elliptical(ratio, seed), turns: true, own: false };
  if (kind === 'ir') return { cloud: () => irregular(rest === 'B', ratio, seed), turns: false, own: false };
  return { cloud: () => planetary(rest, ratio, seed), turns: false, own: false };
}

/**
 * Builds the low-poly figures that stand behind eight constellations. Original artwork, drawn here as limbs.
 * Coordinates are degrees on a flat view centred on the constellation, x to the right (west) and y up (north).
 * node scripts/build-figures.mjs   writes public/sky/figures.bin
 * 8 bytes a corner, three corners a facet: x y z (int16, J2000 unit vector), shade, constellation number.
 */
import { readFileSync, writeFileSync } from 'node:fs';

/** `limb` runs through points of x, y and thickness. `patch` is a flat outline, for wings. */
const limb = (...points) => ({ points });
const patch = (...outline) => ({ outline });
const FIGURES = {
  Orion: [limb([0, -2.3, 1.5], [-0.6, -4.8, 1]), limb([-4.6, -5.9, 1.4], [2.6, -6.7, 1.4]), limb([-1, -7, 3], [-0.2, -14.3, 2.1], [-0.4, -17.4, 2.9]),
    limb([-4.8, -5.6, 1.3], [-7.2, -2.6, 0.95], [-8.2, 1.5, 0.75]), limb([-8.8, 0, 0.4], [-7.3, 4, 0.7], [-5, 9.2, 1.3]),
    limb([2.7, -6.7, 1.2], [6.8, -5.4, 0.85], [10.6, -5.4, 0.7]), limb([9.4, 0.6, 0.35], [11.3, -3, 0.6], [11.6, -6.5, 0.6], [9.5, -11.8, 0.35]),
    limb([-1.8, -17, 1.8], [-2.6, -20.6, 1.25], [-3.2, -24, 0.8], [-4.8, -24.8, 0.5]), limb([1.2, -17, 1.8], [4.6, -19.6, 1.25], [5.6, -22.8, 0.8], [7.4, -23.5, 0.5])],
  Taurus: [limb([-9, 4.6, 3.1], [-12.4, 2.4, 2.5], [-15.4, 0, 1.7]), limb([-12.4, 5, 1], [-20, 6.2, 0.75], [-26, 7.4, 0.5], [-30.8, 9.2, 0.15]),
    limb([-10, 7, 1], [-16, 11.5, 0.75], [-21, 14.4, 0.5], [-26.4, 17, 0.15]), limb([-7.2, 6.8, 0.9], [-5, 9, 0.4]),
    limb([-6, 4, 4.4], [2, 3.6, 5.6], [9, 1.6, 4.6]), limb([-4.4, -0.6, 2.2], [-6.4, -6.4, 1.2], [-7, -9.4, 0.9], [-10.4, -10.2, 0.7]),
    limb([1.6, -1, 2.4], [1.4, -7.6, 1.3], [-0.2, -14.6, 0.85], [-2, -15.4, 0.7])],
  Leo: [limb([8.4, 9.6, 2.6], [11, 8.8, 1.7], [12.8, 8, 0.95]), limb([8.8, 12.4, 0.8], [8.6, 12.9, 0.5]), limb([6.2, 8.4, 3.7], [5, 2.2, 3.8]),
    limb([5, 1.6, 3.7], [-2, 2.4, 2.9], [-8.4, 3.2, 3]), limb([6.4, -0.6, 1.8], [8.4, -5, 1.05], [12.4, -6.6, 0.8]), limb([3.6, -1, 1.7], [3.8, -7.4, 0.95], [6, -8.4, 0.7]),
    limb([-8.6, 2.2, 2.6], [-10.6, -3, 1.2], [-9.4, -7.8, 0.8], [-7.2, -8.4, 0.6]), limb([-10, 2, 2.2], [-13.4, -2.4, 1.1], [-13.6, -7.4, 0.75], [-11.6, -8.2, 0.55]),
    limb([-10.4, 4.8, 0.75], [-14.6, 3.6, 0.45], [-18, 0.4, 0.45]), limb([-18.2, 0.2, 0.5], [-19.6, -2, 0.95], [-20.2, -3.8, 0.2])],
  Scorpius: [limb([6.8, 14.2, 2.1], [1.6, 11.6, 2.1], [-1.4, 7, 1.7], [-3, 0, 1.2], [-3.6, -4.4, 1.05], [-6.8, -6.3, 0.95], [-11.2, -6.2, 0.9], [-13.8, -3.6, 0.85], [-12.2, -0.2, 0.75], [-9.4, 0.8, 0.12]),
    limb([7.6, 15.6, 0.75], [11.6, 18.2, 0.65], [12.8, 21.4, 1.15]), limb([12.6, 21.6, 0.8], [10.8, 24, 0.55], [11.8, 26, 0.12]), limb([13.2, 21.6, 0.7], [15, 23.8, 0.5], [14, 26, 0.12]),
    limb([8.4, 13, 0.75], [13, 11.6, 0.65], [16.2, 13, 1.15]), limb([16.4, 13.4, 0.8], [17.4, 16.2, 0.5], [16, 17.8, 0.12]), limb([16.6, 12.8, 0.7], [19.4, 14, 0.5], [19.8, 16.2, 0.12]),
    ...[[[3.4, 12.8], [2.4, 17], [0, 18.6]], [[0, 9.8], [-3.6, 13.2], [-6.6, 12.6]], [[-2, 5], [-6, 7.6], [-8.6, 5.8]], [[3.8, 12], [7, 8], [6.6, 4.8]], [[0.8, 9.4], [4.6, 5.2], [4.2, 2]], [[-1.6, 5.4], [2, 1.8], [1.4, -1.4]]]
      .map(([a, b, c]) => limb([...a, 0.5], [...b, 0.4], [...c, 0.12]))],
  'Ursa Major': [limb([13, 16.4, 2.8], [16.4, 17.4, 1.8], [19.6, 18.2, 1]), limb([11.4, 19.4, 0.95], [11.2, 19.8, 0.7]), limb([11.6, 15.4, 3.2], [5, 12.2, 4.8]),
    limb([5, 11.6, 5.3], [-6, 8.8, 5]), limb([7.6, 8.6, 2.9], [13.4, 5.6, 1.7], [20.6, 3.8, 1.15], [22.2, 3.6, 0.7]), limb([4, 7, 2.6], [9, 1.6, 1.5], [14, 0, 1.05], [15.6, 0, 0.7]),
    limb([-6.8, 5.6, 3.9], [-6, -1.4, 2.2], [-1.4, -3.6, 1.6], [7.4, -5.4, 1.1], [9, -5.6, 0.7]), limb([-8.6, 4.6, 3.4], [-8.6, -5, 1.9], [-4.6, -14.6, 1.15], [-1.4, -16.8, 0.8]),
    limb([-9.6, 9.8, 1.9], [-16.2, 11.5, 1.05], [-21, 12.5, 0.9], [-28.2, 9.5, 0.4])],
  'Canis Major': [limb([-6, 12.6, 1.8], [-3.6, 12.9, 1.1], [-2, 12.8, 0.7]), limb([-7, 13.8, 0.7], [-8.8, 12.6, 0.6], [-9, 10.6, 0.3]), limb([-5.8, 11.4, 1.6], [-4.6, 8.8, 2.3], [-6.4, 4, 2], [-7.8, 0.8, 2.1]),
    limb([-4, 8.2, 1.4], [-0.6, 8.8, 0.85], [1.8, 8, 0.65], [3.2, 7, 0.45]), limb([-4.4, 6.4, 1.3], [-0.8, 4.8, 0.8], [2.2, 3, 0.5]),
    limb([-7.8, 0, 2], [-5.8, -3.2, 1.2], [-2, -3.2, 0.75], [2.1, -4.1, 0.5]), limb([-8.6, -0.6, 1.8], [-7.8, -5, 1], [-4, -7.2, 0.6], [-2.4, -7.4, 0.4]), limb([-9.2, -1, 0.9], [-12, -3.8, 0.55], [-15, -3.4, 0.15])],
  Cygnus: [limb([-1, -6.2, 1.4], [2.6, -11, 2.2], [6, -14.2, 1.2], [10, -18, 0.75], [13.4, -21.4, 0.7]), limb([13.8, -21.8, 0.95], [15, -23, 0.4], [16.2, -24.2, 0.1]), patch([0, -7], [-4.8, -4.4], [-4, -2.4], [-1.6, -1.4], [0.8, -5.2]),
    patch([-0.4, -7.6], [5, -12], [9.6, -7], [12.4, -0.4], [13.6, 7], [9.6, 4], [6, -0.4], [3, -3.6]), patch([0, -8.4], [4.4, -13], [-1.6, -17.6], [-8, -21.6], [-14.6, -23], [-10.4, -18.2], [-6, -14], [-2.6, -10.2])],
  Gemini: [limb([-5.9, 9.4, 1.25], [-5, 8.3, 0.7]), limb([-4.4, 7.8, 1.5], [1.4, 4.8, 1.35]), limb([1.4, 4.4, 1.2], [5.7, 1.8, 0.85], [10.7, -0.6, 0.6], [12.9, -0.3, 0.4]), limb([1.6, 5.2, 1.1], [6.4, 4.8, 0.8], [10.6, 3, 0.55], [12.2, 3.4, 0.35]),
    limb([-3.6, 8.6, 0.8], [-0.6, 10.8, 0.6], [3.4, 10.6, 0.4]), limb([-9, 4.9, 1.25], [-7.8, 4, 0.7]), limb([-7.2, 3.4, 1.5], [-2.2, -1, 1.35]), limb([-2.2, -0.8, 1.2], [1.4, -2.8, 0.85], [7.4, -7, 0.6], [9.2, -6.8, 0.4]),
    limb([-2.6, -1.6, 1.2], [0.8, -6.2, 0.8], [5.6, -10.6, 0.55], [7.4, -10.6, 0.35]), limb([-6.6, 1.8, 0.8], [-7.2, -2, 0.6], [-3.8, -5, 0.4]), limb([-4.6, 6.8, 0.7], [-6.4, 4.4, 0.6])],
};

const hypot = Math.hypot;
function limbDistance([x, y], points) {
  let best = 1e9;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const [[ax, ay, ar], [bx, by, br]] = [points[i], points[i + 1]];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    best = Math.min(best, hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) - ar - (br - ar) * t);
  }
  return best;
}
function patchDistance([x, y], outline) {
  let best = 1e9;
  let inside = false;
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    best = Math.min(best, limbDistance([x, y], [[ax, ay, 0], [bx, by, 0]]));
    if (ay > y !== by > y && x < ax + (y - ay) * (bx - ax) / (by - ay)) inside = !inside;
  });
  return inside ? -best : best;
}
/** Below zero inside. Parts blend where they meet, so limbs grow out of a body. */
const distance = (p, parts) => parts.map((part) => (part.points ? limbDistance(p, part.points) : patchDistance(p, part.outline)))
  .reduce((a, b) => { const k = 0.7; const m = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - m * m * k / 4; });

let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Delaunay triangles, by adding points one at a time. */
function triangulate(points) {
  const all = [...points, [-400, -300], [400, -300], [0, 500]];
  const n = points.length;
  const ring = (a, b, c) => {
    const [[ax, ay], [bx, by], [cx, cy]] = [all[a], all[b], all[c]];
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    const [sa, sb, sc] = [ax * ax + ay * ay, bx * bx + by * by, cx * cx + cy * cy];
    const [ux, uy] = [(sa * (by - cy) + sb * (cy - ay) + sc * (ay - by)) / d, (sa * (cx - bx) + sb * (ax - cx) + sc * (bx - ax)) / d];
    return { a, b, c, ux, uy, r: hypot(ax - ux, ay - uy) };
  };
  let triangles = [ring(n, n + 1, n + 2)];
  points.forEach(([x, y], i) => {
    const edges = new Map();
    triangles = triangles.filter((t) => {
      if (hypot(x - t.ux, y - t.uy) >= t.r) return true;
      for (const [p, q] of [[t.a, t.b], [t.b, t.c], [t.c, t.a]]) {
        const key = p < q ? `${p} ${q}` : `${q} ${p}`;
        if (edges.has(key)) edges.delete(key); else edges.set(key, [p, q]);
      }
      return false;
    });
    edges.forEach(([p, q]) => triangles.push(ring(p, q, i)));
  });
  return triangles.filter(({ a, b, c }) => Math.max(a, b, c) < n);
}

const { constellations } = JSON.parse(readFileSync('src/data/sky.json', 'utf8'));
const corners = [];
for (const [name, parts] of Object.entries(FIGURES)) {
  const group = constellations.findIndex((c) => c.name === name);
  const { ra, dec } = constellations[group];
  const spots = parts.flatMap((p) => p.points ?? p.outline);
  const [x0, x1, y0, y1] = [Math.min(...spots.map((p) => p[0])) - 6, Math.max(...spots.map((p) => p[0])) + 6, Math.min(...spots.map((p) => p[1])) - 6, Math.max(...spots.map((p) => p[1])) + 6];
  const at = () => [x0 + random() * (x1 - x0), y0 + random() * (y1 - y0)];
  const points = [];
  const clear = (p, gap) => points.every((q) => hypot(p[0] - q[0], p[1] - q[1]) > gap);
  // Corners sit on the outline first, then fill the inside.
  for (let i = 0; i < 60_000; i += 1) {
    let p = at();
    let d = distance(p, parts);
    if (Math.abs(d) > 2) continue;
    for (let step = 0; step < 6; step += 1) {
      const e = 0.01;
      const g = [(distance([p[0] + e, p[1]], parts) - d) / e, (distance([p[0], p[1] + e], parts) - d) / e];
      const size = g[0] ** 2 + g[1] ** 2 || 1;
      p = [p[0] - d * g[0] / size, p[1] - d * g[1] / size];
      d = distance(p, parts);
    }
    if (Math.abs(d) < 0.02 && clear(p, 0.62)) points.push(p);
  }
  for (let i = 0; i < 20_000; i += 1) {
    const p = at();
    const d = distance(p, parts);
    if (d < -0.5 && clear(p, Math.min(2.6, 0.7 - d * 0.7))) points.push(p);
  }
  // The figure bulges towards us, so each facet catches the light at its own angle.
  const height = (p) => Math.sqrt(Math.max(0, -distance(p, parts))) * 1.5;
  let count = 0;
  for (const { a, b, c } of triangulate(points)) {
    const t = [points[a], points[b], points[c]];
    const centre = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3];
    if (distance(centre, parts) > -0.05) continue;
    const [p, q, r] = t.map((v) => [...v, height(v)]);
    const [u, v] = [q.map((k, i) => k - p[i]), r.map((k, i) => k - p[i])];
    let normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if (normal[2] < 0) normal = normal.map((k) => -k);
    const size = hypot(...normal) || 1;
    const light = Math.max(0, (normal[0] * 0.5 + normal[1] * 0.62 + normal[2] * 0.6) / size);
    const shade = Math.round(255 * Math.min(1, 0.22 + 0.7 * light ** 1.4 + random() * 0.08));
    t.forEach(([x, y]) => {
      const [r0, d0, X, Y] = [ra * Math.PI / 180, dec * Math.PI / 180, -x * Math.PI / 180, y * Math.PI / 180];
      const vector = [Math.cos(d0) * Math.cos(r0) - X * Math.sin(r0) - Y * Math.sin(d0) * Math.cos(r0), Math.cos(d0) * Math.sin(r0) + X * Math.cos(r0) - Y * Math.sin(d0) * Math.sin(r0), Math.sin(d0) + Y * Math.cos(d0)];
      const k = 32767 / hypot(...vector);
      corners.push([...vector.map((n) => Math.round(n * k)), shade, group]);
    });
    count += 1;
  }
  console.log(name, points.length, 'corners', count, 'facets');
}
const bytes = Buffer.alloc(corners.length * 8);
corners.forEach(([x, y, z, shade, group], i) => {
  [x, y, z].forEach((v, axis) => bytes.writeInt16LE(v, i * 8 + axis * 2));
  bytes.writeUInt8(shade, i * 8 + 6);
  bytes.writeUInt8(group, i * 8 + 7);
});
writeFileSync('public/sky/figures.bin', bytes);
console.log(bytes.length, 'bytes');

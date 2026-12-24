/** The real sky as a stage: 41,000 stars, a camera that moves between beats, and things sketched over them. */
import { loadStars } from '../pro/poster';
import { findByName, starColor } from '../sky/catalogue';
import { drawMoon } from '../ui/moon-disc';
import { FIGURES, type Figure } from './art';

export type Vec = [number, number, number];
type Sky = [ra: number, dec: number];
const RAD = Math.PI / 180;
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
const blend = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** The other way round: a direction as a place in the sky. */
export const spotOf = (v: Vec): Sky => [Math.atan2(v[1], v[0]) / RAD, Math.asin(Math.min(1, Math.max(-1, v[2]))) / RAD];
export const toward = ([ra, dec]: Sky): Vec => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/** Where it looks, which way is up, and how many degrees the picture is across. */
export interface View { f: Vec; u: Vec; fov: number }
/** Looking at a spot with north up, turned by `roll` degrees. */
export function look(at: Sky, fov: number, roll = 0): View {
  const f = toward(at);
  const north = unit(blend([0, 0, 1], f, 0).map((x, i) => x - f[i] * f[2]) as Vec);
  const east = cross(north, f);
  const [c, s] = [Math.cos(roll * RAD), Math.sin(roll * RAD)];
  return { f, u: [0, 1, 2].map((i) => north[i] * c + east[i] * s) as Vec, fov };
}
/** Looking from a latitude, with the ground below. `lst` is the hour angle of the sky, in degrees. */
export function standing(lat: number, lst: number, az: number, alt: number, fov: number): View & { zenith: Vec } {
  const zenith = toward([lst, lat]);
  const north = unit([0, 1, 2].map((i) => (i === 2 ? 1 : 0) - zenith[i] * zenith[2]) as Vec);
  const east = cross(north, zenith);
  const level = [0, 1, 2].map((i) => north[i] * Math.cos(az * RAD) + east[i] * Math.sin(az * RAD)) as Vec;
  const f = [0, 1, 2].map((i) => level[i] * Math.cos(alt * RAD) + zenith[i] * Math.sin(alt * RAD)) as Vec;
  const u = [0, 1, 2].map((i) => zenith[i] * Math.cos(alt * RAD) - level[i] * Math.sin(alt * RAD)) as Vec;
  return { f, u, fov, zenith };
}

/** A star by name, or a spot in the sky. */
export type Spot = string | Sky;
export const whereIs = (spot: Spot): Vec => { if (typeof spot !== 'string') return toward(spot); const s = findByName(spot)!; return toward([s.ra, s.dec]); };

export type Side = 'left' | 'above' | 'below' | 'middle';
export type Layer =
  | { kind: 'lines'; joins: Spot[][] }
  | { kind: 'glow'; stars: Spot[] }
  | { kind: 'names'; of: [spot: Spot, text: string, side?: Side][] }
  /** `size` and the shift are shares of the picture's width. With `degrees` it is as big as that much sky instead. */
  | { kind: 'figure'; figure: Figure; at: Spot; size: number; degrees?: number; shift?: [number, number]; turn?: number }
  /** A drawing whose corners are places in the sky. */
  | { kind: 'shape'; curves: Sky[][] }
  | { kind: 'arrow'; from: Spot; to: Spot }
  /** `phase` is degrees ahead of the Sun, over time. */
  | { kind: 'moon'; at: Spot; size: number; shift?: [number, number]; phase: (seconds: number) => number }
  | { kind: 'trails'; speed: number }
  /** A light that crosses the sky along a path, over and over. */
  | { kind: 'glide'; path: Sky[]; seconds: number }
  /** Hills in degrees above the horizon, by compass bearing. */
  | { kind: 'ground'; height: (az: number, seconds: number) => number };

export interface Beat { say: string; view: (seconds: number) => View & { zenith?: Vec }; layers: Layer[] }

interface Star { at: Vec; mag: number; color: string }
let stars: Promise<Star[]> | null = null;
export const everyStar = () => (stars ??= loadStars().then((data) => {
  const list: Star[] = [];
  for (let o = 0; o + 8 <= data.byteLength; o += 8) {
    list.push({ at: [data.getInt16(o, true) / 32767, data.getInt16(o + 2, true) / 32767, data.getInt16(o + 4, true) / 32767], mag: data.getUint8(o + 6) / 25 - 2, color: starColor(data.getUint8(o + 7) / 100 - 0.5) });
  }
  return list.sort((a, b) => a.mag - b.mag);
}).catch((e) => { stars = null; throw e; }));

const paths = new Map<string, Path2D>();
const pathOf = (d: string) => { if (!paths.has(d)) paths.set(d, new Path2D(d)); return paths.get(d)!; };
/** Strokes a 100 by 100 drawing, as much of it as `done` says. */
export function sketch(ctx: CanvasRenderingContext2D, d: string, x: number, y: number, size: number, done = 1, turn = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn * RAD);
  ctx.scale(size / 100, size / 100);
  ctx.translate(-50, -50);
  ctx.lineWidth = Math.max(1.6, 1.7 / (size / 100));
  ctx.lineCap = ctx.lineJoin = 'round';
  if (done < 1) ctx.setLineDash([260 * done, 1000]);
  ctx.stroke(pathOf(d));
  ctx.restore();
}

const PHASES = 24;
const INK = '#ece6d8';
const LINE = 'rgb(255 205 150 / 0.75)';

export class Scene {
  readonly canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private list: Star[] = [];
  private beat: Beat | null = null;
  private from: View | null = null;
  private last: View | null = null;
  private began = 0;
  private layers = new Map<Layer, { shown: number; since: number; on: boolean }>();
  private moons: HTMLCanvasElement[] = [];
  private frame = 0;
  private before = 0;
  private calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** `middle` is how high up the picture its middle sits, leaving room for words below. `eyes` shows only stars this faint, all at one scale. */
  constructor(private middle = 0.42, private eyes?: { faintest: number }) { this.canvas.setAttribute('aria-hidden', 'true'); }

  /** Loads the stars. Everything else is worked out as it is drawn. */
  async ready() { this.list = await everyStar(); }

  show(beat: Beat, now = performance.now()) {
    this.from = this.last;
    this.beat = beat;
    this.began = now;
    this.layers.forEach((state, layer) => { state.on = beat.layers.includes(layer); });
    for (const layer of beat.layers) if (!this.layers.has(layer)) this.layers.set(layer, { shown: 0, since: now + (this.from && !this.calm ? 700 : 100), on: true });
    if (beat.layers.some((l) => l.kind === 'moon') && !this.moons.length) {
      this.moons = Array.from({ length: PHASES }, (_, i) => { const c = document.createElement('canvas'); void drawMoon(c, 120, i * 360 / PHASES, false).then(() => { if (this.calm && this.beat) this.draw(performance.now()); }).catch(() => {}); return c; });
    }
  }

  start() {
    cancelAnimationFrame(this.frame);
    const tick = (now: number) => { this.frame = requestAnimationFrame(tick); if (!document.hidden) this.draw(now); };
    this.frame = requestAnimationFrame(tick);
  }
  stop() { cancelAnimationFrame(this.frame); }

  /** One finished picture, for a still. */
  still({ layers, ...beat }: Beat) { this.show({ ...beat, layers: layers.filter((l) => l.kind !== 'names') }, 0); this.layers.forEach((s) => { s.shown = 1; s.since = -20_000; }); this.began = -20_000; this.calm = true; this.draw(0); }

  private draw(now: number) {
    const { ctx, canvas, beat } = this;
    if (!beat) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const [w, h] = [canvas.clientWidth || canvas.width, canvas.clientHeight || canvas.height];
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const seconds = Math.max(0, (now - this.began) / 1000);
    const aim = beat.view(seconds);
    const t = this.from && !this.calm ? smooth(seconds / 1.8) : 1;
    const view: View = t < 1 && this.from ? { f: unit(blend(this.from.f, aim.f, t)), u: unit(blend(this.from.u, aim.u, t)), fov: Math.exp(Math.log(this.from.fov) * (1 - t) + Math.log(aim.fov) * t) } : aim;
    // The way up is kept square to the way ahead.
    const u = unit([0, 1, 2].map((i) => view.u[i] - view.f[i] * dot(view.u, view.f)) as Vec);
    this.last = { f: view.f, u, fov: view.fov };
    const right = cross(view.f, u);
    const wide = Math.min(w, h);
    const scale = wide / 2 / (2 * Math.tan(view.fov * RAD / 4));
    const [cx, cy] = [w / 2, h * this.middle];
    const at = (v: Vec): [number, number] | null => { const d = 1 + dot(view.f, v); return d < 0.25 ? null : [cx + 2 * dot(right, v) / d * scale, cy - 2 * dot(u, v) / d * scale]; };

    const step = Math.min(0.1, (now - this.before) / 1000);
    this.before = now;
    this.layers.forEach((s, layer) => {
      if (this.calm) s.shown = s.on ? 1 : 0;
      else if (!s.on) s.shown = Math.max(0, s.shown - step * 3);
      else if (now >= s.since) s.shown = Math.min(1, s.shown + step * 1.6);
      if (!s.on && !s.shown) this.layers.delete(layer);
    });
    const of = <K extends Layer['kind']>(kind: K) => [...this.layers].filter(([l]) => l.kind === kind).map(([l, s]) => ({ l: l as Extract<Layer, { kind: K }>, s, age: Math.max(0, (now - s.since) / 1000) }));

    for (const { l, s, age } of of('trails')) this.trails(at, scale, l.speed * (this.calm ? 9 : Math.min(age, 9)), s.shown);
    const limit = this.eyes?.faintest ?? Math.min(9, Math.max(4.4, 8.6 - Math.log2(view.fov / 5)));
    const scaleOf = this.eyes ? 5.2 : limit;
    for (const star of this.list) {
      if (star.mag > limit) break;
      const p = at(star.at);
      if (!p || p[0] < -8 || p[1] < -8 || p[0] > w + 8 || p[1] > h + 8) continue;
      const r = Math.min(7, Math.max(0.42, 0.62 * 1.42 ** (scaleOf - star.mag)));
      ctx.globalAlpha = Math.min(1, this.eyes ? 0.34 + Math.max(0, 7 - star.mag) * 0.22 : 0.4 + (limit - star.mag) * 0.3) * (r > 1.5 && !this.calm ? 0.88 + 0.12 * Math.sin(now / 420 + star.at[0] * 900) : 1);
      ctx.fillStyle = star.color;
      if (r < 0.9) { ctx.fillRect(p[0] - r, p[1] - r, r * 2, r * 2); continue; }
      ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill();
      if (r > 2.2) { ctx.globalAlpha *= 0.12; ctx.beginPath(); ctx.arc(p[0], p[1], r * 2.6, 0, 7); ctx.fill(); }
    }

    for (const { l, s, age } of of('ground')) this.ground(aim.zenith, view, at, w, h, (az) => l.height(az, this.calm ? 9 : age), s.shown);
    for (const { l, s } of of('glow')) for (const spot of l.stars) {
      const p = at(whereIs(spot));
      if (!p) continue;
      const g = ctx.createRadialGradient(...p, 0, ...p, 26);
      g.addColorStop(0, 'rgb(255 214 160 / 0.42)');
      g.addColorStop(1, 'rgb(255 214 160 / 0)');
      ctx.globalAlpha = s.shown;
      ctx.fillStyle = g;
      ctx.fillRect(p[0] - 26, p[1] - 26, 52, 52);
    }
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const { l, s, age } of of('lines')) {
      ctx.globalAlpha = s.shown;
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1.4;
      for (const line of l.joins) this.path(line.map((x) => at(whereIs(x))), this.calm ? 1 : smooth(age / 1.6), false);
    }
    for (const { l, s, age } of of('shape')) {
      ctx.globalAlpha = s.shown;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      for (const curve of l.curves) this.path(curve.map((x) => at(toward(x))), this.calm ? 1 : smooth(age / 2.2), true);
    }
    for (const { l, s, age } of of('arrow')) {
      const [a, b] = [at(whereIs(l.from)), at(whereIs(l.to))];
      if (!a || !b) continue;
      const k = this.calm ? 1 : smooth(age / 1.3);
      const tip = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      const way = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.globalAlpha = s.shown;
      ctx.strokeStyle = '#ff7466';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(tip[0], tip[1]);
      for (const side of [2.6, -2.6]) { ctx.moveTo(tip[0], tip[1]); ctx.lineTo(tip[0] + 13 * Math.cos(way + side), tip[1] + 13 * Math.sin(way + side)); }
      ctx.stroke();
    }
    for (const { l, s, age } of of('glide')) {
      const points = l.path.map((x) => at(toward(x))).filter((p) => p !== null);
      if (points.length < 2) continue;
      ctx.globalAlpha = s.shown * 0.55;
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([2, 6]);
      ctx.beginPath(); points.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.stroke();
      ctx.setLineDash([]);
      // It rests a moment at the end before coming round again.
      const k = this.calm ? 0.5 : Math.min(1, (age % (l.seconds + 1.2)) / l.seconds);
      const along = k * (points.length - 1);
      const i = Math.min(points.length - 2, Math.floor(along));
      const [x, y] = [points[i][0] + (points[i + 1][0] - points[i][0]) * (along - i), points[i][1] + (points[i + 1][1] - points[i][1]) * (along - i)];
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 20);
      glow.addColorStop(0, 'rgb(255 255 255 / 0.9)');
      glow.addColorStop(0.2, 'rgb(255 244 220 / 0.45)');
      glow.addColorStop(1, 'rgb(255 214 160 / 0)');
      ctx.globalAlpha = s.shown;
      ctx.fillStyle = glow;
      ctx.fillRect(x - 20, y - 20, 40, 40);
    }
    for (const { l, s, age } of of('figure')) {
      const p = at(whereIs(l.at));
      if (!p) continue;
      ctx.globalAlpha = s.shown;
      ctx.strokeStyle = INK;
      sketch(ctx, FIGURES[l.figure], p[0] + (l.shift?.[0] ?? 0) * wide, p[1] + (l.shift?.[1] ?? 0) * wide, l.degrees ? 2 * Math.tan(l.degrees * RAD / 4) * 2 * scale : l.size * wide, this.calm ? 1 : smooth(age / 1.8), l.turn);
    }
    for (const { l, s, age } of of('moon')) {
      const p = at(whereIs(l.at));
      const angle = ((l.phase(this.calm ? 0 : age) % 360) + 360) % 360;
      const moon = this.moons[Math.round(angle / 360 * PHASES) % PHASES];
      if (!p || !moon?.width) continue;
      const size = l.size * wide;
      ctx.globalAlpha = s.shown;
      ctx.drawImage(moon, p[0] + (l.shift?.[0] ?? 0) * wide - size / 2, p[1] + (l.shift?.[1] ?? 0) * wide - size / 2, size, size);
    }
    ctx.font = "500 16px 'Anek Latin Variable', 'Anek Devanagari Variable', sans-serif";
    ctx.textBaseline = 'middle';
    for (const { l, s } of of('names')) for (const [spot, text, side] of l.of) {
      const p = at(whereIs(spot));
      if (!p) continue;
      ctx.globalAlpha = s.shown;
      ctx.fillStyle = INK;
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 6;
      ctx.textAlign = side === 'left' ? 'right' : side ? 'center' : 'left';
      // A name never runs off the picture.
      const long = ctx.measureText(text).width;
      const x = side === 'left' ? Math.max(long + 8, p[0] - 13) : side ? p[0] : Math.min(w - long - 8, p[0] + 13);
      ctx.fillText(text, x, p[1] + (side === 'below' ? 25 : side === 'above' ? -22 : 1));
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
  }

  /** A line through some points, drawn as far as `done`. */
  private path(points: ([number, number] | null)[], done: number, curved: boolean) {
    const got = points.filter((p) => p !== null);
    if (got.length < 2 || got.length < points.length) return;
    const { ctx } = this;
    let long = 0;
    for (let i = 1; i < got.length; i += 1) long += Math.hypot(got[i][0] - got[i - 1][0], got[i][1] - got[i - 1][1]);
    ctx.setLineDash(done < 1 ? [long * done, long * 2] : []);
    ctx.beginPath();
    ctx.moveTo(...got[0]);
    for (let i = 1; i < got.length; i += 1) {
      if (!curved || i === got.length - 1) ctx.lineTo(...got[i]);
      else ctx.quadraticCurveTo(...got[i], (got[i][0] + got[i + 1][0]) / 2, (got[i][1] + got[i + 1][1]) / 2);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /** Stars seen from the north turn anticlockwise about the pole, each leaving a part of a circle. */
  private trails(at: (v: Vec) => [number, number] | null, scale: number, sweep: number, shown: number) {
    const pole = at([0, 0, 1]);
    if (!pole) return;
    const { ctx } = this;
    ctx.lineWidth = 1.3;
    for (const star of this.list) {
      if (star.mag > 5.2) break;
      if (star.at[2] < 0.3) continue;
      const p = at(star.at);
      if (!p) continue;
      const r = Math.hypot(p[0] - pole[0], p[1] - pole[1]);
      if (r > scale * 3) continue;
      const a = Math.atan2(p[1] - pole[1], p[0] - pole[0]);
      ctx.globalAlpha = shown * Math.min(0.85, 0.25 + (5.2 - star.mag) * 0.18);
      ctx.strokeStyle = star.color;
      ctx.beginPath(); ctx.arc(pole[0], pole[1], r, a, a + sweep * RAD); ctx.stroke();
    }
  }

  private ground(zenith: Vec | undefined, view: View, at: (v: Vec) => [number, number] | null, w: number, h: number, height: (az: number) => number, shown: number) {
    if (!zenith) return;
    const { ctx } = this;
    const north = unit([0, 1, 2].map((i) => (i === 2 ? 1 : 0) - zenith[i] * zenith[2]) as Vec);
    const east = cross(north, zenith);
    const facing = Math.atan2(dot(view.f, east), dot(view.f, north)) / RAD;
    const line: [number, number][] = [];
    for (let d = -100; d <= 100; d += 0.5) {
      const az = facing + d;
      const alt = height((az + 360) % 360);
      const p = at([0, 1, 2].map((i) => (north[i] * Math.cos(az * RAD) + east[i] * Math.sin(az * RAD)) * Math.cos(alt * RAD) + zenith[i] * Math.sin(alt * RAD)) as Vec);
      if (p) line.push(p);
    }
    if (line.length < 2) return;
    const top = Math.min(...line.map((p) => p[1]));
    ctx.globalAlpha = shown;
    const glow = ctx.createLinearGradient(0, top - h * 0.3, 0, top + h * 0.12);
    glow.addColorStop(0, 'rgb(70 84 140 / 0)');
    glow.addColorStop(1, 'rgb(96 104 156 / 0.38)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, top - h * 0.3, w, h);
    ctx.beginPath();
    ctx.moveTo(-20, h + 20);
    line.forEach((p) => ctx.lineTo(...p));
    ctx.lineTo(w + 20, h + 20);
    ctx.closePath();
    ctx.fillStyle = '#04060c';
    ctx.fill();
    ctx.strokeStyle = 'rgb(169 175 192 / 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    line.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.stroke();
  }
}

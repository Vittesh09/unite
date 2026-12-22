/**
 * The sky turning back from tonight to one night, ending as that night's poster.
 * A camera straight below a dome sees it exactly as the poster draws it, so the 3D sky settles into the print without a cut.
 */
import { horizonFrame } from '../astro/ephemeris';
import { asPoster, momentTime, type Moment } from '../pro/moments';
import { direction, dropFor, drawPoster, FONT, loadFonts, loadStars, STYLES } from '../pro/poster';
import { dot, fromRows, Program, scale, type Uniforms, type Vec3 } from '../render/gl';
import { POINT_FRAGMENT, POINT_VERTEX, TRAIL_FRAGMENT, TRAIL_STEPS, TRAIL_VERTEX } from '../render/rewind-shaders';
import { constellations } from '../sky/catalogue';

/** Seconds. The last stretch holds the finished picture. */
export const REWIND_LENGTH = 12.5;
const TURNS = 2;
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (t: number, from: number, to: number) => { const k = clamp((t - from) / (to - from)); return k * k * k * (k * (k * 6 - 15) + 10); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** How far the sky has still to turn, in radians, at the start. Going back in time it turns from west to east. */
export function turnFrom(now: Date, then: Date, place: Moment['place']): number {
  const sidereal = (d: Date) => { const { Z } = horizonFrame(d, place); return Math.atan2(Z[1], Z[0]); };
  const gap = ((sidereal(now) - sidereal(then)) % TAU + TAU) % TAU;
  return then <= now ? -(gap + TURNS * TAU) : TAU - gap + TURNS * TAU;
}

export interface Rewind { canvas: HTMLCanvasElement; draw(seconds: number): void; free(): void }

export async function makeRewind(moment: Moment, width: number, height: number, { from = new Date(), finish = (_: HTMLCanvasElement) => {} } = {}): Promise<Rewind> {
  const then = momentTime(moment);
  const poster = asPoster(moment);
  const ratio = height / width;
  const [data] = await Promise.all([loadStars(), loadFonts()]);
  const picture = document.createElement('canvas');
  await drawPoster(picture, width, poster, ratio);
  finish(picture);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const sky = document.createElement('canvas');
  sky.width = width;
  sky.height = height;
  const gl = sky.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) throw new Error('No 3D');
  const points = new Program(gl, POINT_VERTEX, POINT_FRAGMENT, ['aStar', 'aLook']);
  const trails = new Program(gl, TRAIL_VERTEX, TRAIL_FRAGMENT, ['aStar', 'aLook']);
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const count = bytes.length / 8;
  const bright = Array.from({ length: count }, (_, i) => i).filter((i) => bytes[i * 8 + 6] / 25 - 2 < 5.2);
  const some = new Uint8Array(bright.length * 8);
  bright.forEach((star, i) => some.set(bytes.subarray(star * 8, star * 8 + 8), i * 8));
  const [everyStar, brightStars] = ([[bytes, 0], [some, 1]] as const).map(([source, every]) => {
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, source, gl.STATIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, 8, 0);
    gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, true, 8, 6);
    [0, 1].forEach((at) => { gl.enableVertexAttribArray(at); gl.vertexAttribDivisor(at, every); });
    return vao;
  });

  const { N, E, Z } = horizonFrame(then, moment.place);
  const frame = fromRows(scale(E, -1), N, Z);
  const start = turnFrom(from, then, moment.place);
  const u = width / 100;
  const drop = dropFor(ratio);
  // East, north, up for each point of the lines, worked out once.
  const lines = constellations.flatMap((c) => c.lines).map((line) => Array.from({ length: line.length / 2 }, (_, i): Vec3 => {
    const v = direction(line[i * 2], line[i * 2 + 1]);
    return [-dot(v, E), dot(v, N), dot(v, Z)];
  }));
  const day = new Intl.DateTimeFormat('en-IN', { timeZone: moment.zone, day: 'numeric', month: 'long' });
  const year = new Intl.DateTimeFormat('en-IN', { timeZone: moment.zone, year: 'numeric' });

  const turned = (t: number) => ease(t, 0.5, 6.6);
  function camera(t: number) {
    const fall = ease(t, 5.7, 9.4);
    return {
      fall, tilt: mix(64 * RAD, 0, ease(t, 6.3, 9.4)), yaw: mix(-0.7, 0, ease(t, 0, 9.2)),
      // Out past the dome, so it is seen whole, then in to where the poster is drawn from.
      distance: mix(0.3, 1, fall) + 0.95 * Math.sin(Math.PI * fall), focal: mix(52, 40, fall) * u, lift: mix(ratio * 46, 50 + drop, fall) * u,
    };
  }
  type View = ReturnType<typeof camera>;
  function project([x, y, z]: Vec3, v: View) {
    const [cy, sy, ct, st] = [Math.cos(v.yaw), Math.sin(v.yaw), Math.cos(v.tilt), Math.sin(v.tilt)];
    const [px, py] = [cy * x - sy * y, sy * x + cy * y];
    const depth = v.distance + st * py + ct * z;
    return depth < 0.12 ? null : { x: width / 2 + px * v.focal / depth, y: v.lift - (ct * py - st * z) * v.focal / depth };
  }
  function path(shape: Vec3[], v: View) {
    let open = false;
    for (const p of shape) {
      const at = p[2] < 0 ? null : project(p, v);
      if (at) { if (open) ctx.lineTo(at.x, at.y); else ctx.moveTo(at.x, at.y); }
      open = !!at;
    }
  }
  const horizon = Array.from({ length: 181 }, (_, i): Vec3 => [Math.sin(i * 2 * RAD), Math.cos(i * 2 * RAD), 0]);
  const ticks = horizon.slice(1).map((p, i) => [scale(p, 1.022), scale(p, i % 5 === 4 ? 1.055 : 1.04)]);

  function draw(t: number) {
    const v = camera(t);
    const turn = start * (1 - turned(t));
    const uniforms: Uniforms = {
      uFrame: frame, uView: [width / 2, height / 2], uCentre: [0, height / 2 - v.lift], uTilt: v.tilt, uYaw: v.yaw, uDistance: v.distance,
      uFocal: v.focal, uTurn: turn, uDome: ease(t, 6.2, 7.6), uPixel: u, uSweep: start * (1 - turned(t - 0.13)) - turn,
    };
    gl!.viewport(0, 0, width, height);
    gl!.clearColor(0, 0, 0, 0);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.enable(gl!.BLEND);
    gl!.blendFunc(gl!.ONE, gl!.ONE);
    if (Math.abs(uniforms.uSweep as number) > 0.002) {
      trails.use(uniforms);
      gl!.bindVertexArray(brightStars);
      gl!.drawArraysInstanced(gl!.TRIANGLE_STRIP, 0, (TRAIL_STEPS + 1) * 2, bright.length);
    }
    points.use(uniforms);
    gl!.bindVertexArray(everyStar);
    gl!.drawArrays(gl!.POINTS, 0, count);

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = ease(t, 0, 0.7);
    ctx.drawImage(sky, 0, 0);

    // The sky has stopped on the night: its constellations and horizon come in.
    const drawn = ease(t, 6.2, 7.4);
    if (drawn > 0) {
      ctx.lineJoin = 'round';
      ctx.strokeStyle = STYLES.Midnight.line;
      ctx.globalAlpha = drawn;
      ctx.lineWidth = 0.13 * u;
      ctx.beginPath();
      lines.forEach((line) => path(line, v));
      ctx.stroke();
      ctx.strokeStyle = STYLES.Midnight.ink;
      ctx.lineWidth = 0.16 * u;
      ctx.beginPath();
      path(horizon, v);
      ctx.stroke();
      ctx.lineWidth = 0.09 * u;
      ctx.beginPath();
      ticks.forEach((tick) => path(tick, v));
      ctx.stroke();
    }

    // The calendar runs back with it.
    const calendar = ease(t, 0.2, 0.9) * (1 - ease(t, 8.4, 9.2));
    if (calendar > 0) {
      const shown = new Date(mix(from.getTime(), then.getTime(), turned(t)));
      const base = (drop + 107) * u;
      const shade = ctx.createLinearGradient(0, base - 30 * u, 0, base + 6 * u);
      shade.addColorStop(0, 'rgb(0 0 0 / 0)');
      shade.addColorStop(1, 'rgb(0 0 0 / 0.72)');
      ctx.globalAlpha = calendar;
      ctx.fillStyle = shade;
      ctx.fillRect(0, base - 30 * u, width, height);
      ctx.fillStyle = STYLES.Midnight.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `200 ${17 * u}px ${FONT}`;
      ctx.fillText(year.format(shown), width / 2, base);
      ctx.fillStyle = STYLES.Midnight.quiet;
      ctx.font = `400 ${4.2 * u}px ${FONT}`;
      ctx.fillText(day.format(shown), width / 2, base + 7 * u);
    }

    // The print opens out from overhead to the rim, then its words arrive.
    const opened = ease(t, 9, 10.7);
    if (opened > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(width / 2, (50 + drop) * u, opened * 46 * u, 0, TAU);
      ctx.globalAlpha = Math.min(1, opened * 4);
      ctx.clip();
      ctx.drawImage(picture, 0, 0);
      ctx.restore();
      ctx.globalAlpha = ease(t, 10.1, 11);
      ctx.drawImage(picture, 0, 0);
    }
    ctx.globalAlpha = 1;
  }

  return {
    canvas, draw,
    free() { gl!.getExtension('WEBGL_lose_context')?.loseContext(); [canvas, sky, picture].forEach((c) => { c.width = c.height = 0; }); },
  };
}

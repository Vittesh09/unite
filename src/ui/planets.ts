/** Planets that drift across the welcome page for Explore. Sizes and distances are for looks, not to scale. */
import { h } from '../lib/dom';
import { bindTexture, cross, fromRows, loadTexture, normalize, Program, type Vec3 } from '../render/gl';
import { PLANET_FRAGMENT, PLANET_VERTEX } from '../render/planet-shader';

const RAD = Math.PI / 180;
/** From the right, so that what comes in from the left comes in lit. */
const SUN = normalize([0.62, 0.38, 0.56]);

interface Planet {
  name: string; kind: number; cell: number[]; air: Vec3;
  /** Degrees: how far its axis leans, and how much of its top shows. */
  tilt: number; lean: number;
  /** Where its turn begins, and how fast it turns, in radians. */
  start: number; turn: number;
  /** In pixels on a phone 393 wide: size, height above or below the middle, where it starts and how far it goes each second. */
  size: number; y: number; from: number; speed: number;
  dim: number;
}
/** Those far off come first, so the near ones pass in front of them. */
const PLANETS: Planet[] = [
  { name: 'mars', kind: 0, cell: [2, 0], air: [0.42, 0.24, 0.16], tilt: 20, lean: 6, start: -0.5, turn: 0.07, size: 17, y: -158, from: 62, speed: 11, dim: 0.62 },
  { name: 'neptune', kind: 5, cell: [2, 1], air: [0.2, 0.42, 0.85], tilt: 26, lean: 8, start: -0.35, turn: 0.07, size: 23, y: 158, from: 226, speed: 8, dim: 0.6 },
  { name: 'saturn', kind: 4, cell: [0, 0], air: [0.2, 0.17, 0.11], tilt: 17, lean: 17, start: 0, turn: 0.1, size: 64, y: 18, from: -400, speed: 34, dim: 1 },
  { name: 'jupiter', kind: 1, cell: [3, 1], air: [0.3, 0.24, 0.18], tilt: 3, lean: 5, start: 0.15, turn: 0.1, size: 116, y: -4, from: -112, speed: 34, dim: 1 },
];
const reachOf = (p: Planet) => (p.kind === 4 ? 2.45 : 1.3);

/** Rows of the turn that takes a point on the screen to a point on the planet. */
function pose(p: Planet, seconds: number) {
  const [lean, tilt, yaw] = [p.lean * RAD, p.tilt * RAD, p.start + seconds * p.turn];
  const axis: Vec3 = [Math.sin(tilt), Math.cos(tilt) * Math.cos(lean), Math.cos(tilt) * Math.sin(lean)];
  // Two directions across the axis, turned with the day.
  const side = normalize([Math.cos(tilt), -Math.sin(tilt) * Math.cos(lean), -Math.sin(tilt) * Math.sin(lean)]);
  const front = cross(side, axis);
  const mix = (a: number, b: number): Vec3 => [side[0] * a + front[0] * b, side[1] * a + front[1] * b, side[2] * a + front[2] * b];
  return fromRows(mix(Math.cos(yaw), -Math.sin(yaw)), axis, mix(Math.sin(yaw), Math.cos(yaw)));
}

/** Where a planet is after so many seconds, from its middle to the left edge. Once gone it comes round again. */
export function placeOf(from: number, speed: number, far: number, width: number, unit: number, seconds: number): number {
  const x = (from + speed * seconds) * unit;
  if (x <= width + far) return x;
  // Long enough for the largest to be out of sight before it returns, and the same for all, so they keep their distance.
  const round = Math.max(width + 2 * far, 820 * unit);
  return ((x + far) % round) - far;
}

/** `onReady` is called once their pictures have loaded. */
export function planets(onReady = () => {}) {
  const el = h('div', { class: 'tour-planets', 'aria-hidden': 'true' });
  const items = PLANETS.map((p) => ({ p, canvas: h('canvas', {}), painted: -1e3 }));
  el.append(...items.map((i) => i.canvas));
  const work = document.createElement('canvas');
  let gl: WebGL2RenderingContext | null = null;
  let program: Program;
  let atlas: WebGLTexture;
  let jupiter: WebGLTexture;
  let ready = false;
  let [unit, width] = [1, 393];
  /** Seconds between two paintings of one planet. They turn so slowly that this is not seen. */
  let pause = 0;
  let next = 0;
  let count = 0;

  /** A photo instead, on a phone that can't draw them. */
  function plain({ p, canvas }: (typeof items)[number]) {
    const photo = new Image();
    photo.onload = () => {
      const side = canvas.width;
      const wide = (p.kind === 4 ? 2.27 : 1) / reachOf(p) * side;
      const tall = wide * photo.height / photo.width;
      const ink = canvas.getContext('2d')!;
      ink.globalAlpha = p.dim;
      ink.drawImage(photo, (side - wide) / 2, (side - tall) / 2, wide, tall);
      onReady();
    };
    photo.src = `images/${p.name}.webp`;
  }

  let begun = false;
  function prepare() {
    if (begun) return;
    begun = true;
    gl = work.getContext('webgl2', { alpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) { items.forEach(plain); return; }
    program = new Program(gl, PLANET_VERTEX, PLANET_FRAGMENT);
    let waiting = 2;
    const loaded = () => { if (--waiting) return; ready = true; warm(); onReady(); };
    atlas = loadTexture(gl, 'sky/planets.webp', loaded, { mipmaps: false });
    jupiter = loadTexture(gl, 'sky/jupiter-map.webp', loaded, { maxWidth: 1024, mipmaps: false });
    gl.bindVertexArray(gl.createVertexArray());
  }

  /** Paints each once ahead of time, a little apart, because the first use of a shader is slow. */
  function warm() { items.forEach((item, i) => window.setTimeout(() => { if (item.painted < 0) paint(item, 0); }, i * 60)); }

  function paint(item: (typeof items)[number], seconds: number) {
    const { p, canvas } = item;
    const size = canvas.width;
    if (!gl || !size || gl.isContextLost()) return;
    if (work.width !== size) work.width = work.height = size;
    gl.viewport(0, 0, size, size);
    bindTexture(gl, 0, atlas);
    bindTexture(gl, 1, jupiter);
    program.use({
      uReach: reachOf(p), uKind: p.kind, uCell: p.cell, uPixel: 2.4 * reachOf(p) / size, uDim: p.dim, uAir: p.air, uSun: SUN,
      uSpin: pose(p, seconds), uAtlas: 0, uMap: 1,
    });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const ink = canvas.getContext('2d')!;
    ink.clearRect(0, 0, size, size);
    ink.drawImage(work, 0, 0);
    item.painted = seconds;
  }

  return {
    el, prepare,
    /** `scale` is how much larger than on the drawing board everything is. */
    fit(middle: number, scale: number, wide: number) {
      [unit, width] = [scale, wide];
      const ratio = Math.min(devicePixelRatio || 1, 2);
      items.forEach((i) => {
        const side = 2 * i.p.size * reachOf(i.p) * unit;
        const px = Math.round(side * ratio);
        if (i.canvas.width !== px) { i.canvas.width = i.canvas.height = px; i.painted = -1e3; }
        i.canvas.style.width = i.canvas.style.height = `${side}px`;
        i.canvas.style.top = `${middle + i.p.y * unit - side / 2}px`;
      });
    },
    show(seconds: number) {
      if (gl && ready) {
        // At most one is painted anew in a frame. Moving them costs next to nothing.
        const seen = items.filter((i) => i.canvas.style.visibility !== 'hidden' || i.painted < 0);
        const fresh = seen.find((i) => i.painted < 0);
        const due = fresh ?? (seconds >= next ? seen.sort((a, b) => a.painted - b.painted)[0] : null);
        if (due) {
          const start = performance.now();
          paint(due, seconds);
          // A slow phone paints them less often. Asking how long it took holds things up, so that is done now and then.
          if (!fresh && (count++) % 24 === 0) {
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
            const took = performance.now() - start;
            // On one without real graphics they only move, and don't turn.
            pause = took > 100 ? 1e6 : took > 6 ? took / 40 : 0;
          }
          next = seconds + pause;
        }
      }
      items.forEach(({ p, canvas }) => {
        const far = p.size * reachOf(p) * unit;
        const x = placeOf(p.from, p.speed, far, width, unit, seconds);
        canvas.style.visibility = x < -far || x > width + far ? 'hidden' : '';
        canvas.style.transform = `translate3d(${(x - far).toFixed(2)}px, 0, 0)`;
      });
    },
    release() { gl?.getExtension('WEBGL_lose_context')?.loseContext(); gl = null; begun = true; },
  };
}

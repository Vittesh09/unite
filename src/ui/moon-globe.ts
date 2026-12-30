import { moonPose, moonUniforms } from '../astro/moon';
import { moonInfo } from '../astro/ephemeris';
import { h } from '../lib/dom';
import { opened } from '../lib/opened';
import { bindTexture, cross, dot, loadTexture, normalize, Program, scale, add, type Vec3 } from '../render/gl';
import { MOON_GLSL } from '../render/moon-shader';
import { drawMoon } from './moon-disc';

const VERTEX = `
out vec2 vAt;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vAt = corner * 1.02;
  gl_Position = vec4(corner, 0.0, 1.0);
}`;
const FRAGMENT = `
in vec2 vAt;
out vec4 color;
uniform float uPixel;
${MOON_GLSL}
void main() { color = moon(vAt, uPixel); }`;

export interface MoonGlobe {
  el: HTMLElement;
  /** Show the Moon as it is at `date`, upside down when seen from the southern hemisphere. */
  show(date: Date, southern: boolean): void;
  /** Turn the globe by hand, in degrees, with the Sun behind the viewer. */
  turn(yaw: number, pitch: number): void;
}

/** How wide the map may be, tried in this order. The smaller one takes the way Explore's Moon does. */
const WIDTHS = [4096, 2048];
/** On a Redmi with a WebView from before 100 the large map stayed black, while Explore's smaller one showed. */
export const firstWidth = (agent: string) => (Number(/Chrome\/(\d+)/.exec(agent)?.[1] ?? 999) < 100 ? 1 : 0);

/** What became of the Moon on this phone, for the test app's settings. */
export const moonReport: string[] = [];

/** Lit straight from the front, so anything dark means the map never arrived. */
const FULL = moonUniforms({ toEarth: [1, 0, 0], toSun: [1, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, [0, 1, 0], [0, 0, 1], [1, 0, 0]);

/** Holds a WebGL context, and phones allow only a few, so keep and reuse what this returns. */
export function moonGlobe(onReady = () => {}): MoonGlobe {
  const canvas = h('canvas', {});
  /** A flat picture of tonight's Moon, for when the globe can't be drawn. */
  const still = h('canvas', { hidden: true });
  const el = h('div', { class: 'moon-globe' }, canvas, still);
  let gl: WebGL2RenderingContext | null = null;
  let program: Program;
  let map: WebGLTexture;
  let uniforms: ReturnType<typeof moonUniforms> | null = null;
  let phase = { angle: 180, southern: false };
  let queued = false;
  let ready = false;
  let flat = false;
  let drawing = false;
  let width = firstWidth(navigator.userAgent);

  const appear = () => { ready = true; el.classList.add('is-ready'); onReady(); };

  const goFlat = (on: boolean) => {
    flat = on;
    still.hidden = !on;
    canvas.hidden = on;
    draw();
  };
  const giveUp = (why: string) => {
    moonReport.push(why, 'picture');
    goFlat(true);
  };

  /** Whether the map can really be seen on the globe. A phone short of graphics memory gives a black ball and no error. */
  const works = () => {
    if (!gl || gl.isContextLost()) return false;
    const side = 64;
    const spots = new Uint8Array(16 * 16 * 4);
    if (canvas.width < side) canvas.width = canvas.height = side;
    gl.viewport(0, 0, side, side);
    bindTexture(gl, 0, map);
    program.use({ ...FULL, uMap: 0, uPixel: 2.6 / side });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.readPixels(24, 24, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, spots);
    return spots.some((value, i) => i % 4 !== 3 && value > 24);
  };
  const loadMap = () => {
    if (!gl) return;
    const from = gl;
    const next = (why: string) => {
      if (from.isContextLost()) return;
      moonReport.push(`${WIDTHS[width]} ${why}`);
      from.deleteTexture(map);
      width += 1;
      if (width < WIDTHS.length) loadMap(); else giveUp('no map');
    };
    map = loadTexture(gl, 'images/moon-map.webp', () => {
      if (!works()) { next('black'); return; }
      moonReport.push(`${WIDTHS[width]} fine`);
      if (flat) goFlat(false);
      paint();
      appear();
    }, { maxWidth: WIDTHS[width], onFail: () => next('failed') });
  };
  const setUp = () => {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) { giveUp('no 3D'); return; }
    try {
      program = new Program(gl, VERTEX, FRAGMENT);
      loadMap();
    } catch { giveUp('no shader'); }
  };
  const paintStill = () => {
    if (drawing || !el.clientWidth) return;
    drawing = true;
    const { angle, southern } = phase;
    void drawMoon(still, el.clientWidth, angle, southern).then(() => {
      drawing = false;
      if (!ready) appear();
      if (angle !== phase.angle || southern !== phase.southern) draw();
    }, () => { drawing = false; onReady(); });
  };
  const paint = () => {
    queued = false;
    if (flat) { paintStill(); return; }
    if (!gl || !uniforms || !el.clientWidth || gl.isContextLost()) return;
    const size = Math.round(el.clientWidth * Math.min(devicePixelRatio || 1, 3));
    if (canvas.width !== size) canvas.width = canvas.height = size;
    gl.viewport(0, 0, size, size);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    bindTexture(gl, 0, map);
    program.use({ ...uniforms, uMap: 0, uPixel: 2.6 / size });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  const draw = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(paint);
  };
  // Starting WebGL can hold up the page, so let the words appear first.
  requestAnimationFrame(() => setTimeout(() => { setUp(); draw(); }));
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    moonReport.push('lost');
    // Too much for this phone, so it comes back with the smaller map. Until then there is the picture.
    width = WIDTHS.length - 1;
    goFlat(true);
  });
  canvas.addEventListener('webglcontextrestored', () => { setUp(); draw(); });
  new ResizeObserver(draw).observe(el);
  // The opening takes a lot of graphics memory, and the map can go missing under it.
  void opened.then(() => setTimeout(() => {
    if (!ready || flat || !gl || gl.isContextLost()) return;
    if (!works()) { moonReport.push('black later'); width = WIDTHS.length - 1; gl.deleteTexture(map); loadMap(); }
    paint();
  }, 1000));

  return {
    el,
    show(date, southern) {
      const pose = moonPose(date);
      const flip = southern ? -1 : 1;
      const north: Vec3 = [0, 0, 1];
      const up = scale(normalize(add(north, scale(pose.toEarth, -dot(north, pose.toEarth)))), flip);
      uniforms = moonUniforms(pose, cross(up, pose.toEarth), up, pose.toEarth);
      phase = { angle: moonInfo(date).angle, southern };
      draw();
    },
    turn(yaw, pitch) {
      const [a, b] = [yaw * Math.PI / 180, pitch * Math.PI / 180];
      const towards: Vec3 = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)];
      const right: Vec3 = [-Math.sin(a), Math.cos(a), 0];
      const light = normalize(add(towards, add(scale(right, -0.75), scale(cross(towards, right), 0.3))));
      uniforms = moonUniforms({ toEarth: towards, toSun: light, axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }, right, cross(towards, right), towards);
      draw();
    },
  };
}

import { moonPose, moonUniforms } from '../astro/moon';
import { h } from '../lib/dom';
import { bindTexture, cross, dot, loadTexture, normalize, Program, scale, add, type Vec3 } from '../render/gl';
import { MOON_GLSL } from '../render/moon-shader';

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
  el: HTMLCanvasElement;
  /** Show the Moon as it is at `date`, upside down when seen from the southern hemisphere. */
  show(date: Date, southern: boolean): void;
  /** Turn the globe by hand, in degrees, with the Sun behind the viewer. */
  turn(yaw: number, pitch: number): void;
}

/** Holds a WebGL context, and phones allow only a few, so keep and reuse what this returns. */
export function moonGlobe(onReady = () => {}): MoonGlobe {
  const el = h('canvas', { class: 'moon-globe' });
  let gl: WebGL2RenderingContext | null = null;
  let program: Program;
  let map: WebGLTexture;
  let uniforms: ReturnType<typeof moonUniforms> | null = null;
  let queued = false;

  const setUp = () => {
    gl = el.getContext('webgl2', { alpha: true, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return;
    program = new Program(gl, VERTEX, FRAGMENT);
    map = loadTexture(gl, 'images/moon-map.webp', () => { el.classList.add('is-ready'); paint(); onReady(); });
  };
  const paint = () => {
    queued = false;
    if (!gl || !uniforms || !el.clientWidth || gl.isContextLost()) return;
    const size = Math.round(el.clientWidth * Math.min(devicePixelRatio || 1, 3));
    if (el.width !== size) el.width = el.height = size;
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
  el.addEventListener('webglcontextlost', (event) => event.preventDefault());
  el.addEventListener('webglcontextrestored', () => { setUp(); draw(); });
  new ResizeObserver(draw).observe(el);

  return {
    el,
    show(date, southern) {
      const pose = moonPose(date);
      const flip = southern ? -1 : 1;
      const north: Vec3 = [0, 0, 1];
      const up = scale(normalize(add(north, scale(pose.toEarth, -dot(north, pose.toEarth)))), flip);
      uniforms = moonUniforms(pose, cross(up, pose.toEarth), up, pose.toEarth);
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

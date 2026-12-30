/** What every live view in Explore's Exotic tab shares: the real stars behind it, a soft glow, turning with a finger, and letting go of the graphics after. */
import { h } from '../lib/dom';
import { loadStars } from '../pro/poster';
import { bindTexture, dot, loadTexture, Program, type Uniforms, type Vec3 } from '../render/gl';
import { FINISH_FRAGMENT, SCREEN_VERTEX, STAR_FRAGMENT } from '../render/live-shaders';

/** J2000 equatorial to galactic. */
const GALAXY: Vec3[] = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]];
const GRAIN = 512;

/** Cloudy streaks that repeat in both directions. */
export function gasPattern(size = GRAIN): Uint8Array {
  const random = (x: number, y: number, o: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(o, 1442695040); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) & 0xffff) / 0xffff; };
  const sum = new Float32Array(size * size);
  const layer = (fx: number, fy: number, o: number, weight: number, ridge: boolean) => {
    const grid = new Float32Array(fx * fy);
    for (let y = 0; y < fy; y += 1) for (let x = 0; x < fx; x += 1) grid[y * fx + x] = random(x, y, o);
    for (let y = 0; y < size; y += 1) {
      const v = y / size * fy; const j = Math.floor(v); let b = v - j; b = b * b * (3 - 2 * b);
      const [r0, r1] = [j * fx, ((j + 1) % fy) * fx];
      for (let x = 0; x < size; x += 1) {
        const u = x / size * fx; const i = Math.floor(u); let a = u - i; a = a * a * (3 - 2 * a);
        const i1 = (i + 1) % fx;
        const n = (grid[r0 + i] * (1 - a) + grid[r0 + i1] * a) * (1 - b) + (grid[r1 + i] * (1 - a) + grid[r1 + i1] * a) * b;
        sum[y * size + x] += weight * (ridge ? 1 - Math.abs(2 * n - 1) : n);
      }
    }
  };
  const soft = [0, 1, 2, 3, 4, 5].map((o) => 0.62 ** o);
  const ridges = [0, 1, 2, 3].map((o) => 0.55 ** o);
  const total = (list: number[]) => list.reduce((a, b) => a + b, 0);
  soft.forEach((w, o) => layer(9 << o, 9 << o, o, 0.6 * w / total(soft), false));
  ridges.forEach((w, o) => layer(7 << o, 16 << o, 20 + o, 0.4 * w / total(ridges), true));
  return Uint8Array.from(sum, (v) => Math.max(0, Math.min(255, Math.round(v * 255))));
}
let pattern: Uint8Array | null = null;


export abstract class LiveView {
  readonly el: HTMLElement;
  protected gl: WebGL2RenderingContext | null;
  protected time = 100;
  protected turn = 0;
  protected tilt = 0;
  protected glow = 0;
  protected calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  private canvas = h('canvas', { 'aria-hidden': 'true' });
  private main?: Program;
  private dots!: Program;
  private finish!: Program;
  private textures!: { milky: WebGLTexture; gas: WebGLTexture; picture: WebGLTexture };
  private frameBuffer!: WebGLFramebuffer;
  private empty!: WebGLVertexArrayObject;
  private array: WebGLVertexArrayObject | null = null;
  private count = 0;
  private running = 0;
  private last = 0;
  private speed = 0;
  private held = false;
  private slow = 0;
  private size = [0, 0];

  /** Its own shaders, how fast its time and its turn run, how far it can be tipped, and how finely to draw it. `detail` falls on a phone that can't keep up. */
  constructor(name: string, private shaders: { fragment: string; stars: string; copies: number }, private pace: { time: number; turn: number; tilt: [number, number] }, private ready: () => void = () => {}, private detail = 1) {
    this.el = h('div', { class: 'cosmos live', tabindex: '0', role: 'img', 'aria-label': `${name} in 3D. Drag, or use the arrow keys, to turn it.` }, this.canvas, h('div', { class: 'sky-red' }));
    this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    this.canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    this.canvas.addEventListener('webglcontextrestored', () => this.setUp());
    this.listen();
  }
  /** False on a phone without the graphics for it. */
  get works() { return !!this.gl; }

  protected texture(format: number, width: number, height: number, layout: number, type: number, data: ArrayBufferView | null, smooth: boolean, wrap = false) {
    const gl = this.gl!;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, width, height, 0, layout, type, data);
    const filter = smooth ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return texture;
  }

  protected setUp() {
    const gl = this.gl!;
    this.main = new Program(gl, SCREEN_VERTEX, this.shaders.fragment);
    this.dots = new Program(gl, this.shaders.stars, STAR_FRAGMENT, ['aStar', 'aTint']);
    this.finish = new Program(gl, SCREEN_VERTEX, FINISH_FRAGMENT);
    this.empty = gl.createVertexArray()!;
    pattern ??= gasPattern();
    const gas = this.texture(gl.R8, GRAIN, GRAIN, gl.RED, gl.UNSIGNED_BYTE, pattern, true, true);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.textures = { gas, milky: loadTexture(gl, 'images/milky-way.webp', () => this.ready(), { mipmaps: false }), picture: gl.createTexture()! };
    this.frameBuffer = gl.createFramebuffer()!;
    this.size = [0, 0];
    this.array = null;
    void loadStars().then((data) => this.placeStars(data)).catch(() => {});
  }

  private placeStars(data: DataView) {
    const { gl } = this;
    if (!gl || gl.isContextLost()) return;
    const list: number[] = [];
    for (let i = 0; i < data.byteLength; i += 8) {
      const mag = data.getUint8(i + 6) / 25 - 2;
      // Brightest first, and past this they are lost against the Milky Way.
      if (mag > 7) break;
      const v = [0, 2, 4].map((o) => data.getInt16(i + o, true) / 32767) as Vec3;
      const bv = data.getUint8(i + 7) / 100 - 0.5;
      list.push(...GALAXY.map((row) => dot(row, v)), mag, ...(bv > 1.1 ? [1, 0.8, 0.62] : bv > 0.5 ? [1, 0.94, 0.86] : [0.84, 0.91, 1]));
    }
    this.count = list.length / 7;
    this.array = gl.createVertexArray()!;
    gl.bindVertexArray(this.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.STATIC_DRAW);
    [[4, 0], [3, 16]].forEach(([n, from], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, from); });
    gl.bindVertexArray(null);
  }

  start() {
    if (this.running || !this.gl) return;
    if (!this.main) this.setUp();
    this.last = performance.now();
    this.running = requestAnimationFrame(this.frame);
  }
  stop() { cancelAnimationFrame(this.running); this.running = 0; }
  /** Phones allow only a few of these at once. */
  release() { this.stop(); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.gl = null; }

  private turnBy(dx: number, dy: number) {
    this.turn -= dx * 0.3;
    const [low, high] = this.pace.tilt;
    this.tilt = Math.max(low, Math.min(high, this.tilt - dy * 0.25));
  }
  private listen() {
    const { el } = this;
    let [x, y] = [0, 0];
    el.addEventListener('pointerdown', (event) => { [x, y] = [event.clientX, event.clientY]; this.held = true; this.speed = 0; el.setPointerCapture(event.pointerId); });
    el.addEventListener('pointermove', (event) => {
      if (!el.hasPointerCapture(event.pointerId)) return;
      const dx = event.clientX - x;
      this.turnBy(dx, event.clientY - y);
      this.speed = this.speed * 0.6 - dx * 0.3 * 60 * 0.4;
      [x, y] = [event.clientX, event.clientY];
    });
    const release = () => { this.held = false; };
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('keydown', (event) => {
      const by = { ArrowLeft: [-30, 0], ArrowRight: [30, 0], ArrowUp: [0, -30], ArrowDown: [0, 30] }[event.key];
      if (by) { event.preventDefault(); this.turnBy(by[0], by[1]); }
    });
  }

  private frame = (now: number) => {
    this.running = requestAnimationFrame(this.frame);
    const passed = (now - this.last) / 1000;
    const seconds = Math.min(0.05, Math.max(0, passed));
    this.last = now;
    // Several slow frames in a row: draw fewer pixels.
    this.slow = passed > 0.026 && passed < 0.4 ? this.slow + 1 : Math.max(0, this.slow - 2);
    if (this.slow > 24 && this.detail > 0.4) { this.detail *= 0.8; this.slow = 0; }
    if (!this.calm.matches) {
      this.time += seconds * this.pace.time;
      if (!this.held) { this.turn += (this.pace.turn + this.speed) * seconds; this.speed *= Math.exp(-seconds * 2.6); }
    }
    // It lights up as it arrives.
    this.glow += (1 - this.glow) * Math.min(1, seconds * 1.6);
    this.paint();
  };

  /** What the shaders need to know, for a picture so many pixels wide and high. Textures from 4 up are its own. */
  protected abstract look(width: number, height: number): Uniforms;
  /** Anything drawn in light over the picture. */
  protected over(_uniforms: Uniforms) {}

  private paint() {
    const { gl, canvas, textures } = this;
    const [width, height] = [this.el.clientWidth, this.el.clientHeight];
    if (!gl || gl.isContextLost() || !width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2) * this.detail;
    const [w, t] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (this.size[0] !== w || this.size[1] !== t) {
      this.size = [canvas.width, canvas.height] = [w, t];
      gl.bindTexture(gl.TEXTURE_2D, textures.picture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, t, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.frameBuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textures.picture, 0);
    }
    const uniforms: Uniforms = { uMilky: 2, uGas: 3, uSize: [w, t], uTime: this.time, uGlow: this.glow, uPoint: ratio, ...this.look(w, t) };
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frameBuffer);
    gl.viewport(0, 0, w, t);
    gl.disable(gl.BLEND);
    bindTexture(gl, 2, textures.milky);
    bindTexture(gl, 3, textures.gas);
    gl.bindVertexArray(this.empty);
    this.main!.use(uniforms);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    if (this.array) {
      // What lies in front hides the stars too.
      gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
      gl.bindVertexArray(this.array);
      this.dots.use(uniforms);
      gl.drawArraysInstanced(gl.POINTS, 0, this.count, this.shaders.copies);
    }
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.bindVertexArray(this.empty);
    this.over(uniforms);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    bindTexture(gl, 0, textures.picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindVertexArray(this.empty);
    this.finish.use({ uPicture: 0, uSize: [w, t] });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

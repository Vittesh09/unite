/** Draws the live sky with WebGL and labels it on a 2D canvas above. */
import {
  BODY_NAMES, bodyMagnitude, bodyState, galileanMoons, horizonFrame, moonInfo, planetPole, saturnTilt,
  type BodyName, type BodyState, type Direction, type Equatorial, type LatLon,
} from '../astro/ephemeris';
import { moonPose, moonUniforms, type MoonPose } from '../astro/moon';
import { h } from '../lib/dom';
import { compassShort } from '../lib/format';
import type { Layers } from '../lib/store';
import { atmosphereAt, limitingMagnitude } from '../render/atmosphere';
import { bindTexture, cross, dot, fromRows, loadTexture, normalize, Program, scale, add, type Uniforms, type Vec3 } from '../render/gl';
import * as shader from '../render/sky-shaders';
import { MIN_FOV, SkyCamera, toDirection, toVector, type Point } from '../render/sky-camera';
import { bodies, constellations, deepSky, namedStars, satelliteObjects, unnamedStar, type SkyObject } from './catalogue';
import { isStation, stateOf } from '../space/satellites';

const RAD = Math.PI / 180;
const STAR_BYTES = 8;
/** J2000 equatorial to galactic. */
const GALAXY: [Vec3, Vec3, Vec3] = [
  [-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762],
];
const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** B−V colour of each body when it is only a point of light. */
const TINT: Record<BodyName, number> = { Sun: 0.6, Moon: 0.6, Mercury: 0.8, Venus: 0.5, Mars: 1.5, Jupiter: 0.75, Saturn: 0.95, Uranus: 0.1, Neptune: -0.1 };
const ATLAS: BodyName[] = ['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
/** Rings reach 2.27 times the globe's radius. */
const SATURN_RINGS = 2.27;
const TAP_RADIUS = 30;

const equatorialVector = ({ ra, dec }: Equatorial): Vec3 =>
  [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];

interface Body extends BodyState { object: SkyObject; eq: Vec3; mag: number }
interface LineSet { buffer: WebGLBuffer; count: number; vao: WebGLVertexArrayObject }
interface Label { text: string; at: Point; dx: number; font: string; color: string; object?: SkyObject; force?: boolean; letterSpacing?: string; alpha?: number }
interface Flight { from: Direction & { fov: number }; to: Direction & { fov: number }; start: number; ms: number }

const constellationVectors = constellations.map((c) => equatorialVector(c));
const nameVectors = constellations.map((c) => equatorialVector(c.label));
const starVectors = namedStars.map((s) => equatorialVector(s));
const deepSkyVectors = deepSky.map((d) => equatorialVector(d));

export class SkyView {
  readonly el: HTMLElement;
  readonly camera = new SkyCamera();
  readonly canvas: HTMLCanvasElement;
  private labels: HTMLCanvasElement;
  private ink: CanvasRenderingContext2D;
  private gl: WebGL2RenderingContext;
  private programs!: Record<'sky' | 'star' | 'line' | 'moon' | 'planet' | 'saturn' | 'sun' | 'patch' | 'ground' | 'figure', Program>;
  private textures!: Record<'milky' | 'moon' | 'planets', WebGLTexture>;
  private starArray!: WebGLVertexArrayObject;
  private pointArray!: WebGLVertexArrayObject;
  private pointBuffer!: WebGLBuffer;
  private emptyArray!: WebGLVertexArrayObject;
  private lines!: Record<'constellations' | 'equator' | 'ecliptic' | 'altaz' | 'horizon', LineSet>;
  private figureData: ArrayBuffer | null = null;
  private figureArray!: WebGLVertexArrayObject;
  private figureCount = 0;
  private video: HTMLVideoElement | null = null;
  private starData: ArrayBuffer | null = null;
  private starCount = 0;

  private date = new Date();
  private layers!: Layers;
  private axes: [Vec3, Vec3, Vec3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  private sky: Body[] = [];
  private craft: { object: SkyObject; eq: Vec3; sunlit: boolean }[] = [];
  private finder: number | null = null;
  private moon!: MoonPose;
  private moonLit = 0;
  private magnitudes: { hour: number; values: number[] } = { hour: NaN, values: [] };
  private selected: SkyObject | null = null;
  private following = false;
  private groundShown = 1;
  /** Brightness of each constellation, easing towards the one nearest the centre. */
  private focus = new Float32Array(90).fill(0.2);

  private running = 0;
  private dirty = true;
  private lastFrame = 0;
  /** Where the page has words of its own, so no name is written under them. */
  keepClear = { x: 0, y: 0, w: 0, h: 0 };
  private lastPaint = 0;
  private flight: Flight | null = null;
  private glide = { az: 0, alt: 0 };
  private tapTargets: { x: number; y: number; w: number; h: number; object: SkyObject }[] = [];
  private calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  onSelect: (object: SkyObject | null) => void = () => {};
  /** Two taps in one place. Answers false when it had nothing to bring closer. */
  onZoom: () => boolean = () => false;
  /** Whether something is being looked at from near. A single tap then waits, in case it is the first of two. */
  isClose: () => boolean = () => false;
  /** The person took hold of the sky. */
  onGrab: () => void = () => {};

  constructor() {
    this.canvas = h('canvas', { class: 'sky-canvas', tabindex: '0', role: 'application', 'aria-label': 'Sky map. Drag to look around and pinch to zoom, or use the arrow, plus and minus keys.' });
    this.labels = h('canvas', { class: 'sky-labels', 'aria-hidden': 'true' });
    this.el = h('div', { class: 'sky-view' }, this.canvas, this.labels, h('div', { class: 'sky-red' }));
    this.ink = this.labels.getContext('2d')!;
    const gl = this.canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This device cannot draw the sky map.');
    this.gl = gl;
    this.setUp();
    void this.loadStars();
    void fetch('sky/figures.bin').then((r) => r.arrayBuffer()).then((data) => { this.figureData = data; this.uploadFigures(); }).catch(() => {});
    this.listen();
    this.canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    this.canvas.addEventListener('webglcontextrestored', () => { this.setUp(); this.uploadStars(); this.uploadFigures(); });
    new ResizeObserver(() => { this.dirty = true; }).observe(this.el);
  }

  /* Setting up */

  private setUp() {
    const { gl } = this;
    const { FULLSCREEN_VERTEX: full, SPRITE_VERTEX: sprite } = shader;
    this.programs = {
      sky: new Program(gl, full, shader.SKY_FRAGMENT),
      star: new Program(gl, shader.STAR_VERTEX, shader.STAR_FRAGMENT, ['aAt', 'aLook']),
      line: new Program(gl, shader.LINE_VERTEX, shader.LINE_FRAGMENT, ['aFrom', 'aTo', 'aGroup']),
      moon: new Program(gl, sprite, shader.MOON_FRAGMENT),
      planet: new Program(gl, sprite, shader.PLANET_FRAGMENT),
      saturn: new Program(gl, sprite, shader.SATURN_FRAGMENT),
      sun: new Program(gl, sprite, shader.SUN_FRAGMENT),
      patch: new Program(gl, sprite, shader.PATCH_FRAGMENT),
      ground: new Program(gl, full, shader.GROUND_FRAGMENT),
      figure: new Program(gl, shader.FIGURE_VERTEX, shader.FIGURE_FRAGMENT, ['aAt', 'aLook']),
    };
    const loaded = () => { this.dirty = true; };
    this.textures = {
      milky: loadTexture(gl, 'images/milky-way.webp', loaded, { mipmaps: false }),
      moon: loadTexture(gl, 'images/moon-map.webp', loaded, { maxWidth: 2048 }),
      planets: loadTexture(gl, 'sky/planets.webp', loaded),
    };
    this.emptyArray = gl.createVertexArray()!;
    this.pointArray = gl.createVertexArray()!;
    this.pointBuffer = gl.createBuffer()!;
    gl.bindVertexArray(this.pointArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);

    const circle = (at: (t: number) => Vec3, steps = 90) => Array.from({ length: steps }, (_, i) => [at(i / steps), at((i + 1) / steps)] as [Vec3, Vec3]);
    const graticule = () => [
      ...Array.from({ length: 12 }, (_, i) => circle((t) => equatorialVector({ ra: i * 30, dec: -80 + t * 160 }), 40)),
      ...[-60, -30, 0, 30, 60].map((dec) => circle((t) => equatorialVector({ ra: t * 360, dec }))),
    ].flat().map(([a, b]) => [a, b, 0] as [Vec3, Vec3, number]);
    const tilt = 23.4393 * RAD;
    this.lines = {
      constellations: this.lineSet(constellations.flatMap((c, group) => c.lines.flatMap((line) =>
        Array.from({ length: line.length / 2 - 1 }, (_, i): [Vec3, Vec3, number] =>
          [equatorialVector({ ra: line[i * 2], dec: line[i * 2 + 1] }), equatorialVector({ ra: line[i * 2 + 2], dec: line[i * 2 + 3] }), group])))),
      equator: this.lineSet(graticule()),
      // The same grid, read as azimuth and height, needs its axes in east, north, up order.
      altaz: this.lineSet(graticule().map(([a, b, g]) => [[a[1], a[0], a[2]], [b[1], b[0], b[2]], g])),
      ecliptic: this.lineSet(circle((t) => { const a = t * 2 * Math.PI; return [Math.cos(a), Math.sin(a) * Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]; }).map(([a, b]) => [a, b, 0])),
      horizon: this.lineSet(circle((t) => toVector({ az: t * 360, alt: 0 })).map(([a, b]) => [a, b, 0])),
    };
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    this.dirty = true;
  }

  private lineSet(segments: [Vec3, Vec3, number][]): LineSet {
    const { gl } = this;
    const vao = gl.createVertexArray()!;
    const buffer = gl.createBuffer()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(segments.flatMap(([a, b, group]) => [...a, ...b, group])), gl.STATIC_DRAW);
    [3, 3, 1].reduce((offset, size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, 28, offset);
      gl.vertexAttribDivisor(i, 1);
      return offset + size * 4;
    }, 0);
    return { buffer, vao, count: segments.length };
  }

  private async loadStars() {
    try {
      const response = await fetch('sky/stars.bin');
      this.starData = await response.arrayBuffer();
      this.uploadStars();
    } catch { /* The named stars, planets and lines still work without the full catalogue. */ }
  }

  private uploadStars() {
    if (!this.starData) return;
    const { gl } = this;
    this.starCount = this.starData.byteLength / STAR_BYTES;
    this.starArray = gl.createVertexArray()!;
    gl.bindVertexArray(this.starArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, this.starData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, STAR_BYTES, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, false, STAR_BYTES, 6);
    this.dirty = true;
  }

  private uploadFigures() {
    if (!this.figureData) return;
    const { gl } = this;
    this.figureCount = this.figureData.byteLength / STAR_BYTES;
    this.figureArray = gl.createVertexArray()!;
    gl.bindVertexArray(this.figureArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, this.figureData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.SHORT, true, STAR_BYTES, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, false, STAR_BYTES, 6);
    this.dirty = true;
  }

  /** Puts the phone's camera behind the stars. Fails if the person says no or there is no camera. */
  async openCamera() {
    if (this.video) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } } });
    const video = h('video', { class: 'sky-video', playsinline: true, muted: true, autoplay: true, 'aria-hidden': 'true' });
    video.muted = true;
    video.srcObject = stream;
    this.video = video;
    this.el.prepend(video);
    await video.play().catch(() => {});
    // About what a phone's main camera takes in from top to bottom, so the two line up.
    this.zoomTo(64);
    this.dirty = true;
  }
  closeCamera() {
    (this.video?.srcObject as MediaStream | null)?.getTracks().forEach((track) => track.stop());
    this.video?.remove();
    this.video = null;
    this.dirty = true;
  }
  get cameraOn() { return !!this.video; }

  /* What to show */

  setScene(date: Date, place: LatLon) {
    this.date = date;
    const { E, N, Z } = horizonFrame(date, place);
    this.axes = [E, N, Z];
    const hour = Math.floor(date.getTime() / 3_600_000);
    if (this.magnitudes.hour !== hour) this.magnitudes = { hour, values: BODY_NAMES.map((name) => bodyMagnitude(name, date)) };
    this.sky = bodies.map((object, i) => {
      const state = bodyState(BODY_NAMES[i], date, place);
      return { ...state, object, eq: equatorialVector(state), mag: this.magnitudes.values[i] };
    });
    this.craft = satelliteObjects.flatMap((object) => {
      const state = stateOf(object.norad!, date, place);
      return state ? [{ object, eq: this.toEquatorial(toVector(state)), sunlit: state.sunlit }] : [];
    });
    this.moon = moonPose(date);
    this.moonLit = moonInfo(date).lit;
    if (this.following && this.selected && !this.flight) this.camera.set(...this.aimAt(this.selected));
    this.dirty = true;
  }

  setLayers(layers: Layers) {
    this.layers = layers;
    this.dirty = true;
  }

  /** Rings the view of a telescope, given its width in degrees. */
  setFinder(degrees: number | null) {
    this.finder = degrees;
    this.dirty = true;
  }

  /** Marks an object and keeps it centred as time passes, until the sky is dragged. */
  select(object: SkyObject | null) {
    this.selected = object;
    this.following = !!object;
    this.dirty = true;
  }

  directionOf(object: SkyObject): Direction { return toDirection(this.toHorizon(this.eqOf(object))); }
  radiusOf(object: SkyObject) { return this.sky.find((b) => b.object === object)?.radius ?? 0; }

  private eqOf(object: SkyObject) { return this.craft.find((c) => c.object === object)?.eq ?? this.sky.find((b) => b.object === object)?.eq ?? equatorialVector(object); }
  private toHorizon(eq: Vec3): Vec3 { return [dot(this.axes[0], eq), dot(this.axes[1], eq), dot(this.axes[2], eq)]; }
  private toEquatorial([e, n, u]: Vec3): Vec3 { return add(add(scale(this.axes[0], e), scale(this.axes[1], n)), scale(this.axes[2], u)); }
  private get wideness() { return Math.min(1, Math.max(0, (this.camera.fov - 1.5) / 10)); }
  private aimAt(object: SkyObject, fov = this.camera.fov): [number, number] {
    const { az, alt } = this.directionOf(object);
    // Look slightly low, so the object sits clear of the card at the bottom.
    return [az, alt - fov * 0.08];
  }

  /* Moving the camera */

  lookAt({ az, alt }: Direction) {
    this.flight = null;
    this.following = false;
    this.glide = { az: 0, alt: 0 };
    this.camera.set(az, alt);
    this.dirty = true;
  }

  /** Follows the phone. Unlike `lookAt`, a zoom already under way carries on. */
  aim({ az, alt }: Direction) {
    if (this.flight) {
      Object.assign(this.flight.from, { az, alt });
      Object.assign(this.flight.to, { az, alt });
    }
    this.following = false;
    this.camera.set(az, alt);
    this.dirty = true;
  }

  flyTo(object: SkyObject, fov: number) {
    this.glide = { az: 0, alt: 0 };
    const [az, alt] = this.aimAt(object, fov);
    this.fly({ az, alt, fov });
  }

  /** How wide the view is, or will be once it has got to where it is going. */
  get goal() { return this.flight?.to.fov ?? this.camera.fov; }

  zoomTo(fov: number) { this.fly({ az: this.camera.az, alt: this.camera.alt, fov }); }

  private fly(to: Flight['to']) {
    const { az, alt, fov } = this.camera;
    if (this.calm.matches) {
      this.camera.set(to.az, to.alt, to.fov);
      this.dirty = true;
      return;
    }
    const turn = ((to.az - az + 540) % 360) - 180;
    const far = Math.hypot(turn * Math.cos(alt * RAD), to.alt - alt);
    const ms = Math.min(1800, 500 + far * 8 + Math.abs(Math.log2(fov / to.fov)) * 130);
    this.flight = { from: { az, alt, fov }, to: { ...to, az: az + turn }, start: performance.now(), ms };
  }

  /* The loop */

  start() {
    if (this.running) return;
    this.glide = { az: 0, alt: 0 };
    this.dirty = true;
    this.lastFrame = performance.now();
    this.running = requestAnimationFrame(this.frame);
  }

  stop() {
    cancelAnimationFrame(this.running);
    this.running = 0;
  }

  private frame = (now: number) => {
    this.running = requestAnimationFrame(this.frame);
    const seconds = Math.min(0.05, Math.max(0, now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.move(now, seconds);
    // Moving frames draw at full speed. At rest only the twinkle needs a few frames a second, which saves battery.
    if (!this.dirty && now - this.lastPaint < (this.calm.matches ? 1000 : 50)) return;
    this.dirty = false;
    this.lastPaint = now;
    this.paint(now / 1000);
  };

  private move(now: number, seconds: number) {
    const { camera, flight, glide } = this;
    if (flight) {
      const t = Math.min(1, Math.max(0, (now - flight.start) / flight.ms));
      const e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      const { from, to } = flight;
      camera.set(from.az + (to.az - from.az) * e, from.alt + (to.alt - from.alt) * e, from.fov * (to.fov / from.fov) ** e);
      if (t === 1) this.flight = null;
      this.dirty = true;
    } else if (glide.az || glide.alt) {
      camera.set(camera.az + glide.az * seconds, camera.alt + glide.alt * seconds);
      const slow = Math.exp(-seconds * 4.5);
      glide.az *= slow;
      glide.alt *= slow;
      if (Math.hypot(glide.az, glide.alt) < camera.fov * 0.01) this.glide = { az: 0, alt: 0 };
      this.dirty = true;
    }
    // Let the ground turn to glass when the chosen object is behind it.
    const hidden = this.selected && this.directionOf(this.selected).alt < 1;
    const wanted = !this.layers.ground || this.video ? 0 : hidden || camera.alt < -25 ? 0.4 * Math.min(1, camera.fov / 25) : 1;
    if (Math.abs(this.groundShown - wanted) > 0.005) {
      this.groundShown += (wanted - this.groundShown) * Math.min(1, seconds * 6);
      this.dirty = true;
    }
    const centre = this.toEquatorial(camera.forward);
    let nearest = 0;
    constellationVectors.forEach((v, i) => { if (dot(v, centre) > dot(constellationVectors[nearest], centre)) nearest = i; });
    const chosen = this.selected?.kind === 'constellation' ? constellations.findIndex((c) => c.name === this.selected!.name) : nearest;
    for (let i = 0; i < constellations.length; i += 1) {
      const goal = i === chosen ? 0.6 : 0.24;
      if (Math.abs(this.focus[i] - goal) > 0.004) {
        this.focus[i] += (goal - this.focus[i]) * Math.min(1, seconds * 7);
        this.dirty = true;
      }
    }
  }

  /* Painting */

  private paint(time: number) {
    const { gl, camera, layers } = this;
    const dpr = Math.min(devicePixelRatio || 1, 3);
    const [width, height] = [this.el.clientWidth, this.el.clientHeight];
    if (!width || !height || gl.isContextLost()) return;
    const [w, hgt] = [Math.round(width * dpr), Math.round(height * dpr)];
    if (this.canvas.width !== w || this.canvas.height !== hgt) {
      this.canvas.width = this.labels.width = w;
      this.canvas.height = this.labels.height = hgt;
    }
    camera.width = width;
    camera.height = height;
    camera.set(camera.az, camera.alt);

    const { scale: k } = camera;
    const view: Uniforms = {
      uHorizonToView: fromRows(camera.right, camera.up, camera.forward), uProject: [2 * k / width, 2 * k / height],
    };
    const toHorizon = fromRows(...this.axes);
    const sun = this.toHorizon(this.sky[0].eq);
    const moon = this.toHorizon(this.sky[1].eq);
    const sunAltitude = toDirection(sun).alt;
    const look = atmosphereAt(sunAltitude);
    // Close up, the sky darkens as it does through a telescope, so planets and their moons stand out.
    const air = layers.atmosphere ? this.wideness : 0;
    const moonlight = moon[2] > -0.02 ? this.moonLit ** 2 : 0;
    const limit = limitingMagnitude(camera.fov) - air * (look.loss + moonlight * 0.7);

    gl.viewport(0, 0, w, hgt);
    gl.bindVertexArray(this.emptyArray);
    gl.blendFunc(gl.ONE, gl.ZERO);
    bindTexture(gl, 0, this.textures.milky);
    const galaxy = GALAXY.map((row) => this.toHorizon(row)) as [Vec3, Vec3, Vec3];
    this.programs.sky.use({
      ...view, uMilkyWay: 0, uHorizonToGalaxy: fromRows(...galaxy),
      uMilky: layers.milkyway ? 0.62 * (1 - air * Math.min(1, look.loss / 2.5 + moonlight * 0.55)) * Math.min(1, camera.fov / 45) : 0,
      uAir: air, uZenith: look.zenith, uHorizon: look.horizon, uSunside: look.sunside, uSunAt: sun, uMoonAt: moon,
      uMoonlight: moonlight * (1 - look.daylight), uSee: this.video ? 0.94 : 0,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.blendFunc(gl.ONE, gl.ONE);
    const day = air * look.daylight;
    this.paintLines(view, toHorizon, dpr, [w, hgt], 1 - day * 0.55);
    if (layers.figures) this.paintFigures(view, toHorizon, dpr, 1 - day * 0.8);
    if (layers.dsos) this.paintPatches(limit);

    const stars: Uniforms = { ...view, uToHorizon: toHorizon, uLimit: limit, uDpr: dpr, uAir: air, uTime: time % 1000, uTwinkle: air > 0 && !this.calm.matches ? 1 : 0 };
    if (this.starCount) {
      gl.bindVertexArray(this.starArray);
      this.programs.star.use({ ...stars, uDecode: [1 / 25, 1 / 100] });
      gl.drawArrays(gl.POINTS, 0, this.starCount);
    }
    this.paintBodies(stars, dpr);
    if (layers.satellites) this.paintSatellites(stars, limit);

    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.groundShown > 0.01) {
      gl.bindVertexArray(this.emptyArray);
      this.programs.ground.use({ ...view, uOpacity: this.groundShown, uDaylight: day, uHorizon: air ? look.horizon : [0.02, 0.03, 0.05] });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    this.paintLabels(dpr, limit, day);
  }

  private paintLines(view: Uniforms, toHorizon: number[], dpr: number, viewport: [number, number], strength: number) {
    const { gl, layers, lines } = this;
    const draw = (set: LineSet, matrix: readonly number[], color: Vec3, width: number, groups: Float32Array | number) => {
      gl.bindVertexArray(set.vao);
      this.programs.line.use({
        ...view, uToHorizon: matrix, uColor: color, uWidth: width * dpr, uViewport: viewport,
        uGroups: typeof groups === 'number' ? new Float32Array(90).fill(groups) : groups,
      });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, set.count);
    };
    if (layers.grid) {
      draw(lines.altaz, IDENTITY, [0.42, 0.62, 0.95], 0.8, 0.26 * strength);
      draw(lines.ecliptic, toHorizon, [0.95, 0.72, 0.35], 1, 0.5 * strength);
    }
    if (!layers.ground || this.video) draw(lines.horizon, IDENTITY, [0.7, 0.75, 0.9], 1, 0.4);
    if (layers.lines) draw(lines.constellations, toHorizon, [0.56, 0.7, 1], 1.1, this.focus.map((v) => v * strength));
  }

  private paintFigures(view: Uniforms, toHorizon: number[], dpr: number, strength: number) {
    if (!this.figureCount) return;
    const { gl, camera } = this;
    // Close up, a figure would only be a haze over what is being looked at.
    const near = Math.min(1, Math.max(0, (camera.fov - 12) / 25));
    if (!near) return;
    gl.bindVertexArray(this.figureArray);
    const uniforms: Uniforms = { ...view, uToHorizon: toHorizon, uDpr: dpr, uGroups: this.focus.map((v) => (0.07 + Math.max(0, v - 0.24) * 1.15) * strength * near), uDots: 0 };
    this.programs.figure.use(uniforms);
    gl.drawArrays(gl.TRIANGLES, 0, this.figureCount);
    this.programs.figure.use({ uDots: 0.9 });
    gl.drawArrays(gl.POINTS, 0, this.figureCount);
  }

  private sprite(eq: Vec3, radius: number) {
    const { camera } = this;
    const at = camera.project(this.toHorizon(eq));
    if (!at || at.x < -radius || at.x > camera.width + radius || at.y < -radius || at.y > camera.height + radius) return null;
    const shape: Uniforms = { uCenter: [at.x / camera.width * 2 - 1, 1 - at.y / camera.height * 2], uSize: [radius / camera.height * 2, camera.width / camera.height] };
    return { at, shape };
  }

  private quad(program: Program, uniforms: Uniforms) {
    program.use(uniforms);
    this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4);
  }

  private paintPatches(limit: number) {
    this.gl.bindVertexArray(this.emptyArray);
    deepSky.forEach((object, i) => {
      const seen = limit + 2.2 - object.mag!;
      if (seen <= 0) return;
      const radius = Math.max(5, object.size! / 120 * this.camera.pixelsPerDegree * 1.3);
      const place = this.sprite(deepSkyVectors[i], radius);
      if (!place) return;
      // Wide clusters are already drawn as their own stars, so they need little haze.
      const own = object.type.includes('luster') && object.size! > 60 ? 0.3 : 1;
      const glow = Math.min(0.42, 0.1 + seen * 0.05) * Math.min(1, 60 / radius + 0.25) * own;
      const color: Vec3 = object.type.includes('ebula') || object.type.includes('remnant') ? [0.95, 0.55, 0.75] : [0.8, 0.84, 1];
      this.quad(this.programs.patch, { ...place.shape, uTurn: 0, uColor: scale(color, glow) });
    });
  }

  /** Screen axes at a point, as J2000 vectors. The projection keeps angles, so these stay square to each other. */
  private screenAxes(at: Point, eq: Vec3) {
    const near = (x: number, y: number) => {
      const v = this.toEquatorial(this.camera.unproject({ x: at.x + x, y: at.y + y }));
      return normalize(add(v, scale(eq, -dot(v, eq))));
    };
    const right = near(4, 0);
    return { right, up: cross(scale(eq, -1), right), towards: scale(eq, -1) };
  }

  private paintBodies(stars: Uniforms, dpr: number) {
    const { gl, camera, programs } = this;
    const points: number[] = [];
    const discs: (() => void)[] = [];
    for (const body of this.sky) {
      const real = body.radius * camera.pixelsPerDegree;
      if (body.name === 'Sun') {
        const disc = Math.max(real, 13);
        const place = this.sprite(body.eq, disc * 5);
        if (place) discs.push(() => this.quad(programs.sun, { ...place.shape, uTurn: 0, uDisc: 0.2 }));
        continue;
      }
      if (body.name === 'Moon') {
        // Drawn larger than life when zoomed out, so its phase can be read.
        const radius = Math.max(real, 15);
        const place = this.sprite(body.eq, radius * 1.04);
        if (!place) continue;
        discs.push(() => {
          const { right, up, towards } = this.screenAxes(place.at, body.eq);
          bindTexture(gl, 0, this.textures.moon);
          this.quad(programs.moon, { ...place.shape, uTurn: 0, uMap: 0, uPixel: 2 / radius / dpr, uFade: 1, ...moonUniforms(this.moon, right, up, towards) });
        });
        continue;
      }
      const fade = Math.min(1, Math.max(0, (real - 2.5) / 3));
      if (fade < 1) points.push(...body.eq, body.mag, TINT[body.name]);
      if (fade > 0) discs.push(() => this.paintPlanet(body, real, fade, dpr));
      if (body.name === 'Jupiter' && camera.fov < 6) {
        for (const m of this.moonsOf(body)) points.push(...m.eq, 5.2, 0.7);
      }
    }
    if (points.length) {
      gl.bindVertexArray(this.pointArray);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
      programs.star.use({ ...stars, uDecode: [1, 1], uTwinkle: 0 });
      gl.drawArrays(gl.POINTS, 0, points.length / 5);
    }
    gl.bindVertexArray(this.emptyArray);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    discs.forEach((draw) => draw());
  }

  /** Only the stations can be seen by eye, so the rest wait until they are zoomed in on or chosen. */
  private get shownCraft() {
    return this.craft.filter((c) => isStation(c.object.norad!) || c.object === this.selected || this.camera.fov < 35);
  }

  /** Satellites shine by sunlight, so one in Earth's shadow is only a faint marker. */
  private paintSatellites(stars: Uniforms, limit: number) {
    const { gl } = this;
    const points = this.shownCraft.flatMap(({ object, eq, sunlit }) => [...eq, limit - (sunlit ? isStation(object.norad!) ? 5 : 2.2 : 0.7), 0.1]);
    if (!points.length) return;
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(this.pointArray);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pointBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
    this.programs.star.use({ ...stars, uAir: 0, uDecode: [1, 1], uTwinkle: 0 });
    gl.drawArrays(gl.POINTS, 0, points.length / 5);
  }

  private paintPlanet(body: Body, radius: number, fade: number, dpr: number) {
    const { gl, programs } = this;
    const saturn = body.name === 'Saturn';
    const place = this.sprite(body.eq, saturn ? radius * SATURN_RINGS : radius);
    if (!place) return;
    const { right, up, towards } = this.screenAxes(place.at, body.eq);
    const turnTo = (north: Vec3) => -Math.atan2(dot(north, right), dot(north, up));
    if (saturn) {
      this.quad(programs.saturn, { ...place.shape, uTurn: turnTo(planetPole('Saturn', this.date)), uTilt: saturnTilt(this.date), uFade: fade, uPixel: 1 / (radius * SATURN_RINGS * dpr) });
      return;
    }
    const turn = turnTo(planetPole(body.name, this.date));
    const toSun = normalize(add(scale(this.sky[0].eq, this.sky[0].distanceAu), scale(body.eq, -body.distanceAu)));
    const [x, y] = [dot(toSun, right), dot(toSun, up)];
    const index = ATLAS.indexOf(body.name);
    bindTexture(gl, 0, this.textures.planets);
    this.quad(programs.planet, {
      ...place.shape, uTurn: turn, uAtlas: 0, uCell: [index % 4, index >> 2], uFade: fade,
      // Only planets nearer the Sun than us show obvious phases.
      uShade: body.name === 'Mercury' || body.name === 'Venus' ? 1 : 0,
      uSunward: [x * Math.cos(turn) + y * Math.sin(turn), -x * Math.sin(turn) + y * Math.cos(turn), dot(toSun, towards)],
    });
  }

  private moonsOf(jupiter: Body) {
    const [ra, dec] = [jupiter.ra * RAD, jupiter.dec * RAD];
    const east: Vec3 = [-Math.sin(ra), Math.cos(ra), 0];
    const north: Vec3 = [-Math.sin(dec) * Math.cos(ra), -Math.sin(dec) * Math.sin(ra), Math.cos(dec)];
    return galileanMoons(this.date, jupiter)
      .filter((m) => !(m.behind && Math.hypot(m.east, m.north) < jupiter.radius))
      .map((m) => ({ name: m.name, eq: normalize(add(jupiter.eq, add(scale(east, m.east * RAD), scale(north, m.north * RAD)))) }));
  }

  private paintLabels(dpr: number, limit: number, day: number) {
    const { ink, camera, layers } = this;
    ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink.clearRect(0, 0, camera.width, camera.height);
    const list: Label[] = [];
    const place = (eq: Vec3): Point | null => {
      const v = this.toHorizon(eq);
      if (this.groundShown > 0.8 && v[2] < 0) return null;
      const at = camera.project(v);
      return at && at.x > -60 && at.x < camera.width + 60 && at.y > -20 && at.y < camera.height + 20 ? at : null;
    };
    const family = '"Anek Latin Variable", "Anek Devanagari Variable", system-ui, sans-serif';

    for (const body of this.sky) {
      const at = place(body.eq);
      if (!at || (body.mag > limit - 0.4 && body.object !== this.selected && !['Sun', 'Moon'].includes(body.name))) continue;
      const real = body.radius * camera.pixelsPerDegree;
      if (body.object === this.selected && real > 25) continue;
      const size = body.name === 'Moon' ? Math.max(real, 15) : body.name === 'Sun' ? Math.max(real, 16) : body.name === 'Saturn' ? real * 2 : real;
      list.push({ text: body.name, at, dx: Math.max(size + 8, body.object === this.selected ? 32 : 0), font: `600 16px ${family}`, color: '#fff3dc', object: body.object, force: true });
      if (body.name === 'Jupiter' && camera.fov < 0.7) {
        for (const m of this.moonsOf(body)) {
          const spot = place(m.eq);
          if (spot) list.push({ text: m.name, at: { x: spot.x, y: spot.y + 16 }, dx: 0, font: `400 14px ${family}`, color: '#c9cede' });
        }
      }
    }
    if (layers.satellites) {
      for (const { object, eq } of this.shownCraft) {
        const at = place(eq);
        if (at) list.push({ text: object.name, at, dx: object === this.selected ? 32 : 9, font: `400 14px ${family}`, color: '#8fe3c8', object, force: object === this.selected });
      }
    }
    const chosen = this.selected;
    if (chosen && (chosen.kind === 'star' || chosen.kind === 'deep-sky' || chosen.kind === 'point')) {
      const at = place(this.eqOf(chosen));
      if (at) list.push({ text: chosen.name, at, dx: 32, font: `600 16px ${family}`, color: '#fff3dc', object: chosen, force: true });
    }
    if (layers.lines) {
      constellations.forEach((c, i) => {
        const at = place(nameVectors[i]);
        if (at) list.push({
          text: layers.hindi && c.hindi ? c.hindi : c.name, at, dx: 0, object: c, letterSpacing: layers.hindi ? '0px' : '0.6px',
          font: `400 14px ${family}`, color: day > 0.3 ? '#e4edff' : '#a9c1f5', alpha: Math.min(1, 0.38 + this.focus[i]),
        });
      });
    }
    const starLimit = limit - 3.8;
    for (let i = 0; i < namedStars.length && namedStars[i].mag! < starLimit; i += 1) {
      const at = place(starVectors[i]);
      if (at) list.push({ text: namedStars[i].name, at, dx: 9, font: `400 14px ${family}`, color: 'rgb(226 226 232 / 0.78)', object: namedStars[i] });
    }
    if (layers.dsos) {
      deepSky.forEach((d, i) => {
        if (d.mag! > limit - 0.6) return;
        const at = place(deepSkyVectors[i]);
        if (at) list.push({ text: d.name, at, dx: 10, font: `400 14px ${family}`, color: 'rgb(238 178 205 / 0.8)', object: d });
      });
    }

    this.tapTargets = [];
    const taken: { x: number; y: number; w: number; h: number }[] = [];
    ink.textBaseline = 'middle';
    ink.lineJoin = 'round';
    for (const label of list) {
      ink.font = label.font;
      ink.letterSpacing = label.letterSpacing ?? '0px';
      const w = ink.measureText(label.text).width;
      const box = { x: label.dx ? label.at.x + label.dx : label.at.x - w / 2, y: label.at.y - 10, w, h: 20 };
      const over = (t: typeof box) => box.x < t.x + t.w + 6 && t.x < box.x + box.w + 6 && box.y < t.y + t.h + 1 && t.y < box.y + box.h + 1;
      if (over(this.keepClear) || (!label.force && taken.some(over))) continue;
      taken.push(box);
      if (label.object) this.tapTargets.push({ ...box, object: label.object });
      ink.globalAlpha = label.alpha ?? 1;
      ink.strokeStyle = day > 0.3 ? 'rgb(20 45 95 / 0.35)' : 'rgb(0 0 0 / 0.5)';
      ink.lineWidth = 3;
      ink.strokeText(label.text, box.x, label.at.y);
      ink.fillStyle = label.color;
      ink.fillText(label.text, box.x, label.at.y);
    }
    ink.letterSpacing = '0px';
    ink.globalAlpha = 1;

    // Compass points stand on the horizon.
    ink.textAlign = 'center';
    for (let az = 0; az < 360; az += camera.fov < 30 ? 22.5 : 45) {
      if (az % 45) continue;
      const at = camera.project(toVector({ az, alt: -1.6 * Math.min(1, camera.fov / 40) }));
      if (!at) continue;
      const main = az % 90 === 0;
      ink.font = `${main ? 600 : 400} ${main ? 16 : 14}px ${family}`;
      ink.fillStyle = main ? '#ff7466' : 'rgb(255 160 148 / 0.75)';
      ink.strokeStyle = 'rgb(0 0 0 / 0.5)';
      ink.strokeText(compassShort(az), at.x, at.y + 10);
      ink.fillText(compassShort(az), at.x, at.y + 10);
    }
    ink.textAlign = 'start';
    this.paintRing();
  }

  private paintFinder() {
    if (!this.finder) return;
    const { ink, camera } = this;
    // Centred on the target, as it is in the telescope, or on the screen to sweep around.
    const at = this.selected ? camera.project(this.toHorizon(this.eqOf(this.selected))) : { x: camera.width / 2, y: camera.height / 2 };
    if (!at) return;
    ink.strokeStyle = '#ffd38a';
    ink.lineWidth = 1.5;
    ink.beginPath();
    ink.arc(at.x, at.y, this.finder / 2 * camera.pixelsPerDegree, 0, 2 * Math.PI);
    ink.stroke();
  }

  private paintRing() {
    this.paintFinder();
    if (!this.selected || this.selected.kind === 'constellation') return;
    const at = this.camera.project(this.toHorizon(this.eqOf(this.selected)));
    if (!at) return;
    const { ink } = this;
    const radius = Math.max(24, this.radiusOf(this.selected) * this.camera.pixelsPerDegree * (this.selected.name === 'Saturn' ? SATURN_RINGS : 1) + 12);
    if (radius > this.camera.width * 0.6) return;
    ink.strokeStyle = '#ff7466';
    ink.lineWidth = 1.75;
    ink.beginPath();
    // Four short arcs frame the object without covering its neighbours.
    for (let i = 0; i < 4; i += 1) {
      const mid = Math.PI / 4 + (i * Math.PI) / 2;
      ink.moveTo(at.x + Math.cos(mid - 0.35) * radius, at.y + Math.sin(mid - 0.35) * radius);
      ink.arc(at.x, at.y, radius, mid - 0.35, mid + 0.35);
    }
    ink.stroke();
  }

  /* Touch */

  /** The object someone means when they touch, or aim at, a point on the screen. */
  pick(point: Point, reach = TAP_RADIUS): SkyObject | null {
    const { camera } = this;
    const limit = limitingMagnitude(camera.fov) - (this.layers.atmosphere ? atmosphereAt(this.directionOf(this.sky[0].object).alt).loss * this.wideness : 0);
    const covered = this.groundShown > 0.8;
    let best: SkyObject | null = null;
    let bestScore = reach;
    const consider = (eq: Vec3, penalty: number, object: () => SkyObject) => {
      const v = this.toHorizon(eq);
      if (covered && v[2] < 0) return;
      const at = camera.project(v);
      if (!at) return;
      const score = Math.hypot(at.x - point.x, at.y - point.y) + penalty;
      if (score < bestScore) [bestScore, best] = [score, object()];
    };
    for (const body of this.sky) consider(body.eq, body.mag > limit + 1 && body.name !== 'Moon' ? 99 : -body.radius * camera.pixelsPerDegree - 12, () => body.object);
    if (this.layers.satellites) this.shownCraft.forEach((c) => consider(c.eq, -4, () => c.object));
    // A bright star wins over a faint one a few pixels closer.
    namedStars.forEach((star, i) => { if (star.mag! < limit) consider(starVectors[i], Math.max(-8, (star.mag! - 3) * 2), () => star); });
    if (this.layers.dsos) deepSky.forEach((d, i) => { if (d.mag! < limit + 2) consider(deepSkyVectors[i], 2, () => d); });
    const label = this.tapTargets.find((t) => point.x > t.x - 8 && point.x < t.x + t.w + 8 && point.y > t.y - 10 && point.y < t.y + t.h + 10);
    if (label && (!best || bestScore > 8)) return label.object;
    if (best || !this.starData) return best;

    const ground = this.toEquatorial(camera.unproject(point));
    const data = new DataView(this.starData);
    const cone = Math.cos(Math.min(10, reach / camera.pixelsPerDegree) * RAD);
    let nearest = cone;
    for (let i = 0; i < this.starCount; i += 1) {
      const o = i * STAR_BYTES;
      const mag = data.getUint8(o + 6) / 25 - 2;
      if (mag > limit) break;
      const v: Vec3 = [data.getInt16(o, true) / 32767, data.getInt16(o + 2, true) / 32767, data.getInt16(o + 4, true) / 32767];
      const near = dot(v, ground);
      if (near <= nearest) continue;
      nearest = near;
      best = unnamedStar({ ra: (Math.atan2(v[1], v[0]) / RAD + 360) % 360, dec: Math.asin(v[2]) / RAD }, mag, data.getUint8(o + 7) / 100 - 0.5);
    }
    return best;
  }

  private listen() {
    const { canvas, camera } = this;
    const fingers = new Map<number, Point>();
    let moved = 0;
    let lastTap = { time: 0, x: 0, y: 0 };
    let waiting = 0;
    let last = { time: 0, az: 0, alt: 0 };
    const at = (event: PointerEvent | WheelEvent): Point => {
      const box = canvas.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const spread = () => {
      const [a, b] = [...fingers.values()];
      return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    const grab = () => {
      this.flight = null;
      this.following = false;
      this.glide = { az: 0, alt: 0 };
    };
    const pan = (dx: number, dy: number) => {
      // Near the zenith the same drag must swing further round the compass.
      const swing = 1 / Math.max(0.2, Math.cos(camera.alt * RAD));
      const step = { az: -dx / camera.pixelsPerDegree * swing, alt: dy / camera.pixelsPerDegree };
      camera.set(camera.az + step.az, camera.alt + step.alt);
      this.dirty = true;
      return step;
    };

    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture(event.pointerId);
      if (!fingers.size) moved = 0;
      fingers.set(event.pointerId, at(event));
      this.glide = { az: 0, alt: 0 };
      last = { time: performance.now(), az: 0, alt: 0 };
    });
    canvas.addEventListener('pointermove', (event) => {
      const before = fingers.get(event.pointerId);
      if (!before) return;
      const now = at(event);
      const [dx, dy] = [now.x - before.x, now.y - before.y];
      const wide = spread();
      fingers.set(event.pointerId, now);
      const was = moved;
      moved += Math.hypot(dx, dy);
      if (moved < 6 && fingers.size === 1) return;
      if (was < 6) grab();
      // A small slip of the thumb shouldn't count as wanting to look around by hand.
      if (was < 24 && moved >= 24 && fingers.size === 1) this.onGrab();
      if (fingers.size > 1) {
        moved = Math.max(moved, 6);
        const next = spread();
        if (wide > 10 && next > 10) camera.set(camera.az, camera.alt, camera.fov * wide / next);
        pan(dx / fingers.size, dy / fingers.size);
        return;
      }
      const step = pan(dx, dy);
      const time = performance.now();
      const seconds = Math.max(0.004, (time - last.time) / 1000);
      const blend = Math.min(1, seconds * 18);
      last = { time, az: last.az + (step.az / seconds - last.az) * blend, alt: last.alt + (step.alt / seconds - last.alt) * blend };
    });
    const lift = (event: PointerEvent) => {
      if (!fingers.delete(event.pointerId) || fingers.size) return;
      const time = performance.now();
      if (moved >= 6) {
        // A finger that stopped before lifting should leave the sky where it is.
        if (time - last.time < 60 && !this.calm.matches) {
          const cap = (v: number) => Math.max(-1.6, Math.min(1.6, v / camera.fov)) * camera.fov;
          this.glide = { az: cap(last.az), alt: cap(last.alt) };
        }
        return;
      }
      if (event.type === 'pointercancel') return;
      const point = at(event);
      if (event.timeStamp - lastTap.time < 340 && Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < 40) {
        window.clearTimeout(waiting);
        lastTap.time = 0;
        if (this.onZoom()) return;
        const to = toDirection(camera.unproject(point));
        this.following = false;
        this.fly({ ...to, fov: Math.max(MIN_FOV, camera.fov / 2.5) });
        return;
      }
      // By when the finger lifted, since a busy phone can be late to hear of it.
      lastTap = { time: event.timeStamp, ...point };
      const chosen = this.selected && camera.project(this.toHorizon(this.eqOf(this.selected)));
      // A tap on what is chosen means that, not a star inside it. From near, the stars inside can be chosen too.
      const same = !this.isClose() && chosen && Math.hypot(chosen.x - point.x, chosen.y - point.y) < TAP_RADIUS;
      const found = same ? this.selected : this.pick(point);
      if (this.isClose()) waiting = window.setTimeout(() => this.onSelect(found), 340);
      else this.onSelect(found);
    };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.flight = null;
      camera.set(camera.az, camera.alt, camera.fov * Math.exp(event.deltaY * 0.0016));
      this.dirty = true;
    }, { passive: false });
    canvas.addEventListener('keydown', (event) => {
      const by = camera.width / 8;
      const move: Record<string, [number, number]> = { ArrowLeft: [by, 0], ArrowRight: [-by, 0], ArrowUp: [0, by], ArrowDown: [0, -by] };
      if (move[event.key]) { grab(); pan(...move[event.key]); }
      else if (event.key === '+' || event.key === '=') camera.set(camera.az, camera.alt, camera.fov * 0.8);
      else if (event.key === '-') camera.set(camera.az, camera.alt, camera.fov / 0.8);
      else return;
      this.dirty = true;
      event.preventDefault();
    });
  }
}

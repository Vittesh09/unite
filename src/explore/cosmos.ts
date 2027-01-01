/** The 3D view in Explore. Dust flies from one shape to the next, and planets turn solid once it lands. */
import { h } from '../lib/dom';
import { bindTexture, cross, dot, fromRows, loadTexture, normalize, Program, type Uniforms, type Vec3 } from '../render/gl';
import { DUST_FRAGMENT, DUST_VERTEX, GLOBE_FRAGMENT, GLOBE_VERTEX } from '../render/cosmos-shaders';
import { namedStars, starColor } from '../sky/catalogue';
import type { Place } from './places';
import { DUST, type Cloud } from './shapes';

const RAD = Math.PI / 180;
/** Camera distance and focal length, in radii. */
const DISTANCE = 3.6;
const FOCUS = 2.66;
const MORPH_MS = 1700;
const SUN = normalize([-0.58, 0.4, 0.72]);
/** From Earth the Sun is always nearly behind us when we look at Saturn, so its shadow hardly touches the rings. */
const SATURN_SUN = normalize([-0.2, 0.3, 0.93]);
/** Where the two cut faces stand, as in the shader. */
const FACES = [-1.2, 0.75];
/** The most stars to name in one constellation. */
const NAMES = 8;
const FONT = '"Anek Latin Variable", system-ui, sans-serif';

type Rows = [Vec3, Vec3, Vec3];
const turnX = (a: number): Rows => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const turnY = (a: number): Rows => [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
const turnZ = (a: number): Rows => [[Math.cos(a), -Math.sin(a), 0], [Math.sin(a), Math.cos(a), 0], [0, 0, 1]];
const flip = (m: Rows): Rows => [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]];
const times = (a: Rows, b: Rows): Rows => { const c = flip(b); return a.map((row) => [dot(row, c[0]), dot(row, c[1]), dot(row, c[2])]) as Rows; };
const apply = (m: Rows, v: Vec3): Vec3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const ease = (t: number) => t * t * (3 - 2 * t);

interface Star { name: string; named: boolean; ly: number; at: Vec3; size: number; color: string }

/** Stars set out in depth, so that from straight ahead they form the pattern seen from Earth. */
function setOut(place: Place): Star[] {
  const list = place.stars!.list.map((s) => (Array.isArray(s)
    ? { name: s[0], ly: s[1], star: namedStars.find((n) => n.name === s[0])! } : { name: s.name, ly: s.ly, star: s }));
  // A crowd of names hides the shape, so only the brightest get theirs.
  const dimmest = list.map(({ star }) => star.mag!).sort((a, b) => a - b)[Math.min(NAMES, list.length) - 1];
  const toward = ({ ra, dec }: { ra: number; dec: number }): Vec3 =>
    [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
  const all = list.map(({ star }) => toward(star));
  const middle = normalize(all.reduce((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]] as Vec3, [0, 0, 0]));
  // East is to the left when looking up at the sky.
  const right = normalize(cross(middle, [0, 0, 1]));
  const up = cross(right, middle);
  const depths = list.map(({ ly }) => Math.log(ly));
  const [near, far] = [Math.min(...depths), Math.max(...depths)];
  // Big and small constellations both fill the view.
  const zoom = 0.22 / Math.max(...all.map((v) => Math.max(Math.abs(dot(v, right)), Math.abs(dot(v, up))) / dot(v, middle)));
  return list.map(({ name, ly, star }, i) => {
    const away = DISTANCE - 1 + (depths[i] - near) / (far - near || 1) * 2;
    return { name, named: star.mag! <= dimmest, ly, at: [dot(all[i], right) * away * zoom, dot(all[i], up) * away * zoom, DISTANCE - dot(all[i], middle) * away], size: Math.max(2.2, 6.4 - star.mag! * 1.15), color: starColor(star.bv) };
  });
}

export class Cosmos {
  readonly el: HTMLElement;
  private canvas = h('canvas', { 'aria-hidden': 'true' });
  private overlay = h('canvas', { 'aria-hidden': 'true' });
  private ink = this.overlay.getContext('2d')!;
  private gl: WebGL2RenderingContext | null;
  private globe!: Program;
  private dust!: Program;
  private atlas!: WebGLTexture;
  /** Whole surfaces, by name. The Moon's stays, and of the planets' only those on screen do, because each is large. */
  private maps = new Map<string, { texture: WebGLTexture; ready: boolean }>();
  private array!: WebGLVertexArrayObject;
  private buffer: WebGLBuffer | null = null;
  private empty!: WebGLVertexArrayObject;
  private clouds: { from: Cloud; to: Cloud } | null = null;
  private place: Place | null = null;
  private before: Place | null = null;
  private stars: Star[] = [];
  private changed = 0;
  private morph = 1;
  private yaw = 0;
  private pitch = 0;
  private speed = 0;
  private held = false;
  private touched = false;
  private cut = 0;
  private open = false;
  private running = 0;
  private last = 0;
  private calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  constructor() {
    this.el = h('div', {
      class: 'cosmos', tabindex: '0', role: 'img',
    }, this.canvas, this.overlay, h('div', { class: 'sky-red' }));
    this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (this.gl) this.setUp();
    this.canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    this.canvas.addEventListener('webglcontextrestored', () => { this.setUp(); this.upload(); });
    this.listen();
  }

  private setUp() {
    const gl = this.gl!;
    this.globe = new Program(gl, GLOBE_VERTEX, GLOBE_FRAGMENT);
    this.dust = new Program(gl, DUST_VERTEX, DUST_FRAGMENT, ['aFrom', 'aTo', 'aFromLook', 'aToLook']);
    this.atlas = loadTexture(gl, 'sky/planets.webp', () => {}, { mipmaps: false });
    this.maps.clear();
    this.keepMaps();
    this.buffer = null;
    this.empty = gl.createVertexArray()!;
    this.array = gl.createVertexArray()!;
    gl.enable(gl.BLEND);
  }

  private keepMaps() {
    const { gl, maps } = this;
    if (!gl || gl.isContextLost()) return;
    const wanted = new Set(['moon', this.place?.globe?.map, this.before?.globe?.map].filter((name) => name != null));
    for (const [name, { texture }] of maps) if (!wanted.has(name)) { gl.deleteTexture(texture); maps.delete(name); }
    for (const name of wanted) {
      if (maps.has(name)) continue;
      const map = { ready: false } as { texture: WebGLTexture; ready: boolean };
      map.texture = loadTexture(gl, name === 'moon' ? 'images/moon-map.webp' : `sky/${name}-map.webp`, () => { map.ready = true; }, { maxWidth: 2048 });
      maps.set(name, map);
    }
  }

  private upload() {
    const { gl, clouds } = this;
    if (!gl || !clouds) return;
    gl.deleteVertexArray(this.array);
    this.array = gl.createVertexArray()!;
    gl.bindVertexArray(this.array);
    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const parts = [clouds.from.at, clouds.to.at, clouds.from.look, clouds.to.look];
    gl.bufferData(gl.ARRAY_BUFFER, parts.reduce((sum, p) => sum + p.byteLength, 0), gl.STATIC_DRAW);
    parts.reduce((offset, part, i) => {
      gl.bufferSubData(gl.ARRAY_BUFFER, offset, part);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, i < 2 ? 3 : 4, gl.FLOAT, false, 0, offset);
      return offset + part.byteLength;
    }, 0);
    gl.bindVertexArray(null);
    if (this.buffer) gl.deleteBuffer(this.buffer);
    this.buffer = buffer;
  }

  show(place: Place) {
    if (this.place === place) return;
    const to = place.cloud();
    this.clouds = { from: this.clouds?.to ?? { at: to.at.map((v) => v * 2.6), look: to.look.map((v, i) => (i % 4 === 3 ? v : 0)) }, to };
    this.before = this.place;
    this.place = place;
    this.keepMaps();
    this.stars = place.stars ? setOut(place) : [];
    this.changed = performance.now();
    this.yaw = 0;
    this.speed = 0;
    this.touched = false;
    this.pitch = this.level;
    this.open = false;
    this.el.classList.remove('is-still');
    this.el.setAttribute('aria-label', `${place.name} in 3D. Drag, or use the arrow keys, to turn it.`);
    this.upload();
  }

  /** The layers are cut to be read from the front, so it is held still there until it is closed. */
  lookInside(open: boolean) {
    this.open = open;
    this.speed = 0;
    if (open) this.pitch = this.level;
    this.el.classList.toggle('is-still', open);
  }

  start() {
    if (this.running) return;
    this.last = performance.now();
    this.running = requestAnimationFrame(this.frame);
  }
  stop() {
    cancelAnimationFrame(this.running);
    this.running = 0;
  }

  /** How far it is tipped to begin with. */
  private get level() { return (this.place?.pitch ?? (this.place?.globe ? 9 : 0)) * RAD; }

  private turnBy(dx: number, dy: number) {
    if (this.open) return;
    this.touched = true;
    this.yaw += dx * 0.008;
    this.pitch = Math.max(-1.2, Math.min(1.35, this.pitch + dy * 0.006));
  }

  private listen() {
    const { el } = this;
    let [x, y] = [0, 0];
    el.addEventListener('pointerdown', (event) => {
      [x, y] = [event.clientX, event.clientY];
      this.held = true;
      this.speed = 0;
      el.setPointerCapture(event.pointerId);
    });
    el.addEventListener('pointermove', (event) => {
      if (!el.hasPointerCapture(event.pointerId)) return;
      const dx = event.clientX - x;
      this.turnBy(dx, event.clientY - y);
      this.speed = this.open ? 0 : this.speed * 0.6 + dx * 0.008 * 60 * 0.4;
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
    const seconds = Math.min(0.05, Math.max(0, now - this.last) / 1000);
    const since = Math.min(0.3, (now - this.last) / 1000);
    this.last = now;
    const { place } = this;
    if (!place) return;
    this.morph = this.calm.matches ? 1 : Math.max(0, Math.min(1, (now - this.changed) / MORPH_MS));
    this.cut += ((this.open ? 1 : 0) - this.cut) * (this.calm.matches ? 1 : Math.min(1, since * 4.5));
    if (!this.held && !this.calm.matches && !this.open) {
      const whole = !!place.globe || place.turns;
      if (whole || this.touched) this.yaw += (this.speed + (whole ? 0.09 : 0)) * seconds;
      // Swing gently, to show there is depth to look into.
      else { const t = Math.max(0, now - this.changed - 2600) / 1000; this.yaw = 0.5 * Math.sin(t * 0.45); }
      this.speed *= Math.exp(-seconds * 2.6);
    }
    this.paint(now / 1000);
  };

  private paint(time: number) {
    const { gl, place, before, morph } = this;
    const [width, height] = [this.el.clientWidth, this.el.clientHeight];
    if (!place || !width || !height) return;
    // The surface is worked out for every pixel, so two per point is as sharp as it needs to be.
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const [w, hgt] = [Math.round(width * dpr), Math.round(height * dpr)];
    for (const c of [this.canvas, this.overlay]) if (c.width !== w || c.height !== hgt) { c.width = w; c.height = hgt; }
    // Saturn's rings need the whole width, and the tips of a tilted view a little more.
    const half = Math.min(w * (place.name === 'Saturn' ? 0.86 : 1), hgt * 0.98) / 2;
    const frame = [w / 2 / half, hgt / 2 / half];
    const lean = turnX(this.pitch);
    const spin = times(times(lean, turnZ(-(place.globe?.tilt ?? 0) * RAD)), turnY(this.yaw));

    if (gl && !gl.isContextLost()) {
      gl.viewport(0, 0, w, hgt);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const landed = ease(Math.max(0, Math.min(1, (morph - 0.66) / 0.34)));
      const leaving = before?.globe && morph < 0.22 ? before : null;
      const solid = leaving ?? (landed > 0 && place.globe ? place : null);
      // Until its map is here, the planet stays a cloud of dust.
      const bare = solid?.globe?.map && !this.maps.get(solid.globe.map)?.ready;
      if (solid?.globe && !bare) this.paintGlobe(solid, leaving ? 1 - ease(morph / 0.22) : landed, frame, half, spin, time);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(this.array);
      this.dust.use({
        uSpin: fromRows(...spin), uFrame: frame, uMorph: morph, uDistance: DISTANCE, uFocus: FOCUS, uHalf: half, uTime: time % 1000,
        uGlobe: solid && !bare && !leaving && landed > 0.9 ? place.globe!.radius : 0, uCalm: this.calm.matches ? 1 : 0,
        uBright: 1 - 0.85 * this.cut,
      });
      gl.drawArrays(gl.POINTS, 0, DUST);
    }

    const { ink } = this;
    ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink.clearRect(0, 0, width, height);
    const project = (v: Vec3) => { const k = FOCUS / (DISTANCE - v[2]) * half / dpr; return { x: width / 2 + v[0] * k, y: height / 2 - v[1] * k, near: DISTANCE - v[2] }; };
    if (this.stars.length) this.paintStars(place, spin, project, ease(Math.max(0, (morph - 0.55) / 0.45)));
    if (this.cut > 0.6 && place.globe) this.paintLayers(place, project, (this.cut - 0.6) / 0.4, width, height);
  }

  private paintGlobe({ name, globe }: Place, shown: number, frame: number[], half: number, spin: Rows, time: number) {
    const gl = this.gl!;
    const { kind, map, cell, radius, air, layers } = globe!;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.empty);
    bindTexture(gl, 0, this.atlas);
    bindTexture(gl, 1, this.maps.get(map ?? 'moon')!.texture);
    const pad = <T>(list: T[]) => Array.from({ length: 6 }, (_, i) => list[Math.min(i, list.length - 1)]);
    const uniforms: Uniforms = {
      uFrame: frame, uKind: kind, uCell: cell, uDistance: DISTANCE, uFocus: FOCUS, uRadius: radius, uPixel: 1.4 / half, uShown: shown,
      uCut: this.cut < 0.004 ? 0 : this.cut, uTime: time % 1000, uAir: air, uSun: name === 'Saturn' ? SATURN_SUN : SUN,
      uSpin: fromRows(...flip(spin)), uTilt: fromRows(...flip(turnX(this.pitch * 0.7))),
      uLayers: layers.length, uCore: layers[layers.length - 1].to,
      uDepth: new Float32Array(pad(layers.map((l) => l.to))), uHeat: new Float32Array(pad(layers.map((l) => l.color)).flat()),
      uAtlas: 0, uMap: 1,
    };
    this.globe.use(uniforms);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 3);
  }

  private paintStars(place: Place, spin: Rows, project: (v: Vec3) => { x: number; y: number; near: number }, shown: number) {
    const { ink } = this;
    const spots = this.stars.map((s) => ({ ...s, ...project(apply(spin, s.at)) }));
    ink.globalAlpha = shown;
    ink.strokeStyle = 'rgb(150 178 255 / 0.5)';
    ink.lineWidth = 1;
    ink.beginPath();
    for (const [a, b] of place.stars!.joins) { ink.moveTo(spots[a].x, spots[a].y); ink.lineTo(spots[b].x, spots[b].y); }
    ink.stroke();
    ink.textBaseline = 'middle';
    const taken: { x: number; y: number; w: number }[] = [];
    for (const s of spots.sort((a, b) => a.near - b.near)) {
      const size = s.size * DISTANCE / Math.max(1, s.near);
      const glow = ink.createRadialGradient(s.x, s.y, 0, s.x, s.y, size * 3.2);
      glow.addColorStop(0, '#fff');
      glow.addColorStop(0.16, s.color);
      glow.addColorStop(0.34, `${s.color}55`);
      glow.addColorStop(1, `${s.color}00`);
      ink.fillStyle = glow;
      ink.beginPath();
      ink.arc(s.x, s.y, size * 3.2, 0, 7);
      ink.fill();
      if (!s.named) continue;
      ink.font = `500 14px ${FONT}`;
      const w = Math.max(ink.measureText(s.name).width, 60);
      // Names near the right edge go on the other side.
      const x = s.x + size + 7 + w > this.el.clientWidth - 8 ? s.x - size - 7 - w : s.x + size + 7;
      if (taken.some((t) => x < t.x + t.w && t.x < x + w && Math.abs(t.y - s.y) < 34)) continue;
      taken.push({ x, y: s.y, w });
      ink.fillStyle = '#ece6d8';
      ink.fillText(s.name, x, s.y - 8);
      ink.font = `400 14px ${FONT}`;
      ink.fillStyle = '#a9afc0';
      ink.fillText(`${s.ly.toLocaleString()} ly`, x, s.y + 9);
    }
    ink.globalAlpha = 1;
  }

  /** Names each layer, with a line to a spot inside it. */
  private paintLayers({ globe }: Place, project: (v: Vec3) => { x: number; y: number }, shown: number, width: number, height: number) {
    const { ink } = this;
    const { layers, radius } = globe!;
    const pose = turnX(this.pitch * 0.7);
    const reach = Math.min(width, height) / 2;
    ink.globalAlpha = shown;
    ink.textBaseline = 'alphabetic';
    layers.forEach((layer, i) => {
      const left = i % 2 === 0;
      const top = i < 2;
      const last = i === layers.length - 1;
      const inner = last ? 0 : layers[i + 1].to;
      const middle = (layer.to + inner) / 2 * radius;
      const [face, rise] = [FACES[left ? 0 : 1], (top ? 1 : -1) * (last ? 0.3 : i === 0 ? 0.85 : 0.75)];
      const spot: Vec3 = last ? [left ? -layer.to * radius * 0.4 : layer.to * radius * 0.4, -layer.to * radius * 0.3, layer.to * radius * 0.85]
        : [middle * Math.cos(rise) * Math.sin(face), middle * Math.sin(rise), middle * Math.cos(rise) * Math.cos(face)];
      const at = project(apply(pose, spot));
      const edge = left ? 20 : width - 20;
      const y = height / 2 + (top ? -1 : 1) * reach * 0.86 + (top ? 0 : 6);
      ink.textAlign = left ? 'left' : 'right';
      ink.font = `600 16px ${FONT}`;
      const reachText = ink.measureText(layer.name).width;
      ink.strokeStyle = 'rgb(236 230 216 / 0.75)';
      ink.lineWidth = 1;
      ink.beginPath();
      const from = { x: edge + (left ? 1 : -1) * Math.min(reachText * 0.5, 50), y: top ? y + 26 : y - 18 };
      ink.moveTo(from.x, from.y);
      ink.lineTo(at.x, at.y);
      ink.stroke();
      ink.fillStyle = '#ece6d8';
      ink.beginPath();
      ink.arc(at.x, at.y, 3.2, 0, 7);
      ink.fill();
      ink.fillText(layer.name, edge, y);
      ink.font = `400 14px ${FONT}`;
      ink.fillStyle = '#a9afc0';
      ink.fillText(layer.note, edge, y + 18);
    });
    ink.textAlign = 'start';
    ink.globalAlpha = 1;
  }
}

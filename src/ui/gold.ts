/** The gold piece at the top of Unite Pro. One side carries the sky over this person tonight, the other the Unite sign. A finger turns it. */
import { bodyEquatorial, type BodyName } from '../astro/ephemeris';
import { h } from '../lib/dom';
import { feel } from '../lib/touch';
import { getState } from '../lib/store';
import { direction, loadStars, skyMapper } from '../pro/poster';
import { bindTexture, Program, type Vec3 } from '../render/gl';
import { FULL_VERTEX, GOLD_FRAGMENT, RELIEF_FRAGMENT } from '../render/gold-shaders';
import { constellations } from '../sky/catalogue';
import { dust } from './dust';
import { sign } from './sign-line';

const SIZE = 1536;
const TAU = Math.PI * 2;
/** How far the sky reaches towards the edge. */
const SKY = 0.845;
const ARRIVE_MS = 3200;
const TURN_MS = 1300;
const PLANETS: [BodyName, number][] = [['Venus', 15], ['Jupiter', 15], ['Saturn', 11], ['Mars', 11]];
const settle = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 4;

const sheet = () => {
  const canvas = h('canvas', { width: SIZE, height: SIZE });
  const c = canvas.getContext('2d')!;
  c.fillRect(0, 0, SIZE, SIZE);
  c.globalCompositeOperation = 'lighter';
  c.lineCap = c.lineJoin = 'round';
  return { canvas, c };
};

/** The sky this evening once it is dark, as lines and dots to be raised in the metal, and where its three brightest lights are. */
async function skySide() {
  const data = await loadStars();
  const { place } = getState();
  const evening = new Date();
  evening.setHours(21, 0, 0, 0);
  const map = skyMapper(evening, place);
  const [mid, r] = [SIZE / 2, SIZE / 2 * SKY];
  const { canvas, c } = sheet();
  const bright: { x: number; y: number; mag: number }[] = [];
  const dot = (x: number, y: number, size: number) => { c.beginPath(); c.arc(mid + x * r, mid + y * r, size, 0, TAU); c.fill(); };
  c.beginPath();
  c.arc(mid, mid, r, 0, TAU);
  c.clip();
  c.strokeStyle = '#f00';
  c.lineWidth = 3.4;
  for (const { lines } of constellations) for (const line of lines) {
    c.beginPath();
    let drawing = false;
    for (let i = 0; i < line.length; i += 2) {
      const p = map(direction(line[i], line[i + 1]));
      if (p) c[drawing ? 'lineTo' : 'moveTo'](mid + p.x * r, mid + p.y * r);
      drawing = !!p;
    }
    c.stroke();
  }
  for (let o = 0; o < data.byteLength; o += 8) {
    const mag = data.getUint8(o + 6) / 25 - 2;
    if (mag > 5.7) continue;
    const p = map([0, 2, 4].map((i) => data.getInt16(o + i, true) / 32767) as Vec3);
    if (!p) continue;
    c.fillStyle = mag < 4.2 ? '#0f0' : '#00f';
    dot(p.x, p.y, mag < 4.2 ? 2 + 13 * 10 ** (-0.17 * (mag + 1.4)) : 1.3);
    if (mag < 1.3) bright.push({ ...p, mag });
  }
  c.fillStyle = '#0f0';
  for (const [name, size] of PLANETS) {
    const { ra, dec } = bodyEquatorial(name, evening, place);
    const p = map(direction(ra, dec));
    if (p) { dot(p.x, p.y, size); bright.push({ ...p, mag: size > 12 ? -2 : 1 }); }
  }
  // Glints sit well inside, where the edge doesn't cut them off.
  return { canvas, bright: bright.filter((b) => Math.hypot(b.x, b.y) < 0.9).sort((a, b) => a.mag - b.mag).slice(0, 3).map((b) => [b.x * SKY, -b.y * SKY]) };
}

function signSide() {
  const { canvas, c } = sheet();
  c.strokeStyle = '#f00';
  c.lineWidth = 27;
  c.beginPath();
  sign(0, SIZE / 2, SIZE / 2 + 8, SIZE * 0.285).forEach(([x, y]) => c.lineTo(x, y));
  c.closePath();
  c.stroke();
  return canvas;
}

function relief(gl: WebGL2RenderingContext, program: Program, from: HTMLCanvasElement, line: number) {
  const texture = (source: HTMLCanvasElement | null) => {
    const made = gl.createTexture()!;
    bindTexture(gl, 0, made);
    if (source) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, SIZE, SIZE, 0, gl.RGBA, gl.HALF_FLOAT, null);
    ([[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const).forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
    return made;
  };
  const [flat, half, whole] = [texture(from), texture(null), texture(null)];
  const buffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
  gl.viewport(0, 0, SIZE, SIZE);
  ([[flat, half, [1 / SIZE, 0], 0], [half, whole, [0, 1 / SIZE], 1]] as const).forEach(([source, target, uStep, uLast]) => {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('No relief');
    bindTexture(gl, 0, source);
    program.use({ uFrom: 0, uStep, uLast, uLine: line, uScale: SIZE / 2048 });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(buffer);
  [flat, half].forEach((t) => gl.deleteTexture(t));
  bindTexture(gl, 0, whole);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return whole;
}

/** The first time, a phone takes a second to learn how to draw the metal. Done ahead with a few pixels, nobody waits for it. */
export function prepareGold() {
  void loadStars().catch(() => {});
  const gl = h('canvas', { width: 4, height: 4 }).getContext('webgl2');
  if (!gl) return;
  gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
  const side = gl.getExtension('KHR_parallel_shader_compile');
  const programs = [RELIEF_FRAGMENT, GOLD_FRAGMENT].map((fragment) => new Program(gl, FULL_VERTEX, fragment, ['aAt']));
  let asked = 0;
  const draw = () => {
    // Asking for a program that isn't ready would hold Home still.
    if (side && asked++ < 40 && !gl.isContextLost() && !programs.every((p) => gl.getProgramParameter(p.handle, side.COMPLETION_STATUS_KHR))) { window.setTimeout(draw, 100); return; }
    try {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const into = gl.createTexture()!;
      bindTexture(gl, 1, into);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 4, 4, 0, gl.RGBA, gl.HALF_FLOAT, null);
      const buffer = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, into, 0);
      programs.forEach((program, i) => {
        if (i) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        program.use();
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      });
      gl.flush();
    } catch { /* The page shows a picture instead when it is opened. */ }
    window.setTimeout(() => gl.getExtension('WEBGL_lose_context')?.loseContext(), 1000);
  };
  draw();
}

export function goldPiece() {
  const canvas = h('canvas', {});
  const el = h('div', { class: 'gold', 'aria-hidden': 'true' }, canvas);
  const specks = dust();
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let gl: WebGL2RenderingContext | null = null;
  let glints: number[][] = [];
  let drawing = 0;
  let born = 0;
  /** Where it was turned from, when, and the side it comes to rest on: even shows the sky, odd the sign. */
  let turn = { from: -3 * Math.PI, side: 0, at: 0, ms: ARRIVE_MS };
  let held: { x: number; yaw: number; last: number; time: number; speed: number } | null = null;
  let yaw = turn.from;
  /** The metal it is, and the one it becomes the next time its edge passes by. */
  let silver = false;
  let wanted: { silver: boolean; facing: boolean } | null = null;
  let dusty = 0;
  let before = { yaw, time: 0 };
  let [pace, paced, eased] = [0, 0, 0];
  let program: Program;

  const frame = (now: number) => {
    drawing = 0;
    if (!gl || !el.isConnected) { stop(); return; }
    born ||= now;
    turn.at ||= now;
    const age = (now - born) / 1000;
    if (!held) yaw = calm ? turn.side * Math.PI : turn.from + (turn.side * Math.PI - turn.from) * settle((now - turn.at) / turn.ms);
    const sway = calm ? 0.2 : Math.sin(age * 0.8) * 0.24;
    const pitch = calm ? -0.12 : -0.14 + Math.sin(age * 0.57 + 1) * 0.07;
    const twinkle = (i: number) => (calm || !glints[i] ? 0 : Math.max(0, Math.sin((age - 1.5 - i * 0.55) * 1.25)) ** 6 * (age > 1.5 ? 1 : 0) * (1 - i * 0.22) * Math.max(0, Math.cos(yaw + sway)));
    const facing = Math.cos(yaw + sway) > 0;
    if (wanted && (calm || facing !== wanted.facing)) { silver = wanted.silver; wanted = null; }
    const dt = Math.min(0.05, (now - before.time) / 1000 || 0);
    dusty = calm ? Number(silver) : Math.max(0, Math.min(1, dusty + (silver ? dt : -dt) * 2.5));
    specks.draw(now, dt ? Math.max(-12, Math.min(12, (yaw - before.yaw) / dt)) : 0, dusty);
    // A phone that can't keep up draws it smaller, twice at most, and the picture is stretched to the same size.
    if (before.time && now - before.time < 400) { pace += now - before.time; paced += 1; }
    if (paced === 24) {
      if (pace / paced > 26 && eased < 2) { eased += 1; canvas.width = canvas.height = Math.round(canvas.width * 0.7); }
      pace = paced = 0;
    }
    before = { yaw, time: now };
    canvas.style.opacity = calm ? '1' : String(Math.min(1, age / 0.35));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    program.use({ uFront: 0, uBack: 1, uTurn: [pitch, yaw + sway], uPixel: 2 / canvas.width, uSize: SIZE, uSilver: Number(silver), uSweep: calm ? 0 : Math.sin(age * 0.45) * 0.35,
      uGlint: new Float32Array([0, 1, 2].flatMap((i) => [...(glints[i] ?? [0, 0]), twinkle(i)])) });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!calm) next();
  };
  const next = () => { if (!drawing && gl) drawing = requestAnimationFrame(frame); };
  const stop = () => { gl?.getExtension('WEBGL_lose_context')?.loseContext(); gl = null; };
  const to = (side: number, ms = TURN_MS) => { turn = { from: yaw, side, at: 0, ms }; next(); };

  canvas.addEventListener('pointerdown', (event) => {
    if (calm) return;
    held = { x: event.clientX, yaw, last: event.clientX, time: event.timeStamp, speed: 0 };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!held) return;
    yaw = held.yaw + (event.clientX - held.x) / 90;
    held.speed = (event.clientX - held.last) / Math.max(1, event.timeStamp - held.time);
    held.last = event.clientX;
    held.time = event.timeStamp;
  });
  const letGo = () => {
    if (!held) return;
    const side = Math.round((yaw + Math.max(-4, Math.min(4, held.speed * 3))) / Math.PI);
    held = null;
    if (side !== turn.side) feel('tick');
    to(side);
  };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);

  /** Striking the piece keeps the phone busy for a moment, so whatever is to move smoothly waits for this. */
  const ready = (async () => {
    const { canvas: sky, bright } = await skySide();
    const side = Math.round(Math.min(devicePixelRatio, 2.5) * (el.clientWidth || 300));
    canvas.width = canvas.height = side;
    const made = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false });
    if (!made?.getExtension('EXT_color_buffer_float') && !made?.getExtension('EXT_color_buffer_half_float')) throw new Error('No relief');
    program = new Program(made, FULL_VERTEX, GOLD_FRAGMENT, ['aAt']);
    const raise = new Program(made, FULL_VERTEX, RELIEF_FRAGMENT, ['aAt']);
    made.bindBuffer(made.ARRAY_BUFFER, made.createBuffer());
    made.bufferData(made.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), made.STATIC_DRAW);
    made.enableVertexAttribArray(0);
    made.vertexAttribPointer(0, 2, made.FLOAT, false, 0, 0);
    const [front, back] = [relief(made, raise, sky, 1.6), relief(made, raise, signSide(), 6)];
    bindTexture(made, 0, front);
    bindTexture(made, 1, back);
    glints = bright;
    gl = made;
    canvas.addEventListener('webglcontextlost', () => { gl = null; });
    next();
  })().catch(() => { gl = null; canvas.replaceWith(h('img', { src: 'images/pro/gold.webp', alt: '' })); });

  return { el, dust: specks.el, ready,
    /** Silver from the start, for someone whose 7 days are running. */
    silver: () => { silver = true; dusty = 1; },
    /** Turns once all the way round and comes back in the other metal. */
    metal(toSilver: boolean) {
      if (toSilver === (wanted?.silver ?? silver)) return;
      wanted = { silver: toSilver, facing: Math.cos(yaw) > 0 };
      to(turn.side + (toSilver ? 2 : -2), 1500);
    },
    /** Turns over to the Unite sign, for the moment someone gets Pro. */ celebrate: () => to(turn.side + 3 - Math.abs(turn.side % 2), 1900) };
}

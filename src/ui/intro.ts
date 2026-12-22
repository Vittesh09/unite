/** The opening. Stars burst out, ease back together into a ring that turns to show the Unite sign, then it turns again to become the dial around the Moon. */
import { h } from '../lib/dom';
import { getState } from '../lib/store';
import { Program } from '../render/gl';
import { SIGN_FRAGMENT, SIGN_VERTEX, STAR_FRAGMENT, STAR_VERTEX } from '../render/opening-shaders';

const STEPS = 512;
const GATHERED = 9000;
const SKY = 1100;
/** When each part begins, in seconds. The first visit gets all of it. */
const FULL = { burst: 0, gather: 2.1, turn: 4.5, sign: 6.05, word: 6.3, leave: 7.9, open: 8.0, reveal: 8.45, fade: 9.3, end: 9.8 };
/** Every other start. It moves no faster, it only begins later: the sign is settling into shape as it appears, stays a moment and opens into the dial. */
const SHORT: typeof FULL = { burst: -9, gather: -5, turn: -1.2, sign: -0.35, word: -0.15, leave: 1.1, open: 1.15, reveal: 1.5, fade: 2.1, end: 2.5 };
/** How long the burst takes to settle, and the stars to come back together. */
const BURST = 2.7;
const GATHER = 2.6;
/** How far everything turns while it comes together, in radians. */
const SPIN = 0.9;
/** How long the ring takes to turn into the sign, and the sign into the dial. */
const TURN = 2.2;
const OPEN = 1.3;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** 0 before `from`, 1 after `from + length`, and gentle at both ends. */
const ease = (time: number, from: number, length: number) => { const t = clamp((time - from) / length); return t * t * t * (t * (t * 6 - 15) + 10); };
const out = (time: number, from: number, length: number) => 1 - (1 - clamp((time - from) / length)) ** 4;

type Point = [number, number];
/** The two edges of the Unite sign, from resources/mark.svg: once around the left loop, then the right. */
const EDGES = [
  [565, 600, 460, 500, 340, 350, 245, 350, 190, 350, 158, 395, 158, 470, 158, 590, 245, 724, 355, 724, 430, 724, 500, 665, 565, 600,
    640, 520, 710, 440, 783, 440, 822, 440, 842, 475, 842, 520, 842, 605, 785, 679, 720, 679, 665, 679, 610, 640, 565, 600],
  [565, 600, 450, 490, 350, 386, 265, 386, 222, 386, 193, 425, 193, 490, 193, 590, 270, 702, 365, 702, 435, 702, 505, 655, 565, 600,
    635, 530, 695, 471, 755, 471, 790, 471, 808, 500, 808, 540, 808, 600, 770, 657, 715, 657, 665, 657, 610, 635, 565, 600],
];

function pointOn(edge: number[], t: number): Point {
  const part = Math.min(7, Math.floor(t));
  const u = t - part;
  const v = 1 - u;
  const at = (axis: number) => v ** 3 * edge[part * 6 + axis] + 3 * v * v * u * edge[part * 6 + 2 + axis]
    + 3 * v * u * u * edge[part * 6 + 4 + axis] + u ** 3 * edge[part * 6 + 6 + axis];
  return [(at(0) - 500) / 342, (537 - at(1)) / 342];
}

/** Both edges at even steps along the line. Its depth is chosen so that the sign, seen from above, is a circle. */
export function signCurve(steps = STEPS): Float32Array {
  const fine = Array.from({ length: 4001 }, (_, i) => {
    const t = i / 500;
    const outer = pointOn(EDGES[0], t);
    const inner = pointOn(EDGES[1], t);
    const x = (outer[0] + inner[0]) / 2;
    // In front on the way out to the left and on the way back from the right, behind in between.
    const z = Math.sqrt(Math.max(0, 1 - (x / (x < 0 ? 0.9488 : 0.9503)) ** 2)) * (t < 2 || t > 6 ? 1 : -1);
    // The logo has an outline of 6 units each side, which keeps the line whole where it crosses itself.
    return { x, y: (outer[1] + inner[1]) / 2, z, half: Math.hypot(outer[0] - inner[0], outer[1] - inner[1]) / 2 + 6 / 342 };
  });
  const lengths = [0];
  for (let i = 1; i < fine.length; i += 1) {
    const a = fine[i - 1];
    const b = fine[i];
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z));
  }
  const data = new Float32Array(steps * 8);
  for (let i = 0, j = 0; i < steps; i += 1) {
    while (lengths[j] < lengths[lengths.length - 1] * i / steps) j += 1;
    const { x, y, z, half } = fine[j];
    const before = fine[Math.max(0, j - 8)];
    const after = fine[Math.min(fine.length - 1, j + 8)];
    const run = Math.hypot(after.x - before.x, after.y - before.y);
    const side = [-(after.y - before.y) / run * half, (after.x - before.x) / run * half];
    data.set([x + side[0], y + side[1], z, 1], i * 4);
    data.set([x - side[0], y - side[1], z, 1], (steps + i) * 4);
  }
  return data;
}

/** Each star that joins is given the part of the ring that lies in its own direction, so they all draw in together and no paths cross. */
function stars(curve: Float32Array) {
  const turn = Math.PI * 2;
  const homes = Array.from({ length: GATHERED }, () => {
    // A round cloud with a soft edge that reaches past the corners of the screen.
    const angle = Math.random() * turn;
    const far = 1.1 * Math.sqrt(Math.random()) * (0.75 + 0.5 * Math.random());
    return { x: Math.cos(angle) * far, y: Math.sin(angle) * far, angle: (angle - SPIN + turn) % turn };
  }).sort((a, b) => a.angle - b.angle);
  const spots = Array.from({ length: GATHERED }, () => {
    const along = Math.random();
    const i = Math.floor(along * STEPS) * 4;
    // Halfway between the two edges of the line.
    return { along, angle: (Math.atan2(curve[i + 2], (curve[i] + curve[STEPS * 4 + i]) / 2) + turn) % turn };
  });
  spots.sort((a, b) => a.angle - b.angle);
  const data = new Float32Array((GATHERED + SKY) * 8);
  for (let i = 0; i < GATHERED + SKY; i += 1) {
    if (i < GATHERED) {
      // Where it rests on the screen, how deep, and its place on the ring.
      data.set([homes[i].x, homes[i].y, -1300 + Math.random() * 1600, 1, Math.random(), Math.random(), spots[i].along, Math.random()], i * 8);
      continue;
    }
    data.set([
      (Math.random() - 0.5) * 4200, (Math.random() - 0.5) * 6400, -2600 + Math.random() * 2700, 0,
      Math.random(), Math.random(), Math.random(), Math.random(),
    ], i * 8);
  }
  return data;
}

function makeScene(canvas: HTMLCanvasElement, AT: typeof FULL) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const curve = signCurve();
  const starProgram = new Program(gl, STAR_VERTEX, STAR_FRAGMENT, ['aHome', 'aSeed']);
  const signProgram = new Program(gl, SIGN_VERTEX, SIGN_FRAGMENT);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, STEPS, 2, 0, gl.RGBA, gl.FLOAT, curve);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const starArray = gl.createVertexArray();
  gl.bindVertexArray(starArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, stars(curve), gl.STATIC_DRAW);
  [0, 1].forEach((i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16);
    gl.vertexAttribDivisor(i, 1);
  });
  const signArray = gl.createVertexArray();
  gl.enable(gl.BLEND);

  // Tilted this way only the small loop folds over, and the large one keeps its shape.
  const tilt = (t: number) => -1.5 * (1 - ease(t, AT.turn, TURN)) - (Math.PI / 2) * ease(t, AT.open, OPEN);
  // The ring spins only while it is still a circle. The sign then sways a little.
  const yaw = (t: number) => -SPIN * (1 - ease(t, AT.gather, GATHER)) + 0.09 * Math.sin((t - AT.word - 0.35) * 1.3) * ease(t, AT.word + 0.3, 0.8) * (1 - ease(t, AT.open, 0.5));
  // Quick at first, then a long, soft settle.
  const burst = (t: number) => ease(clamp((t - AT.burst) / BURST) ** 0.6, 0, 1);

  return {
    /** `dial` is where the ring of ticks around the Moon sits, in pixels from the middle of the screen. */
    draw(t: number, width: number, height: number, dial: { x: number; y: number; radius: number; angle: number }) {
      const ratio = Math.min(window.devicePixelRatio, 2.5);
      const w = Math.round(width * ratio);
      const tall = Math.round(height * ratio);
      if (canvas.width !== w || canvas.height !== tall) { canvas.width = w; canvas.height = tall; }
      gl.viewport(0, 0, w, tall);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const open = ease(t, AT.open, OPEN);
      const size = Math.min(width * 0.27, 150);
      const shutter = 0.034;
      const red = getState().nightMode;
      const formed = ease(t, AT.sign + 0.5, 0.9);
      const flat = Math.max(1 - ease(t, AT.turn, TURN), ease(t, AT.open, 0.85));
      const shared = {
        uCurve: 0, uTime: t, uFlat: flat, uTilt: tilt(t), uYaw: yaw(t), uBurst: burst(t),
        uSize: size + (dial.radius - size) * open, uView: [width / 2, height / 2],
        uCentre: [dial.x * open, height * 0.05 * (1 - open) + dial.y * open], uTint: red ? [1, 0.36, 0.28] : [1, 1, 1],
      };
      const dust = formed * (1 - open);
      const fade = 1 - ease(t, AT.fade, AT.end - AT.fade);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(signArray);
      signProgram.use({ ...shared, uSolid: clamp((t - AT.sign) / 0.2) * (1 - ease(t, AT.open + 0.15, 0.5)), uSweep: ease(t, AT.sign, 1.25) });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, STEPS * 2 + 2);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(starArray);
      starProgram.use({
        ...shared, uGather: AT.gather, uShutter: shutter, uTiltBefore: tilt(t - shutter), uYawBefore: yaw(t - shutter), uBurstBefore: burst(t - shutter), uGatherTime: GATHER, uSpin: SPIN,
        uStars: 2.4 * ease(t, 0, 0.5) * (1 - ease(t, AT.reveal, 0.7)), uRing: (0.85 - 0.62 * dust - 0.35 * open) * fade * ease(t, 0, 0.5),
        uOpen: open, uDust: 0.3 * dust, uDial: dial.angle, uFlow: 0.05 * (Math.min(t, AT.open) - AT.turn),
      });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, GATHERED + SKY);
    },
    release: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  };
}

/** How far the dial around the Moon is turned, in radians. */
const dialAngle = () => -Number(/-?[\d.]+/.exec(document.querySelector('.moon-dial g')?.getAttribute('transform') ?? '')?.[0] ?? 0) * Math.PI / 180;

/** Plays at every fresh start, in full on the first visit. A tap skips it. Resolves once the app is in view. */
export function playIntro(full: boolean): Promise<void> {
  const AT = full ? FULL : SHORT;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) return Promise.resolve();
  const canvas = h('canvas', { 'aria-hidden': 'true' });
  let scene: ReturnType<typeof makeScene> = null;
  try { scene = makeScene(canvas, AT); } catch { /* The app simply opens without it. */ }
  if (!scene) return Promise.resolve();

  return new Promise((resolve) => {
    const shade = h('div', { class: 'intro-shade' });
    const letters = [...'Unite'].map((letter) => h('span', {}, letter));
    const word = h('div', { class: 'intro-word', 'aria-hidden': 'true' }, letters);
    const intro = h('button', { type: 'button', class: 'intro', 'aria-label': 'Skip opening', onclick: () => finish() }, shade, canvas, word);
    let time = 0;
    let last = 0;
    let frame = 0;
    let done = false;

    const finish = () => {
      if (done) return;
      done = true;
      intro.classList.add('is-done');
      window.setTimeout(() => { cancelAnimationFrame(frame); intro.remove(); scene!.release(); resolve(); }, 350);
    };
    const step = (now: number) => {
      // If a frame is late the opening waits for it instead of jumping ahead.
      time += last ? Math.min(0.04, (now - last) / 1000) : 0;
      last = now;
      const { innerWidth: width, innerHeight: height } = window;
      const box = document.querySelector('.moon-time')?.getBoundingClientRect();
      const dial = box?.width ? { x: box.left + box.width / 2 - width / 2, y: height / 2 - box.top - box.height / 2, radius: box.width / 2, angle: dialAngle() }
        : { x: 0, y: height * 0.15, radius: width * 0.4, angle: 0 };
      try { scene!.draw(time, width, height, dial); } catch { finish(); }
      shade.style.opacity = String(1 - ease(time, AT.reveal, 0.8));
      const gone = ease(time, AT.leave, 0.35);
      letters.forEach((letter, i) => {
        // The letters come together.
        const near = out(time, AT.word + Math.abs(i - 2) * 0.05, 1.0);
        letter.style.opacity = String(ease(time, AT.word, 0.7) * (1 - gone));
        letter.style.transform = `translateX(${(i - 2) * (1 - near) * 0.7}em)`;
      });
      if (time >= AT.end) finish();
      frame = requestAnimationFrame(step);
    };
    document.body.append(intro);
    frame = requestAnimationFrame(step);
  });
}

/** Saturn, drawn the way the app draws it. It stays where it is; only the grains in its rings and its moons go slowly round. */
import { GLOBE_FRAGMENT, GLOBE_VERTEX } from '../../src/render/cosmos-shaders';
import { fromRows, normalize, Program, type Vec3 } from '../../src/render/gl';
import { calm, whileSeen } from './track';

const [DISTANCE, FOCUS, RAD] = [3.6, 2.66, Math.PI / 180];
const SUN = normalize([-0.58, 0.4, 0.72]);
const TILT = 20 * RAD;

/** Distance in Saturn's radii, how fast it goes, where it starts, and how bright it is. The nearer, the faster, as in the real rings. */
const GRAINS = Array.from({ length: 620 }, (_, i) => {
  const roll = (n: number) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
  const r = 1.3 + roll(1) * 0.94;
  return { r: Math.abs(r - 1.99) < 0.05 ? r - 0.1 : r, start: roll(2) * 7, bright: 0.25 + roll(3) ** 3 * 0.75, size: 0.5 + roll(4) * 0.8 };
});
const MOONS = [{ r: 2.62, start: 0.6, size: 2 }, { r: 3.05, start: 3.4, size: 2.6 }, { r: 3.8, start: 5, size: 4.2 }];
const speed = (r: number) => 0.16 / r ** 1.5;

export function saturn(box: HTMLElement) {
  const [globe, dots] = [document.createElement('canvas'), document.createElement('canvas')];
  const gl = globe.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true });
  const ink = dots.getContext('2d');
  // Without 3D the picture that is already there stays.
  if (!gl || !ink) return;
  let program: Program;
  const setUp = () => { program = new Program(gl, GLOBE_VERTEX, GLOBE_FRAGMENT); gl.bindVertexArray(gl.createVertexArray()); };
  setUp();
  globe.addEventListener('webglcontextlost', (e) => e.preventDefault());
  globe.addEventListener('webglcontextrestored', setUp);

  let running = false;
  let ready = false;
  let last = 0;

  function paint(now: number) {
    const [width, height] = [box.clientWidth, box.clientHeight];
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const [w, h] = [Math.round(width * dpr), Math.round(height * dpr)];
    for (const c of [globe, dots]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const time = calm.matches ? 12 : now / 1000;
    const half = Math.min(w * 0.42, h * 0.62);
    const pitch = 18.5 * RAD;
    const roll = -TILT;
    const [cp, sp, cr, sr] = [Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
    // Rolled first, then leaned towards us. Rows turn a point of Saturn's own into one in front of the camera.
    const rows: [Vec3, Vec3, Vec3] = [[cr, -sr, 0], [cp * sr, cp * cr, -sp], [sp * sr, sp * cr, cp]];
    const back: [Vec3, Vec3, Vec3] = [[rows[0][0], rows[1][0], rows[2][0]], [rows[0][1], rows[1][1], rows[2][1]], [rows[0][2], rows[1][2], rows[2][2]]];
    const radius = 0.6;
    if (!gl!.isContextLost()) {
      gl!.viewport(0, 0, w, h);
      gl!.clearColor(0, 0, 0, 0);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
      program.use({
        uFrame: [w / 2 / half, h / 2 / half], uKind: 4, uCell: [0, 0], uDistance: DISTANCE, uFocus: FOCUS, uRadius: radius, uPixel: 1.4 / half, uShown: 1,
        uCut: 0, uTime: time % 1000, uTurn: 0, uAir: [0.3, 0.25, 0.16], uSun: SUN, uSpin: fromRows(...back), uTilt: fromRows([1, 0, 0], [0, 1, 0], [0, 0, 1]),
        uLayers: 1, uCore: 0.5, uDepth: new Float32Array(6), uHeat: new Float32Array(18), uAtlas: 0, uMap: 0,
      });
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 3);
    }
    const c = ink!;
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#fff8e7';
    const place = (r: number, start: number) => {
      const turn = start - time * speed(r);
      const [x, z] = [Math.cos(turn) * r * radius, Math.sin(turn) * r * radius];
      const v = [rows[0][0] * x + rows[0][2] * z, rows[1][0] * x + rows[1][2] * z, rows[2][0] * x + rows[2][2] * z];
      const k = FOCUS / (DISTANCE - v[2]) * half;
      const off = Math.hypot(v[0], v[1]) * DISTANCE / (DISTANCE - v[2]);
      return { x: w / 2 + v[0] * k, y: h / 2 - v[1] * k, k, hidden: v[2] < 0 && off < radius * 1.02, dark: (v[0] * SUN[0] + v[1] * SUN[1] + v[2] * SUN[2]) < 0 && Math.hypot(v[0] - SUN[0] * (v[0] * SUN[0] + v[1] * SUN[1] + v[2] * SUN[2]), v[1] - SUN[1] * (v[0] * SUN[0] + v[1] * SUN[1] + v[2] * SUN[2]), v[2] - SUN[2] * (v[0] * SUN[0] + v[1] * SUN[1] + v[2] * SUN[2])) < radius };
    };
    for (const g of GRAINS) {
      const p = place(g.r, g.start);
      if (p.hidden || p.dark) continue;
      c.globalAlpha = g.bright * 0.8;
      const s = g.size * dpr;
      c.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    for (const m of MOONS) {
      const p = place(m.r, m.start);
      if (p.hidden) continue;
      const s = m.size * dpr;
      c.globalAlpha = 0.16;
      c.beginPath(); c.arc(p.x, p.y, s * 2.6, 0, 7); c.fill();
      c.globalAlpha = 1;
      c.beginPath(); c.arc(p.x, p.y, s, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
    if (!ready) { ready = true; box.append(globe, dots); box.classList.add('is-drawn'); }
  }
  const frame = (now: number) => {
    if (!running) return;
    requestAnimationFrame(frame);
    // Thirty a second is smooth for something this slow, and kind to a phone.
    if (now - last < 30) return;
    last = now;
    paint(now);
  };
  whileSeen(box, (seen) => {
    if (seen && calm.matches) paint(0);
    const run = seen && !calm.matches;
    if (run && !running) { running = true; requestAnimationFrame(frame); }
    if (!run) running = false;
  });
  addEventListener('resize', () => { if (calm.matches && ready) paint(0); });
}

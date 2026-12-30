/** What a phone turned towards Orion shows, for the welcome page about Astro Walk. */
import { loadStars } from '../pro/poster';
import type { Vec3 } from '../render/gl';
import { constellations } from '../sky/catalogue';
import { trace, type Points } from './sign-line';

const RAD = Math.PI / 180;
const NEAR = constellations.filter((c) => ['Orion', 'Taurus', 'Gemini', 'Canis Major', 'Canis Minor', 'Auriga', 'Monoceros', 'Perseus', 'Aries'].includes(c.name));
const FONT = '"Anek Latin Variable", sans-serif';
const place = (ra: number, dec: number): Vec3 => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
const NAMES = [{ name: 'Betelgeuse', at: place(86.6, 4.4), dx: 0, align: 'left' }, { name: 'Rigel', at: place(78.63, -8.2), dx: -9, align: 'right' }] as const;
const TITLE = place(84, -13.4);
const LINES = NEAR.map((c) => ({
  main: c.name === 'Orion', name: c.name, label: place(c.label.ra, c.label.dec),
  lines: c.lines.map((l) => Array.from({ length: l.length / 2 }, (_, i) => place(l[i * 2], l[i * 2 + 1]))),
}));

interface Star { at: Vec3; size: number; light: number; tone: string; faint: boolean; beat: number }
interface Look {
  /** The middle of the view, in degrees and on the screen. */
  ra: number; dec: number; x: number; y: number;
  /** Pixels to a degree. */
  unit: number;
  width: number;
  /** Where the sky fades out above the words. */
  floor: number;
  alpha: number;
  /** From 0 to 1, how far Orion stands out. */
  found: number;
  time: number;
  /** The phone's outline, and half its height. */
  phone: Points; tall: number;
}

export function orionView() {
  let stars: Star[] = [];

  async function prepare() {
    if (stars.length) return;
    const data = await loadStars();
    const middle = place(66, 6);
    const list: Star[] = [];
    for (let i = 0; i < data.byteLength; i += 8) {
      const mag = data.getUint8(i + 6) / 25 - 2;
      if (mag > 6.3) continue;
      const at = [0, 2, 4].map((o) => data.getInt16(i + o, true) / 32767) as Vec3;
      if (at[0] * middle[0] + at[1] * middle[1] + at[2] * middle[2] < 0.6) continue;
      const bv = data.getUint8(i + 7) / 100 - 0.5;
      list.push({
        at, faint: mag > 5.6, size: Math.max(0.5, 3 * 10 ** (-0.15 * mag)), light: Math.min(1, (7 - mag) / 4.5),
        tone: bv > 1.1 ? '#ffcf9f' : bv > 0.5 ? '#fff2de' : '#dce7ff', beat: i,
      });
    }
    // Stars of one colour together, so the pen changes colour only twice.
    stars = list.sort((a, b) => a.tone.localeCompare(b.tone));
  }

  function draw(ink: CanvasRenderingContext2D, view: Look) {
    const { x, y, unit, width, floor, alpha, found, time, phone, tall } = view;
    if (alpha <= 0) return;
    const [front, right] = [place(view.ra, view.dec), [Math.sin(view.ra * RAD), -Math.cos(view.ra * RAD), 0]];
    const up = place(view.ra, view.dec + 90);
    const at = (v: Vec3): [number, number] | null => {
      const near = v[0] * front[0] + v[1] * front[1] + v[2] * front[2];
      if (near < 0) return null;
      const m = 2 / (1 + near) / RAD * unit;
      return [x + m * (v[0] * right[0] + v[1] * right[1]), y - m * (v[0] * up[0] + v[1] * up[1] + v[2] * up[2])];
    };
    const field = (inside: boolean) => {
      const [left, wide] = inside ? [x - tall * 0.62, x + tall * 0.62] : [-9, width + 9];
      const [top, foot] = inside ? [y - tall * 1.05, y + tall * 1.05] : [-9, floor];
      for (const star of stars) {
        if (star.faint && !inside) continue;
        const p = at(star.at);
        if (!p || p[0] < left || p[0] > wide || p[1] < top || p[1] > foot) continue;
        const low = inside ? 1 : 0.75 * Math.min(1, (floor - p[1]) / 170);
        ink.globalAlpha = alpha * low * star.light * (0.9 + 0.1 * Math.sin(time * 3 + star.beat));
        if (ink.fillStyle !== star.tone) ink.fillStyle = star.tone;
        ink.beginPath();
        ink.arc(p[0], p[1], star.size * (inside ? 1.1 : 0.8), 0, 7);
        ink.fill();
      }
    };
    ink.save();
    field(false);
    trace(ink, phone);
    ink.clip();
    ink.globalAlpha = alpha;
    const night = ink.createLinearGradient(0, y - tall, 0, y + tall);
    night.addColorStop(0, '#0a1130');
    night.addColorStop(1, '#14214e');
    ink.fillStyle = night;
    ink.fillRect(x - tall, y - tall * 1.2, tall * 2, tall * 2.4);
    ink.strokeStyle = '#a9c0ff';
    LINES.forEach(({ main, lines }) => {
      ink.lineWidth = main ? 1.2 + 0.7 * found : 1;
      ink.globalAlpha = alpha * (main ? 0.45 + 0.55 * found : 0.34);
      ink.beginPath();
      lines.forEach((line) => line.forEach((v, i) => { const p = at(v); if (p) { if (i) ink.lineTo(...p); else ink.moveTo(...p); } }));
      ink.stroke();
    });
    field(true);
    // Words grow with the phone, never below what can be read.
    const size = Math.max(12, unit * 1.38);
    const write = (text: string, v: Vec3, color: string, light: number, font: string, dx = 0, dy = 4, align: CanvasTextAlign = 'center') => {
      const p = at(v);
      if (!p || light <= 0) return;
      ink.globalAlpha = alpha * light;
      ink.fillStyle = color;
      ink.font = `${font} ${FONT}`;
      ink.textAlign = align;
      ink.fillText(text, p[0] + dx, p[1] + dy);
    };
    LINES.forEach(({ main, name, label }) => { if (!main) write(name, label, '#b8c6f0', 0.6, `500 ${size}px`, 0, 0); });
    NAMES.forEach(({ name, at: v, dx, align }) => write(name, v, '#f2ecdd', found, `500 ${size}px`, dx, 4, align));
    write('Orion', TITLE, '#ffffff', found, `300 ${size * 2}px`, 0, 16);
    ink.restore();
  }
  return { prepare, draw };
}

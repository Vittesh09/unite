/** Draws the whole sky over one place at one moment, as a print. */
import { bodyDirection, bodyEquatorial, bodyMagnitude, horizonFrame, moonInfo, type BodyName, type LatLon } from '../astro/ephemeris';
import { dot, type Vec3 } from '../render/gl';
import { constellations, starColor } from '../sky/catalogue';
import { birthStar } from './nakshatra';
import { moonThatDay } from './whole-day';

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const STAR_BYTES = 8;
export const FONT = '"Anek Latin Variable", "Anek Devanagari Variable", system-ui, sans-serif';

/** 11 by 14.7 inches at 300 dots an inch. iPhones refuse a canvas much bigger than this. */
export const PRINT = { width: 3300, height: 4400 };

export const STYLES = {
  Midnight: { paper: '#000000', disc: ['#0b1226', '#04060e'], ink: '#ece6d8', quiet: '#a9afc0', line: 'rgb(150 175 240 / 0.5)', stars: true },
  Dusk: { paper: '#171b3c', disc: ['#2a2f63', '#11142f'], ink: '#f6e3cf', quiet: '#c3b7cf', line: 'rgb(246 200 170 / 0.5)', stars: false },
  Paper: { paper: '#f3f2ee', disc: ['#ffffff', '#faf9f6'], ink: '#14182a', quiet: '#5a6076', line: 'rgb(20 24 42 / 0.38)', stars: false },
} as const;
export type StyleName = keyof typeof STYLES;

export interface Poster { date: Date; place: LatLon; placeName: string; zone: string; title: string; style: StyleName; names: boolean; /** A birth, which also gets the sound for a name. */ born?: boolean; /** The calendar day, when the time isn’t known. Then the words say only what held all that day. */ dayOnly?: string; /** The rising sign. Left out when the time or place isn’t known. */ lagna?: { name: string; english: string } }

export const direction = (ra: number, dec: number): Vec3 => [Math.cos(dec * RAD) * Math.cos(ra * RAD), Math.cos(dec * RAD) * Math.sin(ra * RAD), Math.sin(dec * RAD)];
const PLANETS: [BodyName, string][] = [['Venus', '#fff3cf'], ['Jupiter', '#ffe0b4'], ['Saturn', '#f2d58e'], ['Mars', '#ff9a6b'], ['Mercury', '#d8d2c8']];

/** Where a point of the sky lands on the disc, seen lying on your back with north at the top. Null below the horizon. */
export function skyMapper(date: Date, place: LatLon) {
  const { N, E, Z } = horizonFrame(date, place);
  return (v: Vec3) => {
    const up = dot(v, Z);
    // East is on the left because the map is held overhead.
    return up <= 0 ? null : { x: -dot(v, E) / (1 + up), y: -dot(v, N) / (1 + up) };
  };
}

const QUARTERS = ['first', 'second', 'third', 'fourth'];

/** On a tall picture the sky sits near the middle. On a print it sits high, with the words closer beneath. */
export const dropFor = (ratio: number) => (ratio > 1.5 ? ratio * 50 - 54 : ratio * 50 - 50 * PRINT.height / PRINT.width);

let stars: Promise<DataView> | null = null;
/** Eight bytes a star: direction, brightness and colour. */
export const loadStars = () => (stars ??= fetch('sky/stars.bin').then((r) => r.arrayBuffer()).then((b) => new DataView(b)).catch((e) => { stars = null; throw e; }));

export const loadFonts = () => Promise.all([`250 expanded 40px ${FONT}`, `400 40px ${FONT}`].map((f) => document.fonts.load(f, 'Aअ'))).catch(() => {});

/** `ratio` is height over width: 4:3 for a print, taller for a phone's wallpaper. With `pause` it is drawn in pieces, so the page can keep moving. */
export async function drawPoster(canvas: HTMLCanvasElement, width: number, poster: Poster, ratio = PRINT.height / PRINT.width, pause?: () => Promise<void>) {
  const data = await loadStars();
  await loadFonts();
  const style = STYLES[poster.style];
  canvas.width = width;
  canvas.height = Math.round(width * ratio);
  const ctx = canvas.getContext('2d')!;
  // Work in hundredths of the poster's width.
  const u = width / 100;
  ctx.scale(u, u);
  ctx.fillStyle = style.paper;
  ctx.fillRect(0, 0, 100, 100 * ratio + 1);
  ctx.translate(0, dropFor(ratio));
  const [cx, cy, r] = [50, 50, 40];
  const map = skyMapper(poster.date, poster.place);
  const at = (v: Vec3) => { const p = map(v); return p && { x: cx + p.x * r, y: cy + p.y * r }; };
  const circle = (x: number, y: number, size: number) => { ctx.beginPath(); ctx.arc(x, y, size, 0, TAU); };

  const disc = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  disc.addColorStop(0, style.disc[0]);
  disc.addColorStop(1, style.disc[1]);
  ctx.fillStyle = disc;
  circle(cx, cy, r);
  ctx.fill();
  ctx.save();
  circle(cx, cy, r);
  ctx.clip();

  // All 41,000 stars: the faint ones gather into the Milky Way by themselves.
  for (let o = 0; o < data.byteLength; o += STAR_BYTES) {
    if (pause && o && o % (STAR_BYTES * 5000) === 0) await pause();
    const p = at([data.getInt16(o, true) / 32767, data.getInt16(o + 2, true) / 32767, data.getInt16(o + 4, true) / 32767]);
    if (!p) continue;
    const mag = data.getUint8(o + 6) / 25 - 2;
    ctx.globalAlpha = mag > 6 ? 0.45 : mag > 4.5 ? 0.75 : 1;
    ctx.fillStyle = style.stars ? starColor(data.getUint8(o + 7) / 100 - 0.5) : style.ink;
    circle(p.x, p.y, Math.max(0.045, 0.62 * 10 ** (-0.135 * (mag + 1))));
    ctx.fill();
  }
  await pause?.();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = style.line;
  ctx.lineWidth = 0.13;
  ctx.lineJoin = 'round';
  for (const c of constellations) for (const line of c.lines) {
    ctx.beginPath();
    let open = false;
    for (let i = 0; i < line.length; i += 2) {
      const p = at(direction(line[i], line[i + 1]));
      if (!p) { open = false; continue; }
      if (open) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
      open = true;
    }
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (poster.names) {
    ctx.fillStyle = style.quiet;
    ctx.font = `400 1.15px ${FONT}`;
    for (const c of constellations) {
      const p = at(direction(c.label.ra, c.label.dec));
      if (p && Math.hypot(p.x - cx, p.y - cy) < r - 5) ctx.fillText(c.name, p.x, p.y);
    }
  }
  const label = (text: string, x: number, y: number) => {
    ctx.font = `500 1.5px ${FONT}`;
    ctx.fillStyle = style.ink;
    ctx.textAlign = x > cx + r * 0.6 ? 'right' : 'left';
    ctx.fillText(text, x + (ctx.textAlign === 'right' ? -1.4 : 1.4), y);
  };
  for (const [name, colour] of PLANETS) {
    const eq = bodyEquatorial(name, poster.date, poster.place);
    const p = at(direction(eq.ra, eq.dec));
    if (!p) continue;
    ctx.fillStyle = style.stars ? colour : style.ink;
    circle(p.x, p.y, Math.max(0.4, 0.62 - 0.06 * bodyMagnitude(name, poster.date)));
    ctx.fill();
    label(name, p.x, p.y);
  }
  const moonEq = bodyEquatorial('Moon', poster.date, poster.place);
  const moonAt = at(direction(moonEq.ra, moonEq.dec));
  if (moonAt) {
    const { lit } = moonInfo(poster.date);
    const sunEq = bodyEquatorial('Sun', poster.date, poster.place);
    // The bright side faces the Sun, along the shortest way there.
    const [m, s] = [direction(moonEq.ra, moonEq.dec), direction(sunEq.ra, sunEq.dec)];
    const near = at(m.map((x, i) => x + (s[i] - x * dot(m, s)) * 0.02) as Vec3);
    ctx.save();
    ctx.translate(moonAt.x, moonAt.y);
    if (near) ctx.rotate(Math.atan2(near.y - moonAt.y, near.x - moonAt.x));
    const size = 2;
    const [bright, dark] = poster.style === 'Paper' ? ['#ffffff', '#14182a'] : ['#fbf6e8', '#2b3046'];
    ctx.fillStyle = dark;
    circle(0, 0, size);
    ctx.fill();
    ctx.fillStyle = bright;
    ctx.beginPath();
    ctx.arc(0, 0, size, -Math.PI / 2, Math.PI / 2);
    // The edge of the shadow is half an ellipse that bulges one way before half Moon and the other way after.
    ctx.ellipse(0, 0, size * Math.abs(2 * lit - 1), size, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5);
    ctx.fill();
    ctx.strokeStyle = style.ink;
    ctx.lineWidth = 0.1;
    circle(0, 0, size);
    ctx.stroke();
    ctx.restore();
    label('Moon', moonAt.x + 1.6, moonAt.y);
  }
  ctx.restore();
  await pause?.();

  // An instrument's rim: a tick every two degrees, longer every ten.
  ctx.strokeStyle = style.ink;
  for (let a = 0; a < 360; a += 2) {
    const [sin, cos] = [Math.sin(a * RAD), Math.cos(a * RAD)];
    ctx.lineWidth = a % 10 ? 0.07 : 0.14;
    ctx.beginPath();
    ctx.moveTo(cx + sin * (r + 0.9), cy + cos * (r + 0.9));
    ctx.lineTo(cx + sin * (r + (a % 10 ? 1.6 : 2.2)), cy + cos * (r + (a % 10 ? 1.6 : 2.2)));
    ctx.stroke();
  }
  ctx.lineWidth = 0.16;
  circle(cx, cy, r);
  ctx.stroke();
  ctx.fillStyle = style.ink;
  ctx.textAlign = 'center';
  ctx.font = `500 2px ${FONT}`;
  ([['N', 0, -1], ['E', -1, 0], ['S', 0, 1], ['W', 1, 0]] as const).forEach(([name, x, y]) => ctx.fillText(name, cx + x * (r + 4.2), cy + y * (r + 4.2)));

  // The words, with the title shrunk to fit if it is long.
  const title = poster.title.trim();
  // Safari ignores the font's wide letters on a canvas, so there they are widened by hand.
  const widthOf = (stretch: string) => { ctx.font = `250 ${stretch} 7px ${FONT}`; return ctx.measureText('Night').width; };
  const widen = widthOf('expanded') > widthOf('normal') * 1.05 ? 1 : 1.22;
  let size = 7;
  do { ctx.font = `250 expanded ${size}px ${FONT}`; size -= 0.2; } while (title && size > 2.4 && ctx.measureText(title).width * widen > 84);
  ctx.save();
  ctx.translate(50, 105.5);
  ctx.scale(widen, 1);
  ctx.fillText(title, 0, 0);
  ctx.restore();
  const { place, placeName } = poster;
  const day = posterDay(poster);
  const side = (value: number, plus: string, minus: string) => `${Math.abs(value).toFixed(2)}° ${value < 0 ? minus : plus}`;
  const when = poster.born ? `Born ${day}, ${placeName}` : `${placeName}, ${day}`;
  ctx.font = `400 2.8px ${FONT}`;
  // A long place name makes the line a little smaller, so it stays inside the paper.
  ctx.font = `400 ${2.8 * Math.min(1, 86 / ctx.measureText(when).width)}px ${FONT}`;
  ctx.fillText(when, 50, 113.2);
  ctx.fillStyle = style.quiet;
  ctx.font = `400 2.3px ${FONT}`;
  ctx.fillText(moonWords(poster), 50, 118);
  if (poster.lagna) ctx.fillText(`Lagna ${poster.lagna.name}, ${poster.lagna.english}`, 50, 122.2);
  ctx.fillText(`${side(place.lat, 'N', 'S')}, ${side(place.lon, 'E', 'W')}`, 50, poster.lagna ? 126.4 : 122.2);
}

/** The day, with its time only when that is known. */
export const posterDay = ({ date, zone, dayOnly }: Poster) => new Intl.DateTimeFormat('en-IN', { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', ...(dayOnly ? {} : { hour: 'numeric', minute: '2-digit' }) }).format(date);

/** The line about the Moon, or for a birth its star. */
export function moonWords({ date, zone, born, dayOnly }: Poster) {
  if (dayOnly) {
    const { phase, nakshatras: [star, other] } = moonThatDay(dayOnly, zone);
    return other ? phase : `${phase}. The Moon in ${star.name}, ${star.hindi}`;
  }
  const { nakshatra, quarter, sound } = birthStar(date);
  const { name, lit } = moonInfo(date);
  return born ? `${nakshatra.name}, ${nakshatra.hindi}, ${QUARTERS[quarter]} quarter. Name sound ${sound.join(', ')}`
    : `${name}, ${Math.round(lit * 100)}% lit. The Moon in ${nakshatra.name}, ${nakshatra.hindi}`;
}

/** Daylight hides the stars, so the poster says when it shows what was really there but unseen. */
export const isDaytime = (date: Date, place: LatLon) => bodyDirection('Sun', date, place).alt > -6;

/** The small line at the foot of a free poster. */
export function madeWith(canvas: HTMLCanvasElement, name: StyleName) {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = STYLES[name].quiet;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 ${width * 0.02}px ${FONT}`;
  // Clear of the words above it, and inside the edge a frame covers.
  ctx.fillText('Made with Unite', width / 2, height > width * 1.5 ? height * 0.955 : height - width * 0.031);
}

/** Repeats the word across the picture, so a photo of the screen is no use as a print. */
export function watermark(canvas: HTMLCanvasElement, ink: string) {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-0.5);
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.font = `500 ${width * 0.05}px ${FONT}`;
  for (let row = -9; row <= 9; row += 1) for (let column = -3; column <= 3; column += 1) {
    ctx.fillText('Unite preview', (column + (row % 2) / 2) * width * 0.44, row * width * 0.15);
  }
}

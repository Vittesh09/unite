/** The real sky, very faint, behind the welcome pages: the Milky Way and its stars by galactic longitude and latitude. Drawn once, then only moved. */
import { h } from '../lib/dom';
import { loadStars } from '../pro/poster';

const RAD = Math.PI / 180;
/** Pixels to a degree, and the part of the sky that is drawn. */
const SCALE = 9.4;
const LON = [-75, 80];
const LAT = 52;
const WIDTH = (LON[1] - LON[0]) * SCALE;
const HEIGHT = LAT * 2 * SCALE;
/** J2000 equatorial to galactic. */
const GALAXY = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.44482963, 0.7469822445], [-0.867666149, -0.1980763734, 0.4559837762]];

export function driftingSky() {
  const haze = h('canvas', { class: 'sky-haze' });
  const dots = h('canvas', { class: 'sky-dots' });
  const layers = [haze, dots].map((c) => h('div', { class: 'sky-layer' }, c));
  const el = h('div', { class: 'tour-sky', 'aria-hidden': 'true' }, h('div', { class: 'sky-turn' }, layers), h('i', { class: 'sky-calm' }));

  async function drawHaze() {
    const map = new Image();
    map.src = 'images/milky-way.webp';
    await map.decode();
    [haze.width, haze.height] = [WIDTH, HEIGHT];
    const px = map.width / 360;
    const ink = haze.getContext('2d')!;
    ink.imageSmoothingQuality = 'high';
    // Longitude grows to the left, as on the sky.
    ink.drawImage(map, map.width / 2 - LON[1] * px, map.height / 2 - LAT * px, (LON[1] - LON[0]) * px, LAT * 2 * px, 0, 0, WIDTH, HEIGHT);
  }
  async function drawDots() {
    const data = await loadStars();
    const ratio = Math.min(devicePixelRatio || 1, 2);
    [dots.width, dots.height] = [WIDTH * ratio, HEIGHT * ratio];
    const ink = dots.getContext('2d')!;
    ink.scale(ratio, ratio);
    for (let i = 0; i < data.byteLength; i += 8) {
      const mag = data.getUint8(i + 6) / 25 - 2;
      if (mag > 6.5) continue;
      const v = [0, 2, 4].map((o) => data.getInt16(i + o, true) / 32767);
      const [x, y, z] = GALAXY.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
      const [lon, lat] = [Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z))) / RAD];
      if (lon < LON[0] || lon > LON[1] || Math.abs(lat) > LAT) continue;
      const bv = data.getUint8(i + 7) / 100 - 0.5;
      ink.globalAlpha = Math.min(1, (7.4 - mag) / 5);
      ink.fillStyle = bv > 1.1 ? '#ffd9b4' : bv > 0.5 ? '#fff4e2' : '#dfe8ff';
      ink.beginPath();
      ink.arc((LON[1] - lon) * SCALE, (LAT - lat) * SCALE, Math.max(0.45, 1.9 * 10 ** (-0.13 * mag)), 0, 7);
      ink.fill();
    }
  }
  return {
    el,
    /** Settles once it is drawn. Without it the pages are simply black. */
    ready: Promise.all([drawHaze(), drawDots()]).then(() => {}, () => {}),
    /** Glides on a little with each page. */
    step(n: number) { el.style.setProperty('--step', String(n)); el.classList.toggle('is-dim', n === 2); },
  };
}

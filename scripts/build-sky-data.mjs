/**
 * Builds the star catalogue and sky names from d3-celestial (BSD-3-Clause).
 * Only needed when the data changes: node scripts/build-sky-data.mjs path/to/d3-celestial/data
 *
 * public/sky/stars.bin   8 bytes a star, brightest first: x y z (int16, J2000 unit vector), magnitude, colour
 * src/data/sky.json      names, constellations and deep-sky objects
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const source = process.argv[2];
if (!source) throw new Error('Pass the path to d3-celestial’s data folder.');
const read = (name) => JSON.parse(readFileSync(join(source, `${name}.json`), 'utf8'));
const round = (n, digits = 3) => Number(n.toFixed(digits));
const degrees = (lon) => round((lon + 360) % 360);

const stars = read('stars.8').features
  .map((f) => ({ hip: String(f.id), mag: f.properties.mag, bv: Number(f.properties.bv) || 0, lonLat: f.geometry.coordinates }))
  .sort((a, b) => a.mag - b.mag);
const bytes = Buffer.alloc(stars.length * 8);
stars.forEach(({ mag, bv, lonLat: [lon, lat] }, i) => {
  const [ra, dec] = [lon * Math.PI / 180, lat * Math.PI / 180];
  [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]
    .forEach((v, axis) => bytes.writeInt16LE(Math.round(v * 32767), i * 8 + axis * 2));
  bytes.writeUInt8(Math.max(0, Math.min(255, Math.round((mag + 2) * 25))), i * 8 + 6);
  bytes.writeUInt8(Math.max(0, Math.min(255, Math.round((bv + 0.5) * 100))), i * 8 + 7);
});
writeFileSync('public/sky/stars.bin', bytes);

const constellations = read('constellations').features;
const genitive = Object.fromEntries(constellations.map((f) => [f.id.slice(0, 3), f.properties.gen]));
const names = read('starnames');
const namedStars = stars.flatMap(({ hip, mag, bv, lonLat }) => {
  const n = names[hip];
  if (!n || mag > 6.5 || !(n.name || (n.bayer && mag < 4.6))) return [];
  const bayer = n.bayer && genitive[n.c] ? `${n.bayer} ${genitive[n.c]}` : '';
  return [[n.name || bayer, n.name ? bayer : '', degrees(lonLat[0]), round(lonLat[1]), mag, round(bv, 2)]];
});

const SOUTHERN = {
  'Cr 399': 'Coathanger', 'IC 2602': 'Southern Pleiades', 'PGC 17223': 'Large Magellanic Cloud', 'NGC 292': 'Small Magellanic Cloud',
  'Cr 39': 'Alpha Persei Cluster', 'C 41': 'Hyades', 'Cr 256': 'Coma Star Cluster', 'NGC 104': '47 Tucanae',
  'NGC 869': 'Double Cluster (h Persei)', 'NGC 884': 'Double Cluster (χ Persei)', 'NGC 2244': 'Rosette Cluster',
  'NGC 2264': 'Christmas Tree Cluster', 'NGC 3372': 'Carina Nebula', 'NGC 3532': 'Wishing Well Cluster', 'NGC 5139': 'Omega Centauri',
  'NGC 2516': 'Southern Beehive', 'IC 2391': 'Omicron Velorum Cluster', 'NGC 6231': 'NGC 6231', 'NGC 2362': 'Tau Canis Majoris Cluster',
};
const TYPE = {
  gc: 'Globular cluster', oc: 'Star cluster', s: 'Galaxy', e: 'Galaxy', i: 'Galaxy', sd: 'Galaxy', sfr: 'Nebula', en: 'Nebula', rn: 'Nebula',
  pn: 'Planetary nebula', snr: 'Supernova remnant', pos: 'Star group',
};
/** Common names where d3-celestial's are clipped or unusual. */
const RENAMED = {
  M31: 'Andromeda Galaxy', M33: 'Triangulum Galaxy', M44: 'Beehive Cluster', M51: 'Whirlpool Galaxy', M73: '',
  M83: 'Southern Pinwheel Galaxy', M101: 'Pinwheel Galaxy', M102: 'Spindle Galaxy', M104: 'Sombrero Galaxy', M24: 'Sagittarius Star Cloud',
};
const deepSky = [
  ...read('messier').features.map((f) => {
    const name = (RENAMED[f.id] ?? f.properties.alt).replace('´', '’');
    return { f, name: name ? `${name} (${f.id})` : f.id };
  }),
  ...read('dsos.bright').features.filter((f) => SOUTHERN[f.id]).map((f) => ({ f, name: SOUTHERN[f.id] })),
].map(({ f, name }) => [
  name, f.properties.desig, TYPE[f.properties.type] ?? 'Deep sky', degrees(f.geometry.coordinates[0]), round(f.geometry.coordinates[1]),
  Number(f.properties.mag), Math.max(...String(f.properties.dim).split('x').map(Number)) || 5,
]);

// Both halves of Serpens share an id, so match the two files by position among equal ids.
const lineQueue = read('constellations.lines').features.slice();
const linesOf = (id) => lineQueue.splice(lineQueue.findIndex((f) => f.id === id), 1)[0].geometry.coordinates;
const groups = constellations.map((f) => ({
  name: f.properties.name.replace('Austrina', 'Australis'), english: f.properties.en, hindi: f.properties.hi ?? '',
  ra: degrees(f.geometry.coordinates[0]), dec: round(f.geometry.coordinates[1]),
  lines: linesOf(f.id).map((line) => line.flatMap(([lon, lat]) => [degrees(lon), round(lat)])),
}));

writeFileSync('src/data/sky.json', JSON.stringify({ stars: namedStars, deepSky, constellations: groups }));
console.log(`${stars.length} stars, ${namedStars.length} named, ${deepSky.length} deep-sky, ${groups.length} constellations`);

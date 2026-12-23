/**
 * Builds everything Explore shows beyond its first few places, from d3-celestial (BSD-3-Clause) and Wikidata (CC0).
 * Only needed when the lists in scripts/explore change: node scripts/build-explore-data.mjs path/to/d3-celestial/data
 * Run build-sky-data.mjs first if that data changed, because this adds to src/data/sky.json.
 *
 * src/data/explore-stars.json   every constellation's stars, their distances and the lines between them
 * src/data/explore-deep.json    deep-sky objects, with a shape, a distance and a line about each
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const source = process.argv[2];
if (!source) throw new Error('Pass the path to d3-celestial’s data folder.');
const read = (name) => JSON.parse(readFileSync(join(source, `${name}.json`), 'utf8'));
const rows = (name) => readFileSync(`scripts/explore/${name}.txt`, 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(' | ').map((c) => c.trim()));
const wikidata = JSON.parse(readFileSync('scripts/explore/wikidata.json', 'utf8'));
const sky = JSON.parse(readFileSync('src/data/sky.json', 'utf8'));
const round = (n, digits = 3) => Number(n.toFixed(digits));
const RAD = Math.PI / 180;
const apart = (a, b) => Math.acos(Math.min(1, Math.sin(a.dec * RAD) * Math.sin(b.dec * RAD) + Math.cos(a.dec * RAD) * Math.cos(b.dec * RAD) * Math.cos((a.ra - b.ra) * RAD))) / RAD;
const problems = [];
const loose = [];

/* Constellations */

const catalogue = read('stars.8').features.map((f) => ({ hip: String(f.id), mag: f.properties.mag, bv: Number(f.properties.bv) || 0, ra: (f.geometry.coordinates[0] + 360) % 360, dec: f.geometry.coordinates[1] }));
const names = read('starnames');
const lines = read('constellations.lines').features;
const groups = read('constellations').features;
const genitive = Object.fromEntries(groups.map((f) => [f.id.slice(0, 3), f.properties.gen]));

/** Gaia is the sharper eye, except on the brightest stars, which dazzle it. */
function lightYears({ hip, mag }) {
  const [hipparcos, gaia] = wikidata.stars[hip] ?? [];
  const parallax = mag < 3.5 ? hipparcos ?? gaia : gaia ?? hipparcos;
  if (!(parallax > 0)) { problems.push(`No distance for HIP ${hip}`); return 0; }
  if (hipparcos > 0 && gaia > 0 && Math.abs(hipparcos / gaia - 1) > 0.5) loose.push(`HIP ${hip}: ${Math.round(3261.56 / hipparcos)} or ${Math.round(3261.56 / gaia)} ly`);
  const ly = 3261.56 / parallax;
  return ly < 100 ? round(ly, ly < 20 ? 1 : 0) : ly < 1000 ? Math.round(ly / 10) * 10 : Math.round(ly / 100) * 100;
}

/** Some old names were given to several stars. Only the brightest keeps one, or the star astronomers settled on. */
const SETTLED = { Atik: '17448' };
const owners = new Map();
for (const { hip } of [...catalogue].sort((a, b) => a.mag - b.mag)) if (names[hip]?.name && !owners.has(names[hip].name)) owners.set(names[hip].name, SETTLED[names[hip].name] ?? hip);
const NEAR = 0.05;
const starAt = (ra, dec) => catalogue.filter((s) => Math.abs(s.dec - dec) < NEAR && apart(s, { ra, dec }) < NEAR).sort((a, b) => a.mag - b.mag)[0];
const constellations = rows('constellations').map(([name, line, about]) => {
  const ids = groups.filter((f) => f.properties.name.replace('Austrina', 'Australis').replace(/^Serpens .*/, 'Serpens') === name).map((f) => f.id);
  if (!ids.length) problems.push(`No constellation called ${name}`);
  const stars = [];
  const joins = [];
  for (const f of lines.filter((l) => ids.includes(l.id))) for (const run of f.geometry.coordinates) {
    let last = -1;
    for (const [lon, lat] of run) {
      const star = starAt((lon + 360) % 360, lat);
      if (!star) { problems.push(`${name}: no star at ${lon}, ${lat}`); continue; }
      let at = stars.indexOf(star);
      if (at < 0) at = stars.push(star) - 1;
      if (last >= 0 && at !== last && !joins.some(([a, b]) => (a === last && b === at) || (a === at && b === last))) joins.push([last, at]);
      last = at;
    }
  }
  return { name, line, about, joins, stars: stars.map((star) => {
    const n = names[star.hip] ?? {};
    // A star from next door keeps its own name.
    const letter = n.bayer || n.flam || '';
    return [(owners.get(n.name) === star.hip && n.name) || (letter ? `${letter} ${genitive[n.c] ?? ''}`.trim() : `HIP ${star.hip}`), round(star.ra), round(star.dec), star.mag, round(star.bv, 2), lightYears(star)];
  }) };
});
writeFileSync('src/data/explore-stars.json', JSON.stringify(constellations));

/* Deep sky */

const TYPES = { gc: 'Globular cluster', oc: 'Star cluster', sp: 'Galaxy', el: 'Galaxy', s0: 'Galaxy', ir: 'Galaxy', pn: 'Planetary nebula' };
const DRAWN = { 'x:veil': 'Supernova remnant', 'x:catseye': 'Planetary nebula', 'x:saturn': 'Planetary nebula', 'x:cena': 'Galaxy', 'x:antennae': 'Galaxy' };
const dsos = new Map(read('dsos.14').features.map((f) => [f.properties.desig.replace(/ /g, ''), f]));
const messier = new Map(read('messier').features.map((f) => [f.id, f.properties.desig.replace(/ /g, '').replace('5194/5', '5194').replace('650/1', '650')]));
const sides = (f) => String(f?.properties.dim ?? '').split('x').map(Number).filter((n) => n > 0);
/** Objects the sky lists by name alone. */
const CODES = { 'Southern Pleiades': 'IC2602', '47 Tucanae': 'NGC104', 'Double Cluster (h Persei)': 'NGC869', 'Double Cluster (χ Persei)': 'NGC884', 'Rosette Cluster': 'NGC2244', 'Christmas Tree Cluster': 'NGC2264',
  'Tau Canis Majoris Cluster': 'NGC2362', 'Southern Beehive': 'NGC2516', 'Carina Nebula': 'NGC3372', 'Wishing Well Cluster': 'NGC3532', 'Small Magellanic Cloud': 'NGC292', 'Omicron Velorum Cluster': 'IC2391' };
/** Wikidata has the hours of right ascension down as degrees. */
const WRONG_THERE = new Set(['NGC3132']);
const deep = rows('deep-sky').map(([title, shape, ly, see, line, extras = '']) => {
  const [full, short] = title.split(' = ');
  const extra = Object.fromEntries(extras.split(' ').filter(Boolean).map((e) => e.split('=')));
  const code = CODES[full] ?? (/\(([^)]+)\)$/.exec(full)?.[1] ?? full).replace(/ /g, '');
  const known = sky.deepSky.find((d) => d[0] === full || (/^M\d+$/.test(full) && d[0].endsWith(`(${full})`)));
  const f = dsos.get(code) ?? dsos.get(messier.get(code));
  let object = known;
  if (!known) {
    if (!f && !extra.at) { problems.push(`${full} is not in d3-celestial`); return null; }
    const [lon, lat] = extra.at?.split(',').map(Number) ?? f.geometry.coordinates;
    const mag = Number(extra.mag ?? f?.properties.mag);
    const size = Number(extra.size ?? Math.max(...sides(f), 0));
    if (!(mag < 20) || !size) problems.push(`${full} needs a brightness or a size (${f?.properties.mag}, ${f?.properties.dim})`);
    object = [full, code.replace(/(NGC|IC)/, '$1 '), DRAWN[shape] ?? TYPES[shape.slice(0, 2)] ?? 'Nebula', round((lon + 360) % 360), round(lat), mag, round(size, 1)];
    sky.deepSky.push(object);
  }
  // Two catalogues must agree on where it is, and on roughly how far.
  const check = wikidata.deep[code];
  if (check?.ra != null && !WRONG_THERE.has(code)) {
    const far = Math.max(0.1, object[6] / 60 * 0.3);
    let off = apart({ ra: object[3], dec: object[4] }, check);
    // Some rounded positions in the short Messier list are out. The full list is better.
    if (off > far && f) {
      const [lon, lat] = f.geometry.coordinates;
      object.splice(3, 2, round((lon + 360) % 360), round(lat));
      off = apart({ ra: object[3], dec: object[4] }, check);
      console.log(`Moved ${full} to where both catalogues have it`);
    }
    if (off > far) problems.push(`${full} is ${off.toFixed(2)}° from Wikidata’s position`);
  } else if (!known) problems.push(`${full} has no second position to check`);
  const away = Number(ly);
  if (away && !('own' in extra) && !check?.ly.some((d) => Math.abs(d / away - 1) < 0.13)) problems.push(`${full}: ${away} ly, but Wikidata has ${check?.ly}`);
  const [long, wide] = sides(f);
  const ratio = Number(extra.q ?? (long && wide ? round(wide / long, 2) : 1));
  return [object[0], short, shape, away, see, line, round(ratio, 2), Number(extra.size ?? object[6])];
}).filter(Boolean);
writeFileSync('src/data/explore-deep.json', JSON.stringify(deep));
writeFileSync('src/data/sky.json', JSON.stringify(sky));

console.log(`${constellations.length} constellations with ${constellations.reduce((n, c) => n + c.stars.length, 0)} stars, ${deep.length} deep-sky objects, ${sky.deepSky.length} in the sky`);
console.log(`${loose.length} stars where Hipparcos and Gaia differ by half or more:`, loose.join('; '));
if (problems.length) { console.error(problems.join('\n')); process.exitCode = 1; }

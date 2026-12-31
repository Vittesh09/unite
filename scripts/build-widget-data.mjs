/**
 * Makes the small files the Android and iPhone widgets read, from the same data the app uses, so both show one sky:
 *   raw/widget_lines.txt   a constellation a line: name, then its lines as "ra dec ra dec ..." in J2000 degrees
 *   raw/widget_signs.txt   the 27 nakshatras: name, then the drawing of its sign
 *   raw/widget_zones.txt   a time zone a line with its largest city: zone, latitude, longitude
 * Run it again when src/data/sky.json, src/data/zone-cities.json or src/indian/art.ts change.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const write = (name, lines) => writeFileSync(new URL(`../android/app/src/main/res/raw/${name}.txt`, import.meta.url), lines.join('\n') + '\n');

write('widget_lines', JSON.parse(read('src/data/sky.json')).constellations.map((c) => [c.name, ...c.lines.map((line) => line.join(' '))].join('|')));
write('widget_zones', Object.entries(JSON.parse(read('src/data/zone-cities.json'))).map(([zone, [, lat, lon]]) => `${zone}|${lat}|${lon}`));

// Node reads TypeScript that only has types to strip.
const { SIGNS_SMALL: SIGNS } = await import('../src/indian/signs.ts');
const names = [...read('src/pro/nakshatra.ts').split('NAKSHATRAS')[1].matchAll(/\['([^']+)', '[^']+', '[^']+', '[^']+'\]/g)].map((m) => m[1]);
if (names.length !== 27 || SIGNS.length !== 27) throw new Error(`Expected 27 nakshatras, found ${names.length} names and ${SIGNS.length} signs`);
write('widget_signs', names.map((name, i) => `${name}|${SIGNS[i]}`));

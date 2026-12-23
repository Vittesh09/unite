/** The long lists: the rest of the constellations and the deep sky. Loaded only when someone goes looking. */
import deep from '../data/explore-deep.json';
import figures from '../data/explore-stars.json';
import { findByName } from '../sky/catalogue';
import { deepShape } from './deep-shapes';
import type { Place } from './places';
import { drift } from './shapes';
import { bestMonths, highestEver } from './when';

type StarRow = [name: string, ra: number, dec: number, mag: number, bv: number, ly: number];
interface Figure { name: string; line: string; about: string; joins: [number, number][]; stars: StarRow[] }
type DeepRow = [sky: string, name: string, shape: string, ly: number, see: string, line: string, ratio: number, size: number];

const SEE: Record<string, string> = { E: 'Your eyes', D: 'Eyes, in a dark place', B: 'Binoculars', T: 'A telescope' };
const KIND: Record<string, string> = {
  'Galaxy': 'A galaxy is a huge family of stars, gas and dust. This one is far outside our own, the Milky Way.',
  'Globular cluster': 'A globular cluster is a tight ball of very old stars. They formed together long before the Sun, and still hold on to each other.',
  'Star cluster': 'These stars were born from one cloud and are still together. Over time they will drift apart.',
  'Planetary nebula': 'It has nothing to do with planets. A star like the Sun ran out of fuel and puffed off its outer layers, and this is the glow.',
  'Nebula': 'A cloud of gas and dust, lit up by the stars in and around it.',
  'Supernova remnant': 'A big star exploded here, and its wreck is still spreading out.',
  'Star group': 'These stars line up by chance. They are not a family.',
};

const two = (n: number) => { const step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.round(n / step) * step; };
/** 1,340 or 2.7 million. */
export const lightYears = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace(/\.0$/, '')} million` : Math.round(n).toLocaleString(undefined));

/** Months for India, or why there are none. India runs from about 8 to 35 degrees north. */
function inIndia(ra: number, dec: number): string {
  if (highestEver(dec, 8) < 5) return 'Never rises';
  return highestEver(dec, 20) < 10 ? 'Only from the south' : bestMonths(ra);
}

function fromFigure({ name, line, about, joins, stars }: Figure): Place {
  const sky = name === 'Serpens' ? 'Serpens Caput' : name;
  const { ra, dec } = findByName(sky)!;
  const byDistance = [...stars].sort((a, b) => a[5] - b[5]);
  return {
    name, sky, group: 'stars', line, about, pro: true, cloud: drift,
    facts: [['Nearest here', byDistance[0][0]], ['Farthest here', byDistance.at(-1)![0]], ['Best in India', inIndia(ra, dec)]],
    stars: { list: stars.map(([star, r, d, mag, bv, ly]) => ({ name: star, ra: r, dec: d, mag, bv, ly })), joins },
  };
}

const MEMBERS: Record<string, number> = { 'x:pair': 2, 'x:four': 4, 'x:hanger': 10 };
function fromDeep([sky, name, shape, ly, see, line, ratio, size]: DeepRow, i: number): Place {
  const type = findByName(sky)!.type;
  const { cloud, pitch, turns, own } = deepShape(shape, ratio, 1000 + i * 17);
  return {
    name, sky, group: 'deep', line, about: KIND[type], pro: true, cloud, pitch, turns, see,
    note: own ? 'Drawn with particles from its known shape. It isn’t a photo.' : 'Drawn from its kind, tilt and size. It isn’t a photo.',
    facts: ly ? [['Away', `${lightYears(ly)} light years`], ['Across', `About ${lightYears(Math.max(1, two(ly * size / 3437.75)))} light year${two(ly * size / 3437.75) > 1 ? 's' : ''}`], ['See it with', SEE[see]]]
      : [['Stars', String(MEMBERS[shape])], ['Together', 'Only by chance'], ['See it with', SEE[see]]],
  };
}

export const MORE: Place[] = [...(deep as DeepRow[]).map(fromDeep), ...(figures as unknown as Figure[]).map(fromFigure)];

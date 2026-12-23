/** Everything Explore shows. Distances and sizes are rounded, and interiors are current best models. */
import { crab, drift, galaxy, globular, orionNebula, planet, pleiades, ringNebula, type Cloud } from './shapes';

type Color = readonly [number, number, number];
export interface Layer { name: string; note: string; /** Outer edge as a share of the radius. */ to: number; color: Color }
export interface Globe { kind: number; cell: [number, number]; radius: number; tilt: number; turn?: number; air: Color; layers: Layer[]; caution: string }
/** Stars in the short list are looked up by name. The long list brings its own. */
export type Star3D = [name: string, ly: number] | { name: string; ly: number; ra: number; dec: number; mag: number; bv: number };
export interface Place {
  name: string;
  /** Name in the sky catalogue, for finding it in Astro Walk. */
  sky: string;
  group: 'planets' | 'deep' | 'stars';
  line: string;
  about: string;
  facts: [string, string][];
  cloud: () => Cloud;
  globe?: Globe;
  stars?: { list: Star3D[]; joins: [number, number][] };
  /** How far the view starts tipped, in degrees. */
  pitch?: number;
  /** Part of Pro. */
  pro?: true;
  /** Turns all the way round by itself, rather than swinging. */
  turns?: boolean;
  /** How the picture was made, when it isn’t the usual way. */
  note?: string;
  /** What it takes to see: E eyes, D eyes in a dark place, B binoculars, T telescope. */
  see?: string;
}

const ROCK: Color = [0.3, 0.27, 0.25];
const MANTLE: Color = [0.42, 0.2, 0.1];
const MELT: Color = [0.95, 0.36, 0.06];
const CORE: Color = [1, 0.62, 0.2];
const MODEL = 'Worked out from gravity and models. No one has measured it directly.';

export const PLACES: Place[] = [
  { name: 'Moon', sky: 'Moon', group: 'planets', line: 'The only other world people have walked on', cloud: () => planet([0.8, 0.8, 0.82], 1),
    about: 'It formed about 4.5 billion years ago, most likely from the wreck of a giant collision with the young Earth. It still moves about 3.8 cm farther away each year.',
    facts: [['Across', '3,474 km'], ['Away', '384,400 km'], ['One day', '29.5 days']],
    globe: { kind: 2, cell: [0, 0], radius: 1, tilt: 2, air: [0, 0, 0], caution: 'From Apollo seismometers and gravity maps.', layers: [
      { name: 'Crust', note: 'About 40 km thick', to: 1, color: ROCK }, { name: 'Mantle', note: 'Solid rock', to: 0.972, color: [0.24, 0.17, 0.14] },
      { name: 'Part-melted rock', note: 'About 480 km out', to: 0.29, color: MANTLE }, { name: 'Iron core', note: 'About 1,400 °C', to: 0.19, color: MELT }] } },
  { name: 'Sun', sky: 'Sun', group: 'planets', line: 'A star, close enough to feel', cloud: () => planet([1, 0.55, 0.15], 0.92),
    about: 'It holds 99.8% of everything in the solar system. Light made in its core takes tens of thousands of years to work its way out, then eight minutes to reach you.',
    facts: [['Across', '1.39 million km'], ['Surface', '5,500 °C'], ['Age', '4.6 billion years']],
    globe: { kind: 3, cell: [0, 0], radius: 0.92, tilt: 7, air: [1, 0.42, 0.1], caution: 'From sound waves that ring through the Sun.', layers: [
      { name: 'Boiling layer', note: 'Hot gas rises and sinks', to: 1, color: [0.85, 0.3, 0.04] }, { name: 'Glowing layer', note: 'Light creeps outward', to: 0.7, color: [1, 0.55, 0.12] },
      { name: 'Core', note: '15 million °C', to: 0.25, color: [1, 0.86, 0.5] }] } },
  { name: 'Mercury', sky: 'Mercury', group: 'planets', line: 'The smallest planet, with a giant heart', cloud: () => planet([0.75, 0.66, 0.55], 0.84),
    about: 'By day it is hot enough to melt lead, and by night it drops to −180 °C. Its iron core fills most of the planet. The picture’s colours are exaggerated to show different rock.',
    facts: [['Across', '4,879 km'], ['One year', '88 days'], ['Moons', 'None']],
    globe: { kind: 0, cell: [0, 0], radius: 0.84, tilt: 0, air: [0, 0, 0], caution: 'From NASA’s MESSENGER probe and models.', layers: [
      { name: 'Crust', note: 'About 35 km thick', to: 1, color: ROCK }, { name: 'Mantle', note: 'A thin shell of rock', to: 0.98, color: MANTLE },
      { name: 'Liquid iron', note: 'Makes its magnetic field', to: 0.83, color: MELT }, { name: 'Solid core', note: 'About half its width', to: 0.42, color: CORE }] } },
  { name: 'Venus', sky: 'Venus', group: 'planets', line: 'The brightest planet, and the hottest', cloud: () => planet([1, 0.72, 0.35], 0.95),
    about: 'Under thick acid clouds the ground stays near 465 °C day and night. This view shows the surface as mapped by radar. In the sky it is brilliant white.',
    facts: [['Across', '12,104 km'], ['One day', '243 days'], ['Surface', '465 °C']],
    globe: { kind: 0, cell: [1, 0], radius: 0.95, tilt: 3, air: [0.7, 0.48, 0.22], caution: MODEL, layers: [
      { name: 'Crust', note: 'Volcanic rock', to: 1, color: ROCK }, { name: 'Mantle', note: 'Slowly churning rock', to: 0.99, color: MANTLE }, { name: 'Iron core', note: 'Probably still liquid', to: 0.52, color: MELT }] } },
  { name: 'Mars', sky: 'Mars', group: 'planets', line: 'A cold desert that once had rivers', cloud: () => planet([1, 0.42, 0.22], 0.9),
    about: 'Its red is rust. The volcano Olympus Mons stands about 22 km high, more than twice Everest. India reached Mars orbit on its first try in 2014.',
    facts: [['Across', '6,779 km'], ['One day', '24 h 37 min'], ['Moons', '2']],
    globe: { kind: 0, cell: [2, 0], radius: 0.9, tilt: 25, air: [0.5, 0.26, 0.17], caution: 'From marsquakes felt by NASA’s InSight lander.', layers: [
      { name: 'Crust', note: 'About 50 km thick', to: 1, color: [0.42, 0.22, 0.15] }, { name: 'Mantle', note: 'Solid rock', to: 0.985, color: MANTLE },
      { name: 'Liquid core', note: 'Iron with lighter elements', to: 0.5, color: MELT }, { name: 'Solid centre', note: 'Reported in 2025', to: 0.18, color: CORE }] } },
  { name: 'Jupiter', sky: 'Jupiter', group: 'planets', line: 'More massive than all the others together', cloud: () => planet([0.95, 0.76, 0.55], 1.02),
    about: 'There is no ground to stand on. The Great Red Spot is a storm wider than Earth. Binoculars show four of its moons as tiny stars in a row.',
    facts: [['Across', '139,820 km'], ['One day', '9 h 56 min'], ['Year', '11.9 years']],
    globe: { kind: 1, cell: [3, 0], radius: 1.02, tilt: 3, turn: 0.2, air: [0.36, 0.28, 0.2], caution: 'From NASA’s Juno probe. Where one layer ends is still debated.', layers: [
      { name: 'Hydrogen gas', note: 'Thickens into liquid', to: 1, color: [0.55, 0.4, 0.28] }, { name: 'Metallic hydrogen', note: 'Conducts electricity', to: 0.82, color: [0.36, 0.34, 0.5] }, { name: 'Fuzzy core', note: 'About 20,000 °C', to: 0.42, color: MELT }] } },
  { name: 'Saturn', sky: 'Saturn', group: 'planets', line: 'Rings of ice, thinner than a house is tall', cloud: () => planet([0.95, 0.82, 0.58], 0.6), pitch: 14,
    about: 'The rings are mostly water ice, from grains to house-sized lumps. They stretch about 280,000 km across, yet in most places they are only about ten metres thick.',
    facts: [['Across', '116,460 km'], ['One day', '10 h 33 min'], ['Year', '29.4 years']],
    globe: { kind: 4, cell: [0, 0], radius: 0.6, tilt: 20, air: [0.3, 0.25, 0.16], caution: 'From ripples in its rings, seen by the Cassini probe.', layers: [
      { name: 'Hydrogen gas', note: 'Thickens into liquid', to: 1, color: [0.55, 0.45, 0.3] }, { name: 'Metallic hydrogen', note: 'With raining helium', to: 0.78, color: [0.36, 0.34, 0.48] }, { name: 'Spread-out core', note: 'Ice, rock and gas mixed', to: 0.58, color: MELT }] } },
  { name: 'Uranus', sky: 'Uranus', group: 'planets', line: 'The planet that rolls on its side', cloud: () => planet([0.6, 0.92, 0.95], 0.94),
    about: 'It leans over by 98°, so each pole gets about 42 years of daylight and then 42 of night. Only one spacecraft has ever visited, Voyager 2 in 1986.',
    facts: [['Across', '50,724 km'], ['Year', '84 years'], ['Lean', '98°']],
    globe: { kind: 5, cell: [1, 1], radius: 0.94, tilt: 82, air: [0.45, 0.85, 0.9], caution: MODEL, layers: [
      { name: 'Hydrogen and helium', note: 'With a little methane', to: 1, color: [0.22, 0.42, 0.46] }, { name: 'Hot “ices”', note: 'Water, ammonia, methane', to: 0.8, color: [0.12, 0.28, 0.42] }, { name: 'Rocky core', note: 'About 5,000 °C', to: 0.24, color: MELT }] } },
  { name: 'Neptune', sky: 'Neptune', group: 'planets', line: 'Found with maths before a telescope', cloud: () => planet([0.3, 0.48, 1], 0.94),
    about: 'Its winds pass 2,000 km/h, the fastest known on any planet here. This well-known picture deepens the blue. Its true colour is closer to pale Uranus.',
    facts: [['Across', '49,244 km'], ['Year', '165 years'], ['Found', '1846']],
    globe: { kind: 5, cell: [2, 1], radius: 0.94, tilt: 28, air: [0.25, 0.42, 1], caution: MODEL, layers: [
      { name: 'Hydrogen and helium', note: 'With a little methane', to: 1, color: [0.14, 0.24, 0.5] }, { name: 'Hot “ices”', note: 'Water, ammonia, methane', to: 0.83, color: [0.1, 0.17, 0.4] }, { name: 'Rocky core', note: 'About 5,000 °C', to: 0.28, color: MELT }] } },

  { name: 'Pleiades', sky: 'Pleiades (M45)', group: 'deep', line: 'Krittika, the seven sisters', cloud: pleiades,
    about: 'A young family of about a thousand stars. Most people can count six or seven by eye. They are passing through a cloud of dust and lighting it blue.',
    facts: [['Away', '444 light years'], ['Age', '100 million years'], ['See it with', 'Your eyes']] },
  { name: 'Orion Nebula', sky: 'Orion Nebula (M42)', group: 'deep', line: 'A place where stars are being born', cloud: orionNebula, pitch: 8,
    about: 'Four hot young stars at its heart have blown a glowing hollow in a much bigger dark cloud. By eye it is the misty “star” in Orion’s sword.',
    facts: [['Away', '1,340 light years'], ['Across', '24 light years'], ['See it with', 'Binoculars']] },
  { name: 'Ring Nebula', sky: 'Ring Nebula (M57)', group: 'deep', line: 'What our Sun may leave behind', cloud: ringNebula,
    about: 'A dying star like the Sun puffed off its outer layers. The faint dot in the middle is what remains, slowly cooling.',
    facts: [['Away', '2,570 light years'], ['Across', 'About 1 light year'], ['See it with', 'A telescope']] },
  { name: 'Crab Nebula', sky: 'Crab Nebula (M1)', group: 'deep', line: 'A star that exploded in 1054', cloud: crab,
    about: 'Chinese astronomers saw a new star shine in daylight for 23 days. This is the wreck, still flying apart, with a dead star at its heart spinning 30 times a second.',
    facts: [['Away', '6,500 light years'], ['Across', '11 light years'], ['See it with', 'A telescope']] },
  { name: 'Omega Centauri', sky: 'Omega Centauri', group: 'deep', line: 'Ten million stars in one ball', cloud: () => globular(), turns: true,
    about: 'The biggest star cluster of its kind in our galaxy, and perhaps the heart of a small galaxy the Milky Way swallowed. It rises low in the south from India.',
    facts: [['Away', '17,000 light years'], ['Age', '12 billion years'], ['See it with', 'Eyes, in a dark place']] },
  { name: 'Andromeda', sky: 'Andromeda Galaxy (M31)', group: 'deep', line: 'The farthest thing you can see by eye', cloud: () => galaxy(2, 4.6), turns: true, pitch: 24,
    about: 'The nearest big galaxy, with about a trillion stars. The light you see tonight left it 2.5 million years ago, before our species existed.',
    facts: [['Away', '2.5 million light years'], ['Across', '152,000 light years'], ['See it with', 'Eyes, in a dark place']] },
  { name: 'Whirlpool', sky: 'Whirlpool Galaxy (M51)', group: 'deep', line: 'A spiral stirred by its neighbour', cloud: () => galaxy(2, 3.3, [0.5, 0.68, 1]), turns: true, pitch: 62,
    about: 'We see it face on, so its two great arms stand out. A smaller galaxy passing by is pulling on them and setting off new stars.',
    facts: [['Away', 'About 28 million light years'], ['Found', '1773'], ['See it with', 'A telescope']] },

  { name: 'Orion', sky: 'Orion', group: 'stars', line: 'Kalpurush, the hunter', cloud: drift,
    about: 'From Earth its stars look like one flat figure. Turn it and the figure falls apart: Rigel and Betelgeuse are hundreds of light years apart.',
    facts: [['Nearest here', 'Bellatrix'], ['Farthest here', 'Alnilam'], ['Best in India', 'December to March']],
    stars: { list: [['Betelgeuse', 550], ['Bellatrix', 250], ['Mintaka', 1200], ['Alnilam', 2000], ['Alnitak', 1260], ['Saiph', 650], ['Rigel', 860], ['Meissa', 1100]], joins: [[0, 1], [0, 4], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [0, 7], [1, 7]] } },
  { name: 'Ursa Major', sky: 'Ursa Major', group: 'stars', line: 'Saptarishi, the seven sages', cloud: drift,
    about: 'Five of the seven really do belong together. They were born from one cloud and travel as a group. The two at the ends are strangers.',
    facts: [['Nearest here', 'Merak'], ['Farthest here', 'Dubhe'], ['Best in India', 'March to June']],
    stars: { list: [['Dubhe', 123], ['Merak', 80], ['Phecda', 83], ['Megrez', 81], ['Alioth', 83], ['Mizar', 83], ['Alkaid', 104]], joins: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] } },
  { name: 'Scorpius', sky: 'Scorpius', group: 'stars', line: 'Vrishchika, the scorpion', cloud: drift,
    about: 'One of the few patterns that looks like its name. Red Antares, called Jyeshtha in India, is so big it would swallow Mars if it sat where the Sun is.',
    facts: [['Nearest here', 'Larawag'], ['Farthest here', 'Alniyat'], ['Best in India', 'May to August']],
    stars: { list: [['Acrab', 400], ['Dschubba', 440], ['Fang', 590], ['Alniyat', 690], ['Antares', 550], ['Paikauhale', 470], ['Larawag', 64], ['Sargas', 300], ['Girtab', 480], ['Shaula', 570]], joins: [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9]] } },
  { name: 'Leo', sky: 'Leo', group: 'stars', line: 'Simha, the lion', cloud: drift,
    about: 'The hook at the front is his mane and Regulus his heart. Denebola, the tail, is a near neighbour at only 36 light years.',
    facts: [['Nearest here', 'Denebola'], ['Farthest here', 'Adhafera'], ['Best in India', 'February to May']],
    stars: { list: [['Regulus', 79], ['Algieba', 130], ['Adhafera', 274], ['Rasalas', 124], ['Algenubi', 247], ['Zosma', 58], ['Denebola', 36], ['Chertan', 165]], joins: [[0, 1], [1, 2], [2, 3], [3, 4], [1, 5], [5, 6], [6, 7], [7, 0], [5, 7]] } },
  { name: 'Cygnus', sky: 'Cygnus', group: 'stars', line: 'Hamsa, the swan', cloud: drift,
    about: 'The swan flies along the Milky Way. Its tail, Deneb, is among the most distant stars you can see by eye, yet still one of the brightest.',
    facts: [['Nearest here', 'Aljanah'], ['Farthest here', 'Deneb'], ['Best in India', 'August to November']],
    stars: { list: [['Deneb', 2600], ['Sadr', 1800], ['Albireo', 430], ['Fawaris', 165], ['Aljanah', 73]], joins: [[0, 1], [1, 2], [1, 3], [1, 4]] } },
  { name: 'Cassiopeia', sky: 'Cassiopeia', group: 'stars', line: 'Sharmishtha, the queen’s W', cloud: drift,
    about: 'Five stars, five very different distances. From another star system the W would not exist at all.',
    facts: [['Nearest here', 'Caph'], ['Farthest here', 'Navi'], ['Best in India', 'October to January']],
    stars: { list: [['Segin', 410], ['Ruchbah', 99], ['Navi', 550], ['Shedar', 228], ['Caph', 55]], joins: [[0, 1], [1, 2], [2, 3], [3, 4]] } },
];

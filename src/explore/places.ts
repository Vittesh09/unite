/** Everything Explore shows. A planet's distance from the Sun isn't here: for Neptune it often matches the one from Earth, and looks like a mistake. Distances and sizes are rounded, and interiors are current best models. */
import type { Exotic } from './exotic-view';
import { crab, disk, drift, galaxy, globular, lobes, orionNebula, planet, pleiades, ringNebula, type Cloud } from './shapes';

type Color = readonly [number, number, number];
export interface Layer { name: string; note: string; /** Outer edge as a share of the radius. */ to: number; color: Color }
/** `map` is the whole surface, for those that have one. The others show a photo of one side, from `cell`. */
export interface Globe { kind: number; map?: string; cell: [number, number]; radius: number; tilt: number; air: Color; layers: Layer[] }
/** Stars in the short list are looked up by name. The long list brings its own. */
export type Star3D = [name: string, ly: number] | { name: string; ly: number; ra: number; dec: number; mag: number; bv: number };
export interface Place {
  name: string;
  /** Name in the sky catalogue, for finding it in Astro Walk. */
  sky: string;
  group: 'planets' | 'deep' | 'stars' | 'exotic';
  line: string;
  about: string;
  /** What never changes. `factsOf` adds the rest. */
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
  /** Drawn live by `black-hole.ts` or `exotic-view.ts`, once the dust has gathered. */
  live?: 'hole' | Exotic;
  /** What it is, when its name doesn't say. */
  kind?: string;
  /** What can be seen or found there, when it can't be seen itself. */
  around?: string;
  /** A real one, and whose it is. */
  photo?: { file: string; size: [number, number]; what: string; from: string };
  /** What it takes to see: E eyes, D eyes in a dark place, B binoculars, T telescope. */
  see?: string;
}

const ROCK: Color = [0.3, 0.27, 0.25];
const MANTLE: Color = [0.42, 0.2, 0.1];
const MELT: Color = [0.95, 0.36, 0.06];
const CORE: Color = [1, 0.62, 0.2];

export const PLACES: Place[] = [
  { name: 'Moon', sky: 'Moon', group: 'planets', line: 'The only other world people have walked on', cloud: () => planet([0.8, 0.8, 0.82], 1),
    about: 'It formed about 4.5 billion years ago, most likely from the wreck of a giant collision with the young Earth. It still moves about 3.8 cm farther away each year.',
    facts: [['One trip round Earth', '27.3 days'], ['Across', '3474 km'], ['Age', '4.5 billion years']],
    globe: { kind: 2, map: 'moon', cell: [0, 0], radius: 1, tilt: 2, air: [0, 0, 0], layers: [
      { name: 'Crust', note: 'About 40 km thick', to: 1, color: ROCK }, { name: 'Mantle', note: 'Solid rock', to: 0.972, color: [0.24, 0.17, 0.14] },
      { name: 'Part-melted rock', note: 'About 480 km out', to: 0.29, color: MANTLE }, { name: 'Iron core', note: 'About 1,400 °C', to: 0.19, color: MELT }] } },
  { name: 'Sun', sky: 'Sun', group: 'planets', line: 'A star, close enough to feel', cloud: () => planet([1, 0.55, 0.15], 0.92),
    about: 'It holds 99.8% of everything in the solar system. Light made in its core takes tens of thousands of years to work its way out, then eight minutes to reach you.',
    facts: [['Across', '1.39 million km'], ['Surface', '5,500 °C'], ['Age', '4.6 billion years']],
    globe: { kind: 3, cell: [0, 0], radius: 0.92, tilt: 7, air: [1, 0.42, 0.1], layers: [
      { name: 'Boiling layer', note: 'Hot gas rises and sinks', to: 1, color: [0.85, 0.3, 0.04] }, { name: 'Glowing layer', note: 'Light creeps outward', to: 0.7, color: [1, 0.55, 0.12] },
      { name: 'Core', note: '15 million °C', to: 0.25, color: [1, 0.86, 0.5] }] } },
  { name: 'Mercury', sky: 'Mercury', group: 'planets', line: 'The smallest planet, with a giant heart', cloud: () => planet([0.75, 0.66, 0.55], 0.84),
    about: 'By day it is hot enough to melt lead, and by night it drops to −180 °C. Its iron core fills most of the planet.',
    facts: [['Across', '4879 km'], ['Length of year', '88 days'], ['Age', '4.5 billion years']],
    globe: { kind: 0, map: 'mercury', cell: [0, 0], radius: 0.84, tilt: 0, air: [0, 0, 0], layers: [
      { name: 'Crust', note: 'About 35 km thick', to: 1, color: ROCK }, { name: 'Mantle', note: 'A thin shell of rock', to: 0.98, color: MANTLE },
      { name: 'Liquid iron', note: 'Makes its magnetic field', to: 0.83, color: MELT }, { name: 'Solid core', note: 'About half its width', to: 0.42, color: CORE }] } },
  { name: 'Venus', sky: 'Venus', group: 'planets', line: 'The brightest planet, and the hottest', cloud: () => planet([1, 0.93, 0.76], 0.95),
    about: 'Its thick acid clouds never part. Under them the ground stays near 465 °C, day and night.',
    facts: [['Across', '12104 km'], ['Length of year', '225 days'], ['Age', '4.5 billion years']],
    globe: { kind: 5, cell: [1, 0], radius: 0.95, tilt: 3, air: [0.62, 0.56, 0.42], layers: [
      { name: 'Crust', note: 'Volcanic rock', to: 1, color: ROCK }, { name: 'Mantle', note: 'Slowly churning rock', to: 0.99, color: MANTLE }, { name: 'Iron core', note: 'Probably still liquid', to: 0.52, color: MELT }] } },
  { name: 'Mars', sky: 'Mars', group: 'planets', line: 'A cold desert that once had rivers', cloud: () => planet([0.96, 0.54, 0.32], 0.9),
    about: 'The volcano Olympus Mons is more than twice as high as Everest. India reached Mars orbit on its first try in 2014.',
    facts: [['Across', '6792 km'], ['Length of year', '687 days'], ['Age', '4.5 billion years']],
    globe: { kind: 0, map: 'mars', cell: [2, 0], radius: 0.9, tilt: 25, air: [0.5, 0.26, 0.17], layers: [
      { name: 'Crust', note: 'About 50 km thick', to: 1, color: [0.42, 0.22, 0.15] }, { name: 'Mantle', note: 'Solid rock', to: 0.985, color: MANTLE },
      { name: 'Liquid core', note: 'Iron with lighter elements', to: 0.5, color: MELT }, { name: 'Solid centre', note: 'Reported in 2025', to: 0.18, color: CORE }] } },
  { name: 'Jupiter', sky: 'Jupiter', group: 'planets', line: 'More massive than all the others together', cloud: () => planet([0.95, 0.76, 0.55], 1.02),
    about: 'The Great Red Spot is a storm wider than Earth. Binoculars show four of its moons as tiny stars in a row.',
    facts: [['Across', '142984 km'], ['Length of year', '11.9 years'], ['Age', '4.5 billion years']],
    globe: { kind: 0, map: 'jupiter', cell: [3, 1], radius: 1.02, tilt: 3, air: [0.36, 0.28, 0.2], layers: [
      { name: 'Hydrogen gas', note: 'Thickens into liquid', to: 1, color: [0.55, 0.4, 0.28] }, { name: 'Metallic hydrogen', note: 'Conducts electricity', to: 0.82, color: [0.36, 0.34, 0.5] }, { name: 'Fuzzy core', note: 'About 20,000 °C', to: 0.42, color: MELT }] } },
  { name: 'Saturn', sky: 'Saturn', group: 'planets', line: 'Wide rings of ice, and very thin', cloud: () => planet([0.95, 0.82, 0.58], 0.6), pitch: 14,
    about: 'The rings are mostly ice, in pieces from tiny grains to the size of a house. They are about 280,000 km across, but only about ten metres thick in most places.',
    facts: [['Across', '120536 km'], ['Length of year', '29.4 years'], ['Age', '4.5 billion years']],
    globe: { kind: 4, cell: [0, 0], radius: 0.6, tilt: 20, air: [0.3, 0.25, 0.16], layers: [
      { name: 'Hydrogen gas', note: 'Thickens into liquid', to: 1, color: [0.55, 0.45, 0.3] }, { name: 'Metallic hydrogen', note: 'With raining helium', to: 0.78, color: [0.36, 0.34, 0.48] }, { name: 'Spread-out core', note: 'Ice, rock and gas mixed', to: 0.58, color: MELT }] } },
  { name: 'Uranus', sky: 'Uranus', group: 'planets', line: 'The planet that rolls on its side', cloud: () => planet([0.6, 0.92, 0.95], 0.94),
    about: 'It leans over by 98°, so each pole gets about 42 years of daylight and then 42 of night. Only one spacecraft has ever visited, Voyager 2 in 1986.',
    facts: [['Across', '51118 km'], ['Length of year', '84 years'], ['Age', '4.5 billion years']],
    globe: { kind: 5, cell: [1, 1], radius: 0.94, tilt: 82, air: [0.45, 0.85, 0.9], layers: [
      { name: 'Hydrogen and helium', note: 'With a little methane', to: 1, color: [0.22, 0.42, 0.46] }, { name: 'Hot “ices”', note: 'Water, ammonia, methane', to: 0.8, color: [0.12, 0.28, 0.42] }, { name: 'Rocky core', note: 'About 5,000 °C', to: 0.24, color: MELT }] } },
  { name: 'Neptune', sky: 'Neptune', group: 'planets', pitch: -14, line: 'Found with maths before a telescope', cloud: () => planet([0.44, 0.7, 0.95], 0.94),
    about: 'Its winds pass 2,000 km/h, the fastest known on any planet here.',
    facts: [['Across', '49528 km'], ['Length of year', '165 years'], ['Age', '4.5 billion years']],
    globe: { kind: 0, map: 'neptune', cell: [2, 1], radius: 0.94, tilt: 28, air: [0.26, 0.5, 0.78], layers: [
      { name: 'Hydrogen and helium', note: 'With a little methane', to: 1, color: [0.14, 0.24, 0.5] }, { name: 'Hot “ices”', note: 'Water, ammonia, methane', to: 0.83, color: [0.1, 0.17, 0.4] }, { name: 'Rocky core', note: 'About 5,000 °C', to: 0.28, color: MELT }] } },

  { name: 'Pleiades', sky: 'Pleiades (M45)', group: 'deep', line: 'Krittika, the seven sisters', cloud: pleiades,
    about: 'A young family of about a thousand stars. Most people can count six or seven by eye.',
    facts: [['From Earth', '444 light years'], ['Age', '100 million years'], ['How to see it', 'Just your eyes']] },
  { name: 'Orion Nebula', sky: 'Orion Nebula (M42)', group: 'deep', line: 'A place where stars are being born', cloud: orionNebula, pitch: 8,
    about: 'Four hot young stars at its heart have blown a glowing hollow in a much bigger dark cloud. By eye it is the misty “star” in Orion’s sword.',
    facts: [['From Earth', '1,340 light years'], ['Across', '24 light years'], ['How to see it', 'Binoculars']] },
  { name: 'Ring Nebula', sky: 'Ring Nebula (M57)', group: 'deep', line: 'What our Sun may leave behind', cloud: ringNebula,
    about: 'A dying star like the Sun puffed off its outer layers. The faint dot in the middle is what remains, slowly cooling.',
    facts: [['From Earth', '2,570 light years'], ['Across', 'About 1 light year'], ['How to see it', 'A telescope']] },
  { name: 'Crab Nebula', sky: 'Crab Nebula (M1)', group: 'deep', line: 'A star that exploded in 1054', cloud: crab,
    about: 'Chinese astronomers saw a new star shine in daylight for 23 days. This is the wreck, still flying apart, with a dead star at its heart spinning 30 times a second.',
    facts: [['From Earth', '6,500 light years'], ['Across', '11 light years'], ['How to see it', 'A telescope']] },
  { name: 'Omega Centauri', sky: 'Omega Centauri', group: 'deep', line: 'Ten million stars in one ball', cloud: () => globular(), turns: true,
    about: 'The biggest star cluster of its kind in our galaxy, and perhaps the heart of a small galaxy the Milky Way swallowed. From India it stays low in the south.',
    facts: [['From Earth', '17,000 light years'], ['Age', '12 billion years'], ['How to see it', 'From a dark place']] },
  { name: 'Andromeda', sky: 'Andromeda Galaxy (M31)', group: 'deep', line: 'The farthest thing you can see by eye', cloud: () => galaxy(2, 4.6), turns: true, pitch: 24,
    about: 'The nearest big galaxy, with about a trillion stars. The light you see tonight left it 2.5 million years ago, before our species existed.',
    facts: [['From Earth', '2.5 million light years'], ['Across', '152,000 light years'], ['How to see it', 'From a dark place']] },
  { name: 'Whirlpool', sky: 'Whirlpool Galaxy (M51)', group: 'deep', line: 'A spiral stirred by its neighbour', cloud: () => galaxy(2, 3.3, [0.5, 0.68, 1]), turns: true, pitch: 62,
    about: 'We see it face on, so its two great arms stand out. A smaller galaxy passing by is pulling on them and setting off new stars.',
    facts: [['From Earth', 'About 28 million light years'], ['Found', '1773'], ['How to see it', 'A telescope']] },

  // From NASA's Chandra pages: about 250 million light years away, and a B flat 57 octaves below middle C, found in 2003. The mass is the most it can be: 800 million Suns with the gas right around it (Scharwächter and others, 2013), and some find much less.
  { name: 'Perseus A', kind: 'Black hole', sky: 'Perseus A', group: 'exotic', line: 'So heavy that light can’t leave', cloud: disk, live: 'hole', pitch: 11, around: 'Its galaxy',
    about: 'It sits at the heart of a galaxy in Perseus. The hole itself is black: what glows is gas circling it, and its pull bends the light of the stars behind.',
    facts: [['From Earth', '250 million light years'], ['Mass, at most', '800 million Suns'], ['Its note, too low to hear', 'B flat']],
    photo: { file: 'perseus-a', size: [640, 480], what: 'The hot gas around it, in X-rays. The hole is in the bright middle.', from: 'NASA/CXC/IoA/A. Fabian et al.' } },
  // Turns every 33.4 ms. The distance is the one on our Crab Nebula page.
  { name: 'Crab Pulsar', kind: 'Pulsar', sky: 'Crab Pulsar', group: 'exotic', line: 'A lighthouse the size of a city', cloud: crab, live: 'pulsar', around: 'Its nebula',
    about: 'It is what was left when a star blew up in 1054, bright enough to see by day. Its beams sweep past us as it spins. Here it is slowed down so that you can follow them.',
    facts: [['From Earth', '6,500 light years'], ['Across', 'About 20 km'], ['Spins', '30 times a second']],
    photo: { file: 'crab-pulsar', size: [720, 540], what: 'The middle of the Crab Nebula. The pulsar is the right one of the two bright stars.', from: 'NASA and ESA. Acknowledgment: J. Hester (ASU) and M. Weisskopf (NASA/MSFC)' } },
  // Bibby and others (2008) find 28,000 light years, give or take 6,000. Older work says 42,000. No telescope has a picture of it worth showing.
  { name: 'SGR 1806-20', kind: 'Magnetar', sky: 'SGR 1806-20', group: 'exotic', line: 'One of the strongest magnets known', cloud: () => planet([0.5, 0.6, 1], 0.36), live: 'magnetar', around: 'Its spot in the sky',
    about: 'A dead star like a pulsar, with a far stronger magnetic field. On 27 December 2004 a flash from it reached Earth and disturbed the top of our air. Its field can’t be seen. Here it is drawn as lines.',
    facts: [['From Earth', '28,000 light years'], ['Across', 'About 20 km'], ['One turn', '7.5 seconds']] },
  // GRAVITY gives 886 ± 187 million Suns.
  { name: '3C 273', kind: 'Quasar', sky: '3C 273', group: 'exotic', line: 'The first quasar ever recognised', cloud: disk, live: 'quasar', pitch: 30, around: 'Its spot in the sky',
    about: 'A giant black hole feeding so fast that the gas around it outshines its whole galaxy. Some of that gas is thrown out in a jet.',
    facts: [['From Earth', '2.4 billion light years'], ['Mass', '900 million Suns'], ['Length of its jet', '200,000 light years']],
    photo: { file: '3c-273', size: [440, 440], what: 'The quasar and its jet, in X-rays', from: 'NASA/CXC/SAO/H. Marshall et al.' } },
  { name: 'Sirius B', kind: 'White dwarf', sky: 'Sirius B', group: 'exotic', line: 'The brightest star’s hidden partner', cloud: () => planet([0.72, 0.84, 1], 0.72), live: 'dwarf', around: 'Sirius',
    about: 'It was once a bigger star than the Sun. Its fuel ran out and this hot core stayed: as heavy as the Sun, in a ball smaller than Earth. The star shining beyond it is Sirius itself.',
    facts: [['From Earth', '8.6 light years'], ['Across', 'About 11,300 km'], ['Circles Sirius', 'Every 50 years']],
    photo: { file: 'sirius-b', size: [345, 327], what: 'In X-rays Sirius B is the bright one. The faint one above it is Sirius.', from: 'NASA/SAO/CXC' } },
  { name: 'Eta Carinae', kind: 'Giant double star', sky: 'Eta Carinae', group: 'exotic', line: 'It nearly blew itself apart', cloud: lobes, live: 'eta',
    about: 'In the 1840s it threw off two huge clouds and became the second brightest star in the whole sky. It lived through it. One day it will explode for good.',
    facts: [['From Earth', '7,500 light years'], ['Brightest in', '1843'], ['Its two stars meet', 'Every 5.5 years']],
    photo: { file: 'eta-carinae', size: [640, 480], what: 'The two clouds, with the stars hidden in the middle', from: 'NASA, ESA and the Hubble SM4 ERO Team' } },

  { name: 'Orion', sky: 'Orion', group: 'stars', line: 'Kalpurush, the hunter', cloud: drift,
    about: 'From Earth its stars look like one flat figure. Turn it and the figure falls apart: Rigel and Betelgeuse are hundreds of light years apart.',
    facts: [['Nearest star', 'Bellatrix'], ['Farthest star', 'Alnilam'], ['Best months', 'December to March']],
    stars: { list: [['Betelgeuse', 550], ['Bellatrix', 250], ['Mintaka', 1200], ['Alnilam', 2000], ['Alnitak', 1260], ['Saiph', 650], ['Rigel', 860], ['Meissa', 1100]], joins: [[0, 1], [0, 4], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [0, 7], [1, 7]] } },
  { name: 'Ursa Major', sky: 'Ursa Major', group: 'stars', line: 'Saptarishi, the seven sages', cloud: drift,
    about: 'Five of the seven really do belong together. They were born from one cloud and travel as a group.',
    facts: [['Nearest star', 'Merak'], ['Farthest star', 'Dubhe'], ['Best months', 'March to June']],
    stars: { list: [['Dubhe', 123], ['Merak', 80], ['Phecda', 83], ['Megrez', 81], ['Alioth', 83], ['Mizar', 83], ['Alkaid', 104]], joins: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] } },
  { name: 'Scorpius', sky: 'Scorpius', group: 'stars', line: 'Vrishchika, the scorpion', cloud: drift,
    about: 'One of the few patterns that looks like its name. Red Antares, called Jyeshtha in India, is so big it would swallow Mars if it sat where the Sun is.',
    facts: [['Nearest star', 'Larawag'], ['Farthest star', 'Alniyat'], ['Best months', 'May to August']],
    stars: { list: [['Acrab', 400], ['Dschubba', 440], ['Fang', 590], ['Alniyat', 690], ['Antares', 550], ['Paikauhale', 470], ['Larawag', 64], ['Sargas', 300], ['Girtab', 480], ['Shaula', 570]], joins: [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9]] } },
  { name: 'Leo', sky: 'Leo', group: 'stars', line: 'Simha, the lion', cloud: drift,
    about: 'The hook at the front is his mane and Regulus his heart. Denebola, the tail, is a near neighbour at only 36 light years.',
    facts: [['Nearest star', 'Denebola'], ['Farthest star', 'Adhafera'], ['Best months', 'February to May']],
    stars: { list: [['Regulus', 79], ['Algieba', 130], ['Adhafera', 274], ['Rasalas', 124], ['Algenubi', 247], ['Zosma', 58], ['Denebola', 36], ['Chertan', 165]], joins: [[0, 1], [1, 2], [2, 3], [3, 4], [1, 5], [5, 6], [6, 7], [7, 0], [5, 7]] } },
  { name: 'Cygnus', sky: 'Cygnus', group: 'stars', line: 'Hamsa, the swan', cloud: drift,
    about: 'The swan flies along the Milky Way. Its tail, Deneb, is among the most distant stars you can see by eye, yet still one of the brightest.',
    facts: [['Nearest star', 'Aljanah'], ['Farthest star', 'Deneb'], ['Best months', 'August to November']],
    stars: { list: [['Deneb', 2600], ['Sadr', 1800], ['Albireo', 430], ['Fawaris', 165], ['Aljanah', 73]], joins: [[0, 1], [1, 2], [1, 3], [1, 4]] } },
  { name: 'Cassiopeia', sky: 'Cassiopeia', group: 'stars', line: 'Sharmishtha, the queen’s W', cloud: drift,
    about: 'Five stars, five very different distances. From another star system the W would not exist at all.',
    facts: [['Nearest star', 'Caph'], ['Farthest star', 'Navi'], ['Best months', 'October to January']],
    stars: { list: [['Segin', 410], ['Ruchbah', 99], ['Navi', 550], ['Shedar', 228], ['Caph', 55]], joins: [[0, 1], [1, 2], [2, 3], [3, 4]] } },
];

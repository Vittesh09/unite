/** The Indian stories of the sky, a sentence at a time, each told over the real stars it is about. */
import { NAKSHATRAS } from '../pro/nakshatra';
import { look, standing, type Beat, type Layer, type Side } from './scene';

export interface SkyStory { name: string; hindi: string; /** What to find in Astro Walk. */ sky: string; /** The beat that makes the best still. */ cover: number; beats: Beat[] }

const still = <T>(view: T) => () => view;
const over = (from: number, to: number, seconds: number, t: number) => { const x = Math.min(1, t / seconds); return from + (to - from) * x * x * (3 - 2 * x); };

const plough = still(look([190.5, 56.5], 39));
const SAGES: [string, string, Side?][] = [['Dubhe', 'Kratu'], ['Merak', 'Pulaha'], ['Phecda', 'Pulastya', 'below'], ['Megrez', 'Atri', 'above'], ['Alioth', 'Angiras', 'below'], ['Mizar', 'Vashishtha', 'above'], ['Alkaid', 'Marichi', 'below']];
const seven: Layer = { kind: 'glow', stars: SAGES.map(([star]) => star) };
const ladle: Layer = { kind: 'lines', joins: [['Dubhe', 'Merak', 'Phecda', 'Megrez', 'Dubhe'], ['Megrez', 'Alioth', 'Mizar', 'Alkaid']] };
const pair: Layer = { kind: 'names', of: [['Mizar', 'Vashishtha'], ['Alcor', 'Arundhati', 'left']] };

/** Open country, a little uneven. */
const plain = (az: number) => 0.8 + 0.5 * Math.sin(az * 0.21) + 0.25 * Math.sin(az * 0.83);
const ridge = (x: number) => 1 - Math.abs(Math.sin(x));
const peaks = (az: number) => 0.2 + 0.5 * ridge(az * 0.12) + 0.22 * ridge(az * 0.29 + 1) + 0.08 * ridge(az * 0.7);
const land: Layer = { kind: 'ground', height: plain };
/** Turning far faster than the real sky, which takes a day. */
const TURN = 9;
const north = (lst: number) => standing(25, lst, 0, 31, 62);

const SISTERS = ['Alcyone', 'Atlas', 'Electra', 'Maia', 'Merope', 'Taygeta'];
const cluster = look([56.75, 24.2], 1.9);
const sisters: Layer = { kind: 'glow', stars: SISTERS };

const orion = look([84.2, 3], 34);
const winter = look([91, -4], 54);
const deer: Layer[] = [{
  kind: 'shape', curves: [
    [[84.8, 7], [85.5, 5], [87, 2.4], [85.4, -1.2], [86.7, -4], [84.9, -6.2], [83.8, -6.8], [82.7, -6.2], [81, -4], [82.4, -1.2], [80.8, 2.4], [82.2, 5], [82.8, 7]],
    [[85.5, 5], [87.4, 5.2], [88.793, 7.407]], [[86.4, 1.8], [88.4, 3.6], [88.793, 7.407]],
    [[82.3, 5], [81.6, 5], [81.283, 6.35]], [[81.4, 1.8], [80.4, 3.6], [81.283, 6.35]],
    [[86.2, -3.6], [87.9, -6.4], [86.939, -9.67]], [[84.7, -6.3], [86.2, -7], [86.939, -9.67]],
    [[81.5, -3.6], [79, -4.8], [78.634, -8.202]], [[82.9, -6.3], [80.6, -6.6], [78.634, -8.202]]],
}, { kind: 'figure', figure: 'deer', at: [83.8, 11], size: 0, degrees: 9 }];
const feet: Layer = { kind: 'glow', stars: ['Betelgeuse', 'Bellatrix', 'Rigel', 'Saiph', 'Meissa'] };
const hunter: Layer = { kind: 'figure', figure: 'hunter', at: 'Sirius', size: 0.2, shift: [-0.02, 0.15] };
const sirius: Layer = { kind: 'names', of: [['Sirius', 'Sirius', 'left']] };

const vindhya = (lst: number) => standing(23, lst, 180, 13, 46);
const sageHere: Layer = { kind: 'figure', figure: 'sage', at: [95.988, -72], size: 0.24, shift: [0, 0.02] };
const canopus: Layer[] = [{ kind: 'glow', stars: ['Canopus'] }, { kind: 'names', of: [['Canopus', 'Agastya']] }];
const lowHills: Layer = { kind: 'ground', height: (az) => 2.2 * peaks(az) + 1 };

const south = standing(10, 187, 180, 24, 44);
const cross: Layer = { kind: 'lines', joins: [['Acrux', 'Gacrux'], ['Mimosa', 'Imai']] };
const crossGlow: Layer = { kind: 'glow', stars: ['Acrux', 'Gacrux', 'Mimosa', 'Imai'] };
const sea: Layer = { kind: 'ground', height: () => 0 };

const sistersOfRohini: Layer = { kind: 'glow', stars: NAKSHATRAS.map((n) => n.star) };
const rohini: Layer[] = [{ kind: 'glow', stars: ['Aldebaran'] }, { kind: 'names', of: [['Aldebaran', 'Rohini']] }];
const byRohini = look([67.5, 17.5], 24);
const moon = (phase: (t: number) => number): Layer => ({ kind: 'moon', at: 'Aldebaran', size: 0.34, shift: [-0.24, -0.16], phase });

export const STORIES: SkyStory[] = [
  { name: 'Saptarishi', hindi: 'सप्तर्षि', sky: 'Ursa Major', cover: 1, beats: [
    { say: 'Seven bright stars shine in the north.', view: plough, layers: [seven] },
    { say: 'They are the Saptarishi, the seven sages.', view: plough, layers: [seven, ladle, { kind: 'names', of: SAGES }] },
    { say: 'Look closely at Vashishtha. Beside him is a faint star, his wife Arundhati.', view: still(look([201.14, 54.96], 1.1)), layers: [{ kind: 'glow', stars: ['Mizar', 'Alcor'] }, pair] },
    { say: 'At many weddings, the couple is shown these two stars.', view: still(look([201.14, 54.86], 1.4)), layers: [{ kind: 'glow', stars: ['Mizar', 'Alcor'] }, pair, { kind: 'figure', figure: 'couple', at: [201.14, 54.96], size: 0.36, shift: [0, 0.36] }] },
    { say: 'Can you see both? It’s an old test of eyesight.', view: plough, layers: [ladle, { kind: 'glow', stars: ['Mizar'] }] }] },
  { name: 'Dhruva', hindi: 'ध्रुव', sky: 'Polaris', cover: 2, beats: [
    { say: 'Young Prince Dhruva was pushed off his father’s lap.', view: still(north(20)), layers: [land, { kind: 'figure', figure: 'child', at: 'Polaris', size: 0.26, shift: [0, 0.34] }] },
    { say: 'He set out to win a place no one could move him from.', view: still(north(20)), layers: [land, { kind: 'figure', figure: 'sage', at: 'Polaris', size: 0.26, shift: [0, 0.34] }, { kind: 'glow', stars: ['Polaris'] }] },
    { say: 'He was given a star. All the others turn, and his stays still.', view: (t) => north(20 + TURN * Math.min(t, 9)), layers: [land, { kind: 'trails', speed: TURN }, { kind: 'glow', stars: ['Polaris'] }] },
    { say: 'Face north to find it. We call it the Pole Star.', view: still(north(20 + TURN * 9)), layers: [land, { kind: 'glow', stars: ['Polaris'] }, { kind: 'names', of: [['Polaris', 'Dhruva']] }] }] },
  { name: 'Rohini', hindi: 'रोहिणी', sky: 'Aldebaran', cover: 1, beats: [
    { say: 'The Moon married 27 sisters, all of them stars.', view: (t) => look([50 + 5 * t, 21], 70), layers: [sistersOfRohini] },
    { say: 'But he only had time for Rohini.', view: still(byRohini), layers: [...rohini, moon(() => 180)] },
    { say: 'Their father cursed him to waste away.', view: still(byRohini), layers: [...rohini, moon((t) => over(180, 352, 4, t))] },
    { say: 'Then the curse was softened, so he fades and grows again each month.', view: still(byRohini), layers: [...rohini, moon((t) => over(352, 540, 4, t))] },
    { say: 'Now he visits every sister, about one a night.', view: (t) => look([68 + 5 * t, 21], 60), layers: [sistersOfRohini, { kind: 'names', of: [['Aldebaran', 'Rohini']] }] }] },
  { name: 'Krittika', hindi: 'कृत्तिका', sky: 'Pleiades (M45)', cover: 1, beats: [
    { say: 'Six sisters found a baby and cared for him.', view: still(cluster), layers: [sisters, { kind: 'figure', figure: 'baby', at: [56.75, 24.2], size: 0.24, shift: [0, 0.42] }] },
    { say: 'Each of them wanted to feed him, so he grew six faces.', view: still(cluster), layers: [sisters, ...SISTERS.map((s): Layer => ({ kind: 'figure', figure: 'mother', at: s, size: 0.1, shift: [0, 0.07] }))] },
    { say: 'They became the Krittika. He was named after them: Kartikeya.', view: still(cluster), layers: [sisters, { kind: 'lines', joins: [['Atlas', 'Alcyone', 'Merope', 'Electra', 'Taygeta', 'Maia', 'Alcyone']] }] },
    { say: 'Count them tonight. Most people can see six.', view: still(look([56.75, 22], 14)), layers: [sisters] }] },
  { name: 'Mriga', hindi: 'मृग', sky: 'Orion', cover: 1, beats: [
    { say: 'A deer is hiding in these stars.', view: still(orion), layers: [feet] },
    { say: 'Four bright stars are his feet. The small one is his head.', view: still(orion), layers: [feet, ...deer] },
    { say: 'The brightest star of all is the hunter.', view: still(winter), layers: [...deer, sirius, hunter] },
    { say: 'He has shot his arrow. It’s the three stars in a row.', view: still(winter), layers: [...deer, sirius, hunter, { kind: 'arrow', from: 'Sirius', to: 'Mintaka' }, { kind: 'glow', stars: ['Mintaka', 'Alnilam', 'Alnitak'] }] }] },
  { name: 'Agastya', hindi: 'अगस्त्य', sky: 'Canopus', cover: 3, beats: [
    { say: 'The Vindhya mountains grew so tall that they blocked the Sun.', view: still(vindhya(50)), layers: [{ kind: 'ground', height: (az, t) => over(3, 21, 3, t) * peaks(az) + 1 }] },
    { say: 'The sage Agastya asked them to bow until he came back.', view: still(vindhya(50)), layers: [{ kind: 'ground', height: (az, t) => over(21, 2.2, 2, t) * peaks(az) + 1 }, sageHere] },
    { say: 'He went south, and never returned.', view: (t) => vindhya(over(50, 80, 6, t)), layers: [lowHills, ...canopus] },
    { say: 'His star shines low in the south. When it returns at dawn, the monsoon is ending.', view: still(vindhya(80)), layers: [lowHills, ...canopus] }] },
  { name: 'Trishanku', hindi: 'त्रिशंकु', sky: 'Crux', cover: 2, beats: [
    { say: 'King Trishanku wanted to enter heaven alive.', view: still(south), layers: [sea, { kind: 'figure', figure: 'king', at: [187, -78], size: 0.26, shift: [0, 0] }] },
    { say: 'The gods threw him out. A sage stopped him as he fell.', view: still(south), layers: [sea, { kind: 'figure', figure: 'king', at: [187, -45], size: 0.26, turn: 145 }, { kind: 'figure', figure: 'sage', at: [187, -79], size: 0.2 }] },
    { say: 'So he hangs there still, upside down, between the earth and the sky.', view: still(south), layers: [sea, crossGlow, { kind: 'figure', figure: 'king', at: 'Gacrux', size: 0.3, shift: [0, -0.22], turn: 180 }, cross] },
    { say: 'In spring, look for his four stars low in the south.', view: still(south), layers: [sea, crossGlow, cross, { kind: 'names', of: [['Mimosa', 'Trishanku', 'left']] }] }] },
];

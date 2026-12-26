/**
 * What Indian tradition says of each nakshatra, in our own words, in the order of NAKSHATRAS.
 * Gods and natures follow the Brihat Samhita (chapter 98) and agree with the Taittiriya lists. Meanings are in at least two of
 * Monier-Williams, the All Skies Encyclopaedia and dharmawiki.org. Where they disagree, as for Swati, there is none.
 */
export interface Lore { meaning?: string; deity: string; about: string; month?: string }

const KETU = 'Ketu, the Moon’s south node';
const RAHU = 'Rahu, the Moon’s north node';
/** The planets take turns, three times round. */
const RULERS = [KETU, 'Venus (Shukra)', 'Sun (Surya)', 'Moon (Chandra)', 'Mars (Mangal)', RAHU, 'Jupiter (Guru)', 'Saturn (Shani)', 'Mercury (Budh)'];
export const rulerOf = (index: number) => RULERS[index % 9];

const NATURES = {
  fixed: 'Fixed, for things meant to last', moving: 'Moving, for travel and change', light: 'Light, for trade, study and healing', soft: 'Soft, for friendship and the arts',
  sharp: 'Sharp, for stern work', fierce: 'Fierce, for fire and conflict', mixed: 'Mixed, both soft and sharp',
};
const NATURE: (keyof typeof NATURES)[] = [
  'light', 'fierce', 'mixed', 'fixed', 'soft', 'sharp', 'moving', 'light', 'sharp',
  'fierce', 'fierce', 'fixed', 'light', 'soft', 'moving', 'mixed', 'soft', 'sharp',
  'sharp', 'fierce', 'fixed', 'moving', 'moving', 'moving', 'fierce', 'fixed', 'soft',
];
/** What it was thought good for, as old guides to choosing a day put it. */
export const natureOf = (index: number) => NATURES[NATURE[index]];

export const LORE: Lore[] = [
  { meaning: 'The one with horses', deity: 'The Ashvins, twin healers of the gods', month: 'Ashwin', about: 'Two horsemen who ride out before dawn to heal and to rescue. The count of 27 begins here today.' },
  { meaning: 'The bearer', deity: 'Yama, god of the dead', about: 'It carries life as a womb does. Yama is its god, so birth and death meet here.' },
  { meaning: 'An old name of the Pleiades', deity: 'Agni, god of fire', month: 'Kartik', about: 'The mothers who nursed Kartikeya, son of Shiva. The oldest lists of nakshatras begin with it.' },
  { meaning: 'The red one', deity: 'Prajapati, lord of creation', about: 'The Moon’s favourite of his 27 wives. For loving her most he was cursed to wane, and to grow again each month.' },
  { meaning: 'The deer’s head', deity: 'Soma, the Moon god', month: 'Margashirsha', about: 'A small knot of stars at the top of Orion, where India saw a deer.' },
  { meaning: 'Wet', deity: 'Rudra, god of storms', about: 'A tear, or the first rain. The Sun comes here in late June, as the monsoon spreads across India.' },
  { meaning: 'The two who bring wealth back', deity: 'Aditi, mother of the gods', about: 'What was lost returns. The Ramayana says Rama was born under it.' },
  { meaning: 'The nourisher', deity: 'Brihaspati, teacher of the gods', month: 'Paush', about: 'It feeds, as a cow does. Tradition holds it good for most beginnings, though not for weddings.' },
  { meaning: 'The embrace', deity: 'The Nagas, serpent gods', about: 'A serpent’s coil. Its stars are the head of Hydra, so India and Greece both saw a snake here.' },
  { meaning: 'The bountiful', deity: 'The Pitris, the ancestors', month: 'Magh', about: 'A throne passed down. It honours the people who came before us.' },
  { meaning: 'The first reddish one', deity: 'Bhaga, god of good fortune', month: 'Phalgun', about: 'The front of a bed, for rest, love and good luck. The next nakshatra is the back of it.' },
  { meaning: 'The second reddish one', deity: 'Aryaman, god of custom and hospitality', month: 'Phalgun', about: 'The back of the same bed. Aryaman looks after how people live together.' },
  { meaning: 'The hand', deity: 'Savitar, the Sun that wakes the world', about: 'Five stars of Corvus make the hand. The Vedas call Savitar golden-handed.' },
  { meaning: 'The bright one', deity: 'Tvashtar, maker for the gods', month: 'Chaitra', about: 'A single jewel, the star Spica. India’s national calendar measures the nakshatras from it.' },
  { deity: 'Vayu, god of the wind', about: 'A young shoot that bends and doesn’t break. Old poets wrote that rain falling under Swati turns into pearls.' },
  { meaning: 'Forked', deity: 'Indra and Agni together', month: 'Vaishakh', about: 'A decorated gateway, shared by two gods. Its older name is Radha.' },
  { meaning: 'The one after Radha', deity: 'Mitra, god of friendship', about: 'It follows Vishakha, once called Radha. Mitra stands for friends who keep their word.' },
  { meaning: 'The eldest', deity: 'Indra, king of the gods', month: 'Jyeshtha', about: 'The red heart of Scorpius, with the chief of the gods over it.' },
  { meaning: 'The root', deity: 'Nirriti, goddess of loss', about: 'What everything grows from, and what is pulled up. The centre of the Milky Way lies in this part of the sky.' },
  { meaning: 'The first unconquered one', deity: 'Apas, the waters', month: 'Ashadh', about: 'Water washes clean, and a winnowing basket keeps the grain and lets the husk go.' },
  { meaning: 'The second unconquered one', deity: 'The Vishvedevas, all the gods together', month: 'Ashadh', about: 'One old text ties it to a victory that can’t be undone.' },
  { meaning: 'Hearing', deity: 'Vishnu, the preserver', month: 'Shravan', about: 'An ear, for learning by listening. Its three stars are also seen as Vishnu’s three footprints.' },
  { meaning: 'Most famous, from its older name Shravishtha', deity: 'The eight Vasus, gods of nature', about: 'A drum, in the small diamond of stars we call Delphinus.' },
  { meaning: 'A hundred healers', deity: 'Varuna, god of the waters', about: 'An empty circle around a hundred faint stars.' },
  { meaning: 'The first of the blessed feet', deity: 'Aja Ekapada, the one-footed', month: 'Bhadrapad', about: 'One side of the Great Square of Pegasus. India saw the four legs of a cot.' },
  { meaning: 'The second of the blessed feet', deity: 'Ahirbudhnya, serpent of the deep', month: 'Bhadrapad', about: 'The other side of the same square, which makes the back legs of the cot.' },
  { meaning: 'The wealthy one', deity: 'Pushan, guardian of travellers', about: 'The last of the 27. Pushan keeps herds and travellers safe to the end of the road.' },
];

/** The 27 lunar mansions of Indian astronomy, and which one the Moon is in. */
import { EclipticGeoMoon } from 'astronomy-engine';
import { DAY_MS } from '../astro/ephemeris';

export interface Nakshatra { name: string; hindi: string; star: string; symbol: string }

/** Each with a star traditionally linked to it. Texts differ on a few. */
export const NAKSHATRAS: Nakshatra[] = ([
  ['Ashwini', 'अश्विनी', 'Sheratan', 'Horse’s head'], ['Bharani', 'भरणी', 'Bharani', 'Womb'], ['Krittika', 'कृत्तिका', 'Alcyone', 'Blade'],
  ['Rohini', 'रोहिणी', 'Aldebaran', 'Cart'], ['Mrigashira', 'मृगशिरा', 'Meissa', 'Deer’s head'], ['Ardra', 'आर्द्रा', 'Betelgeuse', 'Teardrop'],
  ['Punarvasu', 'पुनर्वसु', 'Pollux', 'Quiver of arrows'], ['Pushya', 'पुष्य', 'Asellus Australis', 'Cow’s udder'], ['Ashlesha', 'आश्लेषा', 'Ashlesha', 'Coiled serpent'],
  ['Magha', 'मघा', 'Regulus', 'Royal throne'], ['Purva Phalguni', 'पूर्वा फाल्गुनी', 'Zosma', 'Front legs of a bed'], ['Uttara Phalguni', 'उत्तरा फाल्गुनी', 'Denebola', 'Back legs of a bed'],
  ['Hasta', 'हस्त', 'Algorab', 'Hand'], ['Chitra', 'चित्रा', 'Spica', 'Bright jewel'], ['Swati', 'स्वाति', 'Arcturus', 'Shoot in the wind'],
  ['Vishakha', 'विशाखा', 'Zubenelgenubi', 'Decorated arch'], ['Anuradha', 'अनुराधा', 'Dschubba', 'Lotus'], ['Jyeshtha', 'ज्येष्ठा', 'Antares', 'Earring'],
  ['Mula', 'मूल', 'Shaula', 'Bundle of roots'], ['Purva Ashadha', 'पूर्वाषाढ़ा', 'Kaus Media', 'Winnowing basket'], ['Uttara Ashadha', 'उत्तराषाढ़ा', 'Nunki', 'Elephant’s tusk'],
  ['Shravana', 'श्रवण', 'Altair', 'Ear'], ['Dhanishta', 'धनिष्ठा', 'Rotanev', 'Drum'], ['Shatabhisha', 'शतभिषा', 'Hydor', 'Empty circle'],
  ['Purva Bhadrapada', 'पूर्वा भाद्रपदा', 'Markab', 'Front of a cot'], ['Uttara Bhadrapada', 'उत्तरा भाद्रपदा', 'Algenib', 'Back of a cot'], ['Revati', 'रेवती', 'Revati', 'Fish'],
] as const).map(([name, hindi, star, symbol]) => ({ name, hindi, star, symbol }));

const J2000 = Date.UTC(2000, 0, 1, 12);
const SPAN = 360 / 27;

/** The traditional first sounds of a name, four to each nakshatra, one for each quarter of it. Regions differ on a few. */
const SOUNDS = ('Chu चू,Che चे,Cho चो,La ला|Li ली,Lu लू,Le ले,Lo लो|A अ,I ई,U उ,E ए|O ओ,Va वा,Vi वी,Vu वू|Ve वे,Vo वो,Ka का,Ki की|Ku कु,Gha घ,Nga ङ,Chha छ'
  + '|Ke के,Ko को,Ha हा,Hi ही|Hu हू,He हे,Ho हो,Da डा|Di डी,Du डू,De डे,Do डो|Ma मा,Mi मी,Mu मू,Me मे|Mo मो,Ta टा,Ti टी,Tu टू|Te टे,To टो,Pa पा,Pi पी'
  + '|Pu पू,Sha ष,Na ण,Tha ठ|Pe पे,Po पो,Ra रा,Ri री|Ru रू,Re रे,Ro रो,Ta ता|Ti ती,Tu तू,Te ते,To तो|Na ना,Ni नी,Nu नू,Ne ने|No नो,Ya या,Yi यी,Yu यू'
  + '|Ye ये,Yo यो,Bha भा,Bhi भी|Bhu भू,Dha धा,Pha फा,Dha ढा|Bhe भे,Bho भो,Ja जा,Ji जी|Khi खी,Khu खू,Khe खे,Kho खो|Ga गा,Gi गी,Gu गू,Ge गे|Go गो,Sa सा,Si सी,Su सू'
  + '|Se से,So सो,Da दा,Di दी|Du दू,Tha थ,Jha झ,Na ञ|De दे,Do दो,Cha चा,Chi ची').split('|').map((four) => four.split(',').map((s) => s.split(' ') as [latin: string, hindi: string]));

/** Lahiri ayanamsa, the offset India's national calendar uses between the seasons and the stars. */
export const ayanamsa = (date: Date) => 23.8571 + 50.2788 / 3600 * (date.getTime() - J2000) / (365.25 * DAY_MS);

const place = (date: Date) => (EclipticGeoMoon(date).lon - ayanamsa(date) + 360) % 360 / SPAN;

/** The Moon's nakshatra and the moment it moves on. */
export function moonNakshatra(date: Date) {
  const now = place(date);
  const index = Math.floor(now);
  const inside = (t: number) => Math.floor(place(new Date(t))) === index;
  let [low, high] = [date.getTime(), date.getTime() + 1.3 * DAY_MS];
  while (high - low > 30_000) {
    const middle = (low + high) / 2;
    if (inside(middle)) low = middle;
    else high = middle;
  }
  return { index, nakshatra: NAKSHATRAS[index], next: NAKSHATRAS[(index + 1) % 27], until: new Date(high) };
}

/** What a birth takes from the Moon: its nakshatra, which quarter of it, and that quarter's sound for a name. */
export function birthStar(date: Date) {
  const now = place(date);
  const index = Math.floor(now);
  const quarter = Math.floor((now - index) * 4);
  return { nakshatra: NAKSHATRAS[index], quarter, sound: SOUNDS[index][quarter], sounds: SOUNDS[index] };
}

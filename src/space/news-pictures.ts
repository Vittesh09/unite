/** Unite's own pictures, for stories that come without one we may show. */
import type { Article } from './news';

/** What a headline is about, the clearest signs first. */
const ABOUT: [string, RegExp][] = [
  ['mars', /\bMars\b|Martian|Perseverance|Curiosity|Mangalyaan/i],
  ['moon', /\bMoon\b|\blunar\b|Artemis|Chandrayaan|Orion (spacecraft|capsule)/i],
  ['jupiter', /Jupiter|Europa|\bJuno\b|Ganymede/i],
  ['saturn', /Saturn|\bTitan\b|Dragonfly/i],
  ['sun', /\bsolar (flare|storm|wind|probe|corona|physics)|\bthe Sun\b|Aditya|sunspot|space weather/i],
  ['galaxy', /galax|Hubble|Webb|telescope|universe|black hole|dark (matter|energy)|\bRoman\b/i],
  ['nebula', /nebula|supernova|star[- ]form/i],
  ['stars', /exoplanet|\bstars?\b|asteroid|comet|meteor/i],
  ['launch', /launch|rocket|liftoff|lifts? off|Falcon|Starship|PSLV|GSLV|LVM3|Vikram-1|Agnibaan|booster|engine/i],
  ['orbit', /satellite|Starlink|orbit|space station|\bISS\b|\bcrew|astronaut|spacewalk|Gaganyaan|NISAR|debris/i],
];
/** For stories that name none of these. */
const ANY = ['stars', 'orbit', 'saturn', 'nebula', 'galaxy', 'jupiter'];
const number = (text: string) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

/** The picture that suits a story. The same story always gets the same one, wherever it is shown. */
export function pictureFor(a: Pick<Article, 'title' | 'url'>): string {
  const name = ABOUT.find(([, words]) => words.test(a.title))?.[0] ?? ANY[number(a.url) % ANY.length];
  return `images/news/${name}.webp`;
}

/** Launch dates from Launch Library 2 and headlines from Spaceflight News API, both by The Space Devs. */
import { clockCycle } from '../lib/format';
import { getJson, loadLive, readLive, type Live } from '../lib/live';

const HOUR = 3_600_000;
const TOPICS = ['ISRO', 'Chandrayaan', 'Gaganyaan', 'NISAR', 'PSLV', 'GSLV', 'LVM3', 'Aditya-L1', 'Skyroot', 'Agnikul', 'US-India', 'India’s', 'Indian'];

export interface Article { title: string; url: string; site: string; summary: string; date: string; image?: string }
export interface Launch { name: string; rocket: string; net: string; precision: string; status: string }

export interface RawArticle { title: string; url: string; news_site: string; summary: string; published_at: string; image_url?: string }
interface RawLaunch { name: string; net: string; net_precision: { name: string } | null; status: { abbrev: string } }

/** The service matches parts of words, so drop Indiana and the Indian Ocean, and anything Indian that isn't about space. */
const SPACE = /space|satellite|rocket|orbit|launch|lunar|moon|mars|astronaut|telescope|constellation|debris|solar/i;
export const isAboutIndia = (title: string) => /\bISRO\b|Chandrayaan|Gaganyaan|NISAR|\bPSLV|\bGSLV|LVM3|Aditya-L1|Skyroot|Agnikul/i.test(title)
  || (/US-India|India[’']s|\bIndian(?! Ocean)\b/i.test(title) && SPACE.test(title));
/** SpaceX makes other headlines too: about money, politics and its owner's other companies. */
export const isAboutSpacex = (title: string) => /SpaceX|Starship|Falcon (9|Heavy)|Starlink/i.test(title)
  && !/Tesla|\bxAI\b|Grok|Twitter|merger|\bIPO\b|stock|shares?\b|valuation|lawsuit|\bsue[sd]?\b|Ukrain|soldier|smuggl|sneaking|\bMOD\b|House chair|senator|election|funding over/i.test(title);
/** Bellatrix is also a star in Orion. */
export const isCompany = (title: string) => /Skyroot|Agnikul|Pixxel|Dhruva Space|GalaxEye|Digantara/i.test(title)
  || (/Bellatrix/i.test(title) && /Aerospace|India|raises|thruster|propulsion|VLEO|satellite|funding|startup/i.test(title));
/** Everything else about space and astronomy is welcome. What stays out is money, politics and who runs what, and pages only for the press or for schools. */
const DULL = /Tesla|\bxAI\b|Grok|Twitter|merger|takeover|\bIPO\b|stock\b|shares\b|valuation|lawsuit|\bsue[sd]?\b|investor|investment|funding|raises \S*\d|series [A-F]\b|revenue|earnings|acqui(res?|red|sition)|\bstake\b|\bCEO\b|Congress|Senat|House (chair|panel|committee|bill)|\bbills?\b|budget|shutdown|election|\bpolicy\b|procurement|minister|\bawards? .*contract|contracts? (award|to)|semiconductor|strategic competition|Ukrain|soldier|smuggl|sneaking|\bMOD\b|Invites? Media|Sets Coverage|Media Accreditation|Innovation Challenge|Early Stage Innovations|^Protected:|^EIC:/i;
export const isForEveryone = (title: string) => isAboutIndia(title) || isCompany(title) || !DULL.test(title);
const isWeb = (url: string) => /^https?:\/\//.test(url);

/** NASA lets its pictures be used, but not its logo. Its picture of the day often belongs to someone else. */
const mayShow = (r: RawArticle) => {
  try {
    const { hostname, protocol } = new URL(r.image_url!);
    return protocol === 'https:' && /(^|\.)nasa\.gov$/.test(hostname) && !/logo|meatball|insignia|worm|\/apod\//i.test(r.image_url!);
  } catch { return false; }
};
const PUBLISHER: Record<string, string> = { Arstechnica: 'Ars Technica', NASASpaceflight: 'NASASpaceflight.com', SpaceDaily: 'Space Daily', 'SpacePolicyOnline.com': 'Space Policy Online' };

/** NASA's words are free to use. From everyone else only the headline is kept, never their summary or picture. */
export function toArticle(r: RawArticle): Article {
  const theirs = r.news_site === 'NASA' && !/^APOD/.test(r.title);
  // The picture of the day arrives as "APOD: 2026 December 22 – Stars Dance". Its own name is enough.
  const title = r.title.trim().replace(/^APOD: \d{4} \w+ \d+ [–-] /, 'Picture of the day: ');
  return { title, url: r.url, site: PUBLISHER[r.news_site] ?? r.news_site, date: r.published_at, summary: theirs ? r.summary : '', image: theirs && mayShow(r) ? r.image_url : undefined };
}

const SHORT = /(?:^|[\s(])(?:[A-Z]|[ap]\.m|U\.S|Dr|Mr|Mrs|Ms|St|Lt|Col|Gen|No|vs|e\.g|i\.e|approx|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec|Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/;
/** Whole sentences only, up to `most` words. The service cuts summaries off part-way, so a broken last sentence goes. */
export function brief(text: string, most = 60): string {
  const cut = /(?:\[(?:…|\.\.\.|&hellip;)\]|…|\.\.\.)\s*$/.test(text);
  const clean = text.replace(/\s*(?:\[(?:…|\.\.\.|&hellip;)\]|…|\.\.\.)\s*$/, '').replace(/^\s*\d+ min read\s*/i, '').replace(/\s+/g, ' ').trim();
  let kept = '';
  for (const { index, 0: mark } of clean.matchAll(/[.!?]+["”’)]*(?=\s|$)/g)) {
    const end = index + mark.length;
    const next = clean.slice(end).trimStart();
    if (mark[0] === '.' && SHORT.test(clean.slice(0, index)) && (next || cut)) continue;
    if (next && !/^["“‘(]?[A-Z0-9]/.test(next)) continue;
    const upTo = clean.slice(0, end);
    if (upTo.split(' ').length > most) break;
    kept = upTo;
  }
  return kept;
}

const stories = (key: string, minutes: number, query: Record<string, string>, wanted: (title: string) => boolean) => () => loadLive<Article[]>(key, minutes * 60_000, async () => {
  const { results } = await getJson<{ results: RawArticle[] }>(`https://api.spaceflightnewsapi.net/v4/articles/?${new URLSearchParams({ ...query, ordering: '-published_at' })}`);
  return results.filter((r) => isWeb(r.url) && wanted(r.title)).map(toArticle);
});

/** One agency can publish twenty in a day. It gives way to the others, and what is out in the sky comes before office news. */
const A_DAY = 5;
const SKY = /planet|star\b|stars\b|galax|nebula|black hole|telescope|Hubble|Webb|\bRoman\b|Euclid|Gaia|comet|asteroid|Mars|Moon|lunar|Venus|Mercury|Jupiter|Saturn|Titan|\bSun\b|solar|eclipse|meteor|rover|astronaut|spacewalk|launch|^APOD|Picture of the day/i;
export function balanced(list: Article[]): Article[] {
  const kept = new Set<Article>();
  const days = new Map<string, Article[]>();
  for (const a of list) {
    const key = `${a.site} ${a.date.slice(0, 10)}`;
    days.set(key, [...days.get(key) ?? [], a]);
  }
  for (const day of days.values()) [...day.filter((a) => SKY.test(a.title)), ...day.filter((a) => !SKY.test(a.title))].slice(0, A_DAY).forEach((a) => kept.add(a));
  const titles = new Set<string>();
  return list.filter((a) => kept.has(a) && !titles.has(a.title.toLowerCase()) && !!titles.add(a.title.toLowerCase()));
}
/** `next` is where the older ones begin, or null when these were the last. */
export interface Page { stories: Article[]; next: string | null }
const PAGE = 80;
async function page(before?: string): Promise<Page> {
  const { results } = await getJson<{ results: RawArticle[] }>(`https://api.spaceflightnewsapi.net/v4/articles/?${new URLSearchParams({ limit: String(PAGE), ordering: '-published_at', ...(before ? { published_at_lt: before } : {}) })}`);
  return { stories: balanced(results.filter((r) => isWeb(r.url) && isForEveryone(r.title)).map(toArticle)), next: results.length < PAGE ? null : results.at(-1)!.published_at };
}
const loadLatest = () => loadLive<Page>('news.all', 15 * 60_000, () => page());
/** Every story there is, newest first. */
export async function allNews(): Promise<Live<Article[]> & { next: string | null } | null> {
  const live = await loadLatest();
  return live && { ...live, data: live.data.stories, next: live.data.next };
}
export const olderNews = page;

export const loadNews = stories('news.india', 30, { title_contains_one: TOPICS.join(','), limit: '40' }, isAboutIndia);
export const loadNasaNews = stories('news.nasa.2', 30, { news_site: 'NASA', limit: '20' }, () => true);
export const spacexNews = stories('news.spacex', 30, { title_contains_one: 'SpaceX,Starship,Falcon 9,Falcon Heavy,Starlink', limit: '30' }, isAboutSpacex);
/** Only about ten a year, so these can wait longer. */
export const loadCompanyNews = stories('news.companies', 720, { title_contains_one: 'Skyroot,Agnikul,Pixxel,Dhruva Space,GalaxEye,Digantara,Bellatrix', limit: '40' }, isCompany);

/** Several lists as one, newest first, each story once. What did load is shown even when the rest didn't. */
export function together(lists: (Live<Article[]> | null)[]): Live<Article[]> | null {
  const got = lists.filter((l) => l !== null);
  if (!got.length) return null;
  const data = [...new Map(got.flatMap((l) => l.data).map((a) => [a.url, a])).values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return { data, at: new Date(Math.min(...got.map((l) => +l.at))), fresh: got.length === lists.length && got.every((l) => l.fresh) };
}
/** The other launch companies' news. Their names are ordinary words elsewhere, so the whole name has to be there. */
export const isLaunchCompany = (title: string) => /Rocket Lab|Blue Origin|New Glenn|New Shepard|Firefly Aerospace|United Launch Alliance|\bULA\b|Vulcan (Centaur|rocket|launch)/.test(title) && !DULL.test(title);
const loadLaunchCompanyNews = stories('news.launchers', 60, { title_contains_one: 'Rocket Lab,Blue Origin,New Glenn,New Shepard,Firefly Aerospace,United Launch Alliance,Vulcan', limit: '30' }, isLaunchCompany);
/** Every private company together, India's among them. */
export const companyNews = async () => together(await Promise.all([spacexNews(), loadLaunchCompanyNews(), loadCompanyNews()]));
export const indiaNews = async () => together(await Promise.all([loadNews(), loadCompanyNews()]));

/** Agency 31 is ISRO and 121 is SpaceX, which launch their own. 44 is NASA, which mostly flies on rockets run by others. */
const ISRO = 'lsp__id=31';
const NASA = 'mission__agency__ids=44';
const SPACEX = 'lsp__id=121';
/** The service allows 15 requests an hour, so keep what it says. */
const launches = (when: 'upcoming' | 'previous', whose: string, limit = 10) => async () => {
  const { results } = await getJson<{ results: RawLaunch[] }>(`https://ll.thespacedevs.com/2.3.0/launches/${when}/?${whose}&limit=${limit}&mode=list`);
  return results.map((r): Launch => {
    const [rocket, ...rest] = r.name.split(' | ');
    return { rocket: rocket.replace('LVM-3', 'LVM3').replace(/ Block 5$/, ''), name: rest.join(' | ') || rocket, net: r.net, precision: r.net_precision?.name ?? 'Day', status: r.status.abbrev };
  });
};
export const loadUpcoming = () => loadLive<Launch[]>('launches', 6 * HOUR, launches('upcoming', ISRO));
export const loadNasaUpcoming = () => loadLive<Launch[]>('launches.nasa', 6 * HOUR, launches('upcoming', NASA));

/** Whose rocket it is, by its name: the list doesn't say. */
const ROCKETS: [Whose, RegExp][] = [
  ['SpaceX', /^(Falcon|Starship)/i], ['Rocket Lab', /^(Electron|HASTE|Neutron)/i], ['Blue Origin', /^New (Glenn|Shepard)/i], ['ULA', /^(Atlas V|Vulcan)/i],
  ['Firefly', /^(Firefly|Alpha|Eclipse)/i], ['Skyroot', /^Vikram/i], ['Agnikul', /^Agnibaan/i],
  ['Europe', /^(Ariane|Vega|Spectrum|Miura|RFA)/i], ['Japan', /^(H3|H-?II|Epsilon|KAIROS)/i],
  ['China', /^(Long March|Smart Dragon|Jielong|Kuaizhou|Kinetica|Ceres|Zhuque|Tianlong|Hyperbola|Gravity|Nebula|Pallas)/i],
];
const COMPANIES = ['SpaceX', 'Rocket Lab', 'Blue Origin', 'ULA', 'Firefly', 'Skyroot', 'Agnikul'] as const;
const COUNTRIES = ['Europe', 'Japan', 'China'] as const;
export type Whose = 'ISRO' | 'NASA' | (typeof COUNTRIES)[number] | (typeof COMPANIES)[number];
export const isPrivate = (whose?: Whose) => (COMPANIES as readonly (Whose | undefined)[]).includes(whose);
/** These go up every few days, enough to bury everything else. */
export const isStarlink = (l: Launch) => /^Starlink/i.test(l.name);
export const rocketOf = (rocket: string) => ROCKETS.find(([, names]) => names.test(rocket))?.[0];
const loadWorldUpcoming = () => loadLive<Launch[]>('launches.world', 6 * HOUR, launches('upcoming', '', 50));
export const loadSpacexUpcoming = () => loadLive<Launch[]>('launches.spacex', 6 * HOUR, launches('upcoming', SPACEX));
export const loadPrevious = () => loadLive<Launch[]>('launched', 12 * HOUR, launches('previous', ISRO));

export type Coming = Launch & { whose: Whose };
/** Everything still to come, soonest first, each launch once: NASA's often fly on a company's rocket, and are in both lists. */
function everyone(isro: Launch[], nasa: Launch[], world: Launch[]): Coming[] {
  // Some payloads are kept secret, and a name with a question mark is only a guess.
  const others = world.filter((l) => !/unknown|\?|TBD|xxx/i.test(l.name)).flatMap((l) => { const whose = rocketOf(l.rocket); return whose ? [{ ...l, whose }] : []; });
  const all: Coming[] = [...isro.map((l) => ({ ...l, whose: 'ISRO' as const })), ...nasa.map((l) => ({ ...l, whose: 'NASA' as const })), ...others];
  const seen = new Set<string>();
  return all.filter((l) => {
    const key = `${l.rocket} ${l.name}`;
    return Date.parse(l.net) > Date.now() && !seen.has(key) && !!seen.add(key);
  }).sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
}
const loadEveryone = async () => {
  const [isro, nasa, world] = await Promise.all([loadUpcoming(), loadNasaUpcoming(), loadWorldUpcoming()]);
  return everyone(isro?.data ?? [], nasa?.data ?? [], world?.data ?? []);
};
/** The same from what the phone already has, without asking for anything. */
export const savedLaunches = () => everyone(...(['launches', 'launches.nasa', 'launches.world'] as const).map((key) => readLive<Launch[]>(key, 0)?.data ?? []) as [Launch[], Launch[], Launch[]]);

/** The next few from each. */
const MOST: Partial<Record<Whose, number>> = { ISRO: 4, NASA: 4, SpaceX: 3, Europe: 3, Japan: 3, China: 3 };
export async function comingLaunches(): Promise<Coming[]> {
  const count = new Map<Whose, number>();
  return (await loadEveryone()).filter((l) => {
    if (isStarlink(l)) return false;
    count.set(l.whose, (count.get(l.whose) ?? 0) + 1);
    return count.get(l.whose)! <= (MOST[l.whose] ?? 2);
  });
}
/** What the private companies send up next, whoever it is for. */
export async function loadPrivateUpcoming(): Promise<Live<Launch[]> | null> {
  const world = await loadWorldUpcoming();
  return world && { ...world, data: everyone([], [], world.data).filter((l) => isPrivate(l.whose) && !isStarlink(l)) };
}

const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const moment = () => new Intl.DateTimeFormat(undefined, { hourCycle: clockCycle(), weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/** Most launches are only pencilled in, so never show more precision than there is. */
export function launchDate({ net, precision }: Launch): string {
  const date = new Date(net);
  const year = date.getUTCFullYear();
  if (/second|minute|hour/i.test(precision)) return moment().format(date);
  if (/^day$/i.test(precision)) return day.format(date);
  if (/month|week/i.test(precision)) return month.format(date);
  if (/quarter/i.test(precision)) return `${['January to March', 'April to June', 'July to September', 'October to December'][Math.floor(date.getUTCMonth() / 3)]} ${year}`;
  if (/half/i.test(precision)) return `${date.getUTCMonth() < 6 ? 'First' : 'Second'} half of ${year}`;
  return `During ${year}`;
}
export const launchResult = (status: string) => ({ Success: 'Success', Failure: 'Failed', 'Partial Failure': 'Partly failed' }[status] ?? status);

/** Launch dates from Launch Library 2 and headlines from Spaceflight News API, both by The Space Devs. */
import { getJson, loadLive, type Live } from '../lib/live';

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
  return { title: r.title.trim(), url: r.url, site: PUBLISHER[r.news_site] ?? r.news_site, date: r.published_at, summary: theirs ? r.summary : '', image: theirs && mayShow(r) ? r.image_url : undefined };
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
export const indiaNews = async () => together(await Promise.all([loadNews(), loadCompanyNews()]));
export const allNews = async () => together(await Promise.all([loadNews(), loadCompanyNews(), loadNasaNews(), spacexNews()]));

/** Agency 31 is ISRO and 121 is SpaceX, which launch their own. 44 is NASA, which mostly flies on rockets run by others. */
const ISRO = 'lsp__id=31';
const NASA = 'mission__agency__ids=44';
const SPACEX = 'lsp__id=121';
/** The service allows 15 requests an hour, so keep what it says. */
const launches = (when: 'upcoming' | 'previous', whose: string) => async () => {
  const { results } = await getJson<{ results: RawLaunch[] }>(`https://ll.thespacedevs.com/2.3.0/launches/${when}/?${whose}&limit=10&mode=list`);
  return results.map((r): Launch => {
    const [rocket, ...rest] = r.name.split(' | ');
    return { rocket: rocket.replace('LVM-3', 'LVM3'), name: rest.join(' | ') || rocket, net: r.net, precision: r.net_precision?.name ?? 'Day', status: r.status.abbrev };
  });
};
export const loadUpcoming = () => loadLive<Launch[]>('launches', 6 * HOUR, launches('upcoming', ISRO));
export const loadNasaUpcoming = () => loadLive<Launch[]>('launches.nasa', 6 * HOUR, launches('upcoming', NASA));
export const loadSpacexUpcoming = () => loadLive<Launch[]>('launches.spacex', 6 * HOUR, launches('upcoming', SPACEX));
export const loadPrevious = () => loadLive<Launch[]>('launched', 12 * HOUR, launches('previous', ISRO));

/** What ISRO and NASA send up next, soonest first. */
export async function comingLaunches(): Promise<(Launch & { whose: 'ISRO' | 'NASA' })[]> {
  const [isro, nasa] = await Promise.all([loadUpcoming(), loadNasaUpcoming()]);
  const next = (live: Live<Launch[]> | null, whose: 'ISRO' | 'NASA') => (live?.data ?? []).filter((l) => Date.parse(l.net) > Date.now()).slice(0, 4).map((l) => ({ ...l, whose }));
  return [...next(isro, 'ISRO'), ...next(nasa, 'NASA')].sort((a, b) => Date.parse(a.net) - Date.parse(b.net));
}

const month = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const moment = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const day = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'long', year: 'numeric' });

/** Most launches are only pencilled in, so never show more precision than there is. */
export function launchDate({ net, precision }: Launch): string {
  const date = new Date(net);
  const year = date.getUTCFullYear();
  if (/second|minute|hour/i.test(precision)) return moment.format(date);
  if (/^day$/i.test(precision)) return day.format(date);
  if (/month|week/i.test(precision)) return month.format(date);
  if (/quarter/i.test(precision)) return `${['January to March', 'April to June', 'July to September', 'October to December'][Math.floor(date.getUTCMonth() / 3)]} ${year}`;
  if (/half/i.test(precision)) return `${date.getUTCMonth() < 6 ? 'First' : 'Second'} half of ${year}`;
  return `During ${year}`;
}
export const launchResult = (status: string) => ({ Success: 'Success', Failure: 'Failed', 'Partial Failure': 'Partly failed' }[status] ?? status);

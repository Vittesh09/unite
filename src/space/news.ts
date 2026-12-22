/** Launch dates from Launch Library 2 and headlines from Spaceflight News API, both by The Space Devs. */
import { getJson, loadLive } from '../lib/live';

const HOUR = 3_600_000;
const TOPICS = ['ISRO', 'Chandrayaan', 'Gaganyaan', 'NISAR', 'PSLV', 'GSLV', 'LVM3', 'Aditya-L1', 'Skyroot', 'Agnikul', 'US-India', 'India’s', 'Indian'];

export interface Article { title: string; url: string; site: string; summary: string; date: string; image?: string }
export interface Launch { name: string; rocket: string; net: string; precision: string; status: string }

interface RawArticle { title: string; url: string; news_site: string; summary: string; published_at: string; image_url?: string }
interface RawLaunch { name: string; net: string; net_precision: { name: string } | null; status: { abbrev: string } }

/** The service matches parts of words, so drop Indiana and the Indian Ocean. */
const isAbout = (title: string) => /ISRO|Chandrayaan|Gaganyaan|NISAR|PSLV|GSLV|LVM3|Aditya|Skyroot|Agnikul|US-Indian?\b|India[’']s|\bIndian(?! Ocean)\b/i.test(title);
const isWeb = (url: string) => /^https?:\/\//.test(url);

export const loadNews = () => loadLive<Article[]>('news', 2 * HOUR, async () => {
  const query = new URLSearchParams({ title_contains_one: TOPICS.join(','), limit: '30', ordering: '-published_at' });
  const { results } = await getJson<{ results: RawArticle[] }>(`https://api.spaceflightnewsapi.net/v4/articles/?${query}`);
  return results.filter((r) => isWeb(r.url) && isAbout(r.title)).map((r) => ({ title: r.title, url: r.url, site: r.news_site, summary: r.summary, date: r.published_at }));
});

/** NASA writes these itself and hosts the pictures, so both can be shown. */
export const loadNasaNews = () => loadLive<Article[]>('news.nasa', 2 * HOUR, async () => {
  const { results } = await getJson<{ results: RawArticle[] }>('https://api.spaceflightnewsapi.net/v4/articles/?news_site=NASA&limit=20&ordering=-published_at');
  // NASA lets its pictures be used, but not its logo.
  const ours = (url?: string) => { try { return !!url && !/logo|meatball|insignia|worm/i.test(url) && /(^|\.)nasa\.gov$/.test(new URL(url).hostname) && url.startsWith('https:'); } catch { return false; } };
  return results.filter((r) => isWeb(r.url)).map((r) => ({ title: r.title.trim(), url: r.url, site: r.news_site, summary: r.summary, date: r.published_at, image: ours(r.image_url) ? r.image_url : undefined }));
});

/** Agency 31 is ISRO, which launches its own. 44 is NASA, which mostly flies on rockets run by others. */
const ISRO = 'lsp__id=31';
const NASA = 'mission__agency__ids=44';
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
export const loadPrevious = () => loadLive<Launch[]>('launched', 12 * HOUR, launches('previous', ISRO));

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

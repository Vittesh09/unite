/** SpaceX, and the private companies building rockets and satellites in India. No logos, and the pictures are NASA's own. */
import { leaves, outLink } from '../lib/browser';
import { h } from '../lib/dom';
import { loadCompanyNews, loadSpacexUpcoming, spacexNews } from '../space/news';
import { openPanel } from '../ui/panel';
import { rockets, SPACEX_ROCKETS } from '../ui/rockets';
import { agencyPhoto, launchSection, newsSection } from './agency';

const COMPANIES = [
  ['Skyroot', 'Rockets, Hyderabad', 'https://skyroot.in/newsroom'],
  ['Agnikul', 'Rockets, Chennai', 'https://agnikul.in/media'],
  ['Pixxel', 'Earth-watching satellites, Bengaluru', 'https://www.pixxel.space/blogs'],
  ['Dhruva Space', 'Satellites, Hyderabad', 'https://www.dhruvaspace.com/news'],
] as const;

export const openSpacex = () => openPanel('SpaceX',
  agencyPhoto('images/falcon-9.webp', 'A Falcon 9 rocket climbing at night', 'NASA/John Kraus'),
  launchSection('Next launches', loadSpacexUpcoming, null),
  rockets(SPACEX_ROCKETS),
  newsSection('News', spacexNews, 'spacex'));

export const openCompanies = () => openPanel('India’s space companies',
  agencyPhoto('images/india-night.webp', 'The lights of southern India and Sri Lanka from the space station', 'NASA'),
  newsSection('News', loadCompanyNews, 'india'),
  h('section', {}, h('h2', {}, 'From the companies'), h('ul', { class: 'event-list' }, COMPANIES.map(([name, what, url]) =>
    h('li', {}, outLink(url, { class: 'event' }, h('span', { class: 'event-text' }, h('strong', {}, name), h('span', {}, what)), leaves()))))));
